import express from 'express'
import cors from 'cors'
import { config } from './config.js'
import { pool } from './db.js'
import { tratarErros } from './erros.js'
import { recusarCaractereNulo } from './caractereNulo.js'
import { rotasTransferencias } from './transferencias/rotas.js'

// monta o app sem abrir porta, assim os testes usam o msm app sem subir servidor
export function criarApp() {
  const app = express()
  app.disable('x-powered-by') // n conta pra ninguem q é express
  app.use(cors({
    origin: config.CORS_ORIGINS, // so as origens da lista chamam pelo navegador
    optionsSuccessStatus: 200,
  }))
  // le o corpo em json, limite de 10kb pra ninguem mandar um corpo gigante
  app.use(express.json({ limit: '10kb' }))
  app.use(recusarCaractereNulo) // tem q vir logo dps do json, ai o corpo ja ta lido

  app.get('/transferencias/saude', async (req, res) => {
    await pool.query('SELECT 1')
    res.json({ servico: 'transferencias', banco: true })
  })

  // vem dps da saude pq as rotas do pix exigem token e a saude n
  app.use(rotasTransferencias)

  app.use((req, res) => res.status(404).json({ erro: 'rota não encontrada' }))
  // nenhuma rota pegou ali em cima vira 404, e o de erro sempre por ultimo
  app.use(tratarErros)
  return app
}
