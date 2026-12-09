import React, { useEffect, useMemo, useState } from 'react';
import { AppState, FlatList, StyleSheet, TouchableOpacity, View } from 'react-native';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import { Ionicons } from '@expo/vector-icons';
import { db } from '../firebase';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { AppText as Text, AppTextInput as TextInput } from '../components/AppText';
import { EmptyState, LoadingCards } from '../components/States';
import { correspondeBusca, montarTextoBuscaEncomenda } from '../utils/busca';
import { radius, ThemeColors } from '../theme';

import { dataChegadaPortaria, encomendaAtrasada, estaNaPortaria } from '../utils/relatorios';

type Filtro='todas'|'pendente'|'retirada'|'hoje'|'atrasadas';

export default function MoradorEncomendas({navigation,route}:any){
  const {user,perfil}=useAuth();
  const {colors}=useTheme();
  const styles=useMemo(()=>makeStyles(colors),[colors]);
  const [itens,setItens]=useState<any[]>([]);
  const [loading,setLoading]=useState(true);
  const [filtro,setFiltro]=useState<Filtro>('todas');
  const [busca,setBusca]=useState('');
  const [agora,setAgora]=useState(Date.now);
  useEffect(()=>{
    const atualizar=()=>setAgora(Date.now());
    const timer=setInterval(atualizar,1000);
    const foco=navigation.addListener('focus',atualizar);
    const app=AppState.addEventListener('change',estado=>{if(estado==='active')atualizar();});
    return()=>{clearInterval(timer);foco();app.remove();};
  },[navigation]);
  useEffect(()=>{if(route?.params?.filtroInicial==='atrasadas'){setFiltro('atrasadas');setBusca('');}},[route?.params?.filtroInicial,route?.params?.atualizadoEm]);

  useEffect(()=>{
    setItens([]);
    if(!user||!perfil?.condominioId){setLoading(false);return;}
    setLoading(true);
    const q=query(collection(db,'encomendas'),where('moradorId','==',user.uid),where('condominioId','==',perfil.condominioId));
    const unsub=onSnapshot(q,snap=>{
      const l=snap.docs.map(d=>({id:d.id,...d.data()})) as any[];
      l.sort((a,b)=>(dataChegadaPortaria(b)??0)-(dataChegadaPortaria(a)??0));
      setAgora(Date.now());
      setItens(l);
      setLoading(false);
    },()=>{setItens([]);setLoading(false);});
    return unsub;
  },[user?.uid,perfil?.condominioId]);

  const exibidos=useMemo(()=>{
    const hoje=new Date(agora);hoje.setHours(0,0,0,0);
    return itens.filter(i=>{
      const data=dataChegadaPortaria(i)??0;
      const ok=filtro==='todas'||(filtro==='hoje'&&data>=hoje.getTime())||(filtro==='pendente'&&estaNaPortaria(i))||(filtro==='atrasadas'&&encomendaAtrasada(i,agora))||(filtro==='retirada'&&i.status==='retirada');
      return ok&&correspondeBusca(montarTextoBuscaEncomenda(i),busca);
    });
  },[itens,filtro,busca,agora]);

  const filtros:[Filtro,string][]=[['todas','Todas'],['pendente','Na portaria'],['atrasadas','Atrasadas'],['retirada','Retiradas'],['hoje','Hoje']];

  return <View style={styles.container}>
    <Text style={styles.eyebrow}>HISTÓRICO</Text>
    <Text style={styles.title}>Minhas encomendas</Text>
    <Text style={styles.subtitle}>{perfil?.condominioNome||'Sua conta'}</Text>
    <View style={styles.search}><Ionicons name="search-outline" size={19} color={colors.muted}/><TextInput style={styles.searchInput} placeholder="Descrição, código, bloco ou apartamento" value={busca} onChangeText={setBusca}/>{!!busca&&<TouchableOpacity onPress={()=>setBusca('')} accessibilityLabel="Limpar busca"><Ionicons name="close-circle" size={19} color={colors.muted}/></TouchableOpacity>}</View>

    <View style={styles.tabsShell}>
      <FlatList horizontal showsHorizontalScrollIndicator={false} data={filtros} keyExtractor={i=>i[0]} contentContainerStyle={styles.filters} renderItem={({item})=>{
        const ativo=filtro===item[0];
        return <TouchableOpacity style={[styles.filter,ativo&&styles.filterActive]} onPress={()=>setFiltro(item[0])} accessibilityRole="tab" accessibilityState={{selected:ativo}}>
          <Text style={[styles.filterText,ativo&&styles.filterTextActive]}>{item[1]}</Text>
        </TouchableOpacity>;
      }}/>
    </View>

    {loading?<LoadingCards/>:<FlatList data={exibidos} extraData={agora} keyExtractor={i=>i.id} contentContainerStyle={{paddingBottom:120}} ListEmptyComponent={<EmptyState icon="cube-outline" title="Nenhuma encomenda" text="Nenhuma encomenda corresponde à aba ou à pesquisa atual."/>} renderItem={({item})=><TouchableOpacity style={styles.card} onPress={()=>navigation.navigate('Detalhes',{encomenda:item})}>
      <View style={styles.top}><Text style={styles.cardTitle}>{item.status==='retirada'?'Encomenda retirada':encomendaAtrasada(item,agora)?'Atrasada na portaria':'Aguardando na portaria'}</Text><View style={[styles.dot,item.status==='retirada'?styles.dotDone:styles.dotPending]}/></View>
      {!!item.descricao&&<Text style={styles.desc}>{item.descricao}</Text>}
      {(item.bloco||item.apartamento)&&<Text style={styles.location}>Bloco {item.bloco||'—'} · Ap. {item.apartamento||'—'}</Text>}
      <View style={styles.bottom}><Text style={styles.code}>{item.codigoReferencia?'#'+item.codigoReferencia:''}</Text><Text style={styles.date}>{dataChegadaPortaria(item)!==null?new Date(dataChegadaPortaria(item)!).toLocaleString('pt-BR'):''}</Text></View>
    </TouchableOpacity>}/>}  
  </View>;
}

function makeStyles(colors:ThemeColors){return StyleSheet.create({
  container:{flex:1,padding:20,paddingBottom:110,backgroundColor:colors.background},
  eyebrow:{fontSize:12,fontWeight:'700',letterSpacing:1.8,color:colors.accent},
  title:{fontSize:34,fontWeight:'700',marginTop:3},
  subtitle:{fontSize:16,color:colors.muted,marginBottom:13},
  search:{minHeight:50,borderRadius:radius.pill,backgroundColor:colors.surface,borderWidth:1,borderColor:colors.border,flexDirection:'row',alignItems:'center',paddingHorizontal:15},
  searchInput:{flex:1,borderWidth:0,backgroundColor:'transparent',paddingHorizontal:10},
  tabsShell:{marginTop:12,marginBottom:12,borderBottomWidth:1,borderBottomColor:colors.border},
  filters:{paddingHorizontal:2,gap:4},
  filter:{minHeight:40,paddingHorizontal:12,paddingVertical:9,justifyContent:'center',borderBottomWidth:3,borderBottomColor:'transparent'},
  filterActive:{borderBottomColor:colors.accent,backgroundColor:colors.accentSoft},
  filterText:{fontSize:14,color:colors.muted},
  filterTextActive:{color:colors.accent,fontWeight:'700'},
  card:{backgroundColor:colors.surface,padding:16,borderRadius:radius.medium,borderWidth:1,borderColor:colors.border,marginBottom:10},
  top:{flexDirection:'row',alignItems:'center',justifyContent:'space-between'},
  cardTitle:{fontSize:19,fontWeight:'700'},
  dot:{width:10,height:10,borderRadius:5},
  dotPending:{backgroundColor:colors.warning},
  dotDone:{backgroundColor:colors.success},
  desc:{fontSize:15,color:colors.muted,marginTop:5},
  location:{fontSize:13,color:colors.muted,marginTop:4},
  bottom:{flexDirection:'row',justifyContent:'space-between',marginTop:12},
  code:{fontSize:12,fontWeight:'700',color:colors.muted},
  date:{fontSize:12,color:colors.muted}
});}
