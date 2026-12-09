# Rodar o Cegonha (Firebase Spark)

Versão congelada para o TCC: Expo SDK 58 (58.1.1), React Native 0.88.1, React 19.3.0. Use Expo Go SDK 58 e Node.js 22.22.0 ou posterior compatível. Não execute comandos de atualização de dependências; use `npm ci` com o lockfile versionado.

1. Atualize o repositório e execute `npm ci`.
2. Faça login com `npx firebase-tools@latest login`.
3. Publique as regras com `npm run firebase:deploy` (projeto cegonha-43403).
4. Inicie com `npm run go` ou use a APK preview. Para cadastros antigos, abra primeiro a conta criadora do condomínio e sincronize as unidades; reautorize a segunda portaria se necessário.

Não é necessário publicar Cloud Functions, ativar Blaze ou configurar Secret Manager.

O OCR usa OCR.Space por HTTPS; a chave pública de demonstração tem cota limitada. Para usar uma chave gratuita de teste própria, configure `EXPO_PUBLIC_OCR_SPACE_API_KEY` em `.env.local`. Ela ficará acessível no bundle. Não use chaves pagas ou secretas.

Notificações internas, cadastro por e-mail, Firestore, vínculo e denúncias funcionam sem Functions. Google Sign-In nativo exige development build ou APK. Push remoto e rotinas agendadas não ficam ativos no modo Spark.

Se houver falha de OCR, utilize o cadastro manual de encomendas. Consulte os testes e o estado do CI antes de gravar a apresentação.
