import { Link } from 'react-router-dom'
import Icone from './Icone'

// seta de voltar do canto de cima na esquerda (area de toque de 44px, tamanho bom pro dedo)
// por padrao volta pro inicio, mas da pra passar outra rota no "para"
export default function Voltar({ para = '/' }) {
  return (
    <Link to={para} className="voltar" aria-label="Voltar">
      <Icone nome="voltar" tamanho={24} />
    </Link>
  )
}
