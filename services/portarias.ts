import {doc,getDocFromServer,type Firestore} from 'firebase/firestore';

export const LIMITE_PORTARIA='Este condomínio já possui duas contas de portaria (ou a segunda vaga já foi aprovada). Não é possível cadastrar outra portaria.';
export async function verificarVagaPortaria(db:Firestore,condominioId:string,uid=''){
  try{
    const snap=await getDocFromServer(doc(db,'portariasCondominio',condominioId));
    if(snap.exists()&&snap.data().segundoUid!==uid)throw new Error(LIMITE_PORTARIA);
  }catch(e:any){
    if(String(e?.code||'').includes('permission-denied'))throw new Error(LIMITE_PORTARIA);
    throw e;
  }
}
export function dadosSegundaPortaria(segundoUid:string,criadorUid:string){
  return {segundoUid,autorizadoPor:criadorUid};
}
