-- ============================================================================
-- GimPsique — Schema Completo do Banco de Dados (Neon PostgreSQL + RLS)
-- Projeto Neon: GimPsique (solitary-math-00488428 | aws-sa-east-1 | PG 18)
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ----------------------------------------------------------------------------
-- Função utilitária de timestamp
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

-- ----------------------------------------------------------------------------
-- 1. Tabela: psicologos
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.psicologos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  auth_user_id text NOT NULL UNIQUE DEFAULT auth.user_id(),
  nome text NOT NULL,
  email text NOT NULL UNIQUE,
  crp text,
  abordagem text,
  telefone text,
  clinica_nome text,
  cidade_uf text,
  valor_sessao_padrao numeric(10,2),
  duracao_sessao_padrao integer DEFAULT 50 CHECK (duracao_sessao_padrao > 0 AND duracao_sessao_padrao <= 480),
  bio_assinatura text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Helper para resolver o psicologo_id a partir do JWT do Neon Auth (SECURITY INVOKER preserva o contexto pg_session_jwt)
CREATE OR REPLACE FUNCTION public.current_psicologo_id()
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public, auth
AS $$
  SELECT p.id
  FROM public.psicologos p
  WHERE p.auth_user_id = auth.user_id()
  LIMIT 1;
$$;

-- ----------------------------------------------------------------------------
-- 2. Tabela: pacientes (Dados Pessoais, Anamnese Psicológica e Rotina)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.pacientes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  psicologo_id uuid NOT NULL DEFAULT public.current_psicologo_id() REFERENCES public.psicologos(id) ON DELETE CASCADE,
  nome text NOT NULL,
  status text NOT NULL DEFAULT 'ativo' CHECK (status IN ('ativo', 'pausa', 'alta', 'inativo')),
  data_nascimento date,
  genero text,
  cpf text,
  estado_civil text,
  profissao text,
  telefone text,
  whatsapp text,
  email text,
  contato_emergencia_nome text,
  contato_emergencia_telefone text,
  contato_emergencia_parentesco text,
  responsavel_legal text,
  valor_sessao numeric(10,2),
  modalidade_preferida text DEFAULT 'online' CHECK (modalidade_preferida IN ('presencial', 'online', 'hibrido')),
  data_inicio_tratamento date,
  queixa_principal text,
  demanda_inicial text,
  objetivos_terapeuticos text[] NOT NULL DEFAULT '{}',
  objetivo_texto text,
  historico_clinico text,
  historico_familiar text,
  acompanhamento_psiquiatrico boolean NOT NULL DEFAULT false,
  psiquiatra_contato text,
  medicamentos text,
  hipotese_diagnostica text,
  nivel_risco text NOT NULL DEFAULT 'baixo' CHECK (nivel_risco IN ('baixo', 'moderado', 'alto')),
  alertas_clinicos text,
  qualidade_sono text,
  horario_acorda text,
  horario_dorme text,
  rede_apoio text,
  atividade_fisica boolean NOT NULL DEFAULT false,
  atividade_fisica_descricao text,
  habitos_lazer text,
  observacoes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- ----------------------------------------------------------------------------
-- 3. Tabela: sessoes (Agenda, Prontuário CFP, Evolução Emocional e Pagamento)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.sessoes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  psicologo_id uuid NOT NULL DEFAULT public.current_psicologo_id() REFERENCES public.psicologos(id) ON DELETE CASCADE,
  paciente_id uuid NOT NULL REFERENCES public.pacientes(id) ON DELETE CASCADE,
  data_hora timestamptz NOT NULL,
  duracao_minutos integer NOT NULL DEFAULT 50 CHECK (duracao_minutos > 0 AND duracao_minutos <= 480),
  modalidade text NOT NULL DEFAULT 'online' CHECK (modalidade IN ('presencial', 'online')),
  link_teleconsulta text,
  status text NOT NULL DEFAULT 'agendada' CHECK (status IN ('agendada', 'realizada', 'falta', 'falta_justificada', 'remarcada', 'cancelada')),
  humor_escala integer CHECK (humor_escala IS NULL OR (humor_escala >= 1 AND humor_escala <= 10)),
  ansiedade_escala integer CHECK (ansiedade_escala IS NULL OR (ansiedade_escala >= 1 AND ansiedade_escala <= 10)),
  emocoes text[] NOT NULL DEFAULT '{}',
  temas_abordados text,
  evolucao_prontuario text,
  anotacoes_privadas text,
  plano_acao_casa text,
  proxima_sessao timestamptz,
  valor numeric(10,2),
  cobrar_falta boolean NOT NULL DEFAULT false,
  status_pagamento text NOT NULL DEFAULT 'pendente' CHECK (status_pagamento IN ('pago', 'pendente', 'isento', 'pacote')),
  forma_pagamento text CHECK (forma_pagamento IS NULL OR forma_pagamento IN ('pix', 'cartao_credito', 'cartao_debito', 'dinheiro', 'transferencia', 'convenio')),
  data_pagamento date,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- ----------------------------------------------------------------------------
-- 4. Tabela: documentos_clinicos (Planos Terapêuticos, IA e Documentos CFP)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.documentos_clinicos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  psicologo_id uuid NOT NULL DEFAULT public.current_psicologo_id() REFERENCES public.psicologos(id) ON DELETE CASCADE,
  paciente_id uuid NOT NULL REFERENCES public.pacientes(id) ON DELETE CASCADE,
  tipo text NOT NULL CHECK (tipo IN ('plano_terapeutico', 'atividade_terapeutica', 'declaracao_comparecimento', 'atestado_psicologico', 'relatorio_psicologico', 'resumo_evolutivo')),
  titulo text NOT NULL,
  conteudo jsonb NOT NULL,
  gerado_por_ia boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- ----------------------------------------------------------------------------
-- 5. Tabela: transacoes_financeiras (Fluxo de Caixa do Consultório)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.transacoes_financeiras (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  psicologo_id uuid NOT NULL DEFAULT public.current_psicologo_id() REFERENCES public.psicologos(id) ON DELETE CASCADE,
  paciente_id uuid REFERENCES public.pacientes(id) ON DELETE SET NULL,
  sessao_id uuid UNIQUE REFERENCES public.sessoes(id) ON DELETE SET NULL,
  tipo text NOT NULL CHECK (tipo IN ('receita', 'despesa')),
  categoria text NOT NULL,
  descricao text NOT NULL,
  valor numeric(10,2) NOT NULL CHECK (valor >= 0),
  status text NOT NULL DEFAULT 'pendente' CHECK (status IN ('pago', 'pendente', 'atrasado', 'cancelado')),
  forma_pagamento text CHECK (forma_pagamento IS NULL OR forma_pagamento IN ('pix', 'cartao_credito', 'cartao_debito', 'dinheiro', 'transferencia', 'convenio', 'boleto')),
  data_vencimento date NOT NULL,
  data_pagamento date,
  observacoes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- ----------------------------------------------------------------------------
-- Índices de Performance
-- ----------------------------------------------------------------------------
CREATE INDEX IF NOT EXISTS idx_psicologos_auth_user_id ON public.psicologos(auth_user_id);
CREATE INDEX IF NOT EXISTS idx_pacientes_psicologo_id ON public.pacientes(psicologo_id);
CREATE INDEX IF NOT EXISTS idx_pacientes_psicologo_status ON public.pacientes(psicologo_id, status);
CREATE INDEX IF NOT EXISTS idx_sessoes_psicologo_data ON public.sessoes(psicologo_id, data_hora DESC);
CREATE INDEX IF NOT EXISTS idx_sessoes_paciente_data ON public.sessoes(paciente_id, data_hora DESC);
CREATE INDEX IF NOT EXISTS idx_documentos_paciente_created ON public.documentos_clinicos(paciente_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_documentos_psicologo_id ON public.documentos_clinicos(psicologo_id);
CREATE INDEX IF NOT EXISTS idx_transacoes_psicologo_vencimento ON public.transacoes_financeiras(psicologo_id, data_vencimento DESC);
CREATE INDEX IF NOT EXISTS idx_transacoes_paciente_id ON public.transacoes_financeiras(paciente_id);

-- ----------------------------------------------------------------------------
-- Triggers de updated_at
-- ----------------------------------------------------------------------------
DROP TRIGGER IF EXISTS trg_psicologos_updated_at ON public.psicologos;
CREATE TRIGGER trg_psicologos_updated_at BEFORE UPDATE ON public.psicologos FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_pacientes_updated_at ON public.pacientes;
CREATE TRIGGER trg_pacientes_updated_at BEFORE UPDATE ON public.pacientes FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_sessoes_updated_at ON public.sessoes;
CREATE TRIGGER trg_sessoes_updated_at BEFORE UPDATE ON public.sessoes FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_documentos_updated_at ON public.documentos_clinicos;
CREATE TRIGGER trg_documentos_updated_at BEFORE UPDATE ON public.documentos_clinicos FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_transacoes_updated_at ON public.transacoes_financeiras;
CREATE TRIGGER trg_transacoes_updated_at BEFORE UPDATE ON public.transacoes_financeiras FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ----------------------------------------------------------------------------
-- Permissões e Row Level Security (RLS)
-- ----------------------------------------------------------------------------
REVOKE ALL ON TABLE public.psicologos, public.pacientes, public.sessoes, public.documentos_clinicos, public.transacoes_financeiras FROM anonymous;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.psicologos, public.pacientes, public.sessoes, public.documentos_clinicos, public.transacoes_financeiras TO authenticated;

REVOKE EXECUTE ON FUNCTION public.current_psicologo_id() FROM anonymous;
GRANT EXECUTE ON FUNCTION public.current_psicologo_id() TO authenticated;

ALTER TABLE public.psicologos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pacientes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sessoes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.documentos_clinicos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.transacoes_financeiras ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "psicologos_own_record" ON public.psicologos;
CREATE POLICY "psicologos_own_record"
  ON public.psicologos
  FOR ALL
  TO authenticated
  USING (auth_user_id = auth.user_id())
  WITH CHECK (auth_user_id = auth.user_id());

DROP POLICY IF EXISTS "pacientes_psicologo_policy" ON public.pacientes;
CREATE POLICY "pacientes_psicologo_policy"
  ON public.pacientes
  FOR ALL
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.psicologos p
      WHERE p.id = psicologo_id
        AND p.auth_user_id = auth.user_id()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.psicologos p
      WHERE p.id = psicologo_id
        AND p.auth_user_id = auth.user_id()
    )
  );

DROP POLICY IF EXISTS "sessoes_psicologo_policy" ON public.sessoes;
CREATE POLICY "sessoes_psicologo_policy"
  ON public.sessoes
  FOR ALL
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.psicologos p
      WHERE p.id = psicologo_id
        AND p.auth_user_id = auth.user_id()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.psicologos p
      WHERE p.id = psicologo_id
        AND p.auth_user_id = auth.user_id()
    )
    AND EXISTS (
      SELECT 1 FROM public.pacientes pac
      WHERE pac.id = paciente_id
        AND pac.psicologo_id = sessoes.psicologo_id
    )
  );

DROP POLICY IF EXISTS "documentos_psicologo_policy" ON public.documentos_clinicos;
CREATE POLICY "documentos_psicologo_policy"
  ON public.documentos_clinicos
  FOR ALL
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.psicologos p
      WHERE p.id = psicologo_id
        AND p.auth_user_id = auth.user_id()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.psicologos p
      WHERE p.id = psicologo_id
        AND p.auth_user_id = auth.user_id()
    )
    AND EXISTS (
      SELECT 1 FROM public.pacientes pac
      WHERE pac.id = paciente_id
        AND pac.psicologo_id = documentos_clinicos.psicologo_id
    )
  );

DROP POLICY IF EXISTS "transacoes_psicologo_policy" ON public.transacoes_financeiras;
CREATE POLICY "transacoes_psicologo_policy"
  ON public.transacoes_financeiras
  FOR ALL
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.psicologos p
      WHERE p.id = psicologo_id
        AND p.auth_user_id = auth.user_id()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.psicologos p
      WHERE p.id = psicologo_id
        AND p.auth_user_id = auth.user_id()
    )
    AND (
      paciente_id IS NULL
      OR EXISTS (
        SELECT 1 FROM public.pacientes pac
        WHERE pac.id = paciente_id
          AND pac.psicologo_id = transacoes_financeiras.psicologo_id
      )
    )
    AND (
      sessao_id IS NULL
      OR EXISTS (
        SELECT 1 FROM public.sessoes s
        WHERE s.id = sessao_id
          AND s.psicologo_id = transacoes_financeiras.psicologo_id
      )
    )
  );


-- ----------------------------------------------------------------------------
-- 6. Administração Master (Super Admin exclusivo + Colaboradores + Auditoria)
-- ----------------------------------------------------------------------------
ALTER TABLE public.psicologos
  ADD COLUMN IF NOT EXISTS role text NOT NULL DEFAULT 'psicologo',
  ADD COLUMN IF NOT EXISTS status_conta text NOT NULL DEFAULT 'pendente',
  ADD COLUMN IF NOT EXISTS permissoes_colaborador jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS aprovado_por uuid REFERENCES public.psicologos(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS aprovado_em timestamptz,
  ADD COLUMN IF NOT EXISTS observacao_admin text;

ALTER TABLE public.psicologos
  ADD CONSTRAINT chk_psicologos_role CHECK (role IN ('super_admin', 'colaborador', 'psicologo')),
  ADD CONSTRAINT chk_psicologos_status_conta CHECK (status_conta IN ('pendente', 'ativo', 'bloqueado')),
  ADD CONSTRAINT chk_only_kevin_super_admin CHECK (role <> 'super_admin' OR lower(email) = 'gimeneskevin@gmail.com');

CREATE OR REPLACE FUNCTION public.protect_psicologos_admin_fields()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF OLD.role = 'super_admin' OR lower(OLD.email) = 'gimeneskevin@gmail.com' THEN
      RAISE EXCEPTION 'A conta do administrador principal (super_admin) não pode ser removida.';
    END IF;
    RETURN OLD;
  END IF;

  IF TG_OP = 'INSERT' THEN
    IF lower(NEW.email) = 'gimeneskevin@gmail.com' THEN
      NEW.role := 'super_admin';
      NEW.status_conta := 'ativo';
      NEW.aprovado_em := COALESCE(NEW.aprovado_em, now());
    ELSIF current_user = 'authenticated' THEN
      NEW.role := 'psicologo';
      NEW.status_conta := 'pendente';
      NEW.permissoes_colaborador := '{}'::jsonb;
      NEW.aprovado_por := NULL;
      NEW.aprovado_em := NULL;
      NEW.observacao_admin := NULL;
    END IF;
    RETURN NEW;
  END IF;

  IF TG_OP = 'UPDATE' THEN
    IF OLD.role = 'super_admin' OR lower(OLD.email) = 'gimeneskevin@gmail.com' THEN
      NEW.role := 'super_admin';
      NEW.status_conta := 'ativo';
      NEW.email := OLD.email;
    END IF;
    IF current_user = 'authenticated' THEN
      NEW.role := OLD.role;
      NEW.status_conta := OLD.status_conta;
      NEW.permissoes_colaborador := OLD.permissoes_colaborador;
      NEW.aprovado_por := OLD.aprovado_por;
      NEW.aprovado_em := OLD.aprovado_em;
      NEW.observacao_admin := OLD.observacao_admin;
      NEW.email := OLD.email;
      NEW.auth_user_id := OLD.auth_user_id;
    END IF;
    RETURN NEW;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_protect_psicologos_admin_fields ON public.psicologos;
CREATE TRIGGER trg_protect_psicologos_admin_fields
  BEFORE INSERT OR UPDATE OR DELETE ON public.psicologos
  FOR EACH ROW
  EXECUTE FUNCTION public.protect_psicologos_admin_fields();

REVOKE DELETE ON public.psicologos FROM authenticated;

CREATE TABLE IF NOT EXISTS public.admin_audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_psicologo_id uuid REFERENCES public.psicologos(id) ON DELETE SET NULL,
  actor_email text NOT NULL,
  actor_role text NOT NULL,
  acao text NOT NULL,
  alvo_psicologo_id uuid,
  alvo_email text,
  detalhes jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.admin_audit_logs ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.admin_audit_logs FROM PUBLIC, anonymous, authenticated;
CREATE INDEX IF NOT EXISTS idx_admin_audit_logs_created_at ON public.admin_audit_logs (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_psicologos_role_status ON public.psicologos (role, status_conta);

-- ----------------------------------------------------------------------------
-- 7. Financeiro SaaS & Assinaturas (Exclusivo Super Admin — Kevin Gimenes)
-- ----------------------------------------------------------------------------
ALTER TABLE public.psicologos
  ADD COLUMN IF NOT EXISTS plano_nome text NOT NULL DEFAULT 'Profissional',
  ADD COLUMN IF NOT EXISTS valor_mensalidade numeric(10,2) NOT NULL DEFAULT 97.00,
  ADD COLUMN IF NOT EXISTS dia_vencimento integer NOT NULL DEFAULT 10,
  ADD COLUMN IF NOT EXISTS status_assinatura text NOT NULL DEFAULT 'trial',
  ADD COLUMN IF NOT EXISTS trial_ate date;

CREATE TABLE IF NOT EXISTS public.cobrancas_assinatura (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  psicologo_id uuid NOT NULL REFERENCES public.psicologos(id) ON DELETE CASCADE,
  competencia text NOT NULL CHECK (competencia ~ '^\d{4}-\d{2}$'),
  descricao text NOT NULL,
  valor numeric(10,2) NOT NULL CHECK (valor >= 0),
  data_vencimento date NOT NULL,
  data_pagamento date,
  status text NOT NULL DEFAULT 'pendente' CHECK (status IN ('pendente', 'pago', 'atrasado', 'isento', 'cancelado')),
  forma_pagamento text CHECK (forma_pagamento IS NULL OR forma_pagamento IN ('pix', 'cartao_credito', 'cartao_debito', 'boleto', 'transferencia', 'dinheiro')),
  numero_recibo text UNIQUE,
  observacoes text,
  criado_por uuid REFERENCES public.psicologos(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.cobrancas_assinatura ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.cobrancas_assinatura FROM PUBLIC, anonymous, authenticated;
CREATE INDEX IF NOT EXISTS idx_cobrancas_assinatura_comp ON public.cobrancas_assinatura (competencia DESC, data_vencimento DESC);
CREATE INDEX IF NOT EXISTS idx_cobrancas_assinatura_psicologo ON public.cobrancas_assinatura (psicologo_id, competencia DESC);

-- ----------------------------------------------------------------------------
-- 8. Controle de Limite Mensal e Histórico do Assistente Clínico com IA
-- ----------------------------------------------------------------------------
ALTER TABLE public.psicologos
  ADD COLUMN IF NOT EXISTS ia_limite_mensal integer NOT NULL DEFAULT 30
    CHECK (ia_limite_mensal >= 0 AND ia_limite_mensal <= 10000);

CREATE TABLE IF NOT EXISTS public.configuracoes_sistema (
  chave text PRIMARY KEY,
  valor_texto text NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO public.configuracoes_sistema (chave, valor_texto)
VALUES ('ia_limite_mensal_padrao', '30')
ON CONFLICT (chave) DO NOTHING;

ALTER TABLE public.configuracoes_sistema ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.configuracoes_sistema FROM PUBLIC, anonymous, authenticated;
GRANT SELECT ON public.configuracoes_sistema TO authenticated;

DROP POLICY IF EXISTS configuracoes_sistema_read_ia_default ON public.configuracoes_sistema;
CREATE POLICY configuracoes_sistema_read_ia_default ON public.configuracoes_sistema
  FOR SELECT TO authenticated
  USING (chave = 'ia_limite_mensal_padrao');

CREATE TABLE IF NOT EXISTS public.ia_uso_mensal (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  psicologo_id uuid NOT NULL REFERENCES public.psicologos(id) ON DELETE CASCADE,
  ano integer NOT NULL CHECK (ano >= 2024 AND ano <= 2100),
  mes integer NOT NULL CHECK (mes >= 1 AND mes <= 12),
  geracoes_usadas integer NOT NULL DEFAULT 0 CHECK (geracoes_usadas >= 0),
  ultima_geracao_em timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (psicologo_id, ano, mes)
);

ALTER TABLE public.ia_uso_mensal ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.ia_uso_mensal FROM PUBLIC, anonymous, authenticated;
GRANT SELECT ON public.ia_uso_mensal TO authenticated;

DROP POLICY IF EXISTS ia_uso_mensal_own_select ON public.ia_uso_mensal;
CREATE POLICY ia_uso_mensal_own_select ON public.ia_uso_mensal
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.psicologos p
      WHERE p.id = ia_uso_mensal.psicologo_id
        AND p.auth_user_id = auth.user_id()
    )
  );

CREATE INDEX IF NOT EXISTS idx_ia_uso_mensal_periodo ON public.ia_uso_mensal (ano DESC, mes DESC);
CREATE INDEX IF NOT EXISTS idx_ia_uso_mensal_psicologo ON public.ia_uso_mensal (psicologo_id, ano DESC, mes DESC);

-- ----------------------------------------------------------------------------
-- 9. Página Pública de Agendamento Online (/agendar/:slug)
-- ----------------------------------------------------------------------------
ALTER TABLE public.psicologos
  ADD COLUMN IF NOT EXISTS agendamento_online_ativo boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS agendamento_slug text;

ALTER TABLE public.psicologos DROP CONSTRAINT IF EXISTS psicologos_agendamento_slug_check;
ALTER TABLE public.psicologos
  ADD CONSTRAINT psicologos_agendamento_slug_check
  CHECK (
    agendamento_slug IS NULL OR (
      agendamento_slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'
      AND char_length(agendamento_slug) BETWEEN 3 AND 60
    )
  );

CREATE UNIQUE INDEX IF NOT EXISTS idx_psicologos_agendamento_slug_unique
  ON public.psicologos (lower(agendamento_slug))
  WHERE agendamento_slug IS NOT NULL;

ALTER TABLE public.pacientes
  ADD COLUMN IF NOT EXISTS origem_agendamento_online boolean NOT NULL DEFAULT false;

ALTER TABLE public.sessoes
  ADD COLUMN IF NOT EXISTS origem_agendamento_online boolean NOT NULL DEFAULT false;

ALTER TABLE public.sessoes DROP CONSTRAINT IF EXISTS sessoes_status_check;
ALTER TABLE public.sessoes
  ADD CONSTRAINT sessoes_status_check
  CHECK (
    status = ANY (ARRAY[
      'aguardando_confirmacao'::text,
      'agendada'::text,
      'confirmada'::text,
      'realizada'::text,
      'falta'::text,
      'falta_justificada'::text,
      'remarcada'::text,
      'cancelada'::text
    ])
  );

CREATE INDEX IF NOT EXISTS idx_sessoes_psicologo_aguardando
  ON public.sessoes (psicologo_id, data_hora)
  WHERE status = 'aguardando_confirmacao';

CREATE TABLE IF NOT EXISTS public.agendamento_publico_tentativas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ip_hash text NOT NULL,
  telefone_hash text,
  psicologo_id uuid REFERENCES public.psicologos(id) ON DELETE CASCADE,
  sucesso boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.agendamento_publico_tentativas ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.agendamento_publico_tentativas FROM PUBLIC, anonymous, authenticated;

CREATE INDEX IF NOT EXISTS idx_agendamento_tentativas_ip
  ON public.agendamento_publico_tentativas (ip_hash, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_agendamento_tentativas_tel
  ON public.agendamento_publico_tentativas (telefone_hash, created_at DESC)
  WHERE telefone_hash IS NOT NULL;

-- ----------------------------------------------------------------------------
-- 10. Lembrete Automático de Sessão por E-mail (24h antes)
-- ----------------------------------------------------------------------------
ALTER TABLE public.psicologos
  ADD COLUMN IF NOT EXISTS lembrete_email_ativo boolean NOT NULL DEFAULT false;

ALTER TABLE public.pacientes
  ADD COLUMN IF NOT EXISTS receber_lembrete_email boolean NOT NULL DEFAULT true;

ALTER TABLE public.sessoes
  ADD COLUMN IF NOT EXISTS lembrete_email_enviado_em timestamptz,
  ADD COLUMN IF NOT EXISTS lembrete_email_para_data_hora timestamptz;

CREATE INDEX IF NOT EXISTS idx_sessoes_lembrete_pendente
  ON public.sessoes (data_hora)
  WHERE status IN ('agendada', 'confirmada') AND lembrete_email_enviado_em IS NULL;

CREATE OR REPLACE FUNCTION public.reset_sessao_lembrete_on_reschedule()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.data_hora IS DISTINCT FROM OLD.data_hora THEN
    NEW.lembrete_email_enviado_em := NULL;
    NEW.lembrete_email_para_data_hora := NULL;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_sessoes_reset_lembrete_reschedule ON public.sessoes;
CREATE TRIGGER trg_sessoes_reset_lembrete_reschedule
  BEFORE UPDATE ON public.sessoes
  FOR EACH ROW
  EXECUTE FUNCTION public.reset_sessao_lembrete_on_reschedule();

-- ----------------------------------------------------------------------------
-- 11. Confirmação de Presença em 1 Clique (/confirmar/:codigo)
-- ----------------------------------------------------------------------------
ALTER TABLE public.sessoes
  ADD COLUMN IF NOT EXISTS confirmacao_token text DEFAULT encode(gen_random_bytes(24), 'hex'),
  ADD COLUMN IF NOT EXISTS confirmacao_paciente_status text,
  ADD COLUMN IF NOT EXISTS confirmacao_paciente_em timestamptz;

UPDATE public.sessoes
SET confirmacao_token = encode(gen_random_bytes(24), 'hex')
WHERE confirmacao_token IS NULL;

ALTER TABLE public.sessoes
  ALTER COLUMN confirmacao_token SET DEFAULT encode(gen_random_bytes(24), 'hex'),
  ALTER COLUMN confirmacao_token SET NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_sessoes_confirmacao_token_unique
  ON public.sessoes (confirmacao_token);

ALTER TABLE public.sessoes DROP CONSTRAINT IF EXISTS sessoes_confirmacao_paciente_status_check;
ALTER TABLE public.sessoes
  ADD CONSTRAINT sessoes_confirmacao_paciente_status_check
  CHECK (
    confirmacao_paciente_status IS NULL
    OR confirmacao_paciente_status IN ('confirmada', 'remarcacao_solicitada')
  );

CREATE INDEX IF NOT EXISTS idx_sessoes_remarcacao_solicitada
  ON public.sessoes (psicologo_id, data_hora)
  WHERE confirmacao_paciente_status = 'remarcacao_solicitada';

CREATE OR REPLACE FUNCTION public.reset_sessao_lembrete_on_reschedule()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.data_hora IS DISTINCT FROM OLD.data_hora THEN
    NEW.lembrete_email_enviado_em := NULL;
    NEW.lembrete_email_para_data_hora := NULL;
    NEW.confirmacao_paciente_status := NULL;
    NEW.confirmacao_paciente_em := NULL;
    NEW.confirmacao_token := encode(gen_random_bytes(24), 'hex');
  END IF;
  RETURN NEW;
END;
$$;

CREATE TABLE IF NOT EXISTS public.confirmacao_presenca_tentativas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ip_hash text NOT NULL,
  token_hash text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.confirmacao_presenca_tentativas ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.confirmacao_presenca_tentativas FROM PUBLIC, anonymous, authenticated;

CREATE INDEX IF NOT EXISTS idx_confirmacao_tentativas_token
  ON public.confirmacao_presenca_tentativas (token_hash, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_confirmacao_tentativas_ip
  ON public.confirmacao_presenca_tentativas (ip_hash, created_at DESC);

-- ----------------------------------------------------------------------------
-- 12. Cobrança Gentil Automática e Assistida (WhatsApp + E-mail)
-- ----------------------------------------------------------------------------
ALTER TABLE public.psicologos
  ADD COLUMN IF NOT EXISTS cobranca_gentil_ativo boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS cobranca_gentil_email_ativo boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS cobranca_gentil_dias_apos_sessao integer NOT NULL DEFAULT 3,
  ADD COLUMN IF NOT EXISTS cobranca_gentil_intervalo_dias integer NOT NULL DEFAULT 7,
  ADD COLUMN IF NOT EXISTS mensagem_cobranca_padrao text;

ALTER TABLE public.psicologos DROP CONSTRAINT IF EXISTS psicologos_cobranca_dias_check;
ALTER TABLE public.psicologos
  ADD CONSTRAINT psicologos_cobranca_dias_check
  CHECK (cobranca_gentil_dias_apos_sessao >= 1 AND cobranca_gentil_dias_apos_sessao <= 90);

ALTER TABLE public.psicologos DROP CONSTRAINT IF EXISTS psicologos_cobranca_intervalo_check;
ALTER TABLE public.psicologos
  ADD CONSTRAINT psicologos_cobranca_intervalo_check
  CHECK (cobranca_gentil_intervalo_dias >= 1 AND cobranca_gentil_intervalo_dias <= 90);

ALTER TABLE public.pacientes
  ADD COLUMN IF NOT EXISTS receber_cobranca_gentil boolean NOT NULL DEFAULT true;

ALTER TABLE public.sessoes
  ADD COLUMN IF NOT EXISTS ultima_cobranca_em timestamptz,
  ADD COLUMN IF NOT EXISTS ultima_cobranca_canal text,
  ADD COLUMN IF NOT EXISTS total_cobrancas_enviadas integer NOT NULL DEFAULT 0;

ALTER TABLE public.sessoes DROP CONSTRAINT IF EXISTS sessoes_ultima_cobranca_canal_check;
ALTER TABLE public.sessoes
  ADD CONSTRAINT sessoes_ultima_cobranca_canal_check
  CHECK (ultima_cobranca_canal IS NULL OR ultima_cobranca_canal IN ('whatsapp', 'email'));

CREATE TABLE IF NOT EXISTS public.cobrancas_lembretes_historico (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  psicologo_id uuid NOT NULL REFERENCES public.psicologos(id) ON DELETE CASCADE,
  paciente_id uuid NOT NULL REFERENCES public.pacientes(id) ON DELETE CASCADE,
  sessao_id uuid NOT NULL REFERENCES public.sessoes(id) ON DELETE CASCADE,
  canal text NOT NULL CHECK (canal IN ('whatsapp', 'email')),
  valor numeric(10,2) NOT NULL CHECK (valor >= 0),
  mensagem_resumo text,
  enviado_em timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.cobrancas_lembretes_historico ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.cobrancas_lembretes_historico FROM PUBLIC, anonymous, authenticated;
GRANT SELECT, INSERT ON public.cobrancas_lembretes_historico TO authenticated;

DROP POLICY IF EXISTS cobrancas_lembretes_own_select ON public.cobrancas_lembretes_historico;
CREATE POLICY cobrancas_lembretes_own_select ON public.cobrancas_lembretes_historico
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.psicologos p
      WHERE p.id = cobrancas_lembretes_historico.psicologo_id
        AND p.auth_user_id = auth.user_id()
    )
  );

DROP POLICY IF EXISTS cobrancas_lembretes_own_insert ON public.cobrancas_lembretes_historico;
CREATE POLICY cobrancas_lembretes_own_insert ON public.cobrancas_lembretes_historico
  FOR INSERT TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.psicologos p
      WHERE p.id = cobrancas_lembretes_historico.psicologo_id
        AND p.auth_user_id = auth.user_id()
    )
  );

CREATE INDEX IF NOT EXISTS idx_cobrancas_lembretes_psicologo
  ON public.cobrancas_lembretes_historico (psicologo_id, enviado_em DESC);
CREATE INDEX IF NOT EXISTS idx_cobrancas_lembretes_paciente
  ON public.cobrancas_lembretes_historico (paciente_id, enviado_em DESC);
CREATE INDEX IF NOT EXISTS idx_cobrancas_lembretes_sessao
  ON public.cobrancas_lembretes_historico (sessao_id, enviado_em DESC);

-- ----------------------------------------------------------------------------
-- 13. Lista de Espera Inteligente
-- ----------------------------------------------------------------------------
ALTER TABLE public.psicologos
  ADD COLUMN IF NOT EXISTS mensagem_lista_espera_padrao text;

CREATE TABLE IF NOT EXISTS public.lista_espera (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  psicologo_id uuid NOT NULL REFERENCES public.psicologos(id) ON DELETE CASCADE,
  paciente_id uuid REFERENCES public.pacientes(id) ON DELETE SET NULL,
  nome text NOT NULL,
  telefone text NOT NULL,
  dias_preferidos integer[] NOT NULL DEFAULT ARRAY[1, 2, 3, 4, 5],
  periodos_preferidos text[] NOT NULL DEFAULT ARRAY['manha', 'tarde', 'noite'],
  preferencia_texto text,
  observacao text,
  ordem integer NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'aguardando'
    CHECK (status IN ('aguardando', 'atendido', 'removido')),
  ultima_oferta_em timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.lista_espera ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.lista_espera FROM PUBLIC, anonymous, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.lista_espera TO authenticated;

DROP POLICY IF EXISTS lista_espera_own_select ON public.lista_espera;
CREATE POLICY lista_espera_own_select ON public.lista_espera
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.psicologos p
      WHERE p.id = lista_espera.psicologo_id
        AND p.auth_user_id = auth.user_id()
    )
  );

DROP POLICY IF EXISTS lista_espera_own_insert ON public.lista_espera;
CREATE POLICY lista_espera_own_insert ON public.lista_espera
  FOR INSERT TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.psicologos p
      WHERE p.id = lista_espera.psicologo_id
        AND p.auth_user_id = auth.user_id()
    )
  );

DROP POLICY IF EXISTS lista_espera_own_update ON public.lista_espera;
CREATE POLICY lista_espera_own_update ON public.lista_espera
  FOR UPDATE TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.psicologos p
      WHERE p.id = lista_espera.psicologo_id
        AND p.auth_user_id = auth.user_id()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.psicologos p
      WHERE p.id = lista_espera.psicologo_id
        AND p.auth_user_id = auth.user_id()
    )
  );

DROP POLICY IF EXISTS lista_espera_own_delete ON public.lista_espera;
CREATE POLICY lista_espera_own_delete ON public.lista_espera
  FOR DELETE TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.psicologos p
      WHERE p.id = lista_espera.psicologo_id
        AND p.auth_user_id = auth.user_id()
    )
  );

CREATE INDEX IF NOT EXISTS idx_lista_espera_psicologo_ordem
  ON public.lista_espera (psicologo_id, status, ordem ASC, created_at ASC);

-- ----------------------------------------------------------------------------
-- 14. Materiais Lúdicos para o Paciente (Mapa Mental e Folha de Exercício)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.materiais_paciente (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  psicologo_id uuid NOT NULL REFERENCES public.psicologos(id) ON DELETE CASCADE,
  paciente_id uuid NOT NULL REFERENCES public.pacientes(id) ON DELETE CASCADE,
  tipo text NOT NULL CHECK (tipo IN ('mapa_mental', 'folha_exercicio')),
  tema text NOT NULL,
  titulo text NOT NULL,
  faixa_etaria text NOT NULL DEFAULT 'adolescente'
    CHECK (faixa_etaria IN ('crianca', 'adolescente', 'adulto')),
  cor_tema text NOT NULL DEFAULT 'azul',
  conteudo jsonb NOT NULL DEFAULT '{}'::jsonb,
  gerado_por_ia boolean NOT NULL DEFAULT false,
  entregue_em timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.materiais_paciente ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.materiais_paciente FROM PUBLIC, anonymous, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.materiais_paciente TO authenticated;

DROP POLICY IF EXISTS materiais_paciente_own_select ON public.materiais_paciente;
CREATE POLICY materiais_paciente_own_select ON public.materiais_paciente
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.psicologos p
      WHERE p.id = materiais_paciente.psicologo_id
        AND p.auth_user_id = auth.user_id()
    )
  );

DROP POLICY IF EXISTS materiais_paciente_own_insert ON public.materiais_paciente;
CREATE POLICY materiais_paciente_own_insert ON public.materiais_paciente
  FOR INSERT TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.psicologos p
      WHERE p.id = materiais_paciente.psicologo_id
        AND p.auth_user_id = auth.user_id()
    )
    AND EXISTS (
      SELECT 1 FROM public.pacientes pac
      WHERE pac.id = materiais_paciente.paciente_id
        AND pac.psicologo_id = materiais_paciente.psicologo_id
    )
  );

DROP POLICY IF EXISTS materiais_paciente_own_update ON public.materiais_paciente;
CREATE POLICY materiais_paciente_own_update ON public.materiais_paciente
  FOR UPDATE TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.psicologos p
      WHERE p.id = materiais_paciente.psicologo_id
        AND p.auth_user_id = auth.user_id()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.psicologos p
      WHERE p.id = materiais_paciente.psicologo_id
        AND p.auth_user_id = auth.user_id()
    )
    AND EXISTS (
      SELECT 1 FROM public.pacientes pac
      WHERE pac.id = materiais_paciente.paciente_id
        AND pac.psicologo_id = materiais_paciente.psicologo_id
    )
  );

DROP POLICY IF EXISTS materiais_paciente_own_delete ON public.materiais_paciente;
CREATE POLICY materiais_paciente_own_delete ON public.materiais_paciente
  FOR DELETE TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.psicologos p
      WHERE p.id = materiais_paciente.psicologo_id
        AND p.auth_user_id = auth.user_id()
    )
  );

CREATE INDEX IF NOT EXISTS idx_materiais_paciente_busca
  ON public.materiais_paciente (psicologo_id, paciente_id, created_at DESC);

-- =============================================================================
-- 15. STATUS DE FALHA NO LEMBRETE POR E-MAIL NA SESSÃO
-- =============================================================================
ALTER TABLE public.sessoes
  ADD COLUMN IF NOT EXISTS lembrete_email_falhou_em TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS lembrete_email_erro TEXT;

-- =============================================================================
-- 16. SUGESTÕES E RECLAMAÇÕES DOS USUÁRIOS (RLS: PSICÓLOGO SÓ INSERE, SÓ ADMIN LÊ)
-- =============================================================================
CREATE TABLE IF NOT EXISTS public.feedbacks_usuarios (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  psicologo_id UUID NOT NULL REFERENCES public.psicologos(id) ON DELETE CASCADE,
  tipo TEXT NOT NULL CHECK (tipo IN ('sugestao', 'reclamacao', 'elogio', 'outro')),
  titulo TEXT NOT NULL,
  mensagem TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'nova' CHECK (status IN ('nova', 'lida', 'resolvida')),
  lida_em TIMESTAMPTZ,
  resolvida_em TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.feedbacks_usuarios ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.feedbacks_usuarios FROM PUBLIC, authenticated;
GRANT INSERT ON public.feedbacks_usuarios TO authenticated;

DROP POLICY IF EXISTS feedbacks_usuarios_own_insert ON public.feedbacks_usuarios;
CREATE POLICY feedbacks_usuarios_own_insert ON public.feedbacks_usuarios
  FOR INSERT TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.psicologos p
      WHERE p.id = feedbacks_usuarios.psicologo_id
        AND p.auth_user_id = auth.user_id()
    )
  );

CREATE INDEX IF NOT EXISTS idx_feedbacks_usuarios_status_created
  ON public.feedbacks_usuarios (status, created_at DESC);

-- =============================================================================
-- 17. LISTA DE INTERESSADOS SEEDMKT (RLS: PSICÓLOGO VÊ/INSERE SÓ O PRÓPRIO, ADMIN LÊ TODOS)
-- =============================================================================
CREATE TABLE IF NOT EXISTS public.seedmkt_interesses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  psicologo_id UUID NOT NULL UNIQUE REFERENCES public.psicologos(id) ON DELETE CASCADE,
  nome TEXT NOT NULL,
  email TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.seedmkt_interesses ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.seedmkt_interesses FROM PUBLIC, authenticated;
GRANT SELECT, INSERT ON public.seedmkt_interesses TO authenticated;

DROP POLICY IF EXISTS seedmkt_interesses_own_select ON public.seedmkt_interesses;
CREATE POLICY seedmkt_interesses_own_select ON public.seedmkt_interesses
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.psicologos p
      WHERE p.id = seedmkt_interesses.psicologo_id
        AND p.auth_user_id = auth.user_id()
    )
  );

DROP POLICY IF EXISTS seedmkt_interesses_own_insert ON public.seedmkt_interesses;
CREATE POLICY seedmkt_interesses_own_insert ON public.seedmkt_interesses
  FOR INSERT TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.psicologos p
      WHERE p.id = seedmkt_interesses.psicologo_id
        AND p.auth_user_id = auth.user_id()
    )
  );

CREATE INDEX IF NOT EXISTS idx_seedmkt_interesses_created
  ON public.seedmkt_interesses (created_at DESC);

-- =============================================================================
-- 18. ACEITE DE TERMOS, VERSÃO E CONFIRMAÇÃO DE E-MAIL POR CÓDIGO (6 DÍGITOS)
-- =============================================================================
ALTER TABLE public.psicologos
  ADD COLUMN IF NOT EXISTS termos_aceitos_em TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS termos_versao TEXT,
  ADD COLUMN IF NOT EXISTS termos_aceitos_ip TEXT,
  ADD COLUMN IF NOT EXISTS termos_aceitos_navegador TEXT,
  ADD COLUMN IF NOT EXISTS email_confirmado BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS email_confirmado_em TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS email_confirmacao_envio_status TEXT;

UPDATE public.psicologos
  SET termos_versao = '2026-12-14'
  WHERE termos_versao IS NULL;

CREATE TABLE IF NOT EXISTS public.codigos_verificacao_email (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT NOT NULL,
  finalidade TEXT NOT NULL CHECK (finalidade IN ('confirmacao_email', 'recuperacao_senha')),
  codigo_hash TEXT NOT NULL,
  tentativas INTEGER NOT NULL DEFAULT 0,
  max_tentativas INTEGER NOT NULL DEFAULT 5,
  expires_at TIMESTAMPTZ NOT NULL,
  usado_em TIMESTAMPTZ,
  solicitado_ip_hash TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.codigos_verificacao_email ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.codigos_verificacao_email FROM PUBLIC, authenticated;

CREATE INDEX IF NOT EXISTS idx_codigos_verif_email_lookup
  ON public.codigos_verificacao_email (email, finalidade, created_at DESC);

CREATE OR REPLACE FUNCTION public.protect_psicologos_email_confirmado()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF lower(NEW.email) = 'gimeneskevin@gmail.com' THEN
      NEW.email_confirmado := true;
      NEW.email_confirmado_em := COALESCE(NEW.email_confirmado_em, now());
      NEW.email_confirmacao_envio_status := COALESCE(NEW.email_confirmacao_envio_status, 'enviado');
    ELSIF current_user = 'authenticated' THEN
      NEW.email_confirmado := false;
      NEW.email_confirmado_em := NULL;
      NEW.email_confirmacao_envio_status := NULL;
    END IF;
    RETURN NEW;
  END IF;

  IF TG_OP = 'UPDATE' THEN
    IF current_user = 'authenticated' THEN
      NEW.email_confirmado := OLD.email_confirmado;
      NEW.email_confirmado_em := OLD.email_confirmado_em;
      NEW.email_confirmacao_envio_status := OLD.email_confirmacao_envio_status;
      NEW.termos_aceitos_ip := OLD.termos_aceitos_ip;
      NEW.termos_aceitos_navegador := OLD.termos_aceitos_navegador;
    END IF;
    RETURN NEW;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_protect_psicologos_email_confirmado ON public.psicologos;
CREATE TRIGGER trg_protect_psicologos_email_confirmado
  BEFORE INSERT OR UPDATE ON public.psicologos
  FOR EACH ROW
  EXECUTE FUNCTION public.protect_psicologos_email_confirmado();

-- ----------------------------------------------------------------------------
-- 19. Cantinho Lúdico — Pedidos de jogos personalizados & Progresso simples
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.jogos_personalizados_pedidos (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  psicologo_id UUID NOT NULL REFERENCES public.psicologos(id) ON DELETE CASCADE,
  nome TEXT NOT NULL,
  email TEXT NOT NULL,
  ideia TEXT NOT NULL CHECK (char_length(trim(ideia)) >= 5),
  status TEXT NOT NULL DEFAULT 'novo' CHECK (status IN ('novo', 'em_contato', 'concluido')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.jogos_personalizados_pedidos ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.jogos_personalizados_pedidos FROM PUBLIC, authenticated;
GRANT SELECT, INSERT ON public.jogos_personalizados_pedidos TO authenticated;

DROP POLICY IF EXISTS jogos_pedidos_own_select ON public.jogos_personalizados_pedidos;
CREATE POLICY jogos_pedidos_own_select ON public.jogos_personalizados_pedidos
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.psicologos p
      WHERE p.id = jogos_personalizados_pedidos.psicologo_id
        AND p.auth_user_id = auth.user_id()
    )
  );

DROP POLICY IF EXISTS jogos_pedidos_own_insert ON public.jogos_personalizados_pedidos;
CREATE POLICY jogos_pedidos_own_insert ON public.jogos_personalizados_pedidos
  FOR INSERT TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.psicologos p
      WHERE p.id = psicologo_id
        AND p.auth_user_id = auth.user_id()
    )
  );

CREATE INDEX IF NOT EXISTS idx_jogos_pedidos_created
  ON public.jogos_personalizados_pedidos (created_at DESC);

CREATE TABLE IF NOT EXISTS public.jogos_progresso (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  psicologo_id UUID NOT NULL REFERENCES public.psicologos(id) ON DELETE CASCADE,
  paciente_id UUID NOT NULL REFERENCES public.pacientes(id) ON DELETE CASCADE,
  jogo_slug TEXT NOT NULL,
  dificuldade TEXT NOT NULL DEFAULT 'facil' CHECK (dificuldade IN ('facil', 'normal')),
  fases_concluidas INTEGER NOT NULL DEFAULT 0 CHECK (fases_concluidas >= 0),
  concluido BOOLEAN NOT NULL DEFAULT false,
  ultimo_acesso_em TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (psicologo_id, paciente_id, jogo_slug)
);

ALTER TABLE public.jogos_progresso ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.jogos_progresso FROM PUBLIC, authenticated;
GRANT SELECT, INSERT, UPDATE ON public.jogos_progresso TO authenticated;

DROP POLICY IF EXISTS jogos_progresso_own_policy ON public.jogos_progresso;
CREATE POLICY jogos_progresso_own_policy ON public.jogos_progresso
  FOR ALL TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.psicologos p
      WHERE p.id = jogos_progresso.psicologo_id
        AND p.auth_user_id = auth.user_id()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.psicologos p
      WHERE p.id = psicologo_id
        AND p.auth_user_id = auth.user_id()
    )
    AND EXISTS (
      SELECT 1 FROM public.pacientes pac
      WHERE pac.id = paciente_id
        AND pac.psicologo_id = jogos_progresso.psicologo_id
    )
  );

CREATE INDEX IF NOT EXISTS idx_jogos_progresso_paciente
  ON public.jogos_progresso (psicologo_id, paciente_id, ultimo_acesso_em DESC);

-- ----------------------------------------------------------------------------
-- 20. Novidades por Versão (Card v1.1+) & Múltiplos Endereços do Consultório
-- ----------------------------------------------------------------------------
ALTER TABLE public.psicologos
  ADD COLUMN IF NOT EXISTS ultima_versao_novidades_vista TEXT;

CREATE TABLE IF NOT EXISTS public.sistema_versoes_novidades (
  versao TEXT PRIMARY KEY,
  titulo TEXT NOT NULL,
  itens JSONB NOT NULL DEFAULT '[]'::jsonb,
  ativa BOOLEAN NOT NULL DEFAULT true,
  publicada_em TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.sistema_versoes_novidades ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.sistema_versoes_novidades FROM PUBLIC, authenticated;
GRANT SELECT ON public.sistema_versoes_novidades TO authenticated;

DROP POLICY IF EXISTS sistema_versoes_novidades_read_active ON public.sistema_versoes_novidades;
CREATE POLICY sistema_versoes_novidades_read_active ON public.sistema_versoes_novidades
  FOR SELECT TO authenticated
  USING (ativa = true);

INSERT INTO public.sistema_versoes_novidades (versao, titulo, itens, ativa, publicada_em)
VALUES (
  '1.1',
  'Novidades da versão 1.1',
  '["Menu lateral recolhível no computador e abertura por gesto de arrastar no celular.","Configurações organizadas em seções recolhíveis para encontrar tudo com mais calma.","Mais de um endereço de consultório, com escolha por sessão presencial e no agendamento.","Cantinho Lúdico com jogos calmos para mostrar na sessão ou mandar o link pra fazer em casa.","E-mail de contato profissional atualizado para contato@gimpsique.com.br."]'::jsonb,
  true,
  NOW()
)
ON CONFLICT (versao) DO NOTHING;

CREATE TABLE IF NOT EXISTS public.consultorio_enderecos (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  psicologo_id UUID NOT NULL REFERENCES public.psicologos(id) ON DELETE CASCADE,
  nome_local TEXT NOT NULL,
  endereco_completo TEXT NOT NULL,
  is_principal BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.consultorio_enderecos ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.consultorio_enderecos FROM PUBLIC, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.consultorio_enderecos TO authenticated;

DROP POLICY IF EXISTS consultorio_enderecos_own_policy ON public.consultorio_enderecos;
CREATE POLICY consultorio_enderecos_own_policy ON public.consultorio_enderecos
  FOR ALL TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.psicologos p
      WHERE p.id = consultorio_enderecos.psicologo_id
        AND p.auth_user_id = auth.user_id()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.psicologos p
      WHERE p.id = psicologo_id
        AND p.auth_user_id = auth.user_id()
    )
  );

CREATE INDEX IF NOT EXISTS idx_consultorio_enderecos_psicologo
  ON public.consultorio_enderecos (psicologo_id, is_principal DESC, created_at ASC);

CREATE UNIQUE INDEX IF NOT EXISTS idx_consultorio_enderecos_unique_principal
  ON public.consultorio_enderecos (psicologo_id)
  WHERE is_principal = true;

ALTER TABLE public.sessoes
  ADD COLUMN IF NOT EXISTS consultorio_endereco_id UUID REFERENCES public.consultorio_enderecos(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_sessoes_consultorio_endereco
  ON public.sessoes (consultorio_endereco_id)
  WHERE consultorio_endereco_id IS NOT NULL;


-- ============================================================================
-- 21. VITRINE DIGITAL — INTERESSES (BUG17)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.vitrine_digital_interesses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  psicologo_id UUID NOT NULL REFERENCES public.psicologos(id) ON DELETE CASCADE,
  nome TEXT NOT NULL,
  email TEXT NOT NULL,
  tipo TEXT NOT NULL CHECK (tipo IN ('site_proprio', 'landing_page', 'sistema_sob_medida')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (psicologo_id, tipo)
);

CREATE INDEX IF NOT EXISTS idx_vitrine_digital_interesses_created_at
  ON public.vitrine_digital_interesses (created_at DESC);

ALTER TABLE public.vitrine_digital_interesses ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS vitrine_digital_interesses_insert_own ON public.vitrine_digital_interesses;
CREATE POLICY vitrine_digital_interesses_insert_own
  ON public.vitrine_digital_interesses
  FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.psicologos p
      WHERE p.id = vitrine_digital_interesses.psicologo_id
        AND p.auth_user_id = auth.user_id()
    )
  );

DROP POLICY IF EXISTS vitrine_digital_interesses_select_own ON public.vitrine_digital_interesses;
CREATE POLICY vitrine_digital_interesses_select_own
  ON public.vitrine_digital_interesses
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.psicologos p
      WHERE p.id = vitrine_digital_interesses.psicologo_id
        AND p.auth_user_id = auth.user_id()
    )
  );

GRANT SELECT, INSERT ON public.vitrine_digital_interesses TO authenticated;


-- ============================================================================
-- 22. TRANCA POR INATIVIDADE, BACKUP FLEXÍVEL E 2FA / SEGURANÇA ADMIN (PROMPT 25)
-- ============================================================================
ALTER TABLE public.psicologos
  ADD COLUMN IF NOT EXISTS tranca_inatividade_minutos INTEGER NOT NULL DEFAULT 15
    CHECK (tranca_inatividade_minutos IN (0, 5, 10, 15, 30)),
  ADD COLUMN IF NOT EXISTS backup_intervalo_dias INTEGER NOT NULL DEFAULT 7
    CHECK (backup_intervalo_dias IN (0, 1, 3, 7, 15, 30)),
  ADD COLUMN IF NOT EXISTS backup_ultimo_manual_em TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS two_factor_ativo BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS two_factor_ja_configurado BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS senha_atualizada_em TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS senha_forte_admin BOOLEAN;

-- Segredo TOTP guardado APENAS no servidor (sem acesso direto via Data API)
CREATE TABLE IF NOT EXISTS public.usuario_2fa (
  psicologo_id UUID PRIMARY KEY REFERENCES public.psicologos(id) ON DELETE CASCADE,
  secret_encrypted TEXT NOT NULL,
  ativo BOOLEAN NOT NULL DEFAULT false,
  ativado_em TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
REVOKE ALL ON public.usuario_2fa FROM PUBLIC, authenticated;

-- Códigos de recuperação de uso único (apenas hash SHA-256)
CREATE TABLE IF NOT EXISTS public.usuario_2fa_codigos_recuperacao (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  psicologo_id UUID NOT NULL REFERENCES public.psicologos(id) ON DELETE CASCADE,
  code_hash TEXT NOT NULL,
  usado_em TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_usuario_2fa_rec_psicologo
  ON public.usuario_2fa_codigos_recuperacao (psicologo_id) WHERE usado_em IS NULL;
REVOKE ALL ON public.usuario_2fa_codigos_recuperacao FROM PUBLIC, authenticated;

-- Sessões verificadas em duas etapas (ligadas a cookie HttpOnly + psicologo_id)
CREATE TABLE IF NOT EXISTS public.sessoes_2fa_verificadas (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  psicologo_id UUID NOT NULL REFERENCES public.psicologos(id) ON DELETE CASCADE,
  session_fingerprint TEXT NOT NULL,
  ip TEXT,
  aparelho TEXT,
  verified_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ NOT NULL,
  UNIQUE (psicologo_id, session_fingerprint)
);
CREATE INDEX IF NOT EXISTS idx_sessoes_2fa_exp
  ON public.sessoes_2fa_verificadas (expires_at);
REVOKE ALL ON public.sessoes_2fa_verificadas FROM PUBLIC, authenticated;

-- Registro de logins e eventos de segurança do Admin (visível só ao dono)
CREATE TABLE IF NOT EXISTS public.admin_login_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  psicologo_id UUID NOT NULL REFERENCES public.psicologos(id) ON DELETE CASCADE,
  evento TEXT NOT NULL CHECK (evento IN ('login_2fa_ok', 'login_2fa_recuperacao', '2fa_ativado', 'reset_emergencia_detectado')),
  ip TEXT,
  aparelho TEXT,
  detalhes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_admin_login_logs_created
  ON public.admin_login_logs (created_at DESC);
REVOKE ALL ON public.admin_login_logs FROM PUBLIC, authenticated;


-- ============================================================================
-- 23. PROMPT 27 — THAMI (MANUAL ÚNICO, LIMITE DIÁRIO, USO MENSAL E AÇÕES)
-- ============================================================================
ALTER TABLE public.psicologos
  ADD COLUMN IF NOT EXISTS thami_limite_diario INTEGER;

ALTER TABLE public.psicologos
  ALTER COLUMN ia_limite_mensal SET DEFAULT 10;

INSERT INTO public.configuracoes_sistema (chave, valor_texto, updated_at)
VALUES ('ia_limite_mensal_padrao', '10', NOW())
ON CONFLICT (chave) DO UPDATE SET valor_texto = '10', updated_at = NOW();

INSERT INTO public.configuracoes_sistema (chave, valor_texto, updated_at)
VALUES ('thami_limite_diario_padrao', '20', NOW())
ON CONFLICT (chave) DO NOTHING;

CREATE TABLE IF NOT EXISTS public.thami_uso_diario (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  psicologo_id UUID NOT NULL REFERENCES public.psicologos(id) ON DELETE CASCADE,
  data_ref DATE NOT NULL,
  mensagens_usadas INTEGER NOT NULL DEFAULT 0,
  ultima_mensagem_em TIMESTAMPTZ,
  UNIQUE (psicologo_id, data_ref)
);

ALTER TABLE public.thami_uso_diario ENABLE ROW LEVEL SECURITY;
REVOKE INSERT, UPDATE, DELETE ON public.thami_uso_diario FROM PUBLIC, authenticated;

CREATE TABLE IF NOT EXISTS public.thami_uso_mensal (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  psicologo_id UUID NOT NULL REFERENCES public.psicologos(id) ON DELETE CASCADE,
  ano INTEGER NOT NULL,
  mes INTEGER NOT NULL,
  mensagens_usadas INTEGER NOT NULL DEFAULT 0,
  ultima_mensagem_em TIMESTAMPTZ,
  UNIQUE (psicologo_id, ano, mes)
);

ALTER TABLE public.thami_uso_mensal ENABLE ROW LEVEL SECURITY;
REVOKE INSERT, UPDATE, DELETE ON public.thami_uso_mensal FROM PUBLIC, authenticated;

CREATE TABLE IF NOT EXISTS public.thami_acoes_log (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  psicologo_id UUID NOT NULL REFERENCES public.psicologos(id) ON DELETE CASCADE,
  tipo_acao TEXT NOT NULL,
  entidade_id UUID,
  resumo TEXT NOT NULL,
  detalhes JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_thami_acoes_log_psicologo
  ON public.thami_acoes_log (psicologo_id, created_at DESC);

ALTER TABLE public.thami_acoes_log ENABLE ROW LEVEL SECURITY;
REVOKE INSERT, UPDATE, DELETE ON public.thami_acoes_log FROM PUBLIC, authenticated;

CREATE TABLE IF NOT EXISTS public.thami_acoes_pendentes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  psicologo_id UUID NOT NULL REFERENCES public.psicologos(id) ON DELETE CASCADE,
  tipo_acao TEXT NOT NULL,
  payload JSONB NOT NULL,
  resumo_confirmacao TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pendente' CHECK (status IN ('pendente','confirmada','cancelada','expirada')),
  expires_at TIMESTAMPTZ NOT NULL DEFAULT (NOW() + INTERVAL '15 minutes'),
  executada_em TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_thami_acoes_pendentes_psicologo
  ON public.thami_acoes_pendentes (psicologo_id, status, expires_at DESC);

ALTER TABLE public.thami_acoes_pendentes ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.thami_acoes_pendentes FROM PUBLIC, authenticated;
