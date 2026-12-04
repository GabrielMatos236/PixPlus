const campo = (id, valor) => `${id}${String(valor.length).padStart(2, '0')}${valor}`

function crc16(texto) {
  let crc = 0xffff
  for (const byte of new TextEncoder().encode(texto)) {
    crc ^= byte << 8
    for (let i = 0; i < 8; i++) {
      crc = crc & 0x8000 ? (crc << 1) ^ 0x1021 : crc << 1
      crc &= 0xffff
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, '0')
}

const semAcento = (texto, limite) =>
  texto.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Za-z0-9 ]/g, '').toUpperCase().slice(0, limite).trim()

export function gerarCodigoPix({ chave, nome, centavos }) {
  const conta = campo('00', 'br.gov.bcb.pix') + campo('01', chave)
  const corpo =
    campo('00', '01') +
    campo('26', conta) +
    campo('52', '0000') +
    campo('53', '986') +
    (centavos ? campo('54', (centavos / 100).toFixed(2)) : '') +
    campo('58', 'BR') +
    campo('59', semAcento(nome || 'CLIENTE ZYNC', 25) || 'CLIENTE ZYNC') +
    campo('60', 'BRASIL') +
    campo('62', campo('05', '***')) +
    '6304'
  return corpo + crc16(corpo)
}

export function lerCodigoPix(texto) {
  const codigo = texto.trim()
  if (!codigo.startsWith('000201') || codigo.length < 30) return null
  if (crc16(codigo.slice(0, -4)) !== codigo.slice(-4).toUpperCase()) return null

  const campos = {}
  for (let i = 0; i + 4 <= codigo.length; ) {
    const id = codigo.slice(i, i + 2)
    const tamanho = Number(codigo.slice(i + 2, i + 4))
    if (Number.isNaN(tamanho)) return null
    campos[id] = codigo.slice(i + 4, i + 4 + tamanho)
    i += 4 + tamanho
  }

  const conta = campos['26']
  if (!conta) return null
  let chave = null
  for (let i = 0; i + 4 <= conta.length; ) {
    const id = conta.slice(i, i + 2)
    const tamanho = Number(conta.slice(i + 2, i + 4))
    if (id === '01') chave = conta.slice(i + 4, i + 4 + tamanho)
    i += 4 + tamanho
  }
  if (!chave) return null

  const centavos = campos['54'] ? Math.round(Number(campos['54']) * 100) : null
  return { chave, centavos: Number.isFinite(centavos) && centavos > 0 ? centavos : null }
}
