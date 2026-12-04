import { z } from 'zod'
import { ErroHttp } from '../erros.js'

export const DEPOSITO_MAXIMO = 100_000_000

export const chavePix = z
  .string({ error: 'chave_pix é obrigatória e deve ser texto' })
  .trim()
  .toLowerCase()
  .min(1, 'chave_pix não pode ser vazia')
  .max(140, 'chave_pix pode ter no máximo 140 caracteres')

const corpoObjeto = { error: 'o corpo precisa ser um objeto JSON' }

export const esquemaCriarConta = z.object({ chave_pix: chavePix }, corpoObjeto)

export const esquemaDeposito = z.object({
  valor: z
    .number({ error: 'valor é obrigatório e deve ser número' })
    .int('valor deve ser inteiro (centavos)')
    .positive('valor deve ser maior que zero')
    .max(DEPOSITO_MAXIMO, 'valor máximo por depósito é R$ 1.000.000,00'),
}, corpoObjeto)

const idConta = (campo) => z
  .string({ error: `${campo} é obrigatória e deve ser texto` })
  .uuid(`${campo} deve ser um UUID`)

export const esquemaMovimentacao = z.object({
  transferencia_id: z
    .string({ error: 'transferencia_id é obrigatória e deve ser texto' })
    .uuid('transferencia_id deve ser um UUID'),
  conta_origem: idConta('conta_origem'),
  conta_destino: idConta('conta_destino'),
  valor: z
    .number({ error: 'valor é obrigatório e deve ser número' })
    .int('valor deve ser inteiro (centavos)')
    .positive('valor deve ser maior que zero')
    .max(DEPOSITO_MAXIMO, 'valor máximo por movimentação é R$ 1.000.000,00'),
}, corpoObjeto).refine((dados) => dados.conta_origem !== dados.conta_destino, {
  path: ['conta_destino'],
  message: 'conta_destino deve ser diferente de conta_origem',
})

export const esquemaPaginacao = z.object({
  pagina: z.coerce
    .number({ error: 'pagina deve ser número' })
    .int('pagina deve ser inteiro')
    .positive('pagina começa em 1')
    .default(1),
  limite: z.coerce
    .number({ error: 'limite deve ser número' })
    .int('limite deve ser inteiro')
    .min(1, 'limite mínimo é 1')
    .max(100, 'limite máximo é 100')
    .default(20),
})

export const esquemaExtrato = esquemaPaginacao.extend({
  tipo: z.enum(['credito', 'debito'], { error: "tipo deve ser 'credito' ou 'debito'" }).optional(),
})

export const esquemaBuscaInterna = z
  .object({
    chave: chavePix.optional(),
    usuario_id: z.uuid('usuario_id deve ser um UUID').optional(),
  })
  .refine((q) => (q.chave === undefined) !== (q.usuario_id === undefined), {
    error: 'informe chave ou usuario_id (só um dos dois)',
  })

export function validar(esquema, dados) {
  const resultado = esquema.safeParse(dados ?? {})
  if (resultado.success) return resultado.data

  const detalhes = resultado.error.issues.map((problema) => ({
    campo: problema.path.join('.'),
    mensagem: problema.message,
  }))

  throw new ErroHttp(400, 'dados inválidos', detalhes)
}

export const esquemaAtualizarChave = z.object({
  chave_pix: chavePix,
}, corpoObjeto)