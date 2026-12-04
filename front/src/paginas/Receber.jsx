import { useState } from 'react'
import { Navigate } from 'react-router-dom'
import { QRCodeSVG } from 'qrcode.react'
import { chamar } from '../api'
import { useSessao } from '../sessao'
import { reais } from '../formatar'
import { gerarCodigoPix } from '../pixCopiaECola'
import { copiar } from '../copiar'
import Voltar from '../componentes/Voltar'
import Icone from '../componentes/Icone'
import CampoValor from '../componentes/CampoValor'

export default function Receber() {
  const { usuario, conta, semConta, carregando, erro: erroSessao, sair } = useSessao()
  const [centavos, setCentavos] = useState(0)
  const [copiado, setCopiado] = useState(false)
  const [aviso, setAviso] = useState('')
  const [erro, setErro] = useState('')

  const [depositoAberto, setDepositoAberto] = useState(false)
  const [centavosDeposito, setCentavosDeposito] = useState(0)
  const [depositando, setDepositando] = useState(false)

  if (carregando) return <p className="carregando">Carregando...</p>
  if (erroSessao) return <p role="alert">{erroSessao}</p>
  if (semConta) return <Navigate to="/" replace />

  const codigo = gerarCodigoPix({ chave: conta.chave_pix, nome: usuario?.nome, centavos })

  async function copiarCodigo() {
    setAviso('')
    const ok = await copiar(codigo)
    setCopiado(ok)
    if (!ok) setErro('Não foi possível copiar o código')
  }

  async function compartilhar() {
    setErro('')
    if (navigator.share) {
      try {
        await navigator.share({ title: 'Código Pix', text: codigo })
      } catch {}
      return
    }
    await copiarCodigo()
  }

  async function depositar(e) {
    e.preventDefault()
    if (depositando) return
    setErro('')
    setAviso('')
    if (!centavosDeposito) return setErro('Informe o valor')
    setDepositando(true)
    try {
      await chamar(`/contas/${conta.id}/depositos`, { metodo: 'POST', corpo: { valor: centavosDeposito } })
      const { saldo } = await chamar(`/contas/${conta.id}/saldo`)
      setCentavosDeposito(0)
      setDepositoAberto(false)
      setAviso(`Depósito realizado. Saldo: ${reais(saldo)}`)
    } catch (err) {
      if (err.status === 401) sair()
      else setErro(err.message)
    } finally {
      setDepositando(false)
    }
  }

  return (
    <div className="tela">
      <div className="barra-topo"><Voltar /></div>
      <span className="sobretitulo">Área Pix</span>
      <h1 className="titulo">Receber Pix</h1>

      <div className="campo margem-campo">
        <label htmlFor="valor-receber">Valor (opcional)</label>
        <div className="campo-com-prefixo">
          <span>R$</span>
          <CampoValor id="valor-receber" placeholder="0,00"
            centavos={centavos} onChange={(c) => { setCentavos(c); setCopiado(false) }} />
        </div>
      </div>

      <div className="moldura-qr">
        <div className="fundo-qr">
          <QRCodeSVG value={codigo} size={176} bgColor="#F4EFE6" fgColor="#1A1206" level="M"
            title={`QR Code do Pix para ${conta.chave_pix}`} />
        </div>
      </div>

      <div className="chave-usada">
        <span>Chave Pix</span>
        <strong>{conta.chave_pix}</strong>
      </div>

      {aviso && <p role="status" className="centro">{aviso}</p>}
      {erro && <p role="alert" className="centro">{erro}</p>}

      <div className="espaco" />

      {depositoAberto ? (
        <form onSubmit={depositar} className="form-trocar">
          <div className="campo">
            <label htmlFor="valor-deposito">Depósito de teste</label>
            <div className="campo-com-prefixo">
              <span>R$</span>
              <CampoValor id="valor-deposito" placeholder="50,00" autoFocus
                centavos={centavosDeposito} onChange={setCentavosDeposito} />
            </div>
          </div>
          <button type="submit" className="botao-principal" disabled={depositando}>
            {depositando ? 'Depositando...' : 'Depositar'}
          </button>
          <button type="button" className="botao-secundario" onClick={() => { setDepositoAberto(false); setErro('') }}>
            Cancelar
          </button>
        </form>
      ) : (
        <div className="botoes-empilhados">
          <button type="button" className="botao-principal" onClick={copiarCodigo}>
            <Icone nome="copiar" />
            {copiado ? 'Código copiado' : 'Copiar código Pix'}
          </button>
          <button type="button" className="botao-secundario" onClick={compartilhar}>
            <Icone nome="compartilhar" />
            Compartilhar
          </button>
          <button type="button" className="link centro" onClick={() => { setDepositoAberto(true); setAviso('') }}>
            Depósito de teste
          </button>
        </div>
      )}
    </div>
  )
}
