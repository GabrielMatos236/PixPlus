import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { signInWithEmailAndPassword, sendPasswordResetEmail } from 'firebase/auth'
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
      // quem confere e-mail e senha é o firebase, a gente n guarda senha nenhuma desse login
      const credencial = await signInWithEmailAndPassword(auth, email, senha)
      // e-mail ainda n confirmado, vai pra tela q fica esperando a confirmação e entra sozinha
      if (!credencial.user.emailVerified) return navegar('/confirmar-email')
      // deu certo no firebase, agr troca o token dele pelo nosso jwt
      await entrarNoZync(credencial.user)
      navegar('/')
    } catch (err) {
      setErro(mensagemFirebase(err))
    } finally {
      setOcupado(false)
    }
  }

  // "esqueci minha senha", o proprio firebase manda o link de redefinir por e-mail
  async function esqueci() {
    setErro('')
    setAviso('')
    if (!email.trim()) {
      setErro('Informe o e-mail')
      return
    }
    try {
      await sendPasswordResetEmail(auth, email.trim())
      // o firebase n fala se o e-mail existe ou n (pra ninguem descobrir quem tem conta)
      // por isso a msg é "se estiver cadastrado"
      setAviso('Se o e-mail estiver cadastrado, você receberá um link para redefinir a senha.')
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
          <input id="senha" type="password" autoComplete="current-password"
            value={senha} onChange={(e) => setSenha(e.target.value)} required />
        </div>
        <button type="button" className="link esqueci" onClick={esqueci}>Esqueci minha senha</button>
        {erro && <p role="alert">{erro}</p>}
        {aviso && <p role="status">{aviso}</p>}
      </form>

      <div className="espaco" />

      <div className="rodape-entrada">
        {/* o botao fica fora do form, por isso o form="form-login" pra ele ainda enviar o form */}
        <button type="submit" form="form-login" className="botao-principal" disabled={ocupado}>
          {ocupado ? 'Entrando...' : 'Entrar'}
        </button>
        <p>Ainda não tem conta? <Link to="/cadastro">Criar conta</Link></p>
      </div>
    </div>
  )
}
