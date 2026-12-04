import { config } from './config.js'
import { pool } from './db.js'
import { criarApp } from './app.js'
import { iniciarRotinaDePendentes } from './pendentes/rotina.js'

const servidor = criarApp().listen(config.PORT, '0.0.0.0', () => {
  console.log(`[transferencias] no ar na porta ${config.PORT}`)
})

const rotina = iniciarRotinaDePendentes()

function desligar(sinal) {
  console.log(`[transferencias] recebi ${sinal}, desligando`)
  servidor.close(async () => {
    await rotina.parar()
    await pool.end()
    process.exit(0)
  })
}

process.on('SIGTERM', desligar)
process.on('SIGINT', desligar)
