-- Up Migration
CREATE TYPE status_transferencia AS ENUM ('pendente', 'concluida', 'falhou');

CREATE TABLE transferencia (
  id                 UUID                 PRIMARY KEY DEFAULT gen_random_uuid(),
  chave_idempotencia TEXT                 NOT NULL,
  usuario_origem     UUID                 NOT NULL,
  conta_origem       UUID                 NOT NULL,
  usuario_destino    UUID                 NOT NULL,
  conta_destino      UUID                 NOT NULL,
  chave_destino      TEXT                 NOT NULL,
  valor              INTEGER              NOT NULL CHECK (valor > 0),
  status             status_transferencia NOT NULL DEFAULT 'pendente',
  motivo_falha       TEXT,
  criada_em          TIMESTAMPTZ          NOT NULL DEFAULT now(),
  atualizada_em      TIMESTAMPTZ          NOT NULL DEFAULT now(),

  CONSTRAINT transferencia_origem_diferente_destino CHECK (conta_origem <> conta_destino),
  CONSTRAINT transferencia_idempotencia_unica UNIQUE (usuario_origem, chave_idempotencia),
  CONSTRAINT transferencia_falha_tem_motivo CHECK ((status = 'falhou') = (motivo_falha IS NOT NULL))
);

CREATE INDEX idx_transferencia_pendentes ON transferencia (atualizada_em) WHERE status = 'pendente';

-- Down Migration
DROP TABLE transferencia;
DROP TYPE status_transferencia;
