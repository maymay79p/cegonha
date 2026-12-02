# Modelo de dados do Cegonha

O banco principal é o **Cloud Firestore**. O acesso é controlado por `firestore.rules`.

| Coleção | Finalidade | Dados principais |
|---|---|---|
| `usuarios` | Perfil privado | nome, e-mail, CPF, telefone, tipo e vínculo |
| `diretorioUsuarios` | Diretório mínimo do condomínio | nome, tipo, bloco e apartamento |
| `identificadoresUsuarios` | Reserva de unicidade | hash/chave de CPF, telefone e e-mail |
| `condominios` | Documento público mínimo por código | nome, código, criador |
| `portariasCondominio` | Reserva da segunda portaria | segundoUid, autorizadoPor |
| `unidadesOcupadas` | Reserva de unidade por condomínio, bloco e apartamento | uid, condomínio, bloco, apartamento |
| `unidadesProntas` | Estado da sincronização de unidades legadas | pronta |
| `contasExcluidas` | Marcador de acesso bloqueado e histórico preservado | uid, condomínio, data da exclusão |
| `enderecosEntrega` | Índice operacional de endereços | uid, condomínio, CEP, rua, número, bairro, cidade, UF |
| `codigosRetirada` | Código privado de retirada de novas encomendas | código, morador, condomínio |
| `solicitacoesExclusaoConta` | Solicitação administrativa de portaria | uid, status, data |
| `condominioDetalhes` | Dados privados do condomínio | endereço |
| `solicitacoesCondominio` | Pedidos de vínculo | solicitante, condomínio, status e decisão |
| `encomendas` | Registro operacional central | destinatário, status, datas, códigos e histórico |
| `encomendas/{id}/interacoes` | Interações do morador | retirada solicitada, contestação |
| `notificacoes` | Central de Avisos | destinatário, tipo, mensagem, referência e leitura |
| `previsoes` | Entregas esperadas | morador, descrição, condomínio e data |
| `mural` | Comunicação coletiva | autor, texto, resposta e condomínio |
| `muralDenuncias` | Denúncias do Mural | publicação, motivo e status; autoria separada em registros privados |
| `muralBanidos` | Controle interno de bloqueios | usuário, condomínio e responsável pela moderação |
| `muralBanimentosPublicos` | Estado mínimo de banimento | usuário, condomínio e ativo |
| `auditoria` | Rastreabilidade operacional | ação, ator, alvo, encomenda e data |
| `ocrLeituras` | Métricas de leituras confirmadas | tempo, campos detectados, score e confirmação |
| `ocrTestes` | Avaliação acadêmica do OCR | acerto top-1, score, condições e campos reconhecidos |
| `pushDispositivos` | Tokens de push | usuário, token, tipo e condomínio |
| `fotosPerfil` | Foto opcional de perfil | imagem reduzida em base64 |

## Relações importantes

```mermaid
erDiagram
  CONDOMINIOS ||--o{ USUARIOS : vincula
  USUARIOS ||--o{ ENCOMENDAS : recebe
  USUARIOS ||--o{ PREVISOES : cria
  USUARIOS ||--o{ MURAL : publica
  ENCOMENDAS ||--o{ NOTIFICACOES : gera
  ENCOMENDAS ||--o{ AUDITORIA : registra
  ENCOMENDAS ||--o{ OCR_TESTES : valida
```

## Retenção e exclusão

Ao excluir uma conta, dados pessoais diretamente associados à conta são removidos sempre que possível. Registros de encomendas e auditorias são preservados. A interface usa o marcador de conta excluída para sinalizar a situação; dados históricos podem permanecer identificáveis. A reserva de unidade é liberada quando pertence ao morador removido. A exclusão de portaria exige procedimento administrativo.

A foto da etiqueta e o texto bruto retornado pelo OCR **não são persistidos no Firestore**.
