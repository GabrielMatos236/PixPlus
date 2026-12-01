import jwt from 'jsonwebtoken'

// middleware q confere o cracha (jwt) antes da rota
// esse arquivo n depende de nada do auth, os quatro servicos usam ele igualzinho
// com a jsonwebtoken e o msm JWT_SECRET
//
// uso
//   const validarToken = criarValidarToken(process.env.JWT_SECRET)
//   app.get('/contas/:id', validarToken, async (req, res) => { ... req.usuarioId ... })

// o auth sempre poe no sub o id do usuario, q é um uuid. token com outra
// coisa no sub n saiu do auth, sem essa conferencia ele passava daqui e o
// postgres recusava o id la na frente e a resposta virava 500
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

// funcao q cria o middleware. recebe o segredo em vez de ler direto da env, fica mais facil de testar
export function criarValidarToken(segredo) {
  if (!segredo) throw new Error('criarValidarToken precisa do JWT_SECRET')

  return function validarToken(req, res, next) {
    // o cabeçalho vem tipo "Bearer eyJhbGc...", separa as duas partes
    const [tipo, token] = (req.get('Authorization') ?? '').split(' ')

    if (tipo !== 'Bearer' || !token) {
      return res.status(401).json({ erro: 'token ausente' })
    }

    let conteudo
    try {
      // algorithms fixo, aceita so HS256 e nunca o algoritmo q o token disser q usa
      // (tem um ataque classico de mandar token com "alg none" pra pular a assinatura)
      conteudo = jwt.verify(token, segredo, { algorithms: ['HS256'] })
    } catch (erro) {
      const mensagem = erro.name === 'TokenExpiredError' ? 'token expirado' : 'token inválido'
      return res.status(401).json({ erro: mensagem })
    }

    if (typeof conteudo.sub !== 'string' || !UUID.test(conteudo.sub)) {
      return res.status(401).json({ erro: 'token inválido' })
    }

    // deu td certo, pendura o id do usuario na req pra rota usar
    req.usuarioId = conteudo.sub
    next()
  }
}
