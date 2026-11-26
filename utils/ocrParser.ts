export type DadosEtiquetaOCR = {
  nome: string | null;
  cpf?: string | null;
  cep?: string | null;
  rua?: string | null;
  numero?: string | null;
  bairro?: string | null;
  cidade?: string | null;
  estado?: string | null;
  bloco: string | null;
  apartamento: string | null;
};

const ALIASES_NOME_DESTINO = [
  'nome do destinatario',
  'nome do recebedor',
  'destinatario',
  'destinataria',
  'nome destinatario',
  'nome do destinatário',
  'entregar para',
  'entregar a',
  'entrega para',
  'destino',
  'ship to',
  'recipient',
  'dest',
  'recebedor',
  'recebedora',
  'receb',
  'rec',
  'morador',
  'moradora',
  'mor',
  'cliente',
  'consignatario',
  'consignataria',
  'a/c',
  'aos cuidados',
  'nome',
];

const ALIASES_REMETENTE = [
  'nome do remetente',
  'remetente',
  'sender',
  'ship from',
  'enviado por',
  'origem',
  'rem',
];

const ALIASES_CPF = [
  'cpf do destinatario',
  'cpf do recebedor',
  'documento cpf',
  'doc cpf',
  'cpf',
];

const ALIASES_BLOCO = [
  'bloco',
  'blc',
  'bl',
  'torre',
  'edificio',
  'edif',
  'ed',
];

const ALIASES_APARTAMENTO = [
  'apartamento',
  'apart',
  'apto',
  'apt',
  'ap',
  'unidade',
  'unid',
  'und',
];

const PALAVRAS_NAO_NOME = /\b(?:rua|r\.|avenida|av\.|travessa|tv\.|rodovia|estrada|cep|bairro|cidade|estado|brasil|endereco|endere[cç]o|telefone|fone|celular|cpf|cnpj|bloco|bl\.?|torre|apartamento|apto|apt\.?|ap\.?|unidade|pedido|nota|nf|rastreio|tracking|transportadora|correios|sedex|pac|remetente|destinat[aá]ri[oa]|recebedor|recebedora)\b/i;

function semAcento(valor = '') {
  return valor.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

export function normalizarOCR(valor = '') {
  return semAcento(valor)
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

export function somenteDigitosOCR(valor = '') {
  return valor.replace(/\D/g, '');
}

function canon(valor = '') {
  return semAcento(valor).toLowerCase().replace(/\s+/g, ' ').trim();
}

function limparInicioValor(valor = '') {
  return valor
    .replace(/^\s*(?:[:#=\-–—.]\s*)+/g, '')
    .replace(/^\s*n(?:[º°o]|ro)\.?\s*(?=\d)/i, '')
    .trim();
}

function detectarRotulo(linha: string, aliases: string[]) {
  const original = linha.trim();
  const normalizada = semAcento(original).toLowerCase().replace(/^dest[1l]natari([oa])/,'destinatari$1').replace(/^remetent[e3]/,'remetente');
  for (const alias of [...aliases].sort((a,b)=>b.length-a.length)) {
    const chave = canon(alias).replace(/\s+/g,'\\s+');
    const match = normalizada.match(new RegExp('^'+chave+'(?=$|[\\s:#=.\\-–—/])'));
    if(match)return {encontrou:true,valor:limparInicioValor(original.slice(match[0].length))};
  }
  return { encontrou: false, valor: '' };
}

const RUA = /^(?:(?:endere[cç]o(?: de entrega)?|logradouro)\s*[:\-]?\s*)?(?:rua|r\.?|avenida|av\.?|travessa|tv\.?|alameda|estrada|rodovia|pra[cç]a|largo|viela|passagem|servid[aã]o|quadra)\s+/i;
const FISCAL = /^(?:danfe\b|nota fiscal\b|chave de acesso\b|protocolo de autoriza[cç][aã]o\b|1\s*[-–]\s*sa[ií]da\b|inscri[cç][aã]o estadual\b|c[oó]digo de barras\b|barcode\b)/i;
const META = /^(?:pedido|order|rastreio|tracking|transportadora|shopee|mercado livre|amazon|correios|sedex|pac|coleta|envio previsto|refer[eê]ncia|telefone|fone|celular|cnpj|cpf|nf\b|s[eé]rie\b|emiss[aã]o\b|made in\b|sample\b|shiptoolkit\b|new\b|produto\b|sku\b|qrcode\b|qr code\b|rota\b|hub\b|log[ií]stica\b|c[oó]digo\b|volume\b|peso\b|\(?NO\d)/i;
const ENDERECO_ROTULOS = ['endereco','endereco de entrega','logradouro','cep','bairro','cidade','cidade de destino','municipio','estado','uf','numero','complemento','referencia'];
function ehRotuloConhecido(linha: string) {
  return [ALIASES_NOME_DESTINO, ALIASES_REMETENTE, ALIASES_CPF, ALIASES_BLOCO, ALIASES_APARTAMENTO, ENDERECO_ROTULOS]
    .some(lista => detectarRotulo(linha, lista).encontrou);
}

function limparNome(valor = '') {
  let nome = valor
    .replace(/[|_]+/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/\s*\((?:NO|PEDIDO|ORDER|ID)?\s*\d[\w-]*\)\s*$/i,'')
    .trim();

  nome = nome.split(/\s+(?=(?:cpf|doc(?:umento)?|bloco|bl\.?|torre|apartamento|apto|apt\.?|ap\.?|unidade|cep|endere[cç]o|telefone|fone|celular)\b)/i)[0].trim();
  nome = nome.replace(/^[^A-Za-zÀ-ÿ]+|[^A-Za-zÀ-ÿ'’\- ]+$/g, '').trim();
  return nome;
}

function pareceNome(valor = '') {
  const nome = limparNome(valor);
  if (!nome || nome.length < 4 || nome.length > 80 || !/^[A-Za-zÀ-ÿ'’\- ]+$/.test(nome)) return false;
  if (/\d/.test(nome) || /\s*[-–—,/]\s*[A-Z]{2}$/.test(nome) || PALAVRAS_NAO_NOME.test(nome) || META.test(nome) || FISCAL.test(nome) || RUA.test(nome) || /\b(?:ltda|eireli|comercio|comércio|logistica|logística|express|shipping|sample|website|delivery|referencia|referência)\b/i.test(nome)) return false;
  const palavras = nome.split(/\s+/).filter(Boolean);
  const significativas = palavras.filter(p => semAcento(p).replace(/[^A-Za-z]/g, '').length >= 2);
  return palavras.length >= 2 && significativas.length >= 2;
}

function valorNasProximasLinhas(
  linhas: string[],
  indice: number,
  aliases: string[],
  validar: (valor: string) => string | null,
) {
  for (let deslocamento = 1; deslocamento <= 3; deslocamento += 1) {
    const linha = linhas[indice + deslocamento];
    if (!linha) break;

    const mesmoRotulo = detectarRotulo(linha, aliases);
    if (mesmoRotulo.encontrou && mesmoRotulo.valor) {
      const validado = validar(mesmoRotulo.valor);
      if (validado) return validado;
    }

    if (ehRotuloConhecido(linha) || META.test(linha) || FISCAL.test(linha) || RUA.test(linha)) break;
    const validadoDireto = validar(linha);
    if (validadoDireto) return validadoDireto;

    if (ehRotuloConhecido(linha)) break;
  }
  return null;
}

function extrairNomePorRotulo(linhas: string[], aliases: string[]) {
  for (let i = 0; i < linhas.length; i += 1) {
    const achou = detectarRotulo(linhas[i], aliases);
    if (!achou.encontrou) continue;
    if (achou.valor && pareceNome(achou.valor)) return limparNome(achou.valor);

    const seguinte = valorNasProximasLinhas(linhas, i, aliases, valor => {
      const rotulado = detectarRotulo(valor, ALIASES_NOME_DESTINO);
      const candidato = rotulado.encontrou && rotulado.valor ? rotulado.valor : valor;
      return pareceNome(candidato) ? limparNome(candidato) : null;
    });
    if (seguinte) return seguinte;
  }
  return null;
}

function normalizarNumeroOCR(valor = '') {
  return valor
    .replace(/[OoQq]/g, '0')
    .replace(/[Il|]/g, '1');
}

function blocoDeTrecho(valor = '') {
  const limpo = limparInicioValor(valor).toUpperCase();
  const match = limpo.match(/\b([A-Z0-9]{1,5})\b/);
  if (!match) return null;
  const candidato = match[1];
  if (/^(?:AP|APT|APTO|BL|BLC|TORRE)$/i.test(candidato)) return null;
  return candidato;
}

function apartamentoDeTrecho(valor = '') {
  const limpo = normalizarNumeroOCR(limparInicioValor(valor)).toUpperCase();
  const match = limpo.match(/\b(\d{1,6}[A-Z]?)\b/);
  return match ? match[1] : null;
}

function extrairCampoPorRotulo(
  linhas: string[],
  aliases: string[],
  parser: (valor: string) => string | null,
) {
  for (let i = 0; i < linhas.length; i += 1) {
    const achou = detectarRotulo(linhas[i], aliases);
    if (!achou.encontrou) continue;
    const inline = parser(achou.valor);
    if (inline) return inline;
    const seguinte = valorNasProximasLinhas(linhas, i, aliases, parser);
    if (seguinte) return seguinte;
  }
  return null;
}

function extrairBlocoApartamento(linhas: string[], texto: string) {
  const combinado = semAcento(texto).match(/\b(?:bloco|blc|bl|torre)\.?\s*\/\s*(?:apartamento|apart|apto|apt|ap|unidade|unid|und)\.?\s*[:#=\-]?\s*([a-z0-9]{1,5})\s*[\/\-]\s*(\d{1,6}[a-z]?)\b/i);
  let bloco = combinado?.[1]?.toUpperCase() || null;
  let apartamento = combinado?.[2]?.toUpperCase() || null;

  if (!bloco) bloco = extrairCampoPorRotulo(linhas, ALIASES_BLOCO, blocoDeTrecho);
  if (!apartamento) apartamento = extrairCampoPorRotulo(linhas, ALIASES_APARTAMENTO, apartamentoDeTrecho);

  if (!bloco) {
    const match = semAcento(texto).match(/(?:^|[\s,;|])(?:bloco|blc|bl|torre|edificio|edif|ed)\.?\s*(?:n(?:[oº°]|ro)?\.?)?\s*[:#=\-]?\s*([a-z0-9]{1,5})\b/im);
    if (match) bloco = match[1].toUpperCase();
  }
  if (!apartamento) {
    const match = semAcento(texto).match(/(?:^|[\s,;|])(?:apartamento|apart|apto|apt|ap|unidade|unid|und)\.?\s*(?:n(?:[oº°]|ro)?\.?)?\s*[:#=\-]?\s*(\d{1,6}[a-z]?)\b/im);
    if (match) apartamento = match[1].toUpperCase();
  }

  return { bloco, apartamento };
}

const UF_NOMES:Record<string,string> = {
  acre:'AC',alagoas:'AL',amapa:'AP',amazonas:'AM',bahia:'BA',ceara:'CE','distrito federal':'DF','espirito santo':'ES',goias:'GO',maranhao:'MA','mato grosso':'MT','mato grosso do sul':'MS','minas gerais':'MG',para:'PA',paraiba:'PB',parana:'PR',pernambuco:'PE',piaui:'PI','rio de janeiro':'RJ','rio grande do norte':'RN','rio grande do sul':'RS',rondonia:'RO',roraima:'RR','santa catarina':'SC','sao paulo':'SP',sergipe:'SE',tocantins:'TO'
};
const UFS=new Set(Object.values(UF_NOMES));
const DESTINO_EXPLICITO=ALIASES_NOME_DESTINO.filter(a=>!['nome','cliente','mor','morador','moradora','rec'].includes(a));
function estadoDe(valor:string){
  const v=canon(valor).replace(/\.$/,'');
  return UFS.has(v.toUpperCase())?v.toUpperCase():UF_NOMES[v]||null;
}
function cortarCampos(valor:string){
  return valor.split(/\s+(?=(?:cep|bairro|cidade(?: de destino)?|municipio|munic[ií]pio|estado|uf|complemento|refer[eê]ncia|pedido|cpf|cnpj|telefone|rastreio|remetente|destinat[aá]rio)\s*[:=])/i)[0].replace(/[,;|\s]+$/,'').trim();
}
function campo(linhas:string[],aliases:string[]){
  for(let i=0;i<linhas.length;i++){
    const achou=detectarRotulo(linhas[i],aliases);
    if(!achou.encontrou)continue;
    if(achou.valor)return cortarCampos(achou.valor);
    const prox=linhas[i+1];
    if(prox&&!ehRotuloConhecido(prox)&&!META.test(prox)&&!FISCAL.test(prox))return cortarCampos(prox);
  }
  return null;
}
function cepDe(linhas:string[]){
  // Rótulo explícito sempre vence sequências numéricas avulsas.
  for(const l of linhas){
    const m=l.match(/\bcep\s*[:#=.-]?\s*([0-9OQIL]{5}[-.\s]?[0-9OQIL]{3})(?![0-9])/i);
    if(m){const d=normalizarNumeroOCR(m[1]).replace(/[\s.-]/g,'');if(/^\d{8}$/.test(d))return d.slice(0,5)+'-'+d.slice(5);}
  }
  const valor=campo(linhas,['cep']);
  if(valor){const d=normalizarNumeroOCR(valor).replace(/[\s.-]/g,'');if(/^\d{8}$/.test(d))return d.slice(0,5)+'-'+d.slice(5);}
  for(const l of linhas){
    // Um CEP sem rótulo deve estar em linha própria ou junto ao endereço.
    const n=l.match(/^\s*(\d{5})[- ](\d{3})[.\s]*$/);
    if(n)return n[1]+'-'+n[2];
    if(RUA.test(l)||/\b(?:cidade|bairro|municipio|munic[ií]pio)\b/i.test(l)){
      const m=l.match(/\b(\d{5})-(\d{3})\b/);
      if(m)return m[1]+'-'+m[2];
    }
  }
  return null;
}
function enderecoDe(linhas:string[]){
  let original=linhas.find(l=>RUA.test(l))||campo(linhas,['endereco de entrega','endereco','logradouro'])||'';
  original=original.replace(/^(?:endere[cç]o(?: de entrega)?|logradouro)\s*[:\-]?\s*/i,'');
  let trecho=cortarCampos(original).split(/\s+(?=(?:bloco|blc|bl\.|torre|apartamento|apto|apt\.|ap\.|unidade|complemento|refer[eê]ncia)\b)/i)[0].trim();
  const n=trecho.match(/(?:,\s*|\s+)(?:(?:n[uú]mero|n[º°o]|nro|n\.)\s*[:.]?\s*)?(\d{1,6}[A-Za-z]?|s\/n)(?=\s*(?:[,;–—-]|$))/i);
  let rua=(n?trecho.slice(0,n.index):trecho.split(/[,;]/)[0]).replace(/[,;\s-]+$/,'').trim()||null;
  let numero=n?.[1]||null;
  const separado=campo(linhas,['numero','nº','n°']);
  if(!numero&&separado&&/^(?:\d{1,6}[a-z]?|s\/n)$/i.test(separado))numero=separado;
  // Rua sem número, na linha seguinte.
  if(!numero&&original){
    const i=linhas.findIndex(l=>l.includes(original));
    const prox=linhas[i+1]||'';
    if(i>=0&&/^(?:n[º°o]\s*)?\d{1,6}[a-z]?$/i.test(prox))numero=prox.replace(/^n[º°o]\s*/i,'');
  }
  if(rua&&!/[a-zÀ-ÿ]{2}/i.test(rua))rua=null;
  let bairro=campo(linhas,['bairro','distrito']);
  let cidade=campo(linhas,['cidade de destino','cidade','municipio']);
  let estado=estadoDe(campo(linhas,['estado','uf'])||'');
  function localidade(valor:string){
    const formatado=valor.replace(/\s+([A-Z]{2})\s*$/,(m,uf)=>UFS.has(uf)?' - '+uf:m);
    const partes=formatado.split(/\s*[-–—,/]\s*/).filter(Boolean);
    if(partes.length<2)return null;
    const uf=estadoDe(partes[partes.length-1]);
    if(!uf)return null;
    const city=partes[partes.length-2];
    if(!/^[A-Za-zÀ-ÿ][A-Za-zÀ-ÿ .'-]{1,60}$/.test(city)||META.test(city)||RUA.test(city))return null;
    return {cidade:city,estado:uf,bairro:partes.length>=3?partes.slice(0,-2).join(' - '):null};
  }
  if(cidade){
    const local=localidade(cidade);
    if(local){cidade=local.cidade;estado=estado||local.estado;}
  }
  for(const l of linhas){
    if(RUA.test(l)||META.test(l)||FISCAL.test(l)||detectarRotulo(l,ALIASES_NOME_DESTINO).encontrou||detectarRotulo(l,['complemento','referencia','bairro','estado','uf']).encontrou)continue;
    const v=l.replace(/^(?:cidade(?: de destino)?|munic[ií]pio)\s*[:\-]?\s*/i,'').replace(/\s+CEP\s*[:\-]?.*$/i,'');
    const local=localidade(v);
    if(local){cidade=cidade||local.cidade;estado=estado||local.estado;bairro=bairro||local.bairro;break;}
  }
  // Bairro isolado antes do CEP (layout compacto com endereço na linha anterior).
  if(!bairro){
    const i=linhas.findIndex(l=>/^cep\b/i.test(l));
    const ant=linhas[i-1]||'';
    if(i>0&&RUA.test(linhas[i-2]||'')&&!ehRotuloConhecido(ant)&&!META.test(ant)&&!FISCAL.test(ant)&&!RUA.test(ant)&&/^[A-Za-zÀ-ÿ][A-Za-zÀ-ÿ .'-]{1,45}$/.test(ant))bairro=ant;
  }
  return {cep:cepDe(linhas),rua,numero,bairro,cidade,estado};
}
function linhasDestino(texto:string){
  // Alguns motores juntam rótulos da mesma coluna numa linha.
  const todas=texto.replace(/\r/g,'').split('\n').flatMap(l=>l.replace(/\s+(?=(?:REMETENTE|DESTINAT[AÁ]RIO|SHIP FROM|SHIP TO)\s*:)/gi,'\n').split('\n')).map(v=>v.trim()).filter(Boolean);
  const blocos:string[][]=[];
  let atual:string[]=[];
  let tipo:'neutro'|'destino'|'remetente'|'fiscal'='neutro';
  let destinoFiscal:string|null=null;
  const fechar=()=>{if(atual.length&&(tipo==='neutro'||tipo==='destino'))blocos.push(atual);atual=[];};
  for(const l of todas){
    if(FISCAL.test(l)){fechar();tipo='fiscal';continue;}
    if(detectarRotulo(l,ALIASES_REMETENTE).encontrou){fechar();if(tipo!=='fiscal')tipo='remetente';continue;}
    const dest=detectarRotulo(l,DESTINO_EXPLICITO);
    if(dest.encontrou){
      if(tipo==='fiscal'){if(pareceNome(dest.valor))destinoFiscal=limparNome(dest.valor);continue;}
      if(tipo==='destino'){atual.push(l);continue;}
      fechar();tipo='destino';atual=[l];continue;
    }
    if(tipo==='neutro'||tipo==='destino')atual.push(l);
  }
  fechar();
  const temEndereco=(ls:string[])=>ls.some(l=>RUA.test(l)||detectarRotulo(l,['endereco','logradouro','cep','bairro','cidade de destino']).encontrou);
  const explicitos=blocos.filter(ls=>detectarRotulo(ls[0],DESTINO_EXPLICITO).encontrou);
  const neutros=blocos.filter(ls=>!detectarRotulo(ls[0],DESTINO_EXPLICITO).encontrou);
  // Bloco explícito com endereço tem precedência; nome isolado no rodapé fiscal
  // não deve apagar o endereço de entrega acima.
  const principal=explicitos.find(temEndereco)||explicitos.find(ls=>ls.length>1)||explicitos[0];
  const neutro=neutros.find(temEndereco);
  const limpas=(ls:string[])=>ls.filter(l=>!META.test(l)&&!FISCAL.test(l));
  if(principal){
    if(!temEndereco(principal)&&neutro){
      const nomeExp=extrairNomePorRotulo(principal,ALIASES_NOME_DESTINO);
      const nomeNeutro=neutro.find(l=>pareceNome(l)&&!ehRotuloConhecido(l)&&!META.test(l));
      // Só junta regiões se o nome coincide ou se o topo tem endereço sem nome.
      if(!nomeNeutro||(nomeExp&&similaridadeNomeOCR(nomeExp,nomeNeutro)>=.85))return [...limpas(principal),...limpas(neutro)];
    }
    return limpas(principal);
  }
  if(neutro){
    const ls=limpas(neutro);
    return destinoFiscal?['DESTINATÁRIO: '+destinoFiscal,...ls]:ls;
  }
  if(destinoFiscal)return ['DESTINATÁRIO: '+destinoFiscal];
  // Nome sem endereço só é confiável com um rótulo reconhecido.
  const rotulado=neutros.find(ls=>ls.some(l=>detectarRotulo(l,ALIASES_NOME_DESTINO).encontrou));
  return rotulado?limpas(rotulado):[];
}

export function extrairDadosEtiqueta(texto: string): DadosEtiquetaOCR {
  const linhas=linhasDestino(texto);
  let nome=extrairNomePorRotulo(linhas,ALIASES_NOME_DESTINO);
  if(!nome){
    const i=linhas.findIndex(l=>RUA.test(l)||detectarRotulo(l,['endereco','logradouro']).encontrou);
    if(i>0){
      const anteriores=linhas.slice(Math.max(0,i-3),i).reverse();
      const n=anteriores.find(l=>pareceNome(l)&&!ehRotuloConhecido(l));
      if(n)nome=limparNome(n);
    }
  }
  const {bloco,apartamento}=extrairBlocoApartamento(linhas,linhas.join('\n'));
  return {nome,cpf:null,bloco,apartamento,...enderecoDe(linhas)};
}

function levenshtein(a: string, b: string) {
  const aa = normalizarOCR(a);
  const bb = normalizarOCR(b);
  const matriz = Array.from({ length: bb.length + 1 }, () => Array(aa.length + 1).fill(0));
  for (let i = 0; i <= bb.length; i += 1) matriz[i][0] = i;
  for (let j = 1; j <= aa.length; j += 1) matriz[0][j] = j;
  for (let i = 1; i <= bb.length; i += 1) {
    for (let j = 1; j <= aa.length; j += 1) {
      const custo = bb[i - 1] === aa[j - 1] ? 0 : 1;
      matriz[i][j] = Math.min(matriz[i - 1][j] + 1, matriz[i][j - 1] + 1, matriz[i - 1][j - 1] + custo);
    }
  }
  return matriz[bb.length][aa.length];
}

export function similaridadeNomeOCR(a = '', b = '') {
  const aa = normalizarOCR(a);
  const bb = normalizarOCR(b);
  if (!aa || !bb) return 0;
  if (aa === bb) return 1;
  const base = Math.max(0, 1 - levenshtein(a, b) / Math.max(aa.length, bb.length));

  const tokensA = canon(a).split(/[^a-z0-9]+/).filter(t => t.length >= 2);
  const tokensB = canon(b).split(/[^a-z0-9]+/).filter(t => t.length >= 2);
  const comuns = tokensA.filter(t => tokensB.includes(t)).length;
  const cobertura = Math.min(tokensA.length, tokensB.length) ? comuns / Math.min(tokensA.length, tokensB.length) : 0;
  return Math.max(base, cobertura * 0.92);
}

export function calcularCompatibilidadeOCR(dados: DadosEtiquetaOCR, morador: any, textoBruto = '') {
  const partes: { valor: number; peso: number }[] = [];
  const nomeExtraido = dados.nome ? similaridadeNomeOCR(dados.nome, morador.nome || '') : 0;
  // Nunca procurar nomes no texto integral: pode conter o remetente.
  const nomeScore = nomeExtraido;
  const temNome=dados.nome!=null&&dados.nome.trim()!=='';
  const aptIgual=!!dados.apartamento&&normalizarOCR(dados.apartamento)===normalizarOCR(morador.apartamento||'');
  const cepIgual=!!dados.cep&&somenteDigitosOCR(dados.cep)===somenteDigitosOCR(morador.cep||'');
  // Um nome incompatível não deve ganhar só por morar no mesmo prédio.
  if(temNome&&nomeScore<0.50)return 0;
  if (dados.nome || nomeScore > 0) partes.push({ valor: nomeScore >= 0.45 ? nomeScore : 0, peso: 0.55 });
  if (dados.bloco) partes.push({ valor: normalizarOCR(dados.bloco) === normalizarOCR(morador.bloco || '') ? 1 : 0, peso: 0.10 });
  if (dados.apartamento) partes.push({ valor: normalizarOCR(dados.apartamento) === normalizarOCR(morador.apartamento || '') ? 1 : 0, peso: 0.35 });
  // Endereço auxilia na identificação; nomes e unidades têm peso maior.
  const ruaNormalizada=(valor:string)=>normalizarOCR(valor.replace(/^\s*(?:rua|r\.|avenida|av\.|travessa|tv\.|logradouro)\s+/i,''));
  if(dados.cep)partes.push({valor:somenteDigitosOCR(dados.cep)===somenteDigitosOCR(morador.cep||'')?1:0,peso:0.12});
  const ruaIgual=!!dados.rua&&!!morador.rua&&ruaNormalizada(dados.rua)===ruaNormalizada(morador.rua);
  const numeroIgual=!!dados.numero&&normalizarOCR(dados.numero)===normalizarOCR(morador.numero||'');
  if(dados.rua)partes.push({valor:ruaIgual?1:0,peso:0.15});
  if(dados.numero)partes.push({valor:normalizarOCR(dados.numero)===normalizarOCR(morador.numero||'')?1:0,peso:0.08});
  if(dados.bairro)partes.push({valor:normalizarOCR(dados.bairro)===normalizarOCR(morador.bairro||'')?1:0,peso:0.05});
  if(dados.cidade)partes.push({valor:normalizarOCR(dados.cidade)===normalizarOCR(morador.cidade||'')?1:0,peso:0.04});
  if(dados.estado)partes.push({valor:normalizarOCR(dados.estado)===normalizarOCR(morador.estado||'')?1:0,peso:0.01});
  if (!partes.length) return 0;
  if(!temNome&&!aptIgual&&!cepIgual&&!(ruaIgual&&numeroIgual))return 0;
  const pesoTotal = partes.reduce((s, p) => s + p.peso, 0);
  const score=partes.reduce((s, p) => s + p.valor * p.peso, 0) / pesoTotal;
  return Math.min(score,temNome?1:aptIgual ? .75 : cepIgual&&ruaIgual&&numeroIgual ? .65 : .45);
}
