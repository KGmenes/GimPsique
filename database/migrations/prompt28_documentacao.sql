-- Prompt 28: Controle de leitura da documentação interna por administrador/colaborador autorizado
-- Nenhuma informação sensível nem conteúdo da documentação fica nesta tabela.

CREATE TABLE IF NOT EXISTS public.documentacao_leitura_admin (
  psicologo_id uuid PRIMARY KEY REFERENCES public.psicologos(id) ON DELETE CASCADE,
  ultima_versao_lida text NOT NULL,
  lida_em timestamptz NOT NULL DEFAULT NOW()
);

ALTER TABLE public.documentacao_leitura_admin ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS documentacao_leitura_own_select ON public.documentacao_leitura_admin;
CREATE POLICY documentacao_leitura_own_select
  ON public.documentacao_leitura_admin
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.psicologos p
      WHERE p.id = documentacao_leitura_admin.psicologo_id
        AND p.auth_user_id = auth.user_id()
    )
  );

DROP POLICY IF EXISTS documentacao_leitura_own_insert ON public.documentacao_leitura_admin;
CREATE POLICY documentacao_leitura_own_insert
  ON public.documentacao_leitura_admin
  FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.psicologos p
      WHERE p.id = documentacao_leitura_admin.psicologo_id
        AND p.auth_user_id = auth.user_id()
        AND (p.role = 'super_admin' OR p.role = 'colaborador')
    )
  );

DROP POLICY IF EXISTS documentacao_leitura_own_update ON public.documentacao_leitura_admin;
CREATE POLICY documentacao_leitura_own_update
  ON public.documentacao_leitura_admin
  FOR UPDATE
  USING (
    EXISTS (
      SELECT 1 FROM public.psicologos p
      WHERE p.id = documentacao_leitura_admin.psicologo_id
        AND p.auth_user_id = auth.user_id()
        AND (p.role = 'super_admin' OR p.role = 'colaborador')
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.psicologos p
      WHERE p.id = documentacao_leitura_admin.psicologo_id
        AND p.auth_user_id = auth.user_id()
        AND (p.role = 'super_admin' OR p.role = 'colaborador')
    )
  );
