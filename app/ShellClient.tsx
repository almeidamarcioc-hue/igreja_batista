'use client'

import { useEffect } from 'react'
import { usePathname, useRouter } from 'next/navigation'

// Páginas abertas sem login (mesmas que o middleware libera). Sem isso, quem abre
// /apelo, /oracao ou /conecta sem estar logado era jogado para a tela de login.
const PUBLIC_PATHS = ['/login', '/pastor/login', '/conversoes/login', '/apelo', '/oracao', '/conecta']

export default function ShellClient({ children }: { children: React.ReactNode }) {
  const pathname = usePathname()
  const router = useRouter()

  useEffect(() => {
    if (PUBLIC_PATHS.some(p => pathname === p || pathname.startsWith(p + '/'))) return
    fetch('/api/auth/me')
      .then(r => { if (!r.ok) router.replace('/login') })
      .catch(() => router.replace('/login'))
  }, [pathname, router])

  return <>{children}</>
}
