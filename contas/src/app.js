import express from 'express'
import cors from 'cors'
import { config } from './config.js'
import { pool } from './db.js'
import { tratarErros } from './erros.js'
import { recusarCaractereNulo } from './caractereNulo.js'
import { rotasContas } from './contas/rotas.js'

// monta o app sem abrir porta pros testes usarem o msm app sem subir servidor
export function criarApp() {
  const app = express()
  app.disable('x-powered-by') // esconde q é express, n tem pq contar isso pra atacante
  app.use(cors({
    origin: config.CORS_ORIGINS, // so quem ta na lista chama a api pelo navegador
    optionsSuccessStatus: 200,
  }))
  // le o corpo em json com limite de 10kb pra ninguem mandar um corpo gigante e travar tudo
  app.use(express.json({ limit: '10kb' }))
  app.use(recusarCaractereNulo) // logo dps do json pq ai o corpo ja ta lido

  // rota de saude sem token, pra saber se o servico e o banco tao de pé
  app.get('/contas/saude', async (req, res) => {
    await pool.query('SELECT 1')
    res.json({ servico: 'contas', banco: true })
  })

  app.use(rotasContas)

  // chegou aqui é pq nenhuma rota pegou, entao 404
  app.use((req, res) => res.status(404).json({ erro: 'rota não encontrada' }))
  app.use(tratarErros) // sempre por ultimo senao n pega os erros das rotas
  return app
}