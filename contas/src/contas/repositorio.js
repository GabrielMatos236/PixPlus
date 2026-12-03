import { pool } from '../db.js'
import { ErroHttp } from '../erros.js'

// todo sql do contas fica aqui e as rotas so chamam essas funcoes

// o postgres da erro com id q n é uuid e isso virava 500
// conferindo antes o "GET /contas/abc" so vira 404 igual conta q n existe
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

// --- conta

// so precisa do usuario e da chave, o id e o criada_em o banco gera sozinho
export async function criarConta(usuarioId, chavePix, saldoInicial = 0){
  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    const { rows: [conta] } = await client.query(
      `INSERT INTO conta (usuario_id, chave_pix)
       VALUES ($1, $2)
       RETURNING id, usuario_id, chave_pix, criada_em, encerrada_em`,
      [usuarioId, chavePix],
    )
    if (saldoInicial > 0) {
      await client.query(
        `INSERT INTO lancamento (conta_id, tipo, valor)
         VALUES ($1, 'credito', $2)`,
        [conta.id, saldoInicial],
      )
    }
    await client.query('COMMIT')
    return conta
  } catch (erro) {
    // erro UNIQUE responde 409 caso a chave ja exista, o resto 500
    await client.query('ROLLBACK')
    throw erro
  } finally {
    client.release()
  }
}

export async function buscarContaPorId(id) {
  if (!UUID.test(id)) return null
  const { rows } = await pool.query(
    `SELECT id, usuario_id, chave_pix, criada_em, encerrada_em FROM conta WHERE id = $1`,
    [id],
  )
  return rows[0] ?? null
}

// cada usuario tem no maximo uma conta ativa por causa do UNIQUE, encerrada n conta
export async function buscarContaPorUsuario(usuarioId) {
  const { rows } = await pool.query(
    `SELECT id, usuario_id, chave_pix, criada_em, encerrada_em FROM conta
     WHERE usuario_id = $1 AND encerrada_em IS NULL`,
    [usuarioId],
  )
  return rows[0] ?? null
}

// pras rotas internas, devolve so oq o outro servico precisa -> id e dono
export async function buscarContaInterna({ chave, usuarioId }) {
  const { rows } = chave !== undefined
    ? await pool.query(`SELECT id, usuario_id FROM conta WHERE chave_pix = $1 AND encerrada_em IS NULL`, [chave])
    : await pool.query(`SELECT id, usuario_id FROM conta WHERE usuario_id = $1 AND encerrada_em IS NULL`, [usuarioId])
  return rows[0] ?? null
}

// --- lançamentos

// deposito. confere encerrada_em e insere na MSM transação com a conta travada em FOR KEY SHARE
// senao um deposito q chegasse junto com o DELETE entrava numa conta ja encerrada e o dinheiro ficava preso
// o FOR KEY SHARE briga com o FOR UPDATE do encerramento, daí um espera o outro
export async function depositar(contaId, valor) {
  // pega UMA conexao do pool pq transação tem q ser td na msm conexao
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
    await client.query('ROLLBACK') // deu erro no meio desfaz td
    throw erro
  } finally {
    client.release() // devolve a conexao pro pool senao fica presa pra sempre
  }
}

// --- saldo

// o saldo n é coluna, é a soma dos creditos menos a dos debitos
// assim nunca tem saldo guardado diferente do historico, o extrato é a fonte da verdade
// o COALESCE troca null por 0 qnd n tem lancamento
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
  return parseInt(rows[0].saldo, 10) // o pg devolve SUM como texto pq pode ser numero gigante, por isso o parseInt
}

// --- extrato

// tipo -> 'credito', 'debito' ou undefined q é todos
// contraparte é a chave pix ATUAL da outra conta do pix, null no deposito
// ela sai do lancamento "irmao", msm transferencia_id e tipo contrario, q ta no nosso banco
// entao n precisa perguntar pro transferencias. o UNIQUE (transferencia_id, tipo) garante so um irmao
export async function listarExtrato(contaId, pagina, limite, tipo) {
  const offset = (pagina - 1) * limite // pagina 1 pula 0, pagina 2 pula 20...
  const filtroTipo = tipo ?? null

  // a lista da pagina e o total pra saber qnts paginas tem vao em paralelo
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
       ORDER BY l.criado_em DESC, l.id DESC -- o id desempata qnd é o msm instante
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

// --- resumo da tela inicial e do extrato

// soma entradas e saidas de hoje e dos ultimos 6 meses, mes vazio aparece com zero
// tudo no fuso de brasilia, senao um pix as 22h do dia 30 caia no dia 31 do UTC
const FUSO = 'America/Sao_Paulo'

export async function resumo(contaId) {
  const [{ rows: meses }, { rows: [hoje] }] = await Promise.all([
    // o generate_series cria uma linha por mes e o LEFT JOIN faz mes vazio aparecer com zero
    // o FILTER soma so credito ou so debito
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

// --- verificação, rota interna dos testes de carga

// soma o saldo de todas as contas e lista as negativas
// no teste de carga a soma tem q bater com os depositos, senao alguem perdeu ou ganhou dinheiro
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

// --- movimentação -> débito + crédito juntos
// a conta de ORIGEM fica travada com FOR NO KEY UPDATE ate o COMMIT
// daí dois pix da msm conta n leem o msm saldo, o segundo espera e ja ve o debito do primeiro
// a versao sem lock deixava a conta negativa, race condition, e ta na tag v0-ingenua
// idempotencia -> se o transferencia_id ja ta em lancamento o pix ja foi, so devolve o saldo
// e o UNIQUE (transferencia_id, tipo) da migration 1793900000004 segura no final
// tudo no MSM cliente do pool.connect, com pool.query cada comando podia cair numa conexao e o BEGIN/COMMIT n valia nada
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

    // trava a ORIGEM ate o COMMIT, outro pix da msm conta espera aqui
    // FOR NO KEY UPDATE e n FOR UPDATE pq a FK do INSERT pega FOR KEY SHARE no destino
    // e com FOR UPDATE o pix cruzado, A pra B e B pra A junto, dava deadlock
    // no READ COMMITTED o SUM la embaixo ja enxerga oq foi commitado enquanto esperava
    const { rows: [origem] } = await client.query(
      'SELECT encerrada_em FROM conta WHERE id = $1 FOR NO KEY UPDATE',
      [contaOrigem],
    )

    // --- idempotencia, se ja processou devolve o resultado
    // fica DPS do lock pq se o transferencias tentar de novo dps de um timeout
    // a segunda chamada espera aqui e ja ve oq a primeira gravou
    // antes do lock as duas olhavam juntas, n achavam nada e as duas debitavam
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

    // conta encerrada n manda nem recebe pix, a origem ja ta travada ali em cima
    // o destino leva FOR KEY SHARE, espera um DELETE q estiver rodando e le encerrada_em de novo
    // fica dps da idempotencia pra um pix repetido devolver o resultado original msm com a conta encerrada
    // e FOR KEY SHARE n briga com o FOR NO KEY UPDATE, entao sem deadlock no pix cruzado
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

    // 422 -> o pedido ta certinho mas a regra de negocio n deixa
    if (saldoAtual < valor) throw new ErroHttp(422, 'saldo insuficiente')

    // debito e credito num INSERT so, ou entram os dois ou nenhum, atomicidade
    await client.query(
      `INSERT INTO lancamento (conta_id, tipo, valor, transferencia_id)
       VALUES ($1, 'debito', $3, $4), ($2, 'credito', $3, $4)`,
      [contaOrigem, contaDestino, valor, transferenciaId],
    )

    await client.query('COMMIT')
    return { transferencia_id: transferenciaId, saldo_origem: saldoAtual - valor }
  } catch (erro) {
    // qualquer erro desfaz td e solta os locks
    await client.query('ROLLBACK')
    throw erro
  } finally {
    client.release()
  }
}

// troca a chave, se ja for de outra conta o UNIQUE estoura e a rota vira 409
export async function atualizarChavePix(contaId, novaChave) {
  const { rows } = await pool.query(
    `UPDATE conta SET chave_pix = $1 WHERE id = $2
     RETURNING id, usuario_id, chave_pix, criada_em, encerrada_em`,
    [novaChave, contaId],
  )
  return rows[0]
}

// encerramento. FOR UPDATE na conta e so DPS confere o saldo
// ele briga com o FOR KEY SHARE de deposito e pix, quem ja tava gravando termina antes e quem chega dps ve encerrada
// n apaga a conta so preenche encerrada_em, soft delete, e o historico fica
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