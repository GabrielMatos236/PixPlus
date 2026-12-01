-- Up Migration
-- a 0003 usou as marcas erradas e o node-pg-migrate rodou tudo como up, criou e ja apagou
-- daí aparece como aplicada mas o UNIQUE n existe, essa aqui cria de vdd
-- a 0003 fica como ta pq ja rodou em todos os bancos
-- esse UNIQUE é a garantia final da idempotencia, n deixa ter 2 debitos do msm pix
ALTER TABLE lancamento
  ADD CONSTRAINT lancamento_transferencia_tipo_unico
  UNIQUE (transferencia_id, tipo);

-- Down Migration
ALTER TABLE lancamento
  DROP CONSTRAINT lancamento_transferencia_tipo_unico;
