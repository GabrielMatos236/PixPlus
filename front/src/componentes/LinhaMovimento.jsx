import { reaisComSinal, descricao, nomeDoLancamento, inicial, quando, hora } from '../formatar'

// uma linha de movimentação -> inicial, quem, oq, quando e valor
// destaque é o quadrado dourado do inicio, sem ele fica escuro q nem no extrato
// soHora pq o extrato ja agrupa por dia
// usado no inicio e no extrato pra n repetir codigo
export default function LinhaMovimento({ lancamento: l, destaque = false, soHora = false }) {
  const entrada = l.tipo === 'credito' // credito entra e debito sai
  const nome = nomeDoLancamento(l)
  return (
    <li className="movimento">
      {/* pix tem transferencia_id e mostra a inicial, deposito n tem e mostra o "+" */}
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
