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
const DUPLICADO = '23505' // codigo do postgres qnd estoura um UNIQUE

// pega a conta pelo id da url e garante q é de quem ta logado
// 404 se n existe e 403 se é de outra pessoa, o id vem do token entao n da pra fingir
async function contaDoUsuario(req) {
  const conta = await buscarContaPorId(req.params.id)
  if (!conta) throw new ErroHttp(404, 'conta não encontrada')
  if (conta.usuario_id !== req.usuarioId) throw new ErroHttp(403, 'esta conta não é sua')
  return conta
}

// barra operação em conta encerrada
function recusarEncerrada(conta) {
  if (conta.encerrada_em) throw new ErroHttp(422, 'conta encerrada')
}

// --- rotas internas sem jwt, o nginx bloqueia /interno de fora

// ?chave=... acha a conta de destino de um pix
// ?usuario_id=... acha a conta de origem, a de quem ta logado
rotasContas.get('/interno/contas', async (req, res) => {
  const { chave, usuario_id } = validar(esquemaBuscaInterna, req.query)

  const conta = await buscarContaInterna({ chave, usuarioId: usuario_id })
  if (!conta) {
    throw new ErroHttp(404, chave !== undefined ? 'chave pix não encontrada' : 'usuário sem conta')
  }
  res.json(conta)
})

// pros testes de carga conferirem se o dinheiro bate, nada sumiu nem apareceu
rotasContas.get('/interno/verificacao', async (req, res) => {
  const resultado = await verificacao()
  res.json(resultado)
})

// debito na origem e credito no destino numa transação so, quem chama é o transferencias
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

// --- daqui pra baixo td q comeca com /contas precisa de jwt valido
rotasContas.use('/contas', validarToken)

// --- rotas com jwt

// cria a conta, o C do crud. é sempre do usuario do token
rotasContas.post('/contas', async (req, res) => {
  const { chave_pix } = validar(esquemaCriarConta, req.body)

  try {
    const conta = await criarConta(req.usuarioId, chave_pix, config.SALDO_INICIAL)
    res.status(201).json(conta)
  } catch (erro) {
    // o constraint fala qual UNIQUE estourou pra mandar a msg certa
    if (erro.code === DUPLICADO && erro.constraint === 'conta_usuario_unico') {
      throw new ErroHttp(409, 'você já tem uma conta')
    }
    if (erro.code === DUPLICADO) throw new ErroHttp(409, 'chave pix já cadastrada')
    throw erro
  }
})

// antes do /contas/:id senao o express acha q "minha" é um id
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

  // o depositar() confere de novo com a conta travada, essa aqui so evita abrir transação a toa
  const lancamento = await depositar(conta.id, valor)
  res.status(201).json(lancamento)
})

// saldo n fica numa coluna, é a soma dos lancamentos, ta no repositorio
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

// somas pra tela inicial e pro extrato -> hoje, entradas e saidas do mes e grafico dos 6 meses
// funciona tb pra conta encerrada
rotasContas.get('/contas/:id/resumo', async (req, res) => {
  const conta = await contaDoUsuario(req)
  res.json(await resumo(conta.id))
})

// troca a chave pix, o U do crud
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

// encerra a conta, o D do crud. n apaga a linha so marca encerrada_em pro extrato continuar existindo
rotasContas.delete('/contas/:id', async (req, res) => {
  const conta = await contaDoUsuario(req)
  recusarEncerrada(conta)

  // o saldo zero é conferido la no repositorio com a conta travada
  const encerrada = await encerrarConta(conta.id)
  res.json(encerrada)
})