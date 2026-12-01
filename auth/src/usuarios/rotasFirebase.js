import { Router } from 'express'
import { campoNome, esquemaFirebase, validar } from './validacao.js'
import { buscarPorEmail, buscarPorFirebaseUid, criarUsuarioFirebase } from './repositorio.js'
import { emitirToken } from '../autenticacao/emitirToken.js'
import { ErroHttp } from '../erros.js'

const DUPLICADO = '23505' // codigo q o postgres devolve qnd viola um UNIQUE

// POST /auth/firebase, troca o token do firebase pelo nosso jwt
//
//   front ──login no Firebase──► idToken ──POST /auth/firebase──► { token } (o nosso JWT)
//
// o verificador vem de fora (do criarApp) pros testes poderem usar um falso,
// sem precisar de internet nem de projeto no firebase
export function criarRotasFirebase(verificarTokenFirebase) {
  const rotas = Router()

  rotas.post('/auth/firebase', async (req, res) => {
    const corpo = validar(esquemaFirebase, req.body)
    const firebase = await verificarTokenFirebase(corpo.idToken) // joga 401 ou 503 se der errado

    // 1. ja entrou antes, so devolve o nosso token. nome e cpf do corpo sao ignorados
    //    e-mail ainda n confirmado n entra. o front ja confere isso no login, mais
    //    quem chama a api direto (curl, postman) passaria por fora do front
    const existente = await buscarPorFirebaseUid(firebase.uid)
    if (existente) {
      if (!firebase.emailVerificado) throw new ErroHttp(403, 'confirme seu e-mail antes de entrar')
      return res.json({ token: emitirToken(existente.id) })
    }

    // 2. primeiro acesso. os "nao" q n dependem do q a pessoa digitar vem antes,
    //    pra ela n preencher nome e cpf e so dps descobrir q n ia dar
    if (!firebase.email) throw new ErroHttp(422, 'a conta do firebase precisa ter e-mail')
    if (await buscarPorEmail(firebase.email)) throw new ErroHttp(409, 'e-mail já cadastrado')

    // no login com google o nome vem no token. se n vier ou vier fora da regra, pede pro front
    const nome = corpo.nome ?? nomeValidoOuNada(firebase.nome)
    const faltando = []
    if (!nome) faltando.push({ campo: 'nome', mensagem: 'informe o nome' })
    if (!corpo.cpf) faltando.push({ campo: 'cpf', mensagem: 'informe o cpf' })
    // 422 com a lista do q falta, ai o front sabe quais campos pedir
    if (faltando.length > 0) throw new ErroHttp(422, 'complete o cadastro', faltando)

    try {
      const usuario = await criarUsuarioFirebase({
        nome,
        email: firebase.email,
        cpf: corpo.cpf,
        firebaseUid: firebase.uid,
      })
      // o cadastro acontece ANTES da pessoa confirmar o e-mail (o front cria o
      // usuario e so dps manda o link). entao o usuario é criado mas o nosso
      // token so sai com o e-mail confirmado, senao dava pra cadastrar com o
      // e-mail de outra pessoa e ja sair usando o banco
      res.status(201).json({ token: firebase.emailVerificado ? emitirToken(usuario.id) : null })
    } catch (erro) {
      if (erro.code !== DUPLICADO) throw erro

      // dois primeiros acessos da msm pessoa ao msm tempo (clique duplo), o outro
      // pedido acabou de criar o usuario, entao so entra com ele
      // o erro.constraint diz qual UNIQUE estourou, ai da pra saber se foi uid, cpf ou e-mail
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

// usa a msm regra do cadastro pro nome q vem do google, se n passar devolve undefined
function nomeValidoOuNada(nome) {
  const resultado = campoNome.safeParse(nome)
  return resultado.success ? resultado.data : undefined
}
