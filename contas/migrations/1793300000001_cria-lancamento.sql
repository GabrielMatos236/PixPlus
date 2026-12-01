-- Up Migration
-- enum pro tipo so poder ser debito ou credito, o banco recusa qualquer outra coisa
CREATE TYPE tipo_lancamento AS ENUM ('debito', 'credito');

-- cada linha é um movimento de dinheiro. o codigo nunca altera nem apaga lancamento, so insere
-- e o saldo da conta é a soma deles (tipo um livro caixa)
CREATE TABLE lancamento (
  id               UUID             PRIMARY KEY DEFAULT gen_random_uuid(),
  conta_id         UUID             NOT NULL REFERENCES conta(id),
  tipo             tipo_lancamento  NOT NULL,
  valor            INTEGER          NOT NULL CHECK (valor > 0), -- centavos e sempre positivo, quem diz se entra ou sai é o tipo
  transferencia_id UUID, -- null no deposito, no pix liga o debito e o credito da msm transferencia
  criado_em        TIMESTAMPTZ      NOT NULL DEFAULT now()
);

-- indice pro extrato, q busca pela conta e ordena do mais novo pro mais velho
CREATE INDEX idx_lancamento_conta_data ON lancamento (conta_id, criado_em DESC);

-- Down Migration
DROP TABLE lancamento;
DROP TYPE tipo_lancamento;