import express from 'express'
import cors from 'cors'
import { config } from './config.js'
import { pool } from './db.js'
import { rotasUsuarios } from './usuarios/rotas.js'
import { criarRotasFirebase } from './usuarios/rotasFirebase.js'
import { criarVerificadorFirebase } from './firebase/verificador.js'
import { tratarErros } from './erros.js'
import { recusarCaractereNulo } from './caractereNulo.js'

// monta o app sem abrir porta pros testes usarem o msm app sem subir servidor
// nos testes vai um verificador do firebase falso e em producao o de vdd -> injeção de dependencia
export function criarApp({
  verificarTokenFirebase = criarVerificadorFirebase(config.FIREBASE_PROJECT_ID),
} = {}) {
  const app = express()
  app.disable('x-powered-by') // esconde q é express, n tem pq contar isso pra atacante
  app.use(cors({
    origin: config.CORS_ORIGINS, // so quem ta na lista chama a api pelo navegador
    optionsSuccessStatus: 200,
  }))
  // le o corpo em json com limite de 10kb pra ninguem mandar um corpo gigante e travar tudo
  app.use(express.json({ limit: '10kb' }))
  app.use(recusarCaractereNulo) // logo dps do json pq ai o corpo ja ta lido

  // rota de saude, pra saber se o servico ta de pé e se o banco responde
  app.get('/auth/saude', async (req, res) => {
    await pool.query('SELECT 1')
    res.json({ servico: 'auth', banco: true })
  })

  // cadastro e login com senha e as rotas do firebase
  app.use(rotasUsuarios)
  app.use(criarRotasFirebase(verificarTokenFirebase))

  // chegou aqui é pq nenhuma rota pegou, entao 404
  app.use((req, res) => res.status(404).json({ erro: 'rota não encontrada' }))
  app.use(tratarErros) // sempre por ultimo senao n pega os erros das rotas
  return app
}
