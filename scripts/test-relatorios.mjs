import assert from 'node:assert/strict';
import fs from 'node:fs';
import ts from 'typescript';
const fonte=fs.readFileSync('utils/relatorios.ts','utf8');
const js=ts.transpileModule(fonte,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
const mod={exports:{}};
new Function('module','exports',js)(mod,mod.exports);
const {mediaRetiradaMinutos,formatarMinutos,rankingPendencias,contarEncomendasAtrasadas,encomendaAtrasada,dataChegadaPortaria,estaNaPortaria}=mod.exports;
const base=Date.UTC(2026,10,26);
const e=(min,status='retirada')=>({status,recebidaEm:base,retiradaEm:base+min*60000});
assert.equal(mediaRetiradaMinutos([e(60),e(120),e(-1),e(10,'pendente'),{status:'retirada'}]),90);
assert.equal(mediaRetiradaMinutos([e(0)]),0);
assert.equal(mediaRetiradaMinutos([]),null);
assert.equal(formatarMinutos(90),'1h30 min');
assert.equal(formatarMinutos(60),'1h');
assert.equal(formatarMinutos(0),'0 min');
assert.equal(formatarMinutos(35.3),'35 min');
assert.equal(formatarMinutos(59.8),'1h');
assert.equal(formatarMinutos(null),'—');
assert.deepEqual(rankingPendencias([{status:'pendente',moradorId:'a',moradorNome:'Ana'},{status:'pendente',moradorId:'a',moradorNome:'Ana'},{status:'pendente',moradorId:'b',moradorNome:'Bia'},{status:'retirada',moradorId:'b'}]).map(x=>[x.id,x.total]),[['a',2],['b',1]]);
console.log('Relatórios: média, formatação em minutos e ranking validados.');

const tresDias=3*24*60*60*1000;
const agora=base+tresDias;
const pendente=(recebidaEm)=>({status:'pendente',recebidaEm});
assert.equal(contarEncomendasAtrasadas([pendente(base)],agora),1);
assert.equal(contarEncomendasAtrasadas([pendente(base-1)],agora),1);
assert.equal(contarEncomendasAtrasadas([pendente(base+1)],agora),0);
assert.equal(contarEncomendasAtrasadas([pendente({toMillis:()=>base-1}),pendente({toDate:()=>new Date(base-1)}),pendente(null),pendente('inválida'),pendente(agora+1),{status:'retirada',recebidaEm:base-1},{atrasada:true,recebidaEm:base-1}],agora),2);
assert.equal(contarEncomendasAtrasadas([],agora),0);
console.log('Atrasadas do morador: limite de 72 horas, datas inválidas e retiradas validados.');

const antiga=base-tresDias;
const iso=new Date(antiga).toISOString();
const legadas=[
  pendente({seconds:antiga/1000,nanoseconds:0}),
  pendente({_seconds:antiga/1000,_nanoseconds:0}),
  pendente(iso),
  pendente(antiga/1000),
  {status:'pendente',historico:[{tipo:'prevista',data:'2020-01-01'},{tipo:'recebida',data:iso}]},
  {status:'pendente',moradorNotificadoEm:iso},
  {status:'recebida',recebidaEm:iso},
  {status:'pendente',lembrete3dEnviado:true}
];
assert.equal(contarEncomendasAtrasadas(legadas,agora),8);
assert.equal(dataChegadaPortaria(legadas[0]),antiga);
assert.equal(dataChegadaPortaria(legadas[4]),antiga);
assert.equal(contarEncomendasAtrasadas([...legadas,{status:'retirada',recebidaEm:iso},{status:'pendente',recebidaEm:iso,retiradaEm:base},{status:'prevista',recebidaEm:iso},{status:'pendente',recebidaEm:'inválida'},{status:'pendente',recebidaEm:agora,lembrete3dEnviado:true}],agora),8);
assert.equal(encomendaAtrasada({status:'pendente',recebidaEm:agora-tresDias+1},agora),false);
assert.equal(estaNaPortaria({status:'retirada',recebidaEm:iso}),false);
assert.equal(contarEncomendasAtrasadas(legadas.map(e=>({...e,status:'retirada'})),agora),0);
console.log('Registros antigos: formatos serializados, histórico, lembrete, filtro e retirada validados.');
