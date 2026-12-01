// coisas q todos os testes do contas usam (a trava do banco, o app, gerar usuario e limpar o banco)
import { randomUUID } from 'node:crypto'
import jwt from 'jsonwebtoken'

// trava de segurança, so roda em banco q termina com _test pq os testes apagam tudo
const nomeBanco = new URL(process.env.DATABASE_URL ?? 'postgres://x/sem-banco').pathname.slice(1)
if (!nomeBanco.endsWith('_test')) {
  console.error(`[testes] recusei rodar no banco "${nomeBanco}". Use um banco terminado em _test.`)
  process.exit(1)
}

// importados so dps da trava ali em cima, pra nunca conectar no banco de dev
const { criarApp } = await import('../src/app.js')
const { pool } = await import('../src/db.js')
const { config } = await import('../src/config.js')

export { pool }
export const app = criarApp()

// o contas n fala com o auth, so confere a assinatura do token
// entao os testes geram o token direto com o msm segredo, igual o auth faria no login
export function novoUsuario() {
  const id = randomUUID()
  const token = jwt.sign({ sub: id }, config.JWT_SECRET, { algorithm: 'HS256', expiresIn: '1h' })
  return { id, autorizacao: `Bearer ${token}` }
}

// apaga tudo das duas tabelas, os testes chamam antes de cada caso
export async function limparBanco() {
  await pool.query('TRUNCATE lancamento, conta')
}
