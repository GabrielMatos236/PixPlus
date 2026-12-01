import { useState } from 'react'
import { chamar } from '../api'
import Icone from './Icone'

// primeira tela de quem ainda n tem conta (ou encerrou a anterior)
// aqui criar a conta é so escolher a chave pix (POST /contas), o resto o back preenche
export default function CriarChave({ onCriada, onSair }) {
  const [chave, setChave] = useState('')
  const [erro, setErro] = useState('')
  const [criando, setCriando] = useState(false)

  async function criar(e) {
    e.preventDefault()
    if (criando) return // clique duplo, sem isso o segundo clique virava 409 "vc ja tem uma conta"
    setErro('')
    setCriando(true)
    try {
      const conta = await chamar('/contas', { metodo: 'POST', corpo: { chave_pix: chave } })
      onCriada(conta) // avisa a tela de cima (o Inicio) q a conta existe agora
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

      <form id="form-criar-chave" onSubmit={criar} className="campos">
        <div className="campo">
          <label htmlFor="chave">Chave Pix</label>
          <input id="chave" placeholder="E-mail, CPF ou celular" maxLength={140}
            value={chave} onChange={(e) => setChave(e.target.value)} required />
        </div>
        {erro && <p role="alert">{erro}</p>}
      </form>

      <div className="caixa-info">
        <Icone nome="info" />
        <p>Compartilhe sua chave para receber Pix.</p>
      </div>

      <div className="espaco" />
      <button type="submit" form="form-criar-chave" className="botao-principal" disabled={criando}>
        {criando ? 'Criando...' : 'Criar conta'}
      </button>
    </div>
  )
}
