// erro "esperado", algo q o cliente fez errado ou regra de negocio. carrega o status http junto
export class ErroHttp extends Error {
  constructor(status, mensagem, detalhes) {
    super(mensagem)
    this.status = status
    this.detalhes = detalhes
  }
}

// middleware de erros do express, td q for lançado nas rotas termina aqui
// o express reconhece pelos 4 parametros, por isso o next mesmo qnd n usa
export function tratarErros(erro, req, res, next) {
  // se a resposta ja começou a ser enviada n da pra mudar mais, ai passa pro tratador padrao do express
  if (res.headersSent) {
    return next(erro)
  }

  if (erro instanceof ErroHttp) {
    const corpo = { erro: erro.message }

    if (erro.detalhes) {
      corpo.detalhes = erro.detalhes
    }

    return res.status(erro.status).json(corpo)
  }

  // json mal formado no corpo
  if (erro.type === 'entity.parse.failed') {
    return res.status(400).json({
      erro: 'corpo da requisição não é um JSON válido',
    })
  }

  // qualquer outra coisa é bug nosso, loga aqui e pro cliente vai so "erro interno" sem detalhe
  console.error('[notificacoes] erro inesperado:', erro)

  return res.status(500).json({ erro: 'erro interno' })
}