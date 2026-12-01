import crypto from 'k6/crypto'

// gera uuid v4 no k6 pq ele n é node e n tem crypto.randomUUID, usado na Idempotency-Key
export function gerarUuid() {
  const bytes = new Uint8Array(crypto.randomBytes(16))

  // marca os bits da versao 4 e da variante igual o padrao pede
  bytes[6] = (bytes[6] & 0x0f) | 0x40
  bytes[8] = (bytes[8] & 0x3f) | 0x80

  const hexadecimal = Array.from(
    bytes,
    (byte) => byte.toString(16).padStart(2, '0'),
  ).join('')

  return [
    hexadecimal.slice(0, 8),
    hexadecimal.slice(8, 12),
    hexadecimal.slice(12, 16),
    hexadecimal.slice(16, 20),
    hexadecimal.slice(20),
  ].join('-')
}