export const CAMPOS_ENDERECO = [
  {chave:'cep',label:'CEP',limite:9},
  {chave:'rua',label:'Rua / logradouro',limite:120},
  {chave:'numero',label:'Número',limite:15},
  {chave:'bairro',label:'Bairro',limite:80},
  {chave:'cidade',label:'Cidade',limite:80},
  {chave:'estado',label:'UF',limite:2},
] as const;
export type Endereco = Record<typeof CAMPOS_ENDERECO[number]['chave'],string>;
export function normalizarEndereco(dados: Partial<Endereco> | Record<string,unknown> = {}): Endereco {
  return {cep:String(dados.cep||'').replace(/\D/g,'').slice(0,8),rua:String(dados.rua||'').trim().slice(0,120),numero:String(dados.numero||'').trim().slice(0,15),bairro:String(dados.bairro||'').trim().slice(0,80),cidade:String(dados.cidade||'').trim().slice(0,80),estado:String(dados.estado||'').trim().toUpperCase().slice(0,2)};
}
export function enderecoValido(dados: Partial<Endereco>) {
  const e=normalizarEndereco(dados);
  return e.cep.length===8 && !!e.rua && !!e.numero && !!e.bairro && !!e.cidade && /^(AC|AL|AP|AM|BA|CE|DF|ES|GO|MA|MT|MS|MG|PA|PB|PR|PE|PI|RJ|RN|RS|RO|RR|SC|SP|SE|TO)$/.test(e.estado);
}
