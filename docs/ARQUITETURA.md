# Arquitetura do Cegonha

## Visão geral

A versão acadêmica usa React Native, Expo e TypeScript no cliente, Firebase Authentication para identidade, Cloud Firestore para dados e regras de autorização, e OCR.Space para reconhecimento de texto. Não depende de Cloud Functions no plano Spark.

```mermaid
flowchart LR
  U[Morador / Portaria] --> A[Aplicativo React Native]
  A --> AUTH[Firebase Authentication]
  A --> FS[Cloud Firestore + Rules]
  A -->|HTTPS: imagem comprimida| OCR[OCR.Space]
  OCR -->|Texto reconhecido| A
```

## Camadas

- `Screens/` e `components/`: interface e componentes reutilizáveis.
- `context/`: autenticação, tema, acessibilidade e feedback.
- `services/`: encomendas, vínculos, identificação, unidades, autorização da portaria e exclusão.
- `utils/`: validação, OCR, pesquisa e cálculos.
- `firestore.rules`: autorização e restrições de negócio no banco.
- `scripts/`: testes automatizados e ferramentas de desenvolvimento.
- `functions/`: backend opcional preservado para experimentação futura; não é necessário no modo apresentado.

## Perfis e vínculo

O morador pode cadastrar-se sem condomínio. Ao informar um código válido, é solicitada aprovação e, após a decisão favorável, o usuário conclui o vínculo pelo Perfil. A combinação de condomínio, bloco e apartamento é reservada em documento determinístico para reduzir duplicidade e conflitos concorrentes. A portaria sincroniza as unidades de cadastros antigos antes de novas reservas.

A conta criadora possui autoridade para aprovar ou recusar uma única segunda portaria. A aprovação reserva a vaga no mesmo lote de gravações. Contas pendentes ou excedentes não têm acesso operacional. A segunda portaria pode aprovar moradores, mas não outra portaria. Não há transferência automática da titularidade nem liberação automática da segunda vaga.

## Fluxo de encomendas

```mermaid
sequenceDiagram
  participant P as Portaria
  participant A as App
  participant O as OCR.Space
  participant F as Firestore
  participant M as Morador
  P->>A: Fotografa ou escolhe etiqueta
  A->>O: Envia imagem comprimida
  O-->>A: Retorna texto
  A->>P: Sugere destinatário
  P->>A: Confirma ou corrige
  A->>F: Registra encomenda e aviso
  F-->>M: Aviso interno
  M->>P: Apresenta código de retirada
  P->>F: Solicita retirada com código
  F-->>M: Confirmação e histórico
```

O registro manual permanece disponível. O OCR não é um modelo próprio treinado; utiliza o serviço externo e tratamento de texto e comparação no aplicativo.

## Decisões e limites

Autenticação verificada, isolamento por condomínio, acesso privado ao perfil, diretório operacional mínimo, unicidade de identificadores, código de retirada separado e regras de autorização são aplicados no Firestore. A exclusão do morador remove o perfil e índices e registra marcador de conta excluída; as encomendas não são apagadas nem automaticamente anonimizadas.

Google Sign-In exige build nativa. Push remoto e tarefas agendadas estão desativados no Spark. O código de retirada não possui limitação de tentativas de um backend dedicado. O projeto é um protótipo para TCC.
