import { pool } from '../db.js'
import { ErroHttp } from '../erros.js'

// todo o sql do contas fica aqui, as rotas so chamam essas funcoes

// o postgres recusa (com erro, q virava 500) um id q n tem formato de uuid
// conferindo antes o "GET /contas/abc" responde 404 igual qualquer conta q n existe
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

// ----- conta -----

// so precisa do usuario e da chave, o id e o criada_em o banco gera sozinho (DEFAULT)
export async function criarConta(usuarioId, chavePix) {
  const { rows } = await pool.query(
    `INSERT INTO conta (usuario_id, chave_pix)
     VALUES ($1, $2)
     RETURNING id, usuario_id, chave_pix, criada_em, encerrada_em`,
    [usuarioId, chavePix],
  )
  return rows[0]
}

export async function buscarContaPorId(id) {
  if (!UUID.test(id)) return null
  const { rows } = await pool.query(
    `SELECT id, usuario_id, chave_pix, criada_em, encerrada_em FROM conta WHERE id = $1`,
    [id],
  )
  return rows[0] ?? null
}

// cada usuario tem no maximo uma conta ativa (UNIQUE no banco), conta encerrada n conta
export async function buscarContaPorUsuario(usuarioId) {
  const { rows } = await pool.query(
    `SELECT id, usuario_id, chave_pix, criada_em, encerrada_em FROM conta
     WHERE usuario_id = $1 AND encerrada_em IS NULL`,
    [usuarioId],
  )
  return rows[0] ?? null
}

// usada pelas rotas internas, devolve so oq o outro servico precisa (id e dono)
export async function buscarContaInterna({ chave, usuarioId }) {
  const { rows } = chave !== undefined
    ? await pool.query(`SELECT id, usuario_id FROM conta WHERE chave_pix = $1 AND encerrada_em IS NULL`, [chave])
    : await pool.query(`SELECT id, usuario_id FROM conta WHERE usuario_id = $1 AND encerrada_em IS NULL`, [usuarioId])
  return rows[0] ?? null
}

// ----- lançamentos -----

// deposito, confere encerrada_em e insere na MSM transação com a conta travada
// em FOR KEY SHARE. sem isso um deposito q passou pela conferencia da rota
// enquanto um DELETE rodava entrava numa conta ja encerrada (e o dinheiro ficava preso la)
// FOR KEY SHARE briga com o FOR UPDATE do encerramento, se os dois chegam juntos
// um espera o outro terminar e le a linha de novo
export async function depositar(contaId, valor) {
  // pega UMA conexao so do pool, transação tem q ser td na msm conexao
  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    const { rows: [conta] } = await client.query(
      'SELECT encerrada_em FROM conta WHERE id = $1 FOR KEY SHARE',
      [contaId],
    )
    if (!conta) throw new ErroHttp(404, 'conta não encontrada')
    if (conta.encerrada_em) throw new ErroHttp(422, 'conta encerrada')

    const { rows: [lancamento] } = await client.query(
      `INSERT INTO lancamento (conta_id, tipo, valor)
       VALUES ($1, 'credito', $2)
       RETURNING id, conta_id, tipo, valor, transferencia_id, criado_em`,
      [contaId, valor],
    )
    await client.query('COMMIT')
    return lancamento
  } catch (erro) {
    await client.query('ROLLBACK') // deu erro no meio, desfaz td
    throw erro
  } finally {
    client.release() // devolve a conexao pro pool, senao ela fica presa pra sempre
  }
}

// ----- saldo -----

// o saldo n é uma coluna, é a soma dos creditos menos a soma dos debitos
// assim nunca fica um saldo guardado diferente do historico (o extrato é a fonte da verdade)
// COALESCE troca o null por 0 qnd a conta n tem nenhum lancamento
export async function calcularSaldo(contaId) {
  const { rows } = await pool.query(
    `SELECT
       COALESCE(SUM(CASE WHEN tipo = 'credito' THEN valor ELSE 0 END), 0)
       -
       COALESCE(SUM(CASE WHEN tipo = 'debito' THEN valor ELSE 0 END), 0)
       AS saldo
     FROM lancamento
     WHERE conta_id = $1`,
    [contaId],
  )
  return parseInt(rows[0].saldo, 10) // o pg devolve SUM como texto (pode ser numero gigante), por isso o parseInt
}

// ----- extrato -----

// tipo = 'credito', 'debito' ou undefined (todos)
// contraparte = chave pix ATUAL da outra conta do pix (null no deposito). sai do
// lancamento "irmao" (msm transferencia_id, tipo contrario), q ta no nosso
// proprio banco, entao n precisa perguntar nada pro transferencias. o UNIQUE
// (transferencia_id, tipo) garante q existe no maximo um irmao, e é o indice
// q esse JOIN usa
export async function listarExtrato(contaId, pagina, limite, tipo) {
  const offset = (pagina - 1) * limite // pagina 1 pula 0, pagina 2 pula 20 etc
  const filtroTipo = tipo ?? null

  // a lista da pagina e o total de lancamentos (pra saber qnts paginas tem) vao em paralelo
  const [{ rows: lancamentos }, { rows: totais }] = await Promise.all([
    pool.query(
      `SELECT l.id, l.tipo, l.valor, l.transferencia_id, l.criado_em,
              outra.chave_pix AS contraparte
       FROM lancamento l
       LEFT JOIN lancamento irmao
              ON irmao.transferencia_id = l.transferencia_id AND irmao.tipo <> l.tipo
       LEFT JOIN conta outra ON outra.id = irmao.conta_id
       WHERE l.conta_id = $1
         AND ($4::tipo_lancamento IS NULL OR l.tipo = $4::tipo_lancamento)
       ORDER BY l.criado_em DESC, l.id DESC -- o id desempata lancamento do msm instante
       LIMIT $2 OFFSET $3`,
      [contaId, limite, offset, filtroTipo],
    ),
    pool.query(
      `SELECT COUNT(*)::int AS total FROM lancamento
       WHERE conta_id = $1 AND ($2::tipo_lancamento IS NULL OR tipo = $2::tipo_lancamento)`,
      [contaId, filtroTipo],
    ),
  ])

  return {
    lancamentos,
    total: totais[0].total,
    pagina,
    limite,
    paginas: Math.ceil(totais[0].total / limite),
  }
}

// ----- resumo (tela inicial e extrato do app) -----

// somas de entradas e saidas, de hoje e mes a mes nos ultimos 6 meses (o atual
// junto, mes sem movimento aparece com zero). "hoje" e "mes" sao no fuso de
// brasilia, um pix as 22h do dia 30 conta no dia 30 e n no dia 31 do UTC
const FUSO = 'America/Sao_Paulo'

export async function resumo(contaId) {
  const [{ rows: meses }, { rows: [hoje] }] = await Promise.all([
    // o generate_series cria uma linha pra cada um dos 6 meses, e o LEFT JOIN garante q
    // mes sem lancamento ainda aparece (com zero). o FILTER soma so credito ou so debito
    pool.query(
      `WITH meses AS (
         SELECT generate_series(
           date_trunc('month', now() AT TIME ZONE $2) - interval '5 months',
           date_trunc('month', now() AT TIME ZONE $2),
           interval '1 month'
         ) AS inicio
       )
       SELECT to_char(m.inicio, 'YYYY-MM') AS mes,
              COALESCE(SUM(l.valor) FILTER (WHERE l.tipo = 'credito'), 0)::bigint AS entradas,
              COALESCE(SUM(l.valor) FILTER (WHERE l.tipo = 'debito'), 0)::bigint AS saidas
       FROM meses m
       LEFT JOIN lancamento l
              ON l.conta_id = $1
             AND l.criado_em >= m.inicio AT TIME ZONE $2
             AND l.criado_em < (m.inicio + interval '1 month') AT TIME ZONE $2
       GROUP BY m.inicio
       ORDER BY m.inicio`,
      [contaId, FUSO],
    ),
    pool.query(
      `SELECT COALESCE(SUM(valor) FILTER (WHERE tipo = 'credito'), 0)::bigint AS entradas,
              COALESCE(SUM(valor) FILTER (WHERE tipo = 'debito'), 0)::bigint AS saidas
       FROM lancamento
       WHERE conta_id = $1
         AND criado_em >= date_trunc('day', now() AT TIME ZONE $2) AT TIME ZONE $2`,
      [contaId, FUSO],
    ),
  ])

  const numeros = ({ entradas, saidas }) => ({
    entradas: parseInt(entradas, 10),
    saidas: parseInt(saidas, 10),
  })

  return {
    hoje: numeros(hoje),
    meses: meses.map((m) => ({ mes: m.mes, ...numeros(m) })),
  }
}

// ----- verificação (rota interna, testes de carga) -----

// soma o saldo de todas as contas e lista as negativas. no teste de carga a soma total
// tem q bater com os depositos e n pode ter conta negativa, senao alguem perdeu ou ganhou dinheiro
export async function verificacao() {
  const { rows } = await pool.query(`
    SELECT
      c.id,
      c.chave_pix,
      COALESCE(SUM(CASE WHEN l.tipo = 'credito' THEN l.valor ELSE 0 END), 0)
      -
      COALESCE(SUM(CASE WHEN l.tipo = 'debito' THEN l.valor ELSE 0 END), 0)
      AS saldo
    FROM conta c
    LEFT JOIN lancamento l ON l.conta_id = c.id
    GROUP BY c.id
  `)

  const somaTotal = rows.reduce((acc, r) => acc + parseInt(r.saldo, 10), 0)
  const contasNegativas = rows
    .filter((r) => parseInt(r.saldo, 10) < 0)
    .map((r) => ({ id: r.id, chave_pix: r.chave_pix, saldo: parseInt(r.saldo, 10) }))

  return { soma_total: somaTotal, contas_negativas: contasNegativas }
}

// ----- movimentação (débito + crédito atômicos) -----
//
// etapa 3, a conta de ORIGEM fica travada (FOR NO KEY UPDATE) do momento q
// as contas sao conferidas ate o COMMIT. dois pix saindo da msm conta n leem
// mais o msm saldo, o segundo espera o primeiro terminar e so ai soma os
// lancamentos, ja vendo o debito q acabou de entrar. a versao sem lock, q
// deixava a conta negativa (race condition), ta guardada na tag v0-ingenua
//
// idempotencia, se o transferencia_id ja aparece na tabela lancamento o pix ja
// foi processado. devolve o saldo atual da origem sem inserir de novo. a conferencia
// é feita dps do lock da origem, e o UNIQUE (transferencia_id, tipo) é a garantia
// final no banco (migration 1793900000004)
//
// debito e credito usam o MSM cliente do pool (pool.connect). com pool.query
// cada comando pode cair numa conexao diferente e ai o BEGIN/COMMIT n vale nada
export async function executarMovimentacao(transferenciaId, contaOrigem, contaDestino, valor) {
  const client = await pool.connect()
  try {
    await client.query('BEGIN')

    // busca as duas contas numa query so pra ver se existem
    const { rows: contas } = await client.query(
      'SELECT id FROM conta WHERE id = ANY($1::uuid[])',
      [[contaOrigem, contaDestino]],
    )
    const existe = (id) => contas.some((conta) => conta.id === id)
    if (!existe(contaOrigem)) throw new ErroHttp(404, 'conta de origem não encontrada')
    if (!existe(contaDestino)) throw new ErroHttp(404, 'conta de destino não encontrada')

    // trava a linha da conta de ORIGEM ate o COMMIT. outro pix saindo da
    // msm conta espera aqui e so le o saldo dps q esse debito entrou
    // é FOR NO KEY UPDATE e n FOR UPDATE pq o INSERT em lancamento confere a FK
    // conta_id com um FOR KEY SHARE na conta de destino. FOR UPDATE briga com
    // esse lock e o pix cruzado (A pra B e B pra A ao msm tempo) da deadlock
    // FOR NO KEY UPDATE n briga, mas continua barrando outro debito da msm conta
    // funciona no READ COMMITTED padrao, o SUM ali embaixo é outro comando entao
    // ele ja enxerga oq foi commitado enquanto esse pix esperava o lock
    const { rows: [origem] } = await client.query(
      'SELECT encerrada_em FROM conta WHERE id = $1 FOR NO KEY UPDATE',
      [contaOrigem],
    )

    // ----- idempotencia, se ja processou essa transferencia devolve o resultado -----
    // fica DPS do lock e n antes. duas chamadas com o msm transferencia_id
    // (o transferencias tentando de novo dps de um timeout enquanto a primeira
    // ainda esperava o lock) tem a msm conta de origem, entao a segunda espera aqui e
    // qnd passa ja enxerga os lancamentos q a primeira gravou. antes do lock
    // as duas olhavam juntas, n achavam nada e as duas debitavam
    const { rows: jaExiste } = await client.query(
      `SELECT 1 FROM lancamento WHERE transferencia_id = $1 LIMIT 1`,
      [transferenciaId],
    )

    if (jaExiste.length > 0) {
      const { rows: [{ saldo }] } = await client.query(
        `SELECT COALESCE(SUM(CASE WHEN tipo = 'credito' THEN valor ELSE -valor END), 0) AS saldo
         FROM lancamento WHERE conta_id = $1`,
        [contaOrigem],
      )
      await client.query('COMMIT')
      return { transferencia_id: transferenciaId, saldo_origem: parseInt(saldo, 10) }
    }

    // conta encerrada n manda nem recebe pix. a origem ja ta travada ali em cima
    // o destino leva FOR KEY SHARE (o msm lock q a FK do INSERT ia pegar), q
    // espera um DELETE /contas/{id} q estiver rodando (FOR UPDATE) e le encerrada_em
    // de novo dps dele. fica dps da idempotencia, repetir um pix q ja foi lançado
    // continua devolvendo o resultado original msm se a conta foi encerrada
    // depois. FOR KEY SHARE n briga com o FOR NO KEY UPDATE de outro pix,
    // entao o pix cruzado continua sem deadlock
    const { rows: [destino] } = await client.query(
      'SELECT encerrada_em FROM conta WHERE id = $1 FOR KEY SHARE',
      [contaDestino],
    )
    if (origem.encerrada_em) throw new ErroHttp(422, 'conta de origem encerrada')
    if (destino.encerrada_em) throw new ErroHttp(422, 'conta de destino encerrada')

    const { rows: [{ saldo }] } = await client.query(
      `SELECT COALESCE(SUM(CASE WHEN tipo = 'credito' THEN valor ELSE -valor END), 0) AS saldo
       FROM lancamento
       WHERE conta_id = $1`,
      [contaOrigem],
    )
    const saldoAtual = parseInt(saldo, 10)

    // 422 = o pedido ta certinho mas a regra de negocio n deixa
    if (saldoAtual < valor) throw new ErroHttp(422, 'saldo insuficiente')

    // debito e credito num INSERT so, ou entram os dois ou nenhum (atomicidade)
    await client.query(
      `INSERT INTO lancamento (conta_id, tipo, valor, transferencia_id)
       VALUES ($1, 'debito', $3, $4), ($2, 'credito', $3, $4)`,
      [contaOrigem, contaDestino, valor, transferenciaId],
    )

    await client.query('COMMIT')
    return { transferencia_id: transferenciaId, saldo_origem: saldoAtual - valor }
  } catch (erro) {
    // qualquer erro (saldo insuficiente, conta encerrada...) desfaz td e solta os locks
    await client.query('ROLLBACK')
    throw erro
  } finally {
    client.release()
  }
}

// troca a chave. se a chave nova ja for de outra conta o UNIQUE estoura e a rota vira 409
export async function atualizarChavePix(contaId, novaChave) {
  const { rows } = await pool.query(
    `UPDATE conta SET chave_pix = $1 WHERE id = $2
     RETURNING id, usuario_id, chave_pix, criada_em, encerrada_em`,
    [novaChave, contaId],
  )
  return rows[0]
}

// encerramento, FOR UPDATE na conta e so DPS confere o saldo. FOR UPDATE
// briga com o FOR KEY SHARE de depositos e creditos de pix, entao quem ja tava
// gravando termina antes (e o saldo ali embaixo ja enxerga esse lancamento), e quem
// chega dps espera o COMMIT e ve encerrada_em preenchida
// n apaga a conta, so preenche encerrada_em (soft delete), o historico fica
export async function encerrarConta(contaId) {
  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    const { rows: [conta] } = await client.query(
      'SELECT encerrada_em FROM conta WHERE id = $1 FOR UPDATE',
      [contaId],
    )
    if (!conta) throw new ErroHttp(404, 'conta não encontrada')
    if (conta.encerrada_em) throw new ErroHttp(422, 'conta encerrada')

    const { rows: [{ saldo }] } = await client.query(
      `SELECT COALESCE(SUM(CASE WHEN tipo = 'credito' THEN valor ELSE -valor END), 0) AS saldo
       FROM lancamento WHERE conta_id = $1`,
      [contaId],
    )
    if (parseInt(saldo, 10) !== 0) {
      throw new ErroHttp(422, 'conta só pode ser encerrada com saldo zero')
    }

    const { rows } = await client.query(
      `UPDATE conta SET encerrada_em = NOW() WHERE id = $1
       RETURNING id, usuario_id, chave_pix, criada_em, encerrada_em`,
      [contaId],
    )
    await client.query('COMMIT')
    return rows[0]
  } catch (erro) {
    await client.query('ROLLBACK')
    throw erro
  } finally {
    client.release()
  }
}