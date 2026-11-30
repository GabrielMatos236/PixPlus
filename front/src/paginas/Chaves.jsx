import { useState } from 'react'
import { Navigate } from 'react-router-dom'
import { chamar } from '../api'
import { useSessao } from '../sessao'
import { tipoDaChave } from '../formatar'
import { copiar } from '../copiar'
import Voltar from '../componentes/Voltar'
import Icone from '../componentes/Icone'

// Minhas chaves: mostra a chave da conta, copia e TROCA (PATCH /contas/{id}).
// Cada conta Zync tem uma chave, então "cadastrar nova chave" do design virou "trocar chave".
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
    if (!ok) setErro('Não deu para copiar. Selecione a chave e copie na mão.')
  }

  async function trocar(e) {
    e.preventDefault()
    if (salvando) return
    setErro('')
    setAviso('')
    setSalvando(true)
    try {
      const atualizada = await chamar(`/contas/${conta.id}`, { metodo: 'PATCH', corpo: { chave_pix: novaChave } })
      setConta(atualizada)
      setNovaChave('')
      setTrocandoAberto(false)
      setCopiada(false)
      setAviso(`Pronto: agora sua chave é ${atualizada.chave_pix}`)
    } catch (err) {
      if (err.status === 401) sair()
      else setErro(err.message) // 409 "chave pix já cadastrada", 400 chave inválida...
    } finally {
      setSalvando(false)
    }
  }

  return (
    <div className="tela">
      <div className="barra-topo"><Voltar /></div>
      <span className="sobretitulo">Área Pix</span>
      <h1 className="titulo">Minhas chaves</h1>
      <p className="subtitulo">Sua conta tem uma chave Pix.</p>

      <div className="cartao-chave">
        <span className="quadrado-icone pequeno"><Icone nome="chave" /></span>
        <div className="texto-chave">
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
        <p>A chave Pix é um apelido da sua conta. Quem tiver ela consegue te mandar dinheiro sem precisar de agência e conta.</p>
      </div>

      {aviso && <p role="status" className="margem-topo">{aviso}</p>}
      {erro && <p role="alert" className="margem-topo">{erro}</p>}

      <div className="espaco" />

      {trocandoAberto ? (
        <form onSubmit={trocar} className="form-trocar">
          <div className="campo">
            <label htmlFor="nova-chave">Nova chave Pix</label>
            <input id="nova-chave" placeholder="E-mail, CPF, celular ou o que preferir" maxLength={140}
              value={novaChave} onChange={(e) => setNovaChave(e.target.value)} required autoFocus />
          </div>
          <p className="nota">A chave antiga para de funcionar na hora: quem mandar Pix pra ela recebe "chave não encontrada".</p>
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
