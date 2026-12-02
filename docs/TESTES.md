# Testes e validação

O Cegonha possui validação automática no GitHub Actions e testes de regras executados contra os emuladores do Firebase.

## Matriz do fluxo principal

| Cenário | Cobertura automática |
|---|---|
| Criar conta da Portaria | ✅ Auth Emulator |
| Impedir gravações antes de verificar e-mail | ✅ |
| Criar condomínio | ✅ |
| Criar Morador | ✅ |
| Solicitar vínculo | ✅ |
| Portaria aprovar vínculo | ✅ |
| Morador concluir vínculo | ✅ |
| Confirmação de senha | Teste da validação |
| Exclusão de morador com entrega pendente | Emulador Auth/Firestore |
| Duplicidade e liberação da unidade | Emulador Firestore |
| Aprovação exclusiva do criador e limite de portarias | Emulador Firestore |
| Isolamento de dados privados | ✅ |
| Registrar encomenda | ✅ |
| Persistir resultado de OCR confirmado | ✅ |
| Criar aviso de chegada | ✅ |
| Exibir código de retirada ao Morador | ✅ |
| Morador solicitar retirada | ✅ |
| Portaria confirmar retirada | ✅ |
| Criar aviso/auditoria da retirada | ✅ |
| Banir/desbanir no Mural | ✅ |
| Denunciar publicação | ✅ |
| Bloquear falsificação de autoria/metadados | ✅ |
| Bloquear acesso entre condomínios | ✅ |
| Parser OCR | ✅ testes locais |
| Busca/filtros | ✅ testes locais |
| Rotina opcional (fora do Spark) do lembrete de 3 dias | ✅ unitário em Functions |
| Regra opcional (fora do Spark) de autenticação recente para exclusão | ✅ unitário em Functions |
| Anonimização de histórico no backend opcional | ✅ unitário em Functions |
| TypeScript | ✅ |
| Expo Doctor | Etapa do CI; consultar execução |
| Bundle Expo Go | ✅ |
| Prebuild Android | Etapa do CI; consultar execução |
| APK Android de validação | Gerada quando a etapa de compilação conclui |
| Auditoria de dependências | Executada pelo CI; consultar resultado atual |
| Busca de padrões de credenciais privadas | Etapa do CI; consultar execução |

Os resultados desta matriz indicam cobertura ou etapas previstas, não garantia de aprovação de toda execução. Em 02/12/2026, o commit `72916c4` passou no TypeScript, parser, pesquisa, relatórios, acessibilidade, emuladores e bundle Expo Go; a auditoria registrou 11 vulnerabilidades e bloqueou as etapas seguintes. O resultado atualizado deve ser consultado na aba Actions após a manutenção.

## Teste de ponta a ponta no emulador

O script `scripts/test-vinculo-emulator.mjs` percorre o fluxo dos dois perfis desde o cadastro/vínculo até chegada e retirada de uma encomenda. O script `scripts/test-comunidade-seguranca-emulator.mjs` adiciona cenários ofensivos e de isolamento.

Comando equivalente ao CI para o modo Spark:

```bash
npx firebase-tools@latest emulators:exec --only auth,firestore --project demo-cegonha \
  "node scripts/test-vinculo-emulator.mjs && node scripts/test-comunidade-seguranca-emulator.mjs"
```

## OCR

Os testes automatizados não enviam imagens reais para o OCR.Space. Eles validam o parser e a persistência posterior à confirmação. Para avaliação acadêmica com fotos reais, recomenda-se registrar uma amostra de etiquetas sob diferentes condições de iluminação e comparar os campos confirmados com o primeiro candidato sugerido.

## Teste físico antes da apresentação

Mesmo com CI aprovado, a versão apresentada deve ser instalada em pelo menos um aparelho Android e percorrer manualmente: login, vínculo, OCR/cadastro manual, aviso ao Morador, código de retirada e confirmação pela Portaria.

## Acessibilidade e relatórios

`npm run test:acessibilidade` verifica preferências, tamanho, peso de fonte, redução de movimento, contraste sobre botões e duração dos avisos. `npm run test:relatorios` verifica médias válidas, registros inválidos, zero, ausência de dados, arredondamento e ranking por UID.

Verificação em aparelho Android/iOS (não substituída por testes unitários): no Perfil > Acessibilidade, selecionar 130%, ativar texto mais forte e alto contraste em claro/escuro, abrir OCR, denúncia e confirmação de retirada, verificar que os botões permanecem acessíveis; ativar TalkBack/VoiceOver e testar aviso acessível; alternar feedback visual reforçado; ativar redução de animações e navegar entre telas e modais; reiniciar o app e confirmar que as preferências persistiram. A fala usa o leitor de tela do sistema. A opção de vibração foi retirada da tela e preferências antigas de vibração são desativadas ao carregar. Não pressupor que os testes de cálculo confirmam a experiência em dispositivo físico.

## Modelos de etiquetas para reconhecimento

Os testes do parser (`npm run test:ocr`) incluem transcrições sintéticas inspiradas em quatro modelos de etiqueta: transportadora com dados fiscais, marketplace com remetente separado, etiqueta de remetente e código de produto sem endereço. Os dados pessoais são fictícios, não foram copiadas as fotos fornecidas. Também há variações de CEP, rua, número, bairro, cidade, UF, bloco e apartamento, erros de caracteres e ausência de destinatário. Remetente e dados fiscais não devem gerar sugestões. As sugestões mostram semelhança, não certeza de identidade. Não é treinamento do motor externo nem prova de leitura da foto: para validar a captura real, usar etiquetas de teste legíveis em celular, com moradores fictícios cadastrados e a confirmação humana. Registrar acertos, campos ausentes, falsos positivos e tempo. Não enviar imagens reais de terceiros para testes sem autorização.
