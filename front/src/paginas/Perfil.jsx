import { useState } from 'react'
import { Link } from 'react-router-dom'
import { sendPasswordResetEmail } from 'firebase/auth'
import { auth } from '../firebase'
import { useSessao } from '../sessao'
import { inicial, mesAno } from '../formatar'
import { mensagemFirebase } from '../entrada'
import Voltar from '../componentes/Voltar'
import Icone from '../componentes/Icone'
import BarraNavegacao from '../componentes/BarraNavegacao'

// item do menu do perfil. se tem "para" vira link de navegação, se n vira botao com onClick
// "perigo" deixa o icone vermelho (usado no encerrar conta)
function ItemMenu({ para, icone, children, onClick, perigo }) {
  const conteudo = (
    <>
      <span className={perigo ? 'quadrado-icone menu perigo' : 'quadrado-icone menu'}><Icone nome={icone} tamanho={18} /></span>
      <span className="rotulo-menu">{children}</span>
      <Icone nome="seta" tamanho={18} />
    </>
  )
  return para
    ? <Link to={para} className="item-menu">{conteudo}</Link>
    : <button type="button" className="item-menu" onClick={onClick}>{conteudo}</button>
}

export default function Perfil() {
  const { usuario, conta, carregando, erro: erroSessao, sair } = useSessao()
  const [aviso, setAviso] = useState('')
  const [erro, setErro] = useState('')

  // redefinir senha, quem manda o link por e-mail é o firebase (a senha nem fica com a gente)
  async function redefinirSenha() {
    setErro('')
    setAviso('')
    try {
      await sendPasswordResetEmail(auth, usuario.email)
      setAviso(`Enviamos um link de redefinição para ${usuario.email}`)
    } catch (err) {
      setErro(mensagemFirebase(err))
    }
  }

  if (carregando) return <p className="carregando">Carregando...</p>
  if (erroSessao) return <p role="alert">{erroSessao}</p>

  return (
    <div className="tela com-barra">
      <div className="barra-topo">
        <Voltar />
        <span className="titulo-barra">Meu perfil</span>
        <span className="largura-voltar" aria-hidden="true" />
      </div>

      <div className="quem-sou">
        <span className="avatar-grande">{inicial(usuario.nome)}</span>
        <strong>{usuario.nome}</strong>
        <span>{usuario.email}</span>
      </div>

      {/* quem encerrou a conta ainda ve o perfil, por isso os dados da conta so aparecem se tiver conta */}
      <dl className="cartao-dados">
        {conta && (
          <div><dt>Chave Pix</dt><dd>{conta.chave_pix}</dd></div>
        )}
        {conta && (
          <div><dt>Conta aberta em</dt><dd>{new Date(conta.criada_em).toLocaleDateString('pt-BR')}</dd></div>
        )}
        <div><dt>Cliente desde</dt><dd>{mesAno(usuario.criado_em)}</dd></div>
      </dl>

      <nav className="menu-perfil" aria-label="Opções do perfil">
        {conta && <ItemMenu para="/chaves" icone="chave">Minhas chaves Pix</ItemMenu>}
        <ItemMenu para="/avisos" icone="sino">Notificações</ItemMenu>
        <ItemMenu icone="cadeado" onClick={redefinirSenha}>Redefinir senha</ItemMenu>
        {conta && <ItemMenu para="/encerrar" icone="lixeira" perigo>Encerrar conta</ItemMenu>}
      </nav>
      {aviso && <p role="status" className="margem-topo">{aviso}</p>}
      {erro && <p role="alert" className="margem-topo">{erro}</p>}

      <button type="button" className="botao-sair" onClick={sair}>
        <Icone nome="sair" tamanho={18} />
        Sair da conta
      </button>

      <BarraNavegacao />
    </div>
  )
}
