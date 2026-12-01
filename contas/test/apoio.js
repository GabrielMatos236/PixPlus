// coisas q todos os testes do contas usam -> trava do banco, app, gerar usuario e limpar o banco
import { randomUUID } from 'node:crypto'
import jwt from 'jsonwebtoken'

// trava de segurança, so roda em banco q termina com _test pq os testes apagam tudo
const nomeBanco = new URL(process.env.DATABASE_URL ?? 'postgres://x/sem-banco').pathname.slice(1)
if (!nomeBanco.endsWith('_test')) {
  console.error(`[testes] recusei rodar no banco "${nomeBanco}". Use um banco terminado em _test.`)
  process.exit(1)
}

// so carrega o app, e conecta no banco, dps de passar pela trava
const { criarApp } = await import('../src/app.js')
const { pool } = await import('../src/db.js')
const { config } = await import('../src/config.js')

export { pool }
export const app = criarApp()

// o contas n fala com o auth so confere a assinatura, daí os testes geram o token com o msm segredo
export function novoUsuario() {
  const id = randomUUID()
  const token = jwt.sign({ sub: id }, config.JWT_SECRET, { algorithm: 'HS256', expiresIn: '1h' })
  return { id, autorizacao: `Bearer ${token}` }
}

// apaga tudo das duas tabelas antes de cada teste
export async function limparBanco() {
  await pool.query('TRUNCATE lancamento, conta')
}
