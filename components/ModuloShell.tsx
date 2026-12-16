'use client'

import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { useEffect, useState } from 'react'

export interface ItemMenu {
  href: string
  icon: string
  label: string
  /** Abre em nova aba */
  externo?: boolean
  /** Item filho (recuado), ex.: "Gerenciar Checklist" de uma área */
  sub?: boolean
}

export interface GrupoMenu {
  titulo?: string
  itens: ItemMenu[]
}

interface Props {
  titulo: string
  icone: string
  /** Cor do módulo (mesma do card na tela inicial) */
  accent: string
  nav: GrupoMenu[]
  children: React.ReactNode
}

interface Me { nome: string; role: string }

function semQuery(href: string) {
  return href.split('?')[0]
}

/** O item ativo é o de href mais longo que casa com a rota atual. */
function hrefAtivo(pathname: string, nav: GrupoMenu[]): string | null {
  let melhor: string | null = null
  for (const g of nav) {
    for (const i of g.itens) {
      if (i.externo) continue
      const h = semQuery(i.href)
      if ((pathname === h || pathname.startsWith(h + '/')) && (!melhor || h.length > semQuery(melhor).length)) {
        melhor = i.href
      }
    }
  }
  return melhor
}

function iniciais(nome: string) {
  return nome.split(/\s+/).filter(Boolean).slice(0, 2).map(p => p[0]).join('').toUpperCase()
}

/**
 * Menu lateral + topo mobile de todos os módulos internos, no visual da tela
 * inicial. A área de conteúdo continua clara (tabelas e formulários).
 */
export default function ModuloShell({ titulo, icone, accent, nav, children }: Props) {
  const pathname = usePathname()
  const router = useRouter()
  const [aberto, setAberto] = useState(false)
  const [me, setMe] = useState<Me | null>(null)

  useEffect(() => {
    fetch('/api/auth/me').then(r => (r.ok ? r.json() : null)).then(setMe).catch(() => {})
  }, [])

  // Fecha o menu mobile ao navegar
  useEffect(() => { setAberto(false) }, [pathname])

  async function sair() {
    await fetch('/api/auth/logout', { method: 'POST', cache: 'no-store' })
    router.push('/login')
  }

  const ativo = hrefAtivo(pathname, nav)

  const menu = (
    <aside className="ms-aside">
      <div className="ms-head">
        <span className="ms-head-icon" aria-hidden>{icone}</span>
        <div className="ms-head-text">
          <strong>{titulo}</strong>
          <span>IBTM Workspace</span>
        </div>
      </div>

      <nav className="ms-nav">
        {nav.map((g, gi) => (
          <div key={gi} className="ms-group">
            {g.titulo && <p className="ms-group-title">{g.titulo}</p>}
            {g.itens.map(i => (
              <Link
                key={i.href + i.label}
                href={i.href}
                target={i.externo ? '_blank' : undefined}
                className={`ms-item${i.sub ? ' ms-sub' : ''}${ativo === i.href ? ' ms-active' : ''}`}
                aria-current={ativo === i.href ? 'page' : undefined}
              >
                <span className="ms-item-icon" aria-hidden>{i.icon}</span>
                <span className="ms-item-label">{i.label}</span>
                {i.externo && <span className="ms-ext" aria-hidden>↗</span>}
              </Link>
            ))}
          </div>
        ))}
      </nav>

      <div className="ms-foot">
        <Link href="/" className="ms-back">← Voltar ao Workspace</Link>
        <div className="ms-user">
          <div className="ms-avatar" aria-hidden>{iniciais(me?.nome ?? '')}</div>
          <div className="ms-user-info">
            <strong>{me?.nome ?? ''}</strong>
            <span>{me ? (me.role === 'admin' ? 'Administrador' : 'Usuário') : ''}</span>
          </div>
          <button className="ms-logout" onClick={sair}>Sair</button>
        </div>
      </div>
    </aside>
  )

  return (
    <div className="ms-root" style={{ '--modulo-accent': accent } as React.CSSProperties}>
      <style>{CSS}</style>

      <div className="ms-desktop">{menu}</div>

      {aberto && (
        <>
          <div className="ms-overlay" onClick={() => setAberto(false)} />
          <div className="ms-drawer">{menu}</div>
        </>
      )}

      <header className="ms-topbar">
        <button onClick={() => setAberto(true)} aria-label="Abrir menu" className="ms-burger">☰</button>
        <span className="ms-head-icon ms-head-icon-sm" aria-hidden>{icone}</span>
        <strong>{titulo}</strong>
      </header>

      <main className="ms-main">
        <div className="ms-content">{children}</div>
      </main>
    </div>
  )
}

const CSS = `
.ms-root { --ms-w: 256px; min-height: 100vh; background: #f4f5fa; color-scheme: light; }

.ms-aside {
  position: relative; display: flex; flex-direction: column; height: 100%; width: var(--ms-w);
  color: #fff; overflow: hidden;
  background:
    radial-gradient(420px 320px at 0% 0%, rgba(197,160,89,0.16), transparent 70%),
    radial-gradient(380px 380px at 100% 100%, rgba(99,102,241,0.20), transparent 70%),
    linear-gradient(170deg, #15153a 0%, #1F1F4D 55%, #18183f 100%);
  border-right: 1px solid rgba(255,255,255,0.06);
  font-family: Inter, ui-sans-serif, system-ui, -apple-system, 'Segoe UI', sans-serif;
}

.ms-head { display: flex; align-items: center; gap: 12px; padding: 22px 18px 18px; }
.ms-head-icon {
  flex-shrink: 0; width: 42px; height: 42px; border-radius: 12px;
  display: flex; align-items: center; justify-content: center; font-size: 21px;
  background: color-mix(in srgb, var(--modulo-accent) 20%, transparent);
  border: 1px solid color-mix(in srgb, var(--modulo-accent) 35%, transparent);
}
.ms-head-icon-sm { width: 32px; height: 32px; font-size: 16px; border-radius: 9px; }
.ms-head-text { display: flex; flex-direction: column; line-height: 1.2; min-width: 0; }
.ms-head-text strong { font-size: 15px; font-weight: 700; }
.ms-head-text span { font-size: 10.5px; color: rgba(255,255,255,0.45); text-transform: uppercase; letter-spacing: 0.12em; }

.ms-nav { flex: 1; overflow-y: auto; padding: 4px 12px 12px; }
.ms-group { margin-bottom: 14px; }
.ms-group-title {
  font-size: 10.5px; font-weight: 600; text-transform: uppercase; letter-spacing: 0.14em;
  color: rgba(255,255,255,0.38); padding: 8px 10px 6px;
}
.ms-item {
  position: relative; display: flex; align-items: center; gap: 10px;
  padding: 9px 10px; margin-bottom: 2px; border-radius: 10px;
  font-size: 13.5px; font-weight: 500; color: rgba(255,255,255,0.72);
  transition: background .15s ease, color .15s ease;
}
.ms-item:hover { background: rgba(255,255,255,0.06); color: #fff; }
.ms-item:focus-visible { outline: 2px solid var(--modulo-accent); outline-offset: -2px; }
.ms-item-icon { width: 22px; text-align: center; font-size: 15px; flex-shrink: 0; }
.ms-item-label { flex: 1; min-width: 0; }
.ms-ext { font-size: 12px; opacity: 0.5; }
.ms-sub { padding: 6px 10px 6px 42px; font-size: 12.5px; color: rgba(255,255,255,0.55); }
.ms-sub .ms-item-icon { font-size: 12px; width: 16px; }
.ms-active {
  color: #fff; font-weight: 600;
  background: color-mix(in srgb, var(--modulo-accent) 18%, transparent);
}
.ms-active::before {
  content: ''; position: absolute; left: -12px; top: 8px; bottom: 8px; width: 3px; border-radius: 0 3px 3px 0;
  background: var(--modulo-accent);
}

.ms-foot { padding: 12px 14px 16px; border-top: 1px solid rgba(255,255,255,0.07); }
.ms-back { display: block; font-size: 12px; color: #C5A059; padding: 4px 4px 12px; }
.ms-back:hover { text-decoration: underline; }
.ms-user { display: flex; align-items: center; gap: 10px; }
.ms-avatar {
  flex-shrink: 0; width: 34px; height: 34px; border-radius: 50%;
  display: flex; align-items: center; justify-content: center;
  font-size: 12px; font-weight: 700; color: #1F1F4D;
  background: linear-gradient(135deg, #E8C77D, #C5A059);
}
.ms-user-info { display: flex; flex-direction: column; line-height: 1.25; min-width: 0; flex: 1; }
.ms-user-info strong { font-size: 12.5px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.ms-user-info span { font-size: 10.5px; color: rgba(255,255,255,0.45); }
.ms-logout {
  padding: 6px 11px; border-radius: 999px; font-size: 11.5px; font-weight: 600; color: rgba(255,255,255,0.8);
  background: rgba(255,255,255,0.06); border: 1px solid rgba(255,255,255,0.1); cursor: pointer;
}
.ms-logout:hover { background: rgba(248,113,113,0.18); border-color: rgba(248,113,113,0.4); color: #fff; }

.ms-desktop { position: fixed; top: 0; left: 0; height: 100%; z-index: 40; }
.ms-main { margin-left: var(--ms-w); min-height: 100vh; }
.ms-content { padding: 24px; }

.ms-topbar { display: none; }
.ms-overlay { position: fixed; inset: 0; z-index: 45; background: rgba(10,10,30,0.55); backdrop-filter: blur(2px); }
.ms-drawer { position: fixed; top: 0; left: 0; height: 100%; z-index: 50; animation: ms-slide .2s ease; box-shadow: 0 0 40px rgba(0,0,0,0.4); }
@keyframes ms-slide { from { transform: translateX(-100%); } to { transform: translateX(0); } }

@media (max-width: 767px) {
  .ms-desktop { display: none; }
  .ms-main { margin-left: 0; }
  .ms-content { padding: 72px 16px 16px; }
  .ms-topbar {
    display: flex; align-items: center; gap: 10px;
    position: fixed; top: 0; left: 0; right: 0; height: 56px; z-index: 30; padding: 0 14px;
    color: #fff; background: rgba(21,21,58,0.92);
    backdrop-filter: blur(10px); -webkit-backdrop-filter: blur(10px);
    border-bottom: 1px solid rgba(255,255,255,0.08);
    font-family: Inter, ui-sans-serif, system-ui, -apple-system, 'Segoe UI', sans-serif;
  }
  .ms-topbar strong { font-size: 15px; font-weight: 700; }
  .ms-burger { font-size: 22px; line-height: 1; color: #fff; background: none; border: none; cursor: pointer; padding: 4px; }
}

@media (prefers-reduced-motion: reduce) { .ms-drawer { animation: none; } }
`
