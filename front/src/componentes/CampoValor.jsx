// campo de dinheiro tipo maquininha, os digitos entram pela direita
// digita 5 -> 0,05, digita 5 -> 0,55, digita 0 -> 5,50, apaga -> 0,55
// guarda sempre em CENTAVOS q é como o back espera, e 0 é campo vazio

const MAXIMO = 100000000 // R$ 1.000.000,00 em centavos, o limite do back

// centavos pro jeito brasileiro, 0 vira vazio pra aparecer o placeholder
const formatar = (centavos) =>
  centavos ? new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2 }).format(centavos / 100) : ''

export default function CampoValor({ id, centavos, onChange, placeholder = '0,00', autoFocus, className }) {
  function mudar(e) {
    // pega so os digitos do campo, como ele ta sempre formatado digitar ou apagar ja da o valor novo
    const digitos = e.target.value.replace(/\D/g, '')
    const novo = Number(digitos || 0)
    if (novo > MAXIMO) return // passou do limite ignora o digito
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
      // cursor sempre no fim pq é ali q os digitos entram
      // o requestAnimationFrame espera o navegador posicionar o cursor dele senao ele sobrescreve
      onFocus={(e) => { const t = e.target; requestAnimationFrame(() => t.setSelectionRange(t.value.length, t.value.length)) }}
    />
  )
}
