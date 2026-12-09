import React from 'react';
import { View } from 'react-native';
import { AppText as Text, AppTextInput as TextInput } from './AppText';
import { CAMPOS_ENDERECO, Endereco } from '../utils/endereco';
import { useTheme } from '../context/ThemeContext';

export function EnderecoCampos({valor,onChange,inputStyle}: {valor:Endereco;onChange:(v:Endereco)=>void;inputStyle:any}) {
  const {colors}=useTheme();
  return <View style={{marginTop:8}}>
    <Text style={{fontSize:16,fontWeight:'700',color:colors.text,marginBottom:8}}>Endereço de entrega</Text>
    {CAMPOS_ENDERECO.map(c=><TextInput key={c.chave} style={inputStyle} placeholder={c.label} value={valor[c.chave]} maxLength={c.limite} autoCapitalize={c.chave==='estado'?'characters':'words'} keyboardType={c.chave==='cep'?'numeric':'default'} onChangeText={v=>onChange({...valor,[c.chave]:c.chave==='cep'?v.replace(/\D/g,'').slice(0,8):c.chave==='estado'?v.toUpperCase():v})}/>)}
  </View>;
}
