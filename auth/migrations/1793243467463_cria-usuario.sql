-- Up Migration

-- tabela de usuarios do auth. os CHECK fazem o banco recusar dado errado msm se o codigo deixar passar
-- gen_random_uuid() gera o id sozinho, ai ninguem consegue adivinhar o id do proximo usuario
CREATE TABLE usuario (
  id         UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  nome       TEXT        NOT NULL CHECK (char_length(nome) BETWEEN 2 AND 100),
  email      TEXT        NOT NULL UNIQUE CHECK (email = lower(email)), -- so minusculo, senao Bia@ e bia@ viravam 2 contas
  cpf        CHAR(11)    NOT NULL UNIQUE CHECK (cpf ~ '^[0-9]{11}$'),
  senha_hash TEXT        NOT NULL, -- guarda so o hash do argon2, nunca a senha
  -- TIMESTAMPTZ guarda com fuso horario, ai n tem confusão de horario
  criado_em  TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Down Migration

DROP TABLE usuario;
