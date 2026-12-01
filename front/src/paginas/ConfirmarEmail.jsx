import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { sendEmailVerification, signOut } from 'firebase/auth'
import { auth } from '../firebase'
import { entrarNoZync, mensagemFirebase } from '../entrada'
import { MarcaZ, NomeZync } from '../componentes/Logo'
import Icone from '../componentes/Icone'

// dps do cadastro (ou de um login com e-mail ainda n confirmado) a pessoa continua
// logada no firebase e fica nessa tela. a tela pergunta pro firebase a cada 3s se o
// e-mail ja foi confirmado (user.reload()). confirmou, pega um token NOVO do firebase
// (o guardado ainda diz "n confirmado"), troca pelo nosso jwt e entra
// funciona ate se abrir o link em outro aparelho, pq quem sabe se confirmou é o firebase
export default function ConfirmarEmail() {
  const navegar = useNavigate()
  const [email, setEmail] = useState('')
  const [aviso, setAviso] = useState('')
  const [erro, setErro] = useState('')
  const [reenviando, setReenviando] = useState(false)

  useEffect(() => {
    let ativo = true
    let ocupado = false // trava pra n rodar duas conferencias ao msm tempo (o timer e o visibilitychange)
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
      await auth.authStateReady() // espera o firebase recarregar a sessao salva no navegador
      if (!ativo) return
      // ninguem logado no firebase, n tem oq esperar aqui, volta pro login
      if (!auth.currentUser) return navegar('/login', { replace: true })
      setEmail(auth.currentUser.email)
      conferir()
      timer = setInterval(conferir, 3000) // polling, pergunta de novo a cada 3s
    }
    comecar()

    // voltou do app de e-mail pra essa aba, ai confere na hora sem esperar os 3s
    const aoVoltar = () => document.visibilityState === 'visible' && conferir()
    document.addEventListener('visibilitychange', aoVoltar)

    // saiu da tela, para o timer e tira o listener pra n ficar rodando escondido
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
      setErro(mensagemFirebase(err)) // se clicar mt vezes seguidas o firebase da auth/too-many-requests
    } finally {
      setReenviando(false)
    }
  }

  // limpa tudo (nosso token e o login do firebase) pra poder entrar com outro e-mail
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

      {/* aria-live pro leitor de tela ler sozinho qnd isso mudar */}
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
