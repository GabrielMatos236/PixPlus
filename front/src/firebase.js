import { initializeApp } from 'firebase/app'
import { getAuth } from 'firebase/auth'

// configura o firebase q a gente usa so pro login, google e e-mail e senha
// as chaves vem do front/.env.local e o vite so expoe variavel com VITE_
// sem o .env.local o sdk quebrava e ficava tela branca, o 'sem-config' faz o login mostrar erro
// essa apiKey n é segredo, vai pro navegador msm
const app = initializeApp({
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || 'sem-config',
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || 'zync-f802d.firebaseapp.com',
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || 'zync-f802d',
  appId: import.meta.env.VITE_FIREBASE_APP_ID || 'sem-config',
})

// exporta o auth pra todas as telas usarem o msm
export const auth = getAuth(app)