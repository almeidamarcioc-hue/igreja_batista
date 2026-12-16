'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import PageHeader from '@/components/PageHeader'
import LinkPaginaMembros from './LinkPaginaMembros'
import { inputCls } from './estilos'

interface NegocioResumo {
  id: number
  nome: string
  membro_nome: string
  categoria: string
  telefone: string
  email: string
  ativo: boolean
  tem_logo: boolean
  total_itens: number
}

export default function NegociosPage() {
  const [lista, setLista] = useState<NegocioResumo[]>([])
  const [loading, setLoading] = useState(true)
  const [busca, setBusca] = useState('')
  const [erro, setErro] = useState('')

  const carregar = useCallback(async () => {
    setLoading(true)
    const res = await fetch('/api/negocios/empresas')
    if (res.ok) { setLista(await res.json()); setErro('') }
    else setErro('Erro ao carregar as empresas.')
    setLoading(false)
  }, [])

  useEffect(() => { carregar() }, [carregar])

  const filtrada = useMemo(() => {
    const t = busca.trim().toLowerCase()
    if (!t) return lista
    return lista.filter(n => [n.nome, n.membro_nome, n.categoria].join(' ').toLowerCase().includes(t))
  }, [lista, busca])

  async function excluir(n: NegocioResumo) {
    if (!confirm(`Excluir "${n.nome}" com logo e produtos/serviços? Para tirar da página só por um tempo, prefira desmarcar "Ativo".`)) return
    const res = await fetch(`/api/negocios/empresas/${n.id}`, { method: 'DELETE' })
    if (!res.ok) { alert('Erro ao excluir.'); return }
    carregar()
  }

  return (
    <div className="text-gray-900">
      <PageHeader icon="🏪" title="Empresas e Serviços" subtitle="Negócios dos membros, divulgados na página pública para os irmãos" />
      <LinkPaginaMembros />

      <div className="flex flex-wrap items-center gap-3 mb-4">
        <input className={inputCls + ' !w-72'} placeholder="Buscar por nome, membro, categoria..." value={busca} onChange={e => setBusca(e.target.value)} />
        <Link href="/negocios/novo" className="ml-auto bg-[#002347] text-white px-4 py-2 rounded-lg text-sm font-semibold hover:opacity-90">
          + Nova Empresa / Serviço
        </Link>
      </div>

      {erro && <div className="mb-4 p-3 rounded-lg bg-red-50 text-red-700 text-sm">{erro}</div>}

      <div className="bg-white rounded-xl shadow-sm overflow-x-auto">
        {loading ? (
          <div className="p-6 text-center text-gray-600">Carregando...</div>
        ) : filtrada.length === 0 ? (
          <div className="p-6 text-center text-gray-600">{busca ? 'Nada encontrado.' : 'Nenhuma empresa cadastrada ainda.'}</div>
        ) : (
          <table className="w-full text-sm">
            <thead className="bg-gray-50 border-b">
              <tr>
                <th className="text-left p-3 font-medium text-gray-700">Empresa / Serviço</th>
                <th className="text-left p-3 font-medium text-gray-700">Membro</th>
                <th className="text-left p-3 font-medium text-gray-700">Categoria</th>
                <th className="text-center p-3 font-medium text-gray-700">Logo</th>
                <th className="text-center p-3 font-medium text-gray-700">Itens</th>
                <th className="text-center p-3 font-medium text-gray-700">Na página</th>
                <th className="text-right p-3 font-medium text-gray-700">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {filtrada.map(n => (
                <tr key={n.id} className={n.ativo ? '' : 'opacity-60'}>
                  <td className="p-3 font-medium">
                    <Link href={`/negocios/${n.id}`} className="hover:underline">{n.nome}</Link>
                  </td>
                  <td className="p-3">{n.membro_nome}</td>
                  <td className="p-3">{n.categoria}</td>
                  <td className="p-3 text-center">{n.tem_logo ? '✓' : <span className="text-gray-400">—</span>}</td>
                  <td className="p-3 text-center">{n.total_itens || <span className="text-amber-700" title="Sem produtos/serviços cadastrados">0</span>}</td>
                  <td className="p-3 text-center">
                    <span className={`px-2 py-0.5 rounded text-xs font-semibold ${n.ativo ? 'bg-green-100 text-green-800' : 'bg-gray-200 text-gray-600'}`}>
                      {n.ativo ? 'Visível' : 'Oculto'}
                    </span>
                  </td>
                  <td className="p-3 text-right whitespace-nowrap space-x-3">
                    <Link href={`/negocios/${n.id}`} className="text-blue-700 hover:underline font-medium">Editar</Link>
                    <button onClick={() => excluir(n)} className="text-red-600 hover:underline font-medium">Excluir</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  )
}
