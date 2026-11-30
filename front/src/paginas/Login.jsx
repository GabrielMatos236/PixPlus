import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { signInWithEmailAndPassword, signOut, sendPasswordResetEmail } from 'firebase/auth'
import { auth } from '../firebase'
import { entrarNoZync, mensagemFirebase } from '../entrada'
import { LogoIcone, NomeZync } from '../componentes/Logo'

export default function Login() {
  const [email, setEmail] = useState('')
  const [senha, setSenha] = useState('')
  const [erro, setErro] = useState('')
  const [aviso, setAviso] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const navegar = useNavigate()

  async function entrar(e) {
    e.preventDefault()
    setErro('')
    setAviso('')
    setOcupado(true)
    try {
      const credencial = await signInWithEmailAndPassword(auth, email, senha)
      if (!credencial.user.emailVerified) {
        await signOut(auth)
        setErro('Confirme seu e-mail antes de entrar. Enviamos um link quando você criou a conta.')
        return
      }
      await entrarNoZync(credencial.user)
      navegar('/')
    } catch (err) {
      setErro(mensagemFirebase(err))
    } finally {
      setOcupado(false)
    }
  }

  // "Esqueci minha senha": o Firebase manda o link de redefinição por e-mail.
  async function esqueci() {
    setErro('')
    setAviso('')
    if (!email.trim()) {
      setErro('Digite seu e-mail no campo acima para receber o link.')
      return
    }
    try {
      await sendPasswordResetEmail(auth, email.trim())
      // O Firebase não conta se o e-mail existe (para ninguém descobrir quem tem conta)
      setAviso(`Se existir uma conta com ${email.trim()}, enviamos um link para criar uma senha nova.`)
    } catch (err) {
      setErro(mensagemFirebase(err))
    }
  }

  return (
    <div className="tela-entrada">
      <div className="halo-topo" aria-hidden="true" />
      <div className="cabeca-login">
        <LogoIcone tamanho={76} />
        <h1><NomeZync tamanho={30} /></h1>
        <p>Seu dinheiro, na hora.</p>
      </div>

      <form id="form-login" onSubmit={entrar} className="campos">
        <div className="campo">
          <label htmlFor="email">E-mail</label>
          <input id="email" type="email" placeholder="voce@email.com" autoComplete="email"
            value={email} onChange={(e) => setEmail(e.target.value)} required />
        </div>
        <div className="campo">
          <label htmlFor="senha">Senha</label>
          <input id="senha" type="password" placeholder="Mínimo de 8 caracteres" autoComplete="current-password"
            value={senha} onChange={(e) => setSenha(e.target.value)} required />
        </div>
        <button type="button" className="link esqueci" onClick={esqueci}>Esqueci minha senha</button>
        {erro && <p role="alert">{erro}</p>}
        {aviso && <p role="status">{aviso}</p>}
      </form>

      <div className="espaco" />

      <div className="rodape-entrada">
        <button type="submit" form="form-login" className="botao-principal" disabled={ocupado}>
          {ocupado ? 'Entrando...' : 'Entrar'}
        </button>
        <p>Ainda não tem conta? <Link to="/cadastro">Criar conta</Link></p>
      </div>
    </div>
  )
}
