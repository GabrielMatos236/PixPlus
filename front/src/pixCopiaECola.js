// Código "Pix copia e cola" (BR Code), o mesmo texto que vai dentro do QR Code.
// É uma sequência de campos ID + TAMANHO (2 dígitos) + VALOR, no padrão EMV que
// o Banco Central usa. Exemplo com a chave "bia@zync" e R$ 25,00:
//
//   00 02 01                       formato (sempre "01")
//   26 30 0014br.gov.bcb.pix       conta: o "GUI" do Pix...
//         0108bia@zync               ...e a chave (subcampo 01)
//   52 04 0000                     categoria (0000 = não informada)
//   53 03 986                      moeda: 986 = real
//   54 05 25.00                    valor (opcional: sem ele, quem paga escolhe)
//   58 02 BR                       país
//   59 .. NOME                     nome de quem recebe (até 25 letras, sem acento)
//   60 06 BRASIL                   cidade (até 15)
//   62 07 0503***                  identificador da cobrança (*** = nenhum)
//   63 04 XXXX                     CRC16 de tudo o que vem antes, para detectar erro de digitação
//
// No Zync o código serve para a tela Receber gerar o QR e para a tela de Pix
// entender quando a pessoa cola o código no campo da chave.

const campo = (id, valor) => `${id}${String(valor.length).padStart(2, '0')}${valor}`

// CRC16-CCITT (polinômio 0x1021, começa em 0xFFFF), como pede o padrão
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

// "Ana Lúcia Souza" → "ANA LUCIA SOUZA" (o padrão só aceita letras sem acento)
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

// Lê um código colado. Devolve { chave, centavos } ou null se não for um código
// Pix válido (CRC errado, faltando a chave...). centavos vem null se o código não tem valor.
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
