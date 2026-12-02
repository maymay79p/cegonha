import fs from 'node:fs';

function lerJson(caminho) {
  return JSON.parse(fs.readFileSync(caminho, 'utf8'));
}

function falhar(mensagem) {
  console.error(`✖ ${mensagem}`);
  process.exitCode = 1;
}

function ok(mensagem) {
  console.log(`✔ ${mensagem}`);
}

const app = lerJson('app.json').expo || {};
const pkg = lerJson('package.json');
const eas = lerJson('eas.json');
const envExample = fs.readFileSync('.env.example', 'utf8');
const firebaseSource = fs.readFileSync('firebase.ts', 'utf8');
const googleSource=fs.readFileSync('components/GoogleSignInButton.tsx','utf8');

const projetoNumero = '119682503943';
const pacoteAndroid = 'com.maymay79p.cegonha';
const dependenciaGoogle = '@react-native-google-signin/google-signin';

if (app.android?.package === pacoteAndroid) ok(`package Android: ${pacoteAndroid}`);
else falhar(`app.json deve usar android.package=${pacoteAndroid}.`);

const plugins = Array.isArray(app.plugins)
  ? app.plugins.map(item => Array.isArray(item) ? item[0] : item)
  : [];
if (plugins.includes(dependenciaGoogle)) ok('plugin nativo do Google Sign-In presente no app.json');
else falhar(`app.json precisa incluir o plugin ${dependenciaGoogle}.`);

if (pkg.dependencies?.[dependenciaGoogle]) ok(`dependência Google Sign-In instalada (${pkg.dependencies[dependenciaGoogle]})`);
else falhar(`package.json não contém ${dependenciaGoogle}.`);

const webId = envExample.match(/^EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID=(.+)$/m)?.[1]?.trim() || '';
const androidId = envExample.match(/^EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID=(.+)$/m)?.[1]?.trim() || '';

if (webId.startsWith(`${projetoNumero}-`) && webId.endsWith('.apps.googleusercontent.com')) {
  ok('Web Client ID pertence ao projeto OAuth esperado.');
} else {
  falhar('EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID não corresponde ao projeto OAuth do Cegonha.');
}

if (!androidId) {
  console.warn('Android Client ID não versionado: valide o cliente e SHA-1 no Firebase antes de testar o Google Sign-In.');
} else if (androidId.startsWith(`${projetoNumero}-`) && androidId.endsWith('.apps.googleusercontent.com')) {
  ok('Android Client ID pertence ao projeto OAuth esperado.');
} else {
  falhar('EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID não corresponde ao projeto OAuth do Cegonha.');
}

if (firebaseSource.includes(`messagingSenderId: process.env.EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID || '${projetoNumero}'`)) {
  ok('Firebase e OAuth usam o mesmo número de projeto.');
} else {
  falhar('O número do projeto Firebase não coincide com os clientes OAuth documentados.');
}

if (eas.build?.development?.developmentClient === true && eas.build?.development?.android?.buildType === 'apk') {
  ok('perfil EAS development gera Development Build Android em APK.');
} else {
  falhar('eas.json precisa manter developmentClient=true e buildType=apk no perfil development.');
}

if (eas.build?.preview?.android?.buildType === 'apk') {
  ok('perfil EAS preview gera APK instalável.');
} else {
  falhar('eas.json precisa manter buildType=apk no perfil preview.');
}

const fallback=googleSource.match(/DEFAULT_GOOGLE_WEB_CLIENT_ID\s*=\s*'([^']+)'/)?.[1];
if(fallback===webId)ok('Web Client ID padrão da APK coincide com .env.example.');
else falhar('Web Client ID padrão diverge da configuração documentada.');
const override=process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID?.trim();
if(override&&override!==webId)falhar('Web Client ID do ambiente difere do cliente esperado. Revise a configuração da build.');
if(process.env.CEGONHA_EXPO_GO==='1')falhar('Valide a configuração nativa sem o modo Expo Go.');
if (process.exitCode) process.exit(process.exitCode);

console.log('');
console.log('Configuração versionada do Google Sign-In validada.');
console.log('Atenção: SHA-1 da chave que assina a APK e o provedor Google habilitado são configurações externas do Firebase/Google Cloud e precisam ser confirmados no projeto real.');
