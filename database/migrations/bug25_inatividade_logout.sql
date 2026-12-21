-- Bug25: Deslogar automaticamente por inatividade (obrigatório no admin em 10 min; opcional pro psicólogo)
-- e controle de atividade na sessão 2FA do servidor

ALTER TABLE public.psicologos
  ADD COLUMN IF NOT EXISTS deslogar_inatividade_minutos integer NOT NULL DEFAULT 0;

ALTER TABLE public.sessoes_2fa_verificadas
  ADD COLUMN IF NOT EXISTS ultima_atividade_em timestamptz NOT NULL DEFAULT NOW();

NOTIFY pgrst, 'reload schema';
