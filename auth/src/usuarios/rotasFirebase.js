import { Router } from 'express'
import { campoNome, esquemaFirebase, validar } from './validacao.js'
import { buscarPorEmail, buscarPorFirebaseUid, criarUsuarioFirebase } from './repositorio.js'
import { emitirToken } from '../autenticacao/emitirToken.js'
import { ErroHttp } from '../erros.js'

const DUPLICADO = '23505' // codigo do postgres qnd estoura um UNIQUE

// POST /auth/firebase -> troca o token do firebase pelo nosso jwt
// o verificador vem do criarApp pros testes usarem um falso sem internet
export function criarRotasFirebase(verificarTokenFirebase) {
  const rotas = Router()

  rotas.post('/auth/firebase', async (req, res) => {
    const corpo = validar(esquemaFirebase, req.body)
    const firebase = await verificarTokenFirebase(corpo.idToken) // se der errado ja joga 401 ou 503

    // 1. ja entrou antes entao so devolve o token e ignora nome e cpf
    //    e-mail n confirmado n entra, o front ja confere mas quem chama a api direto pelo curl passaria
    const existente = await buscarPorFirebaseUid(firebase.uid)
    if (existente) {
      if (!firebase.emailVerificado) throw new ErroHttp(403, 'confirme seu e-mail antes de entrar')
      return res.json({ token: emitirToken(existente.id) })
    }

    // 2. primeiro acesso. os "nao" q n dependem da pessoa vem antes
    //    pra ela n preencher tudo e so dps descobrir q n dava
    if (!firebase.email) throw new ErroHttp(422, 'a conta do firebase precisa ter e-mail')
    if (await buscarPorEmail(firebase.email)) throw new ErroHttp(409, 'e-mail já cadastrado')

    // no google o nome vem no token, se n vier ou vier errado pede pro front
    const nome = corpo.nome ?? nomeValidoOuNada(firebase.nome)
    const faltando = []
    if (!nome) faltando.push({ campo: 'nome', mensagem: 'informe o nome' })
    if (!corpo.cpf) faltando.push({ campo: 'cpf', mensagem: 'informe o cpf' })
    // 422 com o q falta pro front saber quais campos pedir
    if (faltando.length > 0) throw new ErroHttp(422, 'complete o cadastro', faltando)

    try {
      const usuario = await criarUsuarioFirebase({
        nome,
        email: firebase.email,
        cpf: corpo.cpf,
        firebaseUid: firebase.uid,
      })
      // o usuario é criado ANTES de confirmar o e-mail mas o token so sai dps de confirmar
      // senao dava pra cadastrar com e-mail dos outros e ja sair usando
      res.status(201).json({ token: firebase.emailVerificado ? emitirToken(usuario.id) : null })
    } catch (erro) {
      if (erro.code !== DUPLICADO) throw erro

      // clique duplo no primeiro acesso, o outro pedido ja criou o usuario entao so entra com ele
      // o erro.constraint fala qual UNIQUE estourou, se foi uid, cpf ou e-mail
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

// msm regra do cadastro pro nome do google, se n passar volta undefined
function nomeValidoOuNada(nome) {
  const resultado = campoNome.safeParse(nome)
  return resultado.success ? resultado.data : undefined
}
