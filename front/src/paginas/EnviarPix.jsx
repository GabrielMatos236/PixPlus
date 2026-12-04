import { useEffect, useRef, useState } from 'react'
import { Link, Navigate } from 'react-router-dom'
import { chamar, gerarUuid } from '../api'
import { useSessao } from '../sessao'
import { reais, inicial, dataHora } from '../formatar'
import { lerCodigoPix } from '../pixCopiaECola'
import Voltar from '../componentes/Voltar'
import Icone from '../componentes/Icone'
import CampoValor from '../componentes/CampoValor'

const ATALHOS = [1000, 5000, 10000]

const apelido = (chave) => (chave.includes('@') ? chave.split('@')[0] : chave).slice(0, 10)

export default function EnviarPix() {
  const { conta, semConta, carregando, erro: erroSessao, sair } = useSessao()
  const [saldo, setSaldo] = useState(null)
  const [recentes, setRecentes] = useState([])
  const [chave, setChave] = useState('')
  const [centavos, setCentavos] = useState(0)
  const [lido, setLido] = useState('')
  const [erro, setErro] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [comprovante, setComprovante] = useState(null)
  const tentativa = useRef(null)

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

  function mudarChave(texto) {
    const codigo = lerCodigoPix(texto)
    if (codigo) {
      setChave(codigo.chave)
      if (codigo.centavos) setCentavos(codigo.centavos)
      setLido(`Código Pix lido: ${codigo.chave}${codigo.centavos ? `, ${reais(codigo.centavos)}` : ''}`)
    } else {
      setChave(texto)
      setLido('')
    }
  }

  async function enviar(e) {
    e.preventDefault()
    setErro('')
    if (!chave.trim()) return setErro('Informe a chave Pix')
    if (!centavos) return setErro('Informe o valor')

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
      tentativa.current = null
      setComprovante(t)
    } catch (err) {
      if (err.status === 401) return sair()
      if (err.status === 503) {
        setErro('Serviço indisponível no momento. Nenhum valor foi debitado.')
      } else if (!err.status || err.status >= 500) {
        setErro('Não foi possível confirmar o Pix. Verifique o extrato antes de tentar novamente.')
      } else {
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
    setCentavos(0)
    setLido('')
    chamar(`/contas/${conta.id}/saldo`).then((s) => setSaldo(s.saldo)).catch(() => {})
  }

  if (comprovante) {
    const pendente = comprovante.status === 'pendente'
    return (
      <div className="tela comprovante-pix">
        <div className="selo-ok" aria-hidden="true"><Icone nome={pendente ? 'info' : 'check'} tamanho={36} espessura={2.4} /></div>
        <h1 className="titulo centro">{pendente ? 'Pix em processamento' : 'Pix enviado'}</h1>
        {pendente && <p className="subtitulo centro">Isso pode levar alguns instantes.</p>}
        <div className="valor-comprovante">{reais(comprovante.valor)}</div>
        <dl className="cartao-dados">
          <div><dt>Para</dt><dd>{comprovante.chave_destino}</dd></div>
          <div><dt>Data</dt><dd>{dataHora(comprovante.criada_em)}</dd></div>
          <div><dt>Situação</dt><dd>{pendente ? 'Em processamento' : 'Concluída'}</dd></div>
          <div><dt>ID da transação</dt><dd className="codigo">{comprovante.id.slice(0, 8)}</dd></div>
        </dl>
        <div className="espaco" />
        <div className="botoes-empilhados">
          <Link to="/" className="botao-principal">Voltar ao início</Link>
          <button type="button" className="botao-secundario" onClick={outroPix}>Novo Pix</button>
        </div>
      </div>
    )
  }

  return (
    <form className="tela tela-pix" onSubmit={enviar}>
      <div className="barra-topo"><Voltar /></div>
      <span className="sobretitulo">Área Pix</span>
      <h1 className="titulo">Enviar Pix</h1>

      <div className="campo margem-campo">
        <label htmlFor="chave-destino">Chave Pix</label>
        <input id="chave-destino" placeholder="Chave ou Pix Copia e Cola" maxLength={600}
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
        <label htmlFor="valor-pix">Valor</label>
        <div className="linha-valor">
          <span>R$</span>
          <CampoValor id="valor-pix" centavos={centavos} onChange={setCentavos} />
        </div>
        <div className="atalhos-valor">
          {ATALHOS.map((c) => (
            <button key={c} type="button" onClick={() => setCentavos(c)}>R$ {c / 100}</button>
          ))}
        </div>
      </div>

      {erro && <p role="alert" className="margem-topo">{erro}</p>}
      {centavos > 0 && saldo !== null && centavos > saldo && !erro && (
        <p className="nota margem-topo">Saldo insuficiente</p>
      )}

      <div className="espaco" />

      <div className="pilula-saldo">
        <div>
          <span>Saldo disponível</span>
          <strong>{saldo === null ? '...' : reais(saldo)}</strong>
        </div>
        <button type="submit" disabled={enviando}>{enviando ? 'Enviando...' : 'Enviar'}</button>
      </div>
    </form>
  )
}
