import { useState } from 'react'
import { Navigate } from 'react-router-dom'
import { chamar } from '../api'
import { useSessao } from '../sessao'
import { tipoDaChave } from '../formatar'
import { copiar } from '../copiar'
import Voltar from '../componentes/Voltar'
import Icone from '../componentes/Icone'

// minhas chaves, mostra a chave da conta, copia e TROCA (PATCH /contas/{id})
// cada conta zync tem so uma chave, por isso o "cadastrar nova chave" do design virou "trocar chave"
export default function Chaves() {
  const { conta, setConta, semConta, carregando, erro: erroSessao, sair } = useSessao()
  const [copiada, setCopiada] = useState(false)
  const [trocandoAberto, setTrocandoAberto] = useState(false)
  const [novaChave, setNovaChave] = useState('')
  const [salvando, setSalvando] = useState(false)
  const [aviso, setAviso] = useState('')
  const [erro, setErro] = useState('')

  if (carregando) return <p className="carregando">Carregando...</p>
  if (erroSessao) return <p role="alert">{erroSessao}</p>
  if (semConta) return <Navigate to="/" replace />

  async function copiarChave() {
    const ok = await copiar(conta.chave_pix)
    setCopiada(ok)
    if (!ok) setErro('Não foi possível copiar a chave')
  }

  async function trocar(e) {
    e.preventDefault()
    if (salvando) return // trava contra clique duplo
    setErro('')
    setAviso('')
    setSalvando(true)
    try {
      // PATCH pq so muda um campo da conta, n substitui ela inteira
      const atualizada = await chamar(`/contas/${conta.id}`, { metodo: 'PATCH', corpo: { chave_pix: novaChave } })
      setConta(atualizada) // atualiza a sessao com a conta q o back devolveu
      setNovaChave('')
      setTrocandoAberto(false)
      setCopiada(false)
      setAviso('Chave Pix alterada')
    } catch (err) {
      if (err.status === 401) sair()
      else setErro(err.message) // 409 se a chave ja é de outra conta, 400 se a chave é invalida etc
    } finally {
      setSalvando(false)
    }
  }

  return (
    <div className="tela">
      <div className="barra-topo"><Voltar /></div>
      <span className="sobretitulo">Área Pix</span>
      <h1 className="titulo">Minhas chaves</h1>

      <div className="cartao-chave">
        <span className="quadrado-icone pequeno"><Icone nome="chave" /></span>
        <div className="texto-chave">
          {/* tipoDaChave adivinha pelo formato se é e-mail, cpf, celular... */}
          <span className="tipo-chave">{tipoDaChave(conta.chave_pix)}</span>
          <span className="valor-chave">{conta.chave_pix}</span>
          {copiada && <span className="copiada">Chave copiada</span>}
        </div>
        <button type="button" className="botao-copiar" onClick={copiarChave} aria-label={`Copiar chave ${conta.chave_pix}`}>
          <Icone nome="copiar" />
        </button>
      </div>

      <div className="caixa-info">
        <Icone nome="info" />
        <p>Compartilhe sua chave para receber Pix.</p>
      </div>

      {aviso && <p role="status" className="margem-topo">{aviso}</p>}
      {erro && <p role="alert" className="margem-topo">{erro}</p>}

      <div className="espaco" />

      {trocandoAberto ? (
        <form onSubmit={trocar} className="form-trocar">
          <div className="campo">
            <label htmlFor="nova-chave">Nova chave Pix</label>
            {/* maxLength 140 é o msm limite q o back aceita pra chave */}
            <input id="nova-chave" placeholder="E-mail, CPF ou celular" maxLength={140}
              value={novaChave} onChange={(e) => setNovaChave(e.target.value)} required autoFocus />
          </div>
          {/* a troca é na hora, quem mandar pix pra chave antiga recebe "chave nao encontrada" */}
          <p className="nota">A chave atual deixará de funcionar.</p>
          <button type="submit" className="botao-principal" disabled={salvando}>
            {salvando ? 'Trocando...' : 'Trocar chave'}
          </button>
          <button type="button" className="botao-secundario" onClick={() => { setTrocandoAberto(false); setErro('') }}>
            Cancelar
          </button>
        </form>
      ) : (
        <button type="button" className="botao-principal" onClick={() => { setTrocandoAberto(true); setAviso('') }}>
          <Icone nome="chave" />
          Trocar chave
        </button>
      )}
    </div>
  )
}
