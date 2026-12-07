import React, { useEffect, useMemo, useState } from 'react';
import { AppState, ScrollView, StyleSheet, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import { db } from '../firebase';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { AppText as Text } from '../components/AppText';
import { radius, shadow, ThemeColors } from '../theme';
import { contarEncomendasAtrasadas, estaNaPortaria } from '../utils/relatorios';

export default function MoradorHome({ navigation }: any) {
  const { user, perfil } = useAuth();
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const [pendentes, setPendentes] = useState<any[]>([]);
  const [esperadas, setEsperadas] = useState<any[]>([]);
  const [agora, setAgora] = useState(Date.now);

  // Atualiza a contagem mesmo sem uma nova gravação no Firestore.
  useEffect(() => {
    const atualizar = () => setAgora(Date.now());
    const timer = setInterval(atualizar, 1000);
    const removerFoco = navigation.addListener('focus', atualizar);
    const listener = AppState.addEventListener('change', estado => {
      if (estado === 'active') atualizar();
    });
    return () => { clearInterval(timer); listener.remove(); removerFoco(); };
  }, [navigation]);

  useEffect(() => {
    setPendentes([]);setEsperadas([]);
    if(!user||!perfil?.condominioId)return;
    const unsubEncomendas = onSnapshot(
      query(collection(db, 'encomendas'), where('moradorId', '==', user.uid),where('condominioId','==',perfil.condominioId)),
      snap => {
        const lista = snap.docs.map(d => ({ id: d.id, ...d.data() })) as any[];
        lista.sort((a,b)=>(b.recebidaEm?.seconds||0)-(a.recebidaEm?.seconds||0));
        setAgora(Date.now());
        setPendentes(lista.filter(estaNaPortaria));
      },
      () => setPendentes([])
    );

    const unsubPrevisoes = onSnapshot(
      query(collection(db, 'previsoes'), where('moradorId', '==', user.uid),where('condominioId','==',perfil.condominioId)),
      snap => {
        const lista = snap.docs.map(d => ({ id: d.id, ...d.data() })) as any[];
        lista.sort((a,b)=>(b.criadaEm?.seconds||0)-(a.criadaEm?.seconds||0));
        setEsperadas(lista);
      },
      () => setEsperadas([])
    );

    return () => { unsubEncomendas(); unsubPrevisoes(); };
  }, [user?.uid,perfil?.condominioId]);

  const temCondominio = !!perfil?.condominioId;
  const atrasadas = temCondominio ? contarEncomendasAtrasadas(pendentes, agora) : 0;

  return <ScrollView style={{flex:1,backgroundColor:colors.background}} contentContainerStyle={styles.container} showsVerticalScrollIndicator={false}>
    <Text style={styles.eyebrow}>CEGONHA</Text>
    <Text style={styles.hello}>Olá, {perfil?.nome || 'morador'}.</Text>
    <Text style={styles.condo}>{temCondominio ? (perfil?.condominioNome || 'Condomínio') : 'Seu espaço ainda não está vinculado'}</Text>

    {!temCondominio ? (
      <TouchableOpacity style={styles.linkBox} onPress={() => navigation.navigate('Perfil')}>
        <View style={styles.linkIcon}><Ionicons name="link-outline" size={19} color={colors.accent} /></View>
        <View style={styles.linkCopy}><Text style={styles.linkTitle}>Vincular condomínio</Text><Text style={styles.linkText}>Adicione o código quando receber da portaria.</Text></View>
        <Ionicons name="chevron-forward" size={18} color={colors.muted} />
      </TouchableOpacity>
    ) : <>
      <TouchableOpacity style={styles.linkBox} onPress={() => navigation.navigate('Condominio')}>
        <View style={styles.linkIcon}><Ionicons name="location-outline" size={19} color={colors.accent} /></View>
        <View style={styles.linkCopy}><Text style={styles.linkTitle}>Meu condomínio</Text><Text style={styles.linkText}>Veja endereço, código e localização no mapa.</Text></View>
        <Ionicons name="chevron-forward" size={18} color={colors.muted} />
      </TouchableOpacity>
      <TouchableOpacity style={styles.peopleBox} onPress={() => navigation.navigate('PessoasCondominio')}>
        <View style={styles.linkIcon}><Ionicons name="people-outline" size={19} color={colors.accent} /></View>
        <View style={styles.linkCopy}><Text style={styles.linkTitle}>Pessoas do condomínio</Text><Text style={styles.linkText}>Veja moradores e usuários da portaria vinculados.</Text></View>
        <Ionicons name="chevron-forward" size={18} color={colors.muted} />
      </TouchableOpacity>
    </>}

    <View style={styles.statsRow}>
      <View style={styles.stat}><Text style={styles.number}>{pendentes.length}</Text><Text style={styles.statLabel}>Na portaria</Text></View>
      <View style={styles.stat}><Text style={styles.number}>{esperadas.length}</Text><Text style={styles.statLabel}>Esperadas</Text></View>
      <TouchableOpacity style={styles.stat} disabled={!temCondominio} accessibilityRole="button" accessibilityLabel={`${atrasadas} encomendas atrasadas. Ver entregas`} onPress={()=>navigation.navigate('MinhasEncomendas',{filtroInicial:'atrasadas',atualizadoEm:Date.now()})}><Text style={[styles.number, atrasadas > 0 && {color:colors.warning}]}>{atrasadas}</Text><Text style={styles.statLabel}>Atrasadas</Text></TouchableOpacity>
    </View>

    <View style={styles.actionsRow}>
      <TouchableOpacity style={styles.actionCard} onPress={() => navigation.navigate('Previsoes')}><View style={styles.actionIcon}><Ionicons name="time-outline" size={22} color={colors.accent} /></View><Text style={styles.actionTitle}>Estou esperando</Text><Text style={styles.actionText}>Avise sobre uma entrega futura.</Text></TouchableOpacity>
      <TouchableOpacity style={styles.actionCard} onPress={() => navigation.navigate('Notificacoes')}><View style={styles.actionIcon}><Ionicons name="notifications-outline" size={22} color={colors.accent} /></View><Text style={styles.actionTitle}>Avisos</Text><Text style={styles.actionText}>Veja atualizações da portaria.</Text></TouchableOpacity>
    </View>

    <TouchableOpacity style={styles.helpBox} onPress={()=>navigation.navigate('Ajuda')}><View style={styles.helpIcon}><Ionicons name="help-circle-outline" size={20} color={colors.accent}/></View><View style={{flex:1}}><Text style={styles.helpTitle}>Ajuda e sobre</Text><Text style={styles.helpText}>Veja como funcionam retirada, OCR, vínculo e comunidade.</Text></View><Ionicons name="chevron-forward" size={18} color={colors.muted}/></TouchableOpacity>

  </ScrollView>;
}

function makeStyles(colors: ThemeColors) {
  return StyleSheet.create({
    container:{flexGrow:1,paddingHorizontal:20,paddingTop:20,paddingBottom:118,backgroundColor:colors.background},eyebrow:{fontSize:12,fontWeight:'700',letterSpacing:2,color:colors.accent},hello:{fontSize:36,fontWeight:'700',color:colors.text,marginTop:4,letterSpacing:-0.5},condo:{fontSize:17,color:colors.muted,marginTop:2,marginBottom:18},linkBox:{backgroundColor:colors.surface,borderRadius:radius.large,padding:14,marginBottom:10,flexDirection:'row',alignItems:'center',gap:11,borderWidth:1,borderColor:colors.border,...shadow},peopleBox:{backgroundColor:colors.surface,borderRadius:radius.large,padding:14,marginBottom:14,flexDirection:'row',alignItems:'center',gap:11,borderWidth:1,borderColor:colors.border},linkIcon:{width:38,height:38,borderRadius:19,backgroundColor:colors.accentSoft,alignItems:'center',justifyContent:'center'},linkCopy:{flex:1},linkTitle:{fontSize:17,fontWeight:'700'},linkText:{fontSize:14,color:colors.muted,marginTop:1},statsRow:{flexDirection:'row',gap:9},stat:{flex:1,backgroundColor:colors.surface,paddingVertical:15,paddingHorizontal:8,borderRadius:radius.medium,alignItems:'center',borderWidth:1,borderColor:colors.border},number:{fontSize:28,fontWeight:'700',color:colors.text},statLabel:{fontSize:13,color:colors.muted,marginTop:-1},actionsRow:{flexDirection:'row',gap:10,marginTop:12},actionCard:{flex:1,backgroundColor:colors.surface,padding:14,borderRadius:radius.large,borderWidth:1,borderColor:colors.border,minHeight:132},actionIcon:{width:38,height:38,borderRadius:19,backgroundColor:colors.accentSoft,alignItems:'center',justifyContent:'center',marginBottom:10},actionTitle:{fontSize:18,fontWeight:'700'},actionText:{fontSize:14,color:colors.muted,lineHeight:18,marginTop:2},helpBox:{minHeight:58,backgroundColor:colors.accentSoft,borderRadius:radius.medium,borderWidth:1,borderColor:colors.border,marginTop:10,padding:12,flexDirection:'row',alignItems:'center',gap:9},helpIcon:{width:36,height:36,borderRadius:18,backgroundColor:colors.surface,alignItems:'center',justifyContent:'center'},helpTitle:{fontSize:15,fontWeight:'700'},helpText:{fontSize:12,color:colors.muted,marginTop:1},sectionRow:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',marginTop:24,marginBottom:10},section:{fontSize:24,fontWeight:'700',color:colors.text},sectionCount:{fontSize:14,color:colors.muted},listContent:{paddingBottom:12},card:{backgroundColor:colors.surface,padding:16,borderRadius:radius.large,marginBottom:10,borderWidth:1,borderColor:colors.border},cardTop:{flexDirection:'row',alignItems:'center',justifyContent:'space-between'},packageMark:{width:36,height:36,borderRadius:18,backgroundColor:colors.accentSoft,alignItems:'center',justifyContent:'center'},status:{fontSize:13,fontWeight:'600',color:colors.accent},cardTitle:{fontSize:19,fontWeight:'700',marginTop:12},muted:{color:colors.muted,fontSize:15,marginTop:3},empty:{textAlign:'center',color:colors.muted,marginTop:28,fontSize:16},
  });
}
