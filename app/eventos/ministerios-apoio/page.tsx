'use client'

import { useCallback, useEffect, useState } from 'react'
import Modal from '@/components/Modal'
import PageHeader from '@/components/PageHeader'

interface MinisterioApoio { id: number; nome: string; descricao: string; ativo: boolean; total_eventos: number }

const inputCls = 'w-full border border-gray-300 rounded-lg px-3 py-2 text-sm text-gray-900 bg-white focus:outline-none focus:border-indigo-400'
const labelCls = 'block text-xs font-medium text-gray-600 mb-1'

export default function MinisteriosApoioPage() {
  const [lista, setLista] = useState<MinisterioApoio[]>([])
  const [loading, setLoading] = useState(true)
  const [aviso, setAviso] = useState('')

  const [modalAberto, setModalAberto] = useState(false)
  const [editando, setEditando] = useState<MinisterioApoio | null>(null)
  const [form, setForm] = useState({ nome: '', descricao: '', ativo: true })
  const [salvando, setSalvando] = useState(false)
  const [erroForm, setErroForm] = useState('')

  const carregar = useCallback(async () => {
    setLoading(true)
    const res = await fetch('/api/eventos/ministerios-apoio?inativos=1')
    if (res.ok) setLista(await res.json())
    else setAviso('Erro ao carregar os ministérios de apoio.')
    setLoading(false)
  }, [])

  useEffect(() => { carregar() }, [carregar])

  function abrir(m: MinisterioApoio | null) {
    setEditando(m)
    setForm(m ? { nome: m.nome, descricao: m.descricao ?? '', ativo: m.ativo } : { nome: '', descricao: '', ativo: true })
    setErroForm('')
    setModalAberto(true)
  }

  async function salvar(ev: React.FormEvent) {
    ev.preventDefault()
    setSalvando(true)
    setErroForm('')
    try {
      const res = await fetch(editando ? `/api/eventos/ministerios-apoio/${editando.id}` : '/api/eventos/ministerios-apoio', {
        method: editando ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      })
      if (!res.ok) {
        throw new Error(res.status === 403
          ? 'Você não tem permissão para alterar ministérios de apoio.'
          : (await res.json().catch(() => null))?.error || 'Erro ao salvar.')
      }
      setModalAberto(false)
      setAviso('')
      carregar()
    } catch (e) {
      setErroForm((e as Error).message)
    } finally {
      setSalvando(false)
    }
  }

  async function excluir(m: MinisterioApoio) {
    const msg = m.total_eventos > 0
      ? `"${m.nome}" está em ${m.total_eventos} evento(s). Ele será desativado (some das opções de novos eventos, mas continua no histórico). Continuar?`
      : `Excluir "${m.nome}"?`
    if (!confirm(msg)) return
    const res = await fetch(`/api/eventos/ministerios-apoio/${m.id}`, { method: 'DELETE' })
    if (!res.ok) {
      setAviso(res.status === 403 ? 'Você não tem permissão para excluir ministérios de apoio.' : 'Erro ao excluir.')
      return
    }
    const { resultado } = await res.json()
    setAviso(resultado === 'desativado' ? `"${m.nome}" foi desativado porque já é usado em eventos.` : '')
    carregar()
  }

  return (
    <div className="text-gray-900">
      <PageHeader icon="🤝" title="Ministérios de Apoio" subtitle="Equipes que podem ser solicitadas para apoiar os eventos" />

      <div className="flex justify-end mb-4">
        <button onClick={() => abrir(null)} className="bg-[#002347] text-white px-4 py-2 rounded-lg text-sm font-semibold hover:opacity-90">
          + Novo Ministério de Apoio
        </button>
      </div>

      {aviso && <div className="mb-4 p-3 rounded-lg bg-amber-50 text-amber-800 text-sm">{aviso}</div>}

      <div className="bg-white rounded-xl shadow-sm overflow-x-auto">
        {loading ? (
          <div className="p-6 text-center text-gray-600">Carregando...</div>
        ) : lista.length === 0 ? (
          <div className="p-6 text-center text-gray-600">Nenhum ministério de apoio cadastrado.</div>
        ) : (
          <table className="w-full text-sm">
            <thead className="bg-gray-50 border-b">
              <tr>
                <th className="text-left p-3 font-medium text-gray-700">Nome</th>
                <th className="text-left p-3 font-medium text-gray-700">Descrição</th>
                <th className="text-center p-3 font-medium text-gray-700">Eventos</th>
                <th className="text-center p-3 font-medium text-gray-700">Status</th>
                <th className="text-right p-3 font-medium text-gray-700">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {lista.map(m => (
                <tr key={m.id} className={m.ativo ? '' : 'opacity-60'}>
                  <td className="p-3 font-medium">{m.nome}</td>
                  <td className="p-3 text-gray-600">{m.descricao || '-'}</td>
                  <td className="p-3 text-center">{m.total_eventos}</td>
                  <td className="p-3 text-center">
                    <span className={`px-2 py-0.5 rounded text-xs font-semibold ${m.ativo ? 'bg-green-100 text-green-800' : 'bg-gray-200 text-gray-600'}`}>
                      {m.ativo ? 'Ativo' : 'Inativo'}
                    </span>
                  </td>
                  <td className="p-3 text-right whitespace-nowrap space-x-3">
                    <button onClick={() => abrir(m)} className="text-blue-700 hover:underline font-medium">Editar</button>
                    {m.ativo && <button onClick={() => excluir(m)} className="text-red-600 hover:underline font-medium">Excluir</button>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      <Modal isOpen={modalAberto} onClose={() => setModalAberto(false)} title={editando ? 'Editar ministério de apoio' : 'Novo ministério de apoio'}>
        <form onSubmit={salvar} className="flex flex-col gap-3 text-gray-900">
          <div>
            <label className={labelCls}>Nome *</label>
            <input className={inputCls} value={form.nome} onChange={e => setForm({ ...form, nome: e.target.value })} required maxLength={100} placeholder="Ex.: Filmagem" />
          </div>
          <div>
            <label className={labelCls}>Descrição</label>
            <textarea className={inputCls} rows={2} value={form.descricao} onChange={e => setForm({ ...form, descricao: e.target.value })} maxLength={500} />
          </div>
          {editando && (
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={form.ativo} onChange={e => setForm({ ...form, ativo: e.target.checked })} />
              Ativo (aparece como opção nos eventos)
            </label>
          )}
          {erroForm && <div className="p-3 rounded-lg bg-red-50 text-red-700 text-sm">{erroForm}</div>}
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setModalAberto(false)} className="px-4 py-2 rounded-lg text-sm text-gray-700 hover:bg-gray-100">Cancelar</button>
            <button type="submit" disabled={salvando} className="px-4 py-2 rounded-lg text-sm font-semibold bg-[#002347] text-white disabled:opacity-60">
              {salvando ? 'Salvando...' : 'Salvar'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  )
}
