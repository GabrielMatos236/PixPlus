import { config } from './config.js'
import { pool } from './db.js'
import { criarApp } from './app.js'
import { iniciarRotinaDePendentes } from './pendentes/rotina.js'

// subir o servidor 0.0.0.0 pra conectar de fora do container
const servidor = criarApp().listen(config.PORT, '0.0.0.0', () => {
  console.log(`[transferencias] no ar na porta ${config.PORT}`)
})

// a cada minuto termina os pix q ficaram pendentes
// fica aqui e n no app pros testes n ligarem esse relogio sozinhos
const rotina = iniciarRotinaDePendentes()

// tudo isso pra desligar o servidor sem quebrar ele antes, ate a rodada da rotina termina
function desligar(sinal) {
  console.log(`[transferencias] recebi ${sinal}, desligando`)
  servidor.close(async () => {
    await rotina.parar()
    await pool.end()
    process.exit(0)
  })
}

// "SIGTERM" é que nem o Control C num terminal :o
process.on('SIGTERM', desligar)
process.on('SIGINT', desligar)
