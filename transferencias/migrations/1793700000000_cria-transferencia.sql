-- Up Migration
-- os 3 estados de um pix, o banco n aceita outro
CREATE TYPE status_transferencia AS ENUM ('pendente', 'concluida', 'falhou');

CREATE TABLE transferencia (
  id                 UUID                 PRIMARY KEY DEFAULT gen_random_uuid(),
  -- vem do cliente no cabeçalho Idempotency-Key, é unica por usuario
  -- entao duas pessoas podem usar a msm chave sem esbarrar uma na outra
  chave_idempotencia TEXT                 NOT NULL,
  usuario_origem     UUID                 NOT NULL, -- quem enviou, so ele consulta
  conta_origem       UUID                 NOT NULL,
  -- guarda logo na criação pra rotina de pendentes gravar o evento sem perguntar pro contas de novo
  usuario_destino    UUID                 NOT NULL,
  conta_destino      UUID                 NOT NULL,
  chave_destino      TEXT                 NOT NULL,
  valor              INTEGER              NOT NULL CHECK (valor > 0), -- centavos
  status             status_transferencia NOT NULL DEFAULT 'pendente',
  motivo_falha       TEXT, -- tipo 'saldo insuficiente', repetir devolve o msm erro
  criada_em          TIMESTAMPTZ          NOT NULL DEFAULT now(),
  atualizada_em      TIMESTAMPTZ          NOT NULL DEFAULT now(),

  -- regras q o banco garante msm se o codigo tiver bug
  -- a ultima diz q falhou SEMPRE tem motivo e os outros nunca tem
  CONSTRAINT transferencia_origem_diferente_destino CHECK (conta_origem <> conta_destino),
  CONSTRAINT transferencia_idempotencia_unica UNIQUE (usuario_origem, chave_idempotencia),
  CONSTRAINT transferencia_falha_tem_motivo CHECK ((status = 'falhou') = (motivo_falha IS NOT NULL))
);

-- a rotina so olha as pendentes, o indice parcial com WHERE ignora o resto e fica pequeno
CREATE INDEX idx_transferencia_pendentes ON transferencia (atualizada_em) WHERE status = 'pendente';

-- Down Migration
DROP TABLE transferencia;
DROP TYPE status_transferencia;
