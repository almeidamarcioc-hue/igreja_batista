import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { verifySessionToken, COOKIE_NAME } from '@/lib/session'
import { getUsuario } from '@/lib/db'
import ModuloShell, { GrupoMenu } from '@/components/ModuloShell'

const NAV: GrupoMenu[] = [
  {
    itens: [
      { href: '/negocios', icon: '🏪', label: 'Empresas e Serviços' },
      { href: '/negocios/vagas', icon: '💼', label: 'Vagas de Emprego' },
    ],
  },
  { titulo: 'Membros', itens: [{ href: '/conecta', icon: '🔗', label: 'Ver página dos membros', externo: true }] },
]

export default async function NegociosLayout({ children }: { children: React.ReactNode }) {
  const token = (await cookies()).get(COOKIE_NAME)?.value
  if (!token) redirect('/login')

  const userId = await verifySessionToken(token)
  if (!userId) redirect('/login')

  const user = await getUsuario(userId) as any
  if (!user || !user.ativo) redirect('/login')

  const modulos: string = user.modulos ?? ''
  if (modulos !== '*' && !modulos.split(',').map((m: string) => m.trim()).includes('negocios')) {
    redirect('/')
  }

  return <ModuloShell titulo="Negócios e Vagas" icone="🤝" accent="#2DD4BF" nav={NAV}>{children}</ModuloShell>
}
