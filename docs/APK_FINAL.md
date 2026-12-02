# APK final do Cegonha

A versão final do TCC usa os perfis `preview` (APK instalável para apresentação) e `production` (AAB para distribuição) definidos em `eas.json`.

## APK de apresentação

```bash
npm run build:final:android
```

O comando usa o perfil `preview` do EAS e produz uma APK interna instalável para demonstração da banca.

## Validação automática no GitHub

O workflow `Validar Cegonha` também executa `expo prebuild` e compila `android/app/build/outputs/apk/debug/app-debug.apk`. Quando a execução termina com sucesso, a APK debug fica anexada como artifact `cegonha-android-debug` por 14 dias.

## Antes da banca

1. Execute `git pull origin main`.
2. Execute `npm run check`.
3. Gere a APK final com `npm run build:final:android` ou baixe o artifact da execução verde mais recente do GitHub Actions.
4. Instale em um aparelho Android real.
5. Teste cadastro/login, vínculo, OCR, registro de encomenda, aviso ao Morador e retirada.
6. Teste Google Sign-In na build nativa corretamente configurada. Push remoto não está ativo no modo Spark.

## Firebase da demonstração

Publique somente as Firestore Rules se houver alterações:

```bash
npm run firebase:deploy:prod
```

Esse comando publica apenas regras e exige conta autenticada com permissão no projeto Firebase `cegonha-43403`. Cloud Functions são opcionais e não precisam ser publicadas para o TCC. Uma APK debug de CI pode exigir Metro; prefira a APK preview já validada no aparelho para a demonstração independente.
