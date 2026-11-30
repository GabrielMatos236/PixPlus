const brl = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })

export const reais = (centavos) => brl.format(centavos / 100)

// + R$ 150,00 / − R$ 23,90 (o sinal de menos é o "−" tipográfico, como no design)
export const reaisComSinal = (centavos, entrada) => `${entrada ? '+' : '−'} ${reais(centavos)}`

export const dataHora = (iso) =>
  new Date(iso).toLocaleString('pt-BR', {
    day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit',
  })

export const hora = (iso) => new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })

// "Hoje", "Ontem" ou "1 de nov" (com o ano só se não for o atual)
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
  return texto.replace('.', '') // "1 de nov." → "1 de nov"
}

// "Pix recebido · 14:02" na lista de hoje, "Pix enviado · ontem" nas outras
export function quando(iso) {
  const dia = diaRelativo(iso)
  return dia === 'Hoje' ? hora(iso) : dia.toLowerCase()
}

// "novembro de 2026"
export const mesAno = (iso) => new Date(iso).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' })

export function paraCentavos(texto) {
  let t = texto.trim()
  // "1.000,50" e "1.000" usam ponto de milhar; "50.5" continua sendo decimal
  if (t.includes(',') || /^\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, '')
  const m = t.match(/^(\d+)(?:[.,](\d{1,2}))?$/)
  if (!m) return null
  const centavos = Number(m[1]) * 100 + Number((m[2] ?? '').padEnd(2, '0'))
  return centavos > 0 && centavos <= 100000000 ? centavos : null
}

// ─── Lançamentos do extrato ───────────────────────────────────

// O extrato traz tipo, transferencia_id e contraparte (a chave da outra conta)
export function descricao(l) {
  if (l.tipo === 'debito') return 'Pix enviado'
  return l.transferencia_id ? 'Pix recebido' : 'Depósito'
}

// Quem aparece na linha: a chave da outra conta, ou "Depósito"
export const nomeDoLancamento = (l) => l.contraparte ?? 'Depósito'

export const inicial = (texto) => (texto?.trim()?.[0] ?? '?').toUpperCase()

// ─── Chaves Pix ───────────────────────────────────────────────

// Só para o rótulo: o back aceita qualquer texto como chave
export function tipoDaChave(chave) {
  if (/^[^@\s]+@[^@\s]+$/.test(chave)) return 'E-mail'
  if (/^\d{3}\.?\d{3}\.?\d{3}-?\d{2}$/.test(chave)) return 'CPF'
  if (/^\+?\d{10,13}$/.test(chave.replace(/[\s()-]/g, ''))) return 'Celular'
  if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(chave)) return 'Chave aleatória'
  return 'Chave'
}
