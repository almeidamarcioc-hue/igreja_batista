import ModuloShell, { GrupoMenu } from './ModuloShell'

const NAV: GrupoMenu[] = [
  {
    itens: [
      { href: '/secretaria', icon: '🏠', label: 'Dashboard' },
      { href: '/secretaria/agendamentos/novo', icon: '➕', label: 'Novo Agendamento' },
      { href: '/secretaria/agenda/pastores', icon: '📅', label: 'Agenda dos Pastores' },
    ],
  },
  {
    titulo: 'Cadastros',
    itens: [
      { href: '/secretaria/cadastros/fieis', icon: '🙍', label: 'Fiéis' },
      { href: '/secretaria/cadastros/pastores', icon: '👤', label: 'Pastores' },
      { href: '/secretaria/cadastros/servos-facilitadores', icon: '🤝', label: 'Servos Facilitadores' },
      { href: '/secretaria/cadastros/motivos-oracao', icon: '🙏', label: 'Motivos de Oração' },
    ],
  },
  { titulo: 'Ajustes', itens: [{ href: '/secretaria/configuracoes', icon: '⚙️', label: 'Config. Secretaria' }] },
]

export default function SecretariaShell({ children }: { children: React.ReactNode }) {
  return <ModuloShell titulo="Secretaria" icone="⛪" accent="#C5A059" nav={NAV}>{children}</ModuloShell>
}
