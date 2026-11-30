CREATE OR REPLACE FUNCTION public.fn_ariiatalk_indicadores(
  _de timestamp with time zone,
  _ate timestamp with time zone,
  _equipe_id integer DEFAULT NULL::integer,
  _responsavel_id integer DEFAULT NULL::integer,
  _instancia_id uuid DEFAULT NULL::uuid,
  _status text DEFAULT NULL::text,
  _prioridade text DEFAULT NULL::text
)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  WITH conv AS (
    SELECT c.id, c.status, c.prioridade, c.responsavel_id, c.equipe_id, c.instancia_id, c.criado_em, c.primeira_resposta_em
    FROM public.ariiatalk_conversas c
    WHERE (_equipe_id IS NULL OR c.equipe_id = _equipe_id)
      AND (_responsavel_id IS NULL OR c.responsavel_id = _responsavel_id)
      AND (_instancia_id IS NULL OR c.instancia_id = _instancia_id)
      AND (_status IS NULL OR c.status = _status)
      AND (_prioridade IS NULL OR c.prioridade = _prioridade)
  ),
  -- Messages exchanged in the period (failed or unsent ones do not count).
  msgs AS (
    SELECT m.conversa_id, m.direcao, m.enviado_por, c.instancia_id
    FROM public.ariiatalk_mensagens m
    JOIN conv c ON c.id = m.conversa_id
    WHERE m.criado_em >= _de AND m.criado_em < _ate
      AND (m.direcao = 'entrada' OR (m.direcao = 'saida' AND m.status NOT IN ('erro', 'pendente')))
  ),
  novas AS (
    SELECT * FROM conv WHERE criado_em >= _de AND criado_em < _ate
  ),
  -- Conversations with movement: started in the period or with a message in it.
  ativas AS (
    SELECT c.* FROM conv c
    WHERE (c.criado_em >= _de AND c.criado_em < _ate) OR c.id IN (SELECT conversa_id FROM msgs)
  ),
  -- Each time a conversation was resolved in the period, with the start of that round
  -- (the last reopening before it, or the start of the conversation).
  resol AS (
    SELECT e.conversa_id, e.usuario_id, c.equipe_id, e.criado_em AS fim,
           EXTRACT(EPOCH FROM (e.criado_em - COALESCE((
             SELECT max(p.criado_em) FROM public.ariiatalk_eventos p
             WHERE p.conversa_id = e.conversa_id AND p.criado_em < e.criado_em
               AND (p.tipo = 'reabertura' OR (p.tipo = 'status' AND p.dados->>'de' = 'resolvida'))
           ), c.criado_em)))::double precision AS segundos
    FROM public.ariiatalk_eventos e
    JOIN conv c ON c.id = e.conversa_id
    WHERE e.tipo = 'status' AND e.dados->>'para' = 'resolvida'
      AND e.criado_em >= _de AND e.criado_em < _ate
  ),
  -- First reply to a conversation the contact started in the period.
  resp AS (
    SELECT n.id, EXTRACT(EPOCH FROM (n.primeira_resposta_em - f.primeira_entrada))::double precision AS segundos
    FROM novas n
    CROSS JOIN LATERAL (
      SELECT min(m.criado_em) AS primeira_entrada FROM public.ariiatalk_mensagens m
      WHERE m.conversa_id = n.id AND m.direcao = 'entrada'
    ) f
    WHERE n.primeira_resposta_em IS NOT NULL AND f.primeira_entrada IS NOT NULL
      AND n.primeira_resposta_em > f.primeira_entrada
  ),
  chamados AS (
    SELECT cc.tipo FROM public.ariiatalk_conversa_chamados cc
    JOIN conv c ON c.id = cc.conversa_id
    WHERE cc.criado_em >= _de AND cc.criado_em < _ate
  ),
  tec AS (
    SELECT x.id, sum(x.conversas) AS conversas, sum(x.resolvidas) AS resolvidas, sum(x.mensagens) AS mensagens
    FROM (
      SELECT responsavel_id AS id, count(*) AS conversas, 0::bigint AS resolvidas, 0::bigint AS mensagens FROM ativas WHERE responsavel_id IS NOT NULL GROUP BY 1
      UNION ALL SELECT usuario_id, 0, count(*), 0 FROM resol WHERE usuario_id IS NOT NULL GROUP BY 1
      UNION ALL SELECT enviado_por, 0, 0, count(*) FROM msgs WHERE direcao = 'saida' AND enviado_por IS NOT NULL GROUP BY 1
    ) x GROUP BY x.id
  ),
  eq AS (
    SELECT x.id, sum(x.conversas) AS conversas, sum(x.resolvidas) AS resolvidas
    FROM (
      SELECT equipe_id AS id, count(*) AS conversas, 0::bigint AS resolvidas FROM ativas GROUP BY 1
      UNION ALL SELECT equipe_id, 0, count(*) FROM resol GROUP BY 1
    ) x GROUP BY x.id
  ),
  inst AS (
    SELECT x.id, sum(x.conversas) AS conversas, sum(x.recebidas) AS recebidas, sum(x.enviadas) AS enviadas
    FROM (
      SELECT instancia_id AS id, count(*) AS conversas, 0::bigint AS recebidas, 0::bigint AS enviadas FROM ativas GROUP BY 1
      UNION ALL SELECT instancia_id, 0, count(*) FILTER (WHERE direcao = 'entrada'), count(*) FILTER (WHERE direcao = 'saida') FROM msgs GROUP BY 1
    ) x GROUP BY x.id
  ),
  dia AS (
    SELECT x.d, sum(x.novas) AS novas, sum(x.resolvidas) AS resolvidas
    FROM (
      SELECT (criado_em AT TIME ZONE 'America/Sao_Paulo')::date AS d, count(*) AS novas, 0::bigint AS resolvidas FROM novas GROUP BY 1
      UNION ALL SELECT (fim AT TIME ZONE 'America/Sao_Paulo')::date, 0, count(*) FROM resol GROUP BY 1
    ) x GROUP BY x.d
  )
  SELECT jsonb_build_object(
    'resumo', jsonb_build_object(
      'conversas', (SELECT count(*) FROM ativas),
      'novas', (SELECT count(*) FROM novas),
      'resolvidas', (SELECT count(*) FROM resol),
      'em_aberto', (SELECT count(*) FROM conv WHERE status <> 'resolvida'),
      'sem_responsavel', (SELECT count(*) FROM conv WHERE status <> 'resolvida' AND responsavel_id IS NULL),
      'mensagens_recebidas', (SELECT count(*) FROM msgs WHERE direcao = 'entrada'),
      'mensagens_enviadas', (SELECT count(*) FROM msgs WHERE direcao = 'saida'),
      'chamados_criados', (SELECT count(*) FROM chamados WHERE tipo = 'criado'),
      'chamados_vinculados', (SELECT count(*) FROM chamados WHERE tipo <> 'criado'),
      'primeira_resposta', (SELECT jsonb_build_object(
          'n', count(*), 'media', round(avg(segundos)::numeric),
          'mediana', round((percentile_cont(0.5) WITHIN GROUP (ORDER BY segundos))::numeric)) FROM resp),
      'resolucao', (SELECT jsonb_build_object(
          'n', count(*), 'media', round(avg(segundos)::numeric),
          'mediana', round((percentile_cont(0.5) WITHIN GROUP (ORDER BY segundos))::numeric)) FROM resol)
    ),
    'por_status', COALESCE((SELECT jsonb_object_agg(t.status, t.n) FROM (SELECT status, count(*) AS n FROM ativas GROUP BY status) t), '{}'::jsonb),
    'por_prioridade', COALESCE((SELECT jsonb_object_agg(t.prioridade, t.n) FROM (SELECT prioridade, count(*) AS n FROM ativas GROUP BY prioridade) t), '{}'::jsonb),
    'por_tecnico', COALESCE((SELECT jsonb_agg(jsonb_build_object(
        'id', t.id, 'nome', u.nome, 'conversas', t.conversas, 'resolvidas', t.resolvidas, 'mensagens', t.mensagens)
        ORDER BY t.conversas DESC, t.mensagens DESC, u.nome)
      FROM tec t LEFT JOIN public.usuarios u ON u.id = t.id), '[]'::jsonb),
    'por_equipe', COALESCE((SELECT jsonb_agg(jsonb_build_object(
        'id', t.id, 'nome', g.nome, 'conversas', t.conversas, 'resolvidas', t.resolvidas)
        ORDER BY t.conversas DESC, g.nome)
      FROM eq t LEFT JOIN public.support_groups g ON g.id = t.id), '[]'::jsonb),
    'por_instancia', COALESCE((SELECT jsonb_agg(jsonb_build_object(
        'id', t.id, 'nome', i.nome, 'conversas', t.conversas, 'recebidas', t.recebidas, 'enviadas', t.enviadas)
        ORDER BY t.conversas DESC, i.nome)
      FROM inst t LEFT JOIN public.ariiatalk_instancias i ON i.id = t.id), '[]'::jsonb),
    'por_dia', COALESCE((SELECT jsonb_agg(jsonb_build_object('dia', d.d, 'novas', d.novas, 'resolvidas', d.resolvidas) ORDER BY d.d) FROM dia d), '[]'::jsonb)
  );
$function$;

REVOKE ALL ON FUNCTION public.fn_ariiatalk_indicadores(timestamp with time zone, timestamp with time zone, integer, integer, uuid, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.fn_ariiatalk_indicadores(timestamp with time zone, timestamp with time zone, integer, integer, uuid, text, text) TO service_role;

CREATE INDEX IF NOT EXISTS ariiatalk_mensagens_criado_brin ON public.ariiatalk_mensagens USING brin (criado_em);
CREATE INDEX IF NOT EXISTS ariiatalk_eventos_criado_brin ON public.ariiatalk_eventos USING brin (criado_em);