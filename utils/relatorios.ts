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

// Atraso do morador: encomenda recebida há mais de 72 horas e ainda pendente.
export function contarEncomendasAtrasadas(encomendas:EncomendaResumo[],agora=Date.now()):number {
  return encomendas.filter(e=>{
    if(e.status!=='pendente')return false;
    const chegada=timestampMs(e.recebidaEm);
    return chegada!==null&&agora-chegada>3*24*60*60*1000;
  }).length;
}
