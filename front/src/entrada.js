import { chamar } from './api'

// troca o token do firebase pelo nosso jwt e guarda no localStorage
// o firebase so prova quem a pessoa é, quem libera nossos servicos é o nosso jwt
// tokenNovo pede um token novo pro firebase, precisa logo dps de confirmar o e-mail pq o guardado ainda ta com email_verified false
export async function entrarNoZync(usuarioFirebase, extras = {}, tokenNovo = false) {
  const idToken = await usuarioFirebase.getIdToken(tokenNovo)
  const dados = await chamar('/auth/firebase', { metodo: 'POST', corpo: { idToken, ...extras } })
  // no cadastro o token vem null pq o auth so entrega o jwt dps de confirmar o e-mail
  if (dados.token) localStorage.setItem('token', dados.token)
}

// traduz os erros do firebase pra msg pro usuario
// os do firebase tem "code" e os do nosso back ja vem com a msg pronta
export function mensagemFirebase(err) {
  const mensagens = {
    'auth/invalid-credential': 'E-mail ou senha incorretos',
    'auth/email-already-in-use': 'E-mail já cadastrado',
    'auth/weak-password': 'A senha deve ter no mínimo 8 caracteres',
    'auth/invalid-email': 'E-mail inválido',
    'auth/too-many-requests': 'Muitas tentativas. Tente novamente mais tarde.',
    'auth/network-request-failed': 'Falha na conexão. Tente novamente.',
    // esses 3 sao erro nosso de configuração, n do usuario
    // geralmente é login desligado no firebase, endereço n liberado ou falta o front/.env.local
    'auth/operation-not-allowed': 'Login indisponível no momento',
    'auth/unauthorized-domain': 'Login indisponível neste endereço',
    'auth/invalid-api-key': 'Login indisponível no momento',
    'auth/missing-email': 'Informe o e-mail',
    'auth/missing-password': 'Informe a senha',
  }
  // codigo q n ta na lista vira msg generica pq a original vem em ingles
  return mensagens[err.code] ?? (err.code ? 'Algo deu errado. Tente novamente.' : err.message)
}
