'use client'

import { useEffect, useState } from 'react'

/** Mostra o link público /conecta com botão de copiar, para mandar no grupo dos membros. */
export default function LinkPaginaMembros() {
  const [url, setUrl] = useState('')
  const [copiado, setCopiado] = useState(false)

  useEffect(() => { setUrl(`${window.location.origin}/conecta`) }, [])

  async function copiar() {
    try {
      await navigator.clipboard.writeText(url)
      setCopiado(true)
      setTimeout(() => setCopiado(false), 2000)
    } catch {
      prompt('Copie o link:', url)
    }
  }

  return (
    <div className="mb-4 p-3 rounded-lg bg-white shadow-sm flex flex-wrap items-center gap-3 text-sm">
      <span className="text-gray-700">🔗 Página dos membros (sem login):</span>
      <a href="/conecta" target="_blank" className="text-blue-700 hover:underline font-medium break-all">{url || '/conecta'}</a>
      <button onClick={copiar} className="ml-auto px-3 py-1.5 rounded-lg border border-gray-300 text-gray-700 hover:bg-gray-50">
        {copiado ? '✓ Copiado' : 'Copiar link'}
      </button>
    </div>
  )
}
