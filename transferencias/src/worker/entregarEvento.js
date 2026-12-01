// manda UM evento da outbox pro servico de notificacoes por http
// se der erro joga exceção, e o processarLote decide se tenta de novo
export async function entregarEvento(evento, urlNotificacoes) {
  const baseUrl = urlNotificacoes.replace(/\/+$/, '') // tira a barra do fim pra n ficar //

  const resposta = await fetch(`${baseUrl}/interno/eventos`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      id: evento.id,
      tipo: evento.tipo,
      dados: evento.dados,
    }),
    signal: AbortSignal.timeout(5000), // desiste se o notificacoes n responder em 5s
  })

  const status = resposta.status
  const entregue = resposta.ok

  await resposta.body?.cancel()

  if (!entregue) {
    const erro = new Error(`Notificações respondeu HTTP ${status}`)
    // 4xx = o notificacoes recebeu e RECUSOU o evento (formato errado), repetir n
    // resolve. 5xx (e erro de rede ou timeout, q nem chegam aqui pq o fetch ja
    // joga antes) é o notificacoes fora do ar, ai o evento tem q esperar ele voltar
    erro.recusado = status >= 400 && status < 500
    throw erro
  }
}