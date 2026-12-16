import { NextResponse } from 'next/server'
import { listarNegociosPublicos, listarVagasPublicas } from '@/lib/conecta'

// Público (sem login): alimenta a página /conecta. Só leitura, e só anúncios
// ativos, com autorização de divulgação e (vagas) dentro do prazo.
export const dynamic = 'force-dynamic'

export async function GET() {
  try {
    const [negocios, vagas] = await Promise.all([listarNegociosPublicos(), listarVagasPublicas()])
    return NextResponse.json(
      { negocios, vagas },
      { headers: { 'Cache-Control': 'public, max-age=60, s-maxage=60', 'X-Robots-Tag': 'noindex' } },
    )
  } catch (error) {
    console.error('Erro ao carregar o Conecta:', error)
    return NextResponse.json({ error: 'Erro ao carregar' }, { status: 500 })
  }
}
