# Pessoas antigas ausentes do diretório

Somente pessoas com vínculo concluído e perfil válido devem aparecer. A versão atual sincroniza o diretório no cadastro, na edição do perfil, no vínculo e no login. Contas antigas são reparadas ao entrar novamente ou tocar em atualizar na tela Pessoas, desde que o perfil esteja válido e as regras atuais estejam publicadas. Para reparar todas sem exigir que cada pessoa entre, use a rotina administrativa abaixo. A lista não inclui pessoas cuja entrada ainda está pendente ou que não concluíram o vínculo.

Se houver muitas contas antigas, o proprietário do projeto pode reconstruir os registros mínimos com a rotina local, sem publicar Cloud Functions, sem faturamento e sem expor o CPF. Utilize o Google Cloud CLI com a conta que tem acesso administrativo ao Firestore (não compartilhe credenciais):

```
gcloud auth application-default login
npm ci --prefix functions
node functions/reparar-diretorio.cjs
```

A primeira execução é uma simulação e mostra apenas contagens. Se os números estiverem corretos, execute:

```
node functions/reparar-diretorio.cjs --apply
```

A rotina grava somente UID, nome, perfil, condomínio, bloco e apartamento, com base no perfil atual; não lê nomes em voz alta, não publica documentos pessoais e não modifica usuários, encomendas, solicitações ou dados de autenticação. Não inventa vínculo nem recupera usuários sem perfil. O endereço de contas antigas deve ser preenchido no Perfil; não é possível inferir os dados que nunca foram cadastrados.

A simulação também conta registros do diretório sem perfil correspondente, para análise administrativa. Não apaga dados automaticamente. Perfis inválidos precisam de revisão, e a rotina não cria vínculos por conta própria.
