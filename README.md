# Cegonha

Aplicativo mobile para gestão de encomendas em condomínios, desenvolvido como TCC.

## Funcionalidades

- Morador: acompanhar encomendas, registrar previsões, receber avisos, consultar código de retirada e participar do mural.
- Portaria: registrar chegadas manualmente ou por OCR, confirmar retiradas, aprovar vínculos e consultar indicadores.

## Tecnologias

React Native, Expo, TypeScript, Firebase Authentication, Cloud Firestore, Cloud Functions e OCR.Space.

## Desenvolvimento

```bash
npm ci
npm run setup
npm run start
```

Configure o ambiente Firebase conforme [instruções de execução](docs/RODAR_APP.md). Recursos nativos exigem uma development build ou APK. Não compartilhe credenciais privadas.

## Validação

```bash
npm run typecheck
npm run test:ocr
npm run test:busca
```

Consulte [arquitetura](docs/ARQUITETURA.md), [modelo de dados](docs/MODELO_DE_DADOS.md), [testes](docs/TESTES.md) e [privacidade](docs/PRIVACIDADE.md). Os resultados do CI estão na aba Actions. O reconhecimento de fotos reais precisa ser validado com uma amostra representativa de etiquetas.

### Firebase gratuito (Spark)

O aplicativo usa Authentication e Firestore, sem depender de Cloud Functions. Para atualizar:

```bash
npx firebase-tools@latest login
npm run firebase:deploy
```

Não é necessário habilitar faturamento. As notificações internas funcionam via Firestore. Push remoto e lembrete agendado com o aplicativo fechado não estão ativos neste modo. A exclusão de conta é uma solicitação privada, processada manualmente pelo responsável.

O OCR usa OCR.Space diretamente. A chave pública de demonstração funciona quando o serviço disponibiliza cota; para testes, pode-se configurar uma chave gratuita própria em `.env.local` como `EXPO_PUBLIC_OCR_SPACE_API_KEY`. Essa variável é pública no aplicativo compilado: não use chaves secretas ou pagas. Não há garantia de cota ilimitada.

O código de retirada de novas encomendas está em documento separado com leitura exclusiva do morador. A portaria apresenta o código às regras do Firestore para validar a transição; o código é conhecido na criação por quem registra a encomenda, e as regras não implementam limitação de tentativas. Não equivale a um servidor de produção com controle de abuso. Encomendas antigas mantêm o código original.

### Pessoas e endereços de contas antigas

O diretório operacional é sincronizado no login, cadastro e atualização de perfil. Para recuperar registros antigos de todas as contas vinculadas, consulte [reparar diretório](docs/REPARAR_DIRETORIO.md). Os moradores antigos devem preencher o endereço no Perfil; o endereço completo é separado do diretório e restrito à portaria do próprio condomínio e ao titular.
