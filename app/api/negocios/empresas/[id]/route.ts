import { rotasItem } from '@/lib/conecta-rotas'
import { getNegocio, validarNegocio, atualizarNegocio, excluirNegocio } from '@/lib/conecta'

export const dynamic = 'force-dynamic'
export const { GET, PUT, DELETE } = rotasItem('empresa', {
  buscar: getNegocio, validar: validarNegocio, atualizar: atualizarNegocio, excluir: excluirNegocio,
})
