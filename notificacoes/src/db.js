import pg from 'pg'
import { config } from './config.js'

// um pool so pro servico inteiro, reaproveita as conexoes em vez de abrir uma nova a cada requisição
export const pool = new pg.Pool({
  connectionString: config.DATABASE_URL,
  max: Number(process.env.DB_POOL_MAX) || 10, // no maximo 10 conexoes juntas
})