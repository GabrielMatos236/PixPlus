export async function chamar(caminho, { metodo = 'GET', corpo, cabecalhos } = {}) {
  const token = localStorage.getItem('token')
  const resposta = await fetch(caminho, {
    method: metodo,
    headers: {
      'Content-Type': 'application/json',
      ...(token && { Authorization: `Bearer ${token}` }),
      ...cabecalhos,
    },
    body: corpo ? JSON.stringify(corpo) : undefined,
  })
  const dados = await resposta.json().catch(() => ({}))
  if (!resposta.ok) {
    const detalhe = dados.detalhes?.[0]?.mensagem
    const texto = detalhe ? detalhe.charAt(0).toUpperCase() + detalhe.slice(1) : dados.erro
    const erro = new Error(texto || 'Algo deu errado. Tente novamente.')
    erro.status = resposta.status
    erro.dados = dados
    throw erro
  }
  return dados
}

export function gerarUuid() {
  const b = crypto.getRandomValues(new Uint8Array(16))
  b[6] = (b[6] & 0x0f) | 0x40
  b[8] = (b[8] & 0x3f) | 0x80
  const h = [...b].map((x) => x.toString(16).padStart(2, '0')).join('')
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`
}
