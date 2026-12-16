import { getDb } from './db'

// Negócios dos membros e vagas de emprego. Cadastrados pela equipe (módulo
// 'negocios') e exibidos aos membros na página pública /conecta.

export const TIPOS_VAGA = ['clt', 'pj', 'estagio', 'temporario', 'freelancer', 'outro'] as const
export const MODALIDADES_VAGA = ['presencial', 'remoto', 'hibrido'] as const
export type TipoVaga = typeof TIPOS_VAGA[number]
export type ModalidadeVaga = typeof MODALIDADES_VAGA[number]

/** Dias de divulgação de uma vaga quando a data de expiração não é informada. */
export const DIAS_VAGA_PADRAO = 30

export type TipoItem = 'produto' | 'servico'

export interface ItemNegocio {
  tipo: TipoItem
  nome: string
  descricao: string
  preco: string
}

export interface Negocio {
  id: number
  nome: string
  membro_nome: string
  categoria: string
  historico: string
  telefone: string
  email: string
  instagram: string
  site: string
  cidade: string
  autorizacao_divulgacao: boolean
  ativo: boolean
}

export interface Vaga {
  id: number
  titulo: string
  empresa: string
  descricao: string
  requisitos: string
  tipo: TipoVaga
  modalidade: ModalidadeVaga
  local: string
  salario: string
  contato_nome: string
  contato_telefone: string
  contato_email: string
  como_candidatar: string
  data_expiracao: string
  autorizacao_divulgacao: boolean
  ativo: boolean
  expirada?: boolean
}

export interface DadosNegocio extends Omit<Negocio, 'id'> {
  itens: ItemNegocio[]
  /** undefined = não mexer na logo; '' = remover; data URL = nova logo */
  logo: string | undefined
}
export type DadosVaga = Omit<Vaga, 'id' | 'expirada'>

// ─── Validação ─────────────────────────────────────────────────────────────

const RE_DATA = /^\d{4}-\d{2}-\d{2}$/
const RE_EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const ERRO_AUTORIZACAO = 'Confirme que a pessoa autorizou a divulgação dos contatos na página pública.'

function texto(v: unknown, max: number): string {
  return typeof v === 'string' ? v.trim().slice(0, max) : ''
}

function validarContato(telefone: string, email: string): string | null {
  if (!telefone && !email) return 'Informe ao menos um contato: telefone ou e-mail.'
  if (telefone && telefone.replace(/\D/g, '').length < 10) return 'Telefone inválido: inclua o DDD.'
  if (email && !RE_EMAIL.test(email)) return 'E-mail inválido.'
  return null
}

/** Aceita "https://...", "www..." ou "dominio.com"; guarda sempre com https://. */
function normalizarSite(v: string): string {
  if (!v) return ''
  return /^https?:\/\//i.test(v) ? v : `https://${v}`
}

const MAX_ITENS = 100
// Logo chega já reduzida pelo navegador (~30 KB); o limite só barra abuso.
const MAX_LOGO_CHARS = 400_000
const RE_LOGO = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/

export function validarNegocio(body: any): { dados: DadosNegocio } | { erro: string } {
  const itensRaw = Array.isArray(body?.itens) ? body.itens : []
  if (itensRaw.length > MAX_ITENS) return { erro: `No máximo ${MAX_ITENS} produtos/serviços.` }
  const itens: ItemNegocio[] = []
  for (const i of itensRaw) {
    const nome = texto(i?.nome, 150)
    if (!nome) {
      // Linha totalmente vazia é ignorada; linha com descrição/preço sem nome é erro
      if (texto(i?.descricao, 1) || texto(i?.preco, 1)) return { erro: 'Todo produto/serviço precisa de um nome.' }
      continue
    }
    itens.push({
      tipo: i?.tipo === 'servico' ? 'servico' : 'produto',
      nome,
      descricao: texto(i?.descricao, 500),
      preco: texto(i?.preco, 60),
    })
  }

  let logo: string | undefined
  if (typeof body?.logo === 'string') {
    logo = body.logo
    if (logo && (logo.length > MAX_LOGO_CHARS || !RE_LOGO.test(logo))) {
      return { erro: 'Logo inválida: use uma imagem PNG, JPG ou WebP.' }
    }
  }

  const dados: DadosNegocio = {
    nome: texto(body?.nome, 150),
    membro_nome: texto(body?.membro_nome, 150),
    categoria: texto(body?.categoria, 80),
    historico: texto(body?.historico, 3000),
    telefone: texto(body?.telefone, 20),
    email: texto(body?.email, 200).toLowerCase(),
    instagram: texto(body?.instagram, 100).replace(/^@/, ''),
    site: normalizarSite(texto(body?.site, 200)),
    cidade: texto(body?.cidade, 100),
    autorizacao_divulgacao: body?.autorizacao_divulgacao === true,
    ativo: body?.ativo !== false,
    itens,
    logo,
  }
  if (!dados.nome) return { erro: 'Informe o nome da empresa ou serviço.' }
  if (!dados.membro_nome) return { erro: 'Informe o nome do membro.' }
  if (!dados.categoria) return { erro: 'Informe a categoria.' }
  const erroContato = validarContato(dados.telefone, dados.email)
  if (erroContato) return { erro: erroContato }
  if (!dados.autorizacao_divulgacao) return { erro: ERRO_AUTORIZACAO }
  return { dados }
}

function hojeMais(dias: number): string {
  const d = new Date()
  d.setDate(d.getDate() + dias)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export function validarVaga(body: any): { dados: DadosVaga } | { erro: string } {
  const tipo = (texto(body?.tipo, 20) || 'clt') as TipoVaga
  const modalidade = (texto(body?.modalidade, 20) || 'presencial') as ModalidadeVaga
  const data_expiracao = texto(body?.data_expiracao, 10) || hojeMais(DIAS_VAGA_PADRAO)

  const dados: DadosVaga = {
    titulo: texto(body?.titulo, 150),
    empresa: texto(body?.empresa, 150),
    descricao: texto(body?.descricao, 5000),
    requisitos: texto(body?.requisitos, 3000),
    tipo,
    modalidade,
    local: texto(body?.local, 150),
    salario: texto(body?.salario, 100),
    contato_nome: texto(body?.contato_nome, 150),
    contato_telefone: texto(body?.contato_telefone, 20),
    contato_email: texto(body?.contato_email, 200).toLowerCase(),
    como_candidatar: texto(body?.como_candidatar, 1000),
    data_expiracao,
    autorizacao_divulgacao: body?.autorizacao_divulgacao === true,
    ativo: body?.ativo !== false,
  }
  if (!dados.titulo) return { erro: 'Informe o título da vaga.' }
  if (!dados.empresa) return { erro: 'Informe a empresa.' }
  if (!dados.contato_nome) return { erro: 'Informe o nome do contato.' }
  if (!TIPOS_VAGA.includes(tipo)) return { erro: 'Tipo de vaga inválido.' }
  if (!MODALIDADES_VAGA.includes(modalidade)) return { erro: 'Modalidade inválida.' }
  if (!RE_DATA.test(data_expiracao)) return { erro: 'Data de expiração inválida.' }
  const erroContato = validarContato(dados.contato_telefone, dados.contato_email)
  if (erroContato) return { erro: erroContato }
  if (!dados.autorizacao_divulgacao) return { erro: ERRO_AUTORIZACAO }
  return { dados }
}

// ─── Negócios ──────────────────────────────────────────────────────────────

const ITENS_JSON = `
  COALESCE((
    SELECT json_agg(json_build_object('tipo', i.tipo, 'nome', i.nome, 'descricao', i.descricao, 'preco', i.preco) ORDER BY i.ordem, i.id)
    FROM negocio_itens i WHERE i.negocio_id = n.id
  ), '[]')
`

export async function listarNegocios() {
  const sql = getDb()
  return sql`
    SELECT n.id, n.nome, n.membro_nome, n.categoria, n.telefone, n.email, n.ativo,
           (n.logo <> '') AS tem_logo,
           (SELECT COUNT(*)::int FROM negocio_itens i WHERE i.negocio_id = n.id) AS total_itens
    FROM negocios n ORDER BY n.ativo DESC, n.nome
  `
}

/** Cadastro completo para a tela de edição (inclui a logo e os itens). */
export async function getNegocio(id: number) {
  const sql = getDb()
  const rows = await sql(`
    SELECT n.id, n.nome, n.membro_nome, n.categoria, n.historico, n.logo, n.telefone, n.email,
           n.instagram, n.site, n.cidade, n.autorizacao_divulgacao, n.ativo, ${ITENS_JSON} AS itens
    FROM negocios n WHERE n.id = $1
  `, [id])
  return rows[0] ?? null
}

/**
 * Para a página pública: só ativos e autorizados, sem campos internos.
 * A logo não vem aqui (pesaria a lista); `logo_versao` monta a URL
 * /api/conecta/logo/{id}?v={versao}, que o navegador guarda em cache.
 */
export async function listarNegociosPublicos() {
  const sql = getDb()
  return sql(`
    SELECT n.id, n.nome, n.membro_nome, n.categoria, n.historico, n.telefone, n.email,
           n.instagram, n.site, n.cidade,
           CASE WHEN n.logo <> '' THEN EXTRACT(EPOCH FROM n.logo_atualizado_em)::bigint END AS logo_versao,
           ${ITENS_JSON} AS itens
    FROM negocios n
    WHERE n.ativo AND n.autorizacao_divulgacao
    ORDER BY n.categoria, n.nome
  `)
}

/** Logo de um negócio visível na página pública (data URL) ou null. */
export async function getLogoPublica(id: number): Promise<string | null> {
  const sql = getDb()
  const rows = await sql`
    SELECT logo FROM negocios WHERE id = ${id} AND ativo AND autorizacao_divulgacao AND logo <> ''
  `
  return (rows[0] as { logo: string } | undefined)?.logo ?? null
}

function colunasItens(itens: ItemNegocio[]) {
  return {
    tipos: itens.map(i => i.tipo),
    nomes: itens.map(i => i.nome),
    descricoes: itens.map(i => i.descricao),
    precos: itens.map(i => i.preco),
    ordens: itens.map((_, idx) => idx),
  }
}

export async function criarNegocio(d: DadosNegocio, usuarioId: number): Promise<number> {
  const sql = getDb()
  const c = colunasItens(d.itens)
  const logo = d.logo ?? ''
  // Uma instrução só: negócio e itens são gravados juntos ou nada é gravado.
  const rows = await sql`
    WITH novo AS (
      INSERT INTO negocios (nome, membro_nome, categoria, historico, logo, logo_atualizado_em, telefone, email,
                            instagram, site, cidade, autorizacao_divulgacao, ativo, criado_por_usuario_id)
      VALUES (${d.nome}, ${d.membro_nome}, ${d.categoria}, ${d.historico}, ${logo},
              CASE WHEN ${logo} = '' THEN NULL ELSE NOW() END, ${d.telefone}, ${d.email},
              ${d.instagram}, ${d.site}, ${d.cidade}, ${d.autorizacao_divulgacao}, ${d.ativo}, ${usuarioId})
      RETURNING id
    ), itens AS (
      INSERT INTO negocio_itens (negocio_id, tipo, nome, descricao, preco, ordem)
      SELECT novo.id, x.tipo, x.nome, x.descricao, x.preco, x.ordem
      FROM novo, unnest(${c.tipos}::text[], ${c.nomes}::text[], ${c.descricoes}::text[], ${c.precos}::text[], ${c.ordens}::int[])
        AS x(tipo, nome, descricao, preco, ordem)
    )
    SELECT id FROM novo
  `
  return (rows[0] as { id: number }).id
}

export async function atualizarNegocio(id: number, d: DadosNegocio): Promise<boolean> {
  const sql = getDb()
  const existe = await sql`SELECT 1 FROM negocios WHERE id = ${id}`
  if (existe.length === 0) return false

  const c = colunasItens(d.itens)
  const manterLogo = d.logo === undefined
  const logo = d.logo ?? ''
  await sql.transaction([
    sql`
      UPDATE negocios SET
        nome = ${d.nome}, membro_nome = ${d.membro_nome}, categoria = ${d.categoria}, historico = ${d.historico},
        logo = CASE WHEN ${manterLogo} THEN logo ELSE ${logo} END,
        logo_atualizado_em = CASE WHEN ${manterLogo} THEN logo_atualizado_em WHEN ${logo} = '' THEN NULL ELSE NOW() END,
        telefone = ${d.telefone}, email = ${d.email}, instagram = ${d.instagram}, site = ${d.site}, cidade = ${d.cidade},
        autorizacao_divulgacao = ${d.autorizacao_divulgacao}, ativo = ${d.ativo}, data_atualizacao = NOW()
      WHERE id = ${id}
    `,
    sql`DELETE FROM negocio_itens WHERE negocio_id = ${id}`,
    sql`
      INSERT INTO negocio_itens (negocio_id, tipo, nome, descricao, preco, ordem)
      SELECT ${id}, x.tipo, x.nome, x.descricao, x.preco, x.ordem
      FROM unnest(${c.tipos}::text[], ${c.nomes}::text[], ${c.descricoes}::text[], ${c.precos}::text[], ${c.ordens}::int[])
        AS x(tipo, nome, descricao, preco, ordem)
    `,
  ])
  return true
}

export async function excluirNegocio(id: number): Promise<boolean> {
  const sql = getDb()
  const rows = await sql`DELETE FROM negocios WHERE id = ${id} RETURNING id`
  return rows.length > 0
}

// ─── Vagas ─────────────────────────────────────────────────────────────────

const CAMPOS_VAGA_PUBLICOS = `
  id, titulo, empresa, descricao, requisitos, tipo, modalidade, local, salario,
  contato_nome, contato_telefone, contato_email, como_candidatar,
  to_char(data_expiracao, 'YYYY-MM-DD') AS data_expiracao
`

export async function listarVagas(): Promise<Vaga[]> {
  const sql = getDb()
  const rows = await sql(`
    SELECT ${CAMPOS_VAGA_PUBLICOS}, autorizacao_divulgacao, ativo,
           (data_expiracao < CURRENT_DATE) AS expirada
    FROM vagas
    ORDER BY (ativo AND data_expiracao >= CURRENT_DATE) DESC, data_criacao DESC
  `)
  return rows as unknown as Vaga[]
}

/** Para a página pública: ativas, autorizadas e dentro do prazo. */
export async function listarVagasPublicas() {
  const sql = getDb()
  return sql(`
    SELECT ${CAMPOS_VAGA_PUBLICOS}
    FROM vagas
    WHERE ativo AND autorizacao_divulgacao AND data_expiracao >= CURRENT_DATE
    ORDER BY data_criacao DESC
  `)
}

export async function criarVaga(d: DadosVaga, usuarioId: number): Promise<number> {
  const sql = getDb()
  const rows = await sql`
    INSERT INTO vagas (titulo, empresa, descricao, requisitos, tipo, modalidade, local, salario,
                       contato_nome, contato_telefone, contato_email, como_candidatar, data_expiracao,
                       autorizacao_divulgacao, ativo, criado_por_usuario_id)
    VALUES (${d.titulo}, ${d.empresa}, ${d.descricao}, ${d.requisitos}, ${d.tipo}, ${d.modalidade},
            ${d.local}, ${d.salario}, ${d.contato_nome}, ${d.contato_telefone}, ${d.contato_email},
            ${d.como_candidatar}, ${d.data_expiracao}, ${d.autorizacao_divulgacao}, ${d.ativo}, ${usuarioId})
    RETURNING id
  `
  return (rows[0] as { id: number }).id
}

export async function atualizarVaga(id: number, d: DadosVaga): Promise<boolean> {
  const sql = getDb()
  const rows = await sql`
    UPDATE vagas SET
      titulo = ${d.titulo}, empresa = ${d.empresa}, descricao = ${d.descricao}, requisitos = ${d.requisitos},
      tipo = ${d.tipo}, modalidade = ${d.modalidade}, local = ${d.local}, salario = ${d.salario},
      contato_nome = ${d.contato_nome}, contato_telefone = ${d.contato_telefone}, contato_email = ${d.contato_email},
      como_candidatar = ${d.como_candidatar}, data_expiracao = ${d.data_expiracao},
      autorizacao_divulgacao = ${d.autorizacao_divulgacao}, ativo = ${d.ativo}, data_atualizacao = NOW()
    WHERE id = ${id} RETURNING id
  `
  return rows.length > 0
}

export async function excluirVaga(id: number): Promise<boolean> {
  const sql = getDb()
  const rows = await sql`DELETE FROM vagas WHERE id = ${id} RETURNING id`
  return rows.length > 0
}
