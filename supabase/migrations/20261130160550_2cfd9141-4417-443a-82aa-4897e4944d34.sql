CREATE TABLE public.ariiatalk_instancias (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  nome text NOT NULL,
  evolution_instance_name text NOT NULL UNIQUE,
  telefone text,
  status text NOT NULL DEFAULT 'disconnected' CHECK (status IN ('connected','disconnected','connecting','error')),
  equipe_id integer REFERENCES public.support_groups(id) ON DELETE SET NULL,
  configuracoes jsonb NOT NULL DEFAULT '{}'::jsonb,
  ultima_sincronizacao_em timestamptz,
  criado_em timestamptz NOT NULL DEFAULT now(),
  atualizado_em timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.ariiatalk_instancias TO service_role;
ALTER TABLE public.ariiatalk_instancias ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.ariiatalk_conversas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  instancia_id uuid NOT NULL REFERENCES public.ariiatalk_instancias(id) ON DELETE CASCADE,
  remote_jid text NOT NULL,
  is_grupo boolean NOT NULL DEFAULT false,
  contato_id integer REFERENCES public.contatos(id) ON DELETE SET NULL,
  nome_contato text,
  foto_url text,
  foto_consultada_em timestamptz,
  status text NOT NULL DEFAULT 'aberta' CHECK (status IN ('aberta','em_atendimento','pendente','resolvida')),
  prioridade text NOT NULL DEFAULT 'normal' CHECK (prioridade IN ('baixa','normal','alta','urgente')),
  responsavel_id integer REFERENCES public.usuarios(id) ON DELETE SET NULL,
  equipe_id integer REFERENCES public.support_groups(id) ON DELETE SET NULL,
  atribuido_por integer REFERENCES public.usuarios(id) ON DELETE SET NULL,
  atribuido_em timestamptz,
  ultima_mensagem text,
  ultima_mensagem_em timestamptz,
  ultima_entrada_em timestamptz,
  primeira_resposta_em timestamptz,
  resolvida_em timestamptz,
  resolvida_por integer REFERENCES public.usuarios(id) ON DELETE SET NULL,
  criado_em timestamptz NOT NULL DEFAULT now(),
  atualizado_em timestamptz NOT NULL DEFAULT now(),
  UNIQUE (instancia_id, remote_jid)
);
GRANT SELECT ON public.ariiatalk_conversas TO authenticated;
GRANT ALL ON public.ariiatalk_conversas TO service_role;
ALTER TABLE public.ariiatalk_conversas ENABLE ROW LEVEL SECURITY;
CREATE POLICY ariiatalk_conversas_admin_select ON public.ariiatalk_conversas
  FOR SELECT TO authenticated USING ((SELECT public.is_ariia_admin()));
CREATE INDEX ariiatalk_conversas_status_idx ON public.ariiatalk_conversas (status, ultima_mensagem_em DESC NULLS LAST, id);
CREATE INDEX ariiatalk_conversas_responsavel_idx ON public.ariiatalk_conversas (responsavel_id, ultima_mensagem_em DESC NULLS LAST);
CREATE INDEX ariiatalk_conversas_equipe_idx ON public.ariiatalk_conversas (equipe_id, ultima_mensagem_em DESC NULLS LAST);
CREATE INDEX ariiatalk_conversas_instancia_idx ON public.ariiatalk_conversas (instancia_id, ultima_mensagem_em DESC NULLS LAST);
CREATE INDEX ariiatalk_conversas_contato_idx ON public.ariiatalk_conversas (contato_id);
CREATE INDEX ariiatalk_conversas_ordem_idx ON public.ariiatalk_conversas (ultima_mensagem_em DESC NULLS LAST, id);

CREATE TABLE public.ariiatalk_mensagens (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  conversa_id uuid NOT NULL REFERENCES public.ariiatalk_conversas(id) ON DELETE CASCADE,
  instancia_id uuid NOT NULL REFERENCES public.ariiatalk_instancias(id) ON DELETE CASCADE,
  evolution_message_id text,
  evolution_key jsonb,
  direcao text NOT NULL CHECK (direcao IN ('entrada','saida','interna')),
  tipo text NOT NULL DEFAULT 'texto',
  conteudo text,
  texto_whatsapp text,
  anexo_tipo text,
  anexo_nome text,
  anexo_mime text,
  anexo_tamanho bigint,
  status text NOT NULL DEFAULT 'recebida' CHECK (status IN ('pendente','enviada','entregue','lida','erro','recebida')),
  tentativas integer NOT NULL DEFAULT 0,
  erro_codigo text,
  enviado_por integer REFERENCES public.usuarios(id) ON DELETE SET NULL,
  autor_nome text,
  assinatura text,
  remetente_nome text,
  remetente_jid text,
  resposta_mensagem_id uuid REFERENCES public.ariiatalk_mensagens(id) ON DELETE SET NULL,
  resposta_snapshot jsonb,
  editada_em timestamptz,
  enviada_em timestamptz,
  criado_em timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.ariiatalk_mensagens TO service_role;
ALTER TABLE public.ariiatalk_mensagens ENABLE ROW LEVEL SECURITY;
CREATE UNIQUE INDEX ariiatalk_mensagens_externo_uniq ON public.ariiatalk_mensagens (instancia_id, evolution_message_id) WHERE evolution_message_id IS NOT NULL;
CREATE INDEX ariiatalk_mensagens_conversa_idx ON public.ariiatalk_mensagens (conversa_id, criado_em DESC, id);
CREATE INDEX ariiatalk_mensagens_entrada_idx ON public.ariiatalk_mensagens (conversa_id, criado_em) WHERE direcao = 'entrada';
CREATE INDEX ariiatalk_mensagens_pendentes_idx ON public.ariiatalk_mensagens (criado_em) WHERE status = 'pendente';

CREATE TABLE public.ariiatalk_leituras (
  conversa_id uuid NOT NULL REFERENCES public.ariiatalk_conversas(id) ON DELETE CASCADE,
  usuario_id integer NOT NULL REFERENCES public.usuarios(id) ON DELETE CASCADE,
  lido_em timestamptz,
  favorita boolean NOT NULL DEFAULT false,
  PRIMARY KEY (conversa_id, usuario_id)
);
GRANT ALL ON public.ariiatalk_leituras TO service_role;
ALTER TABLE public.ariiatalk_leituras ENABLE ROW LEVEL SECURITY;
CREATE INDEX ariiatalk_leituras_usuario_idx ON public.ariiatalk_leituras (usuario_id);

CREATE TABLE public.ariiatalk_contato_notas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  contato_id integer NOT NULL REFERENCES public.contatos(id) ON DELETE CASCADE,
  usuario_id integer REFERENCES public.usuarios(id) ON DELETE SET NULL,
  texto text NOT NULL,
  criado_em timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.ariiatalk_contato_notas TO service_role;
ALTER TABLE public.ariiatalk_contato_notas ENABLE ROW LEVEL SECURITY;
CREATE INDEX ariiatalk_contato_notas_contato_idx ON public.ariiatalk_contato_notas (contato_id, criado_em DESC);

CREATE TABLE public.ariiatalk_mensagem_anotacoes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  mensagem_id uuid NOT NULL REFERENCES public.ariiatalk_mensagens(id) ON DELETE CASCADE,
  usuario_id integer NOT NULL REFERENCES public.usuarios(id) ON DELETE CASCADE,
  sinalizada boolean NOT NULL DEFAULT false,
  nota text NOT NULL DEFAULT '',
  marcacao text NOT NULL DEFAULT '',
  criado_em timestamptz NOT NULL DEFAULT now(),
  atualizado_em timestamptz NOT NULL DEFAULT now(),
  UNIQUE (mensagem_id, usuario_id)
);
GRANT ALL ON public.ariiatalk_mensagem_anotacoes TO service_role;
ALTER TABLE public.ariiatalk_mensagem_anotacoes ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.ariiatalk_pastas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  nome text NOT NULL,
  cor text,
  criado_por integer NOT NULL REFERENCES public.usuarios(id) ON DELETE CASCADE,
  criado_em timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.ariiatalk_pastas TO service_role;
ALTER TABLE public.ariiatalk_pastas ENABLE ROW LEVEL SECURITY;
CREATE UNIQUE INDEX ariiatalk_pastas_owner_nome_uniq ON public.ariiatalk_pastas (criado_por, lower(nome));

CREATE TABLE public.ariiatalk_conversa_pastas (
  conversa_id uuid NOT NULL REFERENCES public.ariiatalk_conversas(id) ON DELETE CASCADE,
  pasta_id uuid NOT NULL REFERENCES public.ariiatalk_pastas(id) ON DELETE CASCADE,
  adicionado_por integer REFERENCES public.usuarios(id) ON DELETE SET NULL,
  adicionado_em timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (conversa_id, pasta_id)
);
GRANT ALL ON public.ariiatalk_conversa_pastas TO service_role;
ALTER TABLE public.ariiatalk_conversa_pastas ENABLE ROW LEVEL SECURITY;
CREATE INDEX ariiatalk_conversa_pastas_pasta_idx ON public.ariiatalk_conversa_pastas (pasta_id);

CREATE TABLE public.ariiatalk_etiquetas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  nome text NOT NULL,
  cor text,
  criado_por integer REFERENCES public.usuarios(id) ON DELETE SET NULL,
  criado_em timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.ariiatalk_etiquetas TO service_role;
ALTER TABLE public.ariiatalk_etiquetas ENABLE ROW LEVEL SECURITY;
CREATE UNIQUE INDEX ariiatalk_etiquetas_nome_uniq ON public.ariiatalk_etiquetas (lower(nome));

CREATE TABLE public.ariiatalk_conversa_etiquetas (
  conversa_id uuid NOT NULL REFERENCES public.ariiatalk_conversas(id) ON DELETE CASCADE,
  etiqueta_id uuid NOT NULL REFERENCES public.ariiatalk_etiquetas(id) ON DELETE CASCADE,
  adicionado_por integer REFERENCES public.usuarios(id) ON DELETE SET NULL,
  adicionado_em timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (conversa_id, etiqueta_id)
);
GRANT ALL ON public.ariiatalk_conversa_etiquetas TO service_role;
ALTER TABLE public.ariiatalk_conversa_etiquetas ENABLE ROW LEVEL SECURITY;
CREATE INDEX ariiatalk_conversa_etiquetas_etiqueta_idx ON public.ariiatalk_conversa_etiquetas (etiqueta_id);

CREATE TABLE public.ariiatalk_conversa_chamados (
  conversa_id uuid NOT NULL REFERENCES public.ariiatalk_conversas(id) ON DELETE CASCADE,
  ticket_id integer NOT NULL REFERENCES public.tickets(id) ON DELETE CASCADE,
  tipo text NOT NULL DEFAULT 'vinculado' CHECK (tipo IN ('criado','vinculado')),
  observacao text,
  criado_por integer REFERENCES public.usuarios(id) ON DELETE SET NULL,
  criado_em timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (conversa_id, ticket_id)
);
GRANT ALL ON public.ariiatalk_conversa_chamados TO service_role;
ALTER TABLE public.ariiatalk_conversa_chamados ENABLE ROW LEVEL SECURITY;
CREATE INDEX ariiatalk_conversa_chamados_ticket_idx ON public.ariiatalk_conversa_chamados (ticket_id);

CREATE TABLE public.ariiatalk_respostas_rapidas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  atalho text NOT NULL,
  titulo text NOT NULL,
  conteudo text NOT NULL,
  categoria text,
  equipe_id integer REFERENCES public.support_groups(id) ON DELETE SET NULL,
  ativo boolean NOT NULL DEFAULT true,
  criado_por integer REFERENCES public.usuarios(id) ON DELETE SET NULL,
  criado_em timestamptz NOT NULL DEFAULT now(),
  atualizado_em timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.ariiatalk_respostas_rapidas TO service_role;
ALTER TABLE public.ariiatalk_respostas_rapidas ENABLE ROW LEVEL SECURITY;
CREATE UNIQUE INDEX ariiatalk_respostas_rapidas_atalho_uniq ON public.ariiatalk_respostas_rapidas (lower(atalho));

CREATE TABLE public.ariiatalk_assinaturas (
  usuario_id integer PRIMARY KEY REFERENCES public.usuarios(id) ON DELETE CASCADE,
  assinatura text NOT NULL DEFAULT '',
  criado_em timestamptz NOT NULL DEFAULT now(),
  atualizado_em timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.ariiatalk_assinaturas TO service_role;
ALTER TABLE public.ariiatalk_assinaturas ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.ariiatalk_eventos (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  conversa_id uuid NOT NULL REFERENCES public.ariiatalk_conversas(id) ON DELETE CASCADE,
  tipo text NOT NULL,
  usuario_id integer REFERENCES public.usuarios(id) ON DELETE SET NULL,
  dados jsonb NOT NULL DEFAULT '{}'::jsonb,
  criado_em timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.ariiatalk_eventos TO service_role;
ALTER TABLE public.ariiatalk_eventos ENABLE ROW LEVEL SECURITY;
CREATE INDEX ariiatalk_eventos_conversa_idx ON public.ariiatalk_eventos (conversa_id, criado_em DESC);

CREATE OR REPLACE FUNCTION public.fn_ariiatalk_touch() RETURNS trigger
LANGUAGE plpgsql SET search_path = public AS $$
BEGIN NEW.atualizado_em = now(); RETURN NEW; END; $$;
CREATE TRIGGER ariiatalk_instancias_touch BEFORE UPDATE ON public.ariiatalk_instancias FOR EACH ROW EXECUTE FUNCTION public.fn_ariiatalk_touch();
CREATE TRIGGER ariiatalk_conversas_touch BEFORE UPDATE ON public.ariiatalk_conversas FOR EACH ROW EXECUTE FUNCTION public.fn_ariiatalk_touch();
CREATE TRIGGER ariiatalk_anotacoes_touch BEFORE UPDATE ON public.ariiatalk_mensagem_anotacoes FOR EACH ROW EXECUTE FUNCTION public.fn_ariiatalk_touch();
CREATE TRIGGER ariiatalk_respostas_touch BEFORE UPDATE ON public.ariiatalk_respostas_rapidas FOR EACH ROW EXECUTE FUNCTION public.fn_ariiatalk_touch();
CREATE TRIGGER ariiatalk_assinaturas_touch BEFORE UPDATE ON public.ariiatalk_assinaturas FOR EACH ROW EXECUTE FUNCTION public.fn_ariiatalk_touch();

CREATE OR REPLACE FUNCTION public.fn_ariiatalk_contadores(_usuario_id integer)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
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
  LEFT JOIN public.ariiatalk_leituras l ON l.conversa_id = c.id AND l.usuario_id = _usuario_id;
$$;
REVOKE ALL ON FUNCTION public.fn_ariiatalk_contadores(integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.fn_ariiatalk_contadores(integer) TO service_role;

CREATE OR REPLACE FUNCTION public.fn_ariiatalk_nao_lidas(_usuario_id integer, _conversa_ids uuid[])
RETURNS TABLE(conversa_id uuid, nao_lidas bigint)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT m.conversa_id, count(*)::bigint
  FROM public.ariiatalk_mensagens m
  LEFT JOIN public.ariiatalk_leituras l ON l.conversa_id = m.conversa_id AND l.usuario_id = _usuario_id
  WHERE m.conversa_id = ANY(_conversa_ids)
    AND m.direcao = 'entrada'
    AND (l.lido_em IS NULL OR m.criado_em > l.lido_em)
  GROUP BY m.conversa_id;
$$;
REVOKE ALL ON FUNCTION public.fn_ariiatalk_nao_lidas(integer, uuid[]) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.fn_ariiatalk_nao_lidas(integer, uuid[]) TO service_role;

ALTER PUBLICATION supabase_realtime ADD TABLE public.ariiatalk_conversas;