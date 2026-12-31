-- Preferências de visualização (expandir/encolher blocos) salvas por psicólogo.
-- Padrão {} = telas limpas por padrão, mantendo escolha após sair e entrar novamente.
-- Usa as políticas de RLS já existentes da tabela public.psicologos (cada profissional só altera a própria conta).

ALTER TABLE public.psicologos
  ADD COLUMN IF NOT EXISTS preferencias_visualizacao jsonb NOT NULL DEFAULT '{}'::jsonb;
