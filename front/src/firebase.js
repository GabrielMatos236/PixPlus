import { initializeApp } from 'firebase/app'
import { getAuth } from 'firebase/auth'

// configura o sdk do firebase, q a gente usa so pro login (google e e-mail/senha)
// as chaves vem do front/.env.local (o vite so expoe variavel q comeca com VITE_)
// sem o .env.local o sdk quebra ao iniciar, o 'sem-config' evita a tela em branco
// e o login mostra um erro na tela em vez disso
// obs essa apiKey n é segredo, ela vai pro navegador msm. quem protege é a config do firebase
const app = initializeApp({
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || 'sem-config',
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || 'zync-f802d.firebaseapp.com',
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || 'zync-f802d',
  appId: import.meta.env.VITE_FIREBASE_APP_ID || 'sem-config',
})

// exporta o auth pra todas as telas usarem a msm instancia
export const auth = getAuth(app)