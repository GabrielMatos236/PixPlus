import { useEffect, useRef, useState } from 'react'
import { Link, Navigate } from 'react-router-dom'
import { chamar, gerarUuid } from '../api'
import { useSessao } from '../sessao'
import { reais, inicial, dataHora } from '../formatar'
import { lerCodigoPix } from '../pixCopiaECola'
import Voltar from '../componentes/Voltar'
import Icone from '../componentes/Icone'
import CampoValor from '../componentes/CampoValor'

// botoes de valor rapido R$ 10, 50 e 100 em centavos
// o app todo usa centavos inteiros pq float com dinheiro arredonda errado
const ATALHOS = [1000, 5000, 10000]

// nome curtinho do contato embaixo da bolinha, "bia@zync" vira "bia"
// o resto corta em 10 letras pra n quebrar o layout
const apelido = (chave) => (chave.includes('@') ? chave.split('@')[0] : chave).slice(0, 10)

export default function EnviarPix() {
  const { conta, semConta, carregando, erro: erroSessao, sair } = useSessao()
  const [saldo, setSaldo] = useState(null)
  const [recentes, setRecentes] = useState([])
  const [chave, setChave] = useState('')
  const [centavos, setCentavos] = useState(0) // sempre em centavos
  const [lido, setLido] = useState('') // msg qnd cola um codigo copia e cola
  const [erro, setErro] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [comprovante, setComprovante] = useState(null)
  // idempotency key do pix q ta tentando
  // se der erro e tentar o MESMO pix vai a msm chave e o back n cobra 2x
  // mudou destino ou valor é outro pix e chave nova
  // useRef pq mudar isso n precisa redesenhar a tela
  const tentativa = useRef(null)

  // carrega o saldo e os contatos recentes
  // q sao as ultimas chaves q recebeu pix, tirado dos debitos do extrato
  useEffect(() => {
    if (!conta) return
    async function carregar() {
      try {
        // as duas em paralelo, mais rapido
        const [s, e] = await Promise.all([
          chamar(`/contas/${conta.id}/saldo`),
          chamar(`/contas/${conta.id}/extrato?tipo=debito&limite=30`),
        ])
        setSaldo(s.saldo)
        // o Set tira repetida e o filter(Boolean) tira deposito q n tem contraparte
        const chaves = [...new Set(e.lancamentos.map((l) => l.contraparte).filter(Boolean))]
        setRecentes(chaves.slice(0, 4))
      } catch (err) {
        if (err.status === 401) sair() // 401 é token vencido, entao desloga
        else setErro(err.message)
      }
    }
    carregar()
  }, [conta, sair])

  // carregando nem mostra o form, e sem conta volta pro inicio q é onde cria a chave
  if (carregando) return <p className="carregando">Carregando...</p>
  if (erroSessao) return <p role="alert">{erroSessao}</p>
  if (semConta) return <Navigate to="/" replace />

    // se colar um copia e cola no campo da chave ja tira a chave e o valor e preenche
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
    e.preventDefault() // senao o form recarrega a pagina
    setErro('')
    // checagem basica pra n chamar o back a toa
    if (!chave.trim()) return setErro('Informe a chave Pix')
    if (!centavos) return setErro('Informe o valor')

    // normaliza igual o back, sem espaço e minusculo
    // senao "Bia@zync" e "bia@zync" pareciam dois pix diferentes
    const destino = chave.trim().toLowerCase()
    // msm pix de antes reaproveita a chave, senao gera nova
    const mesmoPix = tentativa.current?.destino === destino && tentativa.current?.centavos === centavos
    if (!mesmoPix) tentativa.current = { chave: gerarUuid(), destino, centavos }

    setEnviando(true)
    try {
      const t = await chamar('/transferencias', {
        metodo: 'POST',
        corpo: { chave_destino: chave, valor: centavos },
        // a Idempotency-Key vai no cabeçalho e faz o back n processar 2x
        cabecalhos: { 'Idempotency-Key': tentativa.current.chave },
      })
      tentativa.current = null // veio 201 ou 202, esse pix acabou
      setComprovante(t)
    } catch (err) {
      if (err.status === 401) return sair()
      if (err.status === 503) {
        // 503 so vem ANTES do pix existir entao nada foi cobrado
        // se o contas cair no MEIO o back da 202 e mostra em processamento
        setErro('Serviço indisponível no momento. Nenhum valor foi debitado.')
      } else if (!err.status || err.status >= 500) {
        // rede caiu ou outro 5xx, n da pra saber se passou
        // a chave fica guardada e repetindo o MESMO pix o back devolve o original
        // mudou valor ou chave é pix novo e o antigo pode ter passado, por isso pede pra ver o extrato
        setErro('Não foi possível confirmar o Pix. Verifique o extrato antes de tentar novamente.')
      } else {
        // 400, 404 e 422 é resposta final, a proxima ja é pix novo
        tentativa.current = null
        setErro(err.message)
      }
    } finally {
      setEnviando(false)
    }
  }

  // limpa tudo pra outro pix e atualiza o saldo
  // catch vazio pq se falhar so fica o saldo antigo, n vale mostrar erro
  function outroPix() {
    setComprovante(null)
    setChave('')
    setCentavos(0)
    setLido('')
    chamar(`/contas/${conta.id}/saldo`).then((s) => setSaldo(s.saldo)).catch(() => {})
  }

  // comprovante, "pendente" é o 202 q o pix ta registrado mas ainda vai terminar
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
          {/* so 8 caracteres do uuid pq inteiro n cabe */}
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
        {/* 600 pq o copia e cola é bem maior q uma chave */}
        <input id="chave-destino" placeholder="Chave ou Pix Copia e Cola" maxLength={600}
          value={chave} onChange={(e) => mudarChave(e.target.value)} />
        {lido && <p role="status" className="nota-lido">{lido}</p>}
      </div>

      {recentes.length > 0 && (
        <>
          <span className="rotulo-secao">Contatos recentes</span>
          <div className="contatos">
            {recentes.map((c) => {
              // marca o contato q ja ta no campo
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
      {/* avisa se passa do saldo, quem recusa msm é o back */}
      {centavos > 0 && saldo !== null && centavos > saldo && !erro && (
        <p className="nota margem-topo">Saldo insuficiente</p>
      )}

      <div className="espaco" />

      <div className="pilula-saldo">
        <div>
          <span>Saldo disponível</span>
          <strong>{saldo === null ? '...' : reais(saldo)}</strong>
        </div>
        {/* disabled enquanto envia pra n clicar 2x */}
        <button type="submit" disabled={enviando}>{enviando ? 'Enviando...' : 'Enviar'}</button>
      </div>
    </form>
  )
}
