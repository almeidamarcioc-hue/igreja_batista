import ModuloShell, { GrupoMenu } from './ModuloShell'

const NAV: GrupoMenu[] = [
  {
    itens: [
      { href: '/educacional', icon: '🏠', label: 'Dashboard' },
      { href: '/educacional/agenda', icon: '📅', label: 'Agenda' },
    ],
  },
  {
    titulo: 'Cadastros',
    itens: [
      { href: '/educacional/cadastros/alunos', icon: '🎒', label: 'Alunos' },
      { href: '/educacional/cadastros/turmas', icon: '🏫', label: 'Turmas' },
      { href: '/educacional/cadastros/professores', icon: '👨‍🏫', label: 'Professores' },
    ],
  },
]

export default function EducacionalShell({ children }: { children: React.ReactNode }) {
  return <ModuloShell titulo="Centro Educacional" icone="🏫" accent="#F08A4B" nav={NAV}>{children}</ModuloShell>
}
