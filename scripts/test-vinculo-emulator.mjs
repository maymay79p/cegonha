import assert from 'node:assert/strict';
import fs from 'node:fs';
import ts from 'typescript';
function fonteTS(caminho){
  let js=ts.transpileModule(fs.readFileSync(caminho,'utf8'),{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText
    .replaceAll("'firebase/firestore'",JSON.stringify(import.meta.resolve('firebase/firestore')));
  if(caminho==='services/exclusaoMorador.ts')js=js.replaceAll("'./unidades'",JSON.stringify(fonteTS('services/unidades.ts')));
  return 'data:text/javascript;base64,'+Buffer.from(js).toString('base64');
}
const carregarTS=caminho=>import(fonteTS(caminho));
const {repararMeuDiretorio}=await carregarTS('services/diretorio.ts');
const {removerDadosMorador}=await carregarTS('services/exclusaoMorador.ts');
const {erroNovaSenha}=await carregarTS('utils/senha.ts');
const {verificarVagaPortaria,LIMITE_PORTARIA,dadosSegundaPortaria}=await carregarTS('services/portarias.ts');
const {chaveUnidade,verificarUnidade,sincronizarUnidadesPortaria,prepararMudancaUnidade,reservarUnidade,UNIDADE_OCUPADA}=await carregarTS('services/unidades.ts');
assert.equal(erroNovaSenha('Teste123!','Teste123!'),'');
assert.ok(erroNovaSenha('Teste123!','Teste123?'));
assert.ok(erroNovaSenha('abc','abc'));
assert.ok(erroNovaSenha('12345678','12345678'));
import { deleteApp, initializeApp } from 'firebase/app';
import {
  connectAuthEmulator,
  createUserWithEmailAndPassword,
  deleteUser,
  getAuth,
  GoogleAuthProvider,
  signInWithCredential,
  reload,
  sendEmailVerification,
  signInWithEmailAndPassword,
  signOut,
} from 'firebase/auth';
import {
  collection,
  connectFirestoreEmulator,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  getFirestore,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  terminate,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';

const PROJECT_ID = 'demo-cegonha';
const CONDOMINIO_ID = 'G7CJ785';
const OUTRO_CONDOMINIO_ID = 'X2YH456';
const SENHA = 'Teste123!';
const PORTARIA_EMAIL = 'portaria-vinculo@cegonha.test';
const MORADOR_EMAIL = 'morador-vinculo@cegonha.test';
const OUTRA_PORTARIA_EMAIL = 'portaria-outro-condominio@cegonha.test';

const app = initializeApp({
  apiKey: 'demo-api-key',
  authDomain: `${PROJECT_ID}.firebaseapp.com`,
  projectId: PROJECT_ID,
});
const auth = getAuth(app);
const db = getFirestore(app);

connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
connectFirestoreEmulator(db, '127.0.0.1', 8080);

async function entrar(email) {
  await signOut(auth).catch(() => {});
  return signInWithEmailAndPassword(auth, email, SENHA);
}

async function confirmarEmailNoEmulador(user) {
  await sendEmailVerification(user);
  const resposta = await fetch(`http://127.0.0.1:9099/emulator/v1/projects/${PROJECT_ID}/oobCodes`);
  const dados = await resposta.json();
  const codigo = [...(dados.oobCodes || [])]
    .reverse()
    .find(item => item.email === user.email && item.requestType === 'VERIFY_EMAIL');
  if (!codigo?.oobLink) throw new Error(`Código de verificação não encontrado para ${user.email}`);
  const verificacao = await fetch(codigo.oobLink);
  if (!verificacao.ok) throw new Error(`Falha ao confirmar e-mail no Auth Emulator: ${verificacao.status}`);
  await reload(user);
  await user.getIdToken(true);
}

try {
  // 1) Portaria cria o condomínio e seu próprio perfil.
  const portariaCred = await createUserWithEmailAndPassword(auth, PORTARIA_EMAIL, SENHA);
  const portariaUid = portariaCred.user.uid;
  await assert.rejects(
    setDoc(doc(db, 'condominios', CONDOMINIO_ID), {
      nome: 'Tentativa antes da verificação',
      codigo: CONDOMINIO_ID,
      codigoExibicao: 'G7C-J785',
      criadoPor: portariaUid,
      criadoEm: serverTimestamp(),
    }),
    erro => String(erro?.code || '').includes('permission-denied'),
    'Conta de e-mail ainda não verificado não pode gravar dados protegidos.',
  );
  await confirmarEmailNoEmulador(portariaCred.user);
  await setDoc(doc(db, 'condominios', CONDOMINIO_ID), {
    nome: 'Condomínio Teste',
    codigo: CONDOMINIO_ID,
    codigoExibicao: 'G7C-J785',
    criadoPor: portariaUid,
    criadoEm: serverTimestamp(),
  });
  await setDoc(doc(db, 'usuarios', portariaUid), {
    nome: 'Portaria Teste',
    email: PORTARIA_EMAIL,
    tipo: 'porteiro',
    condominioId: CONDOMINIO_ID,
    condominioNome: 'Condomínio Teste',
    condominioCodigo: 'G7C-J785',
  });
  await setDoc(doc(db, 'diretorioUsuarios', portariaUid), {
    uid: portariaUid,
    nome: 'Portaria Teste',
    tipo: 'porteiro',
    condominioId: CONDOMINIO_ID,
    bloco: '',
    apartamento: '',
    atualizadoEm: serverTimestamp(),
  });

  // 2) Uma conta nova de morador nasce sem condomínio.
  await signOut(auth);
  const moradorCred = await createUserWithEmailAndPassword(auth, MORADOR_EMAIL, SENHA);
  const moradorUid = moradorCred.user.uid;
  await confirmarEmailNoEmulador(moradorCred.user);
  await setDoc(doc(db, 'usuarios', moradorUid), {
    nome: 'Morador Teste',
    email: MORADOR_EMAIL,
    tipo: 'morador',
    condominioId: '',
    condominioNome: '',
    condominioCodigo: '',
    bloco: 'A',
    apartamento: '101',
  });
  await setDoc(doc(db, 'diretorioUsuarios', moradorUid), {
    uid: moradorUid,
    nome: 'Morador Teste',
    tipo: 'morador',
    condominioId: '',
    bloco: 'A',
    apartamento: '101',
    atualizadoEm: serverTimestamp(),
  });

  const solicitacaoId = `${moradorUid}_${CONDOMINIO_ID}`;
  const solicitacaoRef = doc(db, 'solicitacoesCondominio', solicitacaoId);

  await assert.rejects(
    getDoc(solicitacaoRef),
    erro => String(erro?.code || '').includes('permission-denied'),
    'O get direto de uma solicitação inexistente deveria ser negado pelas regras.',
  );

  const consultaPropria = query(
    collection(db, 'solicitacoesCondominio'),
    where('moradorId', '==', moradorUid),
  );
  const antes = await getDocs(consultaPropria);
  assert.equal(antes.empty, true, 'Conta nova deve consultar suas próprias solicitações sem permission-denied.');

  // 3) Morador pede vínculo e avisa a Portaria no mesmo batch.
  const avisoPortariaRef = doc(collection(db, 'notificacoes'));
  const pedido = writeBatch(db);
  pedido.set(solicitacaoRef, {
    moradorId: moradorUid,
    moradorNome: 'Morador Teste',
    email: MORADOR_EMAIL,
    bloco: 'A',
    apartamento: '101',
    condominioId: CONDOMINIO_ID,
    condominioNome: 'Condomínio Teste',
    condominioCodigo: 'G7C-J785',
    status: 'pendente',
    criadoEm: serverTimestamp(),
    atualizadoEm: serverTimestamp(),
  });
  pedido.set(avisoPortariaRef, {
    destinatarioTipo: 'porteiro',
    condominioId: CONDOMINIO_ID,
    remetenteId: moradorUid,
    remetenteNome: 'Morador Teste',
    referenciaId: solicitacaoId,
    tipo: 'solicitacao_vinculo',
    mensagem: 'Morador Teste solicitou entrada no condomínio · Bloco A · Ap. 101.',
    lidaPor: [],
    criadaEm: serverTimestamp(),
  });
  await pedido.commit();

  assert.equal((await getDocs(consultaPropria)).size, 1, 'Solicitação do morador deve ficar gravada.');

  // 4) Portaria aprova e o Morador recebe a decisão.
  await entrar(PORTARIA_EMAIL);
  const consultaPortaria = query(collection(db, 'solicitacoesCondominio'), where('condominioId', '==', CONDOMINIO_ID));
  assert.equal((await getDocs(consultaPortaria)).size, 1, 'Portaria deve enxergar a solicitação do próprio condomínio.');

  const avisoMoradorRef = doc(collection(db, 'notificacoes'));
  const auditoriaVinculoRef = doc(collection(db, 'auditoria'));
  const aprovacao = writeBatch(db);
  aprovacao.update(solicitacaoRef, {
    status: 'aprovada',
    decididoPorId: portariaUid,
    decididoPorNome: 'Portaria Teste',
    decididoEm: serverTimestamp(),
    atualizadoEm: serverTimestamp(),
  });
  aprovacao.set(avisoMoradorRef, {
    destinatarioTipo: 'morador',
    moradorId: moradorUid,
    condominioId: CONDOMINIO_ID,
    referenciaId: solicitacaoId,
    mensagem: 'Sua solicitação para entrar no condomínio foi aprovada. Abra o Perfil para concluir o vínculo.',
    tipo: 'vinculo',
    lida: false,
    criadaEm: serverTimestamp(),
  });
  aprovacao.set(auditoriaVinculoRef, {
    condominioId: CONDOMINIO_ID,
    moradorId: moradorUid,
    alvoNome: 'Morador Teste',
    atorId: portariaUid,
    atorNome: 'Portaria Teste',
    acao: 'vinculo_aprovado',
    criadoEm: serverTimestamp(),
  });
  await aprovacao.commit();

  // 5) Morador conclui o vínculo.
  await entrar(MORADOR_EMAIL);
  assert.equal((await getDoc(solicitacaoRef)).data()?.status, 'aprovada');
  const conclusao = writeBatch(db);
  conclusao.update(doc(db, 'usuarios', moradorUid), {
    condominioId: CONDOMINIO_ID,
    condominioNome: 'Condomínio Teste',
    condominioCodigo: 'G7C-J785',
    vinculoSolicitacaoId: solicitacaoId,
    vinculadoEm: serverTimestamp(),
  });
  conclusao.update(solicitacaoRef, {
    status: 'concluida',
    concluidaEm: serverTimestamp(),
    atualizadoEm: serverTimestamp(),
  });
  await conclusao.commit();
  assert.equal((await getDoc(doc(db, 'usuarios', moradorUid))).data()?.condominioId, CONDOMINIO_ID);
  await setDoc(doc(db, 'diretorioUsuarios', moradorUid), {
    uid: moradorUid,
    nome: 'Morador Teste',
    tipo: 'morador',
    condominioId: CONDOMINIO_ID,
    bloco: 'A',
    apartamento: '101',
    atualizadoEm: serverTimestamp(),
  });

  const enderecoRef=doc(db,'enderecosEntrega',moradorUid);
  const endereco={cep:'96400000',rua:'Rua das Flores',numero:'150',bairro:'Centro',cidade:'Bagé',estado:'RS'};
  const salvarEndereco=writeBatch(db);
  salvarEndereco.update(doc(db,'usuarios',moradorUid),endereco);
  salvarEndereco.set(enderecoRef,{uid:moradorUid,condominioId:CONDOMINIO_ID,...endereco,atualizadoEm:serverTimestamp()});
  await salvarEndereco.commit();
  assert.equal((await getDoc(enderecoRef)).data()?.cep,'96400000');
  await assert.rejects(updateDoc(enderecoRef,{cep:'00000000'}),e=>String(e?.code||'').includes('permission-denied'),'Endereço do índice deve corresponder ao perfil.');
  await assert.rejects(getDocs(query(collection(db,'enderecosEntrega'),where('condominioId','==',CONDOMINIO_ID))),e=>String(e?.code||'').includes('permission-denied'),'Morador não pode listar endereços.');
  // 6) Diretório mínimo: moradores veem dados operacionais, mas não os perfis privados alheios.
  const consultaPessoas = query(collection(db, 'diretorioUsuarios'), where('condominioId', '==', CONDOMINIO_ID));
  const pessoasComoMorador = await getDocs(consultaPessoas);
  assert.equal(pessoasComoMorador.size, 2);
  assert.deepEqual(new Set(pessoasComoMorador.docs.map(d => d.data().tipo)), new Set(['morador', 'porteiro']));
  assert.equal(pessoasComoMorador.docs.some(d => 'cpf' in d.data() || 'telefone' in d.data() || 'email' in d.data()), false, 'Diretório não pode conter CPF, telefone ou e-mail.');

  await assert.rejects(
    getDoc(doc(db, 'usuarios', portariaUid)),
    erro => String(erro?.code || '').includes('permission-denied'),
    'Morador não pode abrir o perfil privado da Portaria.',
  );
  await assert.rejects(
    getDocs(query(collection(db, 'usuarios'), where('condominioId', '==', CONDOMINIO_ID))),
    erro => String(erro?.code || '').includes('permission-denied'),
    'Morador não pode listar perfis privados do condomínio.',
  );
  await assert.rejects(
    updateDoc(doc(db, 'diretorioUsuarios', moradorUid), { nome: 'Nome Forjado', atualizadoEm: serverTimestamp() }),
    erro => String(erro?.code || '').includes('permission-denied'),
    'Usuário não pode falsificar no diretório um nome diferente do próprio perfil privado.',
  );
  await assert.rejects(
    getDocs(query(collection(db, 'solicitacoesCondominio'), where('condominioId', '==', CONDOMINIO_ID))),
    erro => String(erro?.code || '').includes('permission-denied'),
    'Morador vinculado não pode listar solicitações de entrada do condomínio.',
  );

  // 7) Fluxo principal: OCR confirmado -> chegada -> aviso -> código -> retirada.
  await entrar(PORTARIA_EMAIL);
  await assert.rejects(getDoc(doc(db, 'usuarios', moradorUid)), e=>String(e?.code||'').includes('permission-denied'), 'Portaria não pode consultar CPF e perfil privado de outro usuário.');

  assert.equal((await getDocs(query(collection(db,'enderecosEntrega'),where('condominioId','==',CONDOMINIO_ID)))).size,1,'Portaria pode consultar endereços de seu condomínio.');
  await assert.rejects(updateDoc(enderecoRef,{cep:'00000000'}),e=>String(e?.code||'').includes('permission-denied'),'Portaria não altera o endereço de outro usuário.');

  const encomendaInvalidaRef = doc(collection(db, 'encomendas'));
  await assert.rejects(
    setDoc(encomendaInvalidaRef, {
      moradorId: 'uid-inexistente', moradorNome: 'Inexistente', bloco: 'X', apartamento: '0',
      descricao: 'Tentativa inválida', status: 'pendente', porteiroId: portariaUid,
      porteiroNome: 'Portaria Teste', condominioId: CONDOMINIO_ID, codigoReferencia: 'INVALIDA',
      codigoRetirada: '123456', codigoRetiradaConfirmado: false, origem: 'manual',
      recebidaEm: serverTimestamp(), retiradaEm: null, historico: [], lembrete3dEnviado: false,
    }),
    erro => String(erro?.code || '').includes('permission-denied'),
    'Portaria não pode criar encomenda para usuário inexistente ou fora do condomínio.',
  );

  const encomendaRef = doc(collection(db, 'encomendas'));
  const chegadaAvisoRef = doc(collection(db, 'notificacoes'));
  const chegadaAuditoriaRef = doc(collection(db, 'auditoria'));
  const codigoRetirada = '482731';
  const chegada = writeBatch(db);
  chegada.set(encomendaRef, {
    moradorId: moradorUid,
    moradorNome: 'Morador Teste',
    bloco: 'A',
    apartamento: '101',
    descricao: 'Caixa de teste do fluxo principal',
    status: 'pendente',
    porteiroId: portariaUid,
    porteiroNome: 'Portaria Teste',
    condominioId: CONDOMINIO_ID,
    codigoReferencia: 'TESTE001',
    codigoPrivado: true,
    codigoRetiradaConfirmado: false,
    origem: 'ocr',
    recebidaEm: serverTimestamp(),
    retiradaEm: null,
    moradorNotificadoEm: serverTimestamp(),
    historico: [],
    lembrete3dEnviado: false,
  });
  const codigoRef=doc(db,'codigosRetirada',encomendaRef.id);
  chegada.set(codigoRef,{codigo:codigoRetirada,moradorId:moradorUid,condominioId:CONDOMINIO_ID});
  chegada.set(chegadaAvisoRef, {
    destinatarioTipo: 'morador',
    moradorId: moradorUid,
    condominioId: CONDOMINIO_ID,
    encomendaId: encomendaRef.id,
    referenciaId: encomendaRef.id,
    mensagem: 'Sua encomenda chegou à portaria. Abra os detalhes para consultar o código de retirada.',
    tipo: 'chegada',
    lida: false,
    criadaEm: serverTimestamp(),
  });
  chegada.set(chegadaAuditoriaRef, {
    encomendaId: encomendaRef.id,
    condominioId: CONDOMINIO_ID,
    moradorId: moradorUid,
    alvoNome: 'Morador Teste',
    atorId: portariaUid,
    atorNome: 'Portaria Teste',
    acao: 'chegada_registrada',
    criadoEm: serverTimestamp(),
  });
  await chegada.commit();
  await assert.rejects(getDoc(codigoRef),e=>String(e?.code||'').includes('permission-denied'),'Portaria não pode ler código privado.');

  await assert.rejects(
    updateDoc(encomendaRef, { codigoRetirada: '000000' }),
    erro => String(erro?.code || '').includes('permission-denied'),
    'Nem a Portaria pode trocar o código de retirada depois da criação.',
  );
  await assert.rejects(
    updateDoc(encomendaRef, { moradorId: portariaUid }),
    erro => String(erro?.code || '').includes('permission-denied'),
    'Nem a Portaria pode transferir uma encomenda para outro usuário alterando o documento.',
  );
  await assert.rejects(
    deleteDoc(encomendaRef),
    erro => String(erro?.code || '').includes('permission-denied'),
    'Encomendas são registros de auditoria e não podem ser apagadas pelo cliente.',
  );

  // O teste não chama OCR.Space externo; valida a persistência que ocorre depois
  // de a Portaria confirmar o resultado reconhecido no app.
  const ocrTesteRef = doc(collection(db, 'ocrTestes'));
  await setDoc(ocrTesteRef, {
    condominioId: CONDOMINIO_ID,
    porteiroId: portariaUid,
    porteiroNome: 'Portaria Teste',
    encomendaId: encomendaRef.id,
    tipoTexto: 'impresso',
    iluminacao: 'boa',
    tempoMs: 350,
    topCandidatoId: moradorUid,
    topScore: 98,
    moradorConfirmadoId: moradorUid,
    moradorConfirmadoNome: 'Morador Teste',
    acertoTop1: true,
    criadoEm: serverTimestamp(),
  });

  await entrar(MORADOR_EMAIL);
  const recebida = await getDoc(encomendaRef);
  assert.equal(recebida.exists(), true, 'Morador deve conseguir ler a própria encomenda.');
  assert.equal(recebida.data()?.codigoRetirada, undefined);
  assert.equal((await getDoc(codigoRef)).data()?.codigo,codigoRetirada,'Morador lê seu código privado.');
  assert.equal(recebida.data()?.status, 'pendente');
  const avisosMorador = await getDocs(query(collection(db, 'notificacoes'), where('moradorId', '==', moradorUid)));
  assert.equal(avisosMorador.docs.some(d => d.data().tipo === 'chegada' && d.data().encomendaId === encomendaRef.id), true, 'Chegada deve gerar aviso para o Morador.');

  // Morador informa que retirou: a Portaria recebe uma solicitação vinculada à encomenda.
  const interacaoRetiradaRef = doc(db, 'encomendas', encomendaRef.id, 'interacoes', 'retirada');
  const avisoRetiradaPortariaRef = doc(collection(db, 'notificacoes'));
  const pedidoRetirada = writeBatch(db);
  pedidoRetirada.set(interacaoRetiradaRef, {
    tipo: 'retirada_solicitada',
    status: 'pendente',
    encomendaId: encomendaRef.id,
    condominioId: CONDOMINIO_ID,
    moradorId: moradorUid,
    moradorNome: 'Morador Teste',
    codigoReferencia: 'TESTE001',
    criadaEm: serverTimestamp(),
  });
  pedidoRetirada.set(avisoRetiradaPortariaRef, {
    destinatarioTipo: 'porteiro',
    condominioId: CONDOMINIO_ID,
    encomendaId: encomendaRef.id,
    referenciaId: 'retirada',
    remetenteId: moradorUid,
    remetenteNome: 'Morador Teste',
    mensagem: 'Morador Teste informou que retirou a encomenda #TESTE001. Confirme a retirada na portaria.',
    tipo: 'retirada_solicitada',
    lidaPor: [],
    criadaEm: serverTimestamp(),
  });
  await pedidoRetirada.commit();

  await entrar(PORTARIA_EMAIL);
  assert.equal((await getDoc(interacaoRetiradaRef)).data()?.status, 'pendente');
  assert.equal(codigoRetirada, '482731', 'O fluxo de confirmação deve trabalhar com o mesmo código exibido ao morador.');

  await assert.rejects(updateDoc(encomendaRef,{status:'retirada',codigoRetiradaConfirmado:true,retiradaPorId:portariaUid,retiradaPorNome:'Portaria Teste'}),e=>String(e?.code||'').includes('permission-denied'),'O cliente não pode confirmar retirada diretamente.');
  const confirmar = async codigo=>{
    const batch=writeBatch(db);
    batch.update(encomendaRef,{status:'retirada',retiradaEm:serverTimestamp(),retiradaPorId:portariaUid,retiradaPorNome:'Portaria Teste',retiradaRecebedorNome:'Morador Teste',codigoRetiradaConfirmado:true,codigoValidacao:codigo});
    batch.update(interacaoRetiradaRef,{status:'confirmada',confirmadaEm:serverTimestamp(),confirmadaPorId:portariaUid,confirmadaPorNome:'Portaria Teste'});
    batch.set(doc(db,'notificacoes','retirada_'+encomendaRef.id),{destinatarioTipo:'morador',moradorId:moradorUid,condominioId:CONDOMINIO_ID,encomendaId:encomendaRef.id,referenciaId:encomendaRef.id,mensagem:'Retirada confirmada.',tipo:'retirada',lida:false,criadaEm:serverTimestamp()});
    await batch.commit();
  };
  await assert.rejects(confirmar('000000'),e=>String(e?.code||'').includes('permission-denied'),'Código incorreto não confirma retirada.');
  await confirmar(codigoRetirada);

  await entrar(MORADOR_EMAIL);
  const retiradaFinal = await getDoc(encomendaRef);
  assert.equal(retiradaFinal.data()?.status, 'retirada', 'Retirada deve ficar persistida.');
  assert.equal(retiradaFinal.data()?.codigoRetiradaConfirmado, true, 'Confirmação do código deve ficar registrada.');
  assert.equal(retiradaFinal.data()?.retiradaRecebedorNome, 'Morador Teste', 'Nome de quem retirou deve poder ser registrado.');
  const avisosDepoisRetirada = await getDocs(query(collection(db, 'notificacoes'), where('moradorId', '==', moradorUid)));
  assert.equal(avisosDepoisRetirada.docs.some(d => d.data().tipo === 'retirada' && d.data().encomendaId === encomendaRef.id), true, 'Retirada deve gerar aviso para o Morador.');

  // 8) Mural: banimento bloqueia publicação, desbanimento restaura e denúncia é registrada.
  await entrar(PORTARIA_EMAIL);
  const banimentoRef = doc(db, 'muralBanidos', `${CONDOMINIO_ID}_${moradorUid}`);
  await setDoc(banimentoRef, {
    usuarioId: moradorUid,
    usuarioNome: 'Morador Teste',
    condominioId: CONDOMINIO_ID,
    ativo: true,
    banidoPorId: portariaUid,
    banidoPorNome: 'Portaria Teste',
    banidoEm: serverTimestamp(),
    atualizadoEm: serverTimestamp(),
  }, { merge: true });
  assert.equal((await getDoc(banimentoRef)).data()?.ativo, true);
  assert.equal((await getDocs(query(collection(db, 'muralBanidos'), where('condominioId', '==', CONDOMINIO_ID)))).size, 1);

  await entrar(MORADOR_EMAIL);
  const publicacaoBloqueada = doc(collection(db, 'mural'));
  await assert.rejects(
    setDoc(publicacaoBloqueada, {
      condominioId: CONDOMINIO_ID,
      autorId: moradorUid,
      autorNome: 'Morador Teste',
      autorTipo: 'morador',
      texto: 'Publicação que deve ser bloqueada enquanto o perfil está banido.',
      criadoEm: serverTimestamp(),
      criadoEmCliente: Date.now(),
    }),
    erro => String(erro?.code || '').includes('permission-denied'),
  );

  await entrar(PORTARIA_EMAIL);
  await setDoc(banimentoRef, {
    usuarioId: moradorUid,
    usuarioNome: 'Morador Teste',
    condominioId: CONDOMINIO_ID,
    ativo: false,
    banidoPorId: '',
    banidoPorNome: '',
    desbanidoPorId: portariaUid,
    desbanidoPorNome: 'Portaria Teste',
    desbanidoEm: serverTimestamp(),
    atualizadoEm: serverTimestamp(),
  }, { merge: true });
  assert.equal((await getDoc(banimentoRef)).data()?.ativo, false);

  await entrar(MORADOR_EMAIL);
  const publicacaoLiberada = doc(collection(db, 'mural'));
  await setDoc(publicacaoLiberada, {
    condominioId: CONDOMINIO_ID,
    autorId: moradorUid,
    autorNome: 'Morador Teste',
    autorTipo: 'morador',
    texto: 'Publicação permitida depois do desbanimento.',
    criadoEm: serverTimestamp(),
    criadoEmCliente: Date.now(),
  });
  assert.equal((await getDoc(publicacaoLiberada)).exists(), true);

  await entrar(PORTARIA_EMAIL);
  const denunciaRef = doc(collection(db, 'muralDenunciasAnonimas'));
  const denunciaBatch = writeBatch(db);
  denunciaBatch.set(denunciaRef, {
    condominioId: CONDOMINIO_ID, comentarioId: publicacaoLiberada.id,
    comentarioTexto: 'Publicação permitida depois do desbanimento.',
    autorId: moradorUid, autorNome: 'Morador Teste', autorTipo: 'morador',
    motivo: 'Outro motivo', detalhes: '', criadoEm: serverTimestamp(), status: 'pendente',
  });
  denunciaBatch.set(doc(db,'muralDenunciaAutores',denunciaRef.id),{uid:portariaUid,condominioId:CONDOMINIO_ID});
  denunciaBatch.set(doc(db,'notificacoes','denuncia_'+denunciaRef.id),{destinatarioTipo:'porteiro',condominioId:CONDOMINIO_ID,referenciaId:denunciaRef.id,tipo:'denuncia',mensagem:'Nova denúncia anônima no mural.',lidaPor:[],criadaEm:serverTimestamp()});
  await denunciaBatch.commit();
  const denuncia = (await getDoc(denunciaRef)).data();
  assert.equal(denuncia.status,'pendente');
  assert.equal('denuncianteId' in denuncia,false);
  assert.equal('denuncianteNome' in denuncia,false);

  // 9) Isolamento: uma Portaria de outro condomínio não acessa dados do primeiro.
  await signOut(auth);
  const outraPortariaCred = await createUserWithEmailAndPassword(auth, OUTRA_PORTARIA_EMAIL, SENHA);
  const outraPortariaUid = outraPortariaCred.user.uid;
  await confirmarEmailNoEmulador(outraPortariaCred.user);
  await setDoc(doc(db, 'condominios', OUTRO_CONDOMINIO_ID), {
    nome: 'Outro Condomínio',
    codigo: OUTRO_CONDOMINIO_ID,
    codigoExibicao: 'X2Y-H456',
    criadoPor: outraPortariaUid,
    criadoEm: serverTimestamp(),
  });
  await setDoc(doc(db, 'usuarios', outraPortariaUid), {
    nome: 'Outra Portaria',
    email: OUTRA_PORTARIA_EMAIL,
    tipo: 'porteiro',
    condominioId: OUTRO_CONDOMINIO_ID,
    condominioNome: 'Outro Condomínio',
    condominioCodigo: 'X2Y-H456',
  });

  await assert.rejects(
    getDoc(encomendaRef),
    erro => String(erro?.code || '').includes('permission-denied'),
    'Portaria de outro condomínio não pode ler encomendas alheias.',
  );
  await assert.rejects(
    getDoc(doc(db, 'usuarios', moradorUid)),
    erro => String(erro?.code || '').includes('permission-denied'),
    'Portaria de outro condomínio não pode abrir o perfil de um morador alheio.',
  );

  await assert.rejects(getDoc(enderecoRef),e=>String(e?.code||'').includes('permission-denied'),'Portaria de outro condomínio não pode consultar endereço.');
  await entrar(MORADOR_EMAIL);
  const renomear=writeBatch(db);
  renomear.update(doc(db,'usuarios',moradorUid),{nome:'Morador Atualizado'});
  renomear.update(doc(db,'diretorioUsuarios',moradorUid),{nome:'Morador Atualizado',atualizadoEm:serverTimestamp()});
  await renomear.commit();
  await entrar(PORTARIA_EMAIL);
  assert.equal((await getDoc(doc(db,'diretorioUsuarios',moradorUid))).data()?.nome,'Morador Atualizado');
  assert.equal((await getDoc(encomendaRef)).data()?.moradorNome,'Morador Teste','Histórico original permanece preservado.');
  // Restaura a fixture compartilhada para os testes seguintes de comunidade.
  await entrar(MORADOR_EMAIL);
  const restaurar=writeBatch(db);
  restaurar.update(doc(db,'usuarios',moradorUid),{nome:'Morador Teste'});
  restaurar.update(doc(db,'diretorioUsuarios',moradorUid),{nome:'Morador Teste',atualizadoEm:serverTimestamp()});
  await restaurar.commit();
  // Contas antigas e login federado: token sintético APENAS no emulador.
  const entrarGoogle=async(sub,email)=>{
    await signOut(auth);
    return signInWithCredential(auth,GoogleAuthProvider.credential(JSON.stringify({sub,email,email_verified:true})));
  };
  const googleEmail='google-morador@cegonha.test';
  const google=await entrarGoogle('google-morador-teste',googleEmail);
  const googleUid=google.user.uid;
  assert.equal(google.user.emailVerified,true);
  assert.equal(google.user.providerData.some(p=>p.providerId==='google.com'),true);
  // Novo perfil Google sem vínculo não é público para o condomínio.
  await setDoc(doc(db,'usuarios',googleUid),{nome:'  Morador Google  ',email:googleEmail,tipo:'morador',condominioId:'',bloco:null,apartamento:null});
  await repararMeuDiretorio(db,googleUid);
  assert.equal((await getDoc(doc(db,'diretorioUsuarios',googleUid))).data()?.bloco,'');
  await entrar(PORTARIA_EMAIL);
  assert.equal((await getDocs(consultaPessoas)).size,2,'Pessoa sem vínculo não aparece.');
  await assert.rejects(getDoc(doc(db,'diretorioUsuarios',googleUid)),e=>String(e?.code||'').includes('permission-denied'));
  await entrarGoogle('google-morador-teste',googleEmail);
  assert.equal(auth.currentUser.uid,googleUid,'O retorno ao Google usa a mesma conta.');
  await updateDoc(doc(db,'usuarios',googleUid),{bloco:'',apartamento:''});
  const req=doc(db,'solicitacoesCondominio',googleUid+'_'+CONDOMINIO_ID);
  await setDoc(req,{moradorId:googleUid,moradorNome:'  Morador Google  ',email:googleEmail,bloco:'',apartamento:'',condominioId:CONDOMINIO_ID,condominioNome:'Condomínio Teste',condominioCodigo:'G7C-J785',status:'pendente',solicitanteTipo:'morador',criadoEm:serverTimestamp(),atualizadoEm:serverTimestamp()});
  await entrar(PORTARIA_EMAIL);
  await updateDoc(req,{status:'aprovada',decididoPorId:portariaUid,decididoPorNome:'Portaria Teste',decididoEm:serverTimestamp(),atualizadoEm:serverTimestamp()});
  await entrarGoogle('google-morador-teste',googleEmail);
  const ingresso=writeBatch(db);
  ingresso.update(doc(db,'usuarios',googleUid),{condominioId:CONDOMINIO_ID,condominioNome:'Condomínio Teste',condominioCodigo:'G7C-J785',vinculoSolicitacaoId:req.id,vinculadoEm:serverTimestamp(),bloco:' B ',apartamento:' 202 '});
  ingresso.update(req,{status:'concluida',concluidaEm:serverTimestamp(),atualizadoEm:serverTimestamp()});
  await ingresso.commit();
  await repararMeuDiretorio(db,googleUid);
  const indiceGoogle=(await getDoc(doc(db,'diretorioUsuarios',googleUid))).data();
  assert.equal(indiceGoogle.nome,'  Morador Google  ');
  assert.equal(indiceGoogle.bloco,' B ');
  assert.equal(indiceGoogle.apartamento,' 202 ');
  assert.equal((await getDocs(consultaPessoas)).size,3,'Morador Google deve aparecer após reparar diretório antigo.');
  await entrar(PORTARIA_EMAIL);
  assert.equal((await getDocs(consultaPessoas)).size,3,'Portaria vê todos os mesmos usuários vinculados.');
  await assert.rejects(getDoc(doc(db,'usuarios',googleUid)),e=>String(e?.code||'').includes('permission-denied'));
  await assert.rejects(repararMeuDiretorio(db,googleUid),e=>String(e?.code||'').includes('permission-denied'),'Portaria não pode reconstruir perfil privado alheio.');
  // Segunda portaria com login Google, em outro condomínio, também tem seu
  // próprio diretório; sua conta não aparece na lista do primeiro condomínio.
  const googlePortaria=await entrarGoogle('google-portaria-teste','google-portaria@cegonha.test');
  const gp=googlePortaria.user.uid;
  const condoGoogle='GGG1234';
  await setDoc(doc(db,'condominios',condoGoogle),{nome:'Google Portaria Teste',codigo:condoGoogle,codigoExibicao:'GGG-1234',criadoPor:gp,criadoEm:serverTimestamp()});
  await setDoc(doc(db,'usuarios',gp),{nome:'Portaria Google',email:googlePortaria.user.email,tipo:'porteiro',condominioId:condoGoogle,condominioNome:'Google Portaria Teste',condominioCodigo:'GGG-1234'});
  await repararMeuDiretorio(db,gp);
  assert.equal((await getDocs(query(collection(db,'diretorioUsuarios'),where('condominioId','==',condoGoogle)))).size,1);
  await assert.rejects(getDocs(consultaPessoas),e=>String(e?.code||'').includes('permission-denied'));
  await entrar(MORADOR_EMAIL);
  assert.equal((await getDocs(consultaPessoas)).size,3);
  // Exclusão real no Auth Emulator com uma entrega pendente.
  const negar=e=>String(e?.code||'').includes('permission-denied');
  await entrar(PORTARIA_EMAIL);
  const entregaExcluida=doc(collection(db,'encomendas'));
  const codigoExcluido=doc(db,'codigosRetirada',entregaExcluida.id);
  const chegadaExcluida=writeBatch(db);
  chegadaExcluida.set(entregaExcluida,{moradorId:googleUid,moradorNome:'  Morador Google  ',bloco:' B ',apartamento:' 202 ',descricao:'Entrega que deve permanecer',status:'pendente',porteiroId:portariaUid,porteiroNome:'Portaria Teste',condominioId:CONDOMINIO_ID,codigoReferencia:'EXCLUSAO1',codigoPrivado:true,codigoRetiradaConfirmado:false,origem:'manual',recebidaEm:serverTimestamp(),retiradaEm:null,historico:[],lembrete3dEnviado:false});
  chegadaExcluida.set(codigoExcluido,{codigo:'123456',moradorId:googleUid,condominioId:CONDOMINIO_ID});
  await chegadaExcluida.commit();
  await assert.rejects(deleteDoc(doc(db,'usuarios',googleUid)),negar,'Portaria não exclui conta alheia.');
  await assert.rejects(setDoc(doc(db,'contasExcluidas',googleUid),{uid:googleUid,condominioId:CONDOMINIO_ID,excluidaEm:serverTimestamp()}),negar);
  await entrarGoogle('google-morador-teste',googleEmail);
  const identificadorTeste=doc(db,'identificadoresUsuarios','email_teste_exclusao');
  await setDoc(identificadorTeste,{uid:googleUid,tipo:'email',chave:identificadorTeste.id,atualizadoEm:serverTimestamp()});
  const previsaoExcluida=doc(collection(db,'previsoes'));
  await setDoc(previsaoExcluida,{moradorId:googleUid,condominioId:CONDOMINIO_ID,descricao:'Previsão antiga'});
  await setDoc(doc(db,'fotosPerfil',googleUid),{foto:'teste'});
  await assert.rejects(deleteDoc(doc(db,'usuarios',googleUid)),negar,'Não pode apagar perfil sem marcador.');
  await assert.rejects(setDoc(doc(db,'contasExcluidas',googleUid),{uid:googleUid,condominioId:CONDOMINIO_ID,excluidaEm:serverTimestamp()}),negar,'Marcador sozinho não vale.');
  await removerDadosMorador(db,googleUid,async()=>[identificadorTeste,doc(db,'identificadoresUsuarios','cpf_ausente_exclusao')]);
  assert.equal((await getDoc(doc(db,'contasExcluidas',googleUid))).exists(),true);
  await assert.rejects(getDoc(doc(db,'usuarios',googleUid)),negar,'Token antigo não acessa perfil.');
  await assert.rejects(setDoc(doc(db,'usuarios',googleUid),{nome:'Conta reativada',email:googleEmail,tipo:'morador',condominioId:''}),negar,'Mesmo UID não recria conta.');
  await assert.rejects(getDoc(codigoExcluido),negar,'Token antigo não lê código privado.');
  await deleteUser(auth.currentUser);
  assert.equal(auth.currentUser,null,'Exclusão do Auth retorna à sessão desconectada.');
  await entrar(PORTARIA_EMAIL);
  const contaMarcada=(await getDoc(doc(db,'contasExcluidas',googleUid))).data();
  assert.deepEqual(Object.keys(contaMarcada).sort(),['condominioId','excluidaEm','uid']);
  const listaDepois=await getDocs(consultaPessoas);
  assert.equal(listaDepois.size,2);
  assert.equal(listaDepois.docs.some(d=>d.id===googleUid),false);
  assert.equal((await getDoc(entregaExcluida)).data()?.status,'pendente','Entrega continua pendente.');
  assert.equal((await getDocs(query(collection(db,'previsoes'),where('condominioId','==',CONDOMINIO_ID),where('moradorId','==',googleUid)))).size,0);
  await assert.rejects(getDoc(codigoExcluido),negar,'Portaria não recebe o código privado.');
  const marcadores=await getDocs(query(collection(db,'contasExcluidas'),where('condominioId','==',CONDOMINIO_ID)));
  assert.equal(marcadores.size,1);
  await entrar(OUTRA_PORTARIA_EMAIL);
  await assert.rejects(getDoc(doc(db,'contasExcluidas',googleUid)),negar);
  await assert.rejects(getDocs(query(collection(db,'contasExcluidas'),where('condominioId','==',CONDOMINIO_ID))),negar);
  await entrar(MORADOR_EMAIL);
  assert.equal((await getDocs(consultaPessoas)).size,2);
  await assert.rejects(getDoc(doc(db,'contasExcluidas',googleUid)),negar);
  // Sem condomínio: exclusão também funciona.
  await signOut(auth);
  const semCondo=await createUserWithEmailAndPassword(auth,'sem-condominio-excluir@cegonha.test',SENHA);
  await confirmarEmailNoEmulador(semCondo.user);
  const semUid=semCondo.user.uid;
  await setDoc(doc(db,'usuarios',semUid),{nome:'Sem condomínio',email:'sem-condominio-excluir@cegonha.test',tipo:'morador',condominioId:''});
  await removerDadosMorador(db,semUid,async()=>[]);
  assert.equal((await getDoc(doc(db,'contasExcluidas',semUid))).data()?.condominioId,'');
  await deleteUser(auth.currentUser);
  await entrar(MORADOR_EMAIL);
  // Sincronização de contas legadas e validação antes de criar outra conta.
  await entrar(PORTARIA_EMAIL);
  await sincronizarUnidadesPortaria(db,CONDOMINIO_ID);
  const unidadeLegada=doc(db,'unidadesOcupadas',chaveUnidade(CONDOMINIO_ID,'A','101'));
  assert.equal((await getDoc(unidadeLegada)).data()?.uid,moradorUid);
  await signOut(auth);
  await assert.rejects(verificarUnidade(db,CONDOMINIO_ID,' a ',' 101 '),e=>e.message===UNIDADE_OCUPADA);
  await verificarUnidade(db,CONDOMINIO_ID,'A','102');
  await verificarUnidade(db,CONDOMINIO_ID,'B','101');
  await assert.rejects(getDoc(unidadeLegada),negar,'Consulta sem sessão não revela o ocupante.');
  await assert.rejects(getDocs(collection(db,'unidadesOcupadas')),negar);
  const novo=await createUserWithEmailAndPassword(auth,'unidade-nova@cegonha.test',SENHA);
  await confirmarEmailNoEmulador(novo.user);
  const novoUid=novo.user.uid;
  const novoRef=doc(db,'usuarios',novoUid);
  const perfilNovo={tipo:'morador',nome:'Morador novo',email:'unidade-nova@cegonha.test',condominioId:'',unidadeCondominioId:CONDOMINIO_ID,bloco:'A',apartamento:'101'};
  await assert.rejects(setDoc(novoRef,perfilNovo),negar,'Não pode criar perfil com unidade reservada sem possuir a reserva.');
  await assert.rejects(runTransaction(db,async tx=>{
    const aplicar=await prepararMudancaUnidade(db,tx,novoUid,{},perfilNovo);
    aplicar();tx.set(novoRef,perfilNovo);
  }),e=>e.message===UNIDADE_OCUPADA);
  assert.equal((await getDoc(novoRef)).exists(),false);
  const livre={...perfilNovo,apartamento:'102'};
  await runTransaction(db,async tx=>{
    const aplicar=await prepararMudancaUnidade(db,tx,novoUid,{},livre);
    aplicar();tx.set(novoRef,livre);
  });
  const refLivre=doc(db,'unidadesOcupadas',chaveUnidade(CONDOMINIO_ID,'A','102'));
  assert.equal((await getDoc(refLivre)).data()?.uid,novoUid);
  await assert.rejects(runTransaction(db,async tx=>{
    const p=(await tx.get(novoRef)).data();
    const aplicar=await prepararMudancaUnidade(db,tx,novoUid,p,{...p,apartamento:'101'});
    aplicar();tx.update(novoRef,{apartamento:'101'});
  }),e=>e.message===UNIDADE_OCUPADA);
  await assert.rejects(updateDoc(novoRef,{apartamento:'101'}),negar);
  await removerDadosMorador(db,novoUid,async()=>[]);
  await deleteUser(auth.currentUser);
  await verificarUnidade(db,CONDOMINIO_ID,'A','102');
  await assert.rejects(verificarUnidade(db,CONDOMINIO_ID,'A','101'),e=>e.message===UNIDADE_OCUPADA);
  await entrar(OUTRA_PORTARIA_EMAIL);
  await sincronizarUnidadesPortaria(db,OUTRO_CONDOMINIO_ID);
  await signOut(auth);
  await verificarUnidade(db,OUTRO_CONDOMINIO_ID,'A','101');
  await entrar(MORADOR_EMAIL);
  // Portaria: uma única vaga adicional, exclusivamente aprovada pelo criador.
  const vaga=doc(db,'portariasCondominio',CONDOMINIO_ID);
  const segundoEmail='segunda-portaria@cegonha.test',terceiroEmail='terceira-portaria@cegonha.test';
  const decisao=(status,uid,nome)=>({status,decididoPorId:uid,decididoPorNome:nome,decididoEm:serverTimestamp(),atualizadoEm:serverTimestamp()});
  async function novoPedidoPortaria(email,nome){
    await signOut(auth);
    await verificarVagaPortaria(db,CONDOMINIO_ID);
    const cred=await createUserWithEmailAndPassword(auth,email,SENHA);
    await confirmarEmailNoEmulador(cred.user);
    const uid=cred.user.uid,ref=doc(db,'usuarios',uid),pedido=doc(db,'solicitacoesCondominio',uid+'_'+CONDOMINIO_ID);
    const perfil={tipo:'porteiro',nome,email,condominioId:'',condominioNome:'',condominioCodigo:'',bloco:'',apartamento:''};
    await assert.rejects(setDoc(ref,{...perfil,condominioId:CONDOMINIO_ID}),negar,'Código não autoriza cadastro direto.');
    await setDoc(ref,perfil);
    await setDoc(pedido,{moradorId:uid,moradorNome:nome,email,bloco:'',apartamento:'',condominioId:CONDOMINIO_ID,condominioNome:'Condomínio Teste',condominioCodigo:'G7C-J785',solicitanteTipo:'porteiro',status:'pendente',criadoEm:serverTimestamp(),atualizadoEm:serverTimestamp()});
    await assert.rejects(getDocs(query(collection(db,'encomendas'),where('condominioId','==',CONDOMINIO_ID))),negar,'Portaria pendente não acessa entregas.');
    await assert.rejects(updateDoc(ref,{condominioId:CONDOMINIO_ID,condominioNome:'Condomínio Teste',condominioCodigo:'G7C-J785',vinculoSolicitacaoId:pedido.id}),negar);
    return {uid,ref,pedido,email,nome};
  }
  const segunda=await novoPedidoPortaria(segundoEmail,'Segunda portaria');
  const terceira=await novoPedidoPortaria(terceiroEmail,'Terceira portaria');
  await assert.rejects(updateDoc(terceira.pedido,decisao('aprovada',terceira.uid,terceira.nome)),negar);
  await assert.rejects(setDoc(vaga,dadosSegundaPortaria(terceira.uid,terceira.uid)),negar);
  await entrar(OUTRA_PORTARIA_EMAIL);
  await assert.rejects(updateDoc(segunda.pedido,decisao('aprovada',outraPortariaUid,'Outra Portaria')),negar);
  await entrar(PORTARIA_EMAIL);
  await updateDoc(terceira.pedido,decisao('rejeitada',portariaUid,'Portaria Teste'));
  await assert.rejects(updateDoc(segunda.pedido,decisao('aprovada',portariaUid,'Portaria Teste')),negar,'Aprovação exige reserva atômica da vaga.');
  await entrar(terceiroEmail);
  await updateDoc(terceira.pedido,{status:'pendente',atualizadoEm:serverTimestamp()});
  await entrar(PORTARIA_EMAIL);
  const aprovar=writeBatch(db);
  aprovar.set(vaga,dadosSegundaPortaria(segunda.uid,portariaUid));
  aprovar.update(segunda.pedido,decisao('aprovada',portariaUid,'Portaria Teste'));
  await aprovar.commit();
  const tentarTerceira=writeBatch(db);
  tentarTerceira.set(vaga,dadosSegundaPortaria(terceira.uid,portariaUid));
  tentarTerceira.update(terceira.pedido,decisao('aprovada',portariaUid,'Portaria Teste'));
  await assert.rejects(tentarTerceira.commit(),negar,'Nem o criador pode autorizar uma terceira portaria.');
  await entrar(segundoEmail);
  await verificarVagaPortaria(db,CONDOMINIO_ID,segunda.uid);
  const vincular=writeBatch(db);
  vincular.update(segunda.ref,{condominioId:CONDOMINIO_ID,condominioNome:'Condomínio Teste',condominioCodigo:'G7C-J785',vinculoSolicitacaoId:segunda.pedido.id,vinculadoEm:serverTimestamp()});
  vincular.update(segunda.pedido,{status:'concluida',concluidaEm:serverTimestamp(),atualizadoEm:serverTimestamp()});
  await vincular.commit();
  await repararMeuDiretorio(db,segunda.uid);
  await getDocs(query(collection(db,'encomendas'),where('condominioId','==',CONDOMINIO_ID)));
  await assert.rejects(updateDoc(terceira.pedido,decisao('rejeitada',segunda.uid,segunda.nome)),negar,'Segunda portaria não decide novos pedidos de portaria.');
  await assert.rejects(updateDoc(vaga,{segundoUid:terceira.uid}),negar);
  await entrar(PORTARIA_EMAIL);
  await updateDoc(terceira.pedido,decisao('rejeitada',portariaUid,'Portaria Teste'));
  await entrar(terceiroEmail);
  await assert.rejects(verificarVagaPortaria(db,CONDOMINIO_ID,terceira.uid),e=>e.message===LIMITE_PORTARIA);
  await assert.rejects(updateDoc(terceira.pedido,{status:'pendente',atualizadoEm:serverTimestamp()}),negar);
  await assert.rejects(getDocs(query(collection(db,'encomendas'),where('condominioId','==',CONDOMINIO_ID))),negar);
  await signOut(auth);
  await assert.rejects(verificarVagaPortaria(db,CONDOMINIO_ID),e=>e.message===LIMITE_PORTARIA);
  await verificarVagaPortaria(db,OUTRO_CONDOMINIO_ID);
  await entrar(MORADOR_EMAIL);
  console.log('Portaria: código sem acesso, aprovação e recusa do criador, limite de duas contas e isolamento validados.');
  console.log('Unidade legada, duplicidade no cadastro e na edição, privacidade e liberação por exclusão validadas.');
  console.log('Confirmação de senha, exclusão autônoma, entrega pendente preservada e isolamento dos marcadores validados.');
  console.log('Login Google simulado, diretório legado, lista dos dois perfis e isolamento validados.');
  console.log('Fluxos de vínculo, pessoas, OCR confirmado, encomenda, notificação, retirada segura, mural, denúncia, banimento e isolamento entre condomínios validados com sucesso.');
} finally {
  await signOut(auth).catch(() => {});
  await terminate(db).catch(() => {});
  await deleteApp(app).catch(() => {});
}
