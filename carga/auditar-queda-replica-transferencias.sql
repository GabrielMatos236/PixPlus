-- auditoria do teste de queda de replica, roda no banco do transferencias pelo psql
-- primeira consulta conta as transferencias por status (e qnts foram criadas durante a queda)
SELECT status,
       count(*) AS transferencias,
       count(*) FILTER (
         WHERE criada_em >= :'queda'::timestamptz
           AND criada_em <= :'fim'::timestamptz
       ) AS criadas_durante_a_queda
FROM transferencia
WHERE chave_destino LIKE 'seed.' || :'lote' || '.%@teste.example'
  AND criada_em >= :'inicio'::timestamptz
GROUP BY status;

-- segunda consulta, qnts pix foram criados E concluidos enquanto a replica tava fora
-- se for maior q zero o sistema continuou funcionando com uma replica a menos
SELECT count(*) AS criadas_e_concluidas_durante_a_queda
FROM transferencia
WHERE chave_destino LIKE 'seed.' || :'lote' || '.%@teste.example'
  AND status = 'concluida'
  AND criada_em >= :'queda'::timestamptz
  AND atualizada_em >= :'queda'::timestamptz
  AND atualizada_em <= :'fim'::timestamptz;
