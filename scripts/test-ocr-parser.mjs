import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const ts = require('typescript');
const arquivo = path.resolve(process.cwd(), 'utils/ocrParser.ts');
const fonte = fs.readFileSync(arquivo, 'utf8');
const js = ts.transpileModule(fonte, {
  compilerOptions: {
    module: ts.ModuleKind.CommonJS,
    target: ts.ScriptTarget.ES2022,
    esModuleInterop: true,
  },
}).outputText;

const modulo = { exports: {} };
new Function('module', 'exports', 'require', js)(modulo, modulo.exports, require);
const { extrairDadosEtiqueta, calcularCompatibilidadeOCR } = modulo.exports;

function caso(nome, texto, esperado) {
  const atual = extrairDadosEtiqueta(texto);
  for (const [campo, valor] of Object.entries(esperado)) {
    assert.equal(atual[campo], valor, `${nome}: ${campo} esperado ${JSON.stringify(valor)}, recebido ${JSON.stringify(atual[campo])}`);
  }
}

caso('rotulos completos', `
DESTINATÁRIO:
Maria Eduarda da Silva
CPF: 123.456.789-09
BLOCO: A
APARTAMENTO: 203
`, {
  nome: 'Maria Eduarda da Silva',
  cpf: null,
  bloco: 'A',
  apartamento: '203',
});

caso('abreviacoes comuns', `
DEST. João Pedro Souza
CPF 987.654.321-00
BL. B
AP. 404
`, {
  nome: 'João Pedro Souza',
  cpf: null,
  bloco: 'B',
  apartamento: '404',
});

caso('recebedor com valor na linha abaixo', `
RECEBEDOR
Ana Clara Ribeiro
DOC CPF
111.222.333-44
TORRE
2
APT
1205
`, {
  nome: 'Ana Clara Ribeiro',
  cpf: null,
  bloco: '2',
  apartamento: '1205',
});

caso('destinatario tem prioridade sobre remetente', `
REMETENTE
Loja Exemplo Comercio Ltda
RUA CENTRAL 100
DESTINATÁRIO
Carla Mendes Ferreira
CPF: 222.333.444-55
BL C APTO 502
`, {
  nome: 'Carla Mendes Ferreira',
  cpf: null,
  bloco: 'C',
  apartamento: '502',
});

caso('remetente isolado não é destinatário', `
REMETENTE:
Carlos Henrique Moraes
CPF: 333.444.555-66
BL: D
APTO: 77
`, {
  nome: null,
  cpf: null,
  bloco: 'D',
  apartamento: '77',
});

caso('morador abreviado', `
MOR.: Pedro Lucas Martins
CPF Nº 444.555.666-77
BLC E
UNID 908
`, {
  nome: 'Pedro Lucas Martins',
  cpf: null,
  bloco: 'E',
  apartamento: '908',
});

caso('bloco e apartamento combinados', `
Nome do recebedor: Luiza Rocha Alves
CPF: 555.666.777-88
BL/AP: F/303
`, {
  nome: 'Luiza Rocha Alves',
  cpf: null,
  bloco: 'F',
  apartamento: '303',
});

caso('rotulos em linhas separadas', `
CLIENTE
Rafael de Lima Costa
CPF
66677788899
BLOCO
G
APTO
12B
`, {
  nome: 'Rafael de Lima Costa',
  cpf: null,
  bloco: 'G',
  apartamento: '12B',
});

caso('confusao OCR em numero do CPF', `
DESTINATARIA: Bianca Souza Lopes
CPF: 123.456.789-O9
TORRE: 3
AP: 1001
`, {
  nome: 'Bianca Souza Lopes',
  cpf: null,
  bloco: '3',
  apartamento: '1001',
});

caso('endereco nao vira nome', `
DESTINATÁRIO
Marcos Vinicius Nunes
Avenida Sete de Setembro 1200
Bairro Centro
CEP 96400-000
APTO 701
BL 1
`, {
  nome: 'Marcos Vinicius Nunes',
  bloco: '1',
  apartamento: '701',
});

const dadosParciais = extrairDadosEtiqueta(`
RECEB.
Marina Collares
BL A
AP 101
`);
const scoreCorreto = calcularCompatibilidadeOCR(dadosParciais, {
  nome: 'Marina de Souza Collares',
  cpf: '',
  bloco: 'A',
  apartamento: '101',
}, 'RECEB. Marina Collares BL A AP 101');
const scoreErrado = calcularCompatibilidadeOCR(dadosParciais, {
  nome: 'Joana Pereira',
  cpf: '',
  bloco: 'C',
  apartamento: '900',
}, 'RECEB. Marina Collares BL A AP 101');
assert.ok(scoreCorreto > scoreErrado, 'Compatibilidade deve favorecer o morador com nome/endereço compatíveis.');
assert.ok(scoreCorreto >= 0.7, `Compatibilidade esperada >= 0.7, recebida ${scoreCorreto}`);

// Simula a edição manual depois de uma leitura imperfeita. O ranking recalculado
// deve considerar os valores corrigidos, sem depender do texto bruto antigo.
const dadosCorrigidos = {
  nome: 'Ana Clara Ribeiro',
  cpf: null,
  bloco: '2',
  apartamento: '1205',
};
const scoreCorrigidoCerto = calcularCompatibilidadeOCR(dadosCorrigidos, {
  nome: 'Ana Clara Ribeiro',
  cpf: null,
  bloco: '2',
  apartamento: '1205',
}, '');
const scoreCorrigidoErrado = calcularCompatibilidadeOCR(dadosCorrigidos, {
  nome: 'Ana Paula Martins',
  cpf: null,
  bloco: '4',
  apartamento: '305',
}, '');
assert.ok(scoreCorrigidoCerto > 0.95, `Correção manual deveria produzir compatibilidade alta; recebida ${scoreCorrigidoCerto}`);
assert.ok(scoreCorrigidoCerto > scoreCorrigidoErrado, 'Após editar os dados, o morador corrigido deve liderar o ranking.');

console.log('Parser OCR validado: abreviações, recebedor/remetente, CPF, bloco, apartamento, correção manual e ranking de morador.');

caso('endereço completo do destinatário', `DESTINATÁRIO: Maria da Silva
Rua das Flores, 150
BLOCO A APTO 203
CEP 96400-000
Bagé - RS
CPF 123.456.789-09`, {nome:'Maria da Silva',rua:'Rua das Flores',numero:'150',cep:'96400-000',cidade:'Bagé',estado:'RS',cpf:null,bloco:'A',apartamento:'203'});
assert.ok(calcularCompatibilidadeOCR({nome:'Maria da Silva',bloco:'B',apartamento:'999'},{nome:'Maria da Silva',bloco:'A',apartamento:'203'})>0);
assert.ok(calcularCompatibilidadeOCR({nome:'',bloco:'B',apartamento:'203'},{nome:'Maria da Silva',bloco:'A',apartamento:'203'})>0);

caso('bairro e endereço de entrega', 'DESTINATÁRIO: Ana Silva\nRua das Flores, 150\nBairro Centro\nCEP 96400-000\nBagé - RS\nCPF 123.456.789-09',{bairro:'Centro',rua:'Rua das Flores',numero:'150',cep:'96400-000',cidade:'Bagé',estado:'RS',cpf:null});
const enderecoA={cep:'96400000',rua:'R. das Flores',numero:'150',bairro:'Centro',cidade:'Bagé',estado:'RS'};
const etiqueta={nome:null,bloco:null,apartamento:null,cep:'96400-000',rua:'Rua das Flores',numero:'150',bairro:'Centro',cidade:'Bagé',estado:'RS'};
assert.ok(calcularCompatibilidadeOCR(etiqueta,enderecoA)>calcularCompatibilidadeOCR(etiqueta,{cep:'12345678',rua:'Rua Azul',numero:'20',bairro:'Outro',cidade:'Pelotas',estado:'RS'}));
assert.ok(calcularCompatibilidadeOCR({nome:null,bloco:null,apartamento:null,cep:'96400-000'},enderecoA)>0);
