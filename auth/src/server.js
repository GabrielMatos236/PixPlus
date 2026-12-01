import { config } from './config.js'
import { pool } from './db.js'
import { criarApp } from './app.js'

// aqui sobe o servidor de vdd. 0.0.0.0 pra aceitar conexao de fora do container
const servidor = criarApp().listen(config.PORT, '0.0.0.0', () => {
  console.log(`[auth] no ar na porta ${config.PORT}`)
})

// desligamento educado (graceful shutdown), qnd o docker manda parar ele termina as
// requisições q tao no meio e fecha as conexoes com o banco antes de sair
function desligar(sinal) {
  console.log(`[auth] recebi ${sinal}, desligando`)
  servidor.close(async () => {
    await pool.end()
    process.exit(0)
  })
}

// SIGTERM é o q o docker manda no docker stop, SIGINT é o ctrl+c no terminal
process.on('SIGTERM', desligar)
process.on('SIGINT', desligar)
