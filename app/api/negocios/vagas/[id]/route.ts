import { rotasItem } from '@/lib/conecta-rotas'
import { validarVaga, atualizarVaga, excluirVaga } from '@/lib/conecta'

export const dynamic = 'force-dynamic'
export const { PUT, DELETE } = rotasItem('vaga', { validar: validarVaga, atualizar: atualizarVaga, excluir: excluirVaga })
