export type FontScaleOption = 1 | 1.15 | 1.3;
export type AccessibilitySettings = {
  fontScale:FontScaleOption;highContrast:boolean;boldText:boolean;reduceMotion:boolean;
  spokenFeedback:boolean;vibrationFeedback:boolean;enhancedVisualFeedback:boolean;
};
export const DEFAULTS:AccessibilitySettings={fontScale:1,highContrast:false,boldText:false,reduceMotion:false,spokenFeedback:true,vibrationFeedback:false,enhancedVisualFeedback:true};
export function normalizarPreferencias(valor:unknown):AccessibilitySettings {
  const dados=valor&&typeof valor==='object'?valor as Record<string,unknown>:{};
  const saida={...DEFAULTS};
  if(dados.fontScale===1||dados.fontScale===1.15||dados.fontScale===1.3)saida.fontScale=dados.fontScale;
  for(const chave of ['highContrast','boldText','reduceMotion','spokenFeedback','vibrationFeedback','enhancedVisualFeedback'] as const){
    if(typeof dados[chave]==='boolean')saida[chave]=dados[chave];
  }
  return saida;
}
export function tamanhoAcessivel(base:number|undefined,escala:number,padrao=14) {
  return Math.round((typeof base==='number'&&Number.isFinite(base)?base:padrao)*escala*10)/10;
}
export function duracaoAviso(base:number,reforcado:boolean) {return reforcado?Math.max(base,4200):base;}
export function reduzirMovimento(preferencia:boolean,sistema:boolean){return preferencia||sistema;}
export function pesoAcessivel(peso:string|number|undefined,forte:boolean){
  const n=peso==='bold'?700:peso==='normal'?400:Number(peso)||400;
  return forte?Math.max(n,600):n;
}
function luminancia(hex:string){
  const raw=hex.replace('#','');const full=raw.length===3?raw.split('').map(c=>c+c).join(''):raw;
  if(!/^[0-9a-f]{6}$/i.test(full))return 0;
  const [r,g,b]=[0,2,4].map(i=>{const v=parseInt(full.slice(i,i+2),16)/255;return v<=0.04045?v/12.92:Math.pow((v+0.055)/1.055,2.4);});
  return .2126*r+.7152*g+.0722*b;
}
export function contraste(a:string,b:string){const x=luminancia(a),y=luminancia(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05);}
export function corSobreFundo(fundo:string){return contraste('#FFFFFF',fundo)>=contraste('#000000',fundo)?'#FFFFFF':'#000000';}
