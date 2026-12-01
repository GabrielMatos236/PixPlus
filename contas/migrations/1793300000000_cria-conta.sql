-- Up Migration
-- tabela das contas. usuario_id n tem FK pq o usuario mora em outro banco (o do auth)
-- cada microsservico tem o seu proprio banco, entao n da pra ter FK entre eles
CREATE TABLE conta (
  id          UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  usuario_id  UUID        NOT NULL,
  chave_pix   TEXT        NOT NULL UNIQUE, -- uma chave so pode ser de uma conta
  criada_em   TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- indice pra achar rapido a conta de um usuario sem ler a tabela inteira
CREATE INDEX idx_conta_usuario ON conta (usuario_id);

-- Down Migration
DROP INDEX idx_conta_usuario;
DROP TABLE conta;