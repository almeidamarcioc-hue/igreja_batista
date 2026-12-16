import ModuloShell, { GrupoMenu } from './ModuloShell'

const NAV: GrupoMenu[] = [
  {
    itens: [
      { href: '/eventos', icon: '📅', label: 'Eventos' },
      { href: '/eventos/ministerios-apoio', icon: '🤝', label: 'Ministérios de Apoio' },
    ],
  },
]

export default function EventosShell({ children }: { children: React.ReactNode }) {
  return <ModuloShell titulo="Eventos" icone="📅" accent="#FBBF24" nav={NAV}>{children}</ModuloShell>
}
