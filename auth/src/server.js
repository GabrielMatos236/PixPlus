import { config } from './config.js'
import { pool } from './db.js'
import { criarApp } from './app.js'

const servidor = criarApp().listen(config.PORT, '0.0.0.0', () => {
  console.log(`[auth] no ar na porta ${config.PORT}`)
})

function desligar(sinal) {
  console.log(`[auth] recebi ${sinal}, desligando`)
  servidor.close(async () => {
    await pool.end()
    process.exit(0)
  })
}

process.on('SIGTERM', desligar)
process.on('SIGINT', desligar)
