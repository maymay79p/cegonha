import { corSobreFundo } from '../utils/acessibilidade';
import React, { useEffect, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, TouchableOpacity, View } from 'react-native';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import { Ionicons } from '@expo/vector-icons';
import { db } from '../firebase';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { AppText as Text } from '../components/AppText';
import { LoadingCards } from '../components/States';
import { enviarLembreteAtrasado } from '../services/encomendas';
import { radius, shadow, ThemeColors } from '../theme';

function inicioDoDia() { const d = new Date(); d.setHours(0,0,0,0); return d.getTime(); }

export default function PorteiroHome({ navigation }: any) {
  const { perfil,diretorio } = useAuth();
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const [encomendas,setEncomendas] = useState<any[]>([]);
  const [solicitacoes,setSolicitacoes] = useState(0);
  const [loading,setLoading] = useState(true);

  useEffect(() => {
    if (!perfil?.condominioId) { setEncomendas([]);setSolicitacoes(0);setLoading(false); return; }
    setLoading(true);
    let prontoEncomendas = false;
    let prontoSolicitacoes = false;
    const concluir = () => { if (prontoEncomendas && prontoSolicitacoes) setLoading(false); };

    const unsubEncomendas = onSnapshot(
      query(collection(db,'encomendas'), where('condominioId','==',perfil.condominioId)),
      snap => {
        const lista = snap.docs.map(d=>({id:d.id,...d.data()})) as any[];
        lista.sort((a,b)=>(b.recebidaEm?.seconds||0)-(a.recebidaEm?.seconds||0));
        setEncomendas(lista);
        prontoEncomendas = true;
        concluir();

        const limite = Date.now() - 3*86400000;
        const atrasadas = lista.filter(e => e.status==='pendente' && !e.lembrete3dEnviado && (e.recebidaEm?.toDate?.()?.getTime?.()||0) <= limite);
        if (atrasadas.length) Promise.allSettled(atrasadas.slice(0,5).map(e=>enviarLembreteAtrasado(e,perfil))).catch(()=>{});
      },
      () => { prontoEncomendas = true; concluir(); }
    );

    const unsubSolicitacoes = onSnapshot(
      query(collection(db,'solicitacoesCondominio'), where('condominioId','==',perfil.condominioId)),
      snap => {
        setSolicitacoes(snap.docs.filter(d=>d.data()?.status==='pendente').length);
        prontoSolicitacoes = true;
        concluir();
      },
      () => { prontoSolicitacoes = true; concluir(); }
    );

    return () => { unsubEncomendas(); unsubSolicitacoes(); };
  }, [perfil?.condominioId, perfil?.id]);

  const stats = useMemo(()=>{
    const hoje = inicioDoDia();
    const pendentes = encomendas.filter(e=>e.status==='pendente');
    const recebidasHoje = encomendas.filter(e=>(e.recebidaEm?.toDate?.()?.getTime?.()||0)>=hoje).length;
    const retiradasHoje = encomendas.filter(e=>(e.retiradaEm?.toDate?.()?.getTime?.()||0)>=hoje).length;
    const mais3 = pendentes.filter(e=>Date.now()-(e.recebidaEm?.toDate?.()?.getTime?.()||Date.now())>=3*86400000).length;
    return {pendentes:pendentes.length,recebidasHoje,retiradasHoje,mais3};
  },[encomendas]);

  const recentes=useMemo(()=>encomendas.filter(e=>e.recebidaEm?.toDate?.()).slice().sort((a,b)=>b.recebidaEm.toDate().getTime()-a.recebidaEm.toDate().getTime()).slice(0,3),[encomendas]);

  return <ScrollView style={styles.container} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
    <Text style={styles.eyebrow}>PORTARIA</Text><Text style={styles.title}>Visão de hoje</Text><Text style={styles.condo}>{perfil?.condominioNome || 'Condomínio'}</Text>{!!perfil?.condominioCodigo&&<Text style={{color:colors.muted,fontSize:13,marginTop:-10,marginBottom:15}}>Código: {perfil.condominioCodigo}</Text>}
    {loading ? <LoadingCards count={2}/> : <>
      <View style={styles.grid}>
        <TouchableOpacity style={styles.stat} onPress={()=>navigation.navigate('Encomendas',{filtroInicial:'hoje'})}><Text style={styles.number}>{stats.recebidasHoje}</Text><Text style={styles.statLabel}>Recebidas hoje</Text></TouchableOpacity>
        <TouchableOpacity style={styles.stat} onPress={()=>navigation.navigate('Encomendas',{filtroInicial:'pendente'})}><Text style={styles.number}>{stats.pendentes}</Text><Text style={styles.statLabel}>Aguardando retirada</Text></TouchableOpacity>
        <TouchableOpacity style={styles.stat} onPress={()=>navigation.navigate('Encomendas',{filtroInicial:'retiradasHoje'})}><Text style={styles.number}>{stats.retiradasHoje}</Text><Text style={styles.statLabel}>Retiradas hoje</Text></TouchableOpacity>
        <TouchableOpacity style={styles.stat} onPress={()=>navigation.navigate('Encomendas',{filtroInicial:'atrasadas'})}><Text style={[styles.number,stats.mais3>0&&{color:colors.warning}]}>{stats.mais3}</Text><Text style={styles.statLabel}>Há mais de 3 dias</Text></TouchableOpacity>
      </View>
    </>}

    <View style={styles.actions}>
      <TouchableOpacity style={styles.primary} onPress={()=>navigation.navigate('OCR')}><Ionicons name="scan-outline" size={25} color={corSobreFundo(colors.porter)}/><Text style={styles.primaryTitle}>Ler etiqueta</Text><Text style={styles.primaryText}>Encontre o morador pela etiqueta</Text></TouchableOpacity>
      <TouchableOpacity style={styles.secondary} onPress={()=>navigation.navigate('EncomendaForm')}><Ionicons name="add-circle-outline" size={23} color={colors.porter}/><Text style={styles.secondaryTitle}>Registrar manualmente</Text></TouchableOpacity>
    </View>

    <TouchableOpacity style={styles.requests} onPress={()=>navigation.navigate('SolicitacoesCondominio')}><View style={styles.requestLeft}><Ionicons name="person-add-outline" size={21} color={colors.porter}/><Text style={styles.requestText}>Solicitações de entrada</Text></View><View style={styles.requestCount}><Text style={styles.requestCountText}>{solicitacoes}</Text></View></TouchableOpacity>
    <TouchableOpacity style={styles.people} onPress={()=>navigation.navigate('PessoasCondominio')}><View style={styles.requestLeft}><Ionicons name="people-outline" size={21} color={colors.porter}/><View style={{flex:1,minWidth:0}}><Text style={styles.requestText}>Pessoas do condomínio</Text><Text style={styles.peopleHint}>Moradores e equipe da portaria</Text></View></View><Ionicons name="chevron-forward" size={18} color={colors.muted}/></TouchableOpacity>

    <View style={styles.quickRow}>
      <TouchableOpacity style={styles.quick} onPress={()=>navigation.navigate('OCRHistorico')}><Ionicons name="time-outline" size={20} color={colors.porter}/><Text style={styles.quickText}>Histórico de leituras</Text></TouchableOpacity>
      <TouchableOpacity style={styles.quick} onPress={()=>navigation.navigate('AtividadesPortaria')}><Ionicons name="receipt-outline" size={20} color={colors.porter}/><Text style={styles.quickText}>Atividades</Text></TouchableOpacity>
    </View>
    <View style={styles.quickRow}>
      <TouchableOpacity style={styles.quick} onPress={()=>navigation.navigate('Condominio')}><Ionicons name="location-outline" size={20} color={colors.porter}/><Text style={styles.quickText}>Condomínio e mapa</Text></TouchableOpacity>
      <TouchableOpacity style={styles.quick} onPress={()=>navigation.navigate('Ajuda')}><Ionicons name="help-circle-outline" size={20} color={colors.porter}/><Text style={styles.quickText}>Ajuda e sobre</Text></TouchableOpacity>
    </View>
    <TouchableOpacity style={styles.reports} onPress={()=>navigation.navigate('Relatorios')}><View style={styles.requestLeft}><Ionicons name="analytics-outline" size={21} color={colors.porter}/><View style={{flex:1,minWidth:0}}><Text style={styles.requestText}>Relatórios</Text><Text style={styles.peopleHint}>Veja os números e atividades</Text></View></View><Ionicons name="chevron-forward" size={18} color={colors.muted}/></TouchableOpacity>

    <View style={styles.recentCard}>
      <View style={styles.recentHeader}><Ionicons name="cube-outline" size={22} color={colors.porter}/><Text style={styles.recentTitle}>Últimas chegadas</Text></View>
      {loading?<LoadingCards count={2}/>:recentes.length?recentes.map((item,index)=><TouchableOpacity key={item.id} style={[styles.recentRow,index===recentes.length-1&&{borderBottomWidth:0}]} onPress={()=>navigation.navigate('Detalhes',{encomenda:item})} accessibilityRole="button" accessibilityLabel={'Ver encomenda de '+(diretorio[item.moradorId]?.nome||item.moradorNome||'Morador')}><View style={{flex:1,minWidth:0}}><Text style={styles.recentName}>{diretorio[item.moradorId]?.nome||item.moradorNome||'Morador'}</Text><Text style={styles.recentMeta}>{item.recebidaEm.toDate().toLocaleString('pt-BR',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'})} · {item.status==='retirada'?'Retirada':'Aguardando retirada'}</Text></View><Ionicons name="chevron-forward" size={18} color={colors.muted}/></TouchableOpacity>):<Text style={styles.recentMeta}>As encomendas registradas aparecerão aqui.</Text>}
      <TouchableOpacity style={styles.recentLink} accessibilityRole="button" onPress={()=>navigation.navigate('Encomendas',{filtroInicial:'todas'})}><Text style={styles.recentLinkText}>Ver todas as encomendas</Text><Ionicons name="arrow-forward" size={17} color={colors.porter}/></TouchableOpacity>
    </View>
  </ScrollView>;
}

function makeStyles(colors: ThemeColors) {
  return StyleSheet.create({
    recentCard:{marginTop:14,padding:15,backgroundColor:colors.surface,borderWidth:1,borderColor:colors.border,borderRadius:radius.large},recentHeader:{flexDirection:'row',alignItems:'center',gap:8,marginBottom:5},recentTitle:{fontSize:20,fontWeight:'700',flex:1},recentRow:{minHeight:58,paddingVertical:11,flexDirection:'row',alignItems:'center',gap:8,borderBottomWidth:1,borderBottomColor:colors.border},recentName:{fontSize:16,fontWeight:'700'},recentMeta:{fontSize:13,color:colors.muted,marginTop:2},recentLink:{marginTop:8,paddingVertical:10,flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:8},recentLinkText:{fontSize:14,fontWeight:'700',color:colors.porter,flex:1},container:{flex:1,backgroundColor:colors.background},content:{padding:20,paddingBottom:122},eyebrow:{fontSize:12,fontWeight:'700',letterSpacing:1.8,color:colors.porter},title:{fontSize:38,fontWeight:'700',color:colors.text,marginTop:3},condo:{fontSize:16,color:colors.muted,marginBottom:15},grid:{flexDirection:'row',flexWrap:'wrap',gap:9},stat:{width:'48.5%',backgroundColor:colors.surface,padding:15,borderRadius:radius.medium,borderWidth:1,borderColor:colors.border},number:{fontSize:31,fontWeight:'700',color:colors.porter},statLabel:{fontSize:14,color:colors.muted,marginTop:1},actions:{flexDirection:'row',gap:10,marginTop:14},primary:{flex:1,backgroundColor:colors.porter,padding:16,borderRadius:radius.large,...shadow},primaryTitle:{color:corSobreFundo(colors.porter),fontSize:19,fontWeight:'700',marginTop:12},primaryText:{color:corSobreFundo(colors.porter),fontSize:13,marginTop:2},secondary:{width:124,backgroundColor:colors.surface,padding:15,borderRadius:radius.large,borderWidth:1,borderColor:colors.border,justifyContent:'space-between'},secondaryTitle:{fontSize:16,fontWeight:'700',color:colors.text},requests:{minHeight:54,paddingVertical:10,backgroundColor:colors.surface,borderRadius:radius.medium,borderWidth:1,borderColor:colors.border,marginTop:11,paddingHorizontal:15,flexDirection:'row',alignItems:'center',justifyContent:'space-between'},people:{minHeight:62,backgroundColor:colors.surface,borderRadius:radius.medium,borderWidth:1,borderColor:colors.border,marginTop:8,paddingHorizontal:15,paddingVertical:10,flexDirection:'row',alignItems:'center',justifyContent:'space-between'},requestLeft:{flexDirection:'row',alignItems:'center',gap:9,flex:1},requestText:{fontSize:16,fontWeight:'700'},peopleHint:{fontSize:12,color:colors.muted,marginTop:2},requestCount:{minWidth:30,height:30,borderRadius:15,backgroundColor:colors.porterSoft,alignItems:'center',justifyContent:'center'},requestCountText:{fontWeight:'700',color:colors.porter},quickRow:{flexDirection:'row',gap:8,marginTop:8},quick:{flex:1,minHeight:62,backgroundColor:colors.surface,borderRadius:radius.medium,borderWidth:1,borderColor:colors.border,padding:12,justifyContent:'center'},quickText:{fontSize:14,fontWeight:'700',marginTop:5},reports:{minHeight:62,backgroundColor:colors.porterSoft,borderRadius:radius.medium,borderWidth:1,borderColor:colors.border,marginTop:8,paddingHorizontal:15,paddingVertical:10,flexDirection:'row',alignItems:'center',justifyContent:'space-between'},
  });
}
