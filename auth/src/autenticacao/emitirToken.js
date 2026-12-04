import jwt from 'jsonwebtoken'
import { config } from '../config.js'

export function emitirToken(usuarioId) {
  return jwt.sign({ sub: usuarioId }, config.JWT_SECRET, { expiresIn: '1h' })
}
