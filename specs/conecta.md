# Especificação: Conecta IBTM — Negócios e Vagas dos Irmãos

**Data:** 2026-12-16
**Status:** Implementado

## Objetivo

Divulgar entre os membros as empresas e os serviços/produtos oferecidos por irmãos
da igreja, e as vagas de emprego, para que a própria comunidade se ajude.

## Decisões (confirmadas com o solicitante)

| Decisão | Motivo |
|---|---|
| Membros acessam por **link aberto** (`/conecta`), sem login | Membros não têm usuário no sistema; o link é compartilhado no grupo da igreja. |
| **Só a equipe cadastra** (módulo `negocios`) | Sem risco de anúncio indevido e sem fila de moderação. Membro pede inclusão à secretaria. |
| Cadastro exige **autorização de divulgação** | A página é aberta: qualquer pessoa com o link vê telefones e contatos. A API recusa salvar sem a confirmação. |
| Página com `noindex` | O link circula entre os irmãos, mas não deve aparecer em buscadores. |
| Cada empresa tem tela própria com **logomarca, breve histórico e lista de produtos/serviços** | Pedido do solicitante. Itens têm tipo (produto/serviço), nome, descrição e preço opcional em texto livre ("sob consulta"). |
| Logo guardada no banco (base64), **reduzida no navegador** para no máx. 400px (WebP) | Mesmo padrão já usado nas imagens de Configurações; dispensa serviço de arquivos. Servida por `/api/conecta/logo/[id]?v=<versão>` com cache longo, para a lista pública não carregar as imagens no JSON. |
| Vagas têm **data de expiração** (padrão 30 dias) | Vaga antiga sai sozinha da página pública; no painel aparece como "Expirada". |
| Categoria em texto livre com sugestões | Sem tabela extra; as categorias já usadas aparecem como sugestão. |

## Modelo de dados (`lib/db.ts` → `initDb`)

- `negocios (nome, membro_nome, categoria, historico, logo, logo_atualizado_em, telefone, email, instagram, site, cidade, autorizacao_divulgacao, ativo, ...)`
- `negocio_itens (negocio_id → CASCADE, tipo, nome, descricao, preco, ordem)`
- `vagas (titulo, empresa, descricao, requisitos, tipo, modalidade, local, salario, contato_nome, contato_telefone, contato_email, como_candidatar, data_expiracao, autorizacao_divulgacao, ativo, ...)`

Empresa e itens são gravados juntos: CTE na criação, transação na edição.

## Acesso

- Painel `/negocios` e APIs `/api/negocios/*`: basta ter o módulo `negocios`
  (`requireModule`), mesma regra de Financeiro e Eventos.
- Público: `/conecta`, `/api/conecta` e `/api/conecta/logo/[id]`, só leitura,
  só registros ativos e autorizados (e vagas dentro do prazo).

## API

| Método | Rota | Descrição |
|---|---|---|
| GET/POST | `/api/negocios/empresas` | Lista resumida / cria |
| GET/PUT/DELETE | `/api/negocios/empresas/[id]` | Cadastro completo (com logo e itens) / edita / exclui |
| GET/POST | `/api/negocios/vagas` | Lista / cria |
| PUT/DELETE | `/api/negocios/vagas/[id]` | Edita / exclui |
| GET | `/api/conecta` | Público: `{ negocios, vagas }` |
| GET | `/api/conecta/logo/[id]` | Público: imagem da logo |

No PUT de empresa, `logo` ausente mantém a atual, `""` remove e data URL substitui.

## Validações

Empresa: nome, membro, categoria, ao menos um contato (telefone com DDD ou e-mail
válido), autorização; logo só PNG/JPEG/WebP até ~300 KB; até 100 itens, todo item
com nome. Vaga: título, empresa, contato, tipo/modalidade válidos, data de
expiração, ao menos um contato, autorização.

## Fora do escopo (próximos passos possíveis)

- Formulário para o próprio membro enviar o anúncio, com aprovação da equipe.
- Fotos dos produtos.
- Contador de cliques no WhatsApp por empresa.
