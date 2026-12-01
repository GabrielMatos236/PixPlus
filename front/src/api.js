// funcao q todas as telas usam pra falar com o back. ela ja poe o token e trata o erro
// cabecalhos = cabeçalhos extras so daquela chamada (ex a Idempotency-Key do pix)
export async function chamar(caminho, { metodo = 'GET', corpo, cabecalhos } = {}) {
  // o nosso jwt fica no localStorage depois do login
  const token = localStorage.getItem('token')
  // o caminho é relativo (/contas/...) pq quem manda pro serviço certo é o proxy do vite/nginx
  const resposta = await fetch(caminho, {
    method: metodo,
    headers: {
      'Content-Type': 'application/json',
      // so manda o Authorization se tiver token, ai login e cadastro funcionam sem
      ...(token && { Authorization: `Bearer ${token}` }),
      ...cabecalhos,
    },
    body: corpo ? JSON.stringify(corpo) : undefined,
  })
  // se a resposta n for json (ex 502 do proxy) n quebra, so vira objeto vazio
  const dados = await resposta.json().catch(() => ({}))
  if (!resposta.ok) {
    // os servicos respondem { erro, detalhes?: [{ campo, mensagem }] }
    // mostra so a primeira mensagem dos detalhes, com a primeira letra maiuscula
    const detalhe = dados.detalhes?.[0]?.mensagem
    const texto = detalhe ? detalhe.charAt(0).toUpperCase() + detalhe.slice(1) : dados.erro
    // joga um Error com o status junto, ai cada tela decide oq fazer (401 desloga, 503 avisa etc)
    const erro = new Error(texto || 'Algo deu errado. Tente novamente.')
    erro.status = resposta.status
    erro.dados = dados
    throw erro
  }
  return dados
}

// gera um uuid v4 pra Idempotency-Key. n usa crypto.randomUUID() pq ele so existe em
// "contexto seguro" (https ou localhost), e abrindo o app no celular pelo ip do notebook
// (http://192.168...) ele n existe e o pix ia quebrar. o crypto.getRandomValues funciona em qualquer pagina
export function gerarUuid() {
  const b = crypto.getRandomValues(new Uint8Array(16))
  b[6] = (b[6] & 0x0f) | 0x40 // esses bits marcam q é versao 4
  b[8] = (b[8] & 0x3f) | 0x80 // e esses a variante, é o q a especificação do uuid manda
  const h = [...b].map((x) => x.toString(16).padStart(2, '0')).join('')
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`
}
