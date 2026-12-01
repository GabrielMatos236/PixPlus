-- Up Migration

-- quem entra pelo firebase n tem senha aqui, ela fica no firebase
-- oq liga a pessoa ao nosso usuario é o uid
ALTER TABLE usuario
  ADD COLUMN firebase_uid TEXT UNIQUE CHECK (char_length(firebase_uid) BETWEEN 1 AND 128);

ALTER TABLE usuario ALTER COLUMN senha_hash DROP NOT NULL;

-- todo mundo precisa de pelo menos um jeito de entrar, senha ou firebase
ALTER TABLE usuario
  ADD CONSTRAINT usuario_tem_como_entrar CHECK (senha_hash IS NOT NULL OR firebase_uid IS NOT NULL);

-- Down Migration

-- desfaz o up ao contrario
-- quem so tem firebase n cabe na tabela antiga pq la a senha era obrigatoria, entao apaga
DELETE FROM usuario WHERE senha_hash IS NULL;
ALTER TABLE usuario DROP CONSTRAINT usuario_tem_como_entrar;
ALTER TABLE usuario ALTER COLUMN senha_hash SET NOT NULL;
ALTER TABLE usuario DROP COLUMN firebase_uid;
