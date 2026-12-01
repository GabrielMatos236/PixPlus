// testes de entrada esquisita (caractere nulo), q antes derrubava a rota com 500
import { test, after } from 'node:test'
import assert from 'node:assert/strict'
import request from 'supertest'

// trava de segurança, so roda num banco _test
const nomeBanco = new URL(process.env.DATABASE_URL ?? 'postgres://x/sem-banco').pathname.slice(1)
if (!nomeBanco.endsWith('_test')) {
  console.error(`[testes] recusei rodar no banco "${nomeBanco}". Use um banco terminado em _test.`)
  process.exit(1)
}

// import dinamico de proposito, so carrega o app (e conecta no banco) dps de passar pela trava
const { criarApp } = await import('../src/app.js')
const { pool } = await import('../src/db.js')

// verificador falso, esses testes nem chegam a falar com o google
const app = criarApp({ verificarTokenFirebase: async () => ({ uid: 'uid-teste', email: 'ana@teste.com' }) })

// fecha o pool no final senao o node fica preso esperando e o teste nunca termina
after(async () => {
  await pool.end()
})

// o postgres recusa \u0000 em TEXT. antes da trava isso estourava no INSERT e virava 500
test('nome com caractere nulo no cadastro devolve 400, não 500', async () => {
  const resposta = await request(app).post('/auth/cadastro').send({
    nome: 'Ana\u0000',
    email: 'ana@teste.com',
    cpf: '529.982.247-25',
    senha: 'senhaforte123',
  })
  assert.equal(resposta.status, 400)
  assert.match(resposta.body.erro, /caractere nulo/)
})

test('nome com caractere nulo no primeiro acesso pelo Firebase devolve 400, não 500', async () => {
  const resposta = await request(app).post('/auth/firebase').send({
    idToken: 'token-qualquer',
    nome: 'Ana\u0000Paula',
    cpf: '52998224725',
  })
  assert.equal(resposta.status, 400)
  assert.match(resposta.body.erro, /caractere nulo/)
})
