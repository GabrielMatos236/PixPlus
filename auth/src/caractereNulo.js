// o postgres n aceita o caractere \u0000 em coluna de texto, sem essa trava
// um nome ou chave com "\u0000" estoura no INSERT/SELECT e vira 500
// vale pro corpo (json) e pra query string (?chave=... do /interno/contas)

// procura o caractere nulo, se for objeto ou array entra recursivo em todos os valores
function temCaractereNulo(valor) {
  if (typeof valor === 'string') return valor.includes('\u0000')
  if (valor && typeof valor === 'object') return Object.values(valor).some(temCaractereNulo)
  return false
}

// middleware, achou o caractere nulo ja responde 400 e a requisição nem chega na rota
export function recusarCaractereNulo(req, res, next) {
  if (temCaractereNulo(req.body) || temCaractereNulo(req.query)) {
    return res.status(400).json({ erro: 'dados inválidos: o texto não pode ter o caractere nulo (\\u0000)' })
  }
  next()
}
