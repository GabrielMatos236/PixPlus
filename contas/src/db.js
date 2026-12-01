import pg from 'pg'
import { config } from './config.js'

// um pool so pro servico inteiro e as conexoes abertas sao reaproveitadas ao invés de fica abrindo uma nova toda vez
export const pool = new pg.Pool({
  connectionString: config.DATABASE_URL,
  max: Number(process.env.DB_POOL_MAX) || 10, // no maximo 10 conexoes juntas
})
