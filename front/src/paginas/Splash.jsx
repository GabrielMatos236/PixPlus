import { LogoCompleta } from '../componentes/Logo'

export default function Splash({ aoTerminar }) {
  return (
    <button type="button" className="splash" onClick={aoTerminar} aria-label="Carregando">
      <div className="splash-aura zync-aura" aria-hidden="true" />
      <div className="splash-logo"><LogoCompleta tamanho={250} animada /></div>
      <div className="splash-barra" aria-hidden="true"><div className="zync-barra" /></div>
    </button>
  )
}
