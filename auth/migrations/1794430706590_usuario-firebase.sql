-- Up Migration

ALTER TABLE usuario
  ADD COLUMN firebase_uid TEXT UNIQUE CHECK (char_length(firebase_uid) BETWEEN 1 AND 128);

ALTER TABLE usuario ALTER COLUMN senha_hash DROP NOT NULL;

ALTER TABLE usuario
  ADD CONSTRAINT usuario_tem_como_entrar CHECK (senha_hash IS NOT NULL OR firebase_uid IS NOT NULL);

-- Down Migration

DELETE FROM usuario WHERE senha_hash IS NULL;
ALTER TABLE usuario DROP CONSTRAINT usuario_tem_como_entrar;
ALTER TABLE usuario ALTER COLUMN senha_hash SET NOT NULL;
ALTER TABLE usuario DROP COLUMN firebase_uid;
