import express from 'express'
import cors from 'cors'
import { config } from './config.js'
import { pool } from './db.js'
import { rotasUsuarios } from './usuarios/rotas.js'
import { criarRotasFirebase } from './usuarios/rotasFirebase.js'
import { criarVerificadorFirebase } from './firebase/verificador.js'
import { tratarErros } from './erros.js'
import { recusarCaractereNulo } from './caractereNulo.js'

// monta o app sem abrir porta, assim os testes usam o msm app sem precisar subir servidor
// nos testes passa um verificador do firebase falso, em producao vale o de vdd
// (isso é injeção de dependencia, da pra trocar a peça sem mexer no resto)
export function criarApp({
  verificarTokenFirebase = criarVerificadorFirebase(config.FIREBASE_PROJECT_ID),
} = {}) {
  const app = express()
  app.disable('x-powered-by') // tira o cabeçalho q fala q é express, n tem pq contar isso pra atacante
  app.use(cors({
    origin: config.CORS_ORIGINS, // so as origens da lista podem chamar a api pelo navegador
    optionsSuccessStatus: 200,
  }))
  // le o corpo em json. limite de 10kb pra ninguem mandar um corpo gigante e travar o servico
  app.use(express.json({ limit: '10kb' }))
  app.use(recusarCaractereNulo) // tem q vir logo dps do json, ai o corpo ja ta lido

  // rota de saude, serve pra saber se o servico ta de pé e se o banco responde
  app.get('/auth/saude', async (req, res) => {
    await pool.query('SELECT 1')
    res.json({ servico: 'auth', banco: true })
  })

  // cadastro/login com senha e as rotas do firebase
  app.use(rotasUsuarios)
  app.use(criarRotasFirebase(verificarTokenFirebase))

  // se chegou aqui nenhuma rota pegou, entao 404
  app.use((req, res) => res.status(404).json({ erro: 'rota não encontrada' }))
  app.use(tratarErros) // middleware de erro sempre por ultimo, senao n pega os erros das rotas
  return app
}
