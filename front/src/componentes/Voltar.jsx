import { Link } from 'react-router-dom'
import Icone from './Icone'

// seta de voltar no canto de cima, 44px q é bom pro dedo
// volta pro inicio mas da pra passar outra rota no "para"
export default function Voltar({ para = '/' }) {
  return (
    <Link to={para} className="voltar" aria-label="Voltar">
      <Icone nome="voltar" tamanho={24} />
    </Link>
  )
}
