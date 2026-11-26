import { collection, getDocs, query, where } from 'firebase/firestore';
import { app, db } from './firebase';
import { getFunctions, httpsCallable } from 'firebase/functions';
import { ResultadoOCR } from './types';
import { calcularCompatibilidadeOCR, extrairDadosEtiqueta } from './utils/ocrParser';
import type { DadosEtiquetaOCR } from './utils/ocrParser';

async function lerTextoOCRSpace(imagemBase64: string, tipoTexto: 'impresso' | 'manuscrito') {
  if (!imagemBase64?.startsWith('data:image/') || imagemBase64.length > 1310000) {
    throw new Error('Foto inválida ou muito grande. Aproxime a câmera da etiqueta.');
  }
  const ler = httpsCallable<{imagem:string;tipoTexto:string},{texto:string}>(getFunctions(app),'lerEtiquetaSegura',{timeout:45000});
  const resultado = await ler({imagem:imagemBase64,tipoTexto});
  return resultado.data.texto;
}

export async function recalcularCandidatosOCR(
  dados: DadosEtiquetaOCR,
  condominioId: string,
  textoBruto = '',
) {
  if (!condominioId) throw new Error('A conta da portaria ainda não está vinculada a um condomínio.');

  const snap = await getDocs(query(collection(db, 'diretorioUsuarios'), where('condominioId', '==', condominioId)));
  return snap.docs
    .map(docSnap => ({ id: docSnap.id, ...docSnap.data() } as any))
    .filter(m => m.tipo === 'morador')
    .map(m => ({
      id: m.id,
      nome: m.nome || '',
      email: m.email || '',
      telefone: m.telefone || '',
      bloco: m.bloco || '',
      apartamento: m.apartamento || '',
      tipo: 'morador' as const,
      condominioId: m.condominioId || '',
      condominioNome: m.condominioNome || '',
      condominioCodigo: m.condominioCodigo || '',
      fotoPerfil: m.fotoPerfil || '',
      score: calcularCompatibilidadeOCR(dados, m, textoBruto),
    }))
    .filter(c => c.score > 0)
    .sort((a, b) => b.score - a.score || a.nome.localeCompare(b.nome, 'pt-BR'))
    .slice(0, 5);
}

export async function reconhecerEtiqueta(
  imagemBase64: string,
  condominioId: string,
  tipoTexto: 'impresso' | 'manuscrito' = 'impresso',
): Promise<ResultadoOCR> {
  if (!condominioId) throw new Error('A conta da portaria ainda não está vinculada a um condomínio.');

  const texto = await lerTextoOCRSpace(imagemBase64, tipoTexto);
  const dados = extrairDadosEtiqueta(texto);
  const candidatos = await recalcularCandidatosOCR(dados, condominioId, texto);

  return { texto, ...dados, candidatos, motor: 'ocr-space' };
}
