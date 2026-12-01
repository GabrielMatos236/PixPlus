-- Up Migration
-- os 3 estados possiveis de um pix, o banco n aceita outro
CREATE TYPE status_transferencia AS ENUM ('pendente', 'concluida', 'falhou');

CREATE TABLE transferencia (
  id                 UUID                 PRIMARY KEY DEFAULT gen_random_uuid(),
  -- gerada pelo cliente (cabeçalho Idempotency-Key). unica por usuario, duas pessoas
  -- podem usar a msm chave sem uma esbarrar na transferencia da outra
  chave_idempotencia TEXT                 NOT NULL,
  usuario_origem     UUID                 NOT NULL, -- quem enviou, so ele pode consultar
  conta_origem       UUID                 NOT NULL,
  -- guardados na criação pq a rotina de pendentes (etapa 3) precisa gravar
  -- o evento da outbox sem ter q consultar o contas de novo
  usuario_destino    UUID                 NOT NULL,
  conta_destino      UUID                 NOT NULL,
  chave_destino      TEXT                 NOT NULL,
  valor              INTEGER              NOT NULL CHECK (valor > 0), -- centavos
  status             status_transferencia NOT NULL DEFAULT 'pendente',
  motivo_falha       TEXT, -- ex 'saldo insuficiente', repetir a requisição devolve o msm erro
  criada_em          TIMESTAMPTZ          NOT NULL DEFAULT now(),
  atualizada_em      TIMESTAMPTZ          NOT NULL DEFAULT now(),

  -- regras garantidas pelo proprio banco, msm se o codigo tiver bug
  -- a ultima diz q status falhou SEMPRE tem motivo e os outros status nunca tem
  CONSTRAINT transferencia_origem_diferente_destino CHECK (conta_origem <> conta_destino),
  CONSTRAINT transferencia_idempotencia_unica UNIQUE (usuario_origem, chave_idempotencia),
  CONSTRAINT transferencia_falha_tem_motivo CHECK ((status = 'falhou') = (motivo_falha IS NOT NULL))
);

-- a rotina de pendentes so olha as q tao paradas, o indice parcial (com WHERE) ignora o resto e fica pequeno
CREATE INDEX idx_transferencia_pendentes ON transferencia (atualizada_em) WHERE status = 'pendente';

-- Down Migration
DROP TABLE transferencia;
DROP TYPE status_transferencia;
