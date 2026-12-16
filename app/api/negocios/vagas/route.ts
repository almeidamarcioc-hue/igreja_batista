import { rotasColecao } from '@/lib/conecta-rotas'
import { listarVagas, validarVaga, criarVaga } from '@/lib/conecta'

export const dynamic = 'force-dynamic'
export const { GET, POST } = rotasColecao('vaga', { listar: listarVagas, validar: validarVaga, criar: criarVaga })
