// testes de entrada esquisita ou maliciosa, tudo tem q virar 400/401 e nunca 500
import { test, beforeEach, after } from 'node:test'
import assert from 'node:assert/strict'
import request from 'supertest'
import jwt from 'jsonwebtoken'
import { app, pool, novoUsuario, limparBanco } from './apoio.js'

const { config } = await import('../src/config.js')

beforeEach(async () => {
  await limparBanco()
})

after(async () => {
  await pool.end()
})

// o postgres recusa \u0000 em TEXT. antes da trava isso estourava no INSERT/SELECT e virava 500
test('chave Pix com caractere nulo devolve 400, não 500', async () => {
  const maria = novoUsuario()
  const resposta = await request(app)
    .post('/contas')
    .set('Authorization', maria.autorizacao)
    .send({ chave_pix: 'maria\u0000@pix' })
  assert.equal(resposta.status, 400)
  assert.match(resposta.body.erro, /caractere nulo/)
})

test('busca interna com caractere nulo na query devolve 400, não 500', async () => {
  // o transferencias entendia o 500 daqui como "contas fora do ar" e devolvia 503
  const resposta = await request(app).get('/interno/contas?chave=x%00y')
  assert.equal(resposta.status, 400)
})

test('caminho com % inválido devolve 400, não 500', async () => {
  const maria = novoUsuario()
  const resposta = await request(app)
    .get('/contas/%E0%A4%A/saldo')
    .set('Authorization', maria.autorizacao)
  assert.equal(resposta.status, 400)
  assert.equal(resposta.body.erro, 'caminho inválido')
})

// ----- token com sub que não é uuid (qa 26/11), 401, não 500 -----

test('token assinado com o nosso segredo, mas sub que não é UUID: 401 em todas as rotas', async () => {
  const token = jwt.sign({ sub: 'nao-sou-uuid' }, config.JWT_SECRET, { algorithm: 'HS256', expiresIn: '1h' })
  for (const [metodo, caminho, corpo] of [
    ['get', '/contas/minha'],
    ['post', '/contas', { chave_pix: 'teste@pix' }],
  ]) {
    const resposta = await request(app)[metodo](caminho).set('Authorization', `Bearer ${token}`).send(corpo)
    assert.equal(resposta.status, 401, `${metodo.toUpperCase()} ${caminho}`)
    assert.equal(resposta.body.erro, 'token inválido')
  }
})
