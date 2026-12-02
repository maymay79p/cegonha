import {prepararMudancaUnidade} from './unidades';
import {collection,doc,getDocsFromServer,query,runTransaction,serverTimestamp,where,writeBatch,type Firestore,type DocumentReference} from 'firebase/firestore';

// Remove somente dados do titular; preserva registros operacionais.
export async function removerDadosMorador(db:Firestore,uid:string,refsIdentificadores:(perfil:Record<string,any>)=>Promise<DocumentReference[]>){
  const colecoes=[['previsoes','moradorId'],['solicitacoesCondominio','moradorId'],['notificacoes','moradorId'],['pushDispositivos','uid']] as const;
  const perfilRef=doc(db,'usuarios',uid);
  await runTransaction(db,async tx=>{
    const p=await tx.get(perfilRef);
    if(!p.exists()||p.data().tipo!=='morador')throw new Error('Somente moradores podem excluir a própria conta por este fluxo.');
  });
  const listas=await Promise.all(colecoes.map(([nome,campo])=>getDocsFromServer(query(collection(db,nome),where(campo,'==',uid)))));
  const refs=listas.flatMap(lista=>lista.docs.map(item=>item.ref));
  while(refs.length>300){
    const batch=writeBatch(db);
    refs.splice(0,100).forEach(ref=>batch.delete(ref));
    await batch.commit();
  }
  await runTransaction(db,async tx=>{
    const p=await tx.get(perfilRef);
    if(!p.exists()||p.data().tipo!=='morador')throw new Error('Perfil indisponível.');
    const perfil=p.data();
    const identificadores=await refsIdentificadores(perfil);
    const liberarUnidade=await prepararMudancaUnidade(db,tx,uid,perfil,{});
    liberarUnidade();
    tx.set(doc(db,'contasExcluidas',uid),{uid,condominioId:perfil.condominioId||'',excluidaEm:serverTimestamp()});
    tx.delete(perfilRef);
    tx.delete(doc(db,'diretorioUsuarios',uid));
    tx.delete(doc(db,'enderecosEntrega',uid));
    tx.delete(doc(db,'fotosPerfil',uid));
    identificadores.forEach(ref=>tx.delete(ref));
    refs.forEach(ref=>tx.delete(ref));
  });
}
