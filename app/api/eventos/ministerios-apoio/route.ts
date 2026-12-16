import { NextRequest, NextResponse } from 'next/server'
import { requirePermission, unauthorized } from '@/lib/guard'
import { listarMinisteriosApoio, criarMinisterioApoio } from '@/lib/eventos'

export const dynamic = 'force-dynamic'

// GET /api/eventos/ministerios-apoio?inativos=1
export async function GET(req: NextRequest) {
  if (!(await requirePermission(req, 'eventos'))) return unauthorized()
  try {
    const incluirInativos = req.nextUrl.searchParams.get('inativos') === '1'
    return NextResponse.json(await listarMinisteriosApoio(incluirInativos))
  } catch (error) {
    console.error('Erro ao listar ministérios de apoio:', error)
    return NextResponse.json({ error: 'Erro ao listar ministérios de apoio' }, { status: 500 })
  }
}

// POST /api/eventos/ministerios-apoio
export async function POST(req: NextRequest) {
  if (!(await requirePermission(req, 'eventos'))) return unauthorized()
  try {
    const body = await req.json().catch(() => null)
    const nome = typeof body?.nome === 'string' ? body.nome.trim().slice(0, 100) : ''
    const descricao = typeof body?.descricao === 'string' ? body.descricao.trim().slice(0, 500) : ''
    if (!nome) return NextResponse.json({ error: 'Informe o nome do ministério.' }, { status: 400 })

    const r = await criarMinisterioApoio(nome, descricao)
    if (typeof r !== 'number') return NextResponse.json({ error: r.erro }, { status: 409 })
    return NextResponse.json({ id: r }, { status: 201 })
  } catch (error) {
    console.error('Erro ao criar ministério de apoio:', error)
    return NextResponse.json({ error: 'Erro ao criar ministério de apoio' }, { status: 500 })
  }
}
