import { useEffect, useRef, useState } from 'react'
import { Link, Navigate } from 'react-router-dom'
import { chamar, gerarUuid } from '../api'
import { useSessao } from '../sessao'
import { reais, inicial, dataHora } from '../formatar'
import { lerCodigoPix } from '../pixCopiaECola'
import Voltar from '../componentes/Voltar'
import Icone from '../componentes/Icone'
import CampoValor from '../componentes/CampoValor'

// botoes de valor rapido (R$ 10, 50 e 100). ta em centavos pq o app inteiro trabalha
// com centavos inteiros, float com dinheiro da erro de arredondamento
const ATALHOS = [1000, 5000, 10000]

// nome curtinho do contato embaixo da bolinha. chave tipo "bia@zync" vira so "bia",
// qualquer outra aparece inteira mas cortada em 10 letras pra n quebrar o layout
const apelido = (chave) => (chave.includes('@') ? chave.split('@')[0] : chave).slice(0, 10)

export default function EnviarPix() {
  const { conta, semConta, carregando, erro: erroSessao, sair } = useSessao()
  const [saldo, setSaldo] = useState(null)
  const [recentes, setRecentes] = useState([])
  const [chave, setChave] = useState('')
  const [centavos, setCentavos] = useState(0) // valor do pix sempre em centavos
  const [lido, setLido] = useState('') // msg q aparece qnd a pessoa cola um codigo copia e cola
  const [erro, setErro] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [comprovante, setComprovante] = useState(null)
  // idempotency key do pix q ta sendo tentado, guarda { chave, destino, centavos }
  // se der erro de rede ou 5xx e a pessoa tentar o MESMO pix de novo vai a mesma chave
  // e o back reconhece e n cobra duas vezes. mudou destino ou valor ai é outro pix e gera chave nova
  // é useRef e n useState pq mudar isso n precisa redesenhar a tela
  const tentativa = useRef(null)

  // carrega o saldo e os "contatos recentes", q sao as ultimas chaves pra quem a pessoa
  // mandou pix (pega dos debitos do extrato, q vem com a chave da outra conta)
  useEffect(() => {
    if (!conta) return
    async function carregar() {
      try {
        // as duas chamadas vao em paralelo, bem mais rapido q uma esperando a outra
        const [s, e] = await Promise.all([
          chamar(`/contas/${conta.id}/saldo`),
          chamar(`/contas/${conta.id}/extrato?tipo=debito&limite=30`),
        ])
        setSaldo(s.saldo)
        // o Set tira chave repetida e o filter(Boolean) tira lancamento sem contraparte (tipo deposito)
        const chaves = [...new Set(e.lancamentos.map((l) => l.contraparte).filter(Boolean))]
        setRecentes(chaves.slice(0, 4))
      } catch (err) {
        if (err.status === 401) sair() // 401 = token venceu, entao desloga
        else setErro(err.message)
      }
    }
    carregar()
  }, [conta, sair])

  // enquanto a sessao carrega nem mostra o form. e sem conta volta pro inicio, q é onde cria a chave
  if (carregando) return <p className="carregando">Carregando...</p>
  if (erroSessao) return <p role="alert">{erroSessao}</p>
  if (semConta) return <Navigate to="/" replace />

  // se a pessoa colar um codigo copia e cola (aquele da tela receber) no campo da chave
  // a gente tira a chave e o valor de dentro dele e ja preenche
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
    // checagem basica antes de chamar o back, so pra n gastar requisição a toa
    if (!chave.trim()) return setErro('Informe a chave Pix')
    if (!centavos) return setErro('Informe o valor')

    // normaliza igual o back faz (tira espaço das pontas e deixa minusculo)
    // senao "Bia@zync" e "bia@zync" iam parecer dois pix diferentes
    const destino = chave.trim().toLowerCase()
    // se é o msm pix da tentativa anterior reaproveita a chave, se n gera uma nova
    const mesmoPix = tentativa.current?.destino === destino && tentativa.current?.centavos === centavos
    if (!mesmoPix) tentativa.current = { chave: gerarUuid(), destino, centavos }

    setEnviando(true)
    try {
      const t = await chamar('/transferencias', {
        metodo: 'POST',
        corpo: { chave_destino: chave, valor: centavos },
        // a Idempotency-Key vai no cabeçalho, é ela q faz o back n processar o msm pix 2x
        cabecalhos: { 'Idempotency-Key': tentativa.current.chave },
      })
      tentativa.current = null // veio 201 (concluido) ou 202 (em processamento), esse pix acabou aqui
      setComprovante(t)
    } catch (err) {
      if (err.status === 401) return sair()
      if (err.status === 503) {
        // 503 so vem ANTES do pix existir (contas fora do ar na hora de buscar as contas)
        // entao nada foi gravado nem cobrado. se contas cair no MEIO do pix o back
        // responde 202 e cai no comprovante "em processamento"
        setErro('Serviço indisponível no momento. Nenhum valor foi debitado.')
      } else if (!err.status || err.status >= 500) {
        // sem resposta (rede caiu) ou outro 5xx, ai n da pra saber se o pix passou ou nao
        // por isso a chave fica guardada, repetindo o MESMO pix o back devolve o resultado do original
        // se a pessoa mudar o valor ou a chave vira um pix novo e o antigo pode ter passado,
        // por isso pede pra conferir o extrato antes
        setErro('Não foi possível confirmar o Pix. Verifique o extrato antes de tentar novamente.')
      } else {
        // 400, 404, 422 é resposta definitiva do back. a proxima tentativa ja é um pix novo
        tentativa.current = null
        setErro(err.message)
      }
    } finally {
      setEnviando(false)
    }
  }

  // limpa tudo pra fazer outro pix e atualiza o saldo
  // o catch vazio é pq se falhar so fica aparecendo o saldo antigo msm, n vale mostrar erro
  function outroPix() {
    setComprovante(null)
    setChave('')
    setCentavos(0)
    setLido('')
    chamar(`/contas/${conta.id}/saldo`).then((s) => setSaldo(s.saldo)).catch(() => {})
  }

  // tela do comprovante. "pendente" é qnd o back respondeu 202, o pix ta registrado mas ainda vai terminar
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
          {/* so os 8 primeiros caracteres do uuid, o inteiro é grande demais pra tela */}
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
        {/* maxLength 600 pq o codigo copia e cola é bem maior q uma chave normal */}
        <input id="chave-destino" placeholder="Chave ou Pix Copia e Cola" maxLength={600}
          value={chave} onChange={(e) => mudarChave(e.target.value)} />
        {lido && <p role="status" className="nota-lido">{lido}</p>}
      </div>

      {recentes.length > 0 && (
        <>
          <span className="rotulo-secao">Contatos recentes</span>
          <div className="contatos">
            {recentes.map((c) => {
              // marca a bolinha do contato q ja ta escolhido no campo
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
      {/* avisa antes de mandar se o valor passa do saldo. quem recusa de vdd é o back, isso aqui é so aviso */}
      {centavos > 0 && saldo !== null && centavos > saldo && !erro && (
        <p className="nota margem-topo">Saldo insuficiente</p>
      )}

      <div className="espaco" />

      <div className="pilula-saldo">
        <div>
          <span>Saldo disponível</span>
          <strong>{saldo === null ? '...' : reais(saldo)}</strong>
        </div>
        {/* disabled enquanto envia pra pessoa n clicar 2x seguidas */}
        <button type="submit" disabled={enviando}>{enviando ? 'Enviando...' : 'Enviar'}</button>
      </div>
    </form>
  )
}
