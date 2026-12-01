import { reaisComSinal, descricao, nomeDoLancamento, inicial, quando, hora } from '../formatar'

// uma linha de movimentação, mostra inicial, quem, oq e quando, e o valor
//   destaque = inicial no quadrado dourado (inicio), sem ele fica quadrado escuro (extrato)
//   soHora = o extrato ja agrupa por dia, entao a linha mostra so a hora
// componente reaproveitado no inicio e no extrato pra n repetir codigo
export default function LinhaMovimento({ lancamento: l, destaque = false, soHora = false }) {
  const entrada = l.tipo === 'credito' // credito = dinheiro entrando, debito = saindo
  const nome = nomeDoLancamento(l)
  return (
    <li className="movimento">
      {/* lancamento de pix tem transferencia_id, ai mostra a inicial. deposito n tem, mostra o "+" */}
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
