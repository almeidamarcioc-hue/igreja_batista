import { NextRequest, NextResponse } from 'next/server'
import { requirePermission, unauthorized } from '@/lib/guard'
import { listarEventos, criarEvento, getEvento, validarEvento } from '@/lib/eventos'

export const dynamic = 'force-dynamic'

// GET /api/eventos?periodo=proximos|passados|todos&ministerio_apoio_id=N
export async function GET(req: NextRequest) {
  const user = await requirePermission(req, 'eventos')
  if (!user) return unauthorized()

  try {
    const sp = req.nextUrl.searchParams
    const p = sp.get('periodo')
    const periodo = p === 'passados' || p === 'todos' ? p : 'proximos'
    const ministerioApoioId = Number(sp.get('ministerio_apoio_id')) || undefined
    return NextResponse.json(await listarEventos({ periodo, ministerioApoioId }))
  } catch (error) {
    console.error('Erro ao listar eventos:', error)
    return NextResponse.json({ error: 'Erro ao listar eventos' }, { status: 500 })
  }
}

// POST /api/eventos
export async function POST(req: NextRequest) {
  const user = await requirePermission(req, 'eventos')
  if (!user) return unauthorized()

  try {
    const v = validarEvento(await req.json().catch(() => null))
    if ('erro' in v) return NextResponse.json({ error: v.erro }, { status: 400 })

    const r = await criarEvento(v.dados, user.id)
    if (typeof r !== 'number') return NextResponse.json({ error: r.erro }, { status: 400 })

    return NextResponse.json(await getEvento(r), { status: 201 })
  } catch (error) {
    console.error('Erro ao criar evento:', error)
    return NextResponse.json({ error: 'Erro ao criar evento' }, { status: 500 })
  }
}
