import ModuloShell from './ModuloShell'

const NAV = [
  { href: '/eventos', icon: '📅', label: 'Eventos' },
  { href: '/eventos/ministerios-apoio', icon: '🤝', label: 'Ministérios de Apoio' },
]

export default function EventosShell({ children }: { children: React.ReactNode }) {
  return <ModuloShell titulo="Eventos" nav={NAV}>{children}</ModuloShell>
}
