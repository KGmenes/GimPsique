-- Bug28: Persistência do histórico de conversa da Thami por psicólogo (RLS estrito por dono)
-- Garante que ao fechar e reabrir o chat (ou recarregar) a resposta gravada apareça idêntica,
-- sem misturar contas e sem alterar nomes ou horários.

CREATE TABLE IF NOT EXISTS public.thami_conversas_mensagens (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  psicologo_id uuid NOT NULL REFERENCES public.psicologos(id) ON DELETE CASCADE,
  role text NOT NULL CHECK (role IN ('user', 'assistant')),
  texto text NOT NULL,
  links jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at timestamptz NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_thami_conversas_psicologo_created
  ON public.thami_conversas_mensagens (psicologo_id, created_at DESC);

ALTER TABLE public.thami_conversas_mensagens ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS thami_conversas_mensagens_select_own ON public.thami_conversas_mensagens;
CREATE POLICY thami_conversas_mensagens_select_own
  ON public.thami_conversas_mensagens
  FOR SELECT
  USING (
    psicologo_id IN (
      SELECT id FROM public.psicologos WHERE auth_user_id = (auth.uid())::text
    )
  );

NOTIFY pgrst, 'reload schema';
