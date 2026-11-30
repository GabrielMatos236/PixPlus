import { LogoCompleta } from '../componentes/Logo'

// Tela de abertura: logo com o brilho, halo dourado "respirando" e a barrinha de
// carregamento. O App mostra por 1,5 s na hora que o site abre; tocar pula.
export default function Splash({ aoTerminar }) {
  return (
    <button type="button" className="splash" onClick={aoTerminar} aria-label="Carregando o Zync. Toque para continuar">
      <div className="splash-aura zync-aura" aria-hidden="true" />
      <div className="splash-logo"><LogoCompleta tamanho={250} animada /></div>
      <div className="splash-barra" aria-hidden="true"><div className="zync-barra" /></div>
    </button>
  )
}
