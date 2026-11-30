// Copia texto para a área de transferência. navigator.clipboard só existe em
// "contexto seguro" (https ou localhost); no celular pelo IP do notebook
// (http://192.168...) ele não existe, então cai no jeito antigo, com um
// <textarea> escondido e execCommand('copy').
export async function copiar(texto) {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(texto)
      return true
    }
  } catch {
    // segue para o jeito antigo
  }
  const area = document.createElement('textarea')
  area.value = texto
  area.setAttribute('readonly', '')
  area.style.position = 'fixed'
  area.style.opacity = '0'
  document.body.appendChild(area)
  area.select()
  let deuCerto
  try {
    deuCerto = document.execCommand('copy')
  } catch {
    deuCerto = false
  }
  document.body.removeChild(area)
  return deuCerto
}
