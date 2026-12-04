import { getApps, initializeApp } from 'firebase-admin/app'
import { getAuth } from 'firebase-admin/auth'
import { ErroHttp } from '../erros.js'

const FALHA_NA_REDE = /^Error (while making request|fetching public keys)/

export function criarVerificadorFirebase(projectId) {
  if (!projectId) {
    return async function firebaseNaoConfigurado() {
      throw new ErroHttp(503, 'login pelo firebase não configurado no servidor')
    }
  }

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
      email: token.email?.trim().toLowerCase(),
      nome: token.name,
      emailVerificado: token.email_verified === true,
    }
  }
}
