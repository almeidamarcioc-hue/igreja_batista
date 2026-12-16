'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useState } from 'react'

export interface ItemMenu { href: string; icon: string; label: string; externo?: boolean }

/** Menu lateral + topo mobile dos módulos internos (Eventos, Negócios...). */
export default function ModuloShell({ titulo, nav, children }: { titulo: string; nav: ItemMenu[]; children: React.ReactNode }) {
  const pathname = usePathname()
  const [open, setOpen] = useState(false)

  const sidebar = (
    <aside style={{ backgroundColor: '#002347', borderRight: '2px solid #C5A059' }} className="flex flex-col h-full w-64">
      <div className="flex flex-col items-center py-6 px-4 gap-2">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/ibtm-logo.png" alt="IBTM" width={100} style={{ maxHeight: 56, objectFit: 'contain' }} />
        <span style={{ color: '#C5A059' }} className="text-sm font-bold tracking-wide">{titulo}</span>
      </div>
      <div style={{ borderColor: '#C5A059' }} className="border-t mx-4 opacity-40" />
      <nav className="flex-1 py-4 px-2">
        {nav.map(item => {
          const active = pathname === item.href
          return (
            <Link
              key={item.href}
              href={item.href}
              target={item.externo ? '_blank' : undefined}
              onClick={() => setOpen(false)}
              style={active ? { color: '#C5A059', backgroundColor: 'rgba(197,160,89,0.15)' } : { color: '#e8e8e8' }}
              className="flex items-center gap-3 px-3 py-2.5 rounded-lg mb-1 text-sm font-medium hover:text-yellow-400"
            >
              <span>{item.icon}</span>
              <span>{item.label}</span>
            </Link>
          )
        })}
      </nav>
      <div style={{ borderColor: '#C5A059' }} className="border-t mx-4 opacity-40" />
      <div className="px-4 py-4 text-center">
        <Link href="/" style={{ color: '#C5A059' }} className="text-xs hover:underline">← Voltar</Link>
      </div>
    </aside>
  )

  return (
    <>
      <div className="hidden md:block fixed top-0 left-0 h-full w-64 z-40">{sidebar}</div>
      {open && (
        <>
          <div className="fixed inset-0 bg-black bg-opacity-50 z-40 md:hidden" onClick={() => setOpen(false)} />
          <div className="fixed top-0 left-0 h-full w-64 z-50 md:hidden">{sidebar}</div>
        </>
      )}
      <div
        className="md:hidden fixed top-0 left-0 right-0 z-30 flex items-center px-4 h-14"
        style={{ backgroundColor: '#002347', borderBottom: '2px solid #C5A059' }}
      >
        <button onClick={() => setOpen(true)} style={{ color: '#C5A059' }} className="text-2xl leading-none mr-3" aria-label="Abrir menu">☰</button>
        <span style={{ color: '#C5A059' }} className="text-base font-bold tracking-wide">{titulo} IBTM</span>
      </div>
      <main className="md:pl-64 min-h-screen" style={{ backgroundColor: '#f0f2f5', colorScheme: 'light' }}>
        <div className="pt-16 md:pt-6 p-4 md:p-6">{children}</div>
      </main>
    </>
  )
}
