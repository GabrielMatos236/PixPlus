import { useState } from 'react'
import { Link } from 'react-router-dom'
import { createUserWithEmailAndPassword, sendEmailVerification, signOut, deleteUser } from 'firebase/auth'
import { auth } from '../firebase'
import { entrarNoZync, mensagemFirebase } from '../entrada'
import { MarcaZ, NomeZync } from '../componentes/Logo'
import Voltar from '../componentes/Voltar'
import Icone from '../componentes/Icone'

// Mesma regra do Auth (auth/src/usuarios/validacao.js): os dois dígitos verificadores.
// O front confere só para mostrar o erro na hora; quem decide é o back.
function cpfValido(cpf) {
  const n = cpf.replace(/\D/g, '')
  if (n.length !== 11 || /^(\d)\1+$/.test(n)) return false
  for (const t of [9, 10]) {
    let soma = 0
    for (let i = 0; i < t; i++) soma += Number(n[i]) * (t + 1 - i)
    if (((soma * 10) % 11) % 10 !== Number(n[t])) return false
  }
  return true
}

// 12345678909 → 123.456.789-09, conforme a pessoa digita
function mascaraCpf(texto) {
  const n = texto.replace(/\D/g, '').slice(0, 11)
  return n
    .replace(/^(\d{3})(\d)/, '$1.$2')
    .replace(/^(\d{3})\.(\d{3})(\d)/, '$1.$2.$3')
    .replace(/\.(\d{3})(\d{1,2})$/, '.$1-$2')
}

export default function Cadastro() {
  const [form, setForm] = useState({ nome: '', email: '', cpf: '', senha: '' })
  const [termos, setTermos] = useState(false)
  const [erro, setErro] = useState('')
  const [aviso, setAviso] = useState('')
  const [ocupado, setOcupado] = useState(false)

  const mudar = (campo) => (e) => setForm({ ...form, [campo]: e.target.value })

  async function cadastrar(e) {
    e.preventDefault()
    setErro('')
    setAviso('')
    if (!cpfValido(form.cpf)) return setErro('CPF inválido: confira os números')
    if (!termos) return setErro('Para criar a conta, aceite os termos de uso')

    setOcupado(true)
    let credencial
    try {
      credencial = await createUserWithEmailAndPassword(auth, form.email, form.senha)
      await entrarNoZync(credencial.user, { nome: form.nome, cpf: form.cpf })
      await sendEmailVerification(credencial.user)
      localStorage.removeItem('token')
      await signOut(auth)
      setAviso('Enviamos um link para o seu e-mail. Confirme e depois faça login.')
    } catch (err) {
      // erro do nosso backend (não tem err.code): desfaz a conta do Firebase pra poder tentar de novo
      if (credencial && !err.code) await deleteUser(credencial.user).catch(() => {})
      setErro(mensagemFirebase(err))
    } finally {
      setOcupado(false)
    }
  }

  return (
    <div className="tela">
      <div className="barra-topo">
        <Voltar para="/login" />
        <div className="marca-pequena"><MarcaZ tamanho={28} /><NomeZync tamanho={18} /></div>
      </div>

      <h1 className="titulo">Criar conta</h1>
      <p className="subtitulo">Leva menos de um minuto.</p>

      <form id="form-cadastro" onSubmit={cadastrar} className="campos compactos">
        <div className="campo">
          <label htmlFor="nome">Nome completo</label>
          <input id="nome" placeholder="Como está no seu documento" autoComplete="name"
            value={form.nome} onChange={mudar('nome')} required />
        </div>
        <div className="campo">
          <label htmlFor="cpf">CPF</label>
          <input id="cpf" inputMode="numeric" placeholder="000.000.000-00"
            value={form.cpf} onChange={(e) => setForm({ ...form, cpf: mascaraCpf(e.target.value) })} required />
        </div>
        <div className="campo">
          <label htmlFor="email">E-mail</label>
          <input id="email" type="email" placeholder="voce@email.com" autoComplete="email"
            value={form.email} onChange={mudar('email')} required />
        </div>
        <div className="campo">
          <label htmlFor="senha">Senha</label>
          <input id="senha" type="password" placeholder="Mínimo de 8 caracteres" autoComplete="new-password"
            minLength={8} value={form.senha} onChange={mudar('senha')} required />
        </div>
        <button type="button" className="termos" aria-pressed={termos} onClick={() => { setTermos(!termos); setErro('') }}>
          <span className={termos ? 'caixa marcada' : 'caixa'}>{termos && <Icone nome="check" tamanho={14} espessura={3} />}</span>
          Li e aceito os termos de uso e a política de privacidade
        </button>
        {erro && <p role="alert">{erro}</p>}
        {aviso && <p role="status">{aviso}</p>}
      </form>

      <div className="espaco" />

      <div className="rodape-entrada">
        <button type="submit" form="form-cadastro" className="botao-principal" disabled={ocupado}>
          {ocupado ? 'Criando...' : 'Criar conta'}
        </button>
        <p>Já tem conta? <Link to="/login">Entrar</Link></p>
      </div>
    </div>
  )
}
