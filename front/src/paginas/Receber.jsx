import { useState } from 'react'
import { Navigate } from 'react-router-dom'
import { QRCodeSVG } from 'qrcode.react'
import { chamar } from '../api'
import { useSessao } from '../sessao'
import { paraCentavos, reais } from '../formatar'
import { gerarCodigoPix } from '../pixCopiaECola'
import { copiar } from '../copiar'
import Voltar from '../componentes/Voltar'
import Icone from '../componentes/Icone'

// Receber Pix: QR Code + "copia e cola" com a chave da conta (e o valor, se a
// pessoa preencher). Quem paga cola o código na tela de Pix, e a chave e o valor
// se preenchem sozinhos. Aqui também fica o depósito de teste (POST /depositos),
// que é como o dinheiro entra no Zync.
export default function Receber() {
  const { usuario, conta, semConta, carregando, erro: erroSessao, sair } = useSessao()
  const [valor, setValor] = useState('')
  const [copiado, setCopiado] = useState(false)
  const [aviso, setAviso] = useState('')
  const [erro, setErro] = useState('')

  const [depositoAberto, setDepositoAberto] = useState(false)
  const [valorDeposito, setValorDeposito] = useState('')
  const [depositando, setDepositando] = useState(false)

  if (carregando) return <p className="carregando">Carregando...</p>
  if (erroSessao) return <p role="alert">{erroSessao}</p>
  if (semConta) return <Navigate to="/" replace />

  // valor inválido ou vazio = código sem valor (quem paga escolhe)
  const centavos = valor.trim() ? paraCentavos(valor) : null
  const codigo = gerarCodigoPix({ chave: conta.chave_pix, nome: usuario?.nome, centavos })

  async function copiarCodigo() {
    setAviso('')
    const ok = await copiar(codigo)
    setCopiado(ok)
    if (!ok) setErro('Não deu para copiar o código neste navegador.')
  }

  // Compartilhar: no celular abre a lista de apps (WhatsApp etc.); sem esse
  // recurso no navegador, copia o código
  async function compartilhar() {
    setErro('')
    if (navigator.share) {
      try {
        await navigator.share({ title: 'Pix para o Zync', text: codigo })
      } catch {
        // a pessoa fechou a janela de compartilhar: nada a fazer
      }
      return
    }
    await copiarCodigo()
    setAviso('Este navegador não compartilha direto: o código foi copiado.')
  }

  async function depositar(e) {
    e.preventDefault()
    if (depositando) return
    setErro('')
    setAviso('')
    const centavosDeposito = paraCentavos(valorDeposito)
    if (!centavosDeposito) return setErro('Digite um valor entre 0,01 e 1.000.000,00, como 50,00')
    setDepositando(true)
    try {
      await chamar(`/contas/${conta.id}/depositos`, { metodo: 'POST', corpo: { valor: centavosDeposito } })
      const { saldo } = await chamar(`/contas/${conta.id}/saldo`)
      setValorDeposito('')
      setDepositoAberto(false)
      setAviso(`Depósito de ${reais(centavosDeposito)} feito. Saldo agora: ${reais(saldo)}.`)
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
          <input id="valor-receber" inputMode="decimal" placeholder="Deixe vazio pra quem paga escolher"
            value={valor} onChange={(e) => { setValor(e.target.value); setCopiado(false) }} />
        </div>
        {valor.trim() && !centavos && <p className="nota">Valor inválido: o código sai sem valor.</p>}
      </div>

      <div className="moldura-qr">
        <div className="fundo-qr">
          <QRCodeSVG value={codigo} size={176} bgColor="#F4EFE6" fgColor="#1A1206" level="M"
            title={`QR Code do Pix para ${conta.chave_pix}`} />
        </div>
      </div>

      <div className="chave-usada">
        <span>Chave usada</span>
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
              <input id="valor-deposito" inputMode="decimal" placeholder="50,00" autoFocus
                value={valorDeposito} onChange={(e) => setValorDeposito(e.target.value)} />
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
            {copiado ? 'Código copiado!' : 'Copiar código Pix'}
          </button>
          <button type="button" className="botao-secundario" onClick={compartilhar}>
            <Icone nome="compartilhar" />
            Compartilhar
          </button>
          <button type="button" className="link centro" onClick={() => { setDepositoAberto(true); setAviso('') }}>
            Fazer um depósito de teste
          </button>
        </div>
      )}
    </div>
  )
}
