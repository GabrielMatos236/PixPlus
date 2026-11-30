import { reaisComSinal, descricao, nomeDoLancamento, inicial, quando, hora } from '../formatar'

// Uma linha de movimentação: inicial, quem, o que e quando, valor.
//   destaque: inicial no quadrado dourado (Início); sem ele, quadrado escuro (Extrato)
//   soHora: o Extrato já agrupa por dia, então a linha mostra só a hora
export default function LinhaMovimento({ lancamento: l, destaque = false, soHora = false }) {
  const entrada = l.tipo === 'credito'
  const nome = nomeDoLancamento(l)
  return (
    <li className="movimento">
      <span className={destaque ? 'inicial dourada' : 'inicial'} aria-hidden="true">
        {l.transferencia_id ? inicial(nome) : '+'}
      </span>
      <div className="texto-movimento">
        <span className="nome">{nome}</span>
        <span className="detalhe">{descricao(l)} · {soHora ? hora(l.criado_em) : quando(l.criado_em)}</span>
      </div>
      <span className={entrada ? 'valor entrada' : 'valor'}>{reaisComSinal(l.valor, entrada)}</span>
    </li>
  )
}
