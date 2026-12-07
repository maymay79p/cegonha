# Cegonha

Aplicativo móvel desenvolvido como Trabalho de Conclusão de Curso (TCC) em informática. Seu objetivo é organizar o recebimento e a retirada de encomendas em condomínios. A versão atual é um protótipo funcional para demonstração acadêmica, não um serviço comercial publicado.

## Funcionalidades

- Morador: acompanha encomendas, registra entregas esperadas, recebe avisos internos, consulta o código de retirada, participa do mural e pode excluir a própria conta. O contador Atrasadas mostra encomendas ainda na portaria há pelo menos 72 horas; elas também integram o total Na portaria. O contador considera registros antigos e abre a lista filtrada de atrasadas.
- Portaria: registra chegadas manualmente ou por OCR, confirma retiradas, aprova vínculos de moradores, consulta indicadores e modera o mural.
- A conta que cria o condomínio autoriza ou recusa a segunda portaria. O limite é de duas contas autorizadas; o código do condomínio não concede acesso sozinho.
- Cadastro com confirmação de senha e e-mail, login por e-mail ou Google (build nativa), recuperação de senha, perfil, temas e recursos de acessibilidade.
- Validação de duplicidade de CPF, telefone, e-mail e da combinação condomínio + bloco + apartamento. Para cadastro sem condomínio, a unidade é validada ao solicitar vínculo.

## Tecnologias

React Native, Expo, TypeScript, Firebase Authentication, Cloud Firestore e OCR.Space. GitHub Actions executa a validação automatizada. Cloud Functions são uma extensão opcional, não utilizada no modo gratuito apresentado.

## Executar

Versão final do TCC: **Expo SDK 58 (Expo 58.1.1), React Native 0.88.1 e React 19.3.0**. Use Expo Go SDK 58 e Node.js 22.22.0 (ou versão posterior compatível).

As dependências diretas têm versões exatas; `package-lock.json` fixa as transitivas. Use `npm ci`, não `npm update`, `npm audit fix` ou `expo install --fix`. Qualquer alteração de versões exige autorização explícita e nova validação.

Para executar:

```bash
npm ci
npm run go
```

Escaneie o QR Code com o Expo Go. Login nativo com Google requer uma APK ou development build. Para publicar as regras, é necessária uma conta com permissão no projeto Firebase:

```bash
npx firebase-tools@latest login
npm run firebase:deploy
```

O comando publica apenas as regras do Firestore. Não é necessário habilitar faturamento nem publicar Functions. Consulte [execução](docs/RODAR_APP.md) e [APK](docs/APK_FINAL.md).

## Validação

```bash
npm run typecheck
npm run test:ocr
npm run test:busca
npm run test:relatorios
npm run test:acessibilidade
npm run check:expo-go
npm audit --omit=dev
```

Os testes integrados utilizam os emuladores de Authentication e Firestore. Consulte [testes](docs/TESTES.md) e os resultados de [GitHub Actions](https://github.com/maymay79p/cegonha/actions). O parser é testado com textos sintéticos; a precisão de fotos reais precisa de avaliação em aparelho.

## Limitações da versão acadêmica

- Avisos internos via Firestore; push remoto com o aplicativo fechado e tarefas agendadas não estão ativos no modo Spark.
- OCR.Space recebe a imagem comprimida por HTTPS. O aplicativo não grava a foto da etiqueta nem o texto bruto no Firestore. A chave pública de demonstração possui cota limitada; uma chave gratuita de teste pode ser configurada em `.env.local` como `EXPO_PUBLIC_OCR_SPACE_API_KEY`, mas fica acessível no bundle. Não usar chaves secretas ou pagas.
- A sugestão de destinatário é confirmada pela portaria. O registro manual é a alternativa se a API falhar.
- A exclusão do morador remove perfil e índices operacionais e bloqueia o acesso; registros anteriores de entregas são preservados com indicação de conta excluída. O Firebase pode exigir autenticação recente para apagar a credencial. Exclusão de portaria continua como solicitação administrativa.
- O código de retirada de encomendas novas fica em documento separado, com leitura exclusiva do destinatário. A portaria conhece o código na criação; não há limitação de tentativas equivalente à de um backend de produção.
- Cadastros legados: a portaria precisa abrir o app atualizado para sincronizar unidades. O criador deve autorizar novamente uma segunda portaria antiga. Duplicidades preexistentes não são apagadas automaticamente.

Use somente dados e etiquetas fictícios na demonstração. Não há intenção de publicação comercial.

## Documentação

- [Arquitetura](docs/ARQUITETURA.md)
- [Modelo de dados](docs/MODELO_DE_DADOS.md)
- [Privacidade](docs/PRIVACIDADE.md)
- [Testes](docs/TESTES.md)
- [Google Sign-In](docs/GOOGLE_SIGN_IN.md)
- [Diretório legado](docs/REPARAR_DIRETORIO.md)
- [Finalização acadêmica](docs/FINALIZACAO.md)
