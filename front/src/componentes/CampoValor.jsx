// Campo de dinheiro estilo maquininha: os dígitos entram pela direita.
//   digita 5   → 0,05
//   digita 5   → 0,55
//   digita 0   → 5,50
//   apaga      → 0,55
// O valor guardado é sempre em CENTAVOS (inteiro), como o back espera.
// 0 = campo vazio (aparece o placeholder).

const MAXIMO = 100000000 // R$ 1.000.000,00, o limite do back

const formatar = (centavos) =>
  centavos ? new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2 }).format(centavos / 100) : ''

export default function CampoValor({ id, centavos, onChange, placeholder = '0,00', autoFocus, className }) {
  function mudar(e) {
    // Fica só com os dígitos do que está no campo. Como o campo sempre mostra o
    // valor formatado, digitar um número no fim ou apagar o último já dá o valor novo.
    const digitos = e.target.value.replace(/\D/g, '')
    const novo = Number(digitos || 0)
    if (novo > MAXIMO) return // passou do limite: ignora o dígito
    onChange(novo)
  }

  return (
    <input
      id={id}
      className={className}
      inputMode="numeric"
      autoComplete="off"
      placeholder={placeholder}
      autoFocus={autoFocus}
      value={formatar(centavos)}
      onChange={mudar}
      // O cursor sempre no fim: é ali que os dígitos entram
      onFocus={(e) => { const t = e.target; requestAnimationFrame(() => t.setSelectionRange(t.value.length, t.value.length)) }}
    />
  )
}
