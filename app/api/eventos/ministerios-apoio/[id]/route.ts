import { NextRequest, NextResponse } from 'next/server'
import { requirePermission, unauthorized } from '@/lib/guard'
import { atualizarMinisterioApoio, excluirMinisterioApoio } from '@/lib/eventos'

export const dynamic = 'force-dynamic'

type Ctx = { params: Promise<{ id: string }> }

async function lerId(ctx: Ctx): Promise<number | null> {
  const id = Number((await ctx.params).id)
  return Number.isInteger(id) && id > 0 ? id : null
}

const naoEncontrado = () => NextResponse.json({ error: 'Ministério não encontrado' }, { status: 404 })

export async function PUT(req: NextRequest, ctx: Ctx) {
  if (!(await requirePermission(req, 'eventos'))) return unauthorized()
  const id = await lerId(ctx)
  if (!id) return naoEncontrado()

  try {
    const body = await req.json().catch(() => null)
    const nome = typeof body?.nome === 'string' ? body.nome.trim().slice(0, 100) : ''
    const descricao = typeof body?.descricao === 'string' ? body.descricao.trim().slice(0, 500) : ''
    if (!nome) return NextResponse.json({ error: 'Informe o nome do ministério.' }, { status: 400 })

    const r = await atualizarMinisterioApoio(id, { nome, descricao, ativo: body?.ativo !== false })
    if (typeof r === 'object') return NextResponse.json({ error: r.erro }, { status: 409 })
    return r ? NextResponse.json({ success: true }) : naoEncontrado()
  } catch (error) {
    console.error('Erro ao atualizar ministério de apoio:', error)
    return NextResponse.json({ error: 'Erro ao atualizar ministério de apoio' }, { status: 500 })
  }
}

// Exclui se nunca usado; se já está em eventos, só desativa (preserva histórico).
export async function DELETE(req: NextRequest, ctx: Ctx) {
  if (!(await requirePermission(req, 'eventos'))) return unauthorized()
  const id = await lerId(ctx)
  if (!id) return naoEncontrado()

  try {
    const r = await excluirMinisterioApoio(id)
    if (r === 'nao_encontrado') return naoEncontrado()
    return NextResponse.json({ success: true, resultado: r })
  } catch (error) {
    console.error('Erro ao excluir ministério de apoio:', error)
    return NextResponse.json({ error: 'Erro ao excluir ministério de apoio' }, { status: 500 })
  }
}
