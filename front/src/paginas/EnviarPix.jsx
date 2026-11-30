import { useEffect, useRef, useState } from 'react'
import { Link, Navigate } from 'react-router-dom'
import { chamar, gerarUuid } from '../api'
import { useSessao } from '../sessao'
import { reais, paraCentavos, inicial, dataHora } from '../formatar'
import { lerCodigoPix } from '../pixCopiaECola'
import Voltar from '../componentes/Voltar'
import Icone from '../componentes/Icone'

const ATALHOS = [1000, 5000, 10000] // R$ 10, 50, 100

// 2500 → "25,00" (para preencher o campo de valor)
const paraTexto = (centavos) => (centavos / 100).toFixed(2).replace('.', ',')

// "bia@zync" → "bia"; o resto aparece inteiro, cortado em 10 letras
const apelido = (chave) => (chave.includes('@') ? chave.split('@')[0] : chave).slice(0, 10)

export default function EnviarPix() {
  const { conta, semConta, carregando, erro: erroSessao, sair } = useSessao()
  const [saldo, setSaldo] = useState(null)
  const [recentes, setRecentes] = useState([])
  const [chave, setChave] = useState('')
  const [valor, setValor] = useState('')
  const [lido, setLido] = useState('') // aviso de "código Pix lido"
  const [erro, setErro] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [comprovante, setComprovante] = useState(null)
  // Idempotency-Key do Pix que está sendo tentado: { chave, destino, centavos }.
  // Se a pessoa tentar de novo o MESMO Pix depois de um erro de rede ou 5xx,
  // vai a mesma chave, e o back não cobra duas vezes. Mudou o destino ou o
  // valor, é outro Pix: chave nova.
  const tentativa = useRef(null)

  // Saldo e "contatos recentes": as últimas chaves para quem a pessoa mandou Pix
  // (os débitos do extrato, com a chave da outra conta)
  useEffect(() => {
    if (!conta) return
    async function carregar() {
      try {
        const [s, e] = await Promise.all([
          chamar(`/contas/${conta.id}/saldo`),
          chamar(`/contas/${conta.id}/extrato?tipo=debito&limite=30`),
        ])
        setSaldo(s.saldo)
        const chaves = [...new Set(e.lancamentos.map((l) => l.contraparte).filter(Boolean))]
        setRecentes(chaves.slice(0, 4))
      } catch (err) {
        if (err.status === 401) sair()
        else setErro(err.message)
      }
    }
    carregar()
  }, [conta, sair])

  if (carregando) return <p className="carregando">Carregando...</p>
  if (erroSessao) return <p role="alert">{erroSessao}</p>
  if (semConta) return <Navigate to="/" replace />

  // Colou um código "copia e cola" (o da tela Receber) no campo da chave:
  // a chave e o valor saem de dentro dele
  function mudarChave(texto) {
    const codigo = lerCodigoPix(texto)
    if (codigo) {
      setChave(codigo.chave)
      if (codigo.centavos) setValor(paraTexto(codigo.centavos))
      setLido(`Código Pix lido: ${codigo.chave}${codigo.centavos ? `, ${reais(codigo.centavos)}` : ''}`)
    } else {
      setChave(texto)
      setLido('')
    }
  }

  async function enviar(e) {
    e.preventDefault()
    setErro('')
    if (!chave.trim()) return setErro('Para quem? Digite a chave Pix ou escolha um contato.')
    const centavos = paraCentavos(valor)
    if (!centavos) return setErro('Digite um valor entre 0,01 e 1.000.000,00, como 25,00')

    // Mesma normalização do back: sem espaços nas pontas e em minúsculas.
    const destino = chave.trim().toLowerCase()
    const mesmoPix = tentativa.current?.destino === destino && tentativa.current?.centavos === centavos
    if (!mesmoPix) tentativa.current = { chave: gerarUuid(), destino, centavos }

    setEnviando(true)
    try {
      const t = await chamar('/transferencias', {
        metodo: 'POST',
        corpo: { chave_destino: chave, valor: centavos },
        cabecalhos: { 'Idempotency-Key': tentativa.current.chave },
      })
      tentativa.current = null // 201 (concluído) ou 202 (em processamento): esse Pix acabou aqui
      setComprovante(t)
    } catch (err) {
      if (err.status === 401) return sair()
      if (err.status === 503) {
        // 503 só vem ANTES de o Pix existir (Contas fora do ar ao buscar as
        // contas): nada foi gravado nem cobrado. Se Contas cai no meio do Pix,
        // o back responde 202 e cai no comprovante "em processamento".
        setErro('O serviço está fora do ar agora e nada foi cobrado. Tente de novo em instantes.')
      } else if (!err.status || err.status >= 500) {
        // Sem resposta (rede caiu) ou outro 5xx: não dá pra saber se o Pix passou.
        // Guarda a chave: repetindo o MESMO Pix, o back devolve o resultado do original.
        // Se a pessoa mudar o valor ou a chave, é um Pix novo, e o antigo pode ter
        // passado: por isso o pedido de conferir o extrato antes.
        setErro('Não deu para confirmar o Pix. Confira o extrato antes de tentar de novo. Repetindo o mesmo Pix, você não é cobrado duas vezes.')
      } else {
        // 400, 404, 422: resposta definitiva. A próxima tentativa é um Pix novo.
        tentativa.current = null
        setErro(err.message)
      }
    } finally {
      setEnviando(false)
    }
  }

  function outroPix() {
    setComprovante(null)
    setChave('')
    setValor('')
    setLido('')
    chamar(`/contas/${conta.id}/saldo`).then((s) => setSaldo(s.saldo)).catch(() => {})
  }

  if (comprovante) {
    const pendente = comprovante.status === 'pendente'
    return (
      <div className="tela comprovante-pix">
        <div className="selo-ok" aria-hidden="true"><Icone nome={pendente ? 'info' : 'check'} tamanho={36} espessura={2.4} /></div>
        <h1 className="titulo centro">{pendente ? 'Pix em processamento' : 'Pix enviado'}</h1>
        <p className="subtitulo centro">
          {pendente ? 'Ele já está registrado e termina em instantes. Confira o extrato daqui a pouco.' : 'Transferência concluída.'}
        </p>
        <div className="valor-comprovante">{reais(comprovante.valor)}</div>
        <dl className="cartao-dados">
          <div><dt>Para a chave</dt><dd>{comprovante.chave_destino}</dd></div>
          <div><dt>Quando</dt><dd>{dataHora(comprovante.criada_em)}</dd></div>
          <div><dt>Situação</dt><dd>{pendente ? 'Em processamento' : 'Concluída'}</dd></div>
          <div><dt>Código</dt><dd className="codigo">{comprovante.id.slice(0, 8)}</dd></div>
        </dl>
        <div className="espaco" />
        <div className="botoes-empilhados">
          <Link to="/" className="botao-principal">Voltar ao início</Link>
          <button type="button" className="botao-secundario" onClick={outroPix}>Fazer outro Pix</button>
        </div>
      </div>
    )
  }

  const centavosDigitados = paraCentavos(valor)

  return (
    <form className="tela tela-pix" onSubmit={enviar}>
      <div className="barra-topo"><Voltar /></div>
      <span className="sobretitulo">Área Pix</span>
      <h1 className="titulo">Enviar Pix</h1>

      <div className="campo margem-campo">
        <label htmlFor="chave-destino">Para quem?</label>
        <input id="chave-destino" placeholder="Chave Pix ou código copia e cola" maxLength={600}
          value={chave} onChange={(e) => mudarChave(e.target.value)} />
        {lido && <p role="status" className="nota-lido">{lido}</p>}
      </div>

      {recentes.length > 0 && (
        <>
          <span className="rotulo-secao">Contatos recentes</span>
          <div className="contatos">
            {recentes.map((c) => {
              const escolhido = chave.trim().toLowerCase() === c
              return (
                <button key={c} type="button" className="contato" aria-pressed={escolhido}
                  onClick={() => { setChave(c); setLido('') }} title={c}>
                  <span className={escolhido ? 'bolinha escolhida' : 'bolinha'}>{inicial(c)}</span>
                  <span className="nome-contato">{apelido(c)}</span>
                </button>
              )
            })}
          </div>
        </>
      )}

      <div className="caixa-valor">
        <label htmlFor="valor-pix">Quanto?</label>
        <div className="linha-valor">
          <span>R$</span>
          <input id="valor-pix" inputMode="decimal" placeholder="0,00" value={valor} onChange={(e) => setValor(e.target.value)} />
        </div>
        <div className="atalhos-valor">
          {ATALHOS.map((c) => (
            <button key={c} type="button" onClick={() => setValor(paraTexto(c))}>R$ {c / 100}</button>
          ))}
        </div>
      </div>

      {erro && <p role="alert" className="margem-topo">{erro}</p>}
      {centavosDigitados && saldo !== null && centavosDigitados > saldo && !erro && (
        <p className="nota margem-topo">O valor passa do seu saldo: o Pix vai ser recusado.</p>
      )}

      <div className="espaco" />

      <div className="pilula-saldo">
        <div>
          <span>Saldo disponível</span>
          <strong>{saldo === null ? '...' : reais(saldo)}</strong>
        </div>
        <button type="submit" disabled={enviando}>{enviando ? 'Enviando...' : 'Continuar'}</button>
      </div>
    </form>
  )
}
