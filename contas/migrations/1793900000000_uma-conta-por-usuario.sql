-- Up Migration

UPDATE conta SET chave_pix = lower(btrim(chave_pix)) WHERE chave_pix <> lower(btrim(chave_pix));

DROP INDEX idx_conta_usuario;
ALTER TABLE conta ADD CONSTRAINT conta_usuario_unico UNIQUE (usuario_id);

ALTER TABLE conta ADD CONSTRAINT conta_chave_normalizada
  CHECK (chave_pix = lower(btrim(chave_pix)) AND chave_pix <> '');

-- Down Migration
ALTER TABLE conta DROP CONSTRAINT conta_chave_normalizada;
ALTER TABLE conta DROP CONSTRAINT conta_usuario_unico;
CREATE INDEX idx_conta_usuario ON conta (usuario_id);
