// Utilitários de contato usados no painel e na página pública /conecta.

/** Link do WhatsApp para um telefone brasileiro, ou null se não der para montar. */
export function linkWhatsApp(telefone: string): string | null {
  let d = (telefone || '').replace(/\D/g, '')
  if (d.length === 10 || d.length === 11) d = '55' + d
  return d.length === 12 || d.length === 13 ? `https://wa.me/${d}` : null
}

export function linkTelefone(telefone: string): string {
  return `tel:${(telefone || '').replace(/[^\d+]/g, '')}`
}

export const TIPO_LABEL: Record<string, string> = {
  clt: 'CLT', pj: 'PJ', estagio: 'Estágio', temporario: 'Temporário', freelancer: 'Freelancer', outro: 'Outro',
}
export const MODALIDADE_LABEL: Record<string, string> = { presencial: 'Presencial', remoto: 'Remoto', hibrido: 'Híbrido' }
