import pg from 'pg'
import { config } from './config.js'

// um pool so pro servico inteiro, as conexoes abertas sao reaproveitadas entre
// as requisições em vez de abrir uma nova a cada pedido (abrir conexao é caro)
export const pool = new pg.Pool({
  connectionString: config.DATABASE_URL,
  max: Number(process.env.DB_POOL_MAX) || 10, // no maximo 10 conexoes juntas, da pra mudar pela env
})
