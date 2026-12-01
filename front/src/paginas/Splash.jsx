import { LogoCompleta } from '../componentes/Logo'

// tela de abertura, logo com brilho, halo dourado "respirando" e a barrinha de carregando
// o App mostra ela por 1,5s qnd o site abre, e se tocar pula
// é um botao inteiro justamente pra qualquer toque na tela pular
export default function Splash({ aoTerminar }) {
  return (
    <button type="button" className="splash" onClick={aoTerminar} aria-label="Carregando">
      <div className="splash-aura zync-aura" aria-hidden="true" />
      <div className="splash-logo"><LogoCompleta tamanho={250} animada /></div>
      <div className="splash-barra" aria-hidden="true"><div className="zync-barra" /></div>
    </button>
  )
}
