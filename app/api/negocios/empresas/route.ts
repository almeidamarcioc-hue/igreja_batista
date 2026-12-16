import { rotasColecao } from '@/lib/conecta-rotas'
import { listarNegocios, validarNegocio, criarNegocio } from '@/lib/conecta'

export const dynamic = 'force-dynamic'
export const { GET, POST } = rotasColecao('empresa', { listar: listarNegocios, validar: validarNegocio, criar: criarNegocio })
