import AsyncStorage from '@react-native-async-storage/async-storage';
import {deleteUser,signOut,type User} from 'firebase/auth';
import {collection,doc,getDoc,getDocs,query,serverTimestamp,setDoc,where,writeBatch} from 'firebase/firestore';
import {auth,db} from '../firebase';
import {refsIdentificadoresParaExclusao} from './identificadoresUsuarios';

let finalizacao:{uid:string;promise:Promise<boolean>}|undefined;
export function finalizarAutenticacaoExcluida(user:User):Promise<boolean>{
  if(finalizacao?.uid===user.uid)return finalizacao.promise;
  const promise=(async()=>{
    let removida=false;
    try{if(auth.currentUser?.uid===user.uid){await deleteUser(user);removida=true;}}catch{
      // Firebase pode exigir login recente. O marcador bloqueia o acesso mesmo
      // nesse caso; se a pessoa autenticar novamente, AuthProvider tenta apagar.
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

// Apenas morador: não requer aprovação nem backend pago. O marcador mínimo e
// a remoção do perfil/índices são gravados juntos. Nunca modifica encomendas.
export async function excluirMinhaConta():Promise<{authRemovida:boolean;solicitacao:boolean}>{
  const user=auth.currentUser;
  if(!user||!user.emailVerified)throw new Error('Entre com sua conta verificada.');
  const uid=user.uid;
  const perfilRef=doc(db,'usuarios',uid);
  const snap=await getDoc(perfilRef);
  if(!snap.exists())throw new Error('Perfil não encontrado.');
  const perfil=snap.data();
  if(perfil.tipo!=='morador'){
    // Mantém a solicitação administrativa da Portaria, sem excluir o responsável
    // por um condomínio e sem mudar as permissões dos demais funcionários.
    const ref=doc(db,'solicitacoesExclusaoConta',uid);
    if(!(await getDoc(ref)).exists())await setDoc(ref,{uid,status:'pendente',criadoEm:serverTimestamp()});
    return {authRemovida:false,solicitacao:true};
  }
  const refs=await refsIdentificadoresParaExclusao(perfil);
  // Pedidos de vínculo, previsões e avisos pessoais deixam de aparecer. Lotes
  // pequenos também funcionam no plano Spark. Registros operacionais são mantidos.
  for(const nome of ['previsoes','solicitacoesCondominio','notificacoes']){
    const itens=await getDocs(query(collection(db,nome),where('moradorId','==',uid)));
    for(let i=0;i<itens.docs.length;i+=100){
      const batch=writeBatch(db);
      itens.docs.slice(i,i+100).forEach(item=>batch.delete(item.ref));
      await batch.commit();
    }
  }
  const batch=writeBatch(db);
  batch.set(doc(db,'contasExcluidas',uid),{uid,condominioId:perfil.condominioId||'',excluidaEm:serverTimestamp()});
  batch.delete(perfilRef);
  batch.delete(doc(db,'diretorioUsuarios',uid));
  batch.delete(doc(db,'enderecosEntrega',uid));
  batch.delete(doc(db,'fotosPerfil',uid));
  refs.forEach(ref=>batch.delete(ref));
  await batch.commit();
  const authRemovida=await finalizarAutenticacaoExcluida(user);
  return {authRemovida,solicitacao:false};
}
