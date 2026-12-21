-- Prompt 32: Clínica com vários psicólogos (R$ 49/acesso), 1 secretária grátis,
-- agenda compartilhada configurável, cobrança centralizada/compartilhada, descontos
-- exclusivos do admin Kevin, links de redefinição de senha e auditoria completa.
-- Nenhuma política de sigilo/RLS de prontuários, pacientes, sessões ou financeiro é enfraquecida.

BEGIN;

-- 1. Tabela de clínicas
CREATE TABLE IF NOT EXISTS public.clinicas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  nome text NOT NULL,
  dono_psicologo_id uuid NOT NULL UNIQUE REFERENCES public.psicologos(id) ON DELETE CASCADE,
  modo_cobranca text NOT NULL DEFAULT 'centralizada'
    CHECK (modo_cobranca IN ('centralizada', 'compartilhada')),
  proximo_modo_cobranca text NULL
    CHECK (proximo_modo_cobranca IS NULL OR proximo_modo_cobranca IN ('centralizada', 'compartilhada')),
  proximo_modo_vigencia_em timestamptz NULL,
  agenda_compartilhada_nivel_padrao text NOT NULL DEFAULT 'nao_compartilhar'
    CHECK (agenda_compartilhada_nivel_padrao IN ('nao_compartilhar', 'ocupado_livre', 'agenda_completa')),
  desconto_valor_fixo_acesso numeric(10,2) NULL
    CHECK (desconto_valor_fixo_acesso IS NULL OR desconto_valor_fixo_acesso >= 0),
  desconto_percent numeric(5,2) NOT NULL DEFAULT 0
    CHECK (desconto_percent >= 0 AND desconto_percent <= 100),
  desconto_motivo text NULL,
  desconto_inicio date NULL,
  desconto_fim date NULL,
  trial_usado_em timestamptz NULL,
  aviso_pagamento_falho_em timestamptz NULL,
  created_at timestamptz NOT NULL DEFAULT NOW(),
  updated_at timestamptz NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_clinicas_dono ON public.clinicas (dono_psicologo_id);

-- 2. Colunas complementares em public.psicologos (preservando 100% compatibilidade com role e RLS atuais)
ALTER TABLE public.psicologos
  ADD COLUMN IF NOT EXISTS tipo_acesso text NOT NULL DEFAULT 'psicologo'
    CHECK (tipo_acesso IN ('psicologo', 'secretaria')),
  ADD COLUMN IF NOT EXISTS clinica_id uuid NULL REFERENCES public.clinicas(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS clinica_papel text NULL
    CHECK (clinica_papel IS NULL OR clinica_papel IN ('conta_principal', 'psicologo_afiliado', 'secretaria')),
  ADD COLUMN IF NOT EXISTS desconto_valor_fixo numeric(10,2) NULL
    CHECK (desconto_valor_fixo IS NULL OR desconto_valor_fixo >= 0),
  ADD COLUMN IF NOT EXISTS desconto_motivo text NULL,
  ADD COLUMN IF NOT EXISTS desconto_inicio date NULL,
  ADD COLUMN IF NOT EXISTS desconto_fim date NULL;

CREATE INDEX IF NOT EXISTS idx_psicologos_clinica_id ON public.psicologos (clinica_id) WHERE clinica_id IS NOT NULL;

-- 3. Membros da clínica (histórico preservado no desligamento; 1 clínica ativa por profissional; 1 secretária grátis por clínica)
CREATE TABLE IF NOT EXISTS public.clinica_membros (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  clinica_id uuid NOT NULL REFERENCES public.clinicas(id) ON DELETE CASCADE,
  psicologo_id uuid NOT NULL REFERENCES public.psicologos(id) ON DELETE CASCADE,
  papel text NOT NULL CHECK (papel IN ('conta_principal', 'psicologo_afiliado', 'secretaria')),
  status text NOT NULL DEFAULT 'ativo' CHECK (status IN ('ativo', 'pausado', 'desligado')),
  compartilhar_agenda_nivel text NOT NULL DEFAULT 'nao_compartilhar'
    CHECK (compartilhar_agenda_nivel IN ('nao_compartilhar', 'ocupado_livre', 'agenda_completa')),
  valor_acesso_personalizado numeric(10,2) NULL
    CHECK (valor_acesso_personalizado IS NULL OR valor_acesso_personalizado >= 0),
  desconto_percent numeric(5,2) NOT NULL DEFAULT 0
    CHECK (desconto_percent >= 0 AND desconto_percent <= 100),
  desconto_motivo text NULL,
  desconto_inicio date NULL,
  desconto_fim date NULL,
  entra_na_proxima_cobranca boolean NOT NULL DEFAULT TRUE,
  sai_na_proxima_cobranca boolean NOT NULL DEFAULT FALSE,
  adicionado_em timestamptz NOT NULL DEFAULT NOW(),
  desligado_em timestamptz NULL,
  desligado_por_psicologo_id uuid NULL REFERENCES public.psicologos(id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_clinica_membros_clinica ON public.clinica_membros (clinica_id, status);
CREATE INDEX IF NOT EXISTS idx_clinica_membros_psicologo ON public.clinica_membros (psicologo_id, status);

CREATE UNIQUE INDEX IF NOT EXISTS uq_clinica_membros_psicologo_ativo
  ON public.clinica_membros (psicologo_id)
  WHERE status IN ('ativo', 'pausado');

CREATE UNIQUE INDEX IF NOT EXISTS uq_clinica_membros_uma_secretaria_ativa
  ON public.clinica_membros (clinica_id)
  WHERE papel = 'secretaria' AND status IN ('ativo', 'pausado');

-- 4. Convites com token único (hash SHA-256) para cada membro criar seu próprio login e senha
CREATE TABLE IF NOT EXISTS public.clinica_convites (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  clinica_id uuid NOT NULL REFERENCES public.clinicas(id) ON DELETE CASCADE,
  email text NOT NULL,
  nome_sugerido text NOT NULL,
  papel text NOT NULL CHECK (papel IN ('psicologo_afiliado', 'secretaria')),
  token_hash text NOT NULL UNIQUE,
  status text NOT NULL DEFAULT 'pendente'
    CHECK (status IN ('pendente', 'aceito', 'cancelado', 'expirado')),
  convidado_por_psicologo_id uuid NOT NULL REFERENCES public.psicologos(id) ON DELETE CASCADE,
  expires_at timestamptz NOT NULL,
  aceito_em timestamptz NULL,
  aceito_por_psicologo_id uuid NULL REFERENCES public.psicologos(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_clinica_convites_clinica ON public.clinica_convites (clinica_id, status);
CREATE INDEX IF NOT EXISTS idx_clinica_convites_email ON public.clinica_convites (lower(email), status);

-- 5. Auditoria de acessos, permissões, mudanças e desligamentos da clínica
CREATE TABLE IF NOT EXISTS public.clinica_auditoria (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  clinica_id uuid NOT NULL REFERENCES public.clinicas(id) ON DELETE CASCADE,
  ator_psicologo_id uuid NULL REFERENCES public.psicologos(id) ON DELETE SET NULL,
  ator_nome text NOT NULL,
  acao text NOT NULL,
  alvo_psicologo_id uuid NULL REFERENCES public.psicologos(id) ON DELETE SET NULL,
  alvo_nome text NULL,
  detalhes jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_clinica_auditoria_clinica ON public.clinica_auditoria (clinica_id, created_at DESC);

-- 6. Links temporários de uso único para redefinição de senha enviados pelo Admin (hash SHA-256)
CREATE TABLE IF NOT EXISTS public.password_reset_links (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  psicologo_id uuid NOT NULL REFERENCES public.psicologos(id) ON DELETE CASCADE,
  auth_user_id uuid NOT NULL,
  token_hash text NOT NULL UNIQUE,
  solicitado_por_psicologo_id uuid NULL REFERENCES public.psicologos(id) ON DELETE SET NULL,
  expires_at timestamptz NOT NULL,
  usado_em timestamptz NULL,
  created_at timestamptz NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_password_reset_links_psicologo ON public.password_reset_links (psicologo_id, created_at DESC);

-- 7. Proteção por linha (RLS) em TODAS as tabelas novas
ALTER TABLE public.clinicas ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.clinica_membros ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.clinica_convites ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.clinica_auditoria ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.password_reset_links ENABLE ROW LEVEL SECURITY;

-- clinicas: leitura somente para dono ou membro ativo/pausado; escrita somente dono
DROP POLICY IF EXISTS clinicas_select_membros ON public.clinicas;
CREATE POLICY clinicas_select_membros ON public.clinicas
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.psicologos p
      WHERE p.id = clinicas.dono_psicologo_id
        AND p.auth_user_id = auth.user_id()
    )
    OR EXISTS (
      SELECT 1 FROM public.clinica_membros m
      JOIN public.psicologos p ON p.id = m.psicologo_id
      WHERE m.clinica_id = clinicas.id
        AND m.status IN ('ativo', 'pausado')
        AND p.auth_user_id = auth.user_id()
    )
  );

DROP POLICY IF EXISTS clinicas_manage_dono ON public.clinicas;
CREATE POLICY clinicas_manage_dono ON public.clinicas
  FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM public.psicologos p
      WHERE p.id = clinicas.dono_psicologo_id
        AND p.auth_user_id = auth.user_id()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.psicologos p
      WHERE p.id = clinicas.dono_psicologo_id
        AND p.auth_user_id = auth.user_id()
    )
  );

-- clinica_membros: membro vê própria linha; dono da clínica vê membros da clínica
DROP POLICY IF EXISTS clinica_membros_select ON public.clinica_membros;
CREATE POLICY clinica_membros_select ON public.clinica_membros
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.psicologos p
      WHERE p.id = clinica_membros.psicologo_id
        AND p.auth_user_id = auth.user_id()
    )
    OR EXISTS (
      SELECT 1 FROM public.clinicas c
      JOIN public.psicologos p ON p.id = c.dono_psicologo_id
      WHERE c.id = clinica_membros.clinica_id
        AND p.auth_user_id = auth.user_id()
    )
  );

DROP POLICY IF EXISTS clinica_membros_update_self_or_owner ON public.clinica_membros;
CREATE POLICY clinica_membros_update_self_or_owner ON public.clinica_membros
  FOR UPDATE
  USING (
    EXISTS (
      SELECT 1 FROM public.psicologos p
      WHERE p.id = clinica_membros.psicologo_id
        AND p.auth_user_id = auth.user_id()
    )
    OR EXISTS (
      SELECT 1 FROM public.clinicas c
      JOIN public.psicologos p ON p.id = c.dono_psicologo_id
      WHERE c.id = clinica_membros.clinica_id
        AND p.auth_user_id = auth.user_id()
    )
  );

-- clinica_convites: somente dono da clínica
DROP POLICY IF EXISTS clinica_convites_dono ON public.clinica_convites;
CREATE POLICY clinica_convites_dono ON public.clinica_convites
  FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM public.clinicas c
      JOIN public.psicologos p ON p.id = c.dono_psicologo_id
      WHERE c.id = clinica_convites.clinica_id
        AND p.auth_user_id = auth.user_id()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.clinicas c
      JOIN public.psicologos p ON p.id = c.dono_psicologo_id
      WHERE c.id = clinica_convites.clinica_id
        AND p.auth_user_id = auth.user_id()
    )
  );

-- clinica_auditoria: leitura somente dono da clínica
DROP POLICY IF EXISTS clinica_auditoria_dono_select ON public.clinica_auditoria;
CREATE POLICY clinica_auditoria_dono_select ON public.clinica_auditoria
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.clinicas c
      JOIN public.psicologos p ON p.id = c.dono_psicologo_id
      WHERE c.id = clinica_auditoria.clinica_id
        AND p.auth_user_id = auth.user_id()
    )
  );

-- password_reset_links: nenhuma policy pública/autenticada (acesso exclusivamente server-side)

COMMIT;

NOTIFY pgrst, 'reload schema';
