// Manutenção local, sem Cloud Functions ou faturamento. Requer credencial administrativa
// local (Application Default Credentials). Não execute em produção sem revisar a simulação.
const {initializeApp,applicationDefault}=require('firebase-admin/app');
const {getFirestore,FieldValue}=require('firebase-admin/firestore');
const PROJECT='cegonha-43403';
if(process.env.FIRESTORE_EMULATOR_HOST)throw new Error('Desative o emulador para manutenção do projeto real.');
const aplicar=process.argv.includes('--apply');
initializeApp({projectId:PROJECT,credential:applicationDefault()});
const db=getFirestore();
function diretorio(uid,p){
  if(!['morador','porteiro'].includes(p.tipo)||typeof p.nome!=='string'||!p.nome.trim()||typeof p.condominioId!=='string'||!p.condominioId.trim())return null;
  const bloco=p.tipo==='morador'?(p.bloco??''):'',apartamento=p.tipo==='morador'?(p.apartamento??''):'';
  if(p.nome.length>120||typeof bloco!=='string'||bloco.length>30||typeof apartamento!=='string'||apartamento.length>30)return null;
  return {uid,nome:p.nome,tipo:p.tipo,condominioId:p.condominioId,bloco,apartamento};
}
async function main(){
  const [usuarios,dirs]=await Promise.all([db.collection('usuarios').get(),db.collection('diretorioUsuarios').get()]);
  const atuais=new Map(dirs.docs.map(d=>[d.id,d.data()]));
  let revisar=0,gravados=0,invalidos=0;
  const perfis=new Set(usuarios.docs.map(d=>d.id));
  let semPerfil=0;for(const d of dirs.docs)if(!perfis.has(d.id))semPerfil++;
  for(const d of usuarios.docs){
    const novo=diretorio(d.id,d.data());
    if(!novo){invalidos++;continue;}
    const antigo=atuais.get(d.id);
    if(antigo&&Object.entries(novo).every(([k,v])=>antigo[k]===v)&&Object.keys(antigo).every(k=>k in novo||k==='atualizadoEm'))continue;
    revisar++;
    if(aplicar){
      const ok=await db.runTransaction(async tx=>{
        const perfil=await tx.get(d.ref);
        if(!perfil.exists)return false;
        const atualizado=diretorio(d.id,perfil.data());
        if(!atualizado)return false;
        tx.set(db.collection('diretorioUsuarios').doc(d.id),{...atualizado,atualizadoEm:FieldValue.serverTimestamp()});
        return true;
      });
      if(ok)gravados++;
    }
  }
  console.log(JSON.stringify({projeto:PROJECT,modo:aplicar?'aplicacao':'simulacao',perfis:usuarios.size,diretoriosAusentesOuDesatualizados:revisar,corrigidos:gravados,semVinculoOuInvalidos:invalidos,diretoriosSemPerfil:semPerfil},null,2));
}
main().catch(e=>{console.error('Não foi possível concluir a manutenção:',e.message);process.exitCode=1;});
