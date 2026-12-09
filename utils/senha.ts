export function erroNovaSenha(senha:string,confirmacao:string){
  if(senha.length<8)return 'A senha deve ter pelo menos 8 caracteres.';
  if(!/[A-Za-z]/.test(senha)||!/[0-9]/.test(senha))return 'Use uma senha com pelo menos uma letra e um número.';
  if(senha!==confirmacao)return 'As senhas não coincidem. Confira a confirmação.';
  return '';
}
