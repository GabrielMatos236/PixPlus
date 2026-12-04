import { config } from '../config.js'
import { ErroHttp } from '../erros.js'

const TEMPO_LIMITE_MS = 2000

const TENTATIVAS = 3
const ESPERA_INICIAL_MS = 200

const esperar = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

async function chamarContas(caminho, opcoes) {
  for (let tentativa = 1; ; tentativa++) {
    try {
      return await chamarContasUmaVez(caminho, opcoes)
    } catch (erro) {
      const contasIndisponivel = erro instanceof ErroHttp && erro.status === 503
      if (!contasIndisponivel || tentativa === TENTATIVAS) throw erro
      await esperar(ESPERA_INICIAL_MS * 2 ** (tentativa - 1))
    }
  }
}

async function chamarContasUmaVez(caminho, { method = 'GET', corpo } = {}) {
  let resposta
  try {
    resposta = await fetch(`${config.CONTAS_URL}${caminho}`, {
      method,
      headers: corpo ? { 'Content-Type': 'application/json' } : undefined,
      body: corpo ? JSON.stringify(corpo) : undefined,
      signal: AbortSignal.timeout(TEMPO_LIMITE_MS),
    })
  } catch {
    throw new ErroHttp(503, 'serviço de contas indisponível')
  }

  if (resposta.status >= 500) {
    await resposta.body?.cancel()
    throw new ErroHttp(503, 'serviço de contas indisponível')
  }

  const dados = await resposta.json().catch(() => null)
  return { status: resposta.status, dados }
}

function respostaInesperada(caminho, status, dados) {
  return new Error(`Contas respondeu ${status} em ${caminho}: ${JSON.stringify(dados)}`)
}

export async function buscarContaDoUsuario(usuarioId) {
  const caminho = `/interno/contas?usuario_id=${encodeURIComponent(usuarioId)}`
  const { status, dados } = await chamarContas(caminho)

  if (status === 200) return dados
  if (status === 404) throw new ErroHttp(422, 'você ainda não tem conta')
  throw respostaInesperada(caminho, status, dados)
}

export async function buscarContaPorChave(chave) {
  const caminho = `/interno/contas?chave=${encodeURIComponent(chave)}`
  const { status, dados } = await chamarContas(caminho)

  if (status === 200) return dados
  if (status === 404) throw new ErroHttp(404, 'chave pix não encontrada')
  throw respostaInesperada(caminho, status, dados)
}

export async function movimentar({ transferenciaId, contaOrigem, contaDestino, valor }) {
  const caminho = '/interno/movimentacoes'
  const { status, dados } = await chamarContas(caminho, {
    method: 'POST',
    corpo: {
      transferencia_id: transferenciaId,
      conta_origem: contaOrigem,
      conta_destino: contaDestino,
      valor,
    },
  })

  if (status === 201 || status === 200) return { concluida: true }
  if (status === 422 || status === 404) return { concluida: false, motivo: dados?.erro ?? 'recusada por contas' }
  throw respostaInesperada(caminho, status, dados)
}