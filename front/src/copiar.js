// copia texto pra area de transferencia
// o navigator.clipboard so existe em https ou localhost, no celular pelo ip cai no jeito antigo
export async function copiar(texto) {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(texto)
      return true
    }
  } catch {
    // deu erro segue pro jeito antigo ali embaixo
  }
  // jeito antigo -> textarea invisivel, seleciona e manda copiar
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
  return deuCerto // a tela usa pra saber se mostra copiado ou erro
}
