// aqui estão os erros "esperados", algo q o cliente fez errado ou a gente fez kkkkk
// O Código HTTP vai junto e os detalhes do corpo também
export class ErroHttp extends Error {
  constructor(status, mensagem, detalhes) {
    super(mensagem)
    this.status = status
    this.detalhes = detalhes
  }
}

// aqui é um middleware de tratamento dos erros. Ele é ativado quando outra função chama next(erro) ou
// lança um erro. Daí ele vai decidir se é um erro de verdade ou um erro do nosso código.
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

  // aqui é tratamento de erro do json. ou seja, não é nosso.
  if (erro.type === 'entity.parse.failed') {
    return res.status(400).json({
      erro: 'corpo da requisição não é um JSON válido',
    })
  }

  // aqui o problema é nosso mesmo.
  console.error('[notificacoes] erro inesperado:', erro)

  return res.status(500).json({ erro: 'erro interno' })
}