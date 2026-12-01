import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { chamar } from '../api'
import { useSessao } from '../sessao'
import { reais, inicial } from '../formatar'
import CriarChave from '../componentes/CriarChave'
import BarraNavegacao from '../componentes/BarraNavegacao'
import Icone from '../componentes/Icone'
import LinhaMovimento from '../componentes/LinhaMovimento'

// bom dia, boa tarde ou boa noite conforme a hora do aparelho
function saudacao() {
  const h = new Date().getHours()
  if (h < 12) return 'Bom dia'
  if (h < 18) return 'Boa tarde'
  return 'Boa noite'
}

// olhinho do saldo, lembra a escolha nesse navegador. é so conveniencia, se o
// navegador bloquear o armazenamento cai no catch e volta a mostrar o saldo
function lerMostrar() {
  try { return localStorage.getItem('mostrarSaldo') !== 'nao' } catch { return true }
}
function gravarMostrar(mostrar) {
  try { localStorage.setItem('mostrarSaldo', mostrar ? 'sim' : 'nao') } catch { /* sem armazenamento */ }
}

// os botoes redondos de atalho, ficam numa lista pra gerar com map la embaixo
const ATALHOS = [
  { para: '/pix', icone: 'enviar', rotulo: 'Pagar' },
  { para: '/receber', icone: 'receber', rotulo: 'Receber' },
  { para: '/extrato', icone: 'lista', rotulo: 'Extrato' },
  { para: '/chaves', icone: 'chave', rotulo: 'Chaves' },
]

export default function Inicio() {
  const { usuario, conta, contaCriada, semConta, carregando, erro: erroSessao, sair } = useSessao()
  const [saldo, setSaldo] = useState(null)
  const [hoje, setHoje] = useState(null)
  const [lancamentos, setLancamentos] = useState([])
  const [naoLidas, setNaoLidas] = useState(0)
  const [aviso, setAviso] = useState(null) // aviso novo que acabou de chegar
  const [mostrar, setMostrar] = useState(lerMostrar) // passa a funcao, ai so le o localStorage uma vez
  const [erro, setErro] = useState('')
  const avisosVistos = useRef(null) // ids ja vistos, null = ainda n carregou a primeira vez

  // saldo, extrato e resumo vem separados, se um falhar os outros aparecem do msm jeito
  // por isso allSettled e n Promise.all (o all falha tudo se uma falhar)
  // o resumo so alimenta o "+ R$ X hoje", entao erro nele nem aparece
  const carregarConta = useCallback(async (c) => {
    const [s, e, r] = await Promise.allSettled([
      chamar(`/contas/${c.id}/saldo`),
      chamar(`/contas/${c.id}/extrato?limite=4`),
      chamar(`/contas/${c.id}/resumo`),
    ])
    if ([s, e, r].some((x) => x.status === 'rejected' && x.reason.status === 401)) return sair()
    if (s.status === 'fulfilled') setSaldo(s.value.saldo)
    if (e.status === 'fulfilled') setLancamentos(e.value.lancamentos)
    if (r.status === 'fulfilled') setHoje(r.value.hoje)
    const falha = [s, e].find((x) => x.status === 'rejected')
    setErro(falha ? falha.reason.message : '')
  }, [sair])

  // o aviso chega uns segundos dps do pix (outbox, worker e dai notificacoes)
  // entao a tela confere a cada 10s. aviso novo mostra no topo e atualiza o saldo
  // se o servico de notificacoes tiver fora a tela continua funcionando, so fica sem os avisos
  const conferirAvisos = useCallback(async (c) => {
    try {
      const { notificacoes } = await chamar('/notificacoes?limite=20')
      setNaoLidas(notificacoes.filter((n) => !n.lida).length)
      const vistos = avisosVistos.current
      // na primeira carga n mostra nada como "novo", senao td aviso antigo ia pular na tela
      const novos = vistos ? notificacoes.filter((n) => !n.lida && !vistos.has(n.id)) : []
      avisosVistos.current = new Set(notificacoes.map((n) => n.id))
      if (novos.length > 0) {
        setAviso(novos[0].mensagem)
        carregarConta(c)
      }
    } catch (err) {
      if (err.status === 401) sair()
    }
  }, [carregarConta, sair])

  useEffect(() => {
    if (!conta) return
    async function primeiraCarga() {
      await Promise.all([carregarConta(conta), conferirAvisos(conta)])
    }
    primeiraCarga()
    const timer = setInterval(() => conferirAvisos(conta), 10000)
    return () => clearInterval(timer) // para o polling qnd sai da tela
  }, [conta, carregarConta, conferirAvisos])

  // o aviso some sozinho dps de 6s
  useEffect(() => {
    if (!aviso) return
    const timer = setTimeout(() => setAviso(null), 6000)
    return () => clearTimeout(timer)
  }, [aviso])

  if (carregando) return <p className="carregando">Carregando...</p>
  if (erroSessao) return <p role="alert">{erroSessao}</p>
  // quem ainda n tem conta cai direto na tela de criar a chave pix
  if (semConta) return <CriarChave onCriada={contaCriada} onSair={sair} />

  const primeiroNome = usuario?.nome?.split(' ')[0] ?? ''

  function alternarSaldo() {
    gravarMostrar(!mostrar)
    setMostrar(!mostrar)
  }

  return (
    <div className="tela inicio">
      {aviso && (
        <Link to="/avisos" className="aviso-chegou" role="status">
          <Icone nome="sino" tamanho={18} />
          <span>{aviso}</span>
        </Link>
      )}

      <header className="cabecalho-inicio">
        <div className="quem">
          <Link to="/perfil" className="avatar-pequeno" aria-label="Perfil">{inicial(primeiroNome)}</Link>
          <div className="ola">
            <span>{saudacao()},</span>
            <strong>{primeiroNome}</strong>
          </div>
        </div>
        <Link to="/avisos" className="botao-icone" aria-label={naoLidas ? `Notificações: ${naoLidas} não lidas` : 'Notificações'}>
          <Icone nome="sino" />
          {naoLidas > 0 && <span className="ponto-novo" aria-hidden="true" />}
        </Link>
      </header>

      <section className="cartao-dourado" aria-label="Saldo">
        <div className="linha">
          <span>Saldo disponível</span>
          <button type="button" className="olho" onClick={alternarSaldo} aria-label={mostrar ? 'Esconder saldo' : 'Mostrar saldo'}>
            <Icone nome={mostrar ? 'olho' : 'olhoFechado'} tamanho={22} />
          </button>
        </div>
        {/* null = ainda carregando ou deu erro, ai mostra o traço */}
        <div className="valor-saldo">{saldo === null ? 'R$ —' : mostrar ? reais(saldo) : 'R$ ••••••'}</div>
        <div className="linha rodape-cartao">
          <span className="chave-cartao">Chave {conta.chave_pix}</span>
          {hoje?.entradas > 0 && mostrar && <span className="pilula-hoje">+ {reais(hoje.entradas)} hoje</span>}
        </div>
      </section>

      <nav className="atalhos" aria-label="Atalhos">
        {ATALHOS.map((a) => (
          <Link key={a.para} to={a.para} className="atalho">
            <span className="quadrado-icone"><Icone nome={a.icone} tamanho={24} /></span>
            {a.rotulo}
          </Link>
        ))}
      </nav>

      <section className="folha">
        <div className="cabeca-folha">
          <h2>Últimas movimentações</h2>
          <Link to="/extrato">Ver tudo</Link>
        </div>
        {erro && <p role="alert">{erro}</p>}
        {lancamentos.length === 0 && !erro && (
          <p className="vazio">Nenhuma movimentação</p>
        )}
        <ul className="lista-movimentos">
          {lancamentos.map((l) => <LinhaMovimento key={l.id} lancamento={l} destaque />)}
        </ul>
      </section>

      <BarraNavegacao />
    </div>
  )
}
