import { getApps, initializeApp } from 'firebase-admin/app'
import { getAuth } from 'firebase-admin/auth'
import { ErroHttp } from '../erros.js'

// confere o token q o front recebe do firebase dps do login (google ou e-mail e senha)
//
// o firebase-admin confere a assinatura com as chaves publicas do google, a validade
// e se o token é desse projeto. pra isso so precisa do id do projeto, nenhuma
// chave secreta fica no nosso servidor
//
// devolve so oq o auth usa { uid, email, nome, emailVerificado }
// nos testes esse verificador é trocado por um falso (criarApp({ verificarTokenFirebase }))

// o firebase-admin devolve o msm codigo (auth/argument-error) pra token ruim e pra
// "n consegui buscar as chaves do google", so a mensagem diferencia os dois casos
// sem isso o google fora do ar ia virar "token invalido" e o usuario ia achar q errou
const FALHA_NA_REDE = /^Error (while making request|fetching public keys)/

export function criarVerificadorFirebase(projectId) {
  // sem projectId devolve um verificador q sempre responde 503, o resto do auth segue funcionando
  if (!projectId) {
    return async function firebaseNaoConfigurado() {
      throw new ErroHttp(503, 'login pelo firebase não configurado no servidor')
    }
  }

  // um app do firebase-admin por projeto, reaproveitado se o criarApp rodar de novo (nos testes roda varias vezes)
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
      email: token.email?.trim().toLowerCase(), // a tabela so aceita e-mail minusculo
      nome: token.name, // vem no login com google, no e-mail e senha geralmente n vem
      // true so dps q a pessoa clicou no link q o firebase mandou por e-mail
      // vem dentro do token assinado, entao o front n consegue mentir sobre isso
      emailVerificado: token.email_verified === true,
    }
  }
}
