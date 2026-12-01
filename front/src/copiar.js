// copia texto pra area de transferencia. o navigator.clipboard so existe em
// "contexto seguro" (https ou localhost), e no celular pelo ip do notebook
// (http://192.168...) ele n existe, entao cai no jeito antigo q é um
// <textarea> escondido + execCommand('copy')
export async function copiar(texto) {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(texto)
      return true
    }
  } catch {
    // se der erro segue pro jeito antigo ali embaixo
  }
  // jeito antigo, cria um textarea invisivel, seleciona o texto e manda copiar
  const area = document.createElement('textarea')
  area.value = texto
  area.setAttribute('readonly', '') // readonly pro teclado do celular n abrir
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
  document.body.removeChild(area) // tira o textarea dps de usar
  return deuCerto // a tela usa isso pra saber se mostra "copiado" ou erro
}
