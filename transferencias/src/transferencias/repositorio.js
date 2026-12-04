import { pool } from '../db.js'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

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

    const dados = {
      transferencia_id: transferencia.id,
      usuario_origem: transferencia.usuario_origem,
      usuario_destino: transferencia.usuario_destino,
      chave_destino: transferencia.chave_destino,
      valor: transferencia.valor,
      concluida_em: transferencia.atualizada_em.toISOString(),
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

export async function falhar(id, motivo) {
  const { rows } = await pool.query(
    `UPDATE transferencia SET status = 'falhou', motivo_falha = $2
     WHERE id = $1 AND status = 'pendente'
     RETURNING *`,
    [id, motivo],
  )
  return rows[0] ?? null
}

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
