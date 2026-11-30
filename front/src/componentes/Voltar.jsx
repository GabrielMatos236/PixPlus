import { Link } from 'react-router-dom'
import Icone from './Icone'

// Seta de voltar do canto superior esquerdo (área de toque de 44 px).
export default function Voltar({ para = '/' }) {
  return (
    <Link to={para} className="voltar" aria-label="Voltar">
      <Icone nome="voltar" tamanho={24} />
    </Link>
  )
}
