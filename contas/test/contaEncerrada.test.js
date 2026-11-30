// Conta encerrada não pode receber dinheiro, nem quando o dinheiro chega
// AO MESMO TEMPO que o DELETE. Antes da correção (QA 26/11, item 1), a conferência
// de encerrada_em era feita fora da transação que gravava o lançamento, e um
// depósito ou Pix que corria junto com o DELETE entrava numa conta já encerrada.
import { test, before, beforeEach, after } from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import request from 'supertest'
import { app, pool, limparBanco, novoUsuario } from './apoio.js'

let servidor
let url

// Servidor ouvindo de verdade: assim as chamadas simultâneas chegam juntas no banco.
before(async () => {
  servidor = app.listen(0)
  await new Promise((resolve) => servidor.once('listening', resolve))
  url = `http://127.0.0.1:${servidor.address().port}`
})

beforeEach(limparBanco)

after(async () => {
  await new Promise((resolve) => servidor.close(resolve))
  await pool.end()
})

async function novaConta(usuarioId = randomUUID(), saldo = 0) {
  const { rows: [conta] } = await pool.query(
    'INSERT INTO conta (usuario_id, chave_pix) VALUES ($1, $2) RETURNING id',
    [usuarioId, randomUUID()],
  )
  if (saldo) {
    await pool.query("INSERT INTO lancamento (conta_id, tipo, valor) VALUES ($1, 'credito', $2)", [conta.id, saldo])
  }
  return conta.id
}

async function estado(contaId) {
  const { rows: [linha] } = await pool.query(
    `SELECT c.encerrada_em,
            COALESCE(SUM(CASE WHEN l.tipo = 'credito' THEN l.valor ELSE -l.valor END), 0)::int AS saldo
     FROM conta c LEFT JOIN lancamento l ON l.conta_id = c.id
     WHERE c.id = $1 GROUP BY c.id`,
    [contaId],
  )
  return linha
}

function chamar(metodo, caminho, autorizacao, corpo) {
  return fetch(`${url}${caminho}`, {
    method: metodo,
    headers: { 'Content-Type': 'application/json', ...(autorizacao && { Authorization: autorizacao }) },
    body: corpo ? JSON.stringify(corpo) : undefined,
  })
}

test('depósito junto com o DELETE: nunca sobra dinheiro em conta encerrada', async () => {
  for (let rodada = 0; rodada < 20; rodada++) {
    await limparBanco()
    const usuario = novoUsuario()
    const conta = await novaConta(usuario.id)

    await Promise.all([
      chamar('DELETE', `/contas/${conta}`, usuario.autorizacao),
      chamar('POST', `/contas/${conta}/depositos`, usuario.autorizacao, { valor: 5000 }),
    ])

    const { encerrada_em, saldo } = await estado(conta)
    // Ou o depósito entrou antes (DELETE recusou e a conta segue aberta com 5000),
    // ou o DELETE ganhou (depósito recusado e saldo 0). Encerrada com saldo, nunca.
    assert.ok(!(encerrada_em && saldo !== 0), `rodada ${rodada}: encerrada com saldo ${saldo}`)
  }
})

test('Pix chegando junto com o DELETE: nunca sobra dinheiro em conta encerrada', async () => {
  for (let rodada = 0; rodada < 20; rodada++) {
    await limparBanco()
    const origem = await novaConta(randomUUID(), 10000)
    const usuario = novoUsuario()
    const destino = await novaConta(usuario.id)

    const pix = Array.from({ length: 10 }, () =>
      chamar('POST', '/interno/movimentacoes', null, {
        transferencia_id: randomUUID(),
        conta_origem: origem,
        conta_destino: destino,
        valor: 100,
      }),
    )
    await Promise.all([...pix, chamar('DELETE', `/contas/${destino}`, usuario.autorizacao)])

    const { encerrada_em, saldo } = await estado(destino)
    assert.ok(!(encerrada_em && saldo !== 0), `rodada ${rodada}: encerrada com saldo ${saldo}`)
  }
})

test('Pix novo para conta encerrada: 422 e nada é gravado', async () => {
  const origem = await novaConta(randomUUID(), 10000)
  const destino = await novaConta()
  await pool.query('UPDATE conta SET encerrada_em = NOW() WHERE id = $1', [destino])

  const res = await request(app).post('/interno/movimentacoes').send({
    transferencia_id: randomUUID(),
    conta_origem: origem,
    conta_destino: destino,
    valor: 500,
  })

  assert.equal(res.status, 422)
  assert.equal(res.body.erro, 'conta de destino encerrada')
  assert.equal((await estado(origem)).saldo, 10000)
  assert.equal((await estado(destino)).saldo, 0)
})

test('Pix saindo de conta encerrada: 422', async () => {
  const origem = await novaConta(randomUUID(), 10000)
  const destino = await novaConta()
  await pool.query('UPDATE conta SET encerrada_em = NOW() WHERE id = $1', [origem])

  const res = await request(app).post('/interno/movimentacoes').send({
    transferencia_id: randomUUID(),
    conta_origem: origem,
    conta_destino: destino,
    valor: 500,
  })

  assert.equal(res.status, 422)
  assert.equal(res.body.erro, 'conta de origem encerrada')
})

test('repetir um Pix já lançado continua devolvendo o resultado, mesmo com a conta encerrada depois', async () => {
  const origem = await novaConta(randomUUID(), 10000)
  const destino = await novaConta()
  const corpo = { transferencia_id: randomUUID(), conta_origem: origem, conta_destino: destino, valor: 500 }

  const primeira = await request(app).post('/interno/movimentacoes').send(corpo)
  assert.equal(primeira.status, 201)

  // O dono tira o dinheiro (débito direto, só para zerar) e encerra
  await pool.query("INSERT INTO lancamento (conta_id, tipo, valor) VALUES ($1, 'debito', 500)", [destino])
  await pool.query('UPDATE conta SET encerrada_em = NOW() WHERE id = $1', [destino])

  const repetida = await request(app).post('/interno/movimentacoes').send(corpo)
  assert.equal(repetida.status, 201)
  assert.equal(repetida.body.saldo_origem, 9500)
  assert.equal((await estado(destino)).saldo, 0) // não lançou de novo
})
