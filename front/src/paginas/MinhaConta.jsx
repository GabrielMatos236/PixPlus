import { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { signOut } from 'firebase/auth'
import { chamar } from '../api'
import { reais } from '../formatar'
import { auth } from '../firebase'

// tela antiga de minha conta, era o U e o D do crud -> PATCH e DELETE /contas/{id}
// o C é o CriarChave e o R é o inicio
// n ta mais em rota nenhuma, virou Perfil, Chaves e EncerrarConta
export default function MinhaConta() {
  const navegar = useNavigate()
  const [conta, setConta] = useState(null)
  const [saldo, setSaldo] = useState(null)
  const [erro, setErro] = useState('')

  const [novaChave, setNovaChave] = useState('')
  const [trocando, setTrocando] = useState(false)
  const [avisoChave, setAvisoChave] = useState('')

  // encerrar é em dois passos, o primeiro clique so confirma
  const [confirmando, setConfirmando] = useState(false)
  const [encerrando, setEncerrando] = useState(false)

  const sair = useCallback(() => {
    localStorage.removeItem('token')
    signOut(auth)
    navegar('/login')
  }, [navegar])

  useEffect(() => {
    async function carregar() {
      try {
        const c = await chamar('/contas/minha')
        const s = await chamar(`/contas/${c.id}/saldo`)
        setConta(c)
        setSaldo(s.saldo)
      } catch (err) {
        if (err.status === 401) sair()
        else if (err.status === 404) navegar('/') // sem conta, o inicio oferece criar
        else setErro(err.message)
      }
    }
    carregar()
  }, [sair, navegar])

  async function trocarChave(e) {
    e.preventDefault()
    if (trocando) return
    setErro('')
    setAvisoChave('')
    setTrocando(true)
    try {
      const atualizada = await chamar(`/contas/${conta.id}`, {
        metodo: 'PATCH',
        corpo: { chave_pix: novaChave },
      })
      setConta(atualizada)
      setNovaChave('')
      setAvisoChave('Chave Pix alterada')
    } catch (err) {
      if (err.status === 401) sair()
      else setErro(err.message) // 409 se a chave ja é de outro, 400 se é invalida...
    } finally {
      setTrocando(false)
    }
  }

  async function encerrar() {
    if (encerrando) return
    setErro('')
    setEncerrando(true)
    try {
      await chamar(`/contas/${conta.id}`, { metodo: 'DELETE' })
      // sem conta o inicio mostra o criar chave pix
      navegar('/', { replace: true })
    } catch (err) {
      if (err.status === 401) return sair()
      // 422 -> entrou dinheiro dps q a tela abriu
      setErro(err.message)
      setConfirmando(false)
      const s = await chamar(`/contas/${conta.id}/saldo`).catch(() => null)
      if (s) setSaldo(s.saldo)
    } finally {
      setEncerrando(false)
    }
  }

  if (!conta) {
    return erro ? <p role="alert">{erro}</p> : <p className="sub">Carregando...</p>
  }

  const zerada = saldo === 0

  return (
    <div className="conta">
      <Link to="/" className="link">← Voltar</Link>
      <h1>Minha conta</h1>

      <section className="painel">
        <h2>Chave Pix</h2>
        <p className="chave-atual">{conta.chave_pix}</p>
        <form onSubmit={trocarChave}>
          <input
            placeholder="Nova chave Pix"
            aria-label="Nova chave Pix"
            value={novaChave}
            onChange={(e) => setNovaChave(e.target.value)}
            maxLength={140}
            required
          />
          <button type="submit" disabled={trocando}>
            {trocando ? 'Trocando...' : 'Trocar chave'}
          </button>
        </form>
        {avisoChave && <p role="status">{avisoChave}</p>}
        <p className="nota">A chave atual deixará de funcionar.</p>
      </section>

      <section className="painel">
        <h2>Encerrar conta</h2>
        <p className="nota">A conta não poderá enviar nem receber Pix.</p>
        {!zerada && (
          <p className="nota">
            O saldo precisa estar zerado para encerrar a conta. Saldo atual: <strong>{reais(saldo)}</strong>
          </p>
        )}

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
            <button type="button" className="link" disabled={encerrando} onClick={() => setConfirmando(false)}>
              Cancelar
            </button>
          </div>
        )}
      </section>

      {erro && <p role="alert">{erro}</p>}
    </div>
  )
}
