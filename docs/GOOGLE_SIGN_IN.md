# Google Sign-In no Cegonha

O login com Google usa `@react-native-google-signin/google-signin`, portanto depende de código nativo e **não funciona dentro do Expo Go**.

## Como testar

1. Gere/instale uma Development Build Android com `npm run rebuild:android`.
2. Depois da APK instalada, execute `npm run dev` para iniciar o Metro para o Development Client.
3. Abra o Cegonha instalado e use **Continuar com Google**.

Uma APK `preview` (`npm run build:final:android`) também pode executar o login sem Metro.

## O que o repositório valida automaticamente

Execute `npm run check:google-auth`. A checagem confirma:

- package Android `com.maymay79p.cegonha`;
- plugin nativo Google Sign-In no `app.json`;
- dependência `@react-native-google-signin/google-signin`;
- Web Client ID pertencente ao projeto OAuth/Firebase; Android Client ID é verificado quando informado (a configuração real deve ser conferida no console);
- número do projeto Firebase coerente;
- perfis EAS `development` e `preview` configurados para APK.

## O que precisa estar correto no Firebase/Google Cloud

Esses itens ficam fora do Git e não podem ser provados apenas pelo código:

- provedor **Google** habilitado em Firebase Authentication;
- cliente OAuth Android com package `com.maymay79p.cegonha`;
- SHA-1 da chave que assinou **a APK que está sendo testada** cadastrada nesse cliente/projeto.

Cada chave de assinatura pode ter um SHA-1 diferente (Development Build EAS, preview/release, debug local, Play App Signing). Se a APK compila mas o Google retorna `DEVELOPER_ERROR`/código 10, confira primeiro package + SHA-1.

O Web Client ID usado pelo aplicativo é o que permite obter o `idToken`; esse token é convertido em credencial do Firebase pelo `GoogleAuthProvider`.

## Fluxo de conta

Contas existentes abrem a área do perfil salvo no Firebase, independentemente do botão inicialmente selecionado. Para contas novas, o botão Morador/Portaria indica o perfil inicial no cadastro. A escolha de conta do Google é reaberta após sair. Cancelamento não cria perfil nem mantém uma escolha antiga. O e-mail precisa estar verificado, inclusive para o Google, conforme as regras de segurança.

Para conferir a assinatura da APK de apresentação, use `apksigner verify --print-certs Cegonha.apk` (Android SDK Build Tools) e compare a SHA-1 exibida com Firebase > Configurações do projeto > Seus aplicativos > Android. A chave que assina a APK final pode ser diferente da chave de teste. Não é necessário enviar a chave privada a ninguém.
