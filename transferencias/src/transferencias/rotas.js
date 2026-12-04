import { Router } from 'express'
import { config } from '../config.js'
import { criarValidarToken } from '../autenticacao/validarToken.js'
import { ErroHttp } from '../erros.js'
import { esquemaPix, lerChaveIdempotencia, validar } from './validacao.js'
import {
  criarPendente,
  concluir,
  falhar,
  buscarPorId,
  buscarPorChaveIdempotencia,
} from './repositorio.js'
import { buscarContaDoUsuario, buscarContaPorChave, movimentar } from '../contas/clienteContas.js'

export const rotasTransferencias = Router()
const validarToken = criarValidarToken(config.JWT_SECRET)
const DUPLICADO = '23505'

rotasTransferencias.use('/transferencias', validarToken)

function paraResposta(t) {
  return {
    id: t.id,
    chave_destino: t.chave_destino,
    valor: t.valor,
    status: t.status,
    motivo_falha: t.motivo_falha,
    criada_em: t.criada_em,
    atualizada_em: t.atualizada_em,
  }
}

rotasTransferencias.post('/transferencias', async (req, res) => {
  const chaveIdempotencia = lerChaveIdempotencia(req)
  const pedido = validar(esquemaPix, req.body)

  const anterior = await buscarPorChaveIdempotencia(req.usuarioId, chaveIdempotencia)
  if (anterior) return responderRepeticao(res, anterior, pedido)

  const origem = await buscarContaDoUsuario(req.usuarioId)
  const destino = await buscarContaPorChave(pedido.chave_destino)
  if (destino.id === origem.id) {
    throw new ErroHttp(422, 'não dá para mandar Pix para a própria conta')
  }

  let transferencia
  try {
    transferencia = await criarPendente({
      chaveIdempotencia,
      usuarioOrigem: origem.usuario_id,
      contaOrigem: origem.id,
      usuarioDestino: destino.usuario_id,
      contaDestino: destino.id,
      chaveDestino: pedido.chave_destino,
      valor: pedido.valor,
    })
  } catch (erro) {
    if (erro.code !== DUPLICADO || erro.constraint !== 'transferencia_idempotencia_unica') throw erro
    const outra = await buscarPorChaveIdempotencia(req.usuarioId, chaveIdempotencia)
    return responderRepeticao(res, outra, pedido)
  }

  let resultado
  try {
    resultado = await movimentar({
      transferenciaId: transferencia.id,
      contaOrigem: origem.id,
      contaDestino: destino.id,
      valor: pedido.valor,
    })
  } catch (erro) {
    if (!(erro instanceof ErroHttp) || erro.status !== 503) throw erro
    return responderComStatus(res, await buscarPorId(transferencia.id))
  }

  const gravada = resultado.concluida
    ? await concluir(transferencia.id)
    : await falhar(transferencia.id, resultado.motivo)

  responderComStatus(res, gravada ?? await buscarPorId(transferencia.id))
})

function responderRepeticao(res, anterior, pedido) {
  if (anterior.chave_destino !== pedido.chave_destino || anterior.valor !== pedido.valor) {
    throw new ErroHttp(422, 'esta Idempotency-Key já foi usada em outro Pix')
  }
  responderComStatus(res, anterior)
}

function responderComStatus(res, transferencia) {
  if (transferencia.status === 'concluida') {
    return res.status(201).json(paraResposta(transferencia))
  }
  if (transferencia.status === 'falhou') {
    throw new ErroHttp(422, transferencia.motivo_falha)
  }
  res.status(202).json(paraResposta(transferencia))
}

rotasTransferencias.get('/transferencias/:id', async (req, res) => {
  const transferencia = await buscarPorId(req.params.id)
  if (!transferencia) throw new ErroHttp(404, 'transferência não encontrada')
  if (transferencia.usuario_origem !== req.usuarioId) {
    throw new ErroHttp(403, 'esta transferência não é sua')
  }
  res.json(paraResposta(transferencia))
})
