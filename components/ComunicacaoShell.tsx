'use client'

import { useEffect, useState } from 'react'
import ModuloShell, { GrupoMenu, ItemMenu } from './ModuloShell'
import { PROCEDIMENTOS } from '@/lib/comunicacao/procedimentos'

// O menu depende de quem está logado: as áreas vêm do servidor (fonte única da
// regra de acesso). Operador só vê as áreas dele; coordenador também gerencia.
export default function ComunicacaoShell({ children }: { children: React.ReactNode }) {
  const [role, setRole] = useState<string | null>(null)
  const [areasPermitidas, setAreasPermitidas] = useState<string[]>([])
  const [areasGerenciaveis, setAreasGerenciaveis] = useState<string[]>([])
  const ehCoordenador = areasGerenciaveis.length > 0

  useEffect(() => {
    ;(async () => {
      try {
        const resp = await fetch('/api/auth/me')
        if (!resp.ok) return
        setRole((await resp.json()).role)

        const respAreas = await fetch('/api/comunicacao/areas-permitidas')
        if (respAreas.ok) {
          const { areas, areasGerenciaveis } = await respAreas.json()
          setAreasPermitidas(Array.isArray(areas) ? areas : [])
          setAreasGerenciaveis(Array.isArray(areasGerenciaveis) ? areasGerenciaveis : [])
        }
      } catch (err) {
        console.error('Erro ao carregar o menu da Comunicação:', err)
      }
    })()
  }, [])

  const principal: ItemMenu[] = [{ href: '/comunicacao', icon: '🏠', label: 'Dashboard' }]
  if (role === 'admin') principal.push({ href: '/comunicacao/coordenador', icon: '👁️', label: 'Visão Coordenador' })

  const areas: ItemMenu[] = []
  for (const area of PROCEDIMENTOS.areas.filter(a => areasPermitidas.includes(a.id))) {
    areas.push({ href: `/comunicacao/area-historico/${area.id}`, icon: area.icone, label: area.nome })
    if (areasGerenciaveis.includes(area.id)) {
      areas.push({ href: `/comunicacao/area/${area.id}?mode=gerenciar`, icon: '⚙️', label: 'Gerenciar Checklist', sub: true })
    }
  }

  const equipe: ItemMenu[] = []
  // Liderados não é por área; admin gerencia usuários em Configurações
  if (ehCoordenador && role !== 'admin') equipe.push({ href: '/comunicacao/liderados', icon: '👥', label: 'Gerenciar Liderados' })
  if (ehCoordenador) equipe.push({ href: '/comunicacao/como-usar', icon: '📖', label: 'Como Usar o Sistema' })

  const nav: GrupoMenu[] = [{ itens: principal }]
  if (areas.length) nav.push({ titulo: 'Áreas', itens: areas })
  if (equipe.length) nav.push({ titulo: 'Equipe', itens: equipe })

  return <ModuloShell titulo="Comunicação" icone="📡" accent="#FB7185" nav={nav}>{children}</ModuloShell>
}
