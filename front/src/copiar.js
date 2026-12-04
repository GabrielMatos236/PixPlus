export async function copiar(texto) {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(texto)
      return true
    }
  } catch {}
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
