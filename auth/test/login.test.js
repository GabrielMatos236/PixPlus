// testes do POST /auth/login
import { test, before, beforeEach, after } from 'node:test'
import assert from 'node:assert/strict'
import request from 'supertest'
import jwt from 'jsonwebtoken'
import argon2 from 'argon2'

// trava de segurança, os testes apagam dados entao so rodam num banco q termina com _test
const nomeBanco = new URL(process.env.DATABASE_URL ?? 'postgres://x/sem-banco').pathname.slice(1)
if (!nomeBanco.endsWith('_test')) {
  console.error(`[testes] recusei rodar no banco "${nomeBanco}". Use um banco terminado em _test.`)
  process.exit(1)
}

// import dinamico de proposito, so carrega o app (e conecta no banco) dps de passar pela trava
const { criarApp } = await import('../src/app.js')
const { pool } = await import('../src/db.js')
const { config } = await import('../src/config.js')

const app = criarApp()
const usuario = { nome: 'Gabriel', email: 'gabriel@teste.com', cpf: '529.982.247-25', senha: 'senhaforte123' }

before(async () => {
  await pool.query('SELECT 1')
})

// zera a tabela antes de cada teste, assim um teste n atrapalha o outro
beforeEach(async () => {
  await pool.query('TRUNCATE usuario')
  await request(app).post('/auth/cadastro').send(usuario)
})

// fecha o pool no final senao o node fica preso esperando e o teste nunca termina
after(async () => {
  await pool.end()
})

test('login certo devolve um token com o id do usuário e validade de 1 hora', async () => {
  const resposta = await request(app)
    .post('/auth/login')
    .send({ email: usuario.email, senha: usuario.senha })

  assert.equal(resposta.status, 200)
  const conteudo = jwt.verify(resposta.body.token, config.JWT_SECRET)
  const { rows } = await pool.query('SELECT id FROM usuario')
  assert.equal(conteudo.sub, rows[0].id)
  assert.equal(conteudo.exp - conteudo.iat, 3600)
})

test('o token não carrega dados pessoais', async () => {
  const resposta = await request(app)
    .post('/auth/login')
    .send({ email: usuario.email, senha: usuario.senha })

  const conteudo = jwt.decode(resposta.body.token)
  assert.deepEqual(Object.keys(conteudo).sort(), ['exp', 'iat', 'sub'])
})

test('aceita o e-mail com maiúsculas e espaços', async () => {
  const resposta = await request(app)
    .post('/auth/login')
    .send({ email: '  GABRIEL@teste.com ', senha: usuario.senha })

  assert.equal(resposta.status, 200)
})

// os dois casos tem q responder igualzinho, senao da pra descobrir quais e-mails tem conta
test('senha errada e e-mail inexistente devolvem a mesma resposta 401', async () => {
  const senhaErrada = await request(app)
    .post('/auth/login')
    .send({ email: usuario.email, senha: 'senhaerrada' })
  const emailInexistente = await request(app)
    .post('/auth/login')
    .send({ email: 'ninguem@teste.com', senha: 'qualquercoisa' })

  assert.equal(senhaErrada.status, 401)
  assert.equal(emailInexistente.status, 401)
  assert.deepEqual(senhaErrada.body, emailInexistente.body)
})

test('token assinado com outro segredo não passa na verificação', async () => {
  const falsificado = jwt.sign({ sub: 'qualquer-id' }, 'segredo-de-quem-quer-invadir-o-sistema')
  assert.throws(() => jwt.verify(falsificado, config.JWT_SECRET))
})

test('campos faltando devolvem 400', async () => {
  const resposta = await request(app).post('/auth/login').send({})
  assert.equal(resposta.status, 400)
  assert.deepEqual(resposta.body.detalhes, [
    { campo: 'email', mensagem: 'email é obrigatório e deve ser texto' },
    { campo: 'senha', mensagem: 'senha é obrigatório e deve ser texto' },
  ])
})

test('senha cadastrada com os parâmetros antigos do argon2 continua entrando', async () => {
  // hash feito com o padrao da biblioteca (64 MiB, 3 passadas, 4 threads), q era como fazia antes
  const hashAntigo = await argon2.hash('senhaforte123')
  await pool.query(
    `INSERT INTO usuario (nome, email, cpf, senha_hash) VALUES ('Antigo', 'antigo@teste.com', '11144477735', $1)`,
    [hashAntigo],
  )

  const resposta = await request(app)
    .post('/auth/login')
    .send({ email: 'antigo@teste.com', senha: 'senhaforte123' })

  assert.equal(resposta.status, 200)
  assert.ok(resposta.body.token)
})