CREATE OR REPLACE FUNCTION public.fn_ariiatalk_claim_attachment(_id uuid)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE m public.ariiatalk_mensagens;
BEGIN
  SELECT * INTO m FROM public.ariiatalk_mensagens WHERE id = _id;
  IF NOT FOUND THEN RETURN false; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended(COALESCE(m.anexo_hash, _id::text), 0));
  SELECT * INTO m FROM public.ariiatalk_mensagens WHERE id = _id FOR UPDATE;
  IF m.anexo_estado NOT IN ('pendente','falha','importando') OR m.anexo_estado IS NULL THEN RETURN false; END IF;
  IF m.anexo_estado = 'importando' AND m.anexo_estado_em > now() - interval '2 minutes' THEN RETURN false; END IF;
  IF m.anexo_hash IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.ariiatalk_mensagens o WHERE o.id <> _id AND o.anexo_hash = m.anexo_hash
      AND o.anexo_estado = 'importando' AND o.anexo_estado_em > now() - interval '2 minutes'
  ) THEN RETURN false; END IF;
  UPDATE public.ariiatalk_mensagens SET anexo_estado = 'importando', anexo_estado_em = now() WHERE id = _id;
  RETURN true;
END;
$$;
REVOKE ALL ON FUNCTION public.fn_ariiatalk_claim_attachment(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.fn_ariiatalk_claim_attachment(uuid) TO service_role;