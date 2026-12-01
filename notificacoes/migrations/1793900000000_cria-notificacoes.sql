-- Up Migration
-- guarda o id de td evento q ja chegou, é isso q faz o recebimento ser idempotente
-- (o id é a PRIMARY KEY, entao o msm evento n entra 2x)
CREATE TABLE evento_recebido (
  id          UUID        PRIMARY KEY,
  recebido_em TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- as notificacoes q aparecem no app. usuario_id sem FK pq o usuario mora no banco do auth
CREATE TABLE notificacao (
  id         UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  evento_id  UUID        NOT NULL REFERENCES evento_recebido(id),
  usuario_id UUID        NOT NULL,
  mensagem   TEXT        NOT NULL,
  lida       BOOLEAN     NOT NULL DEFAULT false,
  criada_em  TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- indice na msm ordem da listagem (usuario, data desc, id desc), ai o ORDER BY ja vem pronto
CREATE INDEX idx_notificacao_usuario_data
  ON notificacao (usuario_id, criada_em DESC, id DESC);

-- Down Migration
DROP TABLE notificacao;
DROP TABLE evento_recebido;