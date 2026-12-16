'use client'

import { useCallback, useEffect, useState } from 'react'
import Modal from '@/components/Modal'
import PageHeader from '@/components/PageHeader'
import LinkPaginaMembros from '../LinkPaginaMembros'
import { inputCls, labelCls } from '../estilos'
import { formatarDataBR } from '@/lib/datas'
import { TIPO_LABEL, MODALIDADE_LABEL } from '@/lib/contato'

type Tipo = 'clt' | 'pj' | 'estagio' | 'temporario' | 'freelancer' | 'outro'
type Modalidade = 'presencial' | 'remoto' | 'hibrido'

interface Vaga {
  id: number
  titulo: string
  empresa: string
  descricao: string
  requisitos: string
  tipo: Tipo
  modalidade: Modalidade
  local: string
  salario: string
  contato_nome: string
  contato_telefone: string
  contato_email: string
  como_candidatar: string
  data_expiracao: string
  autorizacao_divulgacao: boolean
  ativo: boolean
  expirada: boolean
}

type Form = Omit<Vaga, 'id' | 'expirada'>


function daquiDias(dias: number): string {
  const d = new Date()
  d.setDate(d.getDate() + dias)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

const formVazio = (): Form => ({
  titulo: '', empresa: '', descricao: '', requisitos: '', tipo: 'clt', modalidade: 'presencial', local: '', salario: '',
  contato_nome: '', contato_telefone: '', contato_email: '', como_candidatar: '', data_expiracao: daquiDias(30),
  autorizacao_divulgacao: false, ativo: true,
})

function situacao(v: Vaga): { label: string; cls: string } {
  if (!v.ativo) return { label: 'Oculta', cls: 'bg-gray-200 text-gray-600' }
  if (v.expirada) return { label: 'Expirada', cls: 'bg-red-100 text-red-700' }
  return { label: 'Visível', cls: 'bg-green-100 text-green-800' }
}

export default function VagasPage() {
  const [lista, setLista] = useState<Vaga[]>([])
  const [loading, setLoading] = useState(true)
  const [erroLista, setErroLista] = useState('')

  const [modalAberto, setModalAberto] = useState(false)
  const [editandoId, setEditandoId] = useState<number | null>(null)
  const [form, setForm] = useState<Form>(formVazio)
  const [salvando, setSalvando] = useState(false)
  const [erroForm, setErroForm] = useState('')

  const carregar = useCallback(async () => {
    setLoading(true)
    const res = await fetch('/api/negocios/vagas')
    if (res.ok) { setLista(await res.json()); setErroLista('') }
    else setErroLista('Erro ao carregar as vagas.')
    setLoading(false)
  }, [])

  useEffect(() => { carregar() }, [carregar])

  function abrir(v: Vaga | null) {
    setEditandoId(v?.id ?? null)
    if (v) {
      const { id: _id, expirada: _exp, ...resto } = v
      setForm(resto)
    } else {
      setForm(formVazio())
    }
    setErroForm('')
    setModalAberto(true)
  }

  async function salvar(ev: React.FormEvent) {
    ev.preventDefault()
    setSalvando(true)
    setErroForm('')
    try {
      const res = await fetch(editandoId ? `/api/negocios/vagas/${editandoId}` : '/api/negocios/vagas', {
        method: editandoId ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      })
      if (!res.ok) throw new Error((await res.json().catch(() => null))?.error || 'Erro ao salvar.')
      setModalAberto(false)
      carregar()
    } catch (e) {
      setErroForm((e as Error).message)
    } finally {
      setSalvando(false)
    }
  }

  async function excluir(v: Vaga) {
    if (!confirm(`Excluir a vaga "${v.titulo}"?`)) return
    const res = await fetch(`/api/negocios/vagas/${v.id}`, { method: 'DELETE' })
    if (!res.ok) { alert('Erro ao excluir.'); return }
    carregar()
  }

  const set = <K extends keyof Form>(k: K, val: Form[K]) => setForm(f => ({ ...f, [k]: val }))

  return (
    <div className="text-gray-900">
      <PageHeader icon="💼" title="Vagas de Emprego" subtitle="Oportunidades divulgadas para os irmãos. Saem da página sozinhas ao expirar." />
      <LinkPaginaMembros />

      <div className="flex justify-end mb-4">
        <button onClick={() => abrir(null)} className="bg-[#002347] text-white px-4 py-2 rounded-lg text-sm font-semibold hover:opacity-90">
          + Nova Vaga
        </button>
      </div>

      {erroLista && <div className="mb-4 p-3 rounded-lg bg-red-50 text-red-700 text-sm">{erroLista}</div>}

      <div className="bg-white rounded-xl shadow-sm overflow-x-auto">
        {loading ? (
          <div className="p-6 text-center text-gray-600">Carregando...</div>
        ) : lista.length === 0 ? (
          <div className="p-6 text-center text-gray-600">Nenhuma vaga cadastrada ainda.</div>
        ) : (
          <table className="w-full text-sm">
            <thead className="bg-gray-50 border-b">
              <tr>
                <th className="text-left p-3 font-medium text-gray-700">Vaga</th>
                <th className="text-left p-3 font-medium text-gray-700">Empresa</th>
                <th className="text-left p-3 font-medium text-gray-700">Tipo</th>
                <th className="text-left p-3 font-medium text-gray-700">Divulgar até</th>
                <th className="text-center p-3 font-medium text-gray-700">Na página</th>
                <th className="text-right p-3 font-medium text-gray-700">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {lista.map(v => {
                const s = situacao(v)
                return (
                  <tr key={v.id} className={s.label === 'Visível' ? '' : 'opacity-70'}>
                    <td className="p-3 font-medium">{v.titulo}</td>
                    <td className="p-3">{v.empresa}</td>
                    <td className="p-3">{TIPO_LABEL[v.tipo]} · {MODALIDADE_LABEL[v.modalidade]}</td>
                    <td className="p-3">{formatarDataBR(v.data_expiracao)}</td>
                    <td className="p-3 text-center"><span className={`px-2 py-0.5 rounded text-xs font-semibold ${s.cls}`}>{s.label}</span></td>
                    <td className="p-3 text-right whitespace-nowrap space-x-3">
                      <button onClick={() => abrir(v)} className="text-blue-700 hover:underline font-medium">Editar</button>
                      <button onClick={() => excluir(v)} className="text-red-600 hover:underline font-medium">Excluir</button>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        )}
      </div>

      <Modal isOpen={modalAberto} onClose={() => setModalAberto(false)} title={editandoId ? 'Editar vaga' : 'Nova vaga'}>
        <form onSubmit={salvar} className="flex flex-col gap-3 text-gray-900">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={labelCls}>Título da vaga *</label>
              <input className={inputCls} value={form.titulo} onChange={e => set('titulo', e.target.value)} required maxLength={150} placeholder="Ex.: Auxiliar administrativo" />
            </div>
            <div>
              <label className={labelCls}>Empresa *</label>
              <input className={inputCls} value={form.empresa} onChange={e => set('empresa', e.target.value)} required maxLength={150} />
            </div>
            <div>
              <label className={labelCls}>Tipo</label>
              <select className={inputCls} value={form.tipo} onChange={e => set('tipo', e.target.value as Tipo)}>
                {Object.entries(TIPO_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
              </select>
            </div>
            <div>
              <label className={labelCls}>Modalidade</label>
              <select className={inputCls} value={form.modalidade} onChange={e => set('modalidade', e.target.value as Modalidade)}>
                {Object.entries(MODALIDADE_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
              </select>
            </div>
            <div>
              <label className={labelCls}>Local</label>
              <input className={inputCls} value={form.local} onChange={e => set('local', e.target.value)} maxLength={150} placeholder="Cidade / bairro" />
            </div>
            <div>
              <label className={labelCls}>Salário</label>
              <input className={inputCls} value={form.salario} onChange={e => set('salario', e.target.value)} maxLength={100} placeholder="Ex.: R$ 2.000 ou A combinar" />
            </div>
          </div>
          <div>
            <label className={labelCls}>Descrição</label>
            <textarea className={inputCls} rows={3} value={form.descricao} onChange={e => set('descricao', e.target.value)} maxLength={5000} />
          </div>
          <div>
            <label className={labelCls}>Requisitos</label>
            <textarea className={inputCls} rows={2} value={form.requisitos} onChange={e => set('requisitos', e.target.value)} maxLength={3000} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={labelCls}>Contato (quem recebe os candidatos) *</label>
              <input className={inputCls} value={form.contato_nome} onChange={e => set('contato_nome', e.target.value)} required maxLength={150} />
            </div>
            <div>
              <label className={labelCls}>Telefone / WhatsApp</label>
              <input type="tel" className={inputCls} value={form.contato_telefone} onChange={e => set('contato_telefone', e.target.value)} maxLength={20} />
            </div>
            <div>
              <label className={labelCls}>E-mail</label>
              <input type="email" className={inputCls} value={form.contato_email} onChange={e => set('contato_email', e.target.value)} maxLength={200} />
            </div>
            <div>
              <label className={labelCls}>Divulgar até *</label>
              <input type="date" className={inputCls} value={form.data_expiracao} onChange={e => set('data_expiracao', e.target.value)} required />
            </div>
          </div>
          <div>
            <label className={labelCls}>Como se candidatar</label>
            <input className={inputCls} value={form.como_candidatar} onChange={e => set('como_candidatar', e.target.value)} maxLength={1000} placeholder="Ex.: enviar currículo por e-mail com o assunto 'Vaga auxiliar'" />
          </div>
          <p className="text-xs text-gray-500 -mt-1">Informe ao menos um contato: telefone ou e-mail. Depois da data, a vaga sai da página sozinha.</p>

          <label className="flex items-start gap-2 text-sm p-3 rounded-lg bg-amber-50 text-amber-900">
            <input type="checkbox" className="mt-0.5" checked={form.autorizacao_divulgacao} onChange={e => set('autorizacao_divulgacao', e.target.checked)} />
            <span>Quem ofereceu a vaga <strong>autorizou</strong> a divulgação destes dados e contatos na página aberta dos membros.</span>
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={form.ativo} onChange={e => set('ativo', e.target.checked)} />
            Ativa (aparece na página dos membros)
          </label>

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
