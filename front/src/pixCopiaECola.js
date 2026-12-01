// codigo "pix copia e cola" (BR Code), é o msm texto q vai dentro do qr code
// é uma sequencia de campos ID + TAMANHO (2 digitos) + VALOR, no padrao EMV q
// o banco central usa. exemplo com a chave "bia@zync" e R$ 25,00
//
//   00 02 01                       formato (sempre "01")
//   26 30 0014br.gov.bcb.pix       conta, primeiro o "GUI" do pix...
//         0108bia@zync               ...e dps a chave (subcampo 01)
//   52 04 0000                     categoria (0000 = n informada)
//   53 03 986                      moeda, 986 = real
//   54 05 25.00                    valor (opcional, sem ele quem paga escolhe)
//   58 02 BR                       pais
//   59 .. NOME                     nome de quem recebe (ate 25 letras, sem acento)
//   60 06 BRASIL                   cidade (ate 15)
//   62 07 0503***                  identificador da cobrança (*** = nenhum)
//   63 04 XXXX                     CRC16 de td q vem antes, pra pegar erro de digitação
//
// no zync o codigo serve pra tela receber gerar o qr e pra tela de pix
// entender qnd a pessoa cola o codigo no campo da chave

// monta um campo, ex campo('58', 'BR') vira "5802BR" (id + tamanho com 2 digitos + valor)
const campo = (id, valor) => `${id}${String(valor.length).padStart(2, '0')}${valor}`

// CRC16-CCITT (polinomio 0x1021, comeca em 0xFFFF), é o q o padrao pede
// é tipo um digito verificador, se mudar 1 caractere do codigo o crc n bate mais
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

// "Ana Lúcia Souza" vira "ANA LUCIA SOUZA" (o padrao so aceita letra sem acento)
// o NFD separa a letra do acento e o replace apaga os acentos q sobraram soltos
const semAcento = (texto, limite) =>
  texto.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Za-z0-9 ]/g, '').toUpperCase().slice(0, limite).trim()

// gera o codigo completo. o '6304' no fim é o começo do campo do crc, q entra no calculo
// do proprio crc (o padrao manda assim), e dps o crc é colado no final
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

// le um codigo colado. devolve { chave, centavos } ou null se n for um codigo
// pix valido (crc errado, sem chave...). centavos vem null se o codigo n tem valor
export function lerCodigoPix(texto) {
  const codigo = texto.trim()
  // todo codigo pix comeca com "000201", se n comecar nem é codigo (é uma chave normal digitada)
  if (!codigo.startsWith('000201') || codigo.length < 30) return null
  // recalcula o crc e compara com os 4 ultimos caracteres, se n bater o codigo ta corrompido
  if (crc16(codigo.slice(0, -4)) !== codigo.slice(-4).toUpperCase()) return null

  // percorre o texto lendo id (2) + tamanho (2) + valor, e guarda num objeto pelo id
  const campos = {}
  for (let i = 0; i + 4 <= codigo.length; ) {
    const id = codigo.slice(i, i + 2)
    const tamanho = Number(codigo.slice(i + 2, i + 4))
    if (Number.isNaN(tamanho)) return null
    campos[id] = codigo.slice(i + 4, i + 4 + tamanho)
    i += 4 + tamanho
  }

  // o campo 26 tem subcampos dentro dele, ai faz a msm leitura de novo so q dentro dele
  // pra achar o subcampo 01, q é a chave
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

  // o valor vem em reais tipo "25.00", passa pra centavos. o Math.round evita 2499.9999 do float
  const centavos = campos['54'] ? Math.round(Number(campos['54']) * 100) : null
  return { chave, centavos: Number.isFinite(centavos) && centavos > 0 ? centavos : null }
}
