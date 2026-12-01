import { useEffect, useState } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import { chamar } from '../api'
import { useSessao } from '../sessao'
import { reais } from '../formatar'
import Voltar from '../componentes/Voltar'
import Icone from '../componentes/Icone'

// encerrar conta, é o D do crud (DELETE /contas/{id}). so funciona com saldo zero e é em
// dois passos, o primeiro clique so pede confirmação
export default function EncerrarConta() {
  const navegar = useNavigate()
  const { conta, semConta, carregando, erro: erroSessao, sair } = useSessao()
  const [saldo, setSaldo] = useState(null)
  const [confirmando, setConfirmando] = useState(false)
  const [encerrando, setEncerrando] = useState(false)
  const [erro, setErro] = useState('')

  // busca o saldo pq o botao so libera com saldo zerado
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
      // sem conta ativa o inicio mostra a tela de criar chave pix (da pra abrir outra conta)
      navegar('/', { replace: true })
    } catch (err) {
      if (err.status === 401) return sair()
      // 422 = entrou dinheiro dps q a tela abriu e o saldo n ta mais zero. o back confere de novo
      // entao mostra o erro, volta o botao e atualiza o saldo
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
        {/* o extrato continua guardado no banco (é soft delete), so a conta para de mexer com pix */}
        <li><Icone nome="lista" tamanho={18} />A conta não poderá enviar nem receber Pix</li>
        <li><Icone nome="chave" tamanho={18} />A chave Pix será liberada</li>
        <li><Icone nome="mais" tamanho={18} />Você poderá abrir uma nova conta depois</li>
      </ul>

      <div className="cartao-saldo-encerrar">
        <span>Saldo atual</span>
        <strong>{saldo === null ? '...' : reais(saldo)}</strong>
        {saldo !== null && !zerada && (
          <p className="nota">O saldo precisa estar zerado para encerrar a conta.</p>
        )}
      </div>

      {erro && <p role="alert" className="margem-topo">{erro}</p>}
      <div className="espaco" />

      {/* primeiro clique so abre a confirmação, o DELETE so vai no segundo */}
      {!confirmando ? (
        <button type="button" className="botao-perigo" disabled={!zerada} onClick={() => setConfirmando(true)}>
          Encerrar conta
        </button>
      ) : (
        <div className="confirmacao">
          <p>Esta ação não pode ser desfeita.</p>
          <button type="button" className="botao-perigo cheio" disabled={encerrando} onClick={encerrar}>
            {encerrando ? 'Encerrando...' : 'Confirmar'}
          </button>
          <button type="button" className="botao-secundario" disabled={encerrando} onClick={() => setConfirmando(false)}>
            Cancelar
          </button>
        </div>
      )}
    </div>
  )
}
