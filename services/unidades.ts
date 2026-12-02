import {collection,doc,getDocFromServer,getDocsFromServer,query,runTransaction,serverTimestamp,setDoc,where,type Firestore,type Transaction} from 'firebase/firestore';
type Dados=Record<string,any>;
export const UNIDADE_OCUPADA='Já existe uma conta cadastrada para este bloco e apartamento neste condomínio. Confira os dados ou fale com a portaria.';
export const UNIDADES_PREPARANDO='A portaria precisa abrir o Cegonha atualizado para sincronizar os apartamentos antes de novos cadastros.';
export function chaveUnidade(condominioId:string,bloco:unknown,apartamento:unknown){
  const partes=[String(bloco??'').trim().toUpperCase(),String(apartamento??'').trim().toUpperCase()];
  if(!/^[A-Z0-9]{7}$/.test(condominioId)||partes.some(p=>!p||p.length>30||/[|/]/.test(p)))throw new Error('Informe bloco e apartamento válidos, sem / ou |, com até 30 caracteres.');
  return [condominioId,...partes].join('|');
}
function dadosUnidade(condominioId:string,bloco:unknown,apartamento:unknown,uid:string){
  const chave=chaveUnidade(condominioId,bloco,apartamento);
  const [,b,a]=chave.split('|');
  return {uid,condominioId,bloco:b,apartamento:a};
}
function condo(p:Dados){return String(p.condominioId||p.unidadeCondominioId||'');}
function chavePerfil(p:Dados){if(p.tipo!=='morador'||!condo(p)||!String(p.bloco??'').trim()||!String(p.apartamento??'').trim())return '';return chaveUnidade(condo(p),p.bloco,p.apartamento);}
function negado(e:any){return String(e?.code||'').includes('permission-denied');}
export async function verificarUnidade(db:Firestore,condominioId:string,bloco:unknown,apartamento:unknown,uid=''){
  const chave=chaveUnidade(condominioId,bloco,apartamento);
  if(!(await getDocFromServer(doc(db,'unidadesProntas',condominioId))).exists())throw new Error(UNIDADES_PREPARANDO);
  try{
    const snap=await getDocFromServer(doc(db,'unidadesOcupadas',chave));
    if(snap.exists()&&snap.data().uid!==uid)throw new Error(UNIDADE_OCUPADA);
  }catch(e:any){if(negado(e))throw new Error(UNIDADE_OCUPADA);throw e;}
}
// Todas as leituras ocorrem antes das gravações da transação. O documento de
// ocupação é determinístico; duas contas concorrentes não podem ocupá-lo.
export async function prepararMudancaUnidade(db:Firestore,tx:Transaction,uid:string,anterior:Dados,novo:Dados){
  const antiga=chavePerfil(anterior),nova=chavePerfil(novo);
  let liberar=false;
  if(antiga&&antiga!==nova){
    try{const snap=await tx.get(doc(db,'unidadesOcupadas',antiga));liberar=snap.exists()&&snap.data().uid===uid;}catch(e:any){if(!negado(e))throw e;}
  }
  if(nova){
    try{
      const snap=await tx.get(doc(db,'unidadesOcupadas',nova));
      if(snap.exists()&&snap.data().uid!==uid)throw new Error(UNIDADE_OCUPADA);
    }catch(e:any){if(negado(e))throw new Error(UNIDADE_OCUPADA);throw e;}
  }
  return ()=>{
    if(liberar)tx.delete(doc(db,'unidadesOcupadas',antiga));
    if(nova)tx.set(doc(db,'unidadesOcupadas',nova),dadosUnidade(condo(novo),novo.bloco,novo.apartamento,uid));
  };
}
export async function reservarUnidade(db:Firestore,uid:string,condominioId:string,bloco:unknown,apartamento:unknown){
  await verificarUnidade(db,condominioId,bloco,apartamento,uid);
  await runTransaction(db,async tx=>{
    const ref=doc(db,'usuarios',uid);
    const snap=await tx.get(ref);
    if(!snap.exists()||snap.data().tipo!=='morador')throw new Error('Perfil de morador indisponível.');
    const p=snap.data();
    if(p.condominioId&&p.condominioId!==condominioId)throw new Error('A conta já está vinculada a outro condomínio.');
    const novo={...p,unidadeCondominioId:condominioId};
    const aplicar=await prepararMudancaUnidade(db,tx,uid,p,novo);
    aplicar();tx.update(ref,{unidadeCondominioId:condominioId});
  });
}
// Migração automática das contas existentes, usando o diretório permitido à
// portaria. Não sobrescreve reservas, não lê CPF, e não apaga moradores.
export async function sincronizarUnidadesPortaria(db:Firestore,condominioId:string){
  const pronta=doc(db,'unidadesProntas',condominioId);
  if((await getDocFromServer(pronta)).exists())return;
  const moradores=await getDocsFromServer(query(collection(db,'diretorioUsuarios'),where('condominioId','==',condominioId)));
  for(const item of moradores.docs){
    const p=item.data();
    if(p.tipo!=='morador'||!String(p.bloco??'').trim()||!String(p.apartamento??'').trim())continue;
    const chave=chaveUnidade(condominioId,p.bloco,p.apartamento);
    await runTransaction(db,async tx=>{
      const ref=doc(db,'unidadesOcupadas',chave);
      if(!(await tx.get(ref)).exists())tx.set(ref,dadosUnidade(condominioId,p.bloco,p.apartamento,item.id));
    });
  }
  await setDoc(pronta,{pronta:true});
}
