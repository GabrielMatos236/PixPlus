import { Router } from 'express'
import { z } from 'zod'
import { ErroHttp } from '../erros.js'
import {
  listarNotificacoes,
  marcarComoLida,
  receberEvento,
  excluirNotificacao,
} from './repositorio.js'

// rotas do usuario (o app.js ja poe o validarToken na frente delas)
export const rotasNotificacoes = Router()

// query string chega como texto, o coerce converte pra numero
const esquemaPaginacao = z.object({
  pagina: z.coerce.number().int().positive().default(1),
  limite: z.coerce.number().int().min(1).max(100).default(20),
})

// o PATCH so aceita exatamente { "lida": true }, o strict recusa qualquer campo a mais
// (n da pra "desler" uma notificação)
const esquemaLeitura = z.object({
  lida: z.literal(true),
}).strict()

rotasNotificacoes.get('/', async (req, res) => {
  const validacao = esquemaPaginacao.safeParse(req.query)

  if (!validacao.success) {
    throw new ErroHttp(400, 'paginação inválida')
  }

  const { pagina, limite } = validacao.data

  // pagina gigante fazia o offset passar do maior numero seguro do js, ai recusa
  if (!Number.isSafeInteger((pagina - 1) * limite)) {
    throw new ErroHttp(400, 'paginação inválida')
  }

  const resultado = await listarNotificacoes(
    req.usuarioId,
    pagina,
    limite,
  )

  res.json(resultado)
})

rotasNotificacoes.patch('/:id', async (req, res) => {
  const corpo = esquemaLeitura.safeParse(req.body)

  if (!corpo.success) {
    throw new ErroHttp(400, 'corpo inválido: envie { "lida": true }')
  }

  // id q n é uuid ja responde 404, senao o postgres dava erro e virava 500
  const id = z.uuid().safeParse(req.params.id)

  if (!id.success) {
    throw new ErroHttp(404, 'notificação não encontrada')
  }

  const notificacao = await marcarComoLida(
    id.data,
    req.usuarioId,
  )

  if (!notificacao) {
    throw new ErroHttp(404, 'notificação não encontrada')
  }

  res.json(notificacao)
})

// rota interna q o worker do transferencias chama, sem token
// o nginx bloqueia /interno de fora entao so da pra chamar de dentro da rede do docker
export const rotasEventos = Router()

// formato do evento, tem q bater com o contrato (docs/contratos.md)
// se vier errado responde 400 e o worker sabe q n adianta tentar de novo
const esquemaEvento = z.object({
  id: z.uuid(),
  tipo: z.literal('transferencia.concluida'),
  dados: z.object({
    transferencia_id: z.uuid(),
    usuario_origem: z.uuid(),
    usuario_destino: z.uuid(),
    chave_destino: z.string().trim().min(1),
    valor: z.number().int().positive(),
    concluida_em: z.iso.datetime({ offset: true }),
  }),
})

rotasEventos.post('/', async (req, res) => {
  const validacao = esquemaEvento.safeParse(req.body)

  if (!validacao.success) {
    throw new ErroHttp(400, 'evento inválido')
  }

  await receberEvento(validacao.data)

  res.status(204).end() // 204 = deu certo e n tem corpo pra devolver
})

rotasNotificacoes.delete('/:id', async (req, res) => {
  const id = z.uuid().safeParse(req.params.id)

  if (!id.success) {
    throw new ErroHttp(404, 'notificação não encontrada')
  }

  const excluida = await excluirNotificacao(
    id.data,
    req.usuarioId,
  )

  if (!excluida) {
    throw new ErroHttp(404, 'notificação não encontrada')
  }

  res.status(204).end()
})