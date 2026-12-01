// funcoes de formatar coisa pra mostrar na tela (dinheiro, data, chave...)

// o formatador é criado uma vez so e reaproveitado, criar um novo a cada chamada é mais lento
const brl = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })

// o back manda tudo em centavos, so aqui na hora de mostrar divide por 100
export const reais = (centavos) => brl.format(centavos / 100)

// "+ R$ 150,00" ou "− R$ 23,90" (o sinal de menos é o "−" tipografico, igual no design)
export const reaisComSinal = (centavos, entrada) => `${entrada ? '+' : '−'} ${reais(centavos)}`

export const dataHora = (iso) =>
  new Date(iso).toLocaleString('pt-BR', {
    day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit',
  })

export const hora = (iso) => new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })

// "Hoje", "Ontem" ou "1 de nov" (o ano so aparece se n for o ano atual)
export function diaRelativo(iso) {
  const d = new Date(iso)
  const hoje = new Date()
  const ontem = new Date()
  ontem.setDate(hoje.getDate() - 1) // o setDate ja se vira na virada de mes
  // compara so dia/mes/ano, ignorando a hora
  const mesmoDia = (a, b) => a.toDateString() === b.toDateString()
  if (mesmoDia(d, hoje)) return 'Hoje'
  if (mesmoDia(d, ontem)) return 'Ontem'
  const texto = d.toLocaleDateString('pt-BR', {
    day: 'numeric', month: 'short', ...(d.getFullYear() !== hoje.getFullYear() && { year: 'numeric' }),
  })
  return texto.replace('.', '') // tira o ponto do "nov."
}

// "Pix recebido · 14:02" se foi hoje, "Pix enviado · ontem" nos outros dias
export function quando(iso) {
  const dia = diaRelativo(iso)
  return dia === 'Hoje' ? hora(iso) : dia.toLowerCase()
}

// tipo "novembro de 2026"
export const mesAno = (iso) => new Date(iso).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' })

// ----- lancamentos do extrato -----

// o extrato traz tipo, transferencia_id e contraparte (a chave da outra conta)
// debito é sempre pix enviado. credito com transferencia_id é pix recebido, sem é deposito
export function descricao(l) {
  if (l.tipo === 'debito') return 'Pix enviado'
  return l.transferencia_id ? 'Pix recebido' : 'Depósito'
}

// quem aparece na linha, a chave da outra conta ou "Depósito"
// (pix sem contraparte so acontece se o servico contas for a versao antiga, sem esse campo)
export const nomeDoLancamento = (l) => l.contraparte ?? (l.transferencia_id ? 'Pix' : 'Depósito')

// primeira letra maiuscula pra bolinha/avatar. o ?. evita quebrar se vier null
export const inicial = (texto) => (texto?.trim()?.[0] ?? '?').toUpperCase()

// ----- chaves pix -----

// so pra mostrar o rotulo na tela, o back aceita qualquer texto como chave
// vai testando regex por regex e o primeiro q bater define o tipo
export function tipoDaChave(chave) {
  if (/^[^@\s]+@[^@\s]+$/.test(chave)) return 'E-mail'
  if (/^\d{3}\.?\d{3}\.?\d{3}-?\d{2}$/.test(chave)) return 'CPF'
  if (/^\+?\d{10,13}$/.test(chave.replace(/[\s()-]/g, ''))) return 'Celular'
  if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(chave)) return 'Chave aleatória'
  return 'Chave'
}
