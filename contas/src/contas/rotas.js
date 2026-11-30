import { Router } from 'express'
import { config } from '../config.js'
import { criarValidarToken } from '../autenticacao/validarToken.js'
import { ErroHttp } from '../erros.js'
import {
  esquemaCriarConta,
  esquemaDeposito,
  esquemaExtrato,
  esquemaBuscaInterna,
  esquemaMovimentacao,
  esquemaAtualizarChave,
  validar,
} from './validacao.js'
import {
  criarConta,
  buscarContaPorId,
  buscarContaPorUsuario,
  buscarContaInterna,
  depositar,
  calcularSaldo,
  listarExtrato,
  resumo,
  verificacao,
  executarMovimentacao,
  atualizarChavePix,
  encerrarConta,
} from './repositorio.js'

export const rotasContas = Router()
const validarToken = criarValidarToken(config.JWT_SECRET)
const DUPLICADO = '23505'

// Conta pelo id da URL, garantindo que é de quem está logado.
async function contaDoUsuario(req) {
  const conta = await buscarContaPorId(req.params.id)
  if (!conta) throw new ErroHttp(404, 'conta não encontrada')
  if (conta.usuario_id !== req.usuarioId) throw new ErroHttp(403, 'esta conta não é sua')
  return conta
}

// Barra operações em conta que já foi encerrada.
function recusarEncerrada(conta) {
  if (conta.encerrada_em) throw new ErroHttp(422, 'conta encerrada')
}

// ─── Rotas internas (sem JWT; o nginx bloqueia /interno) ─

// ?chave=...      → conta de destino de um Pix
// ?usuario_id=... → conta de origem (a do usuário logado em Transferências)
rotasContas.get('/interno/contas', async (req, res) => {
  const { chave, usuario_id } = validar(esquemaBuscaInterna, req.query)

  const conta = await buscarContaInterna({ chave, usuarioId: usuario_id })
  if (!conta) {
    throw new ErroHttp(404, chave !== undefined ? 'chave pix não encontrada' : 'usuário sem conta')
  }
  res.json(conta)
})

rotasContas.get('/interno/verificacao', async (req, res) => {
  const resultado = await verificacao()
  res.json(resultado)
})

// Débito na origem e crédito no destino de um Pix. Quem chama é Transferências.
rotasContas.post('/interno/movimentacoes', async (req, res) => {
  const dados = validar(esquemaMovimentacao, req.body)
  const resultado = await executarMovimentacao(
    dados.transferencia_id,
    dados.conta_origem,
    dados.conta_destino,
    dados.valor,
  )
  res.status(201).json(resultado)
})

// ─── Barreira do JWT ────────────────────────────────────
rotasContas.use('/contas', validarToken)

// ─── Rotas protegidas (com JWT) ─────────────────────────

rotasContas.post('/contas', async (req, res) => {
  const { chave_pix } = validar(esquemaCriarConta, req.body)

  try {
    const conta = await criarConta(req.usuarioId, chave_pix)
    res.status(201).json(conta)
  } catch (erro) {
    if (erro.code === DUPLICADO && erro.constraint === 'conta_usuario_unico') {
      throw new ErroHttp(409, 'você já tem uma conta')
    }
    if (erro.code === DUPLICADO) throw new ErroHttp(409, 'chave pix já cadastrada')
    throw erro
  }
})

// Antes de /contas/:id: senão o Express entende "minha" como um id.
rotasContas.get('/contas/minha', async (req, res) => {
  const conta = await buscarContaPorUsuario(req.usuarioId)
  if (!conta) throw new ErroHttp(404, 'você ainda não tem conta')
  res.json(conta)
})

rotasContas.get('/contas/:id', async (req, res) => {
  res.json(await contaDoUsuario(req))
})

rotasContas.post('/contas/:id/depositos', async (req, res) => {
  const { valor } = validar(esquemaDeposito, req.body)
  const conta = await contaDoUsuario(req)
  recusarEncerrada(conta)

  // A conferência de conta encerrada se repete dentro de depositar(), com a conta
  // travada. A daqui só poupa abrir uma transação à toa.
  const lancamento = await depositar(conta.id, valor)
  res.status(201).json(lancamento)
})

rotasContas.get('/contas/:id/saldo', async (req, res) => {
  const conta = await contaDoUsuario(req)

  const saldo = await calcularSaldo(conta.id)
  res.json({ conta_id: conta.id, saldo })
})

rotasContas.get('/contas/:id/extrato', async (req, res) => {
  const conta = await contaDoUsuario(req)

  const { pagina, limite, tipo } = validar(esquemaExtrato, req.query)
  const extrato = await listarExtrato(conta.id, pagina, limite, tipo)
  res.json(extrato)
})

// Somas para a tela inicial ("+ R$ 150,00 hoje") e para o extrato (entradas e
// saídas do mês, gráfico dos últimos 6 meses). Funciona também para conta encerrada.
rotasContas.get('/contas/:id/resumo', async (req, res) => {
  const conta = await contaDoUsuario(req)
  res.json(await resumo(conta.id))
})

rotasContas.patch('/contas/:id', async (req, res) => {
  const { chave_pix } = validar(esquemaAtualizarChave, req.body)
  const conta = await contaDoUsuario(req)
  recusarEncerrada(conta)

  try {
    const atualizada = await atualizarChavePix(conta.id, chave_pix)
    res.json(atualizada)
  } catch (erro) {
    if (erro.code === DUPLICADO) throw new ErroHttp(409, 'chave pix já cadastrada')
    throw erro
  }
})

rotasContas.delete('/contas/:id', async (req, res) => {
  const conta = await contaDoUsuario(req)
  recusarEncerrada(conta)

  // Saldo conferido dentro da transação, com a conta travada (repositorio.js).
  const encerrada = await encerrarConta(conta.id)
  res.json(encerrada)
})