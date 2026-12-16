import { getDb } from './db'

// ─── Tipos ─────────────────────────────────────────────────────────────────

export type StatusEvento = 'planejado' | 'confirmado' | 'cancelado'
export const STATUS_EVENTO: StatusEvento[] = ['planejado', 'confirmado', 'cancelado']

export interface MinisterioApoio {
  id: number
  nome: string
  descricao: string
  ativo: boolean
}

export interface ApoioDoEvento {
  ministerio_apoio_id: number
  nome: string
  observacao: string
}

export interface Evento {
  id: number
  nome: string
  descricao: string
  data_inicio: string
  data_fim: string | null
  hora_inicio: string
  hora_fim: string
  local: string
  responsavel_nome: string
  responsavel_telefone: string
  status: StatusEvento
  observacoes: string
  apoios: ApoioDoEvento[]
}

export interface DadosEvento {
  nome: string
  descricao: string
  data_inicio: string
  data_fim: string | null
  hora_inicio: string
  hora_fim: string
  local: string
  responsavel_nome: string
  responsavel_telefone: string
  status: StatusEvento
  observacoes: string
  apoios: { ministerio_apoio_id: number; observacao: string }[]
}

// ─── Validação ─────────────────────────────────────────────────────────────

const RE_DATA = /^\d{4}-\d{2}-\d{2}$/
const RE_HORA = /^([01]\d|2[0-3]):[0-5]\d$/

function texto(v: unknown, max: number): string {
  return typeof v === 'string' ? v.trim().slice(0, max) : ''
}

/** Valida e normaliza o corpo da requisição. Retorna os dados ou a mensagem de erro. */
export function validarEvento(body: any): { dados: DadosEvento } | { erro: string } {
  const nome = texto(body?.nome, 200)
  const responsavel_nome = texto(body?.responsavel_nome, 150)
  const data_inicio = texto(body?.data_inicio, 10)
  const data_fim = texto(body?.data_fim, 10) || null
  const hora_inicio = texto(body?.hora_inicio, 5)
  const hora_fim = texto(body?.hora_fim, 5)
  const status = (texto(body?.status, 20) || 'planejado') as StatusEvento

  if (!nome) return { erro: 'Informe o nome do evento.' }
  if (!responsavel_nome) return { erro: 'Informe o responsável pelo evento.' }
  if (!RE_DATA.test(data_inicio)) return { erro: 'Informe a data de início.' }
  if (data_fim && !RE_DATA.test(data_fim)) return { erro: 'Data de término inválida.' }
  if (data_fim && data_fim < data_inicio) return { erro: 'A data de término não pode ser antes do início.' }
  if (hora_inicio && !RE_HORA.test(hora_inicio)) return { erro: 'Hora de início inválida.' }
  if (hora_fim && !RE_HORA.test(hora_fim)) return { erro: 'Hora de término inválida.' }
  // Mesmo dia: término não pode ser antes do início
  if (hora_inicio && hora_fim && (!data_fim || data_fim === data_inicio) && hora_fim < hora_inicio) {
    return { erro: 'A hora de término não pode ser antes do início.' }
  }
  if (!STATUS_EVENTO.includes(status)) return { erro: 'Status inválido.' }

  const apoiosRaw = Array.isArray(body?.apoios) ? body.apoios : []
  const vistos = new Set<number>()
  const apoios: DadosEvento['apoios'] = []
  for (const a of apoiosRaw) {
    const id = Number(a?.ministerio_apoio_id)
    if (!Number.isInteger(id) || id <= 0) return { erro: 'Ministério de apoio inválido.' }
    if (vistos.has(id)) continue
    vistos.add(id)
    apoios.push({ ministerio_apoio_id: id, observacao: texto(a?.observacao, 500) })
  }

  return {
    dados: {
      nome,
      descricao: texto(body?.descricao, 5000),
      data_inicio,
      // Evento de um dia: data_fim igual ao início vira null para simplificar filtros
      data_fim: data_fim === data_inicio ? null : data_fim,
      hora_inicio,
      hora_fim,
      local: texto(body?.local, 200),
      responsavel_nome,
      responsavel_telefone: texto(body?.responsavel_telefone, 20),
      status,
      observacoes: texto(body?.observacoes, 5000),
      apoios,
    },
  }
}

// ─── Eventos ───────────────────────────────────────────────────────────────

const SELECT_EVENTO = `
  SELECT e.id, e.nome, e.descricao,
         to_char(e.data_inicio, 'YYYY-MM-DD') AS data_inicio,
         to_char(e.data_fim, 'YYYY-MM-DD') AS data_fim,
         e.hora_inicio, e.hora_fim, e.local,
         e.responsavel_nome, e.responsavel_telefone, e.status, e.observacoes,
         COALESCE(
           json_agg(json_build_object(
             'ministerio_apoio_id', ma.id, 'nome', ma.nome, 'observacao', ema.observacao
           ) ORDER BY ma.nome) FILTER (WHERE ma.id IS NOT NULL),
           '[]'
         ) AS apoios
  FROM eventos e
  LEFT JOIN evento_ministerios_apoio ema ON ema.evento_id = e.id
  LEFT JOIN ministerios_apoio ma ON ma.id = ema.ministerio_apoio_id
`

/**
 * periodo 'proximos': eventos que ainda não terminaram (inclui os em andamento).
 * periodo 'passados': eventos já encerrados, do mais recente para o mais antigo.
 */
export async function listarEventos(filtros: { periodo?: 'proximos' | 'passados' | 'todos'; ministerioApoioId?: number } = {}): Promise<Evento[]> {
  const sql = getDb()
  const params: unknown[] = []
  const where: string[] = []

  if (filtros.periodo === 'proximos') where.push(`COALESCE(e.data_fim, e.data_inicio) >= CURRENT_DATE`)
  if (filtros.periodo === 'passados') where.push(`COALESCE(e.data_fim, e.data_inicio) < CURRENT_DATE`)
  if (filtros.ministerioApoioId) {
    params.push(filtros.ministerioApoioId)
    where.push(`EXISTS (SELECT 1 FROM evento_ministerios_apoio x WHERE x.evento_id = e.id AND x.ministerio_apoio_id = $${params.length})`)
  }

  const ordem = filtros.periodo === 'passados' ? 'DESC' : 'ASC'
  const query = `${SELECT_EVENTO}
    ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
    GROUP BY e.id
    ORDER BY e.data_inicio ${ordem}, e.hora_inicio ${ordem}, e.id`

  const rows = await sql(query, params)
  return rows as unknown as Evento[]
}

export async function getEvento(id: number): Promise<Evento | null> {
  const sql = getDb()
  const rows = await sql(`${SELECT_EVENTO} WHERE e.id = $1 GROUP BY e.id`, [id])
  return (rows[0] as unknown as Evento) ?? null
}

/** IDs que não existem ou estão inativos e não estavam já vinculados ao evento. */
async function apoiosInvalidos(ids: number[], eventoId?: number): Promise<number[]> {
  if (ids.length === 0) return []
  const sql = getDb()
  const rows = await sql`
    SELECT ma.id FROM ministerios_apoio ma
    WHERE ma.id = ANY(${ids}::int[])
      AND (ma.ativo OR EXISTS (
        SELECT 1 FROM evento_ministerios_apoio x
        WHERE x.ministerio_apoio_id = ma.id AND x.evento_id = ${eventoId ?? 0}
      ))
  `
  const validos = new Set((rows as { id: number }[]).map(r => r.id))
  return ids.filter(id => !validos.has(id))
}

export async function criarEvento(dados: DadosEvento, usuarioId: number): Promise<number | { erro: string }> {
  const ids = dados.apoios.map(a => a.ministerio_apoio_id)
  if ((await apoiosInvalidos(ids)).length) return { erro: 'Um dos ministérios de apoio não existe ou está inativo.' }

  const sql = getDb()
  const obs = dados.apoios.map(a => a.observacao)
  // Uma única instrução: o evento e seus apoios são gravados juntos ou nada é gravado.
  const rows = await sql`
    WITH novo AS (
      INSERT INTO eventos (nome, descricao, data_inicio, data_fim, hora_inicio, hora_fim, local,
                           responsavel_nome, responsavel_telefone, status, observacoes, criado_por_usuario_id)
      VALUES (${dados.nome}, ${dados.descricao}, ${dados.data_inicio}, ${dados.data_fim}, ${dados.hora_inicio},
              ${dados.hora_fim}, ${dados.local}, ${dados.responsavel_nome}, ${dados.responsavel_telefone},
              ${dados.status}, ${dados.observacoes}, ${usuarioId})
      RETURNING id
    ), apoios AS (
      INSERT INTO evento_ministerios_apoio (evento_id, ministerio_apoio_id, observacao)
      SELECT novo.id, x.mid, x.obs FROM novo, unnest(${ids}::int[], ${obs}::text[]) AS x(mid, obs)
    )
    SELECT id FROM novo
  `
  return (rows[0] as { id: number }).id
}

export async function atualizarEvento(id: number, dados: DadosEvento): Promise<true | { erro: string }> {
  const ids = dados.apoios.map(a => a.ministerio_apoio_id)
  if ((await apoiosInvalidos(ids, id)).length) return { erro: 'Um dos ministérios de apoio não existe ou está inativo.' }

  const sql = getDb()
  const obs = dados.apoios.map(a => a.observacao)
  await sql.transaction([
    sql`
      UPDATE eventos SET
        nome = ${dados.nome}, descricao = ${dados.descricao},
        data_inicio = ${dados.data_inicio}, data_fim = ${dados.data_fim},
        hora_inicio = ${dados.hora_inicio}, hora_fim = ${dados.hora_fim}, local = ${dados.local},
        responsavel_nome = ${dados.responsavel_nome}, responsavel_telefone = ${dados.responsavel_telefone},
        status = ${dados.status}, observacoes = ${dados.observacoes}, data_atualizacao = NOW()
      WHERE id = ${id}
    `,
    sql`DELETE FROM evento_ministerios_apoio WHERE evento_id = ${id}`,
    sql`
      INSERT INTO evento_ministerios_apoio (evento_id, ministerio_apoio_id, observacao)
      SELECT ${id}, x.mid, x.obs FROM unnest(${ids}::int[], ${obs}::text[]) AS x(mid, obs)
    `,
  ])
  return true
}

export async function excluirEvento(id: number): Promise<boolean> {
  const sql = getDb()
  const rows = await sql`DELETE FROM eventos WHERE id = ${id} RETURNING id`
  return rows.length > 0
}

// ─── Ministérios de apoio ──────────────────────────────────────────────────

export async function listarMinisteriosApoio(incluirInativos = false): Promise<(MinisterioApoio & { total_eventos: number })[]> {
  const sql = getDb()
  const rows = await sql`
    SELECT ma.id, ma.nome, ma.descricao, ma.ativo,
           COUNT(ema.evento_id)::int AS total_eventos
    FROM ministerios_apoio ma
    LEFT JOIN evento_ministerios_apoio ema ON ema.ministerio_apoio_id = ma.id
    WHERE ${incluirInativos} OR ma.ativo
    GROUP BY ma.id
    ORDER BY ma.ativo DESC, ma.nome
  `
  return rows as unknown as (MinisterioApoio & { total_eventos: number })[]
}

function erroNomeDuplicado(e: unknown): boolean {
  return (e as { code?: string })?.code === '23505'
}

export async function criarMinisterioApoio(nome: string, descricao: string): Promise<number | { erro: string }> {
  const sql = getDb()
  try {
    const rows = await sql`INSERT INTO ministerios_apoio (nome, descricao) VALUES (${nome}, ${descricao}) RETURNING id`
    return (rows[0] as { id: number }).id
  } catch (e) {
    if (erroNomeDuplicado(e)) return { erro: 'Já existe um ministério de apoio com esse nome.' }
    throw e
  }
}

export async function atualizarMinisterioApoio(id: number, dados: { nome: string; descricao: string; ativo: boolean }): Promise<boolean | { erro: string }> {
  const sql = getDb()
  try {
    const rows = await sql`
      UPDATE ministerios_apoio SET nome = ${dados.nome}, descricao = ${dados.descricao}, ativo = ${dados.ativo}
      WHERE id = ${id} RETURNING id
    `
    return rows.length > 0
  } catch (e) {
    if (erroNomeDuplicado(e)) return { erro: 'Já existe um ministério de apoio com esse nome.' }
    throw e
  }
}

/**
 * Exclui de vez se nunca foi usado; se já está em algum evento, apenas desativa
 * para não apagar o histórico dos eventos.
 */
export async function excluirMinisterioApoio(id: number): Promise<'excluido' | 'desativado' | 'nao_encontrado'> {
  const sql = getDb()
  try {
    const r = await sql`DELETE FROM ministerios_apoio WHERE id = ${id} RETURNING id`
    return r.length ? 'excluido' : 'nao_encontrado'
  } catch (e) {
    // Em uso por algum evento: ON DELETE RESTRICT gera 23001 (restrict_violation);
    // 23503 (foreign_key_violation) é aceito também por segurança.
    const code = (e as { code?: string })?.code
    if (code !== '23001' && code !== '23503') throw e
    const r = await sql`UPDATE ministerios_apoio SET ativo = FALSE WHERE id = ${id} RETURNING id`
    return r.length ? 'desativado' : 'nao_encontrado'
  }
}
