import {
  arrayUnion,
  collection,
  doc,
  getDocs,
  getDocsFromServer,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import * as Crypto from 'expo-crypto';
import { auth, db } from '../firebase';
import { Encomenda, HistoricoEvento, OCRMeta } from '../types';

const LIMITE_DESCRICAO = 300;
const LIMITE_RECEBEDOR = 120;

function agoraISO() {
  return new Date().toISOString();
}

function textoSeguro(valor: unknown) {
  return typeof valor === 'string' ? valor : valor == null ? '' : String(valor);
}

async function gerarCodigoRetirada() {
  const bytes = await Crypto.getRandomBytesAsync(4);
  const bruto = bytes[0] * 16777216 + bytes[1] * 65536 + bytes[2] * 256 + bytes[3];
  return String(100000 + (bruto % 900000));
}

function evento(
  tipo: HistoricoEvento['tipo'],
  titulo: string,
  atorId?: string,
  atorNome?: string,
  observacao?: string,
): HistoricoEvento {
  const item: HistoricoEvento = {
    tipo,
    titulo,
    data: agoraISO(),
  };

  if (atorId) item.atorId = atorId;
  if (atorNome) item.atorNome = atorNome;
  if (observacao) item.observacao = observacao;
  return item;
}

export type ResultadoRegistroChegada = {
  id: string;
  notificacaoCriada: boolean;
  avisos: string[];
};

export async function buscarDuplicada(moradorId: string, condominioId: string) {
  if (!condominioId) return null;
  const snap = await getDocs(query(
    collection(db, 'encomendas'),
    where('moradorId', '==', moradorId),
    where('condominioId', '==', condominioId),
  ));
  const limite = Date.now() - 10 * 60 * 1000;
  return snap.docs
    .map(d => ({ id: d.id, ...d.data() } as any))
    .find(item => {
      if (item.status !== 'pendente') return false;
      const data = item.recebidaEm?.toDate?.()?.getTime?.() || 0;
      return data >= limite;
    }) || null;
}

export async function registrarChegada({ perfil, morador, descricao, ocrMeta, previsao }: {
  perfil: any;
  morador: any;
  descricao: string;
  ocrMeta?: OCRMeta;
  previsao?: any;
}): Promise<ResultadoRegistroChegada> {
  const uidAtual = textoSeguro(auth.currentUser?.uid || perfil?.id).trim();
  const condominioAtual = textoSeguro(perfil?.condominioId).trim();
  const nomePorteiro = textoSeguro(perfil?.nome).trim();
  const nomeMorador = textoSeguro(morador?.nome).trim();
  const descricaoLimpa = textoSeguro(descricao).trim();

  if (!uidAtual || !condominioAtual) throw new Error('Sua conta de portaria está sem condomínio vinculado. Faça logout e login novamente.');
  if (perfil?.tipo !== 'porteiro') throw new Error('Apenas a portaria pode registrar encomendas.');
  if (!morador?.id) throw new Error('Selecione um morador válido antes de confirmar a chegada.');
  if (morador?.condominioId && morador.condominioId !== condominioAtual) {
    throw new Error('O morador selecionado não pertence ao mesmo condomínio desta portaria. Atualize a lista e selecione novamente.');
  }
  if (descricaoLimpa.length > LIMITE_DESCRICAO) throw new Error(`A descrição deve ter no máximo ${LIMITE_DESCRICAO} caracteres.`);

  const encomendaRef = doc(collection(db, 'encomendas'));
  const notificacaoRef = doc(collection(db, 'notificacoes'));
  const auditoriaRef = doc(collection(db, 'auditoria'));
  const codigoRetirada = await gerarCodigoRetirada();

  const historico: HistoricoEvento[] = [];
  if (previsao) {
    historico.push({
      tipo: 'prevista',
      titulo: 'Prevista pelo morador',
      data: previsao.criadaEm?.toDate?.()?.toISOString?.() || agoraISO(),
      atorId: textoSeguro(morador.id),
      atorNome: nomeMorador,
      observacao: textoSeguro(previsao.descricao),
    });
  }
  historico.push(evento('recebida', 'Recebida pela portaria', uidAtual, nomePorteiro));
  historico.push(evento('pendente', 'Aguardando retirada', uidAtual, nomePorteiro));

  const chegada = writeBatch(db);
  chegada.set(encomendaRef, {
    moradorId: textoSeguro(morador.id),
    moradorNome: nomeMorador,
    bloco: textoSeguro(morador.bloco),
    apartamento: textoSeguro(morador.apartamento),
    descricao: descricaoLimpa || textoSeguro(previsao?.descricao),
    ocrScore: Number(ocrMeta?.topScore || 0),
    origem: ocrMeta ? 'ocr' : 'manual',
    status: 'pendente',
    porteiroId: uidAtual,
    porteiroNome: nomePorteiro,
    condominioId: condominioAtual,
    codigoReferencia: encomendaRef.id.slice(0, 8).toUpperCase(),
    codigoPrivado: true,
    codigoRetiradaConfirmado: false,
    previsaoId: textoSeguro(previsao?.id),
    recebidaEm: serverTimestamp(),
    moradorNotificadoEm: null,
    retiradaEm: null,
    historico,
    lembrete3dEnviado: false,
  });

  chegada.set(doc(db,'codigosRetirada',encomendaRef.id), { codigo: codigoRetirada, moradorId: textoSeguro(morador.id), condominioId: condominioAtual });
  await chegada.commit();

  const avisos: string[] = [];
  let notificacaoCriada = false;

  try {
    await setDoc(notificacaoRef, {
      destinatarioTipo: 'morador',
      moradorId: textoSeguro(morador.id),
      condominioId: condominioAtual,
      encomendaId: encomendaRef.id,
      referenciaId: encomendaRef.id,
      mensagem: `Sua encomenda chegou à portaria${descricaoLimpa ? `: ${descricaoLimpa}` : ''}. Abra os detalhes para consultar o código de retirada.`,
      tipo: 'chegada',
      lida: false,
      criadaEm: serverTimestamp(),
    });
    notificacaoCriada = true;
    await setDoc(encomendaRef, {
      moradorNotificadoEm: serverTimestamp(),
      historico: arrayUnion(evento('notificada', 'Morador notificado', uidAtual, nomePorteiro)),
    }, { merge: true });
  } catch (erro: any) {
    const codigo = String(erro?.code || '');
    avisos.push(codigo.includes('permission-denied')
      ? 'A encomenda foi registrada, mas o aviso do morador foi bloqueado pelas regras do Firestore. Publique as regras atuais com npm run firebase:deploy.'
      : 'A encomenda foi registrada, mas não foi possível criar o aviso do morador agora.');
  }

  const tarefasAuxiliares: Promise<unknown>[] = [
    setDoc(auditoriaRef, {
      encomendaId: encomendaRef.id,
      condominioId: condominioAtual,
      moradorId: textoSeguro(morador.id),
      alvoNome: nomeMorador,
      atorId: uidAtual,
      atorNome: nomePorteiro,
      acao: 'chegada_registrada',
      detalhe: descricaoLimpa || 'Encomenda registrada na portaria',
      criadoEm: serverTimestamp(),
    }),
  ];

  if (ocrMeta) {
    const leituraRef = doc(collection(db, 'ocrLeituras'));
    tarefasAuxiliares.push(setDoc(leituraRef, {
      condominioId: condominioAtual,
      porteiroId: uidAtual,
      porteiroNome: nomePorteiro,
      motorOCR: 'ocr-space',
      tipoTexto: textoSeguro(ocrMeta.tipoTexto),
      iluminacao: textoSeguro(ocrMeta.iluminacao),
      tempoMs: Number(ocrMeta.tempoMs || 0),
      nomeDetectado: textoSeguro(ocrMeta.nomeDetectado),
      reconheceuEndereco: Boolean(ocrMeta.reconheceuEndereco),
      blocoDetectado: textoSeguro(ocrMeta.blocoDetectado),
      apartamentoDetectado: textoSeguro(ocrMeta.apartamentoDetectado),
      topCandidatoId: textoSeguro(ocrMeta.topCandidatoId),
      topScore: Number(ocrMeta.topScore || 0),
      confirmado: true,
      encomendaId: encomendaRef.id,
      moradorConfirmadoId: textoSeguro(morador.id),
      moradorConfirmadoNome: nomeMorador,
      confirmadoEm: serverTimestamp(),
      criadoEm: serverTimestamp(),
    }));

    const testeRef = doc(collection(db, 'ocrTestes'));
    tarefasAuxiliares.push(setDoc(testeRef, {
      condominioId: condominioAtual,
      porteiroId: uidAtual,
      porteiroNome: nomePorteiro,
      encomendaId: encomendaRef.id,
      tipoTexto: textoSeguro(ocrMeta.tipoTexto),
      iluminacao: textoSeguro(ocrMeta.iluminacao),
      tempoMs: Number(ocrMeta.tempoMs || 0),
      topCandidatoId: textoSeguro(ocrMeta.topCandidatoId),
      topScore: Number(ocrMeta.topScore || 0),
      moradorConfirmadoId: textoSeguro(morador.id),
      moradorConfirmadoNome: nomeMorador,
      acertoTop1: !!ocrMeta.topCandidatoId && ocrMeta.topCandidatoId === morador.id,
      nomeDetectado: textoSeguro(ocrMeta.nomeDetectado),
      blocoDetectado: textoSeguro(ocrMeta.blocoDetectado),
      apartamentoDetectado: textoSeguro(ocrMeta.apartamentoDetectado),
      reconheceuNome: Boolean(ocrMeta.reconheceuNome),
      reconheceuEndereco: Boolean(ocrMeta.reconheceuEndereco),
      reconheceuBloco: Boolean(ocrMeta.reconheceuBloco),
      reconheceuApartamento: Boolean(ocrMeta.reconheceuApartamento),
      criadoEm: serverTimestamp(),
    }));
  }

  const resultadosAuxiliares = await Promise.allSettled(tarefasAuxiliares);
  if (resultadosAuxiliares.some(resultado => resultado.status === 'rejected')) {
    avisos.push('A chegada foi salva. Alguns dados auxiliares de auditoria/OCR não puderam ser gravados, mas isso não altera a encomenda.');
  }

  return { id: encomendaRef.id, notificacaoCriada, avisos };
}

async function destinatarioExcluido(uid:string,condominioId:string){
  if(uid==='conta_removida')return true;
  const marcadores=await getDocsFromServer(query(collection(db,'contasExcluidas'),where('condominioId','==',condominioId),where('uid','==',uid)));
  return !marcadores.empty;
}

export async function registrarRetirada(
  encomenda: Encomenda,
  perfil: any,
  codigoRetiradaInformado = '',
  recebedorNome = '',
) {
  const uid = auth.currentUser?.uid;
  if (!uid || perfil?.tipo !== 'porteiro' || !perfil.condominioId || encomenda.condominioId !== perfil.condominioId) {
    throw new Error('Somente a portaria do condomínio pode confirmar a retirada.');
  }
  const codigo = codigoRetiradaInformado.trim();
  if (!/^\d{6}$/.test(codigo)) throw new Error('Informe o código de seis dígitos.');
  const ref = doc(db,'encomendas',encomenda.id);
  const interacao = doc(db,'encomendas',encomenda.id,'interacoes','retirada');
  const aviso = doc(db,'notificacoes','retirada_'+encomenda.id);
  const auditoria = doc(db,'auditoria','retirada_'+encomenda.id);
  const recebedor = recebedorNome.trim().slice(0,LIMITE_RECEBEDOR);
  const excluida=await destinatarioExcluido(encomenda.moradorId,perfil.condominioId);
  try {
    return await runTransaction(db,async tx=>{
      const snap=await tx.get(ref);
      if(!snap.exists())throw new Error('Encomenda não encontrada.');
      const atual=snap.data();
      if(atual.condominioId!==perfil.condominioId)throw new Error('Encomenda de outro condomínio.');
      if(atual.status!=='pendente')return false;
      const pedido=await tx.get(interacao);
      const nome=textoSeguro(perfil.nome);
      tx.update(ref,{status:'retirada',retiradaEm:serverTimestamp(),retiradaPorId:uid,retiradaPorNome:nome,retiradaRecebedorNome:recebedor,codigoRetiradaConfirmado:true,codigoValidacao:codigo,historico:arrayUnion(evento('retirada','Retirada registrada',uid,nome,recebedor?'Entregue a: '+recebedor:undefined))});
      if(pedido.exists()&&pedido.data().status==='pendente')tx.update(interacao,{status:'confirmada',confirmadaEm:serverTimestamp(),confirmadaPorId:uid,confirmadaPorNome:nome});
      if(!excluida)tx.set(aviso,{destinatarioTipo:'morador',moradorId:atual.moradorId,condominioId:atual.condominioId,encomendaId:encomenda.id,referenciaId:encomenda.id,mensagem:'A retirada da sua encomenda foi registrada pela portaria'+(recebedor?' para '+recebedor:'')+'.',tipo:'retirada',lida:false,criadaEm:serverTimestamp()});
      tx.set(auditoria,{encomendaId:encomenda.id,condominioId:atual.condominioId,moradorId:atual.moradorId,alvoNome:atual.moradorNome,atorId:uid,atorNome:nome,acao:'retirada_registrada',detalhe:'Retirada confirmada pela portaria',codigoRetiradaConfirmado:true,criadoEm:serverTimestamp()});
      return true;
    });
  }catch(e:any){
    if(String(e?.code||'').includes('permission-denied'))throw new Error('Código incorreto ou permissão insuficiente. Confira o código com o morador.');
    throw e;
  }
}

export async function enviarLembreteAtrasado(encomenda: Encomenda, perfil: any) {
  if (perfil?.tipo !== 'porteiro' || !perfil?.condominioId) return false;
  if(await destinatarioExcluido(encomenda.moradorId,perfil.condominioId))return false;
  const encomendaRef = doc(db, 'encomendas', encomenda.id);
  const notificacaoRef = doc(collection(db, 'notificacoes'));
  const auditoriaRef = doc(collection(db, 'auditoria'));
  const nomePorteiro = textoSeguro(perfil?.nome).trim();
  const porteiroId = textoSeguro(perfil?.id || auth.currentUser?.uid).trim();

  return runTransaction(db, async transaction => {
    const snap = await transaction.get(encomendaRef);
    if (!snap.exists()) return false;
    const atual = { id: snap.id, ...snap.data() } as any;
    if (atual.condominioId !== perfil.condominioId) return false;
    if (atual.lembrete3dEnviado || atual.status !== 'pendente') return false;
    const recebidaEm = atual.recebidaEm?.toDate?.()?.getTime?.() || 0;
    if (!recebidaEm || Date.now() - recebidaEm < 3 * 86400000) return false;

    const ev = evento('lembrete', 'Lembrete de retirada enviado', porteiroId, nomePorteiro);
    transaction.update(encomendaRef, {
      lembrete3dEnviado: true,
      historico: arrayUnion(ev),
    });
    transaction.set(notificacaoRef, {
      destinatarioTipo: 'morador',
      moradorId: textoSeguro(atual.moradorId),
      condominioId: textoSeguro(atual.condominioId),
      encomendaId: atual.id,
      referenciaId: atual.id,
      mensagem: 'Sua encomenda está há mais de 3 dias aguardando retirada na portaria.',
      tipo: 'lembrete',
      lida: false,
      criadaEm: serverTimestamp(),
    });
    transaction.set(auditoriaRef, {
      encomendaId: atual.id,
      condominioId: textoSeguro(atual.condominioId),
      moradorId: textoSeguro(atual.moradorId),
      alvoNome: textoSeguro(atual.moradorNome),
      atorId: porteiroId,
      atorNome: nomePorteiro,
      acao: 'lembrete_3_dias',
      detalhe: 'Lembrete de retirada enviado ao morador',
      criadoEm: serverTimestamp(),
    });
    return true;
  });
}
