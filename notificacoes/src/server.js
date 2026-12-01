import { config } from './config.js'
import { pool } from './db.js'
import { criarApp } from './app.js'

// subir o servidor 0.0.0.0 pra conectar de fora do container
const servidor = criarApp().listen(config.PORT, '0.0.0.0', () => {
  console.log(`[notificacoes] no ar na porta ${config.PORT}`)
})

// trava pra n desligar 2x se chegar SIGTERM e SIGINT juntos
let desligando = false

// tudo isso pra desligar o servidor sem quebrar ele antes
function desligar(sinal) {
  if (desligando) return
  desligando = true

  console.log(`[notificacoes] recebi ${sinal}, desligando`)

  // se em 10s n fechou direitinho sai na marra
  const prazo = setTimeout(() => {
    console.error('[notificacoes] tempo de desligamento esgotado')
    process.exit(1)
  }, 10000)

  prazo.unref() // o unref faz esse timer n segurar o node ligado sozinho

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

// "SIGTERM" é que nem o Control C num terminal :o
process.on('SIGTERM', desligar)
process.on('SIGINT', desligar)