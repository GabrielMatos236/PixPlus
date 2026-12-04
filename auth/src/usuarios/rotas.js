import { Router } from 'express'
import argon2 from 'argon2'
import { esquemaCadastro, esquemaLogin, validar } from './validacao.js'
import { criarUsuario, buscarPorEmail, buscarPorId } from './repositorio.js'
import { criarValidarToken } from '../autenticacao/validarToken.js'
import { emitirToken } from '../autenticacao/emitirToken.js'
import { ErroHttp } from '../erros.js'
import { config } from '../config.js'

const DUPLICADO = '23505'

const OPCOES_ARGON2 = { type: argon2.argon2id, memoryCost: 19456, timeCost: 2, parallelism: 1 }

const HASH_FALSO = await argon2.hash('senha-que-ninguem-usa', OPCOES_ARGON2)

const validarToken = criarValidarToken(config.JWT_SECRET)

export const rotasUsuarios = Router()

rotasUsuarios.post('/auth/cadastro', async (req, res) => {
  const { nome, email, cpf, senha } = validar(esquemaCadastro, req.body)
  const senhaHash = await argon2.hash(senha, OPCOES_ARGON2)

  try {
    const usuario = await criarUsuario({ nome, email, cpf, senhaHash })
    res.status(201).json(usuario)
  } catch (erro) {
    if (erro.code === DUPLICADO) throw new ErroHttp(409, 'e-mail ou cpf já cadastrado')
    throw erro
  }
})

rotasUsuarios.post('/auth/login', async (req, res) => {
  const { email, senha } = validar(esquemaLogin, req.body)

  const usuario = await buscarPorEmail(email)
  const senhaConfere = await argon2.verify(usuario?.senha_hash ?? HASH_FALSO, senha)

  if (!usuario || !senhaConfere) {
    throw new ErroHttp(401, 'e-mail ou senha incorretos')
  }

  res.json({ token: emitirToken(usuario.id) })
})

rotasUsuarios.get('/auth/eu', validarToken, async (req, res) => {
  const usuario = await buscarPorId(req.usuarioId)
  if (!usuario) throw new ErroHttp(404, 'usuário não encontrado')
  res.json(usuario)
})
