-- Up Migration
-- todo UPDATE em transferencia grava atualizada_em = now() sozinho
-- a rotina de pendentes usa isso pra achar as paradas a mais de 1 minuto
-- se algum UPDATE esquecesse ela ia reprocessar uma q acabou de mudar, por isso fica no banco
-- plpgsql é a linguagem do postgres e NEW é a linha nova q vai ser gravada
CREATE FUNCTION marcar_atualizada_em() RETURNS trigger AS $$
BEGIN
  NEW.atualizada_em = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- BEFORE UPDATE pra mexer na linha antes de gravar
CREATE TRIGGER transferencia_atualizada_em
  BEFORE UPDATE ON transferencia
  FOR EACH ROW EXECUTE FUNCTION marcar_atualizada_em();

-- Down Migration
DROP TRIGGER transferencia_atualizada_em ON transferencia;
DROP FUNCTION marcar_atualizada_em();
