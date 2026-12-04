import { chamar } from './api'

export async function entrarNoZync(usuarioFirebase, extras = {}, tokenNovo = false) {
  const idToken = await usuarioFirebase.getIdToken(tokenNovo)
  const dados = await chamar('/auth/firebase', { metodo: 'POST', corpo: { idToken, ...extras } })
  if (dados.token) localStorage.setItem('token', dados.token)
}

export function mensagemFirebase(err) {
  const mensagens = {
    'auth/invalid-credential': 'E-mail ou senha incorretos',
    'auth/email-already-in-use': 'E-mail já cadastrado',
    'auth/weak-password': 'A senha deve ter no mínimo 8 caracteres',
    'auth/invalid-email': 'E-mail inválido',
    'auth/too-many-requests': 'Muitas tentativas. Tente novamente mais tarde.',
    'auth/network-request-failed': 'Falha na conexão. Tente novamente.',
    'auth/operation-not-allowed': 'Login indisponível no momento',
    'auth/unauthorized-domain': 'Login indisponível neste endereço',
    'auth/invalid-api-key': 'Login indisponível no momento',
    'auth/missing-email': 'Informe o e-mail',
    'auth/missing-password': 'Informe a senha',
  }
  return mensagens[err.code] ?? (err.code ? 'Algo deu errado. Tente novamente.' : err.message)
}
