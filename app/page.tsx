'use client'

import { useEffect, useState, Suspense } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import LoadingSpinner from '@/components/LoadingSpinner'

interface Me { id: number; usuario: string; nome: string; role: string; modulos: string }

function WorkspacePageContent() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const [me, setMe] = useState<Me | null>(null)
  const [loading, setLoading] = useState(true)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [temMotivosOracao, setTemMotivosOracao] = useState(false)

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
  }, [router, searchParams])

  function hasModule(mod: string) {
    if (!me) return false
    return me.modulos === '*' || me.modulos.split(',').includes(mod)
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
    <div style={{ minHeight: '100vh', backgroundColor: '#1F1F4D', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 16 }}>
      <LoadingSpinner />
      <p style={{ color: 'rgba(255,255,255,0.6)', fontSize: 13 }}>Carregando workspace...</p>
    </div>
  )

  return (
    <div style={{
      minHeight: '100vh',
      background: 'linear-gradient(135deg, #1F1F4D 0%, #2E2E66 50%, #1a1a4d 100%)',
      display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
      padding: '32px 16px',
    }}>
      {/* Error message from searchParams */}
      {errorMsg && (
        <div style={{
          position: 'fixed',
          top: 20,
          right: 20,
          background: '#991b1b',
          border: '1px solid #7c2d2d',
          color: '#fca5a5',
          borderRadius: 8,
          padding: 16,
          fontSize: 14,
          maxWidth: 350,
          zIndex: 100,
          lineHeight: 1.5,
        }}>
          {errorMsg}
        </div>
      )}

      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/ibtm-logo.png" alt="IBTM" style={{ width: 80, height: 80, objectFit: 'contain', marginBottom: 16 }} loading="lazy" />

      <h1 style={{ color: '#fff', fontFamily: 'Fraunces, serif', fontSize: 'clamp(20px,4vw,28px)', fontWeight: 400, marginBottom: 4, textAlign: 'center', lineHeight: 1.2 }}>
        Igreja Batista Transformação
      </h1>
      <p style={{ color: 'rgba(255,255,255,0.6)', fontSize: 13, marginBottom: 48, textAlign: 'center' }}>
        Bem-vindo, <strong style={{ color: 'rgba(255,255,255,0.85)' }}>{me?.nome}</strong>. Escolha o módulo.
      </p>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 24, justifyContent: 'center', maxWidth: 700 }}>
        {hasModule('secretaria') && (
          <ModuleCard
            onClick={() => router.push('/secretaria')}
            icon="⛪"
            title="Secretaria"
            desc="Agenda pastoral, fiéis e agendamentos"
            accent="#C5A059"
            bg="#002347"
          />
        )}
        {hasModule('educacional') && (
          <ModuleCard
            onClick={() => router.push('/educacional')}
            icon="🏫"
            title="Centro Educacional"
            desc="Centro Educacional — alunos, turmas e professores"
            accent="#E07535"
            bg="#1F2937"
          />
        )}
        {hasModule('abba-store') && (
          <ModuleCard
            onClick={() => router.push('/abba-store')}
            icon="⭐"
            title="Abba Store"
            desc="Loja da comunidade"
            accent="#3B82F6"
            bg="#1F3A93"
          />
        )}
        {hasModule('financeiro') && (
          <ModuleCard
            onClick={() => router.push('/financeiro')}
            icon="💰"
            title="Financeiro"
            desc="Receitas, despesas e contas"
            accent="#10B981"
            bg="#064E3B"
          />
        )}
        {hasModule('conversoes') && (
          <ModuleCard
            onClick={() => router.push('/conversoes/painel')}
            icon="💒"
            title="Conversões"
            desc="Acompanhamento de novos crentes"
            accent="#EC4899"
            bg="#831843"
          />
        )}
        {hasModule('eventos') && (
          <ModuleCard
            onClick={() => router.push('/eventos')}
            icon="📅"
            title="Eventos"
            desc="Agenda de eventos, responsáveis e ministérios de apoio"
            accent="#F59E0B"
            bg="#451A03"
          />
        )}
        {hasModule('negocios') && (
          <ModuleCard
            onClick={() => router.push('/negocios')}
            icon="🤝"
            title="Negócios e Vagas"
            desc="Empresas, serviços e vagas de emprego dos irmãos"
            accent="#14B8A6"
            bg="#134E4A"
          />
        )}
        {hasModule('comunicacao') && (
          <ModuleCard
            onClick={() => router.push('/comunicacao')}
            icon="📡"
            title="Comunicação"
            desc="Runbook operacional da cabine técnica"
            accent="#E11D48"
            bg="#4C0519"
          />
        )}
        {temMotivosOracao && (
          <ModuleCard
            onClick={() => router.push('/oracao/dashboard')}
            icon="🙏"
            title="Motivos de Oração"
            desc="Dashboard de orações ativo (sem autenticação)"
            accent="#6366F1"
            bg="#312E81"
          />
        )}
        {me?.role === 'admin' && (
          <ModuleCard
            onClick={() => router.push('/configuracoes')}
            icon="⚙️"
            title="Configurações"
            desc="Usuários e acesso ao sistema"
            accent="#4848A8"
            bg="#1a1a40"
          />
        )}
        {me?.role === 'admin' && (
          <ModuleCard
            onClick={() => router.push('/configuracoes/apis')}
            icon="🔌"
            title="APIs Públicas"
            desc="Documentação de rotas abertas"
            accent="#8B5CF6"
            bg="#2d1b4e"
          />
        )}
      </div>

      <button
        onClick={handleLogout}
        style={{ marginTop: 48, color: 'rgba(255,255,255,0.35)', fontSize: 12, background: 'none', border: 'none', cursor: 'pointer' }}
      >
        ⏏ Sair do sistema
      </button>
    </div>
  )
}

function ModuleCard({ onClick, icon, title, desc, accent, bg, image }: {
  onClick: () => void; icon?: string; title: string; desc: string; accent: string; bg: string; image?: string
}) {
  return (
    <button
      onClick={onClick}
      style={{
        width: 260, background: bg, border: `2px solid ${accent}40`, borderRadius: 16,
        padding: '28px 20px', textAlign: 'center', cursor: 'pointer',
        transition: 'transform 0.15s, border-color 0.15s, box-shadow 0.15s',
      }}
      onMouseEnter={(e) => {
        const el = e.currentTarget
        el.style.transform = 'translateY(-4px)'
        el.style.borderColor = accent
        el.style.boxShadow = `0 20px 40px -10px ${accent}50`
      }}
      onMouseLeave={(e) => {
        const el = e.currentTarget
        el.style.transform = 'translateY(0)'
        el.style.borderColor = `${accent}40`
        el.style.boxShadow = 'none'
      }}
    >
      {image ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={image} alt={title} style={{ width: 80, height: 80, marginBottom: 12, objectFit: 'contain' }} loading="lazy" />
      ) : (
        <div style={{ fontSize: 44, marginBottom: 12 }}>{icon}</div>
      )}
      <p style={{ color: accent, fontWeight: 700, fontSize: 17, marginBottom: 8 }}>{title}</p>
      <p style={{ color: 'rgba(255,255,255,0.55)', fontSize: 13, lineHeight: 1.5 }}>{desc}</p>
    </button>
  )
}

export default function WorkspacePage() {
  return (
    <Suspense fallback={<div style={{ minHeight: '100vh', backgroundColor: '#1F1F4D', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 16 }}><LoadingSpinner /></div>}>
      <WorkspacePageContent />
    </Suspense>
  )
}
