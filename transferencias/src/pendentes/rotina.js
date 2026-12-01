import { ErroHttp } from '../erros.js'
import { concluir, falhar, reservarPendentes } from '../transferencias/repositorio.js'
import { movimentar } from '../contas/clienteContas.js'

// rotina de pendentes, termina os pix q ficaram "pendente" pq o contas
// caiu (ou n respondeu a tempo) no meio da movimentação
//
// repetir a movimentação é seguro pq o contas n lança duas vezes o msm
// transferencia_id. se o dinheiro ja tinha sido movido o contas so confirma,
// e aqui a transferencia vira concluida (com o evento na outbox pro
// aviso chegar). se o contas recusar vira falhou com o motivo
//
// roda em todas as replicas do transferencias, o reservarPendentes garante q
// cada transferencia é pega por uma replica so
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
        // o contas continua fora do ar, n adianta tentar o resto agora
        // todas ja foram reservadas entao voltam daqui a 1 minuto
        resumo.continuamPendentes += pendentes.length - i
        break
      }
      // erro inesperado numa transferencia n para as outras, so loga e segue
      console.error(`[transferencias] rotina de pendentes: erro na transferência ${transferencia.id}:`, erro)
      resumo.continuamPendentes++
      continue
    }

    // concluir/falhar devolvem null se outro (o proprio POST q
    // terminou atrasado) ja tirou a transferencia de pendente. ai n tem nada pra fazer
    if (resultado.concluida) {
      if (await concluir(transferencia.id)) resumo.concluidas++
    } else if (await falhar(transferencia.id, resultado.motivo)) {
      resumo.falharam++
    }
  }

  return resumo
}

// liga a rotina a cada `intervaloMs` (1 minuto). uma rodada nunca começa
// antes da anterior terminar. o parar() espera a rodada q ta rodando acabar,
// pro desligamento n cortar um pix no meio
export function iniciarRotinaDePendentes({ intervaloMs = 60_000 } = {}) {
  let emAndamento = null

  const rodar = () => {
    if (emAndamento) return // a rodada anterior ainda n acabou, pula essa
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
