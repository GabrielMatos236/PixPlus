-- Up Migration
-- uma conta por usuario (igual no nubank) e chave pix sempre normalizada
-- se o banco de dev ja tiver duas contas do msm usuario, ou duas chaves
-- q so mudam em maiusculo/espaço, essa migration falha de proposito
-- nesse caso apaga os dados de teste com docker compose down -v

-- as chaves antigas passam pro formato q a api grava agora (minusculo e sem espaço nas pontas)
UPDATE conta SET chave_pix = lower(btrim(chave_pix)) WHERE chave_pix <> lower(btrim(chave_pix));

-- o UNIQUE ja cria um indice em usuario_id, ai o indice antigo ficou repetido e sai
DROP INDEX idx_conta_usuario;
ALTER TABLE conta ADD CONSTRAINT conta_usuario_unico UNIQUE (usuario_id);

-- msm q algum codigo esqueça de normalizar, o banco n aceita chave fora do padrao
ALTER TABLE conta ADD CONSTRAINT conta_chave_normalizada
  CHECK (chave_pix = lower(btrim(chave_pix)) AND chave_pix <> '');

-- Down Migration
ALTER TABLE conta DROP CONSTRAINT conta_chave_normalizada;
ALTER TABLE conta DROP CONSTRAINT conta_usuario_unico;
CREATE INDEX idx_conta_usuario ON conta (usuario_id);
