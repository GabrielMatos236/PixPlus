import jwt from 'jsonwebtoken'

// middleware q confere o jwt antes da rota, tipo um cracha
// n depende de nada do auth entao os 4 servicos usam ele igualzinho
// uso -> app.get('/contas/:id', criarValidarToken(process.env.JWT_SECRET), ...)

// o auth sempre poe um uuid no sub. se vier outra coisa n foi a gente q fez o token
// e sem essa conferencia o postgres recusava o id la na frente e virava 500
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

// cria o middleware recebendo o segredo ao invés de ler da env, assim fica mais facil de testar
export function criarValidarToken(segredo) {
  if (!segredo) throw new Error('criarValidarToken precisa do JWT_SECRET')

  return function validarToken(req, res, next) {
    // o cabeçalho vem tipo "Bearer eyJhbGc..." daí separa as duas partes
    const [tipo, token] = (req.get('Authorization') ?? '').split(' ')

    if (tipo !== 'Bearer' || !token) {
      return res.status(401).json({ erro: 'token ausente' })
    }

    let conteudo
    try {
      // aceita so HS256 e n o algoritmo q o token diz q usa
      // tem um ataque classico de mandar "alg none" pra pular a assinatura
      conteudo = jwt.verify(token, segredo, { algorithms: ['HS256'] })
    } catch (erro) {
      const mensagem = erro.name === 'TokenExpiredError' ? 'token expirado' : 'token inválido'
      return res.status(401).json({ erro: mensagem })
    }

    if (typeof conteudo.sub !== 'string' || !UUID.test(conteudo.sub)) {
      return res.status(401).json({ erro: 'token inválido' })
    }

    // deu td certo -> pendura o id do usuario na req pra rota usar
    req.usuarioId = conteudo.sub
    next()
  }
}
