import assert from 'node:assert/strict';
import fs from 'node:fs';
import ts from 'typescript';
const js=ts.transpileModule(fs.readFileSync('utils/acessibilidade.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
const mod={exports:{}};
new Function('module','exports',js)(mod,mod.exports);
const a=mod.exports;
assert.deepEqual(a.normalizarPreferencias(null),a.DEFAULTS);
assert.equal(a.normalizarPreferencias({fontScale:1.3,boldText:true,highContrast:'false'}).highContrast,false);
assert.equal(a.normalizarPreferencias({fontScale:1.3,boldText:true}).fontScale,1.3);
assert.equal(a.normalizarPreferencias({fontScale:3}).fontScale,1);
assert.equal(a.tamanhoAcessivel(undefined,1.3),18.2);
assert.equal(a.tamanhoAcessivel(20,1.15),23);
assert.equal(a.pesoAcessivel('bold',false),700);
assert.equal(a.pesoAcessivel('normal',true),600);
assert.equal(a.reduzirMovimento(false,true),true);
assert.equal(a.reduzirMovimento(true,false),true);
assert.equal(a.reduzirMovimento(false,false),false);
assert.equal(a.duracaoAviso(2800,true),4200);
assert.equal(a.duracaoAviso(2800,false),2800);
for(const fundo of ['#A74364','#44383E','#E58CAA','#9D6F82','#FF9BBD','#E4B2C6','#FF9898','#7C173C','#241B20','#8A1F1F']){
  assert.ok(a.contraste(a.corSobreFundo(fundo),fundo)>=4.5,'contraste do texto sobre '+fundo);
}
console.log('Acessibilidade: preferências, escala, peso, movimento, contraste e duração dos avisos validados.');

assert.equal(a.normalizarPreferencias({vibrationFeedback:true}).vibrationFeedback,false,'Preferência antiga de vibração deve ser desativada.');
