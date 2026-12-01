import { pool } from '../db.js'
import { entregarEvento } from './entregarEvento.js'

// pega ate 50 eventos pendentes da outbox, tenta entregar cada um e marca o resultado
// td numa transação so, as linhas ficam travadas ate o COMMIT
export async function processarLote(urlNotificacoes) {
  const cliente = await pool.connect()

  try {
    await cliente.query('BEGIN')

    // FOR UPDATE SKIP LOCKED faz cada worker (se tiver mais de um) pegar eventos diferentes
    // disponivel_em <= now() pula os q tao esperando o tempo de nova tentativa
    const resultado = await cliente.query(
      `SELECT id, tipo, dados, tentativas
       FROM outbox
       WHERE status = 'pendente'
         AND disponivel_em <= now()
       ORDER BY disponivel_em, id
       LIMIT 50
       FOR UPDATE SKIP LOCKED`,
    )

    let processados = 0
    let falhas = 0

    for (const evento of resultado.rows) {
      let falhaEntrega = null

      try {
        await entregarEvento(evento, urlNotificacoes)
      } catch (erro) {
        falhaEntrega = erro
      }

      if (falhaEntrega) {
        const tentativas = evento.tentativas + 1
        // a espera dobra a cada falha (1s, 2s, 4s...) mas no maximo 60s
        // assim o notificacoes q volta dps de mt tempo fora recebe os avisos em ate 1 minuto
        const esperaSegundos = Math.min(2 ** evento.tentativas, 60)
        // so desiste (status 'erro') de evento q o notificacoes RECUSOU (4xx) 10 vezes
        // fora do ar (rede, timeout, 5xx) continua pendente pelo tempo q for,
        // é oq a etapa 4 pede ("ao subir de novo todos os avisos chegam")
        const status = falhaEntrega.recusado && tentativas >= 10 ? 'erro' : 'pendente'
        // guarda o erro (cortado em 1000 caracteres) pra dar pra investigar depois
        const mensagem = String(
          falhaEntrega.message || falhaEntrega,
        ).slice(0, 1000)

        await cliente.query(
          `UPDATE outbox
           SET tentativas = $2,
               ultimo_erro = $3,
               disponivel_em = now() + ($4 * interval '1 second'),
               status = $5
           WHERE id = $1`,
          [
            evento.id,
            tentativas,
            mensagem,
            esperaSegundos,
            status,
          ],
        )

        falhas++
      } else {
        // entregou, marca como processado e n pega mais
        await cliente.query(
          `UPDATE outbox
           SET status = 'processado',
               processado_em = now(),
               ultimo_erro = NULL
           WHERE id = $1`,
          [evento.id],
        )

        processados++
      }
    }

    await cliente.query('COMMIT')

    return {
      encontrados: resultado.rowCount,
      processados,
      falhas,
    }
  } catch (erro) {
    await cliente.query('ROLLBACK')
    throw erro
  } finally {
    cliente.release()
  }
}