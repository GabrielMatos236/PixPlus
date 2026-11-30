import { useEffect, useState } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import { chamar } from '../api'
import { useSessao } from '../sessao'
import { reais } from '../formatar'
import Voltar from '../componentes/Voltar'
import Icone from '../componentes/Icone'

// Encerrar conta: o D do CRUD (DELETE /contas/{id}). Só com saldo zero, e em dois
// passos: o primeiro clique só pergunta "tem certeza?".
export default function EncerrarConta() {
  const navegar = useNavigate()
  const { conta, semConta, carregando, erro: erroSessao, sair } = useSessao()
  const [saldo, setSaldo] = useState(null)
  const [confirmando, setConfirmando] = useState(false)
  const [encerrando, setEncerrando] = useState(false)
  const [erro, setErro] = useState('')

  useEffect(() => {
    if (!conta) return
    chamar(`/contas/${conta.id}/saldo`)
      .then((s) => setSaldo(s.saldo))
      .catch((err) => (err.status === 401 ? sair() : setErro(err.message)))
  }, [conta, sair])

  if (carregando) return <p className="carregando">Carregando...</p>
  if (erroSessao) return <p role="alert">{erroSessao}</p>
  if (semConta) return <Navigate to="/" replace />

  async function encerrar() {
    if (encerrando) return
    setErro('')
    setEncerrando(true)
    try {
      await chamar(`/contas/${conta.id}`, { metodo: 'DELETE' })
      // Sem conta ativa, o Início mostra "Crie sua chave Pix" (dá pra abrir outra)
      navegar('/', { replace: true })
    } catch (err) {
      if (err.status === 401) return sair()
      // 422 "conta só pode ser encerrada com saldo zero": entrou dinheiro desde que a tela abriu
      setErro(err.message)
      setConfirmando(false)
      const s = await chamar(`/contas/${conta.id}/saldo`).catch(() => null)
      if (s) setSaldo(s.saldo)
    } finally {
      setEncerrando(false)
    }
  }

  const zerada = saldo === 0

  return (
    <div className="tela">
      <div className="barra-topo"><Voltar para="/perfil" /></div>
      <h1 className="titulo">Encerrar conta</h1>
      <p className="subtitulo">Conta com a chave <strong>{conta.chave_pix}</strong></p>

      <ul className="lista-regras">
        <li><Icone nome="lista" tamanho={18} />O extrato fica guardado, mas a conta não recebe nem envia mais Pix.</li>
        <li><Icone nome="chave" tamanho={18} />A chave fica livre: você (ou outra pessoa) pode usar de novo.</li>
        <li><Icone nome="mais" tamanho={18} />Depois, você pode abrir uma conta nova quando quiser.</li>
      </ul>

      <div className="cartao-saldo-encerrar">
        <span>Saldo atual</span>
        <strong>{saldo === null ? '...' : reais(saldo)}</strong>
        {saldo !== null && !zerada && (
          <p className="nota">Para encerrar, o saldo precisa estar zerado. Envie o dinheiro por Pix antes.</p>
        )}
      </div>

      {erro && <p role="alert" className="margem-topo">{erro}</p>}
      <div className="espaco" />

      {!confirmando ? (
        <button type="button" className="botao-perigo" disabled={!zerada} onClick={() => setConfirmando(true)}>
          Encerrar conta
        </button>
      ) : (
        <div className="confirmacao">
          <p>Tem certeza? Não dá para desfazer.</p>
          <button type="button" className="botao-perigo cheio" disabled={encerrando} onClick={encerrar}>
            {encerrando ? 'Encerrando...' : 'Sim, encerrar'}
          </button>
          <button type="button" className="botao-secundario" disabled={encerrando} onClick={() => setConfirmando(false)}>
            Cancelar
          </button>
        </div>
      )}
    </div>
  )
}
