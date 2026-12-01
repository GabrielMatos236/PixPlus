import { ErroHttp } from '../erros.js'
import { concluir, falhar, reservarPendentes } from '../transferencias/repositorio.js'
import { movimentar } from '../contas/clienteContas.js'

// rotina de pendentes, termina os pix q ficaram pendentes pq o contas caiu no meio
// repetir é seguro pq o contas n lança 2x o msm transferencia_id, se ja tinha movido so confirma
// e daí vira concluida com o evento na outbox, se recusar vira falhou
// roda em todas as replicas mas o reservarPendentes faz cada transferencia cair numa replica so
export async function reprocessarPendentes() {
  const pendentes = await reservarPendentes()
  const resumo = { reservadas: pendentes.length, concluidas: 0, falharam: 0, continuamPendentes: 0 }

  for (const [i, transferencia] of pendentes.entries()) {
    let resultado
    try {
      resultado = await movimentar({
        transferenciaId: transferencia.id,
        contaOrigem: transferencia.conta_origem,
        contaDestino: transferencia.conta_destino,
        valor: transferencia.valor,
      })
    } catch (erro) {
      if (erro instanceof ErroHttp && erro.status === 503) {
        // o contas continua fora entao nem tenta o resto, elas voltam daqui a 1 minuto
        resumo.continuamPendentes += pendentes.length - i
        break
      }
      // erro inesperado numa n para as outras, so loga e segue
      console.error(`[transferencias] rotina de pendentes: erro na transferência ${transferencia.id}:`, erro)
      resumo.continuamPendentes++
      continue
    }

    // concluir e falhar devolvem null se o proprio POST atrasado ja resolveu, daí n faz nada
    if (resultado.concluida) {
      if (await concluir(transferencia.id)) resumo.concluidas++
    } else if (await falhar(transferencia.id, resultado.motivo)) {
      resumo.falharam++
    }
  }

  return resumo
}

// liga a rotina a cada 1 minuto e uma rodada nunca começa antes da outra terminar
// o parar() espera a rodada acabar pra n cortar um pix no meio
export function iniciarRotinaDePendentes({ intervaloMs = 60_000 } = {}) {
  let emAndamento = null

  const rodar = () => {
    if (emAndamento) return // a anterior ainda n acabou, pula essa
    emAndamento = reprocessarPendentes()
      .then((resumo) => {
        if (resumo.reservadas > 0) {
          console.log('[transferencias] rotina de pendentes:', JSON.stringify(resumo))
        }
      })
      .catch((erro) => console.error('[transferencias] rotina de pendentes falhou:', erro))
      .finally(() => { emAndamento = null })
  }

  const relogio = setInterval(rodar, intervaloMs)

  return {
    async parar() {
      clearInterval(relogio)
      await emAndamento
    },
  }
}
