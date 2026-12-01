import { config } from '../config.js'
import { ErroHttp } from '../erros.js'

// cliente http do servico contas. é o unico arquivo do transferencias q sabe
// os caminhos /interno/... do contas, as rotas do pix so chamam as funcoes daqui
// (é assim q um microsservico conversa com o outro, por http e n pelo banco)
//
// regra geral das respostas
// - contas n respondeu (fora do ar, timeout) ou respondeu 5xx, vira ErroHttp 503
// - contas respondeu um "nao" esperado (404, 422), cada função decide oq vira
// - qualquer outra coisa é bug nosso (corpo errado, rota errada), vira Error comum e da 500

const TEMPO_LIMITE_MS = 2000 // espera no maximo 2s cada resposta do contas

// etapa 3, ate 3 tentativas qnd o contas n responde (fora do ar, timeout, 5xx)
// entre uma e outra uma espera curta q dobra, 200ms e dps 400ms (backoff exponencial)
// repetir a movimentação é seguro pq o contas n lança duas vezes o msm
// transferencia_id (UNIQUE em lancamento). pior caso da 3 x 2s + 0,6s
const TENTATIVAS = 3
const ESPERA_INICIAL_MS = 200

const esperar = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

// faz a chamada com retry. so tenta de novo se for 503 (contas indisponivel), um 404 ou 422 é resposta de vdd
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
      signal: AbortSignal.timeout(TEMPO_LIMITE_MS), // cancela o fetch se passar de 2s
    })
  } catch {
    // n conectou, dns falhou ou passou de 2s
    throw new ErroHttp(503, 'serviço de contas indisponível')
  }

  if (resposta.status >= 500) {
    await resposta.body?.cancel() // descarta o corpo pra liberar a conexao
    throw new ErroHttp(503, 'serviço de contas indisponível')
  }

  const dados = await resposta.json().catch(() => null)
  return { status: resposta.status, dados }
}

function respostaInesperada(caminho, status, dados) {
  return new Error(`Contas respondeu ${status} em ${caminho}: ${JSON.stringify(dados)}`)
}

// conta de quem ta mandando o pix (o usuario do token)
export async function buscarContaDoUsuario(usuarioId) {
  const caminho = `/interno/contas?usuario_id=${encodeURIComponent(usuarioId)}`
  const { status, dados } = await chamarContas(caminho)

  if (status === 200) return dados // { id, usuario_id }
  if (status === 404) throw new ErroHttp(422, 'você ainda não tem conta')
  throw respostaInesperada(caminho, status, dados)
}

// conta dona da chave pix de destino. o encodeURIComponent protege a url se a chave tiver & ou ?
export async function buscarContaPorChave(chave) {
  const caminho = `/interno/contas?chave=${encodeURIComponent(chave)}`
  const { status, dados } = await chamarContas(caminho)

  if (status === 200) return dados // { id, usuario_id }
  if (status === 404) throw new ErroHttp(404, 'chave pix não encontrada')
  throw respostaInesperada(caminho, status, dados)
}

// debito na origem e credito no destino, quem faz é o contas
// n joga erro qnd o contas recusa, devolve o motivo, pq a transferencia
// precisa ser gravada como "falhou" com esse motivo
// se o contas continuar fora do ar dps das 3 tentativas joga 503 e a
// transferencia fica pendente (a rotina de pendentes tenta de novo depois)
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

  // 201 = movimentou agora. 200 = era repetição e o contas devolveu o resultado
  // original sem lançar de novo (aceita os dois pra n depender do status
  // exato q o contas escolher pra repetição)
  if (status === 201 || status === 200) return { concluida: true }
  if (status === 422 || status === 404) return { concluida: false, motivo: dados?.erro ?? 'recusada por contas' }
  throw respostaInesperada(caminho, status, dados)
}