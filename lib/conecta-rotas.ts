import { NextRequest, NextResponse } from 'next/server'
import { requireModule, unauthorized } from './guard'

// Rotas de administração de /negocios. Mesma regra do Financeiro e de Eventos:
// basta ter o módulo 'negocios'.
const MODULO = 'negocios'

type Validador<T> = (body: unknown) => { dados: T } | { erro: string }
type Ctx = { params: Promise<{ id: string }> }

function erro500(acao: string, e: unknown) {
  console.error(`Erro ao ${acao}:`, e)
  return NextResponse.json({ error: `Erro ao ${acao}` }, { status: 500 })
}

export function rotasColecao<T>(nome: string, op: {
  listar: () => Promise<unknown>
  validar: Validador<T>
  criar: (dados: T, usuarioId: number) => Promise<number>
}) {
  return {
    GET: async (req: NextRequest) => {
      if (!(await requireModule(req, MODULO))) return unauthorized()
      try { return NextResponse.json(await op.listar()) } catch (e) { return erro500(`listar ${nome}`, e) }
    },
    POST: async (req: NextRequest) => {
      const user = await requireModule(req, MODULO)
      if (!user) return unauthorized()
      try {
        const v = op.validar(await req.json().catch(() => null))
        if ('erro' in v) return NextResponse.json({ error: v.erro }, { status: 400 })
        return NextResponse.json({ id: await op.criar(v.dados, user.id) }, { status: 201 })
      } catch (e) { return erro500(`criar ${nome}`, e) }
    },
  }
}

export function rotasItem<T>(nome: string, op: {
  buscar?: (id: number) => Promise<unknown>
  validar: Validador<T>
  atualizar: (id: number, dados: T) => Promise<boolean>
  excluir: (id: number) => Promise<boolean>
}) {
  const naoEncontrado = () => NextResponse.json({ error: 'Registro não encontrado' }, { status: 404 })
  async function lerId(ctx: Ctx) {
    const id = Number((await ctx.params).id)
    return Number.isInteger(id) && id > 0 ? id : null
  }
  return {
    GET: async (req: NextRequest, ctx: Ctx) => {
      if (!(await requireModule(req, MODULO))) return unauthorized()
      const id = await lerId(ctx)
      if (!id || !op.buscar) return naoEncontrado()
      try {
        const item = await op.buscar(id)
        return item ? NextResponse.json(item) : naoEncontrado()
      } catch (e) { return erro500(`buscar ${nome}`, e) }
    },
    PUT: async (req: NextRequest, ctx: Ctx) => {
      if (!(await requireModule(req, MODULO))) return unauthorized()
      const id = await lerId(ctx)
      if (!id) return naoEncontrado()
      try {
        const v = op.validar(await req.json().catch(() => null))
        if ('erro' in v) return NextResponse.json({ error: v.erro }, { status: 400 })
        return (await op.atualizar(id, v.dados)) ? NextResponse.json({ success: true }) : naoEncontrado()
      } catch (e) { return erro500(`atualizar ${nome}`, e) }
    },
    DELETE: async (req: NextRequest, ctx: Ctx) => {
      if (!(await requireModule(req, MODULO))) return unauthorized()
      const id = await lerId(ctx)
      if (!id) return naoEncontrado()
      try {
        return (await op.excluir(id)) ? NextResponse.json({ success: true }) : naoEncontrado()
      } catch (e) { return erro500(`excluir ${nome}`, e) }
    },
  }
}
