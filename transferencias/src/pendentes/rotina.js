import { ErroHttp } from '../erros.js'
import { concluir, falhar, reservarPendentes } from '../transferencias/repositorio.js'
import { movimentar } from '../contas/clienteContas.js'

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
        resumo.continuamPendentes += pendentes.length - i
        break
      }
      console.error(`[transferencias] rotina de pendentes: erro na transferência ${transferencia.id}:`, erro)
      resumo.continuamPendentes++
      continue
    }

    if (resultado.concluida) {
      if (await concluir(transferencia.id)) resumo.concluidas++
    } else if (await falhar(transferencia.id, resultado.motivo)) {
      resumo.falharam++
    }
  }

  return resumo
}

export function iniciarRotinaDePendentes({ intervaloMs = 60_000 } = {}) {
  let emAndamento = null

  const rodar = () => {
    if (emAndamento) return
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
