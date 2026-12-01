import { config } from './config.js'
import { pool } from './db.js'
import { criarApp } from './app.js'
import { iniciarRotinaDePendentes } from './pendentes/rotina.js'

// sobe o servidor de vdd. 0.0.0.0 pra aceitar conexao de fora do container
const servidor = criarApp().listen(config.PORT, '0.0.0.0', () => {
  console.log(`[transferencias] no ar na porta ${config.PORT}`)
})

// a cada minuto termina os pix q ficaram pendentes (src/pendentes/rotina.js)
// fica aqui e n no app pros testes n ligarem esse relogio sozinhos
const rotina = iniciarRotinaDePendentes()

// desligamento educado, qnd o docker manda parar ele termina as requisições q tao
// no meio e a rodada da rotina, e so dps fecha as conexoes com o banco e sai
function desligar(sinal) {
  console.log(`[transferencias] recebi ${sinal}, desligando`)
  servidor.close(async () => {
    await rotina.parar()
    await pool.end()
    process.exit(0)
  })
}

// SIGTERM é o q o docker manda no docker stop, SIGINT é o ctrl+c
process.on('SIGTERM', desligar)
process.on('SIGINT', desligar)
