import { chamar } from './api'

// troca o token do firebase pelo nosso jwt (POST /auth/firebase) e guarda no localStorage
// o firebase so prova quem a pessoa é, quem libera o acesso aos nossos servicos é o nosso jwt
// tokenNovo = pede um token novo pro firebase em vez de usar o guardado. precisa disso logo
// dps de confirmar o e-mail, pq o token guardado ainda diz email_verified = false
export async function entrarNoZync(usuarioFirebase, extras = {}, tokenNovo = false) {
  const idToken = await usuarioFirebase.getIdToken(tokenNovo)
  const dados = await chamar('/auth/firebase', { metodo: 'POST', corpo: { idToken, ...extras } })
  // no cadastro o token vem null, o auth so entrega o nosso jwt dps q o e-mail é confirmado
  if (dados.token) localStorage.setItem('token', dados.token)
}

// traduz os erros do firebase pra msg pro usuario
// erro do firebase tem "code", os do nosso back n tem e ja vem com a msg pronta no err.message
export function mensagemFirebase(err) {
  const mensagens = {
    'auth/invalid-credential': 'E-mail ou senha incorretos',
    'auth/email-already-in-use': 'E-mail já cadastrado',
    'auth/weak-password': 'A senha deve ter no mínimo 8 caracteres',
    'auth/invalid-email': 'E-mail inválido',
    'auth/too-many-requests': 'Muitas tentativas. Tente novamente mais tarde.',
    'auth/network-request-failed': 'Falha na conexão. Tente novamente.',
    // esses 3 sao erro de configuração nossa, n do usuario. se aparecer no dev geralmente é
    // login desligado no console do firebase, endereço n liberado la, ou falta o front/.env.local
    'auth/operation-not-allowed': 'Login indisponível no momento',
    'auth/unauthorized-domain': 'Login indisponível neste endereço',
    'auth/invalid-api-key': 'Login indisponível no momento',
    'auth/missing-email': 'Informe o e-mail',
    'auth/missing-password': 'Informe a senha',
  }
  // codigo do firebase q n ta na lista vira msg generica, pq a msg original vem em ingles e tecnica
  return mensagens[err.code] ?? (err.code ? 'Algo deu errado. Tente novamente.' : err.message)
}
