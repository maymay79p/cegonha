import React, { useEffect, useMemo, useState } from 'react';
import { Alert, StyleSheet, TouchableOpacity, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { deleteField, doc, onSnapshot, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { Ionicons } from '@expo/vector-icons';
import { db } from '../firebase';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { AppText as Text, AppTextInput as TextInput } from '../components/AppText';
import { KeyboardScreen } from '../components/KeyboardScreen';
import { radius, ThemeColors } from '../theme';

export default function Condominio({ navigation }: any) {
  const { perfil } = useAuth();
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const [dados, setDados] = useState<any>(null);
  const [detalhes, setDetalhes] = useState<any>(null);
  const [endereco, setEndereco] = useState('');
  const [salvando, setSalvando] = useState(false);

  useEffect(() => {
    if (!perfil?.condominioId) return;
    const condominioRef = doc(db, 'condominios', perfil.condominioId);
    const detalhesRef = doc(db, 'condominioDetalhes', perfil.condominioId);

    const unsubCondominio = onSnapshot(condominioRef, snap => {
      const valor:any = snap.exists() ? { id:snap.id, ...snap.data() } : null;
      setDados(valor);

      // Migração segura de versões antigas: o endereço já salvo no documento
      // público é movido para a área privada e removido do documento de convite.
      const enderecoLegado = String(valor?.endereco || '').trim();
      if (perfil.tipo === 'porteiro' && enderecoLegado) {
        setDoc(detalhesRef, { endereco:enderecoLegado, atualizadoEm:serverTimestamp() }, { merge:true })
          .then(() => updateDoc(condominioRef, { endereco:deleteField(), atualizadoEm:serverTimestamp() }))
          .catch(() => {});
      }
    });

    const unsubDetalhes = onSnapshot(detalhesRef, snap => {
      const valor:any = snap.exists() ? { id:snap.id, ...snap.data() } : null;
      setDetalhes(valor);
      setEndereco(String(valor?.endereco || ''));
    }, () => {
      setDetalhes(null);
      setEndereco('');
    });

    return () => { unsubCondominio(); unsubDetalhes(); };
  }, [perfil?.condominioId, perfil?.tipo]);

  async function salvarEndereco() {
    if (perfil?.tipo !== 'porteiro' || !perfil.condominioId) return;
    if (endereco.trim().length < 5) return Alert.alert('Endereço', 'Informe um endereço válido do condomínio.');
    if (endereco.trim().length > 300) return Alert.alert('Endereço', 'O endereço deve ter no máximo 300 caracteres.');
    try {
      setSalvando(true);
      await setDoc(doc(db, 'condominioDetalhes', perfil.condominioId), { endereco: endereco.trim(), atualizadoEm: serverTimestamp() }, { merge:true });
      Alert.alert('Endereço salvo', 'O endereço do condomínio foi atualizado para os usuários vinculados.');
    } catch (e:any) {
      Alert.alert('Endereço', 'Não foi possível salvar o endereço. Confira sua conexão e tente novamente.');
    } finally { setSalvando(false); }
  }

  async function copiarCodigo() {
    const codigo = perfil?.condominioCodigo || dados?.codigoExibicao || '';
    if (!codigo) return;
    await Clipboard.setStringAsync(codigo);
    Alert.alert('Código copiado', 'O código do condomínio foi copiado.');
  }

  if (!perfil?.condominioId) return <KeyboardScreen contentContainerStyle={styles.container}><Text style={styles.title}>Condomínio</Text><Text style={styles.muted}>Sua conta ainda não está vinculada a um condomínio.</Text></KeyboardScreen>;

  return <KeyboardScreen contentContainerStyle={styles.container}>
    <View style={styles.header}><TouchableOpacity style={styles.back} onPress={()=>navigation.goBack()}><Ionicons name="arrow-back" size={21} color={colors.text}/></TouchableOpacity><View style={{flex:1,minWidth:0}}><Text style={styles.eyebrow}>CONDOMÍNIO</Text><Text style={styles.title}>{perfil.condominioNome || dados?.nome || 'Condomínio'}</Text></View></View>
    <View style={styles.card}>
      <Text style={styles.label}>CÓDIGO DE ACESSO</Text>
      <Text style={styles.code}>{perfil?.condominioCodigo || dados?.codigoExibicao || '—'}</Text>
      <TouchableOpacity style={styles.copy} onPress={copiarCodigo}><Ionicons name="copy-outline" size={18} color={colors.porter}/><Text style={styles.copyText}>Copiar código</Text></TouchableOpacity>
    </View>

    <TouchableOpacity style={styles.peopleCard} onPress={()=>navigation.navigate('PessoasCondominio')}>
      <View style={styles.peopleIcon}><Ionicons name="people-outline" size={23} color={perfil.tipo==='porteiro'?colors.porter:colors.accent}/></View>
      <View style={{flex:1}}><Text style={styles.peopleTitle}>Pessoas do condomínio</Text><Text style={styles.peopleText}>Veja moradores e usuários da portaria atualmente vinculados.</Text></View>
      <Ionicons name="chevron-forward" size={19} color={colors.muted}/>
    </TouchableOpacity>

    <View style={styles.card}>
      <Text style={styles.label}>ENDEREÇO</Text>
      {perfil.tipo === 'porteiro' ? <>
        <Text style={styles.muted}>Informe o endereço do condomínio. Apenas contas vinculadas podem consultá-lo.</Text>
        <TextInput style={styles.input} placeholder="Rua, número, bairro, cidade" value={endereco} onChangeText={setEndereco} maxLength={300} />
        <TouchableOpacity style={[styles.primary,salvando&&{opacity:.55}]} onPress={salvarEndereco} disabled={salvando}><Text style={styles.primaryText}>{salvando?'Salvando...':'Salvar endereço'}</Text></TouchableOpacity>
      </> : <Text style={styles.address}>{detalhes?.endereco || 'A portaria ainda não cadastrou o endereço.'}</Text>}
    </View>
  </KeyboardScreen>;
}

function makeStyles(colors:ThemeColors){return StyleSheet.create({
  container:{padding:20,paddingBottom:80,backgroundColor:colors.background},header:{flexDirection:'row',gap:12,alignItems:'center',marginBottom:16},back:{width:42,height:42,borderRadius:21,alignItems:'center',justifyContent:'center',backgroundColor:colors.surface,borderWidth:1,borderColor:colors.border},eyebrow:{fontSize:12,fontWeight:'700',letterSpacing:1.7,color:colors.porter},title:{fontSize:31,fontWeight:'700'},muted:{fontSize:15,color:colors.muted,marginTop:8,lineHeight:20},card:{backgroundColor:colors.surface,borderRadius:radius.large,borderWidth:1,borderColor:colors.border,padding:18,marginBottom:12},label:{fontSize:11,fontWeight:'700',letterSpacing:1.5,color:colors.muted},code:{fontSize:34,fontWeight:'700',letterSpacing:3,marginTop:7,color:colors.porter},copy:{flexDirection:'row',alignItems:'center',gap:6,marginTop:10},copyText:{fontWeight:'700',color:colors.porter},peopleCard:{backgroundColor:colors.surface,borderRadius:radius.large,borderWidth:1,borderColor:colors.border,padding:16,marginBottom:12,flexDirection:'row',alignItems:'center',gap:11},peopleIcon:{width:43,height:43,borderRadius:22,backgroundColor:colors.surfaceSoft,alignItems:'center',justifyContent:'center'},peopleTitle:{fontSize:18,fontWeight:'700',color:colors.text},peopleText:{fontSize:14,color:colors.muted,lineHeight:18,marginTop:2},input:{backgroundColor:colors.surfaceSoft,borderRadius:radius.medium,borderWidth:1,borderColor:colors.border,padding:13,marginTop:10},primary:{height:48,borderRadius:radius.pill,backgroundColor:colors.porter,alignItems:'center',justifyContent:'center',marginTop:9},primaryText:{color:'#fff',fontWeight:'700'},address:{fontSize:17,lineHeight:23,marginTop:10}
});}
