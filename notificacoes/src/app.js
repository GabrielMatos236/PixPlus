import express from 'express'
import cors from 'cors'
import { config } from './config.js'
import { pool } from './db.js'
import { criarValidarToken } from './autenticacao/validarToken.js'
import { tratarErros } from './erros.js'
import {
  rotasNotificacoes,
  rotasEventos,
} from './notificacoes/rotas.js'

// monta o app sem abrir porta, assim os testes usam o msm app sem subir servidor
export function criarApp() {
  const app = express()

  app.disable('x-powered-by')

  app.use(cors({
    origin: config.CORS_ORIGINS,
    optionsSuccessStatus: 200,
  }))

  // le o corpo em json, aqui o limite é 100kb (nos outros servicos é 10kb)
  app.use(express.json({ limit: '100kb' }))

  // rota de saude. se o banco cair responde 503 em vez de estourar 500
  app.get('/notificacoes/saude', async (req, res) => {
    try {
      await pool.query('SELECT 1')

      res.json({
        servico: 'notificacoes',
        banco: true,
      })
    } catch (erro) {
      console.error('[notificacoes] falha na conexão com o banco:', erro)

      res.status(503).json({
        servico: 'notificacoes',
        banco: false,
      })
    }
  })

  const validarToken = criarValidarToken(config.JWT_SECRET)

  // as rotas do usuario passam pelo validarToken. as /interno sao so pro worker do transferencias
  // e o nginx n deixa /interno chegar de fora, so circula dentro da rede do docker
  app.use('/notificacoes', validarToken, rotasNotificacoes)
  app.use('/interno/eventos', rotasEventos)

  app.use((req, res) => {
    res.status(404).json({ erro: 'rota não encontrada' })
  })

  app.use(tratarErros) // sempre por ultimo

  return app
}