import type { Metadata } from 'next'

// Página aberta aos membros (sem login). noindex: o link circula entre os irmãos,
// mas não deve aparecer no Google, já que lista telefones e contatos.
export const metadata: Metadata = {
  title: 'Conecta IBTM — Negócios e Vagas dos Irmãos',
  description: 'Empresas, serviços e vagas de emprego da comunidade IBTM',
  robots: { index: false, follow: false },
}

export default function ConectaLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>
}
