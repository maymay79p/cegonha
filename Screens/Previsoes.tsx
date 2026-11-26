import { corSobreFundo } from '../utils/acessibilidade';
import React, { useEffect, useMemo, useState } from 'react';
import { Alert, StyleSheet, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { collection, deleteDoc, doc, onSnapshot, query, serverTimestamp, updateDoc, where, writeBatch } from 'firebase/firestore';
import { db } from '../firebase';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { AppText as Text, AppTextInput as TextInput } from '../components/AppText';
import { KeyboardScreen } from '../components/KeyboardScreen';
import { EmptyState } from '../components/States';
import { radius, ThemeColors } from '../theme';

const LIMITE_DESCRICAO = 300;

export default function Previsoes() {
  const { user, perfil } = useAuth();
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const [lista, setLista] = useState<any[]>([]);
  const [descricao, setDescricao] = useState('');
  const [rastreio, setRastreio] = useState('');
  const [transportadora, setTransportadora] = useState('');
  const [previsao, setPrevisao] = useState('');
  const [atrasada, setAtrasada] = useState(false);
  const [editandoId, setEditandoId] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!user) { setLista([]); return; }
    const q = query(collection(db, 'previsoes'), where('moradorId', '==', user.uid));
    return onSnapshot(q, snap => {
      const dados = snap.docs.map(d => ({ id: d.id, ...d.data() })) as any[];
      dados.sort((a, b) => (b.criadaEm?.seconds || 0) - (a.criadaEm?.seconds || 0));
      setLista(dados);
    }, () => setLista([]));
  }, [user?.uid]);

  function limparFormulario() {
    setDescricao(''); setRastreio(''); setTransportadora(''); setPrevisao(''); setAtrasada(false); setEditandoId(null);
  }

  function editar(item: any) {
    setEditandoId(item.id); setDescricao(item.descricao || ''); setRastreio(item.codigoRastreio || ''); setTransportadora(item.transportadora || ''); setPrevisao(item.previsao || ''); setAtrasada(!!item.atrasada);
  }

  async function salvar() {
    if (!user || !perfil) return;
    if (!perfil.condominioId) return Alert.alert('Condomínio necessário', 'Vincule sua conta a um condomínio antes de cadastrar uma entrega prevista. Assim a portaria também poderá acompanhar o que está a caminho.');
    const descricaoLimpa = descricao.trim();
    if (!descricaoLimpa) return Alert.alert('Atenção', 'Informe uma descrição da encomenda.');
    if (descricaoLimpa.length > LIMITE_DESCRICAO) return Alert.alert('Descrição muito longa', `Use no máximo ${LIMITE_DESCRICAO} caracteres.`);
    try {
      setLoading(true);
      const estavaEditando = !!editandoId;
      const dados = { descricao: descricaoLimpa, codigoRastreio: rastreio.trim(), transportadora: transportadora.trim(), previsao: previsao.trim(), atrasada, atualizadoEm: serverTimestamp() };
      if (editandoId) {
        await updateDoc(doc(db, 'previsoes', editandoId), dados);
      } else {
        const previsaoRef = doc(collection(db, 'previsoes'));
        const notificacaoRef = doc(collection(db, 'notificacoes'));
        const batch = writeBatch(db);
        batch.set(previsaoRef, { moradorId: user.uid, condominioId: perfil.condominioId, ...dados, criadaEm: serverTimestamp() });
        batch.set(notificacaoRef, {
          destinatarioTipo: 'porteiro',
          condominioId: perfil.condominioId,
          remetenteId: user.uid,
          remetenteNome: perfil.nome || user.displayName || 'Morador',
          referenciaId: previsaoRef.id,
          tipo: 'previsao',
          mensagem: `${perfil.nome || 'Um morador'} informou uma entrega prevista: ${descricaoLimpa}${perfil.bloco || perfil.apartamento ? ` · Bloco ${perfil.bloco || '-'} · Ap. ${perfil.apartamento || '-'}` : ''}.`,
          lidaPor: [],
          criadaEm: serverTimestamp(),
        });
        await batch.commit();
      }
      limparFormulario();
      Alert.alert('Pronto', estavaEditando ? 'Entrega prevista atualizada.' : 'Entrega prevista registrada e comunicada à portaria.');
    } catch (e: any) {
      const codigo = String(e?.code || '');
      const mensagem = codigo.includes('permission-denied')
        ? 'Não foi possível salvar a entrega. Confira se sua conta está vinculada ao condomínio e tente novamente.'
        : e?.message || 'Não foi possível salvar.';
      Alert.alert('Erro', mensagem);
    } finally { setLoading(false); }
  }

  function excluir(item: any) {
    Alert.alert('Excluir entrega prevista','Deseja remover esta entrega da sua lista?',[{ text:'Cancelar', style:'cancel' },{ text:'Excluir', style:'destructive', onPress:async()=>{
      try { await deleteDoc(doc(db,'previsoes',item.id)); if(editandoId===item.id) limparFormulario(); }
      catch(e:any){ Alert.alert('Erro',e?.message||'Não foi possível excluir.'); }
    }}]);
  }

  return <KeyboardScreen contentContainerStyle={styles.container}>
    <Text style={styles.eyebrow}>ESPERADAS</Text><Text style={styles.title}>Entregas esperadas</Text><Text style={styles.help}>Acompanhe o que está a caminho.</Text>
    <View style={styles.summary}><View style={styles.summaryIcon}><Ionicons name="cube-outline" size={24} color={colors.accent}/></View><View style={{flex:1}}><Text style={styles.summaryNumber}>{lista.length} {lista.length===1?'entrega':'entregas'}</Text><Text style={styles.summaryLabel}>{lista.filter(i=>i.atrasada).length} em atraso · {lista.filter(i=>!i.atrasada).length} a caminho</Text></View></View>
    {!perfil?.condominioId && <View style={styles.warningBox}><Ionicons name="information-circle-outline" size={20} color={colors.warning}/><Text style={styles.warningText}>Vincule seu condomínio no Perfil para cadastrar entregas previstas e compartilhá-las com a portaria.</Text></View>}
    <View style={styles.formCard}>
      <View style={styles.formHeading}><Ionicons name={editandoId?'create-outline':'add-circle-outline'} size={22} color={colors.accent}/><Text style={styles.formTitle}>{editandoId?'Editar entrega':'Nova entrega'}</Text></View>
      {editandoId && <View style={styles.editBanner}><Ionicons name="create-outline" size={18} color={colors.accent}/><Text style={styles.editText}>Editando uma entrega prevista</Text></View>}
      <TextInput style={styles.input} placeholder="Descrição da encomenda" value={descricao} onChangeText={setDescricao} returnKeyType="next" maxLength={LIMITE_DESCRICAO} />
      <TextInput style={styles.input} placeholder="Código de rastreio" value={rastreio} onChangeText={setRastreio} returnKeyType="next" />
      <TextInput style={styles.input} placeholder="Transportadora" value={transportadora} onChangeText={setTransportadora} returnKeyType="next" />
      <TextInput style={styles.input} placeholder="Previsão de chegada" value={previsao} onChangeText={setPrevisao} returnKeyType="done" onSubmitEditing={salvar} />
      <TouchableOpacity style={styles.checkRow} onPress={()=>setAtrasada(v=>!v)}><Ionicons name={atrasada?'checkbox':'square-outline'} size={22} color={atrasada?colors.accent:colors.muted}/><Text style={styles.checkText}>Marcar como atrasada</Text></TouchableOpacity>
      <TouchableOpacity style={[styles.button,(loading||!perfil?.condominioId)&&styles.disabled]} onPress={salvar} disabled={loading||!perfil?.condominioId}><Text style={styles.buttonText}>{loading?'Salvando...':editandoId?'Salvar alterações':'Adicionar entrega'}</Text><Ionicons name={editandoId?'checkmark':'arrow-forward'} size={18} color={corSobreFundo(colors.accent)}/></TouchableOpacity>
      {editandoId&&<TouchableOpacity style={styles.cancelEdit} onPress={limparFormulario}><Text style={styles.cancelEditText}>Cancelar edição</Text></TouchableOpacity>}
    </View>

    <View style={[styles.formCard,styles.expectedCard]}>
      <View style={styles.sectionRow}><Ionicons name="time-outline" size={22} color={colors.accent}/><Text style={[styles.formTitle,{flex:1}]}>Esperadas</Text><View style={styles.countBadge}><Text style={styles.count}>{lista.length}</Text></View></View>
    {!lista.length ? <EmptyState icon="time-outline" title="Nenhuma entrega prevista" text="Quando você cadastrar uma encomenda a caminho, ela aparecerá aqui."/> : lista.map(item=><View key={item.id} style={styles.card}>
      <View style={styles.cardIcon}><Ionicons name="time-outline" size={19} color={colors.accent}/></View>
      <View style={styles.cardCopy}><Text style={styles.name}>{item.descricao}</Text>{!!item.transportadora&&<Text style={styles.meta}>{item.transportadora}</Text>}{!!item.codigoRastreio&&<Text style={styles.meta}>Rastreio: {item.codigoRastreio}</Text>}{!!item.previsao&&<Text style={styles.meta}>Previsão: {item.previsao}</Text>}{item.atrasada&&<Text style={styles.late}>Atrasada</Text>}</View>
      <View style={styles.cardActions}><TouchableOpacity style={styles.iconButton} onPress={()=>editar(item)}><Ionicons name="create-outline" size={19} color={colors.accent}/></TouchableOpacity><TouchableOpacity style={styles.iconButton} onPress={()=>excluir(item)}><Ionicons name="trash-outline" size={19} color={colors.danger}/></TouchableOpacity></View>
    </View>)}
    </View>
  </KeyboardScreen>;
}

function makeStyles(colors:ThemeColors){return StyleSheet.create({
  summary:{flexDirection:'row',alignItems:'center',gap:12,padding:15,marginBottom:15,backgroundColor:colors.accentSoft,borderRadius:radius.large,borderWidth:1,borderColor:colors.border},summaryIcon:{width:48,height:48,borderRadius:24,backgroundColor:colors.surface,alignItems:'center',justifyContent:'center'},summaryNumber:{fontSize:21,fontWeight:'700',color:colors.text},summaryLabel:{fontSize:13,color:colors.muted,marginTop:2},formHeading:{flexDirection:'row',alignItems:'center',gap:8,marginBottom:12},formTitle:{fontSize:20,fontWeight:'700',color:colors.text},container:{paddingHorizontal:20,paddingTop:22,paddingBottom:140,backgroundColor:colors.background},eyebrow:{fontSize:12,fontWeight:'700',letterSpacing:2,color:colors.accent},title:{fontSize:34,fontWeight:'700',color:colors.text,marginTop:4},help:{fontSize:16,color:colors.muted,marginTop:4,marginBottom:16,lineHeight:21},warningBox:{flexDirection:'row',alignItems:'center',gap:8,backgroundColor:colors.surfaceSoft,borderRadius:radius.medium,padding:12,borderWidth:1,borderColor:colors.border,marginBottom:12},warningText:{flex:1,fontSize:14,lineHeight:19,color:colors.muted},formCard:{backgroundColor:colors.surface,borderRadius:radius.large,padding:16,borderWidth:1,borderColor:colors.border,},editBanner:{flexDirection:'row',alignItems:'center',gap:7,backgroundColor:colors.accentSoft,padding:10,borderRadius:radius.small,marginBottom:10},editText:{fontWeight:'700',color:colors.accent},input:{backgroundColor:colors.surfaceSoft,borderWidth:1,borderColor:colors.border,borderRadius:radius.medium,paddingHorizontal:15,paddingVertical:13,marginBottom:10},checkRow:{flexDirection:'row',alignItems:'center',gap:9,paddingVertical:5,marginBottom:10},checkText:{fontSize:16,fontWeight:'600'},button:{backgroundColor:colors.accent,padding:14,borderRadius:radius.pill,alignItems:'center',justifyContent:'center',flexDirection:'row',gap:8},buttonText:{color:corSobreFundo(colors.accent),fontSize:17,fontWeight:'700'},cancelEdit:{alignItems:'center',paddingTop:12},cancelEditText:{fontWeight:'700',color:colors.muted},expectedCard:{marginTop:14},sectionRow:{flexDirection:'row',alignItems:'center',gap:8,marginBottom:12},countBadge:{minWidth:28,paddingHorizontal:9,paddingVertical:5,borderRadius:radius.pill,backgroundColor:colors.accentSoft,alignItems:'center'},count:{fontSize:14,color:colors.accent,fontWeight:'700'},card:{backgroundColor:colors.surfaceSoft,padding:12,borderRadius:radius.medium,marginTop:7,borderWidth:1,borderColor:colors.border,flexDirection:'row',gap:11},cardIcon:{width:38,height:38,borderRadius:19,backgroundColor:colors.accentSoft,alignItems:'center',justifyContent:'center'},cardCopy:{flex:1},name:{fontWeight:'700',fontSize:18},meta:{fontSize:14,color:colors.muted,marginTop:1},late:{color:colors.danger,fontWeight:'700',marginTop:4},cardActions:{justifyContent:'center',gap:8},iconButton:{width:36,height:36,borderRadius:18,backgroundColor:colors.surfaceSoft,alignItems:'center',justifyContent:'center'},disabled:{opacity:0.55}
});}
