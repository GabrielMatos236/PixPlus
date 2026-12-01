// worker da outbox, dona pessoa D e revisão pessoa C
// roda num container separado da api (msm codigo, outro comando no compose)
// fica num loop infinito lendo a outbox e entregando os eventos pro notificacoes
import { setTimeout as esperar } from 'node:timers/promises'
import { pool } from '../db.js'
import { processarLote } from './processarLote.js'

const urlNotificacoes =
  process.env.NOTIFICACOES_URL || 'http://notificacoes:3000'

// confere a url logo na subida, se tiver errada nem começa
const endereco = new URL(urlNotificacoes)

if (!['http:', 'https:'].includes(endereco.protocol)) {
  throw new Error('NOTIFICACOES_URL deve usar http ou https')
}

// vira false qnd chega o sinal de parar, ai o loop termina o lote atual e sai
let executando = true

function solicitarParada(sinal) {
  console.log(`[worker] recebi ${sinal}, encerrando após o lote atual`)
  executando = false
}

process.once('SIGTERM', () => solicitarParada('SIGTERM'))
process.once('SIGINT', () => solicitarParada('SIGINT'))

async function iniciar() {
  console.log('[worker] iniciado')

  try {
    while (executando) {
      try {
        const resultado = await processarLote(urlNotificacoes)

        if (resultado.encontrados > 0) {
          console.log(
            `[worker] processados: ${resultado.processados}, ` +
            `falhas: ${resultado.falhas}`,
          )
        } else if (executando) {
          // outbox vazia, espera 1s antes de olhar de novo pra n ficar martelando o banco
          await esperar(1000)
        }
      } catch (erro) {
        console.error('[worker] falha ao processar lote:', erro)

        if (executando) {
          await esperar(2000) // deu erro no lote todo (ex banco fora), espera um pouco mais
        }
      }
    }
  } finally {
    await pool.end()
    console.log('[worker] encerrado')
  }
}

iniciar().catch((erro) => {
  console.error('[worker] falha ao encerrar:', erro)
  process.exitCode = 1
})
