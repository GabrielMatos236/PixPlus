const MAXIMO = 100000000

const formatar = (centavos) =>
  centavos ? new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2 }).format(centavos / 100) : ''

export default function CampoValor({ id, centavos, onChange, placeholder = '0,00', autoFocus, className }) {
  function mudar(e) {
    const digitos = e.target.value.replace(/\D/g, '')
    const novo = Number(digitos || 0)
    if (novo > MAXIMO) return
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
      onFocus={(e) => { const t = e.target; requestAnimationFrame(() => t.setSelectionRange(t.value.length, t.value.length)) }}
    />
  )
}
