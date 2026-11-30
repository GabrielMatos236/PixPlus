import { pool } from '../db.js'
import { ErroHttp } from '../erros.js'

// O Postgres recusa (com erro, que virava 500) um id que não tem formato de UUID.
// Conferir antes deixa "GET /contas/abc" responder 404, como qualquer conta inexistente.
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

// ─── Conta ───────────────────────────────────────────────────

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

// Cada usuário tem no máximo uma conta (UNIQUE no banco).
export async function buscarContaPorUsuario(usuarioId) {
  const { rows } = await pool.query(
    `SELECT id, usuario_id, chave_pix, criada_em, encerrada_em FROM conta
     WHERE usuario_id = $1 AND encerrada_em IS NULL`,
    [usuarioId],
  )
  return rows[0] ?? null
}

// Usada pelas rotas internas: devolve só o que outro serviço precisa.
export async function buscarContaInterna({ chave, usuarioId }) {
  const { rows } = chave !== undefined
    ? await pool.query(`SELECT id, usuario_id FROM conta WHERE chave_pix = $1 AND encerrada_em IS NULL`, [chave])
    : await pool.query(`SELECT id, usuario_id FROM conta WHERE usuario_id = $1 AND encerrada_em IS NULL`, [usuarioId])
  return rows[0] ?? null
}

// ─── Lançamentos ─────────────────────────────────────────────

// Depósito: confere encerrada_em e insere na MESMA transação, com a conta travada
// em FOR KEY SHARE. Sem isso, um depósito que passou pela conferência da rota
// enquanto um DELETE corria entrava numa conta já encerrada (e o dinheiro ficava preso).
// FOR KEY SHARE conflita com o FOR UPDATE do encerramento: se os dois chegam juntos,
// um espera o outro terminar e relê a linha.
export async function depositar(contaId, valor) {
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
    await client.query('ROLLBACK')
    throw erro
  } finally {
    client.release()
  }
}

// ─── Saldo ───────────────────────────────────────────────────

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
  return parseInt(rows[0].saldo, 10)
}

// ─── Extrato ─────────────────────────────────────────────────

// tipo: 'credito', 'debito' ou undefined (todos).
// contraparte: chave Pix ATUAL da outra conta do Pix (null no depósito). Sai do
// lançamento "irmão" (mesmo transferencia_id, tipo oposto), que está no nosso
// próprio banco: não precisa perguntar nada a Transferências. O UNIQUE
// (transferencia_id, tipo) garante que existe no máximo um irmão, e é o índice
// que esse JOIN usa.
export async function listarExtrato(contaId, pagina, limite, tipo) {
  const offset = (pagina - 1) * limite
  const filtroTipo = tipo ?? null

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
       ORDER BY l.criado_em DESC, l.id DESC -- id desempata lançamentos do mesmo instante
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

// ─── Resumo (tela inicial e extrato do app) ──────────────────

// Somas de entradas e saídas: hoje e mês a mês nos últimos 6 meses (o atual
// incluído, mês sem movimento aparece com zero). "Hoje" e "mês" são no fuso de
// Brasília: um Pix às 22h do dia 30 conta no dia 30, não no dia 31 do UTC.
const FUSO = 'America/Sao_Paulo'

export async function resumo(contaId) {
  const [{ rows: meses }, { rows: [hoje] }] = await Promise.all([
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

// ─── Verificação (rota interna, testes de carga) ─────────────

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

// ─── Movimentação (débito + crédito atômicos) ───────────────
//
// Etapa 3: a conta de ORIGEM fica travada (FOR NO KEY UPDATE) do momento em que
// as contas são conferidas até o COMMIT. Dois Pix saindo da mesma conta não leem
// mais o mesmo saldo: o segundo espera o primeiro terminar e só então soma os
// lançamentos, já vendo o débito que acabou de entrar. A versão sem lock, que
// deixava a conta negativa, está guardada na tag v0-ingenua.
//
// Idempotência: se o transferencia_id já aparece na tabela lancamento, o Pix já
// foi processado. Devolve o saldo atual da origem sem inserir de novo. A conferência
// é feita depois do lock da origem; a UNIQUE (transferencia_id, tipo) é a garantia
// final no banco (migration 1793900000004).
//
// Débito e crédito usam o MESMO cliente do pool (pool.connect). Com pool.query,
// cada comando pode cair numa conexão diferente e o BEGIN/COMMIT não vale.
export async function executarMovimentacao(transferenciaId, contaOrigem, contaDestino, valor) {
  const client = await pool.connect()
  try {
    await client.query('BEGIN')

    const { rows: contas } = await client.query(
      'SELECT id FROM conta WHERE id = ANY($1::uuid[])',
      [[contaOrigem, contaDestino]],
    )
    const existe = (id) => contas.some((conta) => conta.id === id)
    if (!existe(contaOrigem)) throw new ErroHttp(404, 'conta de origem não encontrada')
    if (!existe(contaDestino)) throw new ErroHttp(404, 'conta de destino não encontrada')

    // Trava a linha da conta de ORIGEM até o COMMIT. Outro Pix saindo da
    // mesma conta espera aqui e só lê o saldo depois que este débito entrou.
    // FOR NO KEY UPDATE, e não FOR UPDATE: o INSERT em lancamento confere a FK
    // conta_id com um FOR KEY SHARE na conta de destino. FOR UPDATE conflita com
    // esse lock e o Pix cruzado (A→B e B→A ao mesmo tempo) dá deadlock;
    // FOR NO KEY UPDATE não conflita, mas continua barrando outro débito da mesma conta.
    // Funciona no READ COMMITTED padrão: o SUM abaixo é outro comando, então
    // ele já enxerga o que foi commitado enquanto este Pix esperava o lock.
    const { rows: [origem] } = await client.query(
      'SELECT encerrada_em FROM conta WHERE id = $1 FOR NO KEY UPDATE',
      [contaOrigem],
    )

    // ── Idempotência: se já processou essa transferência, devolve o resultado ──
    // Fica DEPOIS do lock, não antes. Duas chamadas com o mesmo transferencia_id
    // (o Transferências tentando de novo depois de um timeout, enquanto a primeira
    // ainda esperava o lock) têm a mesma conta de origem: a segunda espera aqui e,
    // quando passa, já enxerga os lançamentos que a primeira gravou. Antes do lock,
    // as duas olhavam ao mesmo tempo, não achavam nada e as duas debitavam.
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

    // Conta encerrada não manda nem recebe Pix. A origem já está travada acima.
    // O destino leva FOR KEY SHARE (o mesmo lock que a FK do INSERT pegaria), que
    // espera um DELETE /contas/{id} em andamento (FOR UPDATE) e relê encerrada_em
    // depois dele. Fica depois da idempotência: repetir um Pix que já foi lançado
    // continua devolvendo o resultado original, mesmo que a conta tenha sido
    // encerrada depois. FOR KEY SHARE não conflita com o FOR NO KEY UPDATE de
    // outro Pix, então o Pix cruzado continua sem deadlock.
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

    if (saldoAtual < valor) throw new ErroHttp(422, 'saldo insuficiente')

    await client.query(
      `INSERT INTO lancamento (conta_id, tipo, valor, transferencia_id)
       VALUES ($1, 'debito', $3, $4), ($2, 'credito', $3, $4)`,
      [contaOrigem, contaDestino, valor, transferenciaId],
    )

    await client.query('COMMIT')
    return { transferencia_id: transferenciaId, saldo_origem: saldoAtual - valor }
  } catch (erro) {
    await client.query('ROLLBACK')
    throw erro
  } finally {
    client.release()
  }
}

export async function atualizarChavePix(contaId, novaChave) {
  const { rows } = await pool.query(
    `UPDATE conta SET chave_pix = $1 WHERE id = $2
     RETURNING id, usuario_id, chave_pix, criada_em, encerrada_em`,
    [novaChave, contaId],
  )
  return rows[0]
}

// Encerramento: FOR UPDATE na conta, e só DEPOIS confere o saldo. FOR UPDATE
// conflita com o FOR KEY SHARE de depósitos e créditos de Pix: quem já estava
// gravando termina antes (e o saldo abaixo já enxerga esse lançamento), e quem
// chega depois espera o COMMIT e vê encerrada_em preenchida.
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