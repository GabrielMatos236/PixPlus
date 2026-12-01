import { pool } from '../db.js'
// todo o sql do notificacoes fica aqui
// msm formato do front "R$ 1.234.567,89". o Intl separa o "R$" do numero com
// um espaço q n quebra linha (\u00a0), trocado por espaço comum pro texto
// gravado ser igual ao q se digita num teste ou numa busca
const brl = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })
const formatarReais = (centavos) => brl.format(centavos / 100).replace(/\u00a0/g, ' ')

// lista as notificacoes do usuario paginado, das mais novas pras mais velhas
// o WHERE usuario_id garante q cada um so ve as proprias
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

// marca como lida. o usuario_id no WHERE impede marcar notificação de outra pessoa
// se n achar devolve null e a rota vira 404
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

// recebe o evento do worker e cria as duas notificacoes (quem mandou e quem recebeu)
// é idempotente, se o msm evento chegar 2x (o worker tentou de novo) so cria uma vez
export async function receberEvento(evento) {
  const cliente = await pool.connect()

  try {
    await cliente.query('BEGIN')

    // tenta registrar o id do evento. ON CONFLICT DO NOTHING faz n dar erro se ja existir,
    // so n insere nada (rowCount 0)
    const insercao = await cliente.query(
      `INSERT INTO evento_recebido (id)
       VALUES ($1)
       ON CONFLICT (id) DO NOTHING
       RETURNING id`,
      [evento.id],
    )

    // ja tinha recebido esse evento antes, entao n faz nada (deduplicação)
    if (insercao.rowCount === 0) {
      await cliente.query('COMMIT')
      return
    }

    const dados = evento.dados

    const valorFormatado = formatarReais(dados.valor)

    // as duas notificacoes num INSERT so, uma pra origem e outra pro destino
    // ta na msm transação do evento_recebido, ou grava tudo ou nada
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

// apaga a notificação, de novo so se for do proprio usuario
export async function excluirNotificacao(id, usuarioId) {
  const resultado = await pool.query(
    `DELETE FROM notificacao
     WHERE id = $1 AND usuario_id = $2
     RETURNING id`,
    [id, usuarioId],
  )

  return resultado.rowCount > 0
}