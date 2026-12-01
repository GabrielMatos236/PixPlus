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
const DUPLICADO = '23505' // codigo q o postgres devolve qnd viola um UNIQUE

// td rota de /transferencias precisa de jwt
rotasTransferencias.use('/transferencias', validarToken)

// oq o cliente ve de uma transferencia. ids de conta e de usuario ficam de fora
// pq sao internos, o front so conhece a chave pix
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

// ----- POST /transferencias, o pix -----
//
// etapa 3, o cabeçalho Idempotency-Key é obrigatorio. o cliente gera uma chave
// por pix e se precisar repetir aquele pix manda a MSM chave. a repetição
// devolve a transferencia original e nunca mexe no dinheiro de novo
//
// resumo do fluxo, 0 ve se é repetição, 1 busca as contas no servico contas,
// 2 grava pendente, 3 pede pro contas mover o dinheiro, 4 grava concluida ou falhou
rotasTransferencias.post('/transferencias', async (req, res) => {
  const chaveIdempotencia = lerChaveIdempotencia(req)
  const pedido = validar(esquemaPix, req.body)

  // 0. é repetição? vem antes de qualquer chamada pro contas, assim repetir um pix q
  //    ja terminou responde certo msm com o contas fora do ar
  const anterior = await buscarPorChaveIdempotencia(req.usuarioId, chaveIdempotencia)
  if (anterior) return responderRepeticao(res, anterior, pedido)

  // 1. as duas contas. se o contas tiver fora do ar para aqui com 503
  //    e nada é gravado
  const origem = await buscarContaDoUsuario(req.usuarioId)
  const destino = await buscarContaPorChave(pedido.chave_destino)
  if (destino.id === origem.id) {
    throw new ErroHttp(422, 'não dá para mandar Pix para a própria conta')
  }

  // 2. grava como pendente ANTES de mexer no dinheiro. se o servico cair
  //    dps daqui fica o registro de q o pix começou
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
    // duas requisições com a msm chave ao msm tempo (clique duplo, nova
    // tentativa do cliente) e a outra gravou primeiro. essa aqui n move dinheiro,
    // so responde como repetição. quem garante isso é o UNIQUE do banco
    const outra = await buscarPorChaveIdempotencia(req.usuarioId, chaveIdempotencia)
    return responderRepeticao(res, outra, pedido)
  }

  // 3. o contas faz o debito e o credito. se o contas n responder (fora do ar
  //    ou lento demais nas 3 tentativas) a resposta é 202 com a transferencia
  //    pendente, e n 503, pq daqui pra frente o pix ja existe e a rotina de
  //    pendentes termina ele. pode ate ser q o contas tenha movido o dinheiro e
  //    so demorou pra responder. um 503 ia fazer a pessoa achar q nada aconteceu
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
    // le de novo pq a rotina de pendentes pode ter terminado esse pix nesse meio tempo
    return responderComStatus(res, await buscarPorId(transferencia.id))
  }

  // 4. grava o resultado. concluir e falhar devolvem null se a transferencia
  //    ja saiu de pendente (a rotina de pendentes chegou antes). nesse caso
  //    responde com oq ta gravado em vez de estourar
  const gravada = resultado.concluida
    ? await concluir(transferencia.id)
    : await falhar(transferencia.id, resultado.motivo)

  responderComStatus(res, gravada ?? await buscarPorId(transferencia.id))
})

// a msm chave so vale pro MSM pix. outro destino ou outro valor com
// uma chave ja usada é erro do cliente, ai nada é feito
function responderRepeticao(res, anterior, pedido) {
  if (anterior.chave_destino !== pedido.chave_destino || anterior.valor !== pedido.valor) {
    throw new ErroHttp(422, 'esta Idempotency-Key já foi usada em outro Pix')
  }
  responderComStatus(res, anterior)
}

// resposta de acordo com o status gravado. a repetição recebe a msm
// resposta q o pedido original recebeu (ou ia receber)
// concluida = 201, falhou = 422, pendente = 202 (aceito mas ainda n terminou)
function responderComStatus(res, transferencia) {
  if (transferencia.status === 'concluida') {
    return res.status(201).json(paraResposta(transferencia))
  }
  if (transferencia.status === 'falhou') {
    throw new ErroHttp(422, transferencia.motivo_falha)
  }
  // pendente = começou e ainda n se sabe como terminou (o contas caiu no meio
  // ou a outra requisição com a msm chave ainda ta rodando)
  res.status(202).json(paraResposta(transferencia))
}

// ----- GET /transferencias/:id -----
// so quem enviou consegue consultar. msm padrao do contas, 404 se n existe
// e 403 se é de outra pessoa
rotasTransferencias.get('/transferencias/:id', async (req, res) => {
  const transferencia = await buscarPorId(req.params.id)
  if (!transferencia) throw new ErroHttp(404, 'transferência não encontrada')
  if (transferencia.usuario_origem !== req.usuarioId) {
    throw new ErroHttp(403, 'esta transferência não é sua')
  }
  res.json(paraResposta(transferencia))
})
