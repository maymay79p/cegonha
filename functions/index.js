'use strict';

const { initializeApp } = require('firebase-admin/app');
const { getAuth } = require('firebase-admin/auth');
const { FieldValue, getFirestore } = require('firebase-admin/firestore');
const { onDocumentCreated } = require('firebase-functions/v2/firestore');
const { onCall, HttpsError } = require('firebase-functions/v2/https');
const { onSchedule } = require('firebase-functions/v2/scheduler');
const logger = require('firebase-functions/logger');
const { defineSecret } = require('firebase-functions/params');
const OCR_SPACE_API_KEY = defineSecret('OCR_SPACE_API_KEY');
const { dividirEmLotes, montarMensagens, tokenExpoValido } = require('./push');
const { deveEnviarLembrete, authRecente, anonimizarHistorico } = require('./maintenance');

initializeApp();
const db = getFirestore();
const adminAuth = getAuth();
const EXPO_PUSH_URL = 'https://exp.host/--/api/v2/push/send';
const CONTA_REMOVIDA_ID = 'conta_removida';
const CONTA_REMOVIDA_NOME = 'Conta removida';

async function buscarDispositivos(notificacao) {
  let snapshot;
  if (notificacao.destinatarioTipo === 'porteiro') {
    if (!notificacao.condominioId) return [];
    snapshot = await db.collection('pushDispositivos').where('condominioId', '==', notificacao.condominioId).get();
    return snapshot.docs
      .map(docSnap => ({ id: docSnap.id, ...docSnap.data() }))
      .filter(item => item.tipo === 'porteiro' && item.ativo !== false && tokenExpoValido(item.token));
  }

  if (!notificacao.moradorId) return [];
  snapshot = await db.collection('pushDispositivos').where('uid', '==', notificacao.moradorId).get();
  return snapshot.docs
    .map(docSnap => ({ id: docSnap.id, ...docSnap.data() }))
    .filter(item => item.ativo !== false && tokenExpoValido(item.token));
}

async function enviarLote(mensagens, dispositivos) {
  const resposta = await fetch(EXPO_PUSH_URL, {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      'Accept-Encoding': 'gzip, deflate',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(mensagens),
  });

  if (!resposta.ok) throw new Error(`Expo Push Service respondeu HTTP ${resposta.status}.`);

  const corpo = await resposta.json();
  const tickets = Array.isArray(corpo?.data) ? corpo.data : [corpo?.data].filter(Boolean);
  const exclusoes = [];
  let enviados = 0;

  tickets.forEach((ticket, indice) => {
    if (ticket?.status === 'ok') enviados += 1;
    if (ticket?.status === 'error' && ticket?.details?.error === 'DeviceNotRegistered') {
      const dispositivo = dispositivos[indice];
      if (dispositivo?.id) exclusoes.push(db.collection('pushDispositivos').doc(dispositivo.id).delete());
    }
  });

  if (exclusoes.length) await Promise.allSettled(exclusoes);
  return enviados;
}

exports.enviarPushDaNotificacao = onDocumentCreated({
  document: 'notificacoes/{notificacaoId}',
  retry: true,
  timeoutSeconds: 60,
  memory: '256MiB',
}, async event => {
  if (!event.data) return;

  const notificacaoRef = event.data.ref;
  const atual = await notificacaoRef.get();
  if (!atual.exists) return;

  const notificacao = atual.data() || {};
  if (notificacao.pushStatus === 'enviado' || notificacao.pushStatus === 'sem_dispositivos') return;

  const dispositivos = await buscarDispositivos(notificacao);
  const mensagens = montarMensagens(notificacao, dispositivos, event.params.notificacaoId);

  if (!mensagens.length) {
    await notificacaoRef.update({
      pushStatus: 'sem_dispositivos',
      pushEnviados: 0,
      pushProcessadoEm: FieldValue.serverTimestamp(),
    });
    return;
  }

  const lotesMensagens = dividirEmLotes(mensagens, 100);
  const lotesDispositivos = dividirEmLotes(dispositivos, 100);
  let totalEnviados = 0;

  for (let i = 0; i < lotesMensagens.length; i += 1) {
    totalEnviados += await enviarLote(lotesMensagens[i], lotesDispositivos[i]);
  }

  await notificacaoRef.update({
    pushStatus: 'enviado',
    pushEnviados: totalEnviados,
    pushProcessadoEm: FieldValue.serverTimestamp(),
  });

  logger.info('Push do Cegonha processado.', {
    notificacaoId: event.params.notificacaoId,
    tipo: notificacao.tipo || 'aviso',
    destinatarioTipo: notificacao.destinatarioTipo || 'morador',
    dispositivos: dispositivos.length,
    enviados: totalEnviados,
  });
});

exports.enviarLembretesTresDias = onSchedule({
  schedule: '0 9 * * *',
  timeZone: 'America/Sao_Paulo',
  retryCount: 2,
  timeoutSeconds: 300,
  memory: '256MiB',
}, async () => {
  const pendentes = await db.collection('encomendas').where('status', '==', 'pendente').get();
  let enviados = 0;

  for (const docSnap of pendentes.docs) {
    if (!deveEnviarLembrete(docSnap.data())) continue;

    const notificacaoRef = db.collection('notificacoes').doc();
    const auditoriaRef = db.collection('auditoria').doc();
    const resultado = await db.runTransaction(async transaction => {
      const atualSnap = await transaction.get(docSnap.ref);
      if (!atualSnap.exists) return false;
      const atual = atualSnap.data() || {};
      if (!deveEnviarLembrete(atual)) return false;

      transaction.update(docSnap.ref, {
        lembrete3dEnviado: true,
        historico: FieldValue.arrayUnion({
          tipo: 'lembrete',
          titulo: 'Lembrete de retirada enviado automaticamente',
          data: new Date().toISOString(),
          atorId: 'sistema',
          atorNome: 'Cegonha',
        }),
      });
      transaction.set(notificacaoRef, {
        destinatarioTipo: 'morador',
        moradorId: String(atual.moradorId || ''),
        condominioId: String(atual.condominioId || ''),
        encomendaId: docSnap.id,
        referenciaId: docSnap.id,
        mensagem: 'Sua encomenda está há mais de 3 dias aguardando retirada na portaria.',
        tipo: 'lembrete',
        lida: false,
        criadaEm: FieldValue.serverTimestamp(),
      });
      transaction.set(auditoriaRef, {
        encomendaId: docSnap.id,
        condominioId: String(atual.condominioId || ''),
        moradorId: String(atual.moradorId || ''),
        alvoNome: String(atual.moradorNome || ''),
        atorId: 'sistema',
        atorNome: 'Cegonha',
        acao: 'lembrete_3_dias_automatico',
        detalhe: 'Lembrete automático de retirada enviado ao morador',
        criadoEm: FieldValue.serverTimestamp(),
      });
      return true;
    });

    if (resultado) enviados += 1;
  }

  logger.info('Rotina de lembrete de 3 dias concluída.', { pendentes: pendentes.size, enviados });
});

async function documentosPorCampo(nomeColecao, campo, valor) {
  return db.collection(nomeColecao).where(campo, '==', valor).get();
}

async function aplicarEmLotes(documentos, callback, limite = 350) {
  const lista = Array.from(documentos || []);
  for (let inicio = 0; inicio < lista.length; inicio += limite) {
    const batch = db.batch();
    lista.slice(inicio, inicio + limite).forEach(item => callback(batch, item));
    await batch.commit();
  }
}

async function apagarConsulta(nomeColecao, campo, uid) {
  const snap = await documentosPorCampo(nomeColecao, campo, uid);
  await aplicarEmLotes(snap.docs, (batch, item) => batch.delete(item.ref));
  return snap.size;
}

async function atualizarConsulta(nomeColecao, campo, uid, dadosOuFuncao) {
  const snap = await documentosPorCampo(nomeColecao, campo, uid);
  await aplicarEmLotes(snap.docs, (batch, item) => {
    const dados = typeof dadosOuFuncao === 'function' ? dadosOuFuncao(item.data(), item) : dadosOuFuncao;
    batch.update(item.ref, dados);
  });
  return snap.size;
}

async function anonimizarEncomendas(uid) {
  const comoMorador = await documentosPorCampo('encomendas', 'moradorId', uid);
  await aplicarEmLotes(comoMorador.docs, (batch, item) => {
    const dados = item.data() || {};
    batch.update(item.ref, {
      moradorId: CONTA_REMOVIDA_ID,
      moradorNome: CONTA_REMOVIDA_NOME,
      bloco: '',
      apartamento: '',
      retiradaRecebedorNome: dados.retiradaRecebedorNome ? CONTA_REMOVIDA_NOME : '',
      historico: anonimizarHistorico(dados.historico, uid, CONTA_REMOVIDA_NOME),
    });
  });

  const comoPortaria = await documentosPorCampo('encomendas', 'porteiroId', uid);
  await aplicarEmLotes(comoPortaria.docs, (batch, item) => {
    const dados = item.data() || {};
    batch.update(item.ref, {
      porteiroId: CONTA_REMOVIDA_ID,
      porteiroNome: CONTA_REMOVIDA_NOME,
      historico: anonimizarHistorico(dados.historico, uid, CONTA_REMOVIDA_NOME),
    });
  });

  const retiradas = await documentosPorCampo('encomendas', 'retiradaPorId', uid);
  await aplicarEmLotes(retiradas.docs, (batch, item) => {
    const dados = item.data() || {};
    batch.update(item.ref, {
      retiradaPorId: CONTA_REMOVIDA_ID,
      retiradaPorNome: CONTA_REMOVIDA_NOME,
      historico: anonimizarHistorico(dados.historico, uid, CONTA_REMOVIDA_NOME),
    });
  });
}

async function anonimizarInteracoes(uid) {
  const snap = await db.collectionGroup('interacoes').where('moradorId', '==', uid).get();
  await aplicarEmLotes(snap.docs, (batch, item) => batch.update(item.ref, {
    moradorId: CONTA_REMOVIDA_ID,
    moradorNome: CONTA_REMOVIDA_NOME,
  }));
}

async function garantirPortariaSubstituta(perfil, uid) {
  if (perfil?.tipo !== 'porteiro' || !perfil?.condominioId) return null;
  const snap = await db.collection('usuarios').where('condominioId', '==', perfil.condominioId).get();
  const substituta = snap.docs.find(item => item.id !== uid && item.data()?.tipo === 'porteiro');
  if (!substituta) {
    throw new HttpsError('failed-precondition', 'Esta é a última conta da Portaria do condomínio. Vincule outra Portaria antes de excluir esta conta.');
  }
  return substituta;
}

exports.excluirMinhaConta = onCall({ timeoutSeconds: 300, memory: '512MiB' }, async request => {
  const uid = request.auth?.uid;
  if (!uid) throw new HttpsError('unauthenticated', 'Entre novamente para excluir sua conta.');
  if (!authRecente(request.auth?.token?.auth_time)) {
    throw new HttpsError('failed-precondition', 'Por segurança, faça login novamente e repita a exclusão da conta.');
  }

  const usuarioRef = db.collection('usuarios').doc(uid);
  const usuarioSnap = await usuarioRef.get();
  const perfil = usuarioSnap.exists ? (usuarioSnap.data() || {}) : {};
  const portariaSubstituta = await garantirPortariaSubstituta(perfil, uid);

  if (portariaSubstituta && perfil.condominioId) {
    const condominioRef = db.collection('condominios').doc(perfil.condominioId);
    const condominioSnap = await condominioRef.get();
    if (condominioSnap.exists && condominioSnap.data()?.criadoPor === uid) {
      await condominioRef.update({ criadoPor: portariaSubstituta.id, atualizadoEm: FieldValue.serverTimestamp() });
    }
  }

  await Promise.all([
    apagarConsulta('identificadoresUsuarios', 'uid', uid),
    apagarConsulta('muralDenunciaAutores', 'uid', uid),
    apagarConsulta('pushDispositivos', 'uid', uid),
    apagarConsulta('previsoes', 'moradorId', uid),
    apagarConsulta('solicitacoesCondominio', 'moradorId', uid),
    apagarConsulta('muralBanidos', 'usuarioId', uid),
    apagarConsulta('muralBanimentosPublicos', 'usuarioId', uid),
    apagarConsulta('notificacoes', 'moradorId', uid),
  ]);

  await apagarConsulta('notificacoes', 'destinatarioId', uid);
  await atualizarConsulta('notificacoes', 'remetenteId', uid, {
    remetenteId: CONTA_REMOVIDA_ID,
    remetenteNome: CONTA_REMOVIDA_NOME,
  });

  await atualizarConsulta('mural', 'autorId', uid, {
    autorId: CONTA_REMOVIDA_ID,
    autorNome: CONTA_REMOVIDA_NOME,
  });
  await atualizarConsulta('mural', 'respostaParaAutorId', uid, {
    respostaParaAutorId: CONTA_REMOVIDA_ID,
    respostaParaAutorNome: CONTA_REMOVIDA_NOME,
  });
  await atualizarConsulta('muralDenuncias', 'denuncianteId', uid, {
    denuncianteId: CONTA_REMOVIDA_ID,
    denuncianteNome: CONTA_REMOVIDA_NOME,
  });
  await atualizarConsulta('muralDenunciasAnonimas', 'autorId', uid, {autorId: CONTA_REMOVIDA_ID, autorNome: CONTA_REMOVIDA_NOME});
  await atualizarConsulta('muralDenunciasAnonimas', 'resolvidoPorId', uid, {resolvidoPorId: CONTA_REMOVIDA_ID, resolvidoPorNome: CONTA_REMOVIDA_NOME});
  await atualizarConsulta('muralDenuncias', 'autorId', uid, {
    autorId: CONTA_REMOVIDA_ID,
    autorNome: CONTA_REMOVIDA_NOME,
  });
  await atualizarConsulta('muralDenuncias', 'resolvidoPorId', uid, {
    resolvidoPorId: CONTA_REMOVIDA_ID,
    resolvidoPorNome: CONTA_REMOVIDA_NOME,
  });
  await atualizarConsulta('solicitacoesCondominio', 'decididoPorId', uid, {
    decididoPorId: CONTA_REMOVIDA_ID,
    decididoPorNome: CONTA_REMOVIDA_NOME,
  });
  await atualizarConsulta('muralBanidos', 'banidoPorId', uid, {
    banidoPorId: CONTA_REMOVIDA_ID,
    banidoPorNome: CONTA_REMOVIDA_NOME,
  });
  await atualizarConsulta('muralBanidos', 'desbanidoPorId', uid, {
    desbanidoPorId: CONTA_REMOVIDA_ID,
    desbanidoPorNome: CONTA_REMOVIDA_NOME,
  });

  const lidasPorPortaria = await db.collection('notificacoes').where('lidaPor', 'array-contains', uid).get();
  await aplicarEmLotes(lidasPorPortaria.docs, (batch, item) => batch.update(item.ref, { lidaPor:FieldValue.arrayRemove(uid) }));

  await anonimizarEncomendas(uid);
  await anonimizarInteracoes(uid);

  await atualizarConsulta('auditoria', 'moradorId', uid, { moradorId:CONTA_REMOVIDA_ID, alvoNome:CONTA_REMOVIDA_NOME });
  await atualizarConsulta('auditoria', 'atorId', uid, { atorId:CONTA_REMOVIDA_ID, atorNome:CONTA_REMOVIDA_NOME });
  await atualizarConsulta('ocrLeituras', 'porteiroId', uid, { porteiroId:CONTA_REMOVIDA_ID, porteiroNome:CONTA_REMOVIDA_NOME });
  await atualizarConsulta('ocrLeituras', 'moradorConfirmadoId', uid, { moradorConfirmadoId:CONTA_REMOVIDA_ID, moradorConfirmadoNome:CONTA_REMOVIDA_NOME });
  await atualizarConsulta('ocrTestes', 'porteiroId', uid, { porteiroId:CONTA_REMOVIDA_ID, porteiroNome:CONTA_REMOVIDA_NOME });
  await atualizarConsulta('ocrTestes', 'moradorConfirmadoId', uid, { moradorConfirmadoId:CONTA_REMOVIDA_ID, moradorConfirmadoNome:CONTA_REMOVIDA_NOME });

  await Promise.all([
    db.collection('diretorioUsuarios').doc(uid).delete().catch(() => {}),
    db.collection('fotosPerfil').doc(uid).delete().catch(() => {}),
  ]);
  if (usuarioSnap.exists) await usuarioRef.delete();
  await adminAuth.deleteUser(uid);

  logger.info('Conta excluída e registros operacionais anonimizados.', { uid, tipo:perfil.tipo || 'desconhecido' });
  return { ok:true };
});


// Confirmação privilegiada: o cliente não pode gravar a transição de status.
async function portariaAutorizadaServidor(uid,perfil,tx){
  if(!perfil||perfil.tipo!=='porteiro'||!perfil.condominioId)return false;
  const condoRef=db.collection('condominios').doc(perfil.condominioId);
  const vagaRef=db.collection('portariasCondominio').doc(perfil.condominioId);
  const [condo,vaga]=await Promise.all([tx?tx.get(condoRef):condoRef.get(),tx?tx.get(vagaRef):vagaRef.get()]);
  return condo.data()?.criadoPor===uid||vaga.data()?.segundoUid===uid;
}

exports.confirmarRetiradaSegura = onCall(async request => {
  const uid = request.auth?.uid;
  if (!uid || request.auth.token.email_verified !== true) throw new HttpsError('unauthenticated','Confirme o e-mail e entre novamente.');
  const {encomendaId,codigo,recebedor=''} = request.data || {};
  if (typeof encomendaId !== 'string' || !encomendaId || encomendaId.includes('/') || encomendaId.length>150 || typeof codigo !== 'string' || !/^\d{6}$/.test(codigo) || typeof recebedor !== 'string' || recebedor.length>120) {
    throw new HttpsError('invalid-argument','Informe o código de retirada de seis dígitos.');
  }
  const ref = db.collection('encomendas').doc(encomendaId);
  const perfilRef = db.collection('usuarios').doc(uid);
  const aviso = db.collection('notificacoes').doc('retirada_'+encomendaId);
  const auditoria = db.collection('auditoria').doc('retirada_'+encomendaId);
  const interacao = ref.collection('interacoes').doc('retirada');
  const ok = await db.runTransaction(async tx=>{
    const [p,e,i] = await Promise.all([tx.get(perfilRef),tx.get(ref),tx.get(interacao)]);
    const perfil=p.data(), encomenda=e.data();
    if (!perfil || perfil.tipo!=='porteiro' || !perfil.condominioId || !encomenda || encomenda.condominioId!==perfil.condominioId) throw new HttpsError('permission-denied','Encomenda indisponível.');
    if(!(await portariaAutorizadaServidor(uid,perfil,tx)))throw new HttpsError('permission-denied','Portaria não autorizada pelo criador do condomínio.');
    if (encomenda.status!=='pendente') return false;
    if (encomenda.codigoRetirada !== codigo) throw new HttpsError('failed-precondition','Código de retirada incorreto.');
    const nome=String(perfil.nome||'');
    const destino=recebedor.trim();
    const evento={tipo:'retirada',titulo:'Retirada registrada',data:new Date().toISOString(),atorId:uid,atorNome:nome,...(destino?{observacao:'Entregue a: '+destino}:{})};
    tx.update(ref,{status:'retirada',retiradaEm:FieldValue.serverTimestamp(),retiradaPorId:uid,retiradaPorNome:nome,retiradaRecebedorNome:destino,codigoRetiradaConfirmado:true,historico:FieldValue.arrayUnion(evento)});
    if(i.exists && i.data().status==='pendente') tx.update(interacao,{status:'confirmada',confirmadaEm:FieldValue.serverTimestamp(),confirmadaPorId:uid,confirmadaPorNome:nome});
    tx.set(aviso,{destinatarioTipo:'morador',moradorId:encomenda.moradorId,condominioId:encomenda.condominioId,encomendaId,referenciaId:encomendaId,mensagem:'A retirada da sua encomenda foi registrada pela portaria'+(destino?' para '+destino:'')+'.',tipo:'retirada',lida:false,criadaEm:FieldValue.serverTimestamp()});
    tx.set(auditoria,{encomendaId,condominioId:encomenda.condominioId,moradorId:encomenda.moradorId,alvoNome:String(encomenda.moradorNome||''),atorId:uid,atorNome:nome,acao:'retirada_registrada',detalhe:'Retirada confirmada pela portaria',codigoRetiradaConfirmado:true,criadoEm:FieldValue.serverTimestamp()});
    return true;
  });
  return {ok};
});


// A chave fica no Secret Manager, nunca no bundle do aplicativo.
exports.lerEtiquetaSegura = onCall({secrets:[OCR_SPACE_API_KEY],timeoutSeconds:45,maxInstances:5}, async request=>{
  const uid=request.auth?.uid;
  if(!uid || request.auth.token.email_verified!==true) throw new HttpsError('unauthenticated','Confirme o e-mail.');
  const perfil=(await db.collection('usuarios').doc(uid).get()).data();
  if(!(await portariaAutorizadaServidor(uid,perfil)))throw new HttpsError('permission-denied','Apenas a portaria autorizada pode usar OCR.');
  const {imagem,tipoTexto}=request.data||{};
  if(typeof imagem!=='string'||imagem.length>1310000||!/^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/=\r\n]+$/.test(imagem)||!['impresso','manuscrito'].includes(tipoTexto)) throw new HttpsError('invalid-argument','Foto inválida ou muito grande.');
  const quota=db.collection('ocrLimites').doc(uid);
  const dia=new Date().toISOString().slice(0,10);
  await db.runTransaction(async tx=>{
    const atual=(await tx.get(quota)).data()||{};
    const quantidade=atual.dia===dia?Number(atual.quantidade||0):0;
    if(quantidade>=200)throw new HttpsError('resource-exhausted','Limite diário de leituras atingido.');
    tx.set(quota,{dia,quantidade:quantidade+1});
  });
  const form=new FormData();
  form.append('base64Image',imagem);
  form.append('language','auto');
  form.append('isOverlayRequired','false');
  form.append('detectOrientation','true');
  form.append('scale','true');
  form.append('OCREngine',tipoTexto==='manuscrito'?'3':'2');
  let resposta, dados;
  try {
    resposta=await fetch('https://api.ocr.space/parse/image',{method:'POST',headers:{apikey:OCR_SPACE_API_KEY.value()},body:form,signal:AbortSignal.timeout(30000)});
    if(!resposta.ok)throw new Error('HTTP '+resposta.status);
    dados=await resposta.json();
  }catch(e){throw new HttpsError('unavailable','OCR indisponível. Tente novamente ou cadastre manualmente.');}
  if(dados.IsErroredOnProcessing)throw new HttpsError('failed-precondition','Não foi possível reconhecer a etiqueta. Tente uma foto mais nítida.');
  const texto=(dados.ParsedResults||[]).map(x=>String(x.ParsedText||'').trim()).filter(Boolean).join('\n').trim();
  if(!texto)throw new HttpsError('failed-precondition','Nenhum texto legível encontrado.');
  return {texto};
});
