-- Up Migration
-- quem encerra pode abrir outra, "uma conta por usuario" agora vale so pra conta ativa
-- é um indice unico parcial por causa do WHERE
-- mantem o nome conta_usuario_unico pq a rota POST /contas usa ele pro 409
ALTER TABLE conta DROP CONSTRAINT conta_usuario_unico;
CREATE UNIQUE INDEX conta_usuario_unico ON conta (usuario_id) WHERE encerrada_em IS NULL;

-- msm coisa pra chave pix, a de conta encerrada fica livre de novo
-- as buscas ja filtram encerrada_em IS NULL
ALTER TABLE conta DROP CONSTRAINT conta_chave_pix_key;
CREATE UNIQUE INDEX conta_chave_pix_ativa ON conta (chave_pix) WHERE encerrada_em IS NULL;

-- Down Migration
DROP INDEX conta_chave_pix_ativa;
ALTER TABLE conta ADD CONSTRAINT conta_chave_pix_key UNIQUE (chave_pix);
DROP INDEX conta_usuario_unico;
ALTER TABLE conta ADD CONSTRAINT conta_usuario_unico UNIQUE (usuario_id);