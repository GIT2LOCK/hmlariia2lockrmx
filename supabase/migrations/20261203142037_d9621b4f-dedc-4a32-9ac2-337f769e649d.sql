ALTER TABLE public.ariiatalk_mensagens
  ADD COLUMN IF NOT EXISTS anexo_estado text,
  ADD COLUMN IF NOT EXISTS anexo_estado_em timestamptz,
  ADD COLUMN IF NOT EXISTS anexo_hash text,
  ADD COLUMN IF NOT EXISTS anexo_miniatura text;

CREATE INDEX IF NOT EXISTS ariiatalk_mensagens_anexo_hash_idx
  ON public.ariiatalk_mensagens (anexo_hash)
  WHERE anexo_hash IS NOT NULL AND anexo_chave IS NOT NULL;

COMMENT ON COLUMN public.ariiatalk_mensagens.anexo_chave IS 'Path of the file inside the private ariiatalk-attachments bucket';
COMMENT ON COLUMN public.ariiatalk_mensagens.anexo_estado IS 'pendente | importando | guardado | falha | grande';