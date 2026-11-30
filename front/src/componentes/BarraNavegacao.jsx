import { NavLink } from 'react-router-dom'
import Icone from './Icone'

const ITENS = [
  { para: '/', icone: 'casa', rotulo: 'Início' },
  { para: '/pix', icone: 'pix', rotulo: 'Pix' },
  { para: '/extrato', icone: 'grafico', rotulo: 'Extrato' },
  { para: '/perfil', icone: 'perfil', rotulo: 'Perfil' },
]

// Barra flutuante do pé da tela inicial. A aba da tela atual fica dourada.
export default function BarraNavegacao() {
  return (
    <nav className="barra-navegacao" aria-label="Navegação principal">
      {ITENS.map((i) => (
        <NavLink key={i.para} to={i.para} end className="item-navegacao">
          <Icone nome={i.icone} tamanho={22} />
          {i.rotulo}
        </NavLink>
      ))}
    </nav>
  )
}
