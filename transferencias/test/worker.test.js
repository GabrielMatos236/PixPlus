// worker da outbox, oq acontece com o evento qnd a entrega falha
// regra da etapa 4, com o notificacoes fora do ar o pix continua, e qnd ele sobe de
// novo TODOS os avisos chegam. por isso queda (rede, timeout, 5xx) nunca tira o
// evento de 'pendente', por mais longa q seja. so evento RECUSADO (4xx) vira
// 'erro' na 10a falha. antes (qa 26/11, item 2) o notificacoes fora por mais de
// uns 8,5 min fazia os eventos virarem 'erro' e os avisos nunca chegavam
import { test, before, beforeEach, after } from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import express from 'express'

// trava de segurança, os testes apagam dados entao so rodam num banco q termina com _test
const nomeBanco = new URL(process.env.DATABASE_URL ?? 'postgres://x/sem-banco').pathname.slice(1)
if (!nomeBanco.endsWith('_test')) {
  console.error(`[testes] recusei rodar no banco "${nomeBanco}". Use um banco terminado em _test.`)
  process.exit(1)
}

const { pool } = await import('../src/db.js')
const { processarLote } = await import('../src/worker/processarLote.js')

// notificacoes de mentira, responde com o status q o teste mandar
let statusResposta = 201
const recebidos = []
let servidor
let urlNotificacoes

// porta onde ninguem escuta, simula o notificacoes desligado (o fetch falha na conexao)
let urlDesligado

before(async () => {
  const app = express()
  app.use(express.json())
  app.post('/interno/eventos', (req, res) => {
    recebidos.push(req.body.id)
    res.status(statusResposta).json({})
  })
  servidor = app.listen(0)
  await new Promise((resolve) => servidor.once('listening', resolve))
  urlNotificacoes = `http://127.0.0.1:${servidor.address().port}`

  // abre e fecha um servidor so pra pegar uma porta livre e deixar ela vazia
  const temporario = express().listen(0)
  await new Promise((resolve) => temporario.once('listening', resolve))
  urlDesligado = `http://127.0.0.1:${temporario.address().port}`
  await new Promise((resolve) => temporario.close(resolve))
})

beforeEach(async () => {
  await pool.query('TRUNCATE transferencia, outbox')
  statusResposta = 201
  recebidos.length = 0
})

after(async () => {
  await new Promise((resolve) => servidor.close(resolve))
  await pool.end()
})

async function novoEvento(tentativas = 0) {
  const { rows: [{ id }] } = await pool.query(
    `INSERT INTO outbox (tipo, dados, tentativas)
     VALUES ('transferencia.concluida', $1, $2) RETURNING id`,
    [{ transferencia_id: randomUUID(), usuario_origem: randomUUID(), usuario_destino: randomUUID(), valor: 500 }, tentativas],
  )
  return id
}

async function evento(id) {
  const { rows: [linha] } = await pool.query(
    `SELECT status, tentativas, ultimo_erro,
            EXTRACT(EPOCH FROM (disponivel_em - now()))::int AS espera
     FROM outbox WHERE id = $1`,
    [id],
  )
  return linha
}

// deixa o evento disponivel de novo agora (como se a espera ja tivesse passado)
async function liberar(id) {
  await pool.query('UPDATE outbox SET disponivel_em = now() WHERE id = $1', [id])
}

test('entrega deu certo: processado', async () => {
  const id = await novoEvento()
  const resultado = await processarLote(urlNotificacoes)

  assert.deepEqual(resultado, { encontrados: 1, processados: 1, falhas: 0 })
  assert.equal((await evento(id)).status, 'processado')
  assert.deepEqual(recebidos, [id])
})

test('Notificações desligado na 10ª falha: continua pendente', async () => {
  const id = await novoEvento(9)
  await processarLote(urlDesligado)

  const { status, tentativas } = await evento(id)
  assert.equal(status, 'pendente')
  assert.equal(tentativas, 10)
})

test('Notificações com 503 na 10ª falha: continua pendente', async () => {
  statusResposta = 503
  const id = await novoEvento(9)
  await processarLote(urlNotificacoes)

  assert.equal((await evento(id)).status, 'pendente')
})

test('evento recusado (400) na 10ª falha: erro', async () => {
  statusResposta = 400
  const id = await novoEvento(9)
  await processarLote(urlNotificacoes)

  const { status, tentativas, ultimo_erro } = await evento(id)
  assert.equal(status, 'erro')
  assert.equal(tentativas, 10)
  assert.match(ultimo_erro, /HTTP 400/)
})

test('evento recusado antes da 10ª falha: ainda pendente', async () => {
  statusResposta = 400
  const id = await novoEvento(3)
  await processarLote(urlNotificacoes)

  assert.equal((await evento(id)).status, 'pendente')
})

test('a espera dobra a cada falha, mas nunca passa de 60 s', async () => {
  const curto = await novoEvento(2) // 2^2 = 4 s
  const longo = await novoEvento(30) // 2^30 s seriam 34 anos
  await processarLote(urlDesligado)

  const esperaCurta = (await evento(curto)).espera
  const esperaLonga = (await evento(longo)).espera
  assert.ok(esperaCurta >= 3 && esperaCurta <= 4, `espera curta ${esperaCurta}`)
  assert.ok(esperaLonga >= 59 && esperaLonga <= 60, `espera longa ${esperaLonga}`)
})

test('queda longa: 20 falhas seguidas e, quando Notificações volta, o aviso chega uma vez', async () => {
  const id = await novoEvento()

  for (let i = 0; i < 20; i++) {
    await processarLote(urlDesligado)
    await liberar(id)
  }
  assert.equal((await evento(id)).status, 'pendente')
  assert.equal((await evento(id)).tentativas, 20)

  await processarLote(urlNotificacoes)
  await processarLote(urlNotificacoes) // segunda rodada não entrega de novo

  assert.equal((await evento(id)).status, 'processado')
  assert.deepEqual(recebidos, [id])
})
