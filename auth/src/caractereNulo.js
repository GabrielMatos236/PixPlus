function temCaractereNulo(valor) {
  if (typeof valor === 'string') return valor.includes('\u0000')
  if (valor && typeof valor === 'object') return Object.values(valor).some(temCaractereNulo)
  return false
}

export function recusarCaractereNulo(req, res, next) {
  if (temCaractereNulo(req.body) || temCaractereNulo(req.query)) {
    return res.status(400).json({ erro: 'dados inválidos: o texto não pode ter o caractere nulo (\\u0000)' })
  }
  next()
}
