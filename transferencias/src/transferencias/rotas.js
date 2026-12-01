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
const DUPLICADO = '23505' // codigo do postgres qnd estoura um UNIQUE

// td rota de /transferencias precisa de jwt
rotasTransferencias.use('/transferencias', validarToken)

// oq o cliente ve, ids de conta e usuario ficam de fora pq sao internos e o front so conhece a chave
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

// --- POST /transferencias, o pix
// o Idempotency-Key é obrigatorio, se repetir com a MSM chave devolve a original e n mexe no dinheiro
// fluxo -> 0 é repetição? 1 busca as contas, 2 grava pendente, 3 contas move o dinheiro, 4 concluida ou falhou
rotasTransferencias.post('/transferencias', async (req, res) => {
  const chaveIdempotencia = lerChaveIdempotencia(req)
  const pedido = validar(esquemaPix, req.body)

  // 0. é repetição? antes de chamar o contas pra responder certo msm com ele fora do ar
  const anterior = await buscarPorChaveIdempotencia(req.usuarioId, chaveIdempotencia)
  if (anterior) return responderRepeticao(res, anterior, pedido)

  // 1. as duas contas, se o contas tiver fora para aqui com 503 e nada é gravado
  const origem = await buscarContaDoUsuario(req.usuarioId)
  const destino = await buscarContaPorChave(pedido.chave_destino)
  if (destino.id === origem.id) {
    throw new ErroHttp(422, 'não dá para mandar Pix para a própria conta')
  }

  // 2. grava pendente ANTES de mexer no dinheiro, se cair dps daqui fica o registro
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
    // clique duplo com a msm chave e a outra gravou primeiro
    // essa n move dinheiro so responde como repetição, quem garante é o UNIQUE
    const outra = await buscarPorChaveIdempotencia(req.usuarioId, chaveIdempotencia)
    return responderRepeticao(res, outra, pedido)
  }

  // 3. o contas faz debito e credito. se n responder volta 202 pendente e n 503
  //    pq o pix ja existe e a rotina termina ele, um 503 ia fazer a pessoa achar q nada aconteceu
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
    // le de novo pq a rotina pode ter terminado esse pix nesse meio tempo
    return responderComStatus(res, await buscarPorId(transferencia.id))
  }

  // 4. grava o resultado, se a rotina chegou antes volta null e responde com oq ta gravado
  const gravada = resultado.concluida
    ? await concluir(transferencia.id)
    : await falhar(transferencia.id, resultado.motivo)

  responderComStatus(res, gravada ?? await buscarPorId(transferencia.id))
})

// a msm chave so vale pro MSM pix, outro destino ou valor com chave usada é erro do cliente
function responderRepeticao(res, anterior, pedido) {
  if (anterior.chave_destino !== pedido.chave_destino || anterior.valor !== pedido.valor) {
    throw new ErroHttp(422, 'esta Idempotency-Key já foi usada em outro Pix')
  }
  responderComStatus(res, anterior)
}

// resposta de acordo com o status, a repetição recebe a msm do pedido original
// concluida -> 201, falhou -> 422, pendente -> 202
function responderComStatus(res, transferencia) {
  if (transferencia.status === 'concluida') {
    return res.status(201).json(paraResposta(transferencia))
  }
  if (transferencia.status === 'falhou') {
    throw new ErroHttp(422, transferencia.motivo_falha)
  }
  // pendente é q começou e ainda n terminou, o contas caiu ou a outra requisição ainda ta rodando
  res.status(202).json(paraResposta(transferencia))
}

// --- GET /transferencias/:id
// so quem enviou consulta, 404 se n existe e 403 se é de outra pessoa
rotasTransferencias.get('/transferencias/:id', async (req, res) => {
  const transferencia = await buscarPorId(req.params.id)
  if (!transferencia) throw new ErroHttp(404, 'transferência não encontrada')
  if (transferencia.usuario_origem !== req.usuarioId) {
    throw new ErroHttp(403, 'esta transferência não é sua')
  }
  res.json(paraResposta(transferencia))
})
