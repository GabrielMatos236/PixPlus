import { LogoCompleta } from '../componentes/Logo'

// tela de abertura com a logo brilhando e a barrinha de carregando
// aparece 1,5s qnd abre e se tocar pula, por isso é um botao inteiro
export default function Splash({ aoTerminar }) {
  return (
    <button type="button" className="splash" onClick={aoTerminar} aria-label="Carregando">
      <div className="splash-aura zync-aura" aria-hidden="true" />
      <div className="splash-logo"><LogoCompleta tamanho={250} animada /></div>
      <div className="splash-barra" aria-hidden="true"><div className="zync-barra" /></div>
    </button>
  )
}
