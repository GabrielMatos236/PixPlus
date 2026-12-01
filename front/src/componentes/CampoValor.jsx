// campo de dinheiro estilo maquininha, os digitos entram pela direita
//   digita 5   fica 0,05
//   digita 5   fica 0,55
//   digita 0   fica 5,50
//   apaga      volta pra 0,55
// o valor guardado é sempre em CENTAVOS (inteiro), q é como o back espera
// 0 = campo vazio (ai aparece o placeholder)

const MAXIMO = 100000000 // R$ 1.000.000,00 em centavos, é o limite do back

// formata centavos pro jeito brasileiro (1.234,56). 0 vira string vazia pra mostrar o placeholder
const formatar = (centavos) =>
  centavos ? new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2 }).format(centavos / 100) : ''

export default function CampoValor({ id, centavos, onChange, placeholder = '0,00', autoFocus, className }) {
  function mudar(e) {
    // pega so os digitos do q ta no campo. como o campo sempre mostra o valor formatado,
    // digitar um numero no fim ou apagar o ultimo ja da o valor novo direto
    const digitos = e.target.value.replace(/\D/g, '')
    const novo = Number(digitos || 0)
    if (novo > MAXIMO) return // passou do limite, so ignora o digito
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
      // cursor sempre no fim pq é ali q os digitos entram. o requestAnimationFrame espera o
      // navegador terminar de posicionar o cursor dele primeiro, senao ele sobrescreve
      onFocus={(e) => { const t = e.target; requestAnimationFrame(() => t.setSelectionRange(t.value.length, t.value.length)) }}
    />
  )
}
