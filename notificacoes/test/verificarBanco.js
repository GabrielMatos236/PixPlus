// trava de segurança, os testes apagam as tabelas entao so rodam num banco q termina com _test
const endereco = process.env.DATABASE_URL

if (!endereco) {
  throw new Error('Defina DATABASE_URL para o banco de testes')
}

// pega o nome do banco do fim da url (postgres://.../notificacoes_test)
const nomeBanco = decodeURIComponent(
  new URL(endereco).pathname.slice(1),
)

if (!nomeBanco.endsWith('_test')) {
  throw new Error(
    `Testes recusados no banco "${nomeBanco}": use um banco terminado em _test`,
  )
}