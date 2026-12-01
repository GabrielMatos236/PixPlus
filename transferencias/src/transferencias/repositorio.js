import { pool } from '../db.js'

// td q o transferencias grava ou le no proprio banco passa por aqui
// o ciclo de vida de uma transferencia
//
//   criarPendente ──► (chama Contas) ──► concluir  → status concluida + evento na outbox
//                                    └─► falhar    → status falhou + motivo
//
// se o contas tiver fora do ar nenhum dos dois roda e ela fica pendente
// a rotina de pendentes (src/pendentes) reprocessa essas depois

// o postgres recusa (com erro, q virava 500) id q n tem formato de uuid
// conferindo antes o "GET /transferencias/abc" responde 404
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

// cria a transferencia, o status comeca como 'pendente' pelo DEFAULT da tabela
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

// muda o status pra concluida e grava o evento na outbox NA MSM TRANSAÇÃO
// ou entram os dois ou nenhum, entao nunca existe pix concluido sem aviso
// nem aviso de um pix q n concluiu. isso é o padrao transactional outbox
// (o worker le a outbox dps e entrega o evento pro notificacoes)
//
// o "WHERE status = 'pendente'" impede concluir duas vezes. se a transferencia
// ja saiu de pendente nada é gravado e a função devolve null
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

    // os seis campos do contrato (docs/contratos.md, "Evento transferencia.concluida")
    // o notificacoes recusa o evento se faltar algum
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

// o contas recusou (saldo insuficiente, conta sumiu), grava o motivo pro
// GET /transferencias/:id mostrar depois. msm trava de status do concluir
export async function falhar(id, motivo) {
  const { rows } = await pool.query(
    `UPDATE transferencia SET status = 'falhou', motivo_falha = $2
     WHERE id = $1 AND status = 'pendente'
     RETURNING *`,
    [id, motivo],
  )
  return rows[0] ?? null
}

// repetição de um pix = msm chave do msm usuario (UNIQUE no banco)
// a chave é de cada usuario, a msm chave usada por outra pessoa é outro pix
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

// ----- rotina de pendentes -----
//
// pega ate `lote` transferencias pendentes paradas a mais de 1 minuto e
// RESERVA cada uma, o UPDATE grava atualizada_em = agora entao nenhuma replica
// pega ela de novo antes de mais 1 minuto. o FOR UPDATE SKIP LOCKED faz duas
// replicas rodando ao msm tempo pegarem lotes diferentes sem uma esperar
// a outra (pula as linhas q ja tao travadas). nenhum lock fica preso enquanto a rotina chama o contas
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
