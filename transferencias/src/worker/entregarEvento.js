export async function entregarEvento(evento, urlNotificacoes) {
  const baseUrl = urlNotificacoes.replace(/\/+$/, '')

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
    signal: AbortSignal.timeout(5000),
  })

  const status = resposta.status
  const entregue = resposta.ok

  await resposta.body?.cancel()

  if (!entregue) {
    const erro = new Error(`Notificações respondeu HTTP ${status}`)
    // 4xx: Notificações recebeu e RECUSOU o evento (formato errado). Repetir não
    // resolve. 5xx (e erro de rede ou timeout, que nem chegam aqui: o fetch já
    // lança antes) é Notificações fora do ar: o evento tem que esperar ela voltar.
    erro.recusado = status >= 400 && status < 500
    throw erro
  }
}