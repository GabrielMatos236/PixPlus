// Extrato com a chave da outra conta e filtro por tipo, e o resumo de entradas e
// saídas (hoje e últimos 6 meses). É o que as telas Início e Extrato do app usam.
import { test, beforeEach, after } from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import request from 'supertest'
import { app, pool, limparBanco, novoUsuario } from './apoio.js'

beforeEach(limparBanco)
after(() => pool.end())

async function novaConta(chave) {
  const usuario = novoUsuario()
  const { rows: [conta] } = await pool.query(
    'INSERT INTO conta (usuario_id, chave_pix) VALUES ($1, $2) RETURNING id',
    [usuario.id, chave],
  )
  return { ...usuario, contaId: conta.id }
}

// Lançamento direto no banco. "atras" empurra a data para o passado (ex.: '2 months').
async function lancar(contaId, tipo, valor, { atras = '0 seconds' } = {}) {
  await pool.query(
    `INSERT INTO lancamento (conta_id, tipo, valor, criado_em)
     VALUES ($1, $2, $3, now() - $4::interval)`,
    [contaId, tipo, valor, atras],
  )
}

function pix(origem, destino, valor) {
  return request(app).post('/interno/movimentacoes').send({
    transferencia_id: randomUUID(),
    conta_origem: origem.contaId,
    conta_destino: destino.contaId,
    valor,
  })
}

function extrato(usuario, query = '') {
  return request(app).get(`/contas/${usuario.contaId}/extrato${query}`).set('Authorization', usuario.autorizacao)
}

function verResumo(usuario) {
  return request(app).get(`/contas/${usuario.contaId}/resumo`).set('Authorization', usuario.autorizacao)
}

// ─── Extrato: contraparte ───────────────────────────────────────────────

test('extrato traz a chave Pix da outra conta em cada Pix, e null no depósito', async () => {
  const ana = await novaConta('ana@zync')
  const bia = await novaConta('bia@zync')
  await lancar(ana.contaId, 'credito', 10000) // depósito
  assert.equal((await pix(ana, bia, 2500)).status, 201)

  const daAna = (await extrato(ana)).body.lancamentos
  assert.deepEqual(
    daAna.map((l) => [l.tipo, l.valor, l.contraparte]),
    [['debito', 2500, 'bia@zync'], ['credito', 10000, null]],
  )

  const daBia = (await extrato(bia)).body.lancamentos
  assert.deepEqual(daBia.map((l) => [l.tipo, l.contraparte]), [['credito', 'ana@zync']])
})

test('contraparte é a chave ATUAL da outra conta (trocou a chave, o extrato mostra a nova)', async () => {
  const ana = await novaConta('ana@zync')
  const bia = await novaConta('bia@zync')
  await lancar(ana.contaId, 'credito', 10000)
  await pix(ana, bia, 1000)

  await pool.query("UPDATE conta SET chave_pix = 'bia.nova@zync' WHERE id = $1", [bia.contaId])

  const [pixDaAna] = (await extrato(ana)).body.lancamentos
  assert.equal(pixDaAna.contraparte, 'bia.nova@zync')
})

// ─── Extrato: filtro por tipo ───────────────────────────────────────────

test('filtro tipo=credito e tipo=debito, com total e páginas do filtro', async () => {
  const ana = await novaConta('ana@zync')
  const bia = await novaConta('bia@zync')
  await lancar(ana.contaId, 'credito', 10000)
  await lancar(ana.contaId, 'credito', 5000)
  await pix(ana, bia, 1000)

  const entradas = (await extrato(ana, '?tipo=credito&limite=1')).body
  assert.equal(entradas.total, 2)
  assert.equal(entradas.paginas, 2)
  assert.ok(entradas.lancamentos.every((l) => l.tipo === 'credito'))

  const saidas = (await extrato(ana, '?tipo=debito')).body
  assert.equal(saidas.total, 1)
  assert.deepEqual(saidas.lancamentos.map((l) => l.valor), [1000])

  const tudo = (await extrato(ana)).body
  assert.equal(tudo.total, 3)
})

test('filtro com tipo inválido: 400', async () => {
  const ana = await novaConta('ana@zync')
  const resposta = await extrato(ana, '?tipo=saque')
  assert.equal(resposta.status, 400)
})

// ─── Resumo ─────────────────────────────────────────────────────────────

test('resumo: 6 meses (do mais antigo ao atual), sem movimento aparece com zero', async () => {
  const ana = await novaConta('ana@zync')
  const { status, body } = await verResumo(ana)

  assert.equal(status, 200)
  assert.equal(body.meses.length, 6)
  assert.deepEqual(body.hoje, { entradas: 0, saidas: 0 })
  assert.ok(body.meses.every((m) => /^\d{4}-\d{2}$/.test(m.mes) && m.entradas === 0 && m.saidas === 0))

  const { rows: [{ atual }] } = await pool.query(
    "SELECT to_char(now() AT TIME ZONE 'America/Sao_Paulo', 'YYYY-MM') AS atual",
  )
  assert.equal(body.meses.at(-1).mes, atual)
})

test('resumo soma hoje e cada mês no lugar certo; mais de 6 meses atrás fica fora', async () => {
  const ana = await novaConta('ana@zync')
  const bia = await novaConta('bia@zync')
  await lancar(ana.contaId, 'credito', 10000) // hoje
  await pix(ana, bia, 2500) // hoje
  await lancar(ana.contaId, 'credito', 7000, { atras: '2 months' })
  await lancar(ana.contaId, 'debito', 300, { atras: '2 months' })
  await lancar(ana.contaId, 'credito', 99999, { atras: '8 months' })

  const { body } = await verResumo(ana)

  assert.deepEqual(body.hoje, { entradas: 10000, saidas: 2500 })
  assert.deepEqual(body.meses.at(-1), { mes: body.meses.at(-1).mes, entradas: 10000, saidas: 2500 })
  assert.deepEqual([body.meses.at(-3).entradas, body.meses.at(-3).saidas], [7000, 300])
  const somaEntradas = body.meses.reduce((s, m) => s + m.entradas, 0)
  assert.equal(somaEntradas, 17000) // o de 8 meses atrás não entra
})

test('resumo de conta de outra pessoa: 403; sem token: 401', async () => {
  const ana = await novaConta('ana@zync')
  const bia = await novaConta('bia@zync')

  const deOutro = await request(app).get(`/contas/${ana.contaId}/resumo`).set('Authorization', bia.autorizacao)
  assert.equal(deOutro.status, 403)

  const semToken = await request(app).get(`/contas/${ana.contaId}/resumo`)
  assert.equal(semToken.status, 401)
})
