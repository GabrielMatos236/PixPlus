-- Up Migration
-- quem encerra a conta pode abrir outra. a regra continua "uma conta por usuario"
-- mas agora vale so pra conta ativa, o UNIQUE passa a ignorar as encerradas
-- (é um indice unico parcial, por causa do WHERE)
-- o indice novo mantem o nome conta_usuario_unico, q é oq a rota POST /contas
-- confere pra responder 409 "você já tem uma conta"
ALTER TABLE conta DROP CONSTRAINT conta_usuario_unico;
CREATE UNIQUE INDEX conta_usuario_unico ON conta (usuario_id) WHERE encerrada_em IS NULL;

-- msm coisa pra chave pix, a chave de uma conta encerrada fica livre de novo
-- as buscas por chave ja filtram encerrada_em IS NULL
ALTER TABLE conta DROP CONSTRAINT conta_chave_pix_key;
CREATE UNIQUE INDEX conta_chave_pix_ativa ON conta (chave_pix) WHERE encerrada_em IS NULL;

-- Down Migration
DROP INDEX conta_chave_pix_ativa;
ALTER TABLE conta ADD CONSTRAINT conta_chave_pix_key UNIQUE (chave_pix);
DROP INDEX conta_usuario_unico;
ALTER TABLE conta ADD CONSTRAINT conta_usuario_unico UNIQUE (usuario_id);