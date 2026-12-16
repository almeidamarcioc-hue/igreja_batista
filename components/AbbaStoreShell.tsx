import ModuloShell, { GrupoMenu } from './ModuloShell'

const NAV: GrupoMenu[] = [{ itens: [{ href: '/abba-store', icon: '⭐', label: 'Loja' }] }]

export default function AbbaStoreShell({ children }: { children: React.ReactNode }) {
  return <ModuloShell titulo="Abba Store" icone="⭐" accent="#60A5FA" nav={NAV}>{children}</ModuloShell>
}
