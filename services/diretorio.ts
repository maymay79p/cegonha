import {doc,runTransaction,serverTimestamp,type Firestore} from 'firebase/firestore';
type DadosUsuario=Record<string,any>;
export type DadosDiretorioUsuario = {
  uid: string;
  nome: string;
  tipo: 'morador' | 'porteiro';
  condominioId: string;
  bloco: string;
  apartamento: string;
};

// O diretório deve reproduzir os campos do perfil exatamente. Normalizar ou
// truncar apenas a cópia faz as regras recusarem cadastros antigos.
export function dadosDiretorio(uid:string,dados:DadosUsuario):DadosDiretorioUsuario {
  return {uid,nome:dados.nome,tipo:dados.tipo,condominioId:dados.condominioId??'',
    bloco:dados.tipo==='morador'?(dados.bloco??''):'',
    apartamento:dados.tipo==='morador'?(dados.apartamento??''):''};
}

export async function repararMeuDiretorio(db:Firestore,uid:string){
  const usuarioRef=doc(db,'usuarios',uid);
  const diretorioRef=doc(db,'diretorioUsuarios',uid);
  // Releitura transacional evita regravar um vínculo ou nome antigo se o perfil
  // mudou desde o snapshot. Só grava se o índice realmente estiver diferente.
  return runTransaction(db,async tx=>{
    const perfil=await tx.get(usuarioRef);
    const atual=await tx.get(diretorioRef);
    if(!perfil.exists())return null;
    const p=perfil.data();
    if(!p.nome||!['morador','porteiro'].includes(p.tipo))return null;
    const novo=dadosDiretorio(uid,p);
    const anterior=atual.data();
    if(!anterior||!Object.entries(novo).every(([k,v])=>anterior[k]===v)||Object.keys(anterior).some(k=>!(k in novo)&&k!=='atualizadoEm')){
      tx.set(diretorioRef,{...novo,atualizadoEm:serverTimestamp()});
    }
    return p;
  });
}
