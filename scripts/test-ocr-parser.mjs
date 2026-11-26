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
  bloco: null,
  apartamento: null,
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

// Modelos inspirados nas quatro etiquetas fornecidas, com dados inventados.
// Não reproduzir informações pessoais das imagens originais.
const vazio={nome:null,cpf:null,cep:null,rua:null,numero:null,bairro:null,cidade:null,estado:null,bloco:null,apartamento:null};
caso('etiqueta de transportadora com destinatário repetido no rodapé fiscal', 
  'Nádia Ferreira Costa\n(NO20261126164242)\nEndereço: Rua das Acácias, 470\nBelenzinho\nCEP: 03123-010\nCidade de destino : São Paulo, São Paulo\nComplemento : Ap 19 Referência: Rua sem saída\nR\n1 - Saída\nNúmero 987654 Série 8\nChave de acesso\n35261035375314000153550060000000000000000000\nProtocolo de Autorização de uso\n1352644964173 22/10/2026 11:26:08\nRemetente: Loja Exemplo\nCNPJ: 00000000000000\nINSCRIÇÃO ESTADUAL\nDESTINATÁRIO: Nádia Ferreira Costa\nUF: SP', 
  {nome:'Nádia Ferreira Costa',rua:'Rua das Acácias',numero:'470',bairro:'Belenzinho',cep:'03123-010',cidade:'São Paulo',estado:'SP',apartamento:'19',cpf:null});
caso('marketplace com remetente separado e danfe', 
  'DESTINATÁRIO\nSHOPEE\nNádia Ferreira Costa\nRua das Acácias, 470 - AP 19\nSão Paulo - SP\nBairro: Belenzinho\nCEP: 03123-010\nPedido: 87654321\nSAO07\nLSP-07-X\nJNE-01\nCOLETA\nREMETENTE\nCarlos Souza Lima\nRua do Remetente, 888\nBairro Centro\nCEP: 96400-000\nBagé - RS\nDANFE SIMPLIFICADO - ETIQUETA\nNF:384', 
  {nome:'Nádia Ferreira Costa',rua:'Rua das Acácias',numero:'470',apartamento:'19',bairro:'Belenzinho',cep:'03123-010',cidade:'São Paulo',estado:'SP',bloco:null,cpf:null});
caso('somente remetente com rua, bairro e CEP', 'REMETENTE\nCarlos Souza Lima\nRua Maria José, nº 470 - apto 19\nBela Vista - São Paulo - SP\nCep: 01324-010.',vazio);
caso('código de produto sem endereço de entrega', 'X001ABC123\nshiptoolkit.com is the best tool website for\nmaking labels.\nNew ABC-123-XYZ\nMade in Brazil',vazio);
caso('dados fiscais não entram como endereço', 'DESTINATÁRIO: Ana Costa Lima\nDANFE SIMPLIFICADO\nNúmero: 384\nCEP: 12345-678\nUF: SP',{nome:'Ana Costa Lima',numero:null,cep:null,estado:null});
caso('endereço sem rótulo de destinatário', 'Ana Costa Lima\nR. das Flores, nº 150 - apto 19\nCentro - Bagé - RS\nCEP: 96400-000',{nome:'Ana Costa Lima',rua:'R. das Flores',numero:'150',bairro:'Centro',cidade:'Bagé',estado:'RS',apartamento:'19',cep:'96400-000'});
caso('rótulo e nome sem espaços', 'DESTINATÁRIO:Ana Costa Lima\nCEP:96400-000\nRua das Flores, 150',{nome:'Ana Costa Lima',cep:'96400-000',rua:'Rua das Flores',numero:'150'});
caso('destinatário sem endereço mas com remetente completo', 'DESTINATÁRIO: Ana Costa Lima\nREMETENTE\nCarlos Souza Lima\nRua Maria José, 470\nCEP: 01324-010',{nome:'Ana Costa Lima',rua:null,cep:null,numero:null});
caso('CEP com pequenas trocas de caracteres', 'DESTINATÁRIO: Ana Costa Lima\nCEP: 964OO-OOO',{cep:'96400-000'});
caso('cidade escrita por extenso', 'DESTINATÁRIO: Ana Costa Lima\nCidade de destino: Bagé, Rio Grande do Sul',{cidade:'Bagé',estado:'RS'});
caso('sem destinatário legível e sem endereço', 'DESTINATÁRIO\nSHOPEE\nSAO07\nPedido: 12345678\nREMETENTE\nCarlos Souza Lima\nCEP: 01324-010',vazio);
assert.equal(calcularCompatibilidadeOCR(vazio,{nome:'Carlos Souza Lima',cep:'01324-010'},'REMETENTE Carlos Souza Lima'),0,'Remetente não pode ser sugerido pelo texto bruto');
assert.equal(calcularCompatibilidadeOCR({...vazio,cidade:'Bagé',estado:'RS'},{nome:'Ana Costa Lima',cidade:'Bagé',estado:'RS'}),0,'Cidade e estado compartilhados não identificam um morador');
assert.ok(calcularCompatibilidadeOCR({...vazio,cep:'96400-000'},{cep:'96400-000'})<=0.45,'CEP isolado não é uma confirmação');
assert.equal(calcularCompatibilidadeOCR({...vazio,nome:'Ana Costa Lima',cep:'96400-000'},{nome:'Carlos Souza Ferreira',cep:'96400-000'}),0,'Mesmo CEP não corrige nome incompatível');
console.log('Modelos de etiquetas, isolamento de remetente e dados fiscais, CEP imperfeito e ausência de destinatário validados.');

caso('rua com número por extenso e cidade sem hífen', 'DEST1NATÁRIO: Nádia Costa Lima\nRua das Acácias número 470\nCidade: São Paulo SP\nCEP: 03123010',{nome:'Nádia Costa Lima',rua:'Rua das Acácias',numero:'470',cidade:'São Paulo',estado:'SP',cep:'03123-010'});
caso('prioridade para CEP rotulado e não para número solto', 'DESTINATÁRIO: Ana Costa Lima\n12345 678\nCEP: 96400-000\nRua das Flores, 150',{cep:'96400-000',numero:'150'});
caso('logradouro em linha separada', 'DESTINATÁRIO\nAna Costa Lima\nLogradouro:\nRua das Flores\nNúmero: 150\nBairro: Centro\nMunicípio: Bagé\nUF: RS\nCEP\n96400000',{nome:'Ana Costa Lima',rua:'Rua das Flores',numero:'150',bairro:'Centro',cidade:'Bagé',estado:'RS',cep:'96400-000'});
caso('dados no complemento não viram cidade', 'DESTINATÁRIO: Ana Costa Lima\nRua das Flores, 150\nComplemento: Apartamento 22 - RS\nCEP: 96400-000',{cidade:null,estado:null,apartamento:'22'});
caso('sem número', 'DESTINATÁRIO: Ana Costa Lima\nEstrada da Vila, s/n\nBagé - RS',{rua:'Estrada da Vila',numero:'s/n',cidade:'Bagé',estado:'RS'});
caso('endereço com letra no número', 'DESTINATÁRIO: Ana Costa Lima\nRua das Flores, nº 150B - apto 22\nBagé - RS',{rua:'Rua das Flores',numero:'150B',apartamento:'22'});
caso('remetente com erro de reconhecimento', 'REMETENT3\nAna Costa Lima\nRua das Flores, 150\nCEP: 96400-000',vazio);
console.log('Variações de números, rótulos, CEP, município e dados de complemento validadas.');
