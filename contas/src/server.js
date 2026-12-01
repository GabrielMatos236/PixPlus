import { config } from './config.js'
import { pool } from './db.js'
import { criarApp } from './app.js'

// subir o servidor 0.0.0.0 pra conectar de fora do container
const servidor = criarApp().listen(config.PORT, '0.0.0.0', () => {
  console.log(`[contas] no ar na porta ${config.PORT}`)
})

// tudo isso pra desligar o servidor sem quebrar ele antes
function desligar(sinal) {
  console.log(`[contas] recebi ${sinal}, desligando`)
  servidor.close(async () => {
    await pool.end()
    process.exit(0)
  })
}

// "SIGTERM" é que nem o Control C num terminal :o
process.on('SIGTERM', desligar)
process.on('SIGINT', desligar)
