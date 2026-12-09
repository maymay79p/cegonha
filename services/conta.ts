import AsyncStorage from '@react-native-async-storage/async-storage';
import {deleteUser,signOut,type User} from 'firebase/auth';
import {doc,getDoc,serverTimestamp,setDoc} from 'firebase/firestore';
import {removerDadosMorador} from './exclusaoMorador';
import {auth,db} from '../firebase';
import {refsIdentificadoresParaExclusao} from './identificadoresUsuarios';

let finalizacao:{uid:string;promise:Promise<boolean>}|undefined;
export function finalizarAutenticacaoExcluida(user:User):Promise<boolean>{
  if(finalizacao?.uid===user.uid)return finalizacao.promise;
  const promise=(async()=>{
    let removida=false;
    try{if(auth.currentUser?.uid===user.uid){await deleteUser(user);removida=true;}}catch{
    }finally{
      await AsyncStorage.multiRemove(['@cegonha/perfil:'+user.uid,'@cegonha/cadastro-pendente:'+user.uid,'@cegonha/google-role']).catch(()=>{});
      if(auth.currentUser?.uid===user.uid)await signOut(auth);
    }
    return removida;
  })();
  finalizacao={uid:user.uid,promise};
  void promise.finally(()=>{if(finalizacao?.promise===promise)finalizacao=undefined;}).catch(()=>{});
  return promise;
}

export async function excluirMinhaConta():Promise<{authRemovida:boolean;solicitacao:boolean}>{
  const user=auth.currentUser;
  if(!user||!user.emailVerified)throw new Error('Entre com sua conta verificada.');
  const uid=user.uid;
  const perfilRef=doc(db,'usuarios',uid);
  const snap=await getDoc(perfilRef);
  if(!snap.exists())throw new Error('Perfil não encontrado.');
  const perfil=snap.data();
  if(perfil.tipo!=='morador'){
    const ref=doc(db,'solicitacoesExclusaoConta',uid);
    if(!(await getDoc(ref)).exists())await setDoc(ref,{uid,status:'pendente',criadoEm:serverTimestamp()});
    return {authRemovida:false,solicitacao:true};
  }
  await removerDadosMorador(db,uid,refsIdentificadoresParaExclusao);
  const authRemovida=await finalizarAutenticacaoExcluida(user);
  return {authRemovida,solicitacao:false};
}
