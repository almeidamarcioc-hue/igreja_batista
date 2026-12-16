'use client'

import { useEffect, useMemo, useState } from 'react'
import Modal from '@/components/Modal'
import { formatarDataBR } from '@/lib/datas'
import { linkTelefone, linkWhatsApp, TIPO_LABEL, MODALIDADE_LABEL } from '@/lib/contato'

interface Item { tipo: 'produto' | 'servico'; nome: string; descricao: string; preco: string }
interface Negocio {
  id: number
  nome: string
  membro_nome: string
  categoria: string
  historico: string
  telefone: string
  email: string
  instagram: string
  site: string
  cidade: string
  logo_versao: number | null
  itens: Item[]
}
interface Vaga {
  id: number
  titulo: string
  empresa: string
  descricao: string
  requisitos: string
  tipo: string
  modalidade: string
  local: string
  salario: string
  contato_nome: string
  contato_telefone: string
  contato_email: string
  como_candidatar: string
  data_expiracao: string
}

type Aba = 'negocios' | 'vagas'

/** Minúsculas e sem acento, para "confeitaria" achar "Confeitária". */
function normalizar(t: string): string {
  return (t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
}

function Logo({ n, tamanho }: { n: Negocio; tamanho: number }) {
  const estilo = { width: tamanho, height: tamanho }
  if (n.logo_versao) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img src={`/api/conecta/logo/${n.id}?v=${n.logo_versao}`} alt={`Logo ${n.nome}`} style={estilo}
        className="rounded-xl object-contain bg-white border border-gray-100 shrink-0" loading="lazy" />
    )
  }
  const iniciais = n.nome.split(/\s+/).filter(Boolean).slice(0, 2).map(p => p[0]).join('').toUpperCase()
  return (
    <div style={estilo} className="rounded-xl bg-[#002347] text-[#C5A059] font-bold flex items-center justify-center shrink-0 text-lg">
      {iniciais}
    </div>
  )
}

function BotoesContato({ telefone, email, instagram, site }: { telefone?: string; email?: string; instagram?: string; site?: string }) {
  const wa = telefone ? linkWhatsApp(telefone) : null
  const btn = 'px-3 py-2 rounded-lg text-sm font-semibold inline-flex items-center gap-1'
  return (
    <div className="flex flex-wrap gap-2">
      {wa && <a href={wa} target="_blank" rel="noopener noreferrer" className={`${btn} bg-green-600 text-white`}>WhatsApp</a>}
      {telefone && <a href={linkTelefone(telefone)} className={`${btn} bg-gray-100 text-gray-800`}>📞 {telefone}</a>}
      {email && <a href={`mailto:${email}`} className={`${btn} bg-gray-100 text-gray-800`}>✉️ E-mail</a>}
      {instagram && <a href={`https://instagram.com/${instagram}`} target="_blank" rel="noopener noreferrer" className={`${btn} bg-pink-50 text-pink-700`}>Instagram</a>}
      {site && <a href={site} target="_blank" rel="noopener noreferrer" className={`${btn} bg-blue-50 text-blue-700`}>🌐 Site</a>}
    </div>
  )
}

export default function ConectaPage() {
  const [negocios, setNegocios] = useState<Negocio[]>([])
  const [vagas, setVagas] = useState<Vaga[]>([])
  const [carregando, setCarregando] = useState(true)
  const [erro, setErro] = useState('')
  const [aba, setAba] = useState<Aba>('negocios')
  const [busca, setBusca] = useState('')
  const [categoria, setCategoria] = useState('')
  const [negocioAberto, setNegocioAberto] = useState<Negocio | null>(null)
  const [vagaAberta, setVagaAberta] = useState<Vaga | null>(null)

  useEffect(() => {
    fetch('/api/conecta')
      .then(r => { if (!r.ok) throw new Error(); return r.json() })
      .then(d => { setNegocios(d.negocios); setVagas(d.vagas) })
      .catch(() => setErro('Não foi possível carregar agora. Tente novamente em instantes.'))
      .finally(() => setCarregando(false))
  }, [])

  const categorias = useMemo(
    () => Array.from(new Set(negocios.map(n => n.categoria))).sort((a, b) => a.localeCompare(b, 'pt-BR')),
    [negocios],
  )

  const negociosFiltrados = useMemo(() => {
    const t = normalizar(busca.trim())
    return negocios.filter(n => {
      if (categoria && n.categoria !== categoria) return false
      if (!t) return true
      const alvo = [n.nome, n.membro_nome, n.categoria, n.cidade, n.historico, ...n.itens.flatMap(i => [i.nome, i.descricao])].join(' ')
      return normalizar(alvo).includes(t)
    })
  }, [negocios, busca, categoria])

  const vagasFiltradas = useMemo(() => {
    const t = normalizar(busca.trim())
    if (!t) return vagas
    return vagas.filter(v => normalizar([v.titulo, v.empresa, v.local, v.descricao, v.requisitos].join(' ')).includes(t))
  }, [vagas, busca])

  return (
    <div className="min-h-screen text-gray-900" style={{ backgroundColor: '#f0f2f5', colorScheme: 'light' }}>
      <header style={{ background: 'linear-gradient(135deg, #002347 0%, #1F1F4D 100%)' }} className="px-4 pt-8 pb-16 text-center">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/ibtm-logo.png" alt="IBTM" className="mx-auto h-14 object-contain mb-3" />
        <h1 className="text-2xl font-bold text-white">Conecta IBTM</h1>
        <p className="text-sm text-white/70 mt-1 max-w-md mx-auto">
          Encontre empresas, serviços e vagas de emprego entre os irmãos da nossa igreja.
        </p>
      </header>

      <main className="max-w-5xl mx-auto px-4 -mt-10 pb-12">
        <div className="bg-white rounded-xl shadow-md p-3 flex flex-col gap-3">
          <div className="grid grid-cols-2 gap-2">
            {(['negocios', 'vagas'] as Aba[]).map(a => (
              <button key={a} onClick={() => setAba(a)}
                className={`py-2.5 rounded-lg text-sm font-semibold ${aba === a ? 'bg-[#002347] text-white' : 'bg-gray-100 text-gray-700'}`}>
                {a === 'negocios' ? `🏪 Empresas e Serviços (${negocios.length})` : `💼 Vagas (${vagas.length})`}
              </button>
            ))}
          </div>
          <input
            type="search"
            value={busca}
            onChange={e => setBusca(e.target.value)}
            placeholder={aba === 'negocios' ? 'O que você procura? Ex.: bolo, eletricista, advogado' : 'Buscar vaga, empresa ou cidade'}
            className="w-full border border-gray-300 rounded-lg px-4 py-3 text-base text-gray-900 bg-white focus:outline-none focus:border-[#C5A059]"
          />
          {aba === 'negocios' && categorias.length > 1 && (
            <div className="flex gap-2 overflow-x-auto pb-1">
              {['', ...categorias].map(c => (
                <button key={c || 'todas'} onClick={() => setCategoria(c)}
                  className={`px-3 py-1.5 rounded-full text-xs font-medium whitespace-nowrap border ${categoria === c ? 'bg-[#C5A059] border-[#C5A059] text-white' : 'bg-white border-gray-300 text-gray-700'}`}>
                  {c || 'Todas'}
                </button>
              ))}
            </div>
          )}
        </div>

        {erro && <div className="mt-4 p-3 rounded-lg bg-red-50 text-red-700 text-sm">{erro}</div>}

        {carregando ? (
          <p className="text-center text-gray-600 mt-8">Carregando...</p>
        ) : aba === 'negocios' ? (
          negociosFiltrados.length === 0 ? (
            <p className="text-center text-gray-600 mt-8">
              {negocios.length === 0 ? 'Ainda não há empresas cadastradas.' : 'Nada encontrado. Tente outra palavra.'}
            </p>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 mt-4">
              {negociosFiltrados.map(n => (
                <button key={n.id} onClick={() => setNegocioAberto(n)} className="text-left bg-white rounded-xl shadow-sm p-4 flex flex-col gap-3 hover:shadow-md transition-shadow">
                  <div className="flex gap-3 items-center">
                    <Logo n={n} tamanho={56} />
                    <div className="min-w-0">
                      <p className="font-bold text-[#002347] leading-tight">{n.nome}</p>
                      <p className="text-xs text-[#9a7a35] font-medium">{n.categoria}</p>
                      <p className="text-xs text-gray-500">por {n.membro_nome}{n.cidade ? ` · ${n.cidade}` : ''}</p>
                    </div>
                  </div>
                  {n.historico && <p className="text-sm text-gray-600 line-clamp-2">{n.historico}</p>}
                  {n.itens.length > 0 && (
                    <div className="flex flex-wrap gap-1">
                      {n.itens.slice(0, 4).map((i, idx) => (
                        <span key={idx} className="px-2 py-0.5 rounded-full bg-gray-100 text-gray-700 text-xs">{i.nome}</span>
                      ))}
                      {n.itens.length > 4 && <span className="px-2 py-0.5 text-xs text-gray-500">+{n.itens.length - 4}</span>}
                    </div>
                  )}
                  <span className="text-sm font-semibold text-blue-700 mt-auto">Ver detalhes e contato →</span>
                </button>
              ))}
            </div>
          )
        ) : vagasFiltradas.length === 0 ? (
          <p className="text-center text-gray-600 mt-8">
            {vagas.length === 0 ? 'Nenhuma vaga aberta no momento.' : 'Nenhuma vaga encontrada.'}
          </p>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 mt-4">
            {vagasFiltradas.map(v => (
              <button key={v.id} onClick={() => setVagaAberta(v)} className="text-left bg-white rounded-xl shadow-sm p-4 flex flex-col gap-2 border-l-4 border-[#C5A059] hover:shadow-md transition-shadow">
                <p className="font-bold text-[#002347]">{v.titulo}</p>
                <p className="text-sm text-gray-700">{v.empresa}</p>
                <div className="flex flex-wrap gap-1 text-xs">
                  <span className="px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-800">{TIPO_LABEL[v.tipo] ?? v.tipo}</span>
                  <span className="px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-800">{MODALIDADE_LABEL[v.modalidade] ?? v.modalidade}</span>
                  {v.local && <span className="px-2 py-0.5 rounded-full bg-gray-100 text-gray-700">📍 {v.local}</span>}
                </div>
                {v.salario && <p className="text-sm text-gray-700">💰 {v.salario}</p>}
                <p className="text-xs text-gray-500 mt-auto">Inscrições até {formatarDataBR(v.data_expiracao)}</p>
              </button>
            ))}
          </div>
        )}

        <p className="text-center text-xs text-gray-500 mt-10">
          Quer divulgar seu negócio ou uma vaga? Fale com a secretaria da igreja.
        </p>
      </main>

      <Modal isOpen={!!negocioAberto} onClose={() => setNegocioAberto(null)} title={negocioAberto?.nome ?? ''}>
        {negocioAberto && (
          <div className="flex flex-col gap-4 text-gray-900">
            <div className="flex gap-4 items-center">
              <Logo n={negocioAberto} tamanho={88} />
              <div>
                <p className="text-sm font-medium text-[#9a7a35]">{negocioAberto.categoria}</p>
                <p className="text-sm text-gray-700">Responsável: <strong>{negocioAberto.membro_nome}</strong></p>
                {negocioAberto.cidade && <p className="text-sm text-gray-500">📍 {negocioAberto.cidade}</p>}
              </div>
            </div>
            {negocioAberto.historico && (
              <div>
                <p className="text-xs font-semibold text-gray-500 uppercase mb-1">Nossa história</p>
                <p className="text-sm text-gray-700 whitespace-pre-line">{negocioAberto.historico}</p>
              </div>
            )}
            {negocioAberto.itens.length > 0 && (
              <div>
                <p className="text-xs font-semibold text-gray-500 uppercase mb-1">Produtos e serviços</p>
                <ul className="divide-y divide-gray-100 border border-gray-100 rounded-lg">
                  {negocioAberto.itens.map((i, idx) => (
                    <li key={idx} className="p-3 flex justify-between gap-3">
                      <div>
                        <p className="text-sm font-medium">{i.nome} <span className="text-xs text-gray-400 font-normal">· {i.tipo === 'servico' ? 'Serviço' : 'Produto'}</span></p>
                        {i.descricao && <p className="text-xs text-gray-600">{i.descricao}</p>}
                      </div>
                      {i.preco && <p className="text-sm font-semibold text-gray-800 whitespace-nowrap">{i.preco}</p>}
                    </li>
                  ))}
                </ul>
              </div>
            )}
            <BotoesContato telefone={negocioAberto.telefone} email={negocioAberto.email} instagram={negocioAberto.instagram} site={negocioAberto.site} />
          </div>
        )}
      </Modal>

      <Modal isOpen={!!vagaAberta} onClose={() => setVagaAberta(null)} title={vagaAberta?.titulo ?? ''}>
        {vagaAberta && (
          <div className="flex flex-col gap-4 text-gray-900">
            <div className="text-sm text-gray-700">
              <p><strong>{vagaAberta.empresa}</strong></p>
              <p>{TIPO_LABEL[vagaAberta.tipo] ?? vagaAberta.tipo} · {MODALIDADE_LABEL[vagaAberta.modalidade] ?? vagaAberta.modalidade}{vagaAberta.local ? ` · ${vagaAberta.local}` : ''}</p>
              {vagaAberta.salario && <p>💰 {vagaAberta.salario}</p>}
              <p className="text-xs text-gray-500 mt-1">Inscrições até {formatarDataBR(vagaAberta.data_expiracao)}</p>
            </div>
            {vagaAberta.descricao && (
              <div>
                <p className="text-xs font-semibold text-gray-500 uppercase mb-1">Descrição</p>
                <p className="text-sm text-gray-700 whitespace-pre-line">{vagaAberta.descricao}</p>
              </div>
            )}
            {vagaAberta.requisitos && (
              <div>
                <p className="text-xs font-semibold text-gray-500 uppercase mb-1">Requisitos</p>
                <p className="text-sm text-gray-700 whitespace-pre-line">{vagaAberta.requisitos}</p>
              </div>
            )}
            <div>
              <p className="text-xs font-semibold text-gray-500 uppercase mb-1">Como se candidatar</p>
              {vagaAberta.como_candidatar && <p className="text-sm text-gray-700 mb-2">{vagaAberta.como_candidatar}</p>}
              <p className="text-sm text-gray-700 mb-2">Contato: <strong>{vagaAberta.contato_nome}</strong></p>
              <BotoesContato telefone={vagaAberta.contato_telefone} email={vagaAberta.contato_email} />
            </div>
          </div>
        )}
      </Modal>
    </div>
  )
}
