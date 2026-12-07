type EncomendaResumo = {moradorId?:string;moradorNome?:string;status?:string;recebidaEm?:unknown;retiradaEm?:unknown};
export function timestampMs(valor:unknown):number|null {
  if(valor==null)return null;
  const t=valor instanceof Date?valor.getTime():typeof valor==='number'?valor:typeof (valor as any).toMillis==='function'?(valor as any).toMillis():typeof (valor as any).toDate==='function'?(valor as any).toDate().getTime():NaN;
  return Number.isFinite(t)&&t>=0?t:null;
}
export function mediaRetiradaMinutos(encomendas:EncomendaResumo[]):number|null {
  let soma=0,quantidade=0;
  for(const e of encomendas){
    if(e.status!=='retirada')continue;
    const chegada=timestampMs(e.recebidaEm),retirada=timestampMs(e.retiradaEm);
    if(chegada===null||retirada===null||retirada<chegada)continue;
    soma+=(retirada-chegada)/60000;quantidade++;
  }
  return quantidade?soma/quantidade:null;
}
export function formatarMinutos(valor:number|null):string {
  if(valor===null||!Number.isFinite(valor)||valor<0)return '—';
  const minutos=Math.round(valor),horas=Math.floor(minutos/60),resto=minutos%60;
  if(!horas)return minutos+' min';
  return horas+'h'+(resto?String(resto).padStart(2,'0')+' min':'');
}
export function rankingPendencias(encomendas:EncomendaResumo[],limite=5){
  const mapa=new Map<string,{id:string;nome:string;total:number}>();
  for(const e of encomendas){
    if(e.status!=='pendente'||!e.moradorId)continue;
    const item=mapa.get(e.moradorId)||{id:e.moradorId,nome:e.moradorNome||'Morador',total:0};
    item.total++;mapa.set(item.id,item);
  }
  return [...mapa.values()].sort((a,b)=>b.total-a.total||a.nome.localeCompare(b.nome,'pt-BR')).slice(0,limite);
}

// Aceita registros atuais do Firestore e datas serializadas de versões anteriores.
type EncomendaPortaria = EncomendaResumo & {historico?:unknown;moradorNotificadoEm?:unknown;lembrete3dEnviado?:boolean};
export function dataChegadaPortaria(e:EncomendaPortaria):number|null {
  function ler(valor:unknown):number|null {
    if(typeof valor==='string'){
      const s=valor.trim();
      if(!/^\d{4}-\d{2}-\d{2}(?:T|$)/.test(s))return null;
      const t=Date.parse(s);
      return Number.isFinite(t)&&t>0?t:null;
    }
    if(typeof valor==='number'){
      const t=valor>0&&valor<1e11?valor*1000:valor;
      return Number.isFinite(t)&&t>0?t:null;
    }
    if(valor&&typeof valor==='object'){
      const v=valor as {seconds?:unknown;nanoseconds?:unknown;_seconds?:unknown;_nanoseconds?:unknown};
      const seg=v.seconds??v._seconds;
      const nano=v.nanoseconds??v._nanoseconds??0;
      if(typeof seg==='number'&&typeof nano==='number'&&Number.isFinite(seg)&&seg>0&&Number.isFinite(nano)&&nano>=0&&nano<1e9)return seg*1000+nano/1e6;
    }
    try { const t=timestampMs(valor);return t!==null&&t>0?t:null; } catch {return null;}
  }
  const chegada=ler(e.recebidaEm);
  if(chegada!==null)return chegada;
  const eventos=Array.isArray(e.historico)?e.historico:[];
  const datas=eventos.filter(ev=>ev&&(ev.tipo==='recebida'||ev.tipo==='pendente')).map(ev=>ler(ev.data)).filter((v):v is number=>v!==null);
  if(datas.length)return Math.min(...datas);
  // O aviso é posterior à chegada: se já tem 72h, a entrega também tem.
  return ler(e.moradorNotificadoEm);
}
export function estaNaPortaria(e:EncomendaPortaria):boolean {
  return (e.status==='pendente'||e.status==='recebida')&&!e.retiradaEm;
}
export function encomendaAtrasada(e:EncomendaPortaria,agora=Date.now()):boolean {
  if(!estaNaPortaria(e))return false;
  const chegada=dataChegadaPortaria(e);
  if(chegada!==null)return agora-chegada>=3*24*60*60*1000;
  // Marcador legado gravado apenas depois de três dias aguardando retirada.
  return e.lembrete3dEnviado===true;
}
export function contarEncomendasAtrasadas(encomendas:EncomendaPortaria[],agora=Date.now()):number {
  return encomendas.filter(e=>encomendaAtrasada(e,agora)).length;
}
