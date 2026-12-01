import { useCallback, useEffect, useState } from 'react'
import { chamar } from '../api'
import { useSair } from '../sessao'
import { diaRelativo, hora } from '../formatar'
import Voltar from '../componentes/Voltar'
import Icone from '../componentes/Icone'

// a notificação do back so tem o texto ("Você recebeu um Pix de R$ 25,00.") entao
// o titulo e o icone a gente descobre procurando palavra no texto com regex
function tipoDoAviso(mensagem) {
  if (/recebeu/i.test(mensagem)) return { titulo: 'Pix recebido', icone: 'receber' }
  if (/enviou/i.test(mensagem)) return { titulo: 'Pix enviado', icone: 'enviar' }
  return { titulo: 'Notificação', icone: 'sino' }
}

export default function Notificacoes() {
  const sair = useSair()
  const [avisos, setAvisos] = useState(null)
  const [erro, setErro] = useState('')
  const [marcando, setMarcando] = useState(false)

  const carregar = useCallback(async () => {
    try {
      const { notificacoes } = await chamar('/notificacoes?limite=50')
      setAvisos(notificacoes)
    } catch (err) {
      if (err.status === 401) sair()
      else setErro('Não foi possível carregar as notificações')
    }
  }, [sair])

  // aviso novo pode chegar a qualquer hora (outbox e worker), entao confere a cada 10s
  useEffect(() => {
    async function primeiraCarga() {
      await carregar()
    }
    primeiraCarga()
    const timer = setInterval(carregar, 10000)
    return () => clearInterval(timer)
  }, [carregar])

  // clicou no aviso, marca como lido com PATCH. se ja ta lido nem chama a api
  async function marcarLida(aviso) {
    if (aviso.lida) return
    try {
      const nova = await chamar(`/notificacoes/${aviso.id}`, { metodo: 'PATCH', corpo: { lida: true } })
      // troca so o aviso q mudou na lista, usando a versao q o back devolveu
      setAvisos((lista) => lista.map((a) => (a.id === nova.id ? nova : a)))
    } catch (err) {
      if (err.status === 401) sair()
      else setErro(err.message)
    }
  }

  // n existe rota de "marcar todas" no back, entao manda um PATCH por aviso n lido, todos em paralelo
  async function marcarTodas() {
    setMarcando(true)
    await Promise.all(avisos.filter((a) => !a.lida).map(marcarLida))
    setMarcando(false)
  }

  const naoLidas = avisos?.filter((a) => !a.lida).length ?? 0

  return (
    <div className="tela">
      <div className="barra-topo">
        <Voltar />
        {naoLidas > 0 && (
          <button type="button" className="link pequeno" onClick={marcarTodas} disabled={marcando}>
            Marcar todas como lidas
          </button>
        )}
      </div>
      <div className="titulo-com-contador">
        <h1 className="titulo">Notificações</h1>
        {naoLidas > 0 && <span className="contador">{naoLidas}</span>}
      </div>

      {erro && <p role="alert">{erro}</p>}
      {avisos === null && !erro && <p className="carregando">Carregando...</p>}
      {avisos?.length === 0 && <p className="vazio">Nenhuma notificação</p>}

      <ul className="lista-avisos">
        {avisos?.map((a, i) => {
          const { titulo, icone } = tipoDoAviso(a.mensagem)
          const dia = diaRelativo(a.criada_em)
          const novoDia = i === 0 || diaRelativo(avisos[i - 1].criada_em) !== dia
          return (
            <li key={a.id}>
              {novoDia && <span className="dia">{dia}</span>}
              <button type="button" className={a.lida ? 'aviso-linha' : 'aviso-linha nao-lida'} onClick={() => marcarLida(a)}>
                <span className="quadrado-icone pequeno"><Icone nome={icone} /></span>
                <span className="texto-aviso">
                  <span className="topo-aviso">
                    <strong>{titulo}</strong>
                    <span className="hora">{hora(a.criada_em)}</span>
                  </span>
                  <span className="mensagem">{a.mensagem}</span>
                </span>
                {!a.lida && <span className="ponto-nao-lida" aria-label="Não lida" />}
              </button>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
