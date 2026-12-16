# Especificação: Módulo de Eventos

**Data:** 2026-12-16
**Status:** Implementado

## Objetivo

Cadastrar os eventos da igreja com seu responsável e indicar quais ministérios de
apoio (Comunicação, Filmagem, Iluminação, Datashow…) cada evento vai precisar.
Os ministérios de apoio também são cadastráveis.

## Decisões

| Decisão | Motivo |
|---|---|
| Tabela própria `ministerios_apoio`, separada de `ministerios` | `ministerios` é do Financeiro (centros de custo) e alimenta o dashboard financeiro; misturar Datashow/Iluminação lá poluiria esses relatórios. |
| Responsável = nome + telefone (texto), não um usuário | Quem cuida de um evento muitas vezes não tem login no sistema. |
| `data_inicio` obrigatória, `data_fim` opcional | Suporta eventos de vários dias (retiros). Evento de um dia tem `data_fim` nulo. |
| Observação por ministério de apoio no evento | Diz o que é preciso ("2 câmeras", "telão lateral"), não só quem. |
| Excluir ministério de apoio usado em eventos apenas o desativa | Preserva o histórico dos eventos. Se nunca foi usado, é apagado de vez. |
| Status `planejado` / `confirmado` / `cancelado` | "Realizado" é derivado da data; cancelar é preferível a excluir. |

## Modelo de dados (`lib/db.ts` → `initDb`)

- `ministerios_apoio (id, nome UNIQUE, descricao, ativo, data_criacao)`, com seed
  inicial: Comunicação, Filmagem, Fotografia, Iluminação, Datashow, Som, Transmissão, Recepção.
- `eventos (id, nome, descricao, data_inicio, data_fim, hora_inicio, hora_fim, local,
  responsavel_nome, responsavel_telefone, status, observacoes, criado_por_usuario_id, ...)`
- `evento_ministerios_apoio (evento_id → CASCADE, ministerio_apoio_id → RESTRICT, observacao)`

Criar evento grava evento e apoios numa única instrução (CTE); editar usa transação.

## Acesso

- Basta ter o módulo `eventos` em `usuarios.modulos` (ou `*`), a mesma regra
  do Financeiro: layout e APIs usam `requireModule(req, 'eventos')`.
- As permissões do perfil (`eventos.criar` etc.) não são consultadas; quem tem
  o módulo pode ver, criar, editar e excluir.

## API

| Método | Rota | Descrição |
|---|---|---|
| GET | `/api/eventos?periodo=proximos\|passados\|todos&ministerio_apoio_id=N` | Lista (padrão: próximos, incluindo em andamento) |
| POST | `/api/eventos` | Cria |
| GET/PUT/DELETE | `/api/eventos/[id]` | Detalhe / edita / exclui |
| GET | `/api/eventos/ministerios-apoio?inativos=1` | Lista ministérios de apoio |
| POST | `/api/eventos/ministerios-apoio` | Cria |
| PUT/DELETE | `/api/eventos/ministerios-apoio/[id]` | Edita / exclui ou desativa |

## Telas

- `/eventos`: cards dos eventos, filtros por período e por ministério de apoio,
  modal de criação/edição com checkboxes dos ministérios de apoio.
- `/eventos/ministerios-apoio`: cadastro dos ministérios de apoio.

## Validações

Nome, responsável e data de início obrigatórios; data de término ≥ início;
horas no formato HH:MM e término ≥ início no mesmo dia; ministério de apoio precisa
existir e estar ativo (ou já estar vinculado ao evento em edição).

## Fora do escopo (próximos passos possíveis)

- Aviso de conflito de data/local entre eventos.
- Notificar os ministérios de apoio (ex.: WhatsApp via `lib/whatsapp.ts`).
- Visão de calendário mensal.
