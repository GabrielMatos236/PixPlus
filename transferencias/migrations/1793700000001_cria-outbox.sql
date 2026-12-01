-- Up Migration
-- caixa de saida dos eventos (padrao outbox). o transferencias grava aqui na msm transação q
-- muda o status da transferencia. o worker (src/worker) le e entrega no notificacoes
-- as regras completas tao em docs/contratos.md, seção "Eventos (outbox)"
CREATE TYPE status_evento AS ENUM ('pendente', 'processado', 'erro');

CREATE TABLE outbox (
  id            UUID          PRIMARY KEY DEFAULT gen_random_uuid(), -- é o id do evento
  tipo          TEXT          NOT NULL,                              -- ex 'transferencia.concluida'
  dados         JSONB         NOT NULL, -- JSONB guarda o json ja processado, da pra consultar dentro dele
  status        status_evento NOT NULL DEFAULT 'pendente',
  tentativas    INTEGER       NOT NULL DEFAULT 0 CHECK (tentativas >= 0),
  -- antes desse horario o worker n pega o evento. cada falha empurra pra mais
  -- longe (espera crescente), pro notificacoes fora do ar n gastar as 10 tentativas
  -- em poucos segundos
  disponivel_em TIMESTAMPTZ   NOT NULL DEFAULT now(),
  ultimo_erro   TEXT,
  criado_em     TIMESTAMPTZ   NOT NULL DEFAULT now(),
  processado_em TIMESTAMPTZ,

  CONSTRAINT outbox_processado_tem_data CHECK ((status = 'processado') = (processado_em IS NOT NULL))
);

-- o worker so procura pendentes ja disponiveis, os processados nunca entram no indice
CREATE INDEX idx_outbox_pendentes ON outbox (disponivel_em) WHERE status = 'pendente';

-- Down Migration
DROP TABLE outbox;
DROP TYPE status_evento;
