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

### Atualização do backend

A confirmação de retirada usa a Cloud Function `confirmarRetiradaSegura`. Publique regras e funções juntas (`npm run firebase:deploy:prod`) antes de utilizar a versão atualizada em produção.

O OCR utiliza `lerEtiquetaSegura` no backend. Antes de publicar, configure a chave no Secret Manager com `npx firebase-tools functions:secrets:set OCR_SPACE_API_KEY` e depois execute `npm run firebase:deploy:prod`. Não use a variável pública antiga para chaves privadas. Para o emulador, utilize um arquivo `functions/.secret.local` não versionado, com valor de teste.
