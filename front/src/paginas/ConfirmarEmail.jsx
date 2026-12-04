import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { sendEmailVerification, signOut } from 'firebase/auth'
import { auth } from '../firebase'
import { entrarNoZync, mensagemFirebase } from '../entrada'
import { MarcaZ, NomeZync } from '../componentes/Logo'
import Icone from '../componentes/Icone'

export default function ConfirmarEmail() {
  const navegar = useNavigate()
  const [email, setEmail] = useState('')
  const [aviso, setAviso] = useState('')
  const [erro, setErro] = useState('')
  const [reenviando, setReenviando] = useState(false)

  useEffect(() => {
    let ativo = true
    let ocupado = false
    let timer

    async function conferir() {
      const usuario = auth.currentUser
      if (!usuario || ocupado) return
      ocupado = true
      try {
        await usuario.reload()
        if (usuario.emailVerified && ativo) {
          clearInterval(timer)
          await entrarNoZync(usuario, {}, true)
          navegar('/', { replace: true })
        }
      } catch (err) {
        if (ativo) setErro(mensagemFirebase(err))
      } finally {
        ocupado = false
      }
    }

    async function comecar() {
      await auth.authStateReady()
      if (!ativo) return
      if (!auth.currentUser) return navegar('/login', { replace: true })
      setEmail(auth.currentUser.email)
      conferir()
      timer = setInterval(conferir, 3000)
    }
    comecar()

    const aoVoltar = () => document.visibilityState === 'visible' && conferir()
    document.addEventListener('visibilitychange', aoVoltar)

    return () => {
      ativo = false
      clearInterval(timer)
      document.removeEventListener('visibilitychange', aoVoltar)
    }
  }, [navegar])

  async function reenviar() {
    setErro('')
    setAviso('')
    setReenviando(true)
    try {
      await sendEmailVerification(auth.currentUser)
      setAviso('E-mail reenviado')
    } catch (err) {
      setErro(mensagemFirebase(err))
    } finally {
      setReenviando(false)
    }
  }

  async function outraConta() {
    localStorage.removeItem('token')
    await signOut(auth)
    navegar('/login', { replace: true })
  }

  return (
    <div className="tela">
      <div className="barra-topo">
        <span />
        <div className="marca-pequena"><MarcaZ tamanho={28} /><NomeZync tamanho={18} /></div>
      </div>

      <div className="selo-ok envelope" aria-hidden="true"><Icone nome="email" tamanho={34} espessura={2} /></div>
      <h1 className="titulo centro">Confirme seu e-mail</h1>
      <p className="subtitulo centro">
        Enviamos um link de confirmação para <strong className="email-confirmar">{email || '...'}</strong>.
      </p>

      <div className="esperando" role="status" aria-live="polite">
        <span className="bolinha-pulsando" aria-hidden="true" />
        Aguardando confirmação
      </div>

      {aviso && <p role="status" className="centro margem-topo">{aviso}</p>}
      {erro && <p role="alert" className="centro margem-topo">{erro}</p>}

      <div className="espaco" />
      <div className="botoes-empilhados">
        <button type="button" className="botao-secundario" onClick={reenviar} disabled={reenviando}>
          {reenviando ? 'Enviando...' : 'Reenviar e-mail'}
        </button>
        <button type="button" className="link centro" onClick={outraConta}>Entrar com outra conta</button>
      </div>
    </div>
  )
}
