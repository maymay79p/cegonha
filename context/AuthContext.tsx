import {finalizarAutenticacaoExcluida} from '../services/conta';
import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { User, onAuthStateChanged } from 'firebase/auth';
import { collection, doc, getDoc, onSnapshot, query, updateDoc, where } from 'firebase/firestore';
import { auth, db } from '../firebase';
import { sincronizarDiretorioUsuario, sincronizarIdentificadoresExistentes } from '../services/identificadoresUsuarios';

export type PerfilUsuario = {
  id: string;
  nome: string;
  email: string;
  tipo: 'morador' | 'porteiro';
  condominioId: string;
  condominioNome?: string;
  condominioCodigo?: string;
  bloco?: string;
  apartamento?: string;
  cep?: string;
  rua?: string;
  numero?: string;
  bairro?: string;
  cidade?: string;
  estado?: string;
  telefone?: string;
  cpf?: string;
  fotoPerfil?: string;
  mostrarCodigoCondominio?: boolean;
};

type AuthContextType = {
  user: User | null;
  perfil: PerfilUsuario | null;
  loading: boolean;
  diretorio: Record<string,{nome:string;tipo:string;bloco?:string;apartamento?:string}>;
  contasExcluidas: Record<string,boolean>;
  portariaCriadora:boolean;
  segundaPortariaUid:string;
  portariaLiberada:boolean;
  portariaVerificando:boolean;
  recarregarPerfil: () => Promise<void>;
  aplicarPerfilLocal: (perfil: PerfilUsuario) => Promise<void>;
};

const AuthContext = createContext<AuthContextType>({ user: null, perfil: null, loading: true, diretorio:{}, contasExcluidas:{}, portariaCriadora:false, segundaPortariaUid:'', portariaLiberada:false, portariaVerificando:true, recarregarPerfil: async () => {}, aplicarPerfilLocal: async () => {} });
const LEGACY_CACHE_PREFIX = '@cegonha/perfil:';

function chaveCacheLegado(uid: string) {
  return `${LEGACY_CACHE_PREFIX}${uid}`;
}

async function apagarCacheSensivelLegado(uid: string) {
  if (!uid) return;
  await AsyncStorage.removeItem(chaveCacheLegado(uid));
}

function precisaConfirmarEmail(user: User) {
  const usaSenha = user.providerData.some(provider => provider.providerId === 'password');
  return usaSenha && !user.emailVerified;
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [perfil, setPerfil] = useState<PerfilUsuario | null>(null);
  const [loading, setLoading] = useState(true);
  const [controlePortaria,setControlePortaria]=useState<{chave:string;criador:string;segundo:string;condoPronto:boolean;vagaPronta:boolean}>({chave:'',criador:'',segundo:'',condoPronto:false,vagaPronta:false});
  const chavePortaria=perfil?.tipo==='porteiro'&&perfil.condominioId?perfil.id+'|'+perfil.condominioId:'';
  const controleAtual=!!chavePortaria&&controlePortaria.chave===chavePortaria;
  const portariaCriadora=controleAtual&&controlePortaria.criador===perfil?.id;
  const segundaPortariaUid=controleAtual?controlePortaria.segundo:'';
  const portariaLiberada=!!(controleAtual&&controlePortaria.condoPronto&&controlePortaria.vagaPronta&&(portariaCriadora||segundaPortariaUid===perfil?.id));
  const portariaVerificando=!!chavePortaria&&(!controleAtual||!controlePortaria.condoPronto||!controlePortaria.vagaPronta);
  useEffect(()=>{
    if(!user||!chavePortaria||!perfil?.condominioId)return;
    const inicial={chave:chavePortaria,criador:'',segundo:'',condoPronto:false,vagaPronta:false};
    setControlePortaria(inicial);
    const atualizar=(dados:Partial<typeof inicial>)=>setControlePortaria(atual=>atual.chave===chavePortaria?{...atual,...dados}:atual);
    const a=onSnapshot(doc(db,'condominios',perfil.condominioId),snap=>atualizar({criador:String(snap.data()?.criadoPor||''),condoPronto:true}),()=>atualizar({criador:'',condoPronto:true}));
    const b=onSnapshot(doc(db,'portariasCondominio',perfil.condominioId),snap=>atualizar({segundo:String(snap.data()?.segundoUid||''),vagaPronta:true}),()=>atualizar({segundo:'',vagaPronta:true}));
    return()=>{a();b();};
  },[user?.uid,chavePortaria]);
  const [diretorio,setDiretorio]=useState<AuthContextType['diretorio']>({});
  useEffect(()=>{
    setDiretorio({});
    if(!user||user.uid!==perfil?.id||!perfil.condominioId||(perfil.tipo==='porteiro'&&!portariaLiberada))return;
    return onSnapshot(query(collection(db,'diretorioUsuarios'),where('condominioId','==',perfil.condominioId)),snap=>{
      const mapa:AuthContextType['diretorio']={};
      snap.docs.forEach(d=>{const v=d.data();mapa[d.id]={nome:String(v.nome||''),tipo:String(v.tipo||''),bloco:v.bloco||'',apartamento:v.apartamento||''};});
      setDiretorio(mapa);
    },()=>setDiretorio({}));
  },[user?.uid,perfil?.id,perfil?.condominioId,portariaLiberada]);
  const [contasExcluidas,setContasExcluidas]=useState<Record<string,boolean>>({});
  useEffect(()=>{
    setContasExcluidas({});
    if(!user||user.uid!==perfil?.id||perfil.tipo!=='porteiro'||!perfil.condominioId||!portariaLiberada)return;
    return onSnapshot(query(collection(db,'contasExcluidas'),where('condominioId','==',perfil.condominioId)),snap=>{
      setContasExcluidas(Object.fromEntries(snap.docs.map(d=>[d.id,true])));
    },()=>setContasExcluidas({}));
  },[user?.uid,perfil?.id,perfil?.tipo,perfil?.condominioId,portariaLiberada]);
  const perfilRef = useRef<PerfilUsuario | null>(null);

  async function aplicarPerfilLocal(dados: PerfilUsuario) {
    perfilRef.current = dados;
    setPerfil(dados);
    setLoading(false);
    // Versões antigas armazenavam CPF, telefone, e-mail e unidade em AsyncStorage.
    // O perfil completo agora vive somente em memória e no Firestore protegido.
    apagarCacheSensivelLegado(dados.id).catch(() => {});
  }

  async function recarregarPerfil() {
    const atual = auth.currentUser;
    if (!atual || precisaConfirmarEmail(atual)) return;
    const snapshot = await getDoc(doc(db, 'usuarios', atual.uid));
    if (!snapshot.exists()) return;
    const dados = { ...snapshot.data(), id: snapshot.id } as PerfilUsuario;
    await aplicarPerfilLocal(dados);
  }

  async function garantirDestaqueCodigo(dados: PerfilUsuario) {
    if (dados.tipo !== 'porteiro' || !dados.condominioId || dados.mostrarCodigoCondominio !== undefined) return;
    try {
      const condo = await getDoc(doc(db, 'condominios', dados.condominioId));
      if (condo.exists() && condo.data()?.criadoPor === dados.id) {
        await updateDoc(doc(db, 'usuarios', dados.id), { mostrarCodigoCondominio: true });
      }
    } catch {}
  }

  useEffect(() => {
    let unsubscribePerfil: (() => void) | undefined;
    let unsubscribeExclusao:(()=>void)|undefined;
    let timerPerfilAusente: ReturnType<typeof setTimeout> | undefined;
    let versao = 0;

    const unsubscribeAuth = onAuthStateChanged(auth, currentUser => {
      versao += 1;
      const versaoAtual = versao;
      const perfilAnteriorId = perfilRef.current?.id || '';
      setUser(currentUser);
      if (unsubscribePerfil) unsubscribePerfil();
      if(unsubscribeExclusao)unsubscribeExclusao();
      if (timerPerfilAusente) clearTimeout(timerPerfilAusente);

      if (!currentUser) {
        if (perfilAnteriorId) apagarCacheSensivelLegado(perfilAnteriorId).catch(() => {});
        perfilRef.current = null;
        setPerfil(null);
        setLoading(false);
        return;
      }

      apagarCacheSensivelLegado(currentUser.uid).catch(() => {});
      unsubscribeExclusao=onSnapshot(doc(db,'contasExcluidas',currentUser.uid),{includeMetadataChanges:true},snap=>{
        if(versaoAtual!==versao||!snap.exists()||snap.metadata.hasPendingWrites)return;
        if(unsubscribePerfil)unsubscribePerfil();
        if(timerPerfilAusente)clearTimeout(timerPerfilAusente);
        perfilRef.current=null;setPerfil(null);setLoading(true);
        void finalizarAutenticacaoExcluida(currentUser).catch(()=>setLoading(false));
      },()=>{});

      if (precisaConfirmarEmail(currentUser)) {
        perfilRef.current = null;
        setPerfil(null);
        setLoading(false);
        return;
      }

      const jaTemPerfilAtual = perfilRef.current?.id === currentUser.uid;
      if (!jaTemPerfilAtual) { perfilRef.current=null; setPerfil(null); setLoading(true); }

      unsubscribePerfil = onSnapshot(
        doc(db, 'usuarios', currentUser.uid),
        snapshot => {
          if (versaoAtual !== versao) return;
          if (snapshot.exists()) {
            if (timerPerfilAusente) clearTimeout(timerPerfilAusente);
            const dados = { ...snapshot.data(), id: snapshot.id } as PerfilUsuario;
            perfilRef.current = dados;
            setPerfil(dados);
            setLoading(false);
            apagarCacheSensivelLegado(dados.id).catch(() => {});
            garantirDestaqueCodigo(dados);
            return;
          }
          timerPerfilAusente = setTimeout(() => {
            if (versaoAtual !== versao) return;
            perfilRef.current = null;
            setPerfil(null);
            setLoading(false);
            apagarCacheSensivelLegado(currentUser.uid).catch(() => {});
          }, 5000);
        },
        () => { if (perfilRef.current?.id !== currentUser.uid) setLoading(false); }
      );
    });

    return () => {
      versao += 1;
      unsubscribeAuth();
      if (unsubscribePerfil) unsubscribePerfil();
      if(unsubscribeExclusao)unsubscribeExclusao();
      if (timerPerfilAusente) clearTimeout(timerPerfilAusente);
    };
  }, []);

  useEffect(() => {
    if (!user || !perfil || user.uid !== perfil.id || precisaConfirmarEmail(user)) return;
    sincronizarIdentificadoresExistentes({
      uid:user.uid,
      cpf:perfil.cpf,
      telefone:perfil.telefone,
      email:perfil.email,
    }).catch(() => {});
    sincronizarDiretorioUsuario(perfil).catch(() => {});
  }, [user?.uid, user?.emailVerified, perfil?.id, perfil?.nome, perfil?.tipo, perfil?.condominioId, perfil?.bloco, perfil?.apartamento, perfil?.cpf, perfil?.telefone, perfil?.email, perfil?.cep, perfil?.rua, perfil?.numero, perfil?.bairro, perfil?.cidade, perfil?.estado]);


  return <AuthContext.Provider value={{ user, perfil, loading, diretorio, contasExcluidas, portariaCriadora, segundaPortariaUid, portariaLiberada, portariaVerificando, recarregarPerfil, aplicarPerfilLocal }}>{children}</AuthContext.Provider>;
}

export function useAuth() { return useContext(AuthContext); }
