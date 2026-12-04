-- Up Migration
CREATE TYPE status_evento AS ENUM ('pendente', 'processado', 'erro');

CREATE TABLE outbox (
  id            UUID          PRIMARY KEY DEFAULT gen_random_uuid(),
  tipo          TEXT          NOT NULL,
  dados         JSONB         NOT NULL,
  status        status_evento NOT NULL DEFAULT 'pendente',
  tentativas    INTEGER       NOT NULL DEFAULT 0 CHECK (tentativas >= 0),
  disponivel_em TIMESTAMPTZ   NOT NULL DEFAULT now(),
  ultimo_erro   TEXT,
  criado_em     TIMESTAMPTZ   NOT NULL DEFAULT now(),
  processado_em TIMESTAMPTZ,

  CONSTRAINT outbox_processado_tem_data CHECK ((status = 'processado') = (processado_em IS NOT NULL))
);

CREATE INDEX idx_outbox_pendentes ON outbox (disponivel_em) WHERE status = 'pendente';

-- Down Migration
DROP TABLE outbox;
DROP TYPE status_evento;
