import { config } from './config.js'
import { pool } from './db.js'
import { criarApp } from './app.js'

// sobe o servidor de vdd. 0.0.0.0 pra aceitar conexao de fora do container
const servidor = criarApp().listen(config.PORT, '0.0.0.0', () => {
  console.log(`[notificacoes] no ar na porta ${config.PORT}`)
})

// trava pra n desligar duas vezes se chegar SIGTERM e SIGINT juntos
let desligando = false

// desligamento educado, para de aceitar requisição, espera as q tao no meio e fecha o banco
function desligar(sinal) {
  if (desligando) return
  desligando = true

  console.log(`[notificacoes] recebi ${sinal}, desligando`)

  // se em 10s n conseguiu fechar direitinho, sai na marra
  const prazo = setTimeout(() => {
    console.error('[notificacoes] tempo de desligamento esgotado')
    process.exit(1)
  }, 10000)

  prazo.unref() // unref faz esse timer sozinho n segurar o node ligado

  servidor.close(async () => {
    try {
      await pool.end()
      clearTimeout(prazo)
      process.exit(0)
    } catch (erro) {
      console.error('[notificacoes] falha ao desligar:', erro)
      process.exit(1)
    }
  })
}

// SIGTERM é o q o docker manda no docker stop, SIGINT é o ctrl+c
process.on('SIGTERM', desligar)
process.on('SIGINT', desligar)