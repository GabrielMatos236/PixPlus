import { pool } from '../db.js'

// toda conversa com a tabela usuario fica aqui, as rotas n escrevem sql (padrao repositorio)
// os $1, $2... sao parametros, o pg manda os valores separado do sql e isso evita sql injection

// cadastro com senha. o RETURNING devolve a linha criada sem precisar de outro SELECT
// (repara q n devolve o senha_hash, ele nunca sai daqui)
export async function criarUsuario({ nome, email, cpf, senhaHash }) {
  const { rows } = await pool.query(
    `INSERT INTO usuario (nome, email, cpf, senha_hash)
     VALUES ($1, $2, $3, $4)
     RETURNING id, nome, email, criado_em`,
    [nome, email, cpf, senhaHash]
  )
  return rows[0]
}

// usado no login, por isso traz o senha_hash pra conferir a senha
export async function buscarPorEmail(email) {
  const { rows } = await pool.query(
    'SELECT id, senha_hash FROM usuario WHERE email = $1',
    [email]
  )
  return rows[0] // undefined qnd o e-mail n existe
}

// primeiro acesso pelo firebase, fica sem senha_hash e ligado pelo uid do firebase
export async function criarUsuarioFirebase({ nome, email, cpf, firebaseUid }) {
  const { rows } = await pool.query(
    `INSERT INTO usuario (nome, email, cpf, firebase_uid)
     VALUES ($1, $2, $3, $4)
     RETURNING id, nome, email, criado_em`,
    [nome, email, cpf, firebaseUid]
  )
  return rows[0]
}

export async function buscarPorFirebaseUid(firebaseUid) {
  const { rows } = await pool.query(
    'SELECT id FROM usuario WHERE firebase_uid = $1',
    [firebaseUid]
  )
  return rows[0] // undefined no primeiro acesso, ai a rota cria o usuario
}

export async function buscarPorId(id) {
  const { rows } = await pool.query(
    'SELECT id, nome, email, criado_em FROM usuario WHERE id = $1',
    [id]
  )
  return rows[0] // undefined qnd o usuario n existe mais
}
