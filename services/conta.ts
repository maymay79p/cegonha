import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import { auth, db } from '../firebase';

// Spark não oferece a função administrativa de exclusão. Registra um pedido
// privado para que o responsável pelo projeto processe a remoção no console.
export async function excluirMinhaConta() {
  const user=auth.currentUser;
  if(!user || !user.emailVerified)throw new Error('Entre com sua conta verificada.');
  const ref=doc(db,'solicitacoesExclusaoConta',user.uid);
  if((await getDoc(ref)).exists())return;
  await setDoc(ref,{uid:user.uid,status:'pendente',criadoEm:serverTimestamp()});
}
