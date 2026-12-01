-- Up Migration
-- a 1793900000003 usou "-- Up" / "-- Down" em vez de "-- Up Migration" /
-- "-- Down Migration". o node-pg-migrate n reconhece essas marcas e roda o
-- arquivo inteiro como "up", cria a constraint e apaga logo em seguida
-- resultado, ela aparece como aplicada mas o UNIQUE n existe no banco
-- essa migration cria o UNIQUE de vdd (a 0003 fica como ta pq ja
-- foi aplicada em todos os bancos)
-- esse UNIQUE é a garantia final da idempotencia, n deixa ter 2 debitos do msm pix
ALTER TABLE lancamento
  ADD CONSTRAINT lancamento_transferencia_tipo_unico
  UNIQUE (transferencia_id, tipo);

-- Down Migration
ALTER TABLE lancamento
  DROP CONSTRAINT lancamento_transferencia_tipo_unico;
