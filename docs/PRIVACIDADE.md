# Privacidade e tratamento de dados

Este documento descreve o protótipo acadêmico, não constitui política de privacidade para um serviço comercial nem certificação de conformidade legal.

## Dados utilizados

Nome, e-mail, CPF, telefone, bloco, apartamento, endereço de entrega, vínculo com condomínio, foto opcional e registros de encomendas são utilizados para identificação e organização do fluxo. Use dados fictícios durante a demonstração.

## OCR

O aplicativo envia uma imagem comprimida da etiqueta por HTTPS ao OCR.Space e interpreta o texto retornado. Não persiste a foto da etiqueta nem o texto bruto no Firestore. Isso não é uma garantia sobre o tratamento ou retenção pelo serviço externo. A portaria deve confirmar o destinatário e evitar fotografar informações desnecessárias.

## Acesso

O perfil privado é legível pelo titular. O diretório contém dados operacionais mínimos do condomínio, e o endereço completo é restrito ao titular e à portaria autorizada. O CPF não é um campo da busca OCR. A verificação de disponibilidade de unidades não revela a identidade do ocupante para quem não possui autorização. O código de condomínio não autoriza por si só o ingresso; a segunda portaria depende do criador. Denúncias novas separam a autoria privada da moderação.

## Exclusão de conta no modo Spark

O morador confirma a exclusão na tela Privacidade e segurança, sem autorização da portaria. O fluxo remove perfil, diretório, endereço, foto, identificadores e registros pessoais consultados de previsões, pedidos de vínculo, avisos e dispositivos push. A reserva da unidade é liberada quando pertence à conta. Um marcador mínimo em `contasExcluidas` bloqueia acesso e sinaliza registros operacionais da portaria.

Encomendas e histórico permanecem; nomes, identificadores, publicações antigas e outros registros históricos podem continuar armazenados. Não se trata de anonimização integral. A credencial do Authentication é apagada quando permitido; se o Firebase exigir autenticação recente, a sessão é encerrada e o acesso permanece bloqueado até que a credencial possa ser removida.

A portaria possui solicitação administrativa de exclusão, sem remoção automática nem transferência de titularidade. A implementação privilegiada em Cloud Functions é opcional e não está ativa na versão Spark.

## Credenciais e limites

Não versionar chaves privadas, contas de serviço ou arquivos de segredos. Configurações públicas Firebase/OAuth não substituem as regras de autorização. A chave pública OCR incluída no bundle não deve ser secreta ou paga. Antes de qualquer uso real, revisar retenção, direitos dos titulares, segurança das dependências, controle de tentativas de retirada e procedimentos administrativos.
