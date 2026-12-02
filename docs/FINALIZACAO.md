# Finalização — TCC no modo gratuito

O Cegonha é um protótipo funcional de demonstração, sem publicação comercial.

- Atualizar o código e instalar dependências reproduzíveis com `npm ci`.
- Publicar apenas regras Firestore com `npm run firebase:deploy`, quando houver alteração nas regras.
- Usar a APK validada no aparelho e o vídeo gravado com contas e etiquetas fictícias.
- Verificar os resultados de CI e a auditoria das dependências; não considerar testes não executados como aprovados.
- Cadastro, vínculo, OCR, retirada, mural, avisos internos, exclusão do morador, unicidade da unidade e limite de portarias são os principais fluxos.
- A portaria criadora é responsável pela autorização da segunda vaga; contas anteriores podem exigir nova aprovação.
- Exclusão de morador é iniciada pelo titular; portaria possui solicitação administrativa. Histórico é preservado.
- Não é necessário habilitar faturamento, publicar Cloud Functions ou publicar na Play Store.
- OCR externo tem cota limitada; push remoto e lembretes agendados não estão ativos no Spark.
