import React,{useState} from 'react';
import {View,TouchableOpacity,StyleSheet,type TextInputProps} from 'react-native';
import {Ionicons} from '@expo/vector-icons';
import {AppTextInput} from './AppText';
import {useTheme} from '../context/ThemeContext';

// Cada campo tem seu próprio estado e começa oculto.
export function PasswordInput({style,accessibilityLabel,placeholder,editable,...props}:TextInputProps){
  const [visivel,setVisivel]=useState(false);
  const {colors}=useTheme();
  const plano=StyleSheet.flatten(style)||{};
  return <View style={[style,{flexDirection:'row',alignItems:'center',paddingRight:4,paddingVertical:0}]}>
    <AppTextInput {...props} placeholder={placeholder} accessibilityLabel={accessibilityLabel||placeholder}
      editable={editable} secureTextEntry={!visivel} autoCapitalize="none" autoCorrect={false}
      style={{flex:1,minWidth:0,backgroundColor:'transparent',borderWidth:0,paddingHorizontal:0,paddingVertical:plano.paddingVertical??12,fontSize:plano.fontSize}}/>
    <TouchableOpacity onPress={()=>setVisivel(v=>!v)} disabled={editable===false}
      accessibilityRole="button" accessibilityLabel={visivel?'Ocultar '+(placeholder||'senha'):'Mostrar '+(placeholder||'senha')}
      accessibilityState={{disabled:editable===false}} style={styles.eye}>
      <Ionicons name={visivel?'eye-off-outline':'eye-outline'} size={22} color={colors.muted}/>
    </TouchableOpacity>
  </View>;
}
const styles=StyleSheet.create({eye:{minWidth:44,minHeight:44,alignItems:'center',justifyContent:'center'}});
