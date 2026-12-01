-- Up
-- obs essa daqui ta com as marcas erradas e na pratica n criou nada, ver a 1793900000004
ALTER TABLE lancamento
  ADD CONSTRAINT lancamento_transferencia_tipo_unico
  UNIQUE (transferencia_id, tipo);

-- Down
ALTER TABLE lancamento
  DROP CONSTRAINT lancamento_transferencia_tipo_unico;