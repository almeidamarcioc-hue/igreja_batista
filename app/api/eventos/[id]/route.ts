import { NextRequest, NextResponse } from 'next/server'
import { requirePermission, unauthorized } from '@/lib/guard'
import { getEvento, atualizarEvento, excluirEvento, validarEvento } from '@/lib/eventos'

export const dynamic = 'force-dynamic'

type Ctx = { params: Promise<{ id: string }> }

async function lerId(ctx: Ctx): Promise<number | null> {
  const id = Number((await ctx.params).id)
  return Number.isInteger(id) && id > 0 ? id : null
}

const naoEncontrado = () => NextResponse.json({ error: 'Evento não encontrado' }, { status: 404 })

export async function GET(req: NextRequest, ctx: Ctx) {
  if (!(await requirePermission(req, 'eventos'))) return unauthorized()
  const id = await lerId(ctx)
  if (!id) return naoEncontrado()

  try {
    const evento = await getEvento(id)
    return evento ? NextResponse.json(evento) : naoEncontrado()
  } catch (error) {
    console.error('Erro ao buscar evento:', error)
    return NextResponse.json({ error: 'Erro ao buscar evento' }, { status: 500 })
  }
}

export async function PUT(req: NextRequest, ctx: Ctx) {
  if (!(await requirePermission(req, 'eventos'))) return unauthorized()
  const id = await lerId(ctx)
  if (!id) return naoEncontrado()

  try {
    if (!(await getEvento(id))) return naoEncontrado()

    const v = validarEvento(await req.json().catch(() => null))
    if ('erro' in v) return NextResponse.json({ error: v.erro }, { status: 400 })

    const r = await atualizarEvento(id, v.dados)
    if (r !== true) return NextResponse.json({ error: r.erro }, { status: 400 })

    return NextResponse.json(await getEvento(id))
  } catch (error) {
    console.error('Erro ao atualizar evento:', error)
    return NextResponse.json({ error: 'Erro ao atualizar evento' }, { status: 500 })
  }
}

export async function DELETE(req: NextRequest, ctx: Ctx) {
  if (!(await requirePermission(req, 'eventos'))) return unauthorized()
  const id = await lerId(ctx)
  if (!id) return naoEncontrado()

  try {
    return (await excluirEvento(id)) ? NextResponse.json({ success: true }) : naoEncontrado()
  } catch (error) {
    console.error('Erro ao excluir evento:', error)
    return NextResponse.json({ error: 'Erro ao excluir evento' }, { status: 500 })
  }
}
