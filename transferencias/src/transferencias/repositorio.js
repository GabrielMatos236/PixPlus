import { pool } from '../db.js'

// td q o transferencias grava ou le no banco passa por aqui
// a transferencia nasce pendente -> chama o contas -> concluir com evento na outbox ou falhar com motivo
// se o contas tiver fora do ar ela fica pendente e a rotina de pendentes resolve dps

// o postgres da erro com id q n é uuid e isso virava 500
// conferindo antes o "GET /transferencias/abc" so vira 404
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

// cria a transferencia, comeca 'pendente' pelo DEFAULT da tabela
export async function criarPendente({
  chaveIdempotencia,
  usuarioOrigem,
  contaOrigem,
  usuarioDestino,
  contaDestino,
  chaveDestino,
  valor,
}) {
  const { rows } = await pool.query(
    `INSERT INTO transferencia
       (chave_idempotencia, usuario_origem, conta_origem, usuario_destino, conta_destino, chave_destino, valor)
     VALUES ($1, $2, $3, $4, $5, $6, $7)
     RETURNING *`,
    [chaveIdempotencia, usuarioOrigem, contaOrigem, usuarioDestino, contaDestino, chaveDestino, valor],
  )
  return rows[0]
}

// muda pra concluida e grava o evento na outbox NA MSM TRANSAÇÃO
// ou entram os dois ou nenhum, nunca tem pix concluido sem aviso nem aviso de pix q n concluiu
// isso é o transactional outbox, dps o worker le e entrega pro notificacoes
// o WHERE status = 'pendente' impede concluir 2x, se ja saiu de pendente devolve null
export async function concluir(id) {
  const client = await pool.connect()
  try {
    await client.query('BEGIN')

    const { rows } = await client.query(
      `UPDATE transferencia SET status = 'concluida'
       WHERE id = $1 AND status = 'pendente'
       RETURNING *`,
      [id],
    )
    const transferencia = rows[0]
    if (!transferencia) {
      await client.query('ROLLBACK')
      return null
    }

    // os 6 campos do contrato, se faltar algum o notificacoes recusa
    const dados = {
      transferencia_id: transferencia.id,
      usuario_origem: transferencia.usuario_origem,
      usuario_destino: transferencia.usuario_destino,
      chave_destino: transferencia.chave_destino,
      valor: transferencia.valor,
      concluida_em: transferencia.atualizada_em.toISOString(), // o trigger acabou de gravar o now() aqui
    }
    await client.query(
      `INSERT INTO outbox (tipo, dados) VALUES ('transferencia.concluida', $1)`,
      [dados],
    )

    await client.query('COMMIT')
    return transferencia
  } catch (erro) {
    await client.query('ROLLBACK')
    throw erro
  } finally {
    client.release()
  }
}

// o contas recusou, tipo saldo insuficiente, entao grava o motivo pro GET mostrar dps
// msm trava de status do concluir
export async function falhar(id, motivo) {
  const { rows } = await pool.query(
    `UPDATE transferencia SET status = 'falhou', motivo_falha = $2
     WHERE id = $1 AND status = 'pendente'
     RETURNING *`,
    [id, motivo],
  )
  return rows[0] ?? null
}

// repetição de pix é msm chave do msm usuario, UNIQUE no banco
// a msm chave com outra pessoa é outro pix
export async function buscarPorChaveIdempotencia(usuarioOrigem, chaveIdempotencia) {
  const { rows } = await pool.query(
    'SELECT * FROM transferencia WHERE usuario_origem = $1 AND chave_idempotencia = $2',
    [usuarioOrigem, chaveIdempotencia],
  )
  return rows[0] ?? null
}

export async function buscarPorId(id) {
  if (!UUID.test(id)) return null
  const { rows } = await pool.query('SELECT * FROM transferencia WHERE id = $1', [id])
  return rows[0] ?? null
}

// --- rotina de pendentes
// pega as pendentes paradas a mais de 1 minuto e RESERVA, o UPDATE poe atualizada_em = agora
// daí nenhuma replica pega de novo antes de 1 minuto
// o FOR UPDATE SKIP LOCKED faz replicas rodando junto pegarem lotes diferentes sem uma esperar a outra
// e nenhum lock fica preso enquanto chama o contas
export async function reservarPendentes(lote = 50) {
  const { rows } = await pool.query(
    `UPDATE transferencia SET atualizada_em = now()
     WHERE id IN (
       SELECT id FROM transferencia
       WHERE status = 'pendente' AND atualizada_em < now() - interval '1 minute'
       ORDER BY atualizada_em
       LIMIT $1
       FOR UPDATE SKIP LOCKED
     )
     RETURNING *`,
    [lote],
  )
  return rows
}
