'use client'

import { useEffect, useState, Suspense } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import LoadingSpinner from '@/components/LoadingSpinner'

interface Me { id: number; usuario: string; nome: string; role: string; modulos: string }

interface Modulo {
  href: string
  icon: string
  title: string
  desc: string
  accent: string
  visivel: boolean
}

function saudacao(d: Date): string {
  const h = d.getHours()
  if (h < 12) return 'Bom dia'
  if (h < 18) return 'Boa tarde'
  return 'Boa noite'
}

function iniciais(nome: string): string {
  return nome.split(/\s+/).filter(Boolean).slice(0, 2).map(p => p[0]).join('').toUpperCase()
}

function WorkspacePageContent() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const [me, setMe] = useState<Me | null>(null)
  const [loading, setLoading] = useState(true)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [temMotivosOracao, setTemMotivosOracao] = useState(false)
  const [agora, setAgora] = useState<Date | null>(null)

  useEffect(() => {
    // Verificar se há erro nos searchParams (ex: múltiplas áreas)
    const error = searchParams?.get('error')
    const msg = searchParams?.get('msg')
    if (error && msg) {
      setErrorMsg(decodeURIComponent(msg))
    }

    fetch('/api/auth/me')
      .then(r => { if (!r.ok) { router.push('/login'); return null }; return r.json() })
      .then(d => { if (d) { setMe(d); setLoading(false) } })
      .catch(() => router.push('/login'))

    // O painel de orações só aparece quando existe motivo ativo cadastrado
    fetch('/api/oracao/motivos')
      .then(r => (r.ok ? r.json() : []))
      .then(d => setTemMotivosOracao(Array.isArray(d) && d.length > 0))
      .catch(() => setTemMotivosOracao(false))

    setAgora(new Date())
  }, [router, searchParams])

  function hasModule(mod: string) {
    if (!me) return false
    return me.modulos === '*' || me.modulos.split(',').map(m => m.trim()).includes(mod)
  }

  const handleLogout = async () => {
    try {
      // Limpar cache do navegador
      if ('caches' in window) {
        const cacheNames = await caches.keys()
        await Promise.all(cacheNames.map(name => caches.delete(name)))
      }
    } catch (e) {
      // Ignorar se não houver suporte a Service Workers
    }

    // Fazer logout no servidor
    await fetch('/api/auth/logout', { method: 'POST', cache: 'no-store' })

    // Limpar localStorage e sessionStorage
    localStorage.clear()
    sessionStorage.clear()

    // Redirecionar para login
    router.push('/login')
  }

  if (loading) return (
    <div className="ws-root" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 16 }}>
      <LoadingSpinner />
      <p style={{ color: 'rgba(255,255,255,0.6)', fontSize: 13 }}>Carregando workspace...</p>
      <style>{CSS}</style>
    </div>
  )

  const isAdmin = me?.role === 'admin'

  const modulos: Modulo[] = [
    { href: '/secretaria', icon: '⛪', title: 'Secretaria', desc: 'Agenda pastoral, fiéis e agendamentos', accent: '#C5A059', visivel: hasModule('secretaria') },
    { href: '/educacional', icon: '🏫', title: 'Centro Educacional', desc: 'Alunos, turmas e professores', accent: '#F08A4B', visivel: hasModule('educacional') },
    { href: '/financeiro', icon: '💰', title: 'Financeiro', desc: 'Receitas, despesas e contas', accent: '#34D399', visivel: hasModule('financeiro') },
    { href: '/eventos', icon: '📅', title: 'Eventos', desc: 'Agenda, responsáveis e ministérios de apoio', accent: '#FBBF24', visivel: hasModule('eventos') },
    { href: '/comunicacao', icon: '📡', title: 'Comunicação', desc: 'Runbook operacional da cabine técnica', accent: '#FB7185', visivel: hasModule('comunicacao') },
    { href: '/negocios', icon: '🤝', title: 'Negócios e Vagas', desc: 'Empresas, serviços e vagas dos irmãos', accent: '#2DD4BF', visivel: hasModule('negocios') },
    { href: '/conversoes/painel', icon: '💒', title: 'Conversões', desc: 'Acompanhamento de novos crentes', accent: '#F472B6', visivel: hasModule('conversoes') },
    { href: '/abba-store', icon: '⭐', title: 'Abba Store', desc: 'Loja da comunidade', accent: '#60A5FA', visivel: hasModule('abba-store') },
    { href: '/oracao/dashboard', icon: '🙏', title: 'Motivos de Oração', desc: 'Painel de orações ativo', accent: '#A5B4FC', visivel: temMotivosOracao },
  ].filter(m => m.visivel)

  const admin: Modulo[] = [
    { href: '/configuracoes', icon: '⚙️', title: 'Configurações', desc: 'Usuários, perfis e acesso ao sistema', accent: '#818CF8', visivel: isAdmin },
    { href: '/configuracoes/apis', icon: '🔌', title: 'APIs Públicas', desc: 'Documentação das rotas abertas', accent: '#C084FC', visivel: isAdmin },
  ].filter(m => m.visivel)

  const dataBruta = agora
    ? agora.toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' })
    : ''
  // Só a primeira letra: "Terça-feira, 16 de dezembro"
  const dataExtenso = dataBruta.charAt(0).toUpperCase() + dataBruta.slice(1)
  const primeiroNome = (me?.nome ?? '').split(' ')[0]

  return (
    <div className="ws-root">
      <style>{CSS}</style>

      {errorMsg && (
        <div className="ws-toast" role="alert">
          <span>{errorMsg}</span>
          <button onClick={() => setErrorMsg(null)} aria-label="Fechar aviso">×</button>
        </div>
      )}

      <header className="ws-topbar">
        <div className="ws-brand">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/ibtm-logo.png" alt="IBTM" />
          <div>
            <strong>IBTM</strong>
            <span>Workspace</span>
          </div>
        </div>
        <div className="ws-user">
          <div className="ws-avatar" aria-hidden>{iniciais(me?.nome ?? '')}</div>
          <div className="ws-user-info">
            <strong>{me?.nome}</strong>
            <span>{isAdmin ? 'Administrador' : 'Usuário'}</span>
          </div>
          <button className="ws-logout" onClick={handleLogout}>Sair</button>
        </div>
      </header>

      <main className="ws-main">
        <section className="ws-hero">
          <p className="ws-date">{dataExtenso}</p>
          <h1>{agora ? saudacao(agora) : 'Olá'}, <span>{primeiroNome}</span></h1>
          <p className="ws-sub">Igreja Batista Transformação · escolha por onde começar</p>
        </section>

        {modulos.length > 0 ? (
          <Secao titulo="Módulos" itens={modulos} onOpen={href => router.push(href)} />
        ) : (
          <p className="ws-empty">Nenhum módulo liberado para o seu usuário. Fale com o administrador.</p>
        )}

        {admin.length > 0 && (
          <Secao titulo="Administração" itens={admin} onOpen={href => router.push(href)} offset={modulos.length} />
        )}
      </main>
    </div>
  )
}

function Secao({ titulo, itens, onOpen, offset = 0 }: { titulo: string; itens: Modulo[]; onOpen: (href: string) => void; offset?: number }) {
  return (
    <section className="ws-section">
      <h2>{titulo}</h2>
      <div className="ws-grid">
        {itens.map((m, i) => (
          <button
            key={m.href}
            onClick={() => onOpen(m.href)}
            className="ws-card"
            style={{ '--accent': m.accent, animationDelay: `${(offset + i) * 40}ms` } as React.CSSProperties}
          >
            <span className="ws-icon" aria-hidden>{m.icon}</span>
            <span className="ws-text">
              <span className="ws-title">{m.title}</span>
              <span className="ws-desc">{m.desc}</span>
            </span>
            <span className="ws-arrow" aria-hidden>→</span>
          </button>
        ))}
      </div>
    </section>
  )
}

const CSS = `
.ws-root {
  min-height: 100vh;
  color: #fff;
  background:
    radial-gradient(900px 500px at 0% 0%, rgba(197,160,89,0.16), transparent 60%),
    radial-gradient(800px 600px at 100% 100%, rgba(99,102,241,0.22), transparent 60%),
    linear-gradient(160deg, #15153a 0%, #1F1F4D 45%, #18183f 100%);
  font-family: Inter, ui-sans-serif, system-ui, -apple-system, 'Segoe UI', sans-serif;
}

.ws-topbar {
  position: sticky; top: 0; z-index: 10;
  display: flex; align-items: center; justify-content: space-between; gap: 16px;
  padding: 14px clamp(16px, 4vw, 40px);
  background: rgba(21,21,58,0.6);
  backdrop-filter: blur(12px); -webkit-backdrop-filter: blur(12px);
  border-bottom: 1px solid rgba(255,255,255,0.06);
}
.ws-brand { display: flex; align-items: center; gap: 10px; }
.ws-brand img { width: 36px; height: 36px; object-fit: contain; }
.ws-brand div { display: flex; flex-direction: column; line-height: 1.1; }
.ws-brand strong { font-size: 15px; letter-spacing: 0.04em; }
.ws-brand span { font-size: 11px; color: rgba(255,255,255,0.5); text-transform: uppercase; letter-spacing: 0.12em; }

.ws-user { display: flex; align-items: center; gap: 10px; }
.ws-avatar {
  width: 36px; height: 36px; border-radius: 50%;
  display: flex; align-items: center; justify-content: center;
  font-size: 13px; font-weight: 700; color: #1F1F4D;
  background: linear-gradient(135deg, #E8C77D, #C5A059);
}
.ws-user-info { display: flex; flex-direction: column; line-height: 1.2; }
.ws-user-info strong { font-size: 13px; font-weight: 600; }
.ws-user-info span { font-size: 11px; color: rgba(255,255,255,0.5); }
.ws-logout {
  margin-left: 6px; padding: 7px 14px; border-radius: 999px;
  font-size: 12px; font-weight: 600; color: rgba(255,255,255,0.8);
  background: rgba(255,255,255,0.06); border: 1px solid rgba(255,255,255,0.1);
  cursor: pointer; transition: background .15s, color .15s;
}
.ws-logout:hover { background: rgba(255,255,255,0.12); color: #fff; }

.ws-main { max-width: 1120px; margin: 0 auto; padding: clamp(28px, 6vw, 56px) clamp(16px, 4vw, 40px) 64px; }

.ws-hero { margin-bottom: 36px; }
.ws-date { font-size: 13px; color: #C5A059; font-weight: 600; margin-bottom: 6px; }
.ws-hero h1 { font-size: clamp(26px, 4.5vw, 40px); font-weight: 700; letter-spacing: -0.02em; line-height: 1.15; }
.ws-hero h1 span {
  background: linear-gradient(90deg, #F3D99B, #C5A059);
  -webkit-background-clip: text; background-clip: text; color: transparent;
}
.ws-sub { margin-top: 8px; font-size: 14px; color: rgba(255,255,255,0.55); }

.ws-section { margin-bottom: 36px; }
.ws-section h2 {
  font-size: 12px; font-weight: 600; text-transform: uppercase; letter-spacing: 0.14em;
  color: rgba(255,255,255,0.45); margin-bottom: 14px;
}
.ws-grid { display: grid; gap: 14px; grid-template-columns: repeat(auto-fill, minmax(250px, 1fr)); }

.ws-card {
  position: relative; overflow: hidden;
  display: flex; align-items: center; gap: 14px;
  padding: 18px; border-radius: 18px; text-align: left; cursor: pointer;
  color: #fff;
  background: linear-gradient(180deg, rgba(255,255,255,0.06), rgba(255,255,255,0.025));
  border: 1px solid rgba(255,255,255,0.08);
  transition: transform .2s ease, border-color .2s ease, box-shadow .2s ease, background .2s ease;
  animation: ws-in .45s ease both;
}
.ws-card::before {
  content: ''; position: absolute; inset: 0 0 auto 0; height: 2px;
  background: var(--accent); opacity: 0; transition: opacity .2s ease;
}
.ws-card:hover, .ws-card:focus-visible {
  transform: translateY(-3px);
  border-color: color-mix(in srgb, var(--accent) 55%, transparent);
  box-shadow: 0 18px 40px -18px color-mix(in srgb, var(--accent) 60%, transparent);
  background: linear-gradient(180deg, rgba(255,255,255,0.09), rgba(255,255,255,0.035));
  outline: none;
}
.ws-card:hover::before, .ws-card:focus-visible::before { opacity: 1; }

.ws-icon {
  flex-shrink: 0; width: 52px; height: 52px; border-radius: 14px;
  display: flex; align-items: center; justify-content: center; font-size: 26px;
  background: color-mix(in srgb, var(--accent) 18%, transparent);
  border: 1px solid color-mix(in srgb, var(--accent) 30%, transparent);
}
.ws-text { display: flex; flex-direction: column; gap: 3px; min-width: 0; flex: 1; }
.ws-title { font-size: 15px; font-weight: 650; color: #fff; }
.ws-desc { font-size: 12.5px; color: rgba(255,255,255,0.55); line-height: 1.4; }
.ws-arrow {
  flex-shrink: 0; font-size: 18px; color: var(--accent);
  opacity: 0.5; transform: translateX(-4px); transition: transform .2s ease, opacity .2s ease;
}
.ws-card:hover .ws-arrow, .ws-card:focus-visible .ws-arrow { opacity: 1; transform: translateX(0); }

.ws-empty { color: rgba(255,255,255,0.6); font-size: 14px; }

.ws-toast {
  position: fixed; top: 76px; right: 20px; z-index: 100; max-width: 360px;
  display: flex; gap: 12px; align-items: flex-start;
  padding: 14px 16px; border-radius: 12px; font-size: 14px; line-height: 1.5;
  color: #FECACA; background: rgba(127,29,29,0.92); border: 1px solid rgba(248,113,113,0.4);
  box-shadow: 0 12px 30px -10px rgba(0,0,0,0.5);
}
.ws-toast button { background: none; border: none; color: inherit; font-size: 18px; line-height: 1; cursor: pointer; }

@keyframes ws-in { from { opacity: 0; transform: translateY(8px); } to { opacity: 1; transform: translateY(0); } }

@media (max-width: 560px) {
  .ws-user-info { display: none; }
  .ws-grid { grid-template-columns: 1fr; gap: 10px; }
  .ws-card { padding: 14px; }
  .ws-icon { width: 46px; height: 46px; font-size: 22px; }
}

@media (prefers-reduced-motion: reduce) {
  .ws-card { animation: none; transition: none; }
  .ws-card:hover { transform: none; }
}
`

export default function WorkspacePage() {
  return (
    <Suspense fallback={<div style={{ minHeight: '100vh', backgroundColor: '#1F1F4D', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 16 }}><LoadingSpinner /></div>}>
      <WorkspacePageContent />
    </Suspense>
  )
}
