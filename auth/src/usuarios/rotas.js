import { Router } from 'express'
import argon2 from 'argon2'
import { esquemaCadastro, esquemaLogin, validar } from './validacao.js'
import { criarUsuario, buscarPorEmail, buscarPorId } from './repositorio.js'
import { criarValidarToken } from '../autenticacao/validarToken.js'
import { emitirToken } from '../autenticacao/emitirToken.js'
import { ErroHttp } from '../erros.js'
import { config } from '../config.js'

const DUPLICADO = '23505' // codigo q o postgres devolve qnd viola um UNIQUE

// parametros do argon2id, o minimo q a OWASP recomenda (19 MiB, 2 passadas, 1 thread)
// o padrao da biblioteca (64 MiB, 3 passadas, 4 threads) é uns 5x mais lento e
// virava o gargalo do login no teste de carga. hash antigo continua valendo pq
// cada hash guarda os parametros com q foi feito e o verify usa os dele
// argon2 é feito pra ser lento e gastar memoria de proposito, assim fica caro tentar senha por força bruta
const OPCOES_ARGON2 = { type: argon2.argon2id, memoryCost: 19456, timeCost: 2, parallelism: 1 }

// hash de uma senha qualquer, usado qnd o e-mail n existe
// assim o login demora o msm tempo nos dois casos e n entrega quais e-mails tem conta (timing attack)
// tem q ser com os msm parametros, senao o tempo da resposta ia mostrar a diferença
const HASH_FALSO = await argon2.hash('senha-que-ninguem-usa', OPCOES_ARGON2)

const validarToken = criarValidarToken(config.JWT_SECRET)

export const rotasUsuarios = Router()

// cadastro com senha. o validar joga 400 sozinho se o corpo tiver errado
rotasUsuarios.post('/auth/cadastro', async (req, res) => {
  const { nome, email, cpf, senha } = validar(esquemaCadastro, req.body)
  const senhaHash = await argon2.hash(senha, OPCOES_ARGON2) // a senha original nunca é guardada, so o hash

  try {
    const usuario = await criarUsuario({ nome, email, cpf, senhaHash })
    res.status(201).json(usuario)
  } catch (erro) {
    // quem garante q n tem e-mail/cpf repetido é o UNIQUE do banco, aqui so traduz pra 409
    if (erro.code === DUPLICADO) throw new ErroHttp(409, 'e-mail ou cpf já cadastrado')
    throw erro
  }
})

rotasUsuarios.post('/auth/login', async (req, res) => {
  const { email, senha } = validar(esquemaLogin, req.body)

  const usuario = await buscarPorEmail(email)
  // se o usuario n existe confere contra o hash falso, so pra gastar o msm tempo
  const senhaConfere = await argon2.verify(usuario?.senha_hash ?? HASH_FALSO, senha)

  if (!usuario || !senhaConfere) {
    throw new ErroHttp(401, 'e-mail ou senha incorretos') // msm resposta nos dois casos pra n dar dica
  }

  res.json({ token: emitirToken(usuario.id) })
})

// dados de quem ta logado. o validarToken roda antes e so deixa passar com jwt valido
rotasUsuarios.get('/auth/eu', validarToken, async (req, res) => {
  const usuario = await buscarPorId(req.usuarioId) // o id vem do token e n da url, ai ninguem ve dado de outro
  if (!usuario) throw new ErroHttp(404, 'usuário não encontrado')
  res.json(usuario)
})
