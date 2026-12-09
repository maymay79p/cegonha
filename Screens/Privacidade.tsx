import {PasswordInput} from '../components/PasswordInput';
import {erroNovaSenha} from '../utils/senha';
import { corSobreFundo } from '../utils/acessibilidade';
import { useAccessibility } from '../context/AccessibilityContext';
import React, { useEffect, useMemo, useState } from 'react';
import { Alert, Modal, ScrollView, StyleSheet, TouchableOpacity, View } from 'react-native';
import { EmailAuthProvider, reauthenticateWithCredential, reload, sendEmailVerification, updatePassword } from 'firebase/auth';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AppText as Text, AppTextInput as TextInput } from '../components/AppText';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { excluirMinhaConta } from '../services/conta';
import { radius, ThemeColors } from '../theme';

function Bloco({ icon, title, children, colors, styles, iconColor }: any) {
  return <View style={styles.card}>
    <View style={styles.row}><Ionicons name={icon} size={20} color={iconColor || colors.accent} /><Text style={styles.cardTitle}>{title}</Text></View>
    <Text style={styles.body}>{children}</Text>
  </View>;
}

export default function Privacidade({ navigation }: any) {
  const {movimentoReduzido}=useAccessibility();
  const { user, perfil } = useAuth();
  const { colors } = useTheme();
  const ehPortaria=perfil?.tipo==='porteiro';
  const destaque=ehPortaria?colors.porter:colors.accent;
  const styles = useMemo(() => makeStyles(colors,ehPortaria), [colors,ehPortaria]);
  const [emailVerificado,setEmailVerificado]=useState(!!user?.emailVerified);
  const [modalSenha,setModalSenha]=useState(false);
  const [senhaAtual,setSenhaAtual]=useState('');
  const [novaSenha,setNovaSenha]=useState('');
  const [confirmarSenha,setConfirmarSenha]=useState('');
  const [modalExcluir,setModalExcluir]=useState(false);
  const [confirmacaoExcluir,setConfirmacaoExcluir]=useState('');
  const [senhaExcluir,setSenhaExcluir]=useState('');
  const [processando,setProcessando]=useState(false);

  useEffect(()=>setEmailVerificado(!!user?.emailVerified),[user?.uid,user?.emailVerified]);
  const usaSenha=!!user?.providerData?.some(p=>p.providerId==='password');

  async function reenviarVerificacao(){
    if(!user)return;
    if(emailVerificado)return Alert.alert('E-mail verificado','Seu endereço de e-mail já está verificado.');
    try{
      setProcessando(true);
      await sendEmailVerification(user);
      Alert.alert('Verificação enviada',`Enviamos um novo e-mail de verificação para ${user.email||'seu endereço'}.`);
    }catch(e:any){Alert.alert('Verificação de e-mail','Não foi possível reenviar a verificação agora.');}
    finally{setProcessando(false);}
  }

  async function atualizarVerificacao(){
    if(!user)return;
    try{
      setProcessando(true);
      await reload(user);
      setEmailVerificado(user.emailVerified);
      Alert.alert('Verificação de e-mail',user.emailVerified?'Seu e-mail está verificado.':'O e-mail ainda aparece como não verificado. Abra o link enviado para sua caixa de entrada.');
    }catch(e:any){Alert.alert('Conta','Não foi possível atualizar o status.');}
    finally{setProcessando(false);}
  }

  function abrirSenha(){
    if(!usaSenha)return Alert.alert('Alterar senha','Você entra com uma conta de outro serviço, como o Google. Para alterar sua senha, acesse as configurações dessa conta.');
    setSenhaAtual('');setNovaSenha('');setConfirmarSenha('');setModalSenha(true);
  }

  async function salvarSenha(){
    if(!user?.email)return;
    if(!senhaAtual)return Alert.alert('Senha atual','Informe sua senha atual para confirmar sua identidade.');
    const erro=erroNovaSenha(novaSenha,confirmarSenha);
    if(erro)return Alert.alert('Nova senha',erro);
    try{
      setProcessando(true);
      const credencial=EmailAuthProvider.credential(user.email,senhaAtual);
      await reauthenticateWithCredential(user,credencial);
      await updatePassword(user,novaSenha);
      setModalSenha(false);
      setSenhaAtual('');setNovaSenha('');setConfirmarSenha('');
      Alert.alert('Senha alterada','Sua nova senha já está valendo para os próximos acessos.');
    }catch(e:any){
      const codigo=String(e?.code||'');
      Alert.alert('Não foi possível alterar',codigo.includes('invalid-credential')||codigo.includes('wrong-password')?'A senha atual informada está incorreta.':'Tente novamente.');
    }finally{setProcessando(false);}
  }

  function abrirExclusao(){
    if(perfil?.tipo==='morador'){
      Alert.alert('Excluir sua conta?','Esta ação é definitiva. Seu perfil será removido e você voltará ao login. As entregas já registradas permanecem no histórico da portaria e serão sinalizadas como conta excluída.',[
        {text:'Cancelar',style:'cancel'},
        {text:'Excluir conta',style:'destructive',onPress:async()=>{
          if(processando)return;
          try{
            setProcessando(true);
            const resultado=await excluirMinhaConta();
            Alert.alert('Conta excluída',resultado.authRemovida?'Seu perfil foi excluído.':'Seu perfil foi excluído e o acesso bloqueado. Por segurança, o Firebase pode exigir um novo login para concluir a remoção da credencial.');
          }catch(e:any){Alert.alert('Não foi possível excluir',e?.message||'Confira a conexão e tente novamente.');}
          finally{setProcessando(false);}
        }}
      ]);
      return;
    }
    setConfirmacaoExcluir('');
    setSenhaExcluir('');
    setModalExcluir(true);
  }

  async function confirmarExclusao(){
    if(!user)return;
    if(confirmacaoExcluir.trim().toUpperCase()!=='EXCLUIR')return Alert.alert('Confirmação necessária','Digite EXCLUIR para confirmar o pedido de exclusão.');
    if(usaSenha&&(!user.email||!senhaExcluir))return Alert.alert('Confirme sua identidade','Informe sua senha atual para solicitar a exclusão.');
    try{
      setProcessando(true);
      if(usaSenha&&user.email){
        const credencial=EmailAuthProvider.credential(user.email,senhaExcluir);
        await reauthenticateWithCredential(user,credencial);
      }
      await excluirMinhaConta();
      setModalExcluir(false);
      Alert.alert('Solicitação registrada','Seu pedido será atendido pelo responsável pelo Cegonha. Sua conta ainda não foi apagada.');
    }catch(e:any){
      const codigo=String(e?.code||'');
      const mensagem=codigo.includes('invalid-credential')||codigo.includes('wrong-password')?'A senha atual informada está incorreta.':'Não foi possível excluir sua conta.';
      Alert.alert('Não foi possível excluir',mensagem);
    }finally{setProcessando(false);}
  }

  return <SafeAreaView style={styles.safe}>
    <ScrollView contentContainerStyle={styles.container} showsVerticalScrollIndicator={false}>
      <TouchableOpacity style={styles.back} onPress={() => navigation.goBack()} accessibilityLabel="Voltar"><Ionicons name="arrow-back" size={22} color={colors.text} /></TouchableOpacity>
      <Text style={styles.eyebrow}>PRIVACIDADE E SEGURANÇA</Text>
      <Text style={styles.title}>Sua conta e seus dados</Text>
      <Text style={styles.intro}>Cuide da sua conta e saiba como o Cegonha utiliza suas informações.</Text>

      {!!user&&<View style={styles.securityCard}>
        <View style={styles.securityTop}><View style={styles.securityIcon}><Ionicons name="shield-checkmark-outline" size={23} color={destaque}/></View><View style={{flex:1}}><Text style={styles.securityTitle}>Segurança da conta</Text><Text style={styles.securityEmail}>{user.email||'E-mail não informado'}</Text></View></View>
        <View style={styles.verifiedRow}><Ionicons name={emailVerificado?'checkmark-circle':'alert-circle-outline'} size={19} color={emailVerificado?colors.success:colors.warning}/><Text style={[styles.verifiedText,{color:emailVerificado?colors.success:colors.warning}]}>{emailVerificado?'E-mail verificado':'E-mail ainda não verificado'}</Text></View>
        {!emailVerificado&&<View style={styles.securityActions}><TouchableOpacity style={styles.secondaryButton} onPress={reenviarVerificacao} disabled={processando}><Text style={styles.secondaryText}>Reenviar verificação</Text></TouchableOpacity><TouchableOpacity style={styles.secondaryButton} onPress={atualizarVerificacao} disabled={processando}><Text style={styles.secondaryText}>Conferir e-mail</Text></TouchableOpacity></View>}
        <TouchableOpacity style={styles.primaryButton} onPress={abrirSenha} disabled={processando}><Ionicons name="key-outline" size={18} color={corSobreFundo(destaque)}/><Text style={styles.primaryText}>{usaSenha?'Alterar senha':'Gerenciar acesso à conta'}</Text></TouchableOpacity>
      </View>}

      <Bloco icon="person-outline" title="Dados do perfil" colors={colors} styles={styles} iconColor={destaque}>Guardamos seu nome, e-mail, CPF, telefone, endereço, bloco, apartamento e informações do condomínio. Seu CPF não aparece para outros usuários. O endereço completo pode ser consultado por você e pela portaria do seu condomínio para identificar entregas.</Bloco>
      <Bloco icon="cube-outline" title="Dados das encomendas" colors={colors} styles={styles} iconColor={destaque}>Guardamos as informações da encomenda, como descrição, destinatário, datas, código de retirada e quem registrou a entrega. Quando uma etiqueta é lida, guardamos também as informações necessárias sobre a leitura. A foto não fica salva no Cegonha.</Bloco>
      <Bloco icon="scan-outline" title="Leitura de etiquetas" colors={colors} styles={styles} iconColor={destaque}>A foto da etiqueta é enviada por uma conexão segura a um serviço de leitura de imagens, que identifica os dados da entrega. O Cegonha não guarda a foto nem o texto completo da etiqueta. Após a confirmação, são mantidos apenas os dados necessários sobre a leitura.</Bloco>
      <Bloco icon="trash-outline" title="Remover uma foto" colors={colors} styles={styles} iconColor={destaque}>Antes de registrar a encomenda, a portaria pode remover a foto da tela e manter os dados encontrados ou cancelar toda a leitura.</Bloco>
      <Bloco icon="chatbubbles-outline" title="Mural do condomínio" colors={colors} styles={styles} iconColor={destaque}>As mensagens e denúncias ficam no seu condomínio. As denúncias não mostram quem denunciou aos demais usuários. Pessoas impedidas de publicar ainda podem ler as mensagens.</Bloco>
      <Bloco icon="shield-checkmark-outline" title="Separação por condomínio" colors={colors} styles={styles} iconColor={destaque}>Cada pessoa só pode consultar e alterar informações permitidas para seu tipo de conta e seu condomínio.</Bloco>

      {!!user&&!!perfil&&<View style={styles.dangerCard}>
        <View style={styles.row}><Ionicons name="warning-outline" size={20} color={colors.danger}/><Text style={styles.dangerTitle}>Excluir conta e dados pessoais</Text></View>
        <Text style={styles.body}>{perfil?.tipo==='morador'?'Exclua sua conta quando quiser. As encomendas já registradas permanecem no histórico da portaria, sinalizadas como conta excluída.':'Você pode pedir a exclusão da sua conta. O responsável pelo Cegonha precisa atender ao pedido para preservar a administração do condomínio.'}</Text>
        <TouchableOpacity style={styles.dangerButton} onPress={abrirExclusao} disabled={processando}><Ionicons name="trash-outline" size={18} color={colors.danger}/><Text style={styles.dangerButtonText}>{processando?'Processando...':perfil?.tipo==='morador'?'Excluir minha conta':'Solicitar exclusão'}</Text></TouchableOpacity>
      </View>}
    </ScrollView>

    <Modal visible={modalSenha} transparent animationType={movimentoReduzido?'none':'fade'} onRequestClose={()=>!processando&&setModalSenha(false)}>
      <View style={styles.modalBackdrop}><ScrollView style={styles.modalCard} contentContainerStyle={{padding:18}} keyboardShouldPersistTaps="handled">
        <View style={styles.modalTop}><View style={{flex:1}}><Text style={styles.modalTitle}>Alterar senha</Text><Text style={styles.modalHelp}>Confirme sua senha atual e escolha uma nova senha com pelo menos 8 caracteres, uma letra e um número.</Text></View><TouchableOpacity onPress={()=>setModalSenha(false)} disabled={processando}><Ionicons name="close" size={23} color={colors.muted}/></TouchableOpacity></View>
        <PasswordInput style={styles.input} placeholder="Senha atual" value={senhaAtual} onChangeText={setSenhaAtual}/>
        <PasswordInput style={styles.input} placeholder="Nova senha" value={novaSenha} onChangeText={setNovaSenha}/>
        <PasswordInput style={styles.input} placeholder="Confirmar nova senha" value={confirmarSenha} onChangeText={setConfirmarSenha}/>
        <TouchableOpacity style={[styles.primaryButton,processando&&{opacity:.55}]} onPress={salvarSenha} disabled={processando}><Ionicons name="save-outline" size={18} color={corSobreFundo(destaque)}/><Text style={styles.primaryText}>{processando?'Salvando...':'Salvar nova senha'}</Text></TouchableOpacity>
      </ScrollView></View>
    </Modal>

    <Modal visible={modalExcluir} transparent animationType={movimentoReduzido?'none':'fade'} onRequestClose={()=>!processando&&setModalExcluir(false)}>
      <View style={styles.modalBackdrop}><ScrollView style={styles.modalCard} contentContainerStyle={{padding:18}} keyboardShouldPersistTaps="handled">
        <View style={styles.modalTop}><View style={{flex:1}}><Text style={[styles.modalTitle,{color:colors.danger}]}>Excluir conta</Text><Text style={styles.modalHelp}>Digite EXCLUIR para enviar o pedido. Sua conta será excluída quando o responsável atender à solicitação. {usaSenha?'Também informe sua senha atual.':'Se necessário, saia e entre novamente na conta antes de confirmar.'}</Text></View><TouchableOpacity onPress={()=>setModalExcluir(false)} disabled={processando}><Ionicons name="close" size={23} color={colors.muted}/></TouchableOpacity></View>
        <TextInput style={styles.input} placeholder="Digite EXCLUIR" autoCapitalize="characters" value={confirmacaoExcluir} onChangeText={setConfirmacaoExcluir}/>
        {usaSenha&&<PasswordInput style={styles.input} placeholder="Senha atual" value={senhaExcluir} onChangeText={setSenhaExcluir}/>}        
        <TouchableOpacity style={[styles.deleteConfirmButton,processando&&{opacity:.55}]} onPress={confirmarExclusao} disabled={processando}><Ionicons name="trash-outline" size={18} color={corSobreFundo(colors.danger)}/><Text style={[styles.primaryText,{color:corSobreFundo(colors.danger)}]}>{processando?'Enviando...':'Enviar solicitação'}</Text></TouchableOpacity>
      </ScrollView></View>
    </Modal>
  </SafeAreaView>;
}

function makeStyles(colors:ThemeColors,ehPortaria:boolean){const destaque=ehPortaria?colors.porter:colors.accent;const soft=ehPortaria?colors.porterSoft:colors.accentSoft;return StyleSheet.create({
  safe:{flex:1,backgroundColor:colors.background},container:{padding:22,paddingBottom:42,backgroundColor:colors.background},back:{width:42,height:42,borderRadius:21,backgroundColor:colors.surface,alignItems:'center',justifyContent:'center',marginBottom:20,borderWidth:1,borderColor:colors.border},eyebrow:{fontSize:13,fontWeight:'700',letterSpacing:2,color:destaque},title:{fontSize:36,fontWeight:'700',lineHeight:39,marginTop:6,color:colors.text},intro:{fontSize:15,lineHeight:21,color:colors.muted,marginTop:10,marginBottom:18,textAlign:'justify'},securityCard:{backgroundColor:soft,borderWidth:1,borderColor:colors.border,borderRadius:radius.large,padding:17,marginBottom:12},securityTop:{flexDirection:'row',alignItems:'center',gap:10},securityIcon:{width:42,height:42,borderRadius:21,backgroundColor:colors.surface,alignItems:'center',justifyContent:'center'},securityTitle:{fontSize:20,fontWeight:'700'},securityEmail:{fontSize:13,color:colors.muted,marginTop:1},verifiedRow:{flexDirection:'row',alignItems:'center',gap:7,marginTop:13},verifiedText:{fontSize:14,fontWeight:'700'},securityActions:{flexDirection:'row',gap:7,marginTop:11},secondaryButton:{flex:1,minHeight:42,borderRadius:radius.pill,backgroundColor:colors.surface,borderWidth:1,borderColor:colors.border,alignItems:'center',justifyContent:'center',paddingHorizontal:8},secondaryText:{fontSize:12,fontWeight:'700',color:destaque},primaryButton:{minHeight:48,borderRadius:radius.pill,backgroundColor:destaque,flexDirection:'row',alignItems:'center',justifyContent:'center',gap:7,marginTop:12,paddingHorizontal:15},primaryText:{color:corSobreFundo(destaque),fontSize:15,fontWeight:'700'},card:{backgroundColor:colors.surface,borderWidth:1,borderColor:colors.border,borderRadius:radius.medium,padding:17,marginBottom:11},row:{flexDirection:'row',alignItems:'center',gap:9,marginBottom:7},cardTitle:{fontSize:19,fontWeight:'700'},body:{fontSize:15,lineHeight:21,color:colors.muted,textAlign:'justify'},dangerCard:{backgroundColor:colors.surface,borderWidth:1,borderColor:`${colors.danger}55`,borderRadius:radius.medium,padding:17,marginTop:6},dangerTitle:{fontSize:19,fontWeight:'700',color:colors.danger},dangerButton:{minHeight:46,borderRadius:radius.pill,borderWidth:1,borderColor:colors.danger,flexDirection:'row',alignItems:'center',justifyContent:'center',gap:7,marginTop:14},dangerButtonText:{fontSize:15,fontWeight:'700',color:colors.danger},modalBackdrop:{flex:1,backgroundColor:'rgba(0,0,0,0.45)',alignItems:'center',justifyContent:'center',padding:20},modalCard:{flexGrow:0,width:'100%',maxWidth:520,maxHeight:'90%',backgroundColor:colors.surface,borderRadius:radius.large,borderWidth:1,borderColor:colors.border},modalTop:{flexDirection:'row',gap:10,marginBottom:13},modalTitle:{fontSize:24,fontWeight:'700'},modalHelp:{fontSize:15,lineHeight:21,color:colors.muted,marginTop:3,textAlign:'justify'},input:{height:50,borderRadius:radius.medium,backgroundColor:colors.surfaceSoft,paddingHorizontal:13,marginBottom:9},deleteConfirmButton:{minHeight:48,borderRadius:radius.pill,backgroundColor:colors.danger,flexDirection:'row',alignItems:'center',justifyContent:'center',gap:7,marginTop:6,paddingHorizontal:15}
});}
