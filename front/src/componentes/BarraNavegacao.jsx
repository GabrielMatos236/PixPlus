import { NavLink } from 'react-router-dom'
import Icone from './Icone'

// as abas da barra de baixo, o "para" é a rota de cada uma
const ITENS = [
  { para: '/', icone: 'casa', rotulo: 'Início' },
  { para: '/pix', icone: 'pix', rotulo: 'Pix' },
  { para: '/extrato', icone: 'grafico', rotulo: 'Extrato' },
  { para: '/perfil', icone: 'perfil', rotulo: 'Perfil' },
]

// barra flutuante no pe da tela, a aba da tela atual fica dourada
export default function BarraNavegacao() {
  return (
    <nav className="barra-navegacao" aria-label="Navegação principal">
      {/* NavLink e n Link pq ele sabe qual rota ta ativa e poe a classe "active" sozinho
          o "end" é pra "/" so ficar ativo no inicio msm, senao ficava ativo em td rota */}
      {ITENS.map((i) => (
        <NavLink key={i.para} to={i.para} end className="item-navegacao">
          <Icone nome={i.icone} tamanho={22} />
          {i.rotulo}
        </NavLink>
      ))}
    </nav>
  )
}
