// toda tela usa essa funcao pra falar com o back, ela ja poe o token e trata o erro
// cabecalhos -> extras so daquela chamada tipo a Idempotency-Key do pix
export async function chamar(caminho, { metodo = 'GET', corpo, cabecalhos } = {}) {
  // o nosso jwt fica no localStorage dps do login
  const token = localStorage.getItem('token')
  // caminho relativo pq quem manda pro serviço certo é o proxy do vite e do nginx
  const resposta = await fetch(caminho, {
    method: metodo,
    headers: {
      'Content-Type': 'application/json',
      // so manda o Authorization se tiver token, daí login e cadastro funcionam sem
      ...(token && { Authorization: `Bearer ${token}` }),
      ...cabecalhos,
    },
    body: corpo ? JSON.stringify(corpo) : undefined,
  })
  // se n for json, tipo um 502 do proxy, n quebra e vira objeto vazio
  const dados = await resposta.json().catch(() => ({}))
  if (!resposta.ok) {
    // os servicos respondem { erro, detalhes } e aqui mostra so a primeira msg com letra maiuscula
    const detalhe = dados.detalhes?.[0]?.mensagem
    const texto = detalhe ? detalhe.charAt(0).toUpperCase() + detalhe.slice(1) : dados.erro
    // joga o Error com o status junto pra cada tela decidir, tipo 401 desloga
    const erro = new Error(texto || 'Algo deu errado. Tente novamente.')
    erro.status = resposta.status
    erro.dados = dados
    throw erro
  }
  return dados
}

// gera um uuid v4 pra Idempotency-Key
// n usa crypto.randomUUID() pq so existe em https ou localhost e no celular pelo ip do notebook o pix quebrava
export function gerarUuid() {
  const b = crypto.getRandomValues(new Uint8Array(16))
  b[6] = (b[6] & 0x0f) | 0x40 // esses bits marcam q é versao 4
  b[8] = (b[8] & 0x3f) | 0x80 // e esses a variante, o padrao do uuid manda
  const h = [...b].map((x) => x.toString(16).padStart(2, '0')).join('')
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`
}
