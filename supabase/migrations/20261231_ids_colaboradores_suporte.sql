-- IDs imutáveis (ADM001, PSI001, PSI001-01, CO001-01, PAC001-01),
-- Colaboradores do psicólogo (com controle de entrada, tempos separados e histórico)
-- e Suporte consentido no Admin.

ALTER TABLE public.psicologos
  ADD COLUMN IF NOT EXISTS codigo_id text,
  ADD COLUMN IF NOT EXISTS ultimo_paciente_seq integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS ultimo_colaborador_seq integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS ultimo_afiliado_seq integer NOT NULL DEFAULT 0;

ALTER TABLE public.pacientes
  ADD COLUMN IF NOT EXISTS codigo_id text;

ALTER TABLE public.clinica_membros
  ADD COLUMN IF NOT EXISTS codigo_vinculo text;

CREATE UNIQUE INDEX IF NOT EXISTS idx_psicologos_codigo_id_unique
  ON public.psicologos (codigo_id) WHERE codigo_id IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_pacientes_codigo_id_unique
  ON public.pacientes (codigo_id) WHERE codigo_id IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_clinica_membros_codigo_vinculo_unique
  ON public.clinica_membros (codigo_vinculo) WHERE codigo_vinculo IS NOT NULL;

CREATE OR REPLACE FUNCTION public.gp_pac_prefix(psi_codigo text)
RETURNS text
LANGUAGE plpgsql
IMMUTABLE
AS $$
BEGIN
  IF psi_codigo IS NULL OR btrim(psi_codigo) = '' THEN
    RETURN 'PAC000';
  END IF;
  IF psi_codigo ~ '^PSI[0-9]+' THEN
    RETURN regexp_replace(psi_codigo, '^PSI', 'PAC');
  END IF;
  RETURN 'PAC' || psi_codigo;
END;
$$;

CREATE OR REPLACE FUNCTION public.gp_colab_prefix(psi_codigo text)
RETURNS text
LANGUAGE plpgsql
IMMUTABLE
AS $$
BEGIN
  IF psi_codigo IS NULL OR btrim(psi_codigo) = '' THEN
    RETURN 'CO000';
  END IF;
  IF psi_codigo ~ '^PSI[0-9]+' THEN
    RETURN regexp_replace(psi_codigo, '^PSI', 'CO');
  END IF;
  RETURN 'CO' || psi_codigo;
END;
$$;

CREATE OR REPLACE FUNCTION public.gp_assign_psicologo_codigo_id()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  v_next integer;
  v_owner_id uuid;
  v_owner_code text;
  v_seq integer;
BEGIN
  IF NEW.codigo_id IS NOT NULL AND btrim(NEW.codigo_id) <> '' THEN
    RETURN NEW;
  END IF;

  PERFORM pg_advisory_xact_lock(hashtext('gp_psicologos_codigo_id_lock'));

  IF NEW.role = 'super_admin' OR lower(coalesce(NEW.email, '')) = 'gimeneskevin@gmail.com' THEN
    SELECT coalesce(max((regexp_match(codigo_id, '^ADM([0-9]+)$'))[1]::integer), 0) + 1
      INTO v_next
      FROM public.psicologos
     WHERE codigo_id ~ '^ADM[0-9]+$';
    NEW.codigo_id := 'ADM' || lpad(v_next::text, 3, '0');
    RETURN NEW;
  END IF;

  IF NEW.clinica_id IS NOT NULL AND NEW.clinica_papel = 'psicologo_afiliado' THEN
    SELECT c.dono_psicologo_id, p.codigo_id
      INTO v_owner_id, v_owner_code
      FROM public.clinicas c
      JOIN public.psicologos p ON p.id = c.dono_psicologo_id
     WHERE c.id = NEW.clinica_id
     LIMIT 1;
    IF v_owner_id IS NOT NULL AND v_owner_code IS NOT NULL THEN
      UPDATE public.psicologos
         SET ultimo_afiliado_seq = ultimo_afiliado_seq + 1
       WHERE id = v_owner_id
      RETURNING ultimo_afiliado_seq INTO v_seq;
      NEW.codigo_id := v_owner_code || '-' || lpad(v_seq::text, 2, '0');
      RETURN NEW;
    END IF;
  END IF;

  IF NEW.clinica_id IS NOT NULL AND (NEW.clinica_papel = 'secretaria' OR NEW.tipo_acesso = 'secretaria') THEN
    SELECT c.dono_psicologo_id, p.codigo_id
      INTO v_owner_id, v_owner_code
      FROM public.clinicas c
      JOIN public.psicologos p ON p.id = c.dono_psicologo_id
     WHERE c.id = NEW.clinica_id
     LIMIT 1;
    IF v_owner_id IS NOT NULL AND v_owner_code IS NOT NULL THEN
      UPDATE public.psicologos
         SET ultimo_colaborador_seq = ultimo_colaborador_seq + 1
       WHERE id = v_owner_id
      RETURNING ultimo_colaborador_seq INTO v_seq;
      NEW.codigo_id := public.gp_colab_prefix(v_owner_code) || '-' || lpad(v_seq::text, 2, '0');
      RETURN NEW;
    END IF;
  END IF;

  SELECT coalesce(max((regexp_match(codigo_id, '^PSI([0-9]+)$'))[1]::integer), 0) + 1
    INTO v_next
    FROM public.psicologos
   WHERE codigo_id ~ '^PSI[0-9]+$';
  NEW.codigo_id := 'PSI' || lpad(v_next::text, 3, '0');
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.gp_keep_psicologo_codigo_id_immutable()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF OLD.codigo_id IS NOT NULL AND btrim(OLD.codigo_id) <> '' AND NEW.codigo_id IS DISTINCT FROM OLD.codigo_id THEN
    NEW.codigo_id := OLD.codigo_id;
  END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.gp_assign_paciente_codigo_id()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  v_psi_code text;
  v_seq integer;
BEGIN
  IF NEW.codigo_id IS NOT NULL AND btrim(NEW.codigo_id) <> '' THEN
    RETURN NEW;
  END IF;

  PERFORM pg_advisory_xact_lock(hashtext('gp_pac_codigo_id:' || NEW.psicologo_id::text));

  UPDATE public.psicologos
     SET ultimo_paciente_seq = ultimo_paciente_seq + 1
   WHERE id = NEW.psicologo_id
  RETURNING codigo_id, ultimo_paciente_seq INTO v_psi_code, v_seq;

  IF v_seq IS NULL THEN
    v_seq := 1;
  END IF;

  NEW.codigo_id := public.gp_pac_prefix(v_psi_code) || '-' || lpad(v_seq::text, 2, '0');
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.gp_keep_paciente_codigo_id_immutable()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF OLD.codigo_id IS NOT NULL AND btrim(OLD.codigo_id) <> '' AND NEW.codigo_id IS DISTINCT FROM OLD.codigo_id THEN
    NEW.codigo_id := OLD.codigo_id;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_psicologos_assign_codigo_id ON public.psicologos;
CREATE TRIGGER trg_psicologos_assign_codigo_id
  BEFORE INSERT ON public.psicologos
  FOR EACH ROW EXECUTE FUNCTION public.gp_assign_psicologo_codigo_id();

DROP TRIGGER IF EXISTS trg_psicologos_immutable_codigo_id ON public.psicologos;
CREATE TRIGGER trg_psicologos_immutable_codigo_id
  BEFORE UPDATE ON public.psicologos
  FOR EACH ROW EXECUTE FUNCTION public.gp_keep_psicologo_codigo_id_immutable();

DROP TRIGGER IF EXISTS trg_pacientes_assign_codigo_id ON public.pacientes;
CREATE TRIGGER trg_pacientes_assign_codigo_id
  BEFORE INSERT ON public.pacientes
  FOR EACH ROW EXECUTE FUNCTION public.gp_assign_paciente_codigo_id();

DROP TRIGGER IF EXISTS trg_pacientes_immutable_codigo_id ON public.pacientes;
CREATE TRIGGER trg_pacientes_immutable_codigo_id
  BEFORE UPDATE ON public.pacientes
  FOR EACH ROW EXECUTE FUNCTION public.gp_keep_paciente_codigo_id_immutable();

CREATE TABLE IF NOT EXISTS public.psicologo_colaboradores (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  psicologo_dono_id uuid NOT NULL REFERENCES public.psicologos(id) ON DELETE CASCADE,
  colaborador_psicologo_id uuid REFERENCES public.psicologos(id) ON DELETE SET NULL,
  codigo_vinculo text NOT NULL UNIQUE,
  convidado_email text NOT NULL,
  convidado_nome text,
  is_suporte_admin boolean NOT NULL DEFAULT false,
  status text NOT NULL DEFAULT 'convite_pendente'
    CHECK (status IN ('convite_pendente', 'ativo', 'pausado', 'removido', 'recusado')),
  perm_agenda boolean NOT NULL DEFAULT true,
  perm_pacientes_cadastro boolean NOT NULL DEFAULT false,
  perm_financeiro boolean NOT NULL DEFAULT false,
  modo_entrada text NOT NULL DEFAULT 'aprovacao_sistema'
    CHECK (modo_entrada IN ('livre_com_aviso', 'codigo_email_celular', 'aprovacao_sistema')),
  liberacao_periodo_minutos integer NOT NULL DEFAULT 120
    CHECK (liberacao_periodo_minutos IN (0, 30, 60, 120, 240, 480, 1440)),
  inatividade_minutos integer NOT NULL DEFAULT 15
    CHECK (inatividade_minutos IN (0, 5, 10, 15, 30, 60)),
  inatividade_alterada_por text,
  inatividade_alterada_em timestamptz,
  acesso_liberado_ate timestamptz,
  acesso_liberado_permanente boolean NOT NULL DEFAULT false,
  convite_aceito_em timestamptz,
  pausado_em timestamptz,
  removido_em timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_psicologo_colaboradores_dono
  ON public.psicologo_colaboradores (psicologo_dono_id, status);
CREATE INDEX IF NOT EXISTS idx_psicologo_colaboradores_colab
  ON public.psicologo_colaboradores (colaborador_psicologo_id, status);
CREATE INDEX IF NOT EXISTS idx_psicologo_colaboradores_email
  ON public.psicologo_colaboradores (lower(convidado_email));

CREATE TABLE IF NOT EXISTS public.colaborador_solicitacoes_entrada (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  vinculo_id uuid NOT NULL REFERENCES public.psicologo_colaboradores(id) ON DELETE CASCADE,
  psicologo_dono_id uuid NOT NULL REFERENCES public.psicologos(id) ON DELETE CASCADE,
  colaborador_psicologo_id uuid NOT NULL REFERENCES public.psicologos(id) ON DELETE CASCADE,
  tipo text NOT NULL CHECK (tipo IN ('aprovacao_sistema', 'codigo_email_celular')),
  status text NOT NULL DEFAULT 'pendente'
    CHECK (status IN ('pendente', 'aprovada', 'recusada', 'expirada')),
  codigo_hash text,
  codigo_tentativas integer NOT NULL DEFAULT 0,
  canal_envio text,
  periodo_minutos_solicitado integer NOT NULL DEFAULT 120,
  motivo text,
  expires_at timestamptz NOT NULL,
  respondido_em timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_colab_solicitacoes_dono
  ON public.colaborador_solicitacoes_entrada (psicologo_dono_id, status, expires_at DESC);
CREATE INDEX IF NOT EXISTS idx_colab_solicitacoes_vinculo
  ON public.colaborador_solicitacoes_entrada (vinculo_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.colaborador_historico (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  vinculo_id uuid REFERENCES public.psicologo_colaboradores(id) ON DELETE SET NULL,
  psicologo_dono_id uuid NOT NULL REFERENCES public.psicologos(id) ON DELETE CASCADE,
  ator_psicologo_id uuid REFERENCES public.psicologos(id) ON DELETE SET NULL,
  ator_nome text NOT NULL,
  ator_codigo_id text,
  acao text NOT NULL,
  resumo text NOT NULL,
  detalhes jsonb NOT NULL DEFAULT '{}'::jsonb,
  lida_pelo_dono boolean NOT NULL DEFAULT false,
  email_enviado boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_colab_historico_dono
  ON public.colaborador_historico (psicologo_dono_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_colab_historico_nao_lida
  ON public.colaborador_historico (psicologo_dono_id, lida_pelo_dono) WHERE lida_pelo_dono = false;

ALTER TABLE public.psicologo_colaboradores ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.colaborador_solicitacoes_entrada ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.colaborador_historico ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS psicologo_colaboradores_select_own ON public.psicologo_colaboradores;
CREATE POLICY psicologo_colaboradores_select_own ON public.psicologo_colaboradores
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.psicologos p
       WHERE (p.id = psicologo_colaboradores.psicologo_dono_id OR p.id = psicologo_colaboradores.colaborador_psicologo_id)
         AND p.auth_user_id = auth.user_id()
    )
  );

DROP POLICY IF EXISTS colaborador_solicitacoes_select_own ON public.colaborador_solicitacoes_entrada;
CREATE POLICY colaborador_solicitacoes_select_own ON public.colaborador_solicitacoes_entrada
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.psicologos p
       WHERE (p.id = colaborador_solicitacoes_entrada.psicologo_dono_id OR p.id = colaborador_solicitacoes_entrada.colaborador_psicologo_id)
         AND p.auth_user_id = auth.user_id()
    )
  );

DROP POLICY IF EXISTS colaborador_historico_select_dono ON public.colaborador_historico;
CREATE POLICY colaborador_historico_select_dono ON public.colaborador_historico
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.psicologos p
       WHERE p.id = colaborador_historico.psicologo_dono_id
         AND p.auth_user_id = auth.user_id()
    )
  );

NOTIFY pgrst, 'reload schema';
