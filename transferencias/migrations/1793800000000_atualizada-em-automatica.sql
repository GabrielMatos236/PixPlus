-- Up Migration
-- todo UPDATE em transferencia passa a gravar atualizada_em = now() sozinho
-- a rotina de pendentes (etapa 3) usa essa coluna pra achar transferencias
-- "paradas a mais de 1 minuto", se algum UPDATE esquecesse de atualizar ela
-- a rotina ia reprocessar uma transferencia q acabou de mudar
-- fica no banco e n no codigo pra nenhum UPDATE escapar
-- função em plpgsql (a linguagem do postgres). NEW é a linha nova q vai ser gravada
CREATE FUNCTION marcar_atualizada_em() RETURNS trigger AS $$
BEGIN
  NEW.atualizada_em = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- BEFORE UPDATE pra mexer na linha antes dela ser gravada
CREATE TRIGGER transferencia_atualizada_em
  BEFORE UPDATE ON transferencia
  FOR EACH ROW EXECUTE FUNCTION marcar_atualizada_em();

-- Down Migration
DROP TRIGGER transferencia_atualizada_em ON transferencia;
DROP FUNCTION marcar_atualizada_em();
