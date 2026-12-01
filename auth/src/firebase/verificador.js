import { getApps, initializeApp } from 'firebase-admin/app'
import { getAuth } from 'firebase-admin/auth'
import { ErroHttp } from '../erros.js'

// confere o token q o front recebe do firebase dps do login, pelo google ou e-mail e senha
// o firebase-admin confere assinatura, validade e se é desse projeto com as chaves publicas do google
// so precisa do id do projeto, nenhum segredo fica com a gente
// nos testes ele é trocado por um falso

// o firebase-admin devolve o msm codigo pra token ruim e pra google fora do ar, so a mensagem muda
// sem isso o google caido virava "token invalido" e a pessoa ia achar q errou
const FALHA_NA_REDE = /^Error (while making request|fetching public keys)/

export function criarVerificadorFirebase(projectId) {
  // sem projectId sempre responde 503 mas o resto do auth continua funcionando
  if (!projectId) {
    return async function firebaseNaoConfigurado() {
      throw new ErroHttp(503, 'login pelo firebase não configurado no servidor')
    }
  }

  // um app do firebase-admin por projeto, reaproveita se o criarApp rodar de novo q nem nos testes
  const nomeApp = `pixplus-${projectId}`
  const app = getApps().find((a) => a.name === nomeApp) ?? initializeApp({ projectId }, nomeApp)
  const auth = getAuth(app)

  return async function verificarTokenFirebase(idToken) {
    let token
    try {
      token = await auth.verifyIdToken(idToken)
    } catch (erro) {
      if (FALHA_NA_REDE.test(erro.message ?? '')) {
        console.error('[auth] não consegui buscar as chaves do Google:', erro.message)
        throw new ErroHttp(503, 'firebase indisponível, tente de novo')
      }
      if (erro.code?.startsWith('auth/')) {
        throw new ErroHttp(401, 'token do firebase inválido ou expirado')
      }
      throw erro
    }

    return {
      uid: token.uid,
      email: token.email?.trim().toLowerCase(), // a tabela so aceita minusculo
      nome: token.name, // vem no login com google, no e-mail e senha quase nunca
      // true so dps q a pessoa clicou no link do e-mail
      // ta dentro do token assinado entao o front n tem como mentir
      emailVerificado: token.email_verified === true,
    }
  }
}
