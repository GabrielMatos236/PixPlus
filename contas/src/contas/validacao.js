import { z } from 'zod'
import { ErroHttp } from '../erros.js'

// maximo de um deposito, R$ 1.000.000,00 em centavos
// a coluna é INTEGER e vai ate uns R$ 21 milhoes, sem limite estourava e virava 500
export const DEPOSITO_MAXIMO = 100_000_000

// chave pix sempre salva e buscada do msm jeito, sem espaço e minusculo
// assim "Maria@Pix " e "maria@pix" sao a msm chave
// o trim vem ANTES do min(1) senao "   " passava e virava ""
export const chavePix = z
  .string({ error: 'chave_pix é obrigatória e deve ser texto' })
  .trim()
  .toLowerCase()
  .min(1, 'chave_pix não pode ser vazia')
  .max(140, 'chave_pix pode ter no máximo 140 caracteres')

const corpoObjeto = { error: 'o corpo precisa ser um objeto JSON' }

export const esquemaCriarConta = z.object({ chave_pix: chavePix }, corpoObjeto)

// deposito sempre inteiro em centavos e positivo, n existe deposito negativo
export const esquemaDeposito = z.object({
  valor: z
    .number({ error: 'valor é obrigatório e deve ser número' })
    .int('valor deve ser inteiro (centavos)')
    .positive('valor deve ser maior que zero')
    .max(DEPOSITO_MAXIMO, 'valor máximo por depósito é R$ 1.000.000,00'),
}, corpoObjeto)

// corpo do POST /interno/movimentacoes q o transferencias manda, os ids sao uuid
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
  // o refine olha mais de um campo junto, aqui n deixa mandar pix pra si mesmo
}, corpoObjeto).refine((dados) => dados.conta_origem !== dados.conta_destino, {
  path: ['conta_destino'],
  message: 'conta_destino deve ser diferente de conta_origem',
})

// paginação do extrato, vem da query string como texto por isso o coerce
// maximo 100 pra ninguem pedir o extrato inteiro de uma vez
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

// extrato -> paginação e filtro por tipo, as abas entradas e saidas do app
export const esquemaExtrato = esquemaPaginacao.extend({
  tipo: z.enum(['credito', 'debito'], { error: "tipo deve ser 'credito' ou 'debito'" }).optional(),
})

// busca interna, tem q vir so um dos dois, chave ou usuario_id
// o !== entre dois booleanos funciona tipo xor
export const esquemaBuscaInterna = z
  .object({
    chave: chavePix.optional(),
    usuario_id: z.uuid('usuario_id deve ser um UUID').optional(),
  })
  .refine((q) => (q.chave === undefined) !== (q.usuario_id === undefined), {
    error: 'informe chave ou usuario_id (só um dos dois)',
  })

// roda o esquema, se der problema junta td numa lista e joga 400
export function validar(esquema, dados) {
  // no express 5 sem corpo o req.body chega undefined, por isso o ?? {}
  const resultado = esquema.safeParse(dados ?? {})
  if (resultado.success) return resultado.data

  const detalhes = resultado.error.issues.map((problema) => ({
    campo: problema.path.join('.'),
    mensagem: problema.message,
  }))

  throw new ErroHttp(400, 'dados inválidos', detalhes)
}

// PATCH da conta, por enquanto so troca a chave pix
export const esquemaAtualizarChave = z.object({
  chave_pix: chavePix,
}, corpoObjeto)