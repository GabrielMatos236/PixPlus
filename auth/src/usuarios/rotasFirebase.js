import { Router } from 'express'
import { campoNome, esquemaFirebase, validar } from './validacao.js'
import { buscarPorEmail, buscarPorFirebaseUid, criarUsuarioFirebase } from './repositorio.js'
import { emitirToken } from '../autenticacao/emitirToken.js'
import { ErroHttp } from '../erros.js'

const DUPLICADO = '23505'

export function criarRotasFirebase(verificarTokenFirebase) {
  const rotas = Router()

  rotas.post('/auth/firebase', async (req, res) => {
    const corpo = validar(esquemaFirebase, req.body)
    const firebase = await verificarTokenFirebase(corpo.idToken)

    const existente = await buscarPorFirebaseUid(firebase.uid)
    if (existente) {
      if (!firebase.emailVerificado) throw new ErroHttp(403, 'confirme seu e-mail antes de entrar')
      return res.json({ token: emitirToken(existente.id) })
    }

    if (!firebase.email) throw new ErroHttp(422, 'a conta do firebase precisa ter e-mail')
    if (await buscarPorEmail(firebase.email)) throw new ErroHttp(409, 'e-mail já cadastrado')

    const nome = corpo.nome ?? nomeValidoOuNada(firebase.nome)
    const faltando = []
    if (!nome) faltando.push({ campo: 'nome', mensagem: 'informe o nome' })
    if (!corpo.cpf) faltando.push({ campo: 'cpf', mensagem: 'informe o cpf' })
    if (faltando.length > 0) throw new ErroHttp(422, 'complete o cadastro', faltando)

    try {
      const usuario = await criarUsuarioFirebase({
        nome,
        email: firebase.email,
        cpf: corpo.cpf,
        firebaseUid: firebase.uid,
      })
      res.status(201).json({ token: firebase.emailVerificado ? emitirToken(usuario.id) : null })
    } catch (erro) {
      if (erro.code !== DUPLICADO) throw erro

      if (erro.constraint === 'usuario_firebase_uid_key') {
        const usuario = await buscarPorFirebaseUid(firebase.uid)
        return res.json({ token: firebase.emailVerificado ? emitirToken(usuario.id) : null })
      }
      if (erro.constraint === 'usuario_cpf_key') throw new ErroHttp(409, 'cpf já cadastrado')
      throw new ErroHttp(409, 'e-mail já cadastrado')
    }
  })

  return rotas
}

function nomeValidoOuNada(nome) {
  const resultado = campoNome.safeParse(nome)
  return resultado.success ? resultado.data : undefined
}
