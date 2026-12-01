// erro "esperado", algo q o cliente fez errado ou uma regra de negocio
// carrega junto o status http q tem q ser devolvido (400, 404, 409...)
export class ErroHttp extends Error {
  constructor(status, mensagem, detalhes) {
    super(mensagem)
    this.status = status
    this.detalhes = detalhes
  }
}

// middleware de erros do express, td q for lançado nas rotas termina aqui
// erro esperado vira a resposta certa, erro inesperado vira 500 sem vazar detalhe
// o express so sabe q é middleware de erro pq tem 4 parametros, por isso o next ta ai mesmo sem usar
export function tratarErros(erro, req, res, next) {
  if (erro instanceof ErroHttp) {
    const corpo = { erro: erro.message }
    if (erro.detalhes) corpo.detalhes = erro.detalhes
    return res.status(erro.status).json(corpo)
  }

  // json mal formado no corpo da requisição
  if (erro.type === 'entity.parse.failed') {
    return res.status(400).json({ erro: 'corpo da requisição não é um JSON válido' })
  }

  // caminho com "%" invalido (ex /transferencias/%ZZ), o express n consegue
  // decodificar o parametro e joga URIError. é erro de quem pediu e n do servidor
  if (erro instanceof URIError) {
    return res.status(400).json({ erro: 'caminho inválido' })
  }

  // qualquer outra coisa é bug nosso. loga completo aqui, mas pro cliente vai so "erro interno"
  console.error('[transferencias] erro inesperado:', erro)
  res.status(500).json({ erro: 'erro interno' })
}
