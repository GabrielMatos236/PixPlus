import { useCallback, useEffect, useState } from 'react'
import { Navigate } from 'react-router-dom'
import { chamar } from '../api'
import { useSessao } from '../sessao'
import { reais, diaRelativo, descricao } from '../formatar'
import Voltar from '../componentes/Voltar'
import Icone from '../componentes/Icone'
import LinhaMovimento from '../componentes/LinhaMovimento'
import BarraNavegacao from '../componentes/BarraNavegacao'

// o id é o q vai no ?tipo= da api, vazio = sem filtro
const FILTROS = [
  { id: '', rotulo: 'Tudo' },
  { id: 'credito', rotulo: 'Entradas' },
  { id: 'debito', rotulo: 'Saídas' },
]
const POR_PAGINA = 20 // paginação, n traz o extrato inteiro de uma vez

// "2026-11" vira "nov". usa o dia 15 meio dia pra fuso horario nenhum jogar pro mes do lado
const mesCurto = (mes) =>
  new Date(`${mes}-15T12:00:00`).toLocaleDateString('pt-BR', { month: 'short' }).replace('.', '')

// tipo "Novembro de 2026", com a primeira letra maiuscula
function mesAtual() {
  const texto = new Date().toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' })
  return texto[0].toUpperCase() + texto.slice(1)
}

// baixar extrato, pega todas as paginas (de 100 em 100) e monta um csv q abre no excel
// usa ponto e virgula pra separar e virgula no decimal pq é o padrao do excel em portugues
async function baixarCsv(contaId) {
  const linhas = [['data', 'descricao', 'outra conta', 'valor (R$)'].join(';')]
  // o total de paginas so se sabe dps da primeira chamada, por isso ele é atualizado dentro do loop
  for (let pagina = 1, paginas = 1; pagina <= paginas; pagina++) {
    const e = await chamar(`/contas/${contaId}/extrato?pagina=${pagina}&limite=100`)
    paginas = e.paginas
    for (const l of e.lancamentos) {
      // debito vira negativo e centavos vira reais so aqui na hora de exportar
      const valor = ((l.tipo === 'credito' ? 1 : -1) * l.valor / 100).toFixed(2).replace('.', ',')
      linhas.push([new Date(l.criado_em).toLocaleString('pt-BR'), descricao(l), l.contraparte ?? '', valor].join(';'))
    }
  }
  // o BOM (aquele caractere invisivel ali no comeco) faz o excel entender q é utf-8 e mostrar os acentos certo
  const arquivo = new Blob(['\uFEFF' + linhas.join('\r\n')], { type: 'text/csv;charset=utf-8' })
  // truque pra baixar arquivo pelo navegador, cria um link temporario e clica nele
  const url = URL.createObjectURL(arquivo)
  const link = document.createElement('a')
  link.href = url
  link.download = `extrato-zync-${new Date().toISOString().slice(0, 10)}.csv`
  link.click()
  URL.revokeObjectURL(url) // libera a memoria do blob
}

export default function Extrato() {
  const { conta, semConta, carregando, erro: erroSessao, sair } = useSessao()
  const [resumo, setResumo] = useState(null)
  const [filtro, setFiltro] = useState('')
  const [lancamentos, setLancamentos] = useState(null)
  const [pagina, setPagina] = useState(1)
  const [paginas, setPaginas] = useState(1)
  const [buscando, setBuscando] = useState(false)
  const [baixando, setBaixando] = useState(false)
  const [erro, setErro] = useState('')

  // 401 desloga, qualquer outro erro mostra na tela
  const tratarErro = useCallback((err) => (err.status === 401 ? sair() : setErro(err.message)), [sair])

  // pagina 1 substitui a lista, as seguintes (botao "carregar mais") somam no fim
  const buscar = useCallback(async (contaId, tipo, numero) => {
    setBuscando(true)
    try {
      const e = await chamar(`/contas/${contaId}/extrato?pagina=${numero}&limite=${POR_PAGINA}${tipo ? `&tipo=${tipo}` : ''}`)
      setLancamentos((lista) => (numero === 1 ? e.lancamentos : [...lista, ...e.lancamentos]))
      setPagina(numero)
      setPaginas(e.paginas)
    } catch (err) {
      tratarErro(err)
    } finally {
      setBuscando(false)
    }
  }, [tratarErro])

  useEffect(() => {
    if (!conta) return
    async function carregarResumo() {
      try {
        setResumo(await chamar(`/contas/${conta.id}/resumo`))
      } catch (err) {
        tratarErro(err)
      }
    }
    carregarResumo()
  }, [conta, tratarErro])

  // roda de novo td vez q muda o filtro, ai volta pra pagina 1 com o filtro novo
  useEffect(() => {
    if (!conta) return
    async function primeiraPagina() {
      await buscar(conta.id, filtro, 1)
    }
    primeiraPagina()
  }, [conta, filtro, buscar])

  if (carregando) return <p className="carregando">Carregando...</p>
  if (erroSessao) return <p role="alert">{erroSessao}</p>
  if (semConta) return <Navigate to="/" replace />

  async function baixar() {
    setBaixando(true)
    try {
      await baixarCsv(conta.id)
    } catch (err) {
      tratarErro(err)
    } finally {
      setBaixando(false)
    }
  }

  // o resumo vem com os ultimos 6 meses, o ultimo da lista é o mes atual
  const doMes = resumo?.meses.at(-1)
  // maior saida vira a barra mais alta do grafico. o 1 é pra n dividir por zero se td for 0
  const maiorSaida = Math.max(1, ...(resumo?.meses.map((m) => m.saidas) ?? [0]))

  return (
    <div className="tela com-barra">
      <div className="barra-topo">
        <Voltar />
        <button type="button" className="botao-icone dourado" onClick={baixar} disabled={baixando} aria-label="Baixar extrato">
          <Icone nome="baixar" />
        </button>
      </div>
      <span className="sobretitulo">{mesAtual()}</span>
      <h1 className="titulo">Extrato</h1>

      <div className="totais-mes">
        <div>
          <span>Entradas</span>
          <strong className="entrada">+ {reais(doMes?.entradas ?? 0)}</strong>
        </div>
        <div>
          <span>Saídas</span>
          <strong>− {reais(doMes?.saidas ?? 0)}</strong>
        </div>
      </div>

      {resumo && (
        <div className="grafico-saidas">
          <span className="rotulo-secao sem-margem">Saídas por mês</span>
          <div className="barras" role="img"
            aria-label={`Saídas dos últimos 6 meses: ${resumo.meses.map((m) => `${mesCurto(m.mes)} ${reais(m.saidas)}`).join(', ')}`}>
            {/* grafico feito na mao com div, a altura de cada barra é proporcional a maior saida (max 96px, min 4px) */}
            {resumo.meses.map((m, i) => (
              <div key={m.mes} className="coluna" title={`${mesCurto(m.mes)}: ${reais(m.saidas)}`}>
                <div className={i === resumo.meses.length - 1 ? 'barra atual' : 'barra'}
                  style={{ height: `${Math.max(4, Math.round((m.saidas / maiorSaida) * 96))}px` }} />
                <span>{mesCurto(m.mes)}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="filtros" role="group" aria-label="Filtrar">
        {FILTROS.map((f) => (
          <button key={f.id} type="button" aria-pressed={filtro === f.id} className={filtro === f.id ? 'filtro ativo' : 'filtro'}
            onClick={() => setFiltro(f.id)}>
            {f.rotulo}
          </button>
        ))}
      </div>

      {erro && <p role="alert" className="margem-topo">{erro}</p>}
      {lancamentos?.length === 0 && (
        <p className="vazio">{filtro ? 'Nenhuma movimentação encontrada' : 'Nenhuma movimentação'}</p>
      )}

      <ul className="lista-movimentos extrato">
        {lancamentos?.map((l, i) => {
          // so poe o cabeçalho do dia qnd o lancamento é de um dia diferente do anterior
          const dia = diaRelativo(l.criado_em)
          const novoDia = i === 0 || diaRelativo(lancamentos[i - 1].criado_em) !== dia
          return (
            <FragmentoDia key={l.id} dia={novoDia ? dia : null}>
              <LinhaMovimento lancamento={l} soHora />
            </FragmentoDia>
          )
        })}
      </ul>

      {pagina < paginas && (
        <button type="button" className="botao-secundario margem-topo" disabled={buscando}
          onClick={() => buscar(conta.id, filtro, pagina + 1)}>
          {buscando ? 'Carregando...' : 'Carregar mais'}
        </button>
      )}

      <BarraNavegacao />
    </div>
  )
}

// o cabeçalho do dia ("HOJE", "ONTEM", "1 DE NOV") entra antes do primeiro lancamento daquele dia
// usa fragment (<>) pra n criar uma div a mais dentro da ul
function FragmentoDia({ dia, children }) {
  return (
    <>
      {dia && <li className="dia">{dia}</li>}
      {children}
    </>
  )
}
