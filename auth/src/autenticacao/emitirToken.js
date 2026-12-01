import jwt from 'jsonwebtoken'
import { config } from '../config.js'

// aqui sai o nosso jwt, o msm pra quem entra com senha ou pelo firebase
// leva so o id do usuario no "sub" e vale 1 hora
// assina com o JWT_SECRET q os 4 servicos conhecem, daí todo mundo consegue conferir
export function emitirToken(usuarioId) {
  return jwt.sign({ sub: usuarioId }, config.JWT_SECRET, { expiresIn: '1h' })
}
