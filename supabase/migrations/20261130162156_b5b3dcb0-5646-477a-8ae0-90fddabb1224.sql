CREATE OR REPLACE FUNCTION public.fn_ariiatalk_listar(
  _usuario_id integer,
  _fila text DEFAULT 'todas',
  _equipe_id integer DEFAULT NULL,
  _pasta_id uuid DEFAULT NULL,
  _instancia_id uuid DEFAULT NULL,
  _etiqueta_id uuid DEFAULT NULL,
  _prioridade text DEFAULT NULL,
  _busca text DEFAULT NULL,
  _cursor_em timestamptz DEFAULT NULL,
  _cursor_id uuid DEFAULT NULL,
  _limite integer DEFAULT 30,
  _conversa_id uuid DEFAULT NULL
) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  WITH base AS (
    SELECT c.*, COALESCE(c.ultima_mensagem_em, c.criado_em) AS ordem,
           l.lido_em, COALESCE(l.favorita, false) AS favorita
    FROM public.ariiatalk_conversas c
    LEFT JOIN public.ariiatalk_leituras l ON l.conversa_id = c.id AND l.usuario_id = _usuario_id
    WHERE CASE WHEN _conversa_id IS NOT NULL THEN c.id = _conversa_id ELSE
      (CASE COALESCE(_fila, 'todas')
        WHEN 'todas' THEN c.status <> 'resolvida'
        WHEN 'minhas' THEN c.status <> 'resolvida' AND c.responsavel_id = _usuario_id
        WHEN 'nao_atribuidas' THEN c.status <> 'resolvida' AND c.responsavel_id IS NULL
        WHEN 'nao_lidas' THEN c.status <> 'resolvida' AND c.ultima_entrada_em IS NOT NULL
                              AND (l.lido_em IS NULL OR c.ultima_entrada_em > l.lido_em)
        WHEN 'em_atendimento' THEN c.status = 'em_atendimento'
        WHEN 'pendentes' THEN c.status = 'pendente'
        WHEN 'resolvidas' THEN c.status = 'resolvida'
        WHEN 'favoritas' THEN COALESCE(l.favorita, false)
        WHEN 'tudo' THEN true
        ELSE false END)
      AND (_equipe_id IS NULL OR c.equipe_id = _equipe_id)
      AND (_instancia_id IS NULL OR c.instancia_id = _instancia_id)
      AND (_prioridade IS NULL OR c.prioridade = _prioridade)
      AND (_pasta_id IS NULL OR EXISTS (
            SELECT 1 FROM public.ariiatalk_conversa_pastas cp
            JOIN public.ariiatalk_pastas p ON p.id = cp.pasta_id
            WHERE cp.conversa_id = c.id AND cp.pasta_id = _pasta_id AND p.criado_por = _usuario_id))
      AND (_etiqueta_id IS NULL OR EXISTS (
            SELECT 1 FROM public.ariiatalk_conversa_etiquetas ce
            WHERE ce.conversa_id = c.id AND ce.etiqueta_id = _etiqueta_id))
      AND (_busca IS NULL OR c.nome_contato ILIKE '%' || _busca || '%'
            OR c.remote_jid ILIKE '%' || _busca || '%'
            OR EXISTS (SELECT 1 FROM public.contatos ct WHERE ct.id = c.contato_id
                       AND (ct.nome ILIKE '%' || _busca || '%' OR ct.telefone ILIKE '%' || _busca || '%')))
      AND (_cursor_em IS NULL OR _cursor_id IS NULL
            OR (COALESCE(c.ultima_mensagem_em, c.criado_em), c.id) < (_cursor_em, _cursor_id))
    END
    ORDER BY COALESCE(c.ultima_mensagem_em, c.criado_em) DESC, c.id DESC
    LIMIT LEAST(GREATEST(COALESCE(_limite, 30), 1), 50) + 1
  )
  SELECT COALESCE(jsonb_agg(x.linha ORDER BY x.ordem DESC, x.id DESC), '[]'::jsonb)
  FROM (
    SELECT b.ordem, b.id, jsonb_build_object(
      'id', b.id,
      'instancia_id', b.instancia_id,
      'instancia_nome', i.nome,
      'remote_jid', b.remote_jid,
      'is_grupo', b.is_grupo,
      'contato_id', b.contato_id,
      'nome_contato', b.nome_contato,
      'foto_url', b.foto_url,
      'status', b.status,
      'prioridade', b.prioridade,
      'responsavel_id', b.responsavel_id,
      'responsavel_nome', u.nome,
      'equipe_id', b.equipe_id,
      'equipe_nome', g.nome,
      'ultima_mensagem', b.ultima_mensagem,
      'ultima_mensagem_em', b.ultima_mensagem_em,
      'ordem', b.ordem,
      'criado_em', b.criado_em,
      'favorita', b.favorita,
      'nao_lidas', CASE
        WHEN b.ultima_entrada_em IS NULL OR (b.lido_em IS NOT NULL AND b.ultima_entrada_em <= b.lido_em) THEN 0
        ELSE (SELECT count(*) FROM public.ariiatalk_mensagens m
              WHERE m.conversa_id = b.id AND m.direcao = 'entrada'
                AND (b.lido_em IS NULL OR m.criado_em > b.lido_em)) END,
      'contato', CASE WHEN ct.id IS NULL THEN NULL ELSE jsonb_build_object(
        'id', ct.id, 'nome', ct.nome, 'telefone', ct.telefone, 'email', ct.email, 'tipo', ct.tipo,
        'categoria', ct.categoria, 'empresa_id', ct.empresa_id, 'unidade_id', ct.unidade_id,
        'foto_whatsapp_url', ct.foto_whatsapp_url, 'whatsapp_grupo_jid', ct.whatsapp_grupo_jid,
        'empresas', CASE WHEN e.id IS NULL THEN NULL ELSE jsonb_build_object('nome_fantasia', e.nome_fantasia, 'cor', e.cor) END,
        'unidades', CASE WHEN un.id IS NULL THEN NULL ELSE jsonb_build_object('nome_unidade', un.nome_unidade) END) END,
      'pasta_ids', COALESCE((SELECT jsonb_agg(cp.pasta_id) FROM public.ariiatalk_conversa_pastas cp
                             JOIN public.ariiatalk_pastas p ON p.id = cp.pasta_id
                             WHERE cp.conversa_id = b.id AND p.criado_por = _usuario_id), '[]'::jsonb),
      'etiqueta_ids', COALESCE((SELECT jsonb_agg(ce.etiqueta_id) FROM public.ariiatalk_conversa_etiquetas ce
                                WHERE ce.conversa_id = b.id), '[]'::jsonb)
    ) AS linha
    FROM base b
    LEFT JOIN public.ariiatalk_instancias i ON i.id = b.instancia_id
    LEFT JOIN public.usuarios u ON u.id = b.responsavel_id
    LEFT JOIN public.support_groups g ON g.id = b.equipe_id
    LEFT JOIN public.contatos ct ON ct.id = b.contato_id
    LEFT JOIN public.empresas e ON e.id = ct.empresa_id
    LEFT JOIN public.unidades un ON un.id = ct.unidade_id
  ) x;
$$;

REVOKE ALL ON FUNCTION public.fn_ariiatalk_listar(integer, text, integer, uuid, uuid, uuid, text, text, timestamptz, uuid, integer, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.fn_ariiatalk_listar(integer, text, integer, uuid, uuid, uuid, text, text, timestamptz, uuid, integer, uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.fn_ariiatalk_contadores(_usuario_id integer)
RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT (
    SELECT jsonb_build_object(
      'todas', count(*) FILTER (WHERE c.status <> 'resolvida'),
      'minhas', count(*) FILTER (WHERE c.status <> 'resolvida' AND c.responsavel_id = _usuario_id),
      'nao_atribuidas', count(*) FILTER (WHERE c.status <> 'resolvida' AND c.responsavel_id IS NULL),
      'nao_lidas', count(*) FILTER (WHERE c.status <> 'resolvida' AND c.ultima_entrada_em IS NOT NULL AND (l.lido_em IS NULL OR c.ultima_entrada_em > l.lido_em)),
      'em_atendimento', count(*) FILTER (WHERE c.status = 'em_atendimento'),
      'pendentes', count(*) FILTER (WHERE c.status = 'pendente'),
      'resolvidas', count(*) FILTER (WHERE c.status = 'resolvida'),
      'favoritas', count(*) FILTER (WHERE l.favorita)
    )
    FROM public.ariiatalk_conversas c
    LEFT JOIN public.ariiatalk_leituras l ON l.conversa_id = c.id AND l.usuario_id = _usuario_id
  ) || jsonb_build_object(
    'equipes', COALESCE((SELECT jsonb_object_agg(t.equipe_id, t.n) FROM (
        SELECT equipe_id, count(*) AS n FROM public.ariiatalk_conversas
        WHERE status <> 'resolvida' AND equipe_id IS NOT NULL GROUP BY equipe_id) t), '{}'::jsonb),
    'instancias', COALESCE((SELECT jsonb_object_agg(t.instancia_id, t.n) FROM (
        SELECT instancia_id, count(*) AS n FROM public.ariiatalk_conversas
        WHERE status <> 'resolvida' GROUP BY instancia_id) t), '{}'::jsonb),
    'pastas', COALESCE((SELECT jsonb_object_agg(t.pasta_id, t.n) FROM (
        SELECT cp.pasta_id, count(*) AS n FROM public.ariiatalk_conversa_pastas cp
        JOIN public.ariiatalk_pastas p ON p.id = cp.pasta_id AND p.criado_por = _usuario_id
        JOIN public.ariiatalk_conversas c ON c.id = cp.conversa_id AND c.status <> 'resolvida'
        GROUP BY cp.pasta_id) t), '{}'::jsonb)
  );
$$;

REVOKE ALL ON FUNCTION public.fn_ariiatalk_contadores(integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.fn_ariiatalk_contadores(integer) TO service_role;