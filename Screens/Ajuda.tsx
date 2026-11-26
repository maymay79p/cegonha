import React, { useMemo } from 'react';
import { ScrollView, StyleSheet, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Constants from 'expo-constants';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { AppText as Text } from '../components/AppText';
import { radius, ThemeColors } from '../theme';

const ITENS=[
  ['Como registrar uma encomenda?','A portaria pode fotografar a etiqueta ou preencher os dados manualmente. Após conferir o morador e registrar a chegada, ele recebe um aviso no Cegonha.'],
  ['Como funciona a leitura da etiqueta?','A foto é analisada por um serviço de leitura de imagens (OCR.Space) para identificar os dados da entrega. O Cegonha não guarda a foto nem o texto completo. A portaria confere os dados antes de registrar a encomenda.'],
  ['Como entrar no condomínio?','No perfil, informe o código do condomínio e solicite a entrada. Após a aprovação da portaria, volte ao perfil para concluir a entrada.'],
  ['Como retirar uma encomenda?','Cada nova encomenda tem um código de seis números. Mostre esse código à portaria para que a retirada seja confirmada.'],
  ['E se houver um erro?','Se uma encomenda não for sua ou se uma retirada estiver incorreta, informe o problema nos detalhes da entrega. A portaria receberá um aviso.'],
  ['Como funciona o mural?','Moradores e portaria podem publicar mensagens. Se encontrar algo inadequado, use a opção Denunciar. A portaria pode remover publicações e impedir novos comentários de quem desrespeitar as regras.'],
] as const;

export default function Ajuda({navigation}:any){
  const {perfil}=useAuth();
  const {colors}=useTheme();
  const ehPortaria=perfil?.tipo==='porteiro';
  const styles=useMemo(()=>makeStyles(colors,ehPortaria),[colors,ehPortaria]);
  const versao=Constants.expoConfig?.version||'1.0.0';
  return <SafeAreaView style={styles.safe}>
    <ScrollView contentContainerStyle={styles.container} showsVerticalScrollIndicator={false}>
      <View style={styles.header}><TouchableOpacity style={styles.back} onPress={()=>navigation.goBack()} accessibilityRole="button" accessibilityLabel="Voltar"><Ionicons name="arrow-back" size={22} color={colors.text}/></TouchableOpacity><View style={{flex:1}}><Text style={styles.eyebrow}>CEGONHA</Text><Text style={styles.title}>Ajuda e sobre</Text><Text style={styles.subtitle}>Veja como usar o Cegonha no dia a dia.</Text></View></View>
      {ITENS.map(([titulo,texto],index)=><View key={titulo} style={styles.card}><View style={styles.number}><Text style={styles.numberText}>{index+1}</Text></View><View style={{flex:1}}><Text style={styles.cardTitle}>{titulo}</Text><Text style={styles.cardText}>{texto}</Text></View></View>)}
      <View style={styles.about}><Ionicons name="information-circle-outline" size={23} color={ehPortaria?colors.porter:colors.accent}/><View style={{flex:1}}><Text style={styles.aboutTitle}>Cegonha · versão {versao}</Text><Text style={styles.aboutText}>O Cegonha ajuda moradores e portaria a organizar entregas, acompanhar retiradas e compartilhar avisos do condomínio.</Text></View></View>
    </ScrollView>
  </SafeAreaView>;
}

function makeStyles(colors:ThemeColors,ehPortaria:boolean){const destaque=ehPortaria?colors.porter:colors.accent;return StyleSheet.create({
  safe:{flex:1,backgroundColor:colors.background},container:{padding:20,paddingTop:22,paddingBottom:70,backgroundColor:colors.background},header:{flexDirection:'row',alignItems:'flex-start',gap:12,marginBottom:14},back:{width:42,height:42,borderRadius:21,backgroundColor:colors.surface,borderWidth:1,borderColor:colors.border,alignItems:'center',justifyContent:'center'},eyebrow:{fontSize:12,fontWeight:'700',letterSpacing:1.7,color:destaque},title:{fontSize:34,fontWeight:'700'},subtitle:{fontSize:15,color:colors.muted,lineHeight:21,textAlign:'justify',marginTop:2},card:{backgroundColor:colors.surface,borderRadius:radius.medium,borderWidth:1,borderColor:colors.border,padding:15,marginBottom:9,flexDirection:'row',gap:11},number:{width:34,height:34,borderRadius:17,backgroundColor:ehPortaria?colors.porterSoft:colors.accentSoft,alignItems:'center',justifyContent:'center'},numberText:{fontSize:15,fontWeight:'700',color:destaque},cardTitle:{fontSize:18,fontWeight:'700'},cardText:{fontSize:15,lineHeight:21,textAlign:'justify',color:colors.muted,marginTop:3},about:{marginTop:8,padding:15,borderRadius:radius.large,backgroundColor:ehPortaria?colors.porterSoft:colors.accentSoft,flexDirection:'row',gap:10,alignItems:'flex-start'},aboutTitle:{fontSize:18,fontWeight:'700'},aboutText:{fontSize:15,lineHeight:21,textAlign:'justify',color:colors.muted,marginTop:2}
});}
