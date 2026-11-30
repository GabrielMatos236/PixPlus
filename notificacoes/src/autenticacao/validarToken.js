import jwt from 'jsonwebtoken'

// Middleware que confere o crachá (JWT) antes da rota.
// Este arquivo não depende de nada do Auth: os quatro serviços usam ele igual,
// com a jsonwebtoken e o mesmo JWT_SECRET.
//
// Uso:
//   const validarToken = criarValidarToken(process.env.JWT_SECRET)
//   app.get('/contas/:id', validarToken, async (req, res) => { ... req.usuarioId ... })

// O Auth sempre põe no sub o id do usuário, que é um UUID. Um token com outra
// coisa no sub não saiu do Auth: sem esta conferência ele passava daqui e o
// Postgres recusava o id lá na frente, e a resposta virava 500.
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export function criarValidarToken(segredo) {
  if (!segredo) throw new Error('criarValidarToken precisa do JWT_SECRET')

  return function validarToken(req, res, next) {
    const [tipo, token] = (req.get('Authorization') ?? '').split(' ')

    if (tipo !== 'Bearer' || !token) {
      return res.status(401).json({ erro: 'token ausente' })
    }

    let conteudo
    try {
      // algorithms fixo: aceita só HS256, nunca o algoritmo que o token disser que usa
      conteudo = jwt.verify(token, segredo, { algorithms: ['HS256'] })
    } catch (erro) {
      const mensagem = erro.name === 'TokenExpiredError' ? 'token expirado' : 'token inválido'
      return res.status(401).json({ erro: mensagem })
    }

    if (typeof conteudo.sub !== 'string' || !UUID.test(conteudo.sub)) {
      return res.status(401).json({ erro: 'token inválido' })
    }

    req.usuarioId = conteudo.sub
    next()
  }
}
