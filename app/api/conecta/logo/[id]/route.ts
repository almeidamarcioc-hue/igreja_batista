import { NextResponse } from 'next/server'
import { getLogoPublica } from '@/lib/conecta'

// Público: entrega a logo como imagem. A URL leva ?v=<versão>, então pode ficar
// em cache por muito tempo; trocar a logo muda a versão e a URL.
export const dynamic = 'force-dynamic'

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id)
  if (!Number.isInteger(id) || id <= 0) return new NextResponse(null, { status: 404 })

  try {
    const logo = await getLogoPublica(id)
    const m = logo?.match(/^data:(image\/(?:png|jpeg|webp));base64,(.+)$/)
    if (!m) return new NextResponse(null, { status: 404 })

    return new NextResponse(Buffer.from(m[2], 'base64'), {
      headers: {
        'Content-Type': m[1],
        'Cache-Control': 'public, max-age=31536000, immutable',
        'X-Content-Type-Options': 'nosniff',
      },
    })
  } catch (error) {
    console.error('Erro ao carregar logo:', error)
    return new NextResponse(null, { status: 500 })
  }
}
