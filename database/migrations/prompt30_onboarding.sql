-- Prompt 30: Tutorial do primeiro acesso e avisos gentis para completar o cadastro
-- Progresso salvo exclusivamente por psicólogo (RLS por dono)

CREATE TABLE IF NOT EXISTS public.psicologo_onboarding (
  psicologo_id uuid PRIMARY KEY REFERENCES public.psicologos(id) ON DELETE CASCADE,
  tutorial_status text NOT NULL DEFAULT 'pendente'
    CHECK (tutorial_status IN ('pendente', 'em_andamento', 'pulado', 'concluido')),
  tutorial_passo_atual integer NOT NULL DEFAULT 0 CHECK (tutorial_passo_atual >= 0 AND tutorial_passo_atual <= 20),
  tutorial_concluido_em timestamptz,
  aviso_completo_visto_em timestamptz,
  created_at timestamptz NOT NULL DEFAULT NOW(),
  updated_at timestamptz NOT NULL DEFAULT NOW()
);

ALTER TABLE public.psicologo_onboarding ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS psicologo_onboarding_own_select ON public.psicologo_onboarding;
CREATE POLICY psicologo_onboarding_own_select
  ON public.psicologo_onboarding
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.psicologos p
      WHERE p.id = psicologo_onboarding.psicologo_id
        AND p.auth_user_id = auth.user_id()
    )
  );

DROP POLICY IF EXISTS psicologo_onboarding_own_insert ON public.psicologo_onboarding;
CREATE POLICY psicologo_onboarding_own_insert
  ON public.psicologo_onboarding
  FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.psicologos p
      WHERE p.id = psicologo_onboarding.psicologo_id
        AND p.auth_user_id = auth.user_id()
    )
  );

-- Colunas espelho em public.psicologos para leitura instantânea via AuthContext e resiliência no cache do Data API
ALTER TABLE public.psicologos
  ADD COLUMN IF NOT EXISTS tutorial_status text NOT NULL DEFAULT 'pendente',
  ADD COLUMN IF NOT EXISTS tutorial_passo_atual integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS tutorial_concluido_em timestamptz,
  ADD COLUMN IF NOT EXISTS aviso_completo_visto_em timestamptz;

NOTIFY pgrst, 'reload schema';

DROP POLICY IF EXISTS psicologo_onboarding_own_update ON public.psicologo_onboarding;
CREATE POLICY psicologo_onboarding_own_update
  ON public.psicologo_onboarding
  FOR UPDATE
  USING (
    EXISTS (
      SELECT 1 FROM public.psicologos p
      WHERE p.id = psicologo_onboarding.psicologo_id
        AND p.auth_user_id = auth.user_id()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.psicologos p
      WHERE p.id = psicologo_onboarding.psicologo_id
        AND p.auth_user_id = auth.user_id()
    )
  );

-- Colunas espelho em public.psicologos para leitura instantânea via AuthContext e resiliência no cache do Data API
ALTER TABLE public.psicologos
  ADD COLUMN IF NOT EXISTS tutorial_status text NOT NULL DEFAULT 'pendente',
  ADD COLUMN IF NOT EXISTS tutorial_passo_atual integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS tutorial_concluido_em timestamptz,
  ADD COLUMN IF NOT EXISTS aviso_completo_visto_em timestamptz;

NOTIFY pgrst, 'reload schema';
