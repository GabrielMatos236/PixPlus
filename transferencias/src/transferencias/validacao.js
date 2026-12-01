import { z } from 'zod'
import { ErroHttp } from '../erros.js'

// msm limite do deposito e da movimentação no contas, R$ 1.000.000,00 em centavos
// conferindo aqui evita criar uma transferencia q o contas ia recusar com 400
export const VALOR_MAXIMO = 100_000_000

const corpoObjeto = { error: 'o corpo precisa ser um objeto JSON' }

export const esquemaPix = z.object({
  // msm normalização do contas, sem espaço nas pontas e em minusculo
  // assim a chave gravada na transferencia é a msm q aparece no aviso
  chave_destino: z
    .string({ error: 'chave_destino é obrigatória e deve ser texto' })
    .trim()
    .toLowerCase()
    .min(1, 'chave_destino não pode ser vazia')
    .max(140, 'chave_destino pode ter no máximo 140 caracteres'),
  valor: z
    .number({ error: 'valor é obrigatório e deve ser número' })
    .int('valor deve ser inteiro (centavos)')
    .positive('valor deve ser maior que zero')
    .max(VALOR_MAXIMO, 'valor máximo por Pix é R$ 1.000.000,00'),
}, corpoObjeto)

// roda o esquema do zod, se der problema junta td em { campo, mensagem } e joga 400
export function validar(esquema, dados) {
  // no express 5 uma requisição sem corpo chega com req.body undefined, dai o ?? {}
  const resultado = esquema.safeParse(dados ?? {})
  if (resultado.success) return resultado.data

  const detalhes = resultado.error.issues.map((problema) => ({
    campo: problema.path.join('.'),
    mensagem: problema.message,
  }))

  throw new ErroHttp(400, 'dados inválidos', detalhes)
}

// cabeçalho Idempotency-Key, o cliente gera um uuid por pix
// e manda o MSM de novo se precisar repetir aquele pix (erro de rede, timeout)
// exigir uuid deixa a regra simples de explicar e de conferir
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export function lerChaveIdempotencia(req) {
  const chave = req.get('Idempotency-Key')?.trim()
  if (!chave) throw new ErroHttp(400, 'o cabeçalho Idempotency-Key é obrigatório')
  if (!UUID.test(chave)) throw new ErroHttp(400, 'o cabeçalho Idempotency-Key deve ser um UUID')
  // minusculo pq o msm uuid escrito em maiusculo é a msm chave
  return chave.toLowerCase()
}
