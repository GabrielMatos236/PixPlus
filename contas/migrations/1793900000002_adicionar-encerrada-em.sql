-- Up Migration
-- null é conta ativa e com data é encerrada, soft delete, a linha nunca é apagada
ALTER TABLE conta ADD COLUMN encerrada_em TIMESTAMPTZ DEFAULT NULL;

-- Down Migration
ALTER TABLE conta DROP COLUMN encerrada_em;