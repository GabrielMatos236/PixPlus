-- Up Migration
CREATE FUNCTION marcar_atualizada_em() RETURNS trigger AS $$
BEGIN
  NEW.atualizada_em = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER transferencia_atualizada_em
  BEFORE UPDATE ON transferencia
  FOR EACH ROW EXECUTE FUNCTION marcar_atualizada_em();

-- Down Migration
DROP TRIGGER transferencia_atualizada_em ON transferencia;
DROP FUNCTION marcar_atualizada_em();
