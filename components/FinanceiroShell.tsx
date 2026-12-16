import ModuloShell, { GrupoMenu } from './ModuloShell'

const NAV: GrupoMenu[] = [
  { itens: [{ href: '/financeiro', icon: '📊', label: 'Dashboard' }] },
  {
    titulo: 'Lançamentos',
    itens: [
      { href: '/financeiro/receitas', icon: '⬆️', label: 'Receitas' },
      { href: '/financeiro/despesas', icon: '⬇️', label: 'Despesas' },
    ],
  },
  {
    titulo: 'Cadastros',
    itens: [
      { href: '/financeiro/contas', icon: '🏦', label: 'Contas' },
      { href: '/financeiro/ministerios', icon: '⛪', label: 'Ministérios' },
    ],
  },
  { titulo: 'Análise', itens: [{ href: '/financeiro/relatorios', icon: '📈', label: 'Relatórios' }] },
]

export default function FinanceiroShell({ children }: { children: React.ReactNode }) {
  return <ModuloShell titulo="Financeiro" icone="💰" accent="#34D399" nav={NAV}>{children}</ModuloShell>
}
