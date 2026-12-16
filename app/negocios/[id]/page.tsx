'use client'

import { useEffect, useRef, useState } from 'react'
import { useParams, useRouter } from 'next/navigation'
import Link from 'next/link'
import { inputCls, labelCls } from '../estilos'

type TipoItem = 'produto' | 'servico'
interface Item { tipo: TipoItem; nome: string; descricao: string; preco: string }

interface Form {
  nome: string
  membro_nome: string
  categoria: string
  historico: string
  telefone: string
  email: string
  instagram: string
  site: string
  cidade: string
  autorizacao_divulgacao: boolean
  ativo: boolean
}

const formVazio: Form = {
  nome: '', membro_nome: '', categoria: '', historico: '', telefone: '', email: '', instagram: '',
  site: '', cidade: '', autorizacao_divulgacao: false, ativo: true,
}
const itemVazio = (): Item => ({ tipo: 'produto', nome: '', descricao: '', preco: '' })

// Sugestões iniciais; as categorias já usadas também aparecem na lista
const CATEGORIAS_SUGERIDAS = [
  'Alimentação', 'Artesanato', 'Beleza e Estética', 'Construção e Reformas', 'Consultoria', 'Contabilidade',
  'Educação e Aulas', 'Eventos e Festas', 'Fotografia e Vídeo', 'Jurídico', 'Moda e Vestuário', 'Saúde',
  'Serviços Automotivos', 'Serviços Domésticos', 'Tecnologia', 'Transporte',
]

const MAX_HISTORICO = 3000
const LADO_LOGO = 400

/** Reduz a imagem no navegador (máx. 400px) para a logo ficar leve no banco e na página. */
function reduzirImagem(arquivo: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(arquivo)
    const img = new Image()
    img.onload = () => {
      URL.revokeObjectURL(url)
      const escala = Math.min(1, LADO_LOGO / Math.max(img.width, img.height))
      const canvas = document.createElement('canvas')
      canvas.width = Math.round(img.width * escala)
      canvas.height = Math.round(img.height * escala)
      const ctx = canvas.getContext('2d')
      if (!ctx) return reject(new Error('Não foi possível processar a imagem.'))
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
      // WebP mantém transparência e é bem menor; navegador sem suporte devolve PNG
      const webp = canvas.toDataURL('image/webp', 0.85)
      resolve(webp.startsWith('data:image/webp') ? webp : canvas.toDataURL('image/png'))
    }
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Arquivo de imagem inválido.')) }
    img.src = url
  })
}

function Secao({ titulo, descricao, children }: { titulo: string; descricao?: string; children: React.ReactNode }) {
  return (
    <section className="bg-white rounded-xl shadow-sm p-5">
      <h2 className="text-base font-bold text-[#002347]">{titulo}</h2>
      {descricao && <p className="text-xs text-gray-500 mb-3">{descricao}</p>}
      <div className={descricao ? '' : 'mt-3'}>{children}</div>
    </section>
  )
}

export default function EditarNegocioPage() {
  const { id } = useParams<{ id: string }>()
  const router = useRouter()
  const novo = id === 'novo'

  const [form, setForm] = useState<Form>(formVazio)
  const [itens, setItens] = useState<Item[]>([itemVazio()])
  const [logoAtual, setLogoAtual] = useState('')
  // undefined = sem alteração; '' = remover; data URL = nova logo
  const [logoNova, setLogoNova] = useState<string | undefined>(undefined)
  const [categorias, setCategorias] = useState<string[]>(CATEGORIAS_SUGERIDAS)
  const [carregando, setCarregando] = useState(!novo)
  const [salvando, setSalvando] = useState(false)
  const [erro, setErro] = useState('')
  const inputLogo = useRef<HTMLInputElement>(null)

  useEffect(() => {
    fetch('/api/negocios/empresas')
      .then(r => (r.ok ? r.json() : []))
      .then((l: { categoria: string }[]) => {
        setCategorias(Array.from(new Set([...CATEGORIAS_SUGERIDAS, ...l.map(n => n.categoria)])).sort((a, b) => a.localeCompare(b, 'pt-BR')))
      })
      .catch(() => {})

    if (novo) return
    fetch(`/api/negocios/empresas/${id}`)
      .then(async r => {
        if (!r.ok) throw new Error(r.status === 404 ? 'Empresa não encontrada.' : 'Erro ao carregar a empresa.')
        return r.json()
      })
      .then(n => {
        const { itens: its, logo, id: _id, ...resto } = n
        setForm({ ...formVazio, ...resto })
        setItens(its.length ? its : [itemVazio()])
        setLogoAtual(logo || '')
      })
      .catch(e => setErro(e.message))
      .finally(() => setCarregando(false))
  }, [id, novo])

  const set = <K extends keyof Form>(k: K, v: Form[K]) => setForm(f => ({ ...f, [k]: v }))
  const logoExibida = logoNova !== undefined ? logoNova : logoAtual

  async function escolherLogo(e: React.ChangeEvent<HTMLInputElement>) {
    const arquivo = e.target.files?.[0]
    e.target.value = ''
    if (!arquivo) return
    if (!arquivo.type.startsWith('image/')) { setErro('Escolha um arquivo de imagem (PNG, JPG ou WebP).'); return }
    if (arquivo.size > 10 * 1024 * 1024) { setErro('Imagem muito grande (máximo 10 MB).'); return }
    try {
      setLogoNova(await reduzirImagem(arquivo))
      setErro('')
    } catch (err) {
      setErro((err as Error).message)
    }
  }

  function alterarItem(idx: number, campo: keyof Item, valor: string) {
    setItens(lista => lista.map((it, i) => (i === idx ? { ...it, [campo]: valor } : it)))
  }
  function moverItem(idx: number, delta: number) {
    setItens(lista => {
      const alvo = idx + delta
      if (alvo < 0 || alvo >= lista.length) return lista
      const nova = [...lista]
      ;[nova[idx], nova[alvo]] = [nova[alvo], nova[idx]]
      return nova
    })
  }
  function removerItem(idx: number) {
    setItens(lista => (lista.length === 1 ? [itemVazio()] : lista.filter((_, i) => i !== idx)))
  }

  async function salvar(ev: React.FormEvent) {
    ev.preventDefault()
    setSalvando(true)
    setErro('')
    try {
      const body: Record<string, unknown> = { ...form, itens }
      if (logoNova !== undefined) body.logo = logoNova
      const res = await fetch(novo ? '/api/negocios/empresas' : `/api/negocios/empresas/${id}`, {
        method: novo ? 'POST' : 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      if (!res.ok) throw new Error((await res.json().catch(() => null))?.error || 'Erro ao salvar.')
      router.push('/negocios')
    } catch (e) {
      setErro((e as Error).message)
      window.scrollTo({ top: 0, behavior: 'smooth' })
    } finally {
      setSalvando(false)
    }
  }

  if (carregando) return <div className="p-6 text-center text-gray-600">Carregando...</div>

  return (
    <form onSubmit={salvar} className="text-gray-900 max-w-3xl mx-auto flex flex-col gap-4 pb-24">
      <div className="flex items-center gap-3">
        <Link href="/negocios" className="text-sm text-blue-700 hover:underline">← Empresas e Serviços</Link>
      </div>
      <h1 className="text-2xl font-bold text-[#002347]">{novo ? 'Nova empresa / serviço' : form.nome || 'Editar empresa'}</h1>

      {erro && <div className="p-3 rounded-lg bg-red-50 text-red-700 text-sm">{erro}</div>}

      <Secao titulo="Identificação">
        <div className="flex flex-col sm:flex-row gap-5">
          <div className="flex flex-col items-center gap-2 shrink-0">
            <div className="w-32 h-32 rounded-xl border-2 border-dashed border-gray-300 bg-gray-50 flex items-center justify-center overflow-hidden">
              {logoExibida ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={logoExibida} alt="Logomarca" className="w-full h-full object-contain" />
              ) : (
                <span className="text-xs text-gray-400 text-center px-2">Sem logomarca</span>
              )}
            </div>
            <input ref={inputLogo} type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={escolherLogo} />
            <button type="button" onClick={() => inputLogo.current?.click()} className="text-sm text-blue-700 hover:underline font-medium">
              {logoExibida ? 'Trocar logomarca' : 'Enviar logomarca'}
            </button>
            {logoExibida && (
              <button type="button" onClick={() => setLogoNova('')} className="text-xs text-red-600 hover:underline">Remover</button>
            )}
          </div>

          <div className="flex-1 flex flex-col gap-3">
            <div>
              <label className={labelCls}>Nome da empresa ou serviço *</label>
              <input className={inputCls} value={form.nome} onChange={e => set('nome', e.target.value)} required maxLength={150} placeholder="Ex.: Doces da Maria" />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className={labelCls}>Membro responsável *</label>
                <input className={inputCls} value={form.membro_nome} onChange={e => set('membro_nome', e.target.value)} required maxLength={150} />
              </div>
              <div>
                <label className={labelCls}>Categoria *</label>
                <input className={inputCls} list="categorias" value={form.categoria} onChange={e => set('categoria', e.target.value)} required maxLength={80} placeholder="Escolha ou digite" />
                <datalist id="categorias">{categorias.map(c => <option key={c} value={c} />)}</datalist>
              </div>
            </div>
          </div>
        </div>
      </Secao>

      <Secao titulo="Breve histórico" descricao="Como começou, há quanto tempo atua, o que torna o trabalho especial.">
        <textarea className={inputCls} rows={5} value={form.historico} onChange={e => set('historico', e.target.value)} maxLength={MAX_HISTORICO}
          placeholder="Ex.: Começamos em 2015 fazendo bolos para a família e hoje atendemos festas em toda a região..." />
        <p className="text-xs text-gray-400 text-right">{form.historico.length}/{MAX_HISTORICO}</p>
      </Secao>

      <Secao titulo="Produtos e serviços" descricao="O que a empresa vende ou oferece. O preço é opcional (ex.: “a partir de R$ 50”, “sob consulta”).">
        <div className="flex flex-col gap-3">
          {itens.map((it, idx) => (
            <div key={idx} className="border border-gray-200 rounded-lg p-3 flex flex-col gap-2">
              <div className="grid grid-cols-1 sm:grid-cols-[120px_1fr_160px] gap-2">
                <select className={inputCls} value={it.tipo} onChange={e => alterarItem(idx, 'tipo', e.target.value)} aria-label="Tipo">
                  <option value="produto">Produto</option>
                  <option value="servico">Serviço</option>
                </select>
                <input className={inputCls} value={it.nome} onChange={e => alterarItem(idx, 'nome', e.target.value)} maxLength={150} placeholder="Nome (ex.: Bolo de festa)" aria-label="Nome" />
                <input className={inputCls} value={it.preco} onChange={e => alterarItem(idx, 'preco', e.target.value)} maxLength={60} placeholder="Preço (opcional)" aria-label="Preço" />
              </div>
              <input className={inputCls} value={it.descricao} onChange={e => alterarItem(idx, 'descricao', e.target.value)} maxLength={500} placeholder="Descrição curta (opcional)" aria-label="Descrição" />
              <div className="flex gap-3 justify-end text-xs">
                <button type="button" onClick={() => moverItem(idx, -1)} disabled={idx === 0} className="text-gray-600 hover:underline disabled:opacity-30">↑ Subir</button>
                <button type="button" onClick={() => moverItem(idx, 1)} disabled={idx === itens.length - 1} className="text-gray-600 hover:underline disabled:opacity-30">↓ Descer</button>
                <button type="button" onClick={() => removerItem(idx)} className="text-red-600 hover:underline">Remover</button>
              </div>
            </div>
          ))}
          <button type="button" onClick={() => setItens(l => [...l, itemVazio()])} className="self-start text-sm font-medium text-blue-700 hover:underline">
            + Adicionar produto / serviço
          </button>
        </div>
      </Secao>

      <Secao titulo="Contatos" descricao="Informe ao menos um: telefone ou e-mail. O telefone vira botão de WhatsApp na página dos membros.">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className={labelCls}>Telefone / WhatsApp</label>
            <input type="tel" className={inputCls} value={form.telefone} onChange={e => set('telefone', e.target.value)} maxLength={20} placeholder="(00) 00000-0000" />
          </div>
          <div>
            <label className={labelCls}>E-mail</label>
            <input type="email" className={inputCls} value={form.email} onChange={e => set('email', e.target.value)} maxLength={200} />
          </div>
          <div>
            <label className={labelCls}>Instagram</label>
            <input className={inputCls} value={form.instagram} onChange={e => set('instagram', e.target.value)} maxLength={100} placeholder="@perfil" />
          </div>
          <div>
            <label className={labelCls}>Site</label>
            <input className={inputCls} value={form.site} onChange={e => set('site', e.target.value)} maxLength={200} placeholder="www.exemplo.com.br" />
          </div>
          <div className="sm:col-span-2">
            <label className={labelCls}>Cidade / região de atendimento</label>
            <input className={inputCls} value={form.cidade} onChange={e => set('cidade', e.target.value)} maxLength={100} />
          </div>
        </div>
      </Secao>

      <Secao titulo="Divulgação">
        <div className="flex flex-col gap-3">
          <label className="flex items-start gap-2 text-sm p-3 rounded-lg bg-amber-50 text-amber-900">
            <input type="checkbox" className="mt-0.5" checked={form.autorizacao_divulgacao} onChange={e => set('autorizacao_divulgacao', e.target.checked)} />
            <span>O membro <strong>autorizou</strong> a divulgação destes dados, da logomarca e dos contatos na página aberta dos membros (qualquer pessoa com o link pode ver).</span>
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={form.ativo} onChange={e => set('ativo', e.target.checked)} />
            Ativo (aparece na página dos membros)
          </label>
        </div>
      </Secao>

      <div className="fixed bottom-0 left-0 right-0 md:left-64 bg-white border-t border-gray-200 px-4 py-3 flex justify-end gap-2 z-20">
        <Link href="/negocios" className="px-4 py-2 rounded-lg text-sm text-gray-700 hover:bg-gray-100">Cancelar</Link>
        <button type="submit" disabled={salvando} className="px-5 py-2 rounded-lg text-sm font-semibold bg-[#002347] text-white disabled:opacity-60">
          {salvando ? 'Salvando...' : 'Salvar'}
        </button>
      </div>
    </form>
  )
}
