import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { createUserWithEmailAndPassword, sendEmailVerification, deleteUser } from 'firebase/auth'
import { auth } from '../firebase'
import { entrarNoZync, mensagemFirebase } from '../entrada'
import { MarcaZ, NomeZync } from '../componentes/Logo'
import Voltar from '../componentes/Voltar'
import Icone from '../componentes/Icone'

// msm regra do auth, confere os dois digitos verificadores
// aqui é so pra mostrar o erro na hora, quem decide msm é o back
function cpfValido(cpf) {
  const n = cpf.replace(/\D/g, '') // tira ponto e traço
  // 11 digitos e n pode ser tudo igual, 111.111.111-11 passa na conta mas é invalido
  if (n.length !== 11 || /^(\d)\1+$/.test(n)) return false
  // calcula o 10o e o 11o digito e compara com o digitado
  for (const t of [9, 10]) {
    let soma = 0
    for (let i = 0; i < t; i++) soma += Number(n[i]) * (t + 1 - i)
    if (((soma * 10) % 11) % 10 !== Number(n[t])) return false
  }
  return true
}

// mascara do cpf enquanto digita, 12345678909 vira 123.456.789-09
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
  const [ocupado, setOcupado] = useState(false)
  const navegar = useNavigate()

  // gera o onChange de cada campo pra n escrever um por um
  const mudar = (campo) => (e) => setForm({ ...form, [campo]: e.target.value })

  async function cadastrar(e) {
    e.preventDefault()
    setErro('')
    if (!cpfValido(form.cpf)) return setErro('CPF inválido')
    if (!termos) return setErro('Aceite os termos de uso para continuar')

    setOcupado(true)
    let credencial
    try {
      // 1 cria no firebase, 2 cria no nosso auth com nome e cpf, 3 manda o e-mail de confirmação
      credencial = await createUserWithEmailAndPassword(auth, form.email, form.senha)
      await entrarNoZync(credencial.user, { nome: form.nome, cpf: form.cpf })
      await sendEmailVerification(credencial.user)
      // continua logada no firebase e a tela de confirmação entra sozinha qnd clicar no link
      // o nosso token so sai com o e-mail confirmado
      navegar('/confirmar-email')
    } catch (err) {
      // erro do nosso back, daí desfaz a conta do firebase pra poder tentar de novo
      // senao ficava usuario no firebase sem usuario no nosso banco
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

      <form id="form-cadastro" onSubmit={cadastrar} className="campos compactos">
        <div className="campo">
          <label htmlFor="nome">Nome completo</label>
          <input id="nome" autoComplete="name"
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
        {/* checkbox feito com botao pra estilizar, o aria-pressed avisa o leitor de tela */}
        <button type="button" className="termos" aria-pressed={termos} onClick={() => { setTermos(!termos); setErro('') }}>
          <span className={termos ? 'caixa marcada' : 'caixa'}>{termos && <Icone nome="check" tamanho={14} espessura={3} />}</span>
          Li e aceito os termos de uso e a política de privacidade
        </button>
        {erro && <p role="alert">{erro}</p>}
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
