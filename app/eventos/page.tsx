'use client'

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import Modal from '@/components/Modal'
import PageHeader from '@/components/PageHeader'
import { formatarDataBR } from '@/lib/datas'

type Status = 'planejado' | 'confirmado' | 'cancelado'
type Periodo = 'proximos' | 'passados' | 'todos'

interface Apoio { ministerio_apoio_id: number; nome: string; observacao: string }
interface Evento {
  id: number
  nome: string
  descricao: string
  data_inicio: string
  data_fim: string | null
  hora_inicio: string
  hora_fim: string
  local: string
  responsavel_nome: string
  responsavel_telefone: string
  status: Status
  observacoes: string
  apoios: Apoio[]
}
interface MinisterioApoio { id: number; nome: string; descricao: string; ativo: boolean }

const STATUS_INFO: Record<Status, { label: string; cls: string }> = {
  planejado: { label: 'Planejado', cls: 'bg-amber-100 text-amber-800' },
  confirmado: { label: 'Confirmado', cls: 'bg-green-100 text-green-800' },
  cancelado: { label: 'Cancelado', cls: 'bg-gray-200 text-gray-600' },
}

const formVazio = {
  nome: '', descricao: '', data_inicio: '', data_fim: '', hora_inicio: '', hora_fim: '',
  local: '', responsavel_nome: '', responsavel_telefone: '', status: 'planejado' as Status, observacoes: '',
}

const inputCls = 'w-full border border-gray-300 rounded-lg px-3 py-2 text-sm text-gray-900 bg-white focus:outline-none focus:border-indigo-400'
const labelCls = 'block text-xs font-medium text-gray-600 mb-1'

function descreverData(e: Evento): string {
  const ini = formatarDataBR(e.data_inicio, { weekday: 'short', day: '2-digit', month: '2-digit', year: 'numeric' })
  const fim = e.data_fim ? ` até ${formatarDataBR(e.data_fim, { weekday: 'short', day: '2-digit', month: '2-digit' })}` : ''
  const hora = e.hora_inicio ? ` · ${e.hora_inicio}${e.hora_fim ? `–${e.hora_fim}` : ''}` : ''
  return ini + fim + hora
}

export default function EventosPage() {
  const [eventos, setEventos] = useState<Evento[]>([])
  const [ministerios, setMinisterios] = useState<MinisterioApoio[]>([])
  const [periodo, setPeriodo] = useState<Periodo>('proximos')
  const [filtroApoio, setFiltroApoio] = useState('')
  const [loading, setLoading] = useState(true)
  const [erroLista, setErroLista] = useState('')

  const [modalAberto, setModalAberto] = useState(false)
  const [editandoId, setEditandoId] = useState<number | null>(null)
  const [form, setForm] = useState(formVazio)
  // ministerio_apoio_id -> observação; presença na chave = selecionado
  const [apoiosSel, setApoiosSel] = useState<Record<number, string>>({})
  const [salvando, setSalvando] = useState(false)
  const [erroForm, setErroForm] = useState('')

  const carregarEventos = useCallback(async () => {
    setLoading(true)
    setErroLista('')
    try {
      const qs = new URLSearchParams({ periodo })
      if (filtroApoio) qs.set('ministerio_apoio_id', filtroApoio)
      const res = await fetch(`/api/eventos?${qs}`)
      if (!res.ok) throw new Error((await res.json().catch(() => null))?.error || 'Erro ao carregar eventos')
      setEventos(await res.json())
    } catch (e) {
      setErroLista((e as Error).message)
    } finally {
      setLoading(false)
    }
  }, [periodo, filtroApoio])

  const carregarMinisterios = useCallback(async () => {
    // Inclui inativos para exibir os que já estão em eventos antigos
    const res = await fetch('/api/eventos/ministerios-apoio?inativos=1')
    if (res.ok) setMinisterios(await res.json())
  }, [])

  useEffect(() => { carregarEventos() }, [carregarEventos])
  useEffect(() => { carregarMinisterios() }, [carregarMinisterios])

  function abrirNovo() {
    setEditandoId(null)
    setForm(formVazio)
    setApoiosSel({})
    setErroForm('')
    setModalAberto(true)
    carregarMinisterios()
  }

  function abrirEdicao(e: Evento) {
    setEditandoId(e.id)
    setForm({
      nome: e.nome, descricao: e.descricao ?? '', data_inicio: e.data_inicio, data_fim: e.data_fim ?? '',
      hora_inicio: e.hora_inicio ?? '', hora_fim: e.hora_fim ?? '', local: e.local ?? '',
      responsavel_nome: e.responsavel_nome, responsavel_telefone: e.responsavel_telefone ?? '',
      status: e.status, observacoes: e.observacoes ?? '',
    })
    setApoiosSel(Object.fromEntries(e.apoios.map(a => [a.ministerio_apoio_id, a.observacao ?? ''])))
    setErroForm('')
    setModalAberto(true)
    carregarMinisterios()
  }

  function alternarApoio(id: number) {
    setApoiosSel(prev => {
      const novo = { ...prev }
      if (id in novo) delete novo[id]
      else novo[id] = ''
      return novo
    })
  }

  async function salvar(ev: React.FormEvent) {
    ev.preventDefault()
    setSalvando(true)
    setErroForm('')
    try {
      const body = {
        ...form,
        apoios: Object.entries(apoiosSel).map(([id, observacao]) => ({ ministerio_apoio_id: Number(id), observacao })),
      }
      const res = await fetch(editandoId ? `/api/eventos/${editandoId}` : '/api/eventos', {
        method: editandoId ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      if (!res.ok) {
        const msg = res.status === 403
          ? 'Você não tem permissão para salvar eventos.'
          : (await res.json().catch(() => null))?.error || 'Erro ao salvar o evento.'
        throw new Error(msg)
      }
      setModalAberto(false)
      carregarEventos()
    } catch (e) {
      setErroForm((e as Error).message)
    } finally {
      setSalvando(false)
    }
  }

  async function excluir(e: Evento) {
    if (!confirm(`Excluir o evento "${e.nome}"? Esta ação não pode ser desfeita.\n\nSe ele só foi adiado ou não vai acontecer, prefira mudar o status para "Cancelado".`)) return
    const res = await fetch(`/api/eventos/${e.id}`, { method: 'DELETE' })
    if (!res.ok) {
      alert(res.status === 403 ? 'Você não tem permissão para excluir eventos.' : 'Erro ao excluir o evento.')
      return
    }
    carregarEventos()
  }

  // No formulário: ativos sempre; inativos só se já marcados neste evento
  const ministeriosDoForm = ministerios.filter(m => m.ativo || m.id in apoiosSel)

  return (
    <div className="text-gray-900">
      <PageHeader icon="📅" title="Eventos" subtitle="Agenda de eventos da igreja, responsáveis e ministérios de apoio" />

      <div className="flex flex-wrap items-center gap-3 mb-4">
        <div className="flex rounded-lg overflow-hidden border border-gray-300 bg-white">
          {(['proximos', 'passados', 'todos'] as Periodo[]).map(p => (
            <button
              key={p}
              onClick={() => setPeriodo(p)}
              className={`px-4 py-2 text-sm font-medium ${periodo === p ? 'bg-[#002347] text-white' : 'text-gray-700 hover:bg-gray-50'}`}
            >
              {p === 'proximos' ? 'Próximos' : p === 'passados' ? 'Passados' : 'Todos'}
            </button>
          ))}
        </div>

        <select value={filtroApoio} onChange={e => setFiltroApoio(e.target.value)} className="border border-gray-300 rounded-lg px-3 py-2 text-sm bg-white text-gray-900">
          <option value="">Todos os ministérios de apoio</option>
          {ministerios.map(m => (
            <option key={m.id} value={m.id}>{m.nome}{m.ativo ? '' : ' (inativo)'}</option>
          ))}
        </select>

        <button onClick={abrirNovo} className="ml-auto bg-[#002347] text-white px-4 py-2 rounded-lg text-sm font-semibold hover:opacity-90">
          + Novo Evento
        </button>
      </div>

      {erroLista && <div className="mb-4 p-3 rounded-lg bg-red-50 text-red-700 text-sm">{erroLista}</div>}

      {loading ? (
        <div className="p-6 text-center text-gray-600">Carregando...</div>
      ) : eventos.length === 0 ? (
        <div className="p-8 text-center text-gray-600 bg-white rounded-xl shadow-sm">
          Nenhum evento {periodo === 'proximos' ? 'agendado' : periodo === 'passados' ? 'passado' : 'cadastrado'}
          {filtroApoio ? ' com esse ministério de apoio' : ''}.
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {eventos.map(e => (
            <div key={e.id} className={`bg-white rounded-xl shadow-sm p-5 flex flex-col gap-3 border-l-4 ${e.status === 'cancelado' ? 'border-gray-300 opacity-70' : 'border-[#C5A059]'}`}>
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className={`text-lg font-bold text-[#002347] ${e.status === 'cancelado' ? 'line-through' : ''}`}>{e.nome}</h3>
                  <p className="text-sm text-gray-600 capitalize">{descreverData(e)}</p>
                </div>
                <span className={`px-2 py-0.5 rounded text-xs font-semibold whitespace-nowrap ${STATUS_INFO[e.status].cls}`}>
                  {STATUS_INFO[e.status].label}
                </span>
              </div>

              {e.local && <p className="text-sm text-gray-700">📍 {e.local}</p>}

              <p className="text-sm text-gray-700">
                👤 <strong>{e.responsavel_nome}</strong>
                {e.responsavel_telefone && (
                  <> · <a href={`tel:${e.responsavel_telefone.replace(/\D/g, '')}`} className="text-blue-700 hover:underline">{e.responsavel_telefone}</a></>
                )}
              </p>

              {e.descricao && <p className="text-sm text-gray-600 whitespace-pre-line">{e.descricao}</p>}

              <div>
                <p className="text-xs font-semibold text-gray-500 uppercase mb-1">Apoio necessário</p>
                {e.apoios.length === 0 ? (
                  <p className="text-sm text-gray-400">Nenhum ministério de apoio</p>
                ) : (
                  <ul className="flex flex-col gap-1">
                    {e.apoios.map(a => (
                      <li key={a.ministerio_apoio_id} className="text-sm">
                        <span className="inline-block px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-800 text-xs font-medium">{a.nome}</span>
                        {a.observacao && <span className="text-gray-600"> — {a.observacao}</span>}
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              {e.observacoes && <p className="text-xs text-gray-500 whitespace-pre-line">📝 {e.observacoes}</p>}

              <div className="flex gap-4 pt-2 mt-auto border-t border-gray-100">
                <button onClick={() => abrirEdicao(e)} className="text-sm font-medium text-blue-700 hover:underline">Editar</button>
                <button onClick={() => excluir(e)} className="text-sm font-medium text-red-600 hover:underline">Excluir</button>
              </div>
            </div>
          ))}
        </div>
      )}

      <Modal isOpen={modalAberto} onClose={() => setModalAberto(false)} title={editandoId ? 'Editar evento' : 'Novo evento'}>
        <form onSubmit={salvar} className="flex flex-col gap-3 text-gray-900">
          <div>
            <label className={labelCls}>Nome do evento *</label>
            <input className={inputCls} value={form.nome} onChange={e => setForm({ ...form, nome: e.target.value })} required maxLength={200} />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={labelCls}>Data de início *</label>
              <input type="date" className={inputCls} value={form.data_inicio} onChange={e => setForm({ ...form, data_inicio: e.target.value })} required />
            </div>
            <div>
              <label className={labelCls}>Data de término</label>
              <input type="date" className={inputCls} value={form.data_fim} min={form.data_inicio || undefined} onChange={e => setForm({ ...form, data_fim: e.target.value })} />
            </div>
            <div>
              <label className={labelCls}>Hora de início</label>
              <input type="time" className={inputCls} value={form.hora_inicio} onChange={e => setForm({ ...form, hora_inicio: e.target.value })} />
            </div>
            <div>
              <label className={labelCls}>Hora de término</label>
              <input type="time" className={inputCls} value={form.hora_fim} onChange={e => setForm({ ...form, hora_fim: e.target.value })} />
            </div>
          </div>
          <p className="text-xs text-gray-500 -mt-1">Deixe a data de término vazia para eventos de um dia só.</p>

          <div>
            <label className={labelCls}>Local</label>
            <input className={inputCls} value={form.local} onChange={e => setForm({ ...form, local: e.target.value })} maxLength={200} placeholder="Ex.: Templo principal" />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={labelCls}>Responsável *</label>
              <input className={inputCls} value={form.responsavel_nome} onChange={e => setForm({ ...form, responsavel_nome: e.target.value })} required maxLength={150} />
            </div>
            <div>
              <label className={labelCls}>Telefone do responsável</label>
              <input type="tel" className={inputCls} value={form.responsavel_telefone} onChange={e => setForm({ ...form, responsavel_telefone: e.target.value })} maxLength={20} placeholder="(00) 00000-0000" />
            </div>
          </div>

          <div>
            <label className={labelCls}>Status</label>
            <select className={inputCls} value={form.status} onChange={e => setForm({ ...form, status: e.target.value as Status })}>
              <option value="planejado">Planejado</option>
              <option value="confirmado">Confirmado</option>
              <option value="cancelado">Cancelado</option>
            </select>
          </div>

          <div>
            <label className={labelCls}>Descrição</label>
            <textarea className={inputCls} rows={2} value={form.descricao} onChange={e => setForm({ ...form, descricao: e.target.value })} />
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label className={labelCls + ' mb-0'}>Ministérios de apoio</label>
              <Link href="/eventos/ministerios-apoio" className="text-xs text-blue-700 hover:underline">Cadastrar ministérios</Link>
            </div>
            {ministeriosDoForm.length === 0 ? (
              <p className="text-sm text-gray-500">Nenhum ministério de apoio cadastrado.</p>
            ) : (
              <div className="flex flex-col gap-1.5 border border-gray-200 rounded-lg p-3">
                {ministeriosDoForm.map(m => {
                  const marcado = m.id in apoiosSel
                  return (
                    <div key={m.id}>
                      <label className="flex items-center gap-2 text-sm cursor-pointer">
                        <input type="checkbox" checked={marcado} onChange={() => alternarApoio(m.id)} />
                        <span>{m.nome}{m.ativo ? '' : ' (inativo)'}</span>
                      </label>
                      {marcado && (
                        <input
                          className={inputCls + ' mt-1 ml-6 !w-[calc(100%-1.5rem)]'}
                          value={apoiosSel[m.id]}
                          onChange={e => setApoiosSel({ ...apoiosSel, [m.id]: e.target.value })}
                          placeholder="O que precisa? (opcional) Ex.: 2 câmeras, telão lateral"
                          maxLength={500}
                        />
                      )}
                    </div>
                  )
                })}
              </div>
            )}
          </div>

          <div>
            <label className={labelCls}>Observações</label>
            <textarea className={inputCls} rows={2} value={form.observacoes} onChange={e => setForm({ ...form, observacoes: e.target.value })} />
          </div>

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
