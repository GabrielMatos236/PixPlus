import { pool } from '../db.js'
// todo sql do notificacoes fica aqui
// msm formato do front "R$ 1.234.567,89". o Intl poe um espaço esquisito \u00a0 depois do R$
// daí troca por espaço normal pro texto ficar igual ao q se digita
const brl = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })
const formatarReais = (centavos) => brl.format(centavos / 100).replace(/\u00a0/g, ' ')

// lista as notificacoes paginado, das mais novas pras mais velhas
// o WHERE usuario_id garante q cada um so ve as suas
export async function listarNotificacoes(usuarioId, pagina, limite) {
  const deslocamento = (pagina - 1) * limite

  const resultado = await pool.query(
    `SELECT id, mensagem, lida, criada_em
     FROM notificacao
     WHERE usuario_id = $1
     ORDER BY criada_em DESC, id DESC
     LIMIT $2 OFFSET $3`,
    [usuarioId, limite, deslocamento],
  )

  const contagem = await pool.query(
    `SELECT count(*) AS total
     FROM notificacao
     WHERE usuario_id = $1`,
    [usuarioId],
  )

  const total = Number(contagem.rows[0].total) // o count vem como texto do pg

  return {
    notificacoes: resultado.rows,
    total,
    pagina,
    limite,
    paginas: Math.ceil(total / limite),
  }
}

// marca como lida, o usuario_id no WHERE impede mexer na dos outros
// se n achar devolve null e vira 404
export async function marcarComoLida(id, usuarioId) {
  const resultado = await pool.query(
    `UPDATE notificacao
     SET lida = true
     WHERE id = $1 AND usuario_id = $2
     RETURNING id, mensagem, lida, criada_em`,
    [id, usuarioId],
  )

  return resultado.rows[0] ?? null
}

// recebe o evento do worker e cria as duas notificacoes, de quem mandou e de quem recebeu
// é idempotente, se o worker mandar o msm evento 2x so cria uma vez
export async function receberEvento(evento) {
  const cliente = await pool.connect()

  try {
    await cliente.query('BEGIN')

    // tenta registrar o id do evento, se ja existir o ON CONFLICT DO NOTHING so n insere e o rowCount fica 0
    const insercao = await cliente.query(
      `INSERT INTO evento_recebido (id)
       VALUES ($1)
       ON CONFLICT (id) DO NOTHING
       RETURNING id`,
      [evento.id],
    )

    // ja tinha recebido esse evento entao n faz nada
    if (insercao.rowCount === 0) {
      await cliente.query('COMMIT')
      return
    }

    const dados = evento.dados

    const valorFormatado = formatarReais(dados.valor)

    // as duas notificacoes num INSERT so, origem e destino
    // na msm transação do evento_recebido, ou grava tudo ou nada
    await cliente.query(
      `INSERT INTO notificacao (evento_id, usuario_id, mensagem)
       VALUES ($1, $2, $3), ($1, $4, $5)`,
      [
        evento.id,
        dados.usuario_origem,
        `Você enviou um Pix de ${valorFormatado}.`,
        dados.usuario_destino,
        `Você recebeu um Pix de ${valorFormatado}.`,
      ],
    )

    await cliente.query('COMMIT')
  } catch (erro) {
    await cliente.query('ROLLBACK')
    throw erro
  } finally {
    cliente.release()
  }
}

// apaga a notificação, de novo so se for da pessoa
export async function excluirNotificacao(id, usuarioId) {
  const resultado = await pool.query(
    `DELETE FROM notificacao
     WHERE id = $1 AND usuario_id = $2
     RETURNING id`,
    [id, usuarioId],
  )

  return resultado.rowCount > 0
}