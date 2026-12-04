import { randomUUID } from 'node:crypto'
import jwt from 'jsonwebtoken'

const nomeBanco = new URL(process.env.DATABASE_URL ?? 'postgres://x/sem-banco').pathname.slice(1)
if (!nomeBanco.endsWith('_test')) {
  console.error(`[testes] recusei rodar no banco "${nomeBanco}". Use um banco terminado em _test.`)
  process.exit(1)
}

const { criarApp } = await import('../src/app.js')
const { pool } = await import('../src/db.js')
const { config } = await import('../src/config.js')

export { pool }
export const app = criarApp()

export function novoUsuario() {
  const id = randomUUID()
  const token = jwt.sign({ sub: id }, config.JWT_SECRET, { algorithm: 'HS256', expiresIn: '1h' })
  return { id, autorizacao: `Bearer ${token}` }
}

export async function limparBanco() {
  await pool.query('TRUNCATE lancamento, conta')
}
