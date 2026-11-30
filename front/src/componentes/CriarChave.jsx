import { useState } from 'react'
import { chamar } from '../api'
import Icone from './Icone'

// Primeira tela de quem ainda não tem conta (ou encerrou a anterior):
// criar a conta é escolher a chave Pix (POST /contas).
export default function CriarChave({ onCriada, onSair }) {
  const [chave, setChave] = useState('')
  const [erro, setErro] = useState('')
  const [criando, setCriando] = useState(false)

  async function criar(e) {
    e.preventDefault()
    if (criando) return // clique duplo: o segundo virava 409 "você já tem uma conta"
    setErro('')
    setCriando(true)
    try {
      const conta = await chamar('/contas', { metodo: 'POST', corpo: { chave_pix: chave } })
      onCriada(conta)
    } catch (err) {
      if (err.status === 401) onSair()
      else setErro(err.message)
    } finally {
      setCriando(false)
    }
  }

  return (
    <div className="tela">
      <div className="barra-topo">
        <span />
        <button type="button" className="link" onClick={onSair}>Sair</button>
      </div>
      <span className="sobretitulo">Área Pix</span>
      <h1 className="titulo">Crie sua chave Pix</h1>
      <p className="subtitulo">É com ela que a sua conta Zync nasce.</p>

      <form id="form-criar-chave" onSubmit={criar} className="campos">
        <div className="campo">
          <label htmlFor="chave">Sua chave</label>
          <input id="chave" placeholder="E-mail, CPF, celular ou o que preferir" maxLength={140}
            value={chave} onChange={(e) => setChave(e.target.value)} required />
        </div>
        {erro && <p role="alert">{erro}</p>}
      </form>

      <div className="caixa-info">
        <Icone nome="info" />
        <p>A chave Pix é um apelido da sua conta. Quem tiver ela consegue te mandar dinheiro sem precisar de agência e conta.</p>
      </div>

      <div className="espaco" />
      <button type="submit" form="form-criar-chave" className="botao-principal" disabled={criando}>
        {criando ? 'Criando...' : 'Criar conta'}
      </button>
    </div>
  )
}
