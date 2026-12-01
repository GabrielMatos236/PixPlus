// coisas q os testes do notificacoes usam
// o verificarBanco vem primeiro de td, é a trava q impede rodar no banco de dev
import './verificarBanco.js'
import { randomUUID } from 'node:crypto'
import jwt from 'jsonwebtoken'

// import dinamico pra so carregar o app dps da trava
const { criarApp } = await import('../src/app.js')
const { pool } = await import('../src/db.js')
const { config } = await import('../src/config.js')

export { pool }
export const app = criarApp()

// o notificacoes n fala com o auth, entao o teste gera o jwt direto com o msm segredo
export function novoUsuario() {
  const id = randomUUID()

  const token = jwt.sign(
    { sub: id },
    config.JWT_SECRET,
    { algorithm: 'HS256', expiresIn: '1h' },
  )

  return {
    id,
    autorizacao: `Bearer ${token}`,
  }
}

// apaga tudo antes de cada teste
export async function limparBanco() {
  await pool.query('TRUNCATE notificacao, evento_recebido')
}