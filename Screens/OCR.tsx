import { corSobreFundo } from '../utils/acessibilidade';
import { CAMPOS_ENDERECO, Endereco, normalizarEndereco } from '../utils/endereco';
import React, { useEffect, useMemo, useState } from 'react';
import { Alert, Image, ScrollView, StyleSheet, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import * as ImageManipulator from 'expo-image-manipulator';
import { reconhecerEtiqueta, recalcularCandidatosOCR } from '../ocr';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { AppText as Text, AppTextInput as TextInput } from '../components/AppText';
import { radius, shadow, ThemeColors } from '../theme';

const LIMITE_UPLOAD_BYTES = 900000;

function tamanhoBase64(base64: string) {
  return Math.ceil(base64.length * 0.75);
}

async function prepararImagemOCR(asset: ImagePicker.ImagePickerAsset) {
  const larguraOriginal = asset.width || 1400;
  const alturaOriginal = asset.height || larguraOriginal;
  const ladoMaior=Math.max(larguraOriginal,alturaOriginal);
  const largura=(max:number)=>Math.max(1,Math.round(larguraOriginal*Math.min(1,max/ladoMaior)));
  // Primeiro preserva letras pequenas; reduz resolução/qualidade apenas
  // quando necessário para respeitar o limite do serviço gratuito.
  const tentativas = [
    { width: largura(2200), compress: 0.86 },
    { width: largura(1800), compress: 0.76 },
    { width: largura(1450), compress: 0.67 },
    { width: largura(1100), compress: 0.54 },
    { width: largura(900), compress: 0.44 },
  ];

  for (const tentativa of tentativas) {
    const tratada = await ImageManipulator.manipulateAsync(
      asset.uri,
      [{ resize: { width: tentativa.width } }],
      {
        compress: tentativa.compress,
        format: ImageManipulator.SaveFormat.JPEG,
        base64: true,
      },
    );

    if (tratada.base64 && tamanhoBase64(tratada.base64) <= LIMITE_UPLOAD_BYTES) {
      return {
        uri: tratada.uri,
        base64Image: `data:image/jpeg;base64,${tratada.base64}`,
      };
    }
  }

  throw new Error('A foto ficou grande demais. Aproxime a câmera dos dados do destinatário e tente novamente.');
}

export default function OCR({ navigation }: any) {
  const { perfil } = useAuth();
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const [imagem, setImagem] = useState<string | null>(null);
  const [resultado, setResultado] = useState<any>(null);
  const [carregando, setCarregando] = useState(false);
  const [editandoDados, setEditandoDados] = useState(false);
  const [aplicandoEdicao, setAplicandoEdicao] = useState(false);
  const [nomeEdicao, setNomeEdicao] = useState('');
  const [blocoEdicao, setBlocoEdicao] = useState('');
  const [apartamentoEdicao, setApartamentoEdicao] = useState('');
  const [enderecoEdicao,setEnderecoEdicao]=useState<Endereco>(normalizarEndereco());
  const [tipoTexto, setTipoTexto] = useState<'impresso'|'manuscrito'>('impresso');
  const [iluminacao, setIluminacao] = useState<'boa'|'media'|'ruim'>('boa');
  const [tempoMs, setTempoMs] = useState(0);

  useEffect(() => {
    if (perfil && perfil.tipo !== 'porteiro') {
      Alert.alert('Acesso restrito', 'O reconhecimento de etiquetas é exclusivo da portaria.');
      navigation.goBack();
    }
  }, [perfil?.tipo]);

  function limparLeitura() {
    setImagem(null);
    setResultado(null);
    setTempoMs(0);
    setEditandoDados(false);
    setAplicandoEdicao(false);
    setNomeEdicao('');
    setBlocoEdicao('');
    setApartamentoEdicao('');
  }

  function removerSomenteFoto() {
    setImagem(null);
  }

  function confirmarDescarte() {
    Alert.alert(
      'Descartar leitura?',
      'A foto temporária e os dados reconhecidos desta tentativa serão removidos da tela. Nada desta tentativa fica salvo no Cegonha antes da confirmação da encomenda.',
      [
        { text: 'Cancelar', style: 'cancel' },
        { text: 'Descartar', style: 'destructive', onPress: limparLeitura },
      ],
    );
  }

  async function prepararEAnalisar(asset: ImagePicker.ImagePickerAsset) {
    try {
      limparLeitura();
      setCarregando(true);

      const preparada = await prepararImagemOCR(asset);
      setImagem(preparada.uri);

      const inicio = Date.now();
      const resposta = await reconhecerEtiqueta(
        preparada.base64Image,
        perfil?.condominioId || '',
        tipoTexto,
      );
      const duracao = Date.now() - inicio;
      setTempoMs(duracao);
      setResultado({ ...resposta, tempoMs: duracao, dadosEditados: false });
    } catch (e: any) {
      Alert.alert('Não foi possível ler a etiqueta', 'Confira a conexão com a internet e tente novamente ou registre a encomenda manualmente.');
    } finally {
      setCarregando(false);
    }
  }

  async function tirarFoto() {
    const permissao = await ImagePicker.requestCameraPermissionsAsync();
    if (!permissao.granted) return Alert.alert('Permissão necessária', 'Autorize o uso da câmera.');
    const foto = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.9 });
    if (!foto.canceled) await prepararEAnalisar(foto.assets[0]);
  }

  async function escolherFoto() {
    const permissao = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permissao.granted) return Alert.alert('Permissão necessária', 'Autorize o acesso às fotos.');
    const foto = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.9 });
    if (!foto.canceled) await prepararEAnalisar(foto.assets[0]);
  }

  function abrirEdicao() {
    if (!resultado) return;
    setNomeEdicao(String(resultado.nome || ''));
    setBlocoEdicao(String(resultado.bloco || ''));
    setApartamentoEdicao(String(resultado.apartamento || ''));
    setEnderecoEdicao(normalizarEndereco(resultado));
    setEditandoDados(true);
  }

  function cancelarEdicao() {
    setEditandoDados(false);
    setNomeEdicao('');
    setBlocoEdicao('');
    setApartamentoEdicao('');
  }

  async function aplicarCorrecoes() {
    if (!resultado || !perfil?.condominioId || aplicandoEdicao) return;

    const nome = nomeEdicao.replace(/\s+/g, ' ').trim();
    const bloco = blocoEdicao.trim().toUpperCase();
    const apartamento = apartamentoEdicao.trim().toUpperCase();

    if (!nome && !bloco && !apartamento && !Object.values(enderecoEdicao).some(v=>v.trim())) {
      return Alert.alert('Dados reconhecidos', 'Mantenha pelo menos um dado para recalcular os moradores mais prováveis.');
    }

    try {
      setAplicandoEdicao(true);
      const dadosCorrigidos = {
        nome: nome || null,
        ...normalizarEndereco(enderecoEdicao),
        bloco: bloco || null,
        apartamento: apartamento || null,
      };
      // Ao editar manualmente, o ranking usa apenas os valores corrigidos e não
      // reaproveita o texto bruto antigo, evitando que uma leitura errada volte a
      // influenciar a sugestão de morador.
      const candidatos = await recalcularCandidatosOCR(dadosCorrigidos, perfil.condominioId);
      setResultado((atual: any) => ({
        ...atual,
        ...dadosCorrigidos,
        candidatos,
        dadosEditados: true,
      }));
      setEditandoDados(false);
    } catch (e:any) {
      Alert.alert('Dados reconhecidos', e?.message || 'Não foi possível recalcular os moradores após a correção.');
    } finally {
      setAplicandoEdicao(false);
    }
  }

  function metaOCR() {
    const top = resultado?.candidatos?.[0];
    return {
      tipoTexto,
      iluminacao,
      tempoMs,
      topCandidatoId: top?.id || '',
      topScore: top?.score || 0,
      nomeDetectado: resultado?.nome || '',
      blocoDetectado: resultado?.bloco || '',
      apartamentoDetectado: resultado?.apartamento || '',
      reconheceuNome: !!resultado?.nome,
      reconheceuEndereco: !!(resultado?.cep||resultado?.rua||resultado?.numero||resultado?.bairro||resultado?.cidade||resultado?.estado),
      reconheceuBloco: !!resultado?.bloco,
      reconheceuApartamento: !!resultado?.apartamento,
    };
  }

  function selecionar(candidato?: any) {
    const ocrMeta = metaOCR();
    setImagem(null);
    navigation.navigate('EncomendaForm', { candidato, ocrMeta });
  }

  if (perfil?.tipo !== 'porteiro') return null;

  return <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
    <View style={styles.headerRow}>
      <View style={{flex:1}}>
        <Text style={styles.eyebrow}>PORTARIA</Text>
        <Text style={styles.title}>Reconhecer etiqueta</Text>
      </View>
      <TouchableOpacity style={styles.historyButton} onPress={()=>navigation.navigate('OCRHistorico')}>
        <Ionicons name="time-outline" size={19} color={colors.porter}/>
        <Text style={styles.historyText}>Histórico</Text>
      </TouchableOpacity>
    </View>
    <Text style={styles.condo}>{perfil.condominioNome || 'Condomínio'}</Text>{!!perfil.condominioCodigo&&<Text style={{color:colors.muted,fontSize:13}}>Código: {perfil.condominioCodigo}</Text>}
    <Text style={styles.help}>Fotografe a etiqueta de perto, sem cortar o nome e o endereço do destinatário.</Text>

    <View style={styles.privacyCard}>
      <Ionicons name="shield-checkmark-outline" size={19} color={colors.success}/>
      <Text style={styles.privacyText}>A imagem é analisada para extrair os dados e não é armazenada no Cegonha. Evite fotografar dados desnecessários.</Text>
    </View>


    <View style={styles.studyCard}>
      <Text style={styles.studyTitle}>Condições da leitura</Text>
      <View style={styles.chips}>{(['impresso','manuscrito'] as const).map(v => <TouchableOpacity key={v} style={[styles.chip,tipoTexto===v&&styles.chipActive]} onPress={()=>setTipoTexto(v)}><Text style={[styles.chipText,tipoTexto===v&&styles.chipTextActive]}>{v === 'impresso' ? 'Impresso' : 'Manuscrito'}</Text></TouchableOpacity>)}</View>
      <View style={[styles.chips,{marginTop:8}]}>{(['boa','media','ruim'] as const).map(v => <TouchableOpacity key={v} style={[styles.chip,iluminacao===v&&styles.chipActive]} onPress={()=>setIluminacao(v)}><Text style={[styles.chipText,iluminacao===v&&styles.chipTextActive]}>{v === 'media' ? 'Média' : v[0].toUpperCase()+v.slice(1)}</Text></TouchableOpacity>)}</View>
    </View>

    <View style={styles.actionsRow}>
      <TouchableOpacity style={styles.mainAction} onPress={tirarFoto} disabled={carregando}><Ionicons name="camera-outline" size={24} color={corSobreFundo(colors.porter)} /><Text style={styles.mainActionTitle}>{carregando ? 'Analisando...' : 'Usar câmera'}</Text></TouchableOpacity>
      <TouchableOpacity style={styles.altAction} onPress={escolherFoto} disabled={carregando}><Ionicons name="images-outline" size={24} color={colors.porter} /><Text style={styles.altActionTitle}>Galeria</Text></TouchableOpacity>
    </View>

    {imagem && <View style={styles.previewBox}>
      <Image source={{ uri: imagem }} style={styles.image} />
      <Text style={styles.previewNote}>Prévia temporária · não é salva pelo Cegonha.</Text>
      {!!resultado && <TouchableOpacity style={styles.removePhoto} onPress={removerSomenteFoto}><Ionicons name="image-outline" size={17} color={colors.porter}/><Text style={styles.removePhotoText}>Remover foto e manter os dados reconhecidos</Text></TouchableOpacity>}
    </View>}

    {resultado && <View style={styles.result}>
      <View style={styles.resultHeader}>
        <View style={{flex:1}}><Text style={styles.resultTitle}>Leitura concluída</Text>{resultado.dadosEditados&&<View style={styles.reviewedBadge}><Ionicons name="create-outline" size={13} color={colors.success}/><Text style={styles.reviewedText}>Dados revisados pela portaria</Text></View>}</View>
        <Text style={styles.time}>{(tempoMs/1000).toFixed(1)} s</Text>
      </View>

      {!editandoDados ? <>
        <View style={styles.dataBox}><Text style={styles.dataLabel}>Nome</Text><Text style={styles.dataValue}>{resultado.nome || 'Não identificado'}</Text></View>
        {(['cep','rua','numero','bairro','cidade','estado'] as const).map(campo=><View key={campo} style={styles.dataBox}><Text style={styles.dataLabel}>{({cep:'CEP',rua:'Rua',numero:'Número',bairro:'Bairro',cidade:'Cidade',estado:'Estado'})[campo]}</Text><Text style={styles.dataValue}>{resultado[campo] || '—'}</Text></View>)}
        <View style={styles.dataGrid}><View style={styles.dataBox}><Text style={styles.dataLabel}>Bloco</Text><Text style={styles.dataValue}>{resultado.bloco || '—'}</Text></View><View style={styles.dataBox}><Text style={styles.dataLabel}>Apartamento</Text><Text style={styles.dataValue}>{resultado.apartamento || '—'}</Text></View></View>
        <TouchableOpacity style={styles.editDataButton} onPress={abrirEdicao}><Ionicons name="create-outline" size={18} color={colors.porter}/><Text style={styles.editDataText}>Editar dados reconhecidos</Text></TouchableOpacity>
      </> : <View style={styles.editPanel}>
        <View style={styles.editHeader}><View style={{flex:1}}><Text style={styles.editTitle}>Corrigir leitura</Text><Text style={styles.editHelp}>Revise os dados antes de confirmar.</Text></View><Ionicons name="create-outline" size={21} color={colors.porter}/></View>
        <Text style={styles.editLabel}>Nome / morador</Text>
        <TextInput style={styles.editInput} value={nomeEdicao} onChangeText={setNomeEdicao} placeholder="Nome reconhecido" autoCapitalize="words" maxLength={80}/>
        <View style={styles.editGrid}>
          <View style={{flex:1}}><Text style={styles.editLabel}>Bloco / torre</Text><TextInput style={styles.editInput} value={blocoEdicao} onChangeText={setBlocoEdicao} placeholder="A" autoCapitalize="characters" maxLength={10}/></View>
          <View style={{flex:1}}><Text style={styles.editLabel}>Apartamento</Text><TextInput style={styles.editInput} value={apartamentoEdicao} onChangeText={setApartamentoEdicao} placeholder="203" autoCapitalize="characters" maxLength={10}/></View>
        </View>
        {CAMPOS_ENDERECO.map(c=><View key={c.chave}><Text style={styles.editLabel}>{c.label}</Text><TextInput style={styles.editInput} value={enderecoEdicao[c.chave]} onChangeText={v=>setEnderecoEdicao(a=>({...a,[c.chave]:v}))} placeholder={c.label} maxLength={c.limite} keyboardType={c.chave==='cep'?'numeric':'default'}/></View>)}
        <View style={styles.editActions}>
          <TouchableOpacity style={styles.cancelEditButton} onPress={cancelarEdicao} disabled={aplicandoEdicao}><Text style={styles.cancelEditText}>Cancelar</Text></TouchableOpacity>
          <TouchableOpacity style={[styles.applyEditButton,aplicandoEdicao&&{opacity:.55}]} onPress={aplicarCorrecoes} disabled={aplicandoEdicao}><Ionicons name="checkmark" size={18} color={corSobreFundo(colors.porter)}/><Text style={styles.applyEditText}>{aplicandoEdicao?'Buscando...':'Aplicar correções'}</Text></TouchableOpacity>
        </View>
      </View>}

      <Text style={styles.section}>Sugestões de moradores</Text>
      {!!resultado.candidatos.length&&<Text style={styles.help}>{resultado.candidatos[0].score<.8||(resultado.candidatos.length>1&&resultado.candidatos[0].score-resultado.candidatos[1].score<.1)?'Os dados não identificam uma pessoa com segurança. Confira o nome e o apartamento.':'Confira o nome e o endereço antes de confirmar. A semelhança não garante a identificação.'}</Text>}
      {resultado.candidatos.map((m:any,index:number)=><TouchableOpacity key={m.id} style={[styles.candidate,index===0&&styles.candidateTop]} onPress={()=>selecionar(m)} disabled={editandoDados}><View style={{flex:1}}><Text style={styles.name}>{m.nome}</Text><Text style={styles.meta}>Bloco {m.bloco || '-'} · Ap. {m.apartamento || '-'}</Text></View><Text style={styles.scoreNumber}>{Math.round(m.score*100)}% de semelhança</Text></TouchableOpacity>)}
      {!resultado.candidatos.length && <Text style={styles.none}>Não encontramos dados suficientes de um morador. Confira se a etiqueta mostra o destinatário e busque pelo nome manualmente.</Text>}
      <TouchableOpacity style={[styles.manual,editandoDados&&{opacity:.45}]} onPress={()=>selecionar(undefined)} disabled={editandoDados}><Ionicons name="search-outline" size={18} color={colors.porter}/><Text style={styles.manualText}>Corrigir ou buscar morador manualmente</Text></TouchableOpacity>
      <TouchableOpacity style={[styles.discard,editandoDados&&{opacity:.45}]} onPress={confirmarDescarte} disabled={editandoDados}><Ionicons name="trash-outline" size={18} color={colors.danger}/><Text style={styles.discardText}>Descartar leitura inteira</Text></TouchableOpacity>
    </View>}
  </ScrollView>;
}

function makeStyles(colors:ThemeColors){return StyleSheet.create({
  container:{padding:22,paddingBottom:130,backgroundColor:colors.background,flexGrow:1},headerRow:{flexDirection:'row',alignItems:'center',gap:10},eyebrow:{fontSize:12,fontWeight:'700',letterSpacing:1.8,color:colors.porter},title:{fontSize:34,fontWeight:'700',color:colors.text,marginTop:4},condo:{color:colors.muted,fontSize:16,marginTop:2},help:{color:colors.muted,fontSize:17,lineHeight:23,marginTop:12,marginBottom:12},privacyCard:{backgroundColor:colors.surfaceSoft,borderRadius:radius.medium,padding:12,marginBottom:10,borderWidth:1,borderColor:colors.border,flexDirection:'row',gap:9,alignItems:'center'},privacyText:{flex:1,fontSize:14,lineHeight:19,color:colors.muted},demoCard:{backgroundColor:colors.surface,borderRadius:radius.medium,padding:12,marginBottom:14,borderWidth:1,borderColor:colors.border,flexDirection:'row',gap:9,alignItems:'flex-start'},demoText:{flex:1,fontSize:13,lineHeight:18,color:colors.muted},historyButton:{paddingHorizontal:12,paddingVertical:10,borderRadius:radius.pill,backgroundColor:colors.porterSoft,flexDirection:'row',gap:6,alignItems:'center'},historyText:{fontWeight:'700',color:colors.porter},studyCard:{backgroundColor:colors.surface,borderRadius:radius.medium,padding:15,marginBottom:15,borderWidth:1,borderColor:colors.border},studyTitle:{fontSize:17,fontWeight:'700',marginBottom:9},chips:{flexDirection:'row',gap:7,flexWrap:'wrap'},chip:{paddingHorizontal:13,paddingVertical:8,borderRadius:radius.pill,backgroundColor:colors.surfaceSoft,borderWidth:1,borderColor:colors.border},chipActive:{backgroundColor:colors.porter,borderColor:colors.porter},chipText:{fontSize:14},chipTextActive:{color:corSobreFundo(colors.porter),fontWeight:'700'},actionsRow:{flexDirection:'row',gap:10},mainAction:{flex:1,backgroundColor:colors.porter,borderRadius:radius.large,padding:16,...shadow},altAction:{width:110,backgroundColor:colors.surface,borderRadius:radius.large,padding:16,borderWidth:1,borderColor:colors.border},mainActionTitle:{color:corSobreFundo(colors.porter),fontSize:18,fontWeight:'700',marginTop:12},altActionTitle:{fontSize:17,fontWeight:'700',marginTop:12},previewBox:{marginTop:16},image:{width:'100%',height:250,borderRadius:radius.large},previewNote:{fontSize:12,color:colors.muted,marginTop:6,textAlign:'center'},removePhoto:{marginTop:8,minHeight:42,borderRadius:radius.pill,backgroundColor:colors.porterSoft,flexDirection:'row',alignItems:'center',justifyContent:'center',gap:7,paddingHorizontal:12},removePhotoText:{fontWeight:'700',fontSize:13,color:colors.porter},result:{backgroundColor:colors.surface,borderRadius:radius.large,padding:17,marginTop:16,borderWidth:1,borderColor:colors.border,...shadow},resultHeader:{flexDirection:'row',justifyContent:'space-between',alignItems:'flex-start',gap:10},resultTitle:{fontSize:24,fontWeight:'700'},reviewedBadge:{alignSelf:'flex-start',marginTop:5,flexDirection:'row',alignItems:'center',gap:4},reviewedText:{fontSize:12,fontWeight:'700',color:colors.success},time:{fontSize:14,color:colors.info,fontWeight:'700',marginTop:5},dataGrid:{flexDirection:'row',gap:8},dataBox:{flex:1,backgroundColor:colors.surfaceSoft,padding:10,borderRadius:radius.small,marginTop:9},dataLabel:{fontSize:11,color:colors.muted,textTransform:'uppercase'},dataValue:{fontSize:15,fontWeight:'700',marginTop:3},editDataButton:{minHeight:44,marginTop:10,borderRadius:radius.pill,backgroundColor:colors.porterSoft,flexDirection:'row',alignItems:'center',justifyContent:'center',gap:7,paddingHorizontal:12},editDataText:{fontSize:14,fontWeight:'700',color:colors.porter},editPanel:{marginTop:10,padding:13,borderRadius:radius.medium,backgroundColor:colors.surfaceSoft,borderWidth:1,borderColor:colors.border},editHeader:{flexDirection:'row',alignItems:'flex-start',gap:10,marginBottom:8},editTitle:{fontSize:18,fontWeight:'700'},editHelp:{fontSize:12,color:colors.muted,lineHeight:17,marginTop:2},editLabel:{fontSize:11,fontWeight:'700',color:colors.muted,textTransform:'uppercase',letterSpacing:.4,marginTop:7,marginBottom:4},editInput:{minHeight:45,backgroundColor:colors.surface,borderWidth:1,borderColor:colors.border,borderRadius:radius.small,paddingHorizontal:11,paddingVertical:9},editGrid:{flexDirection:'row',gap:8},editActions:{flexDirection:'row',gap:8,marginTop:13},cancelEditButton:{flex:1,minHeight:45,borderRadius:radius.pill,borderWidth:1,borderColor:colors.border,alignItems:'center',justifyContent:'center'},cancelEditText:{fontSize:14,fontWeight:'700',color:colors.muted},applyEditButton:{flex:1.4,minHeight:45,borderRadius:radius.pill,backgroundColor:colors.porter,flexDirection:'row',alignItems:'center',justifyContent:'center',gap:6,paddingHorizontal:10},applyEditText:{fontSize:14,fontWeight:'700',color:corSobreFundo(colors.porter)},section:{fontSize:21,fontWeight:'700',marginTop:18,marginBottom:9},candidate:{flexDirection:'row',justifyContent:'space-between',alignItems:'center',padding:13,borderRadius:radius.medium,borderWidth:1,borderColor:colors.border,marginBottom:8},candidateTop:{borderColor:colors.success,backgroundColor:colors.surfaceSoft},name:{fontSize:18,fontWeight:'700'},meta:{fontSize:13,color:colors.muted,marginTop:2},scoreNumber:{fontSize:20,fontWeight:'700',color:colors.success},none:{color:colors.muted,fontSize:15,marginBottom:8},manual:{marginTop:6,height:48,borderRadius:radius.pill,backgroundColor:colors.porterSoft,flexDirection:'row',alignItems:'center',justifyContent:'center',gap:7},manualText:{fontWeight:'700',color:colors.porter},discard:{marginTop:10,height:48,borderRadius:radius.pill,borderWidth:1,borderColor:colors.danger,flexDirection:'row',alignItems:'center',justifyContent:'center',gap:7},discardText:{fontWeight:'700',color:colors.danger}
});}
