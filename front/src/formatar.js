const brl = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })

export const reais = (centavos) => brl.format(centavos / 100)

export const reaisComSinal = (centavos, entrada) => `${entrada ? '+' : '−'} ${reais(centavos)}`

export const dataHora = (iso) =>
  new Date(iso).toLocaleString('pt-BR', {
    day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit',
  })

export const hora = (iso) => new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })

export function diaRelativo(iso) {
  const d = new Date(iso)
  const hoje = new Date()
  const ontem = new Date()
  ontem.setDate(hoje.getDate() - 1)
  const mesmoDia = (a, b) => a.toDateString() === b.toDateString()
  if (mesmoDia(d, hoje)) return 'Hoje'
  if (mesmoDia(d, ontem)) return 'Ontem'
  const texto = d.toLocaleDateString('pt-BR', {
    day: 'numeric', month: 'short', ...(d.getFullYear() !== hoje.getFullYear() && { year: 'numeric' }),
  })
  return texto.replace('.', '')
}

export function quando(iso) {
  const dia = diaRelativo(iso)
  return dia === 'Hoje' ? hora(iso) : dia.toLowerCase()
}

export const mesAno = (iso) => new Date(iso).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' })

export function descricao(l) {
  if (l.tipo === 'debito') return 'Pix enviado'
  return l.transferencia_id ? 'Pix recebido' : 'Depósito'
}

export const nomeDoLancamento = (l) => l.contraparte ?? (l.transferencia_id ? 'Pix' : 'Depósito')

export const inicial = (texto) => (texto?.trim()?.[0] ?? '?').toUpperCase()

export function tipoDaChave(chave) {
  if (/^[^@\s]+@[^@\s]+$/.test(chave)) return 'E-mail'
  if (/^\d{3}\.?\d{3}\.?\d{3}-?\d{2}$/.test(chave)) return 'CPF'
  if (/^\+?\d{10,13}$/.test(chave.replace(/[\s()-]/g, ''))) return 'Celular'
  if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(chave)) return 'Chave aleatória'
  return 'Chave'
}
