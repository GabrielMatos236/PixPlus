import jwt from 'jsonwebtoken'
import { config } from '../config.js'

// o nosso jwt. é o msm pra quem entra com senha (/auth/login) e pra quem entra
// pelo firebase (/auth/firebase), os outros servicos n sabem nem precisam saber
// por onde a pessoa entrou. leva so o id do usuario (no "sub") e vale 1 hora
// é assinado com o JWT_SECRET, q os 4 servicos conhecem pra conseguir conferir
export function emitirToken(usuarioId) {
  return jwt.sign({ sub: usuarioId }, config.JWT_SECRET, { expiresIn: '1h' })
}
