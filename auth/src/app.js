import express from 'express'
import cors from 'cors'
import { config } from './config.js'
import { pool } from './db.js'
import { rotasUsuarios } from './usuarios/rotas.js'
import { criarRotasFirebase } from './usuarios/rotasFirebase.js'
import { criarVerificadorFirebase } from './firebase/verificador.js'
import { tratarErros } from './erros.js'
import { recusarCaractereNulo } from './caractereNulo.js'

export function criarApp({
  verificarTokenFirebase = criarVerificadorFirebase(config.FIREBASE_PROJECT_ID),
} = {}) {
  const app = express()
  app.disable('x-powered-by')
  app.use(cors({
    origin: config.CORS_ORIGINS,
    optionsSuccessStatus: 200,
  }))
  app.use(express.json({ limit: '10kb' }))
  app.use(recusarCaractereNulo)

  app.get('/auth/saude', async (req, res) => {
    await pool.query('SELECT 1')
    res.json({ servico: 'auth', banco: true })
  })

  app.use(rotasUsuarios)
  app.use(criarRotasFirebase(verificarTokenFirebase))

  app.use((req, res) => res.status(404).json({ erro: 'rota não encontrada' }))
  app.use(tratarErros)
  return app
}
