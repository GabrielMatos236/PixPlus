-- Up Migration
-- caixa de saida dos eventos, o padrao outbox. grava aqui na msm transação q muda o status
-- daí o worker le e entrega no notificacoes, as regras tao no docs/contratos.md
CREATE TYPE status_evento AS ENUM ('pendente', 'processado', 'erro');

CREATE TABLE outbox (
  id            UUID          PRIMARY KEY DEFAULT gen_random_uuid(), -- id do evento
  tipo          TEXT          NOT NULL,                              -- tipo 'transferencia.concluida'
  dados         JSONB         NOT NULL, -- JSONB da pra consultar dentro do json
  status        status_evento NOT NULL DEFAULT 'pendente',
  tentativas    INTEGER       NOT NULL DEFAULT 0 CHECK (tentativas >= 0),
  -- antes desse horario o worker n pega o evento, cada falha empurra mais pra frente
  -- pro notificacoes fora do ar n gastar as 10 tentativas em poucos segundos
  disponivel_em TIMESTAMPTZ   NOT NULL DEFAULT now(),
  ultimo_erro   TEXT,
  criado_em     TIMESTAMPTZ   NOT NULL DEFAULT now(),
  processado_em TIMESTAMPTZ,

  CONSTRAINT outbox_processado_tem_data CHECK ((status = 'processado') = (processado_em IS NOT NULL))
);

-- o worker so procura pendentes disponiveis, processado nem entra no indice
CREATE INDEX idx_outbox_pendentes ON outbox (disponivel_em) WHERE status = 'pendente';

-- Down Migration
DROP TABLE outbox;
DROP TYPE status_evento;
