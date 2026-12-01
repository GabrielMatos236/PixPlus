-- Up Migration
-- uma conta por usuario igual no nubank e chave pix sempre normalizada
-- se o banco de dev ja tiver conta repetida essa migration falha de proposito
-- daí é so apagar com docker compose down -v

-- as chaves antigas vao pro formato novo -> minusculo e sem espaço
UPDATE conta SET chave_pix = lower(btrim(chave_pix)) WHERE chave_pix <> lower(btrim(chave_pix));

-- o UNIQUE ja cria indice em usuario_id entao o antigo sai
DROP INDEX idx_conta_usuario;
ALTER TABLE conta ADD CONSTRAINT conta_usuario_unico UNIQUE (usuario_id);

-- msm se o codigo esquecer de normalizar o banco n aceita
ALTER TABLE conta ADD CONSTRAINT conta_chave_normalizada
  CHECK (chave_pix = lower(btrim(chave_pix)) AND chave_pix <> '');

-- Down Migration
ALTER TABLE conta DROP CONSTRAINT conta_chave_normalizada;
ALTER TABLE conta DROP CONSTRAINT conta_usuario_unico;
CREATE INDEX idx_conta_usuario ON conta (usuario_id);
