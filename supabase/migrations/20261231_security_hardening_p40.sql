-- Prompt 40: Blindagem de segurança no banco de dados
-- 1) Ativa RLS nas 4 tabelas sensíveis de 2FA e logs admin (acesso zero pelo navegador)
-- 2) Expande escopos de bloqueio progressivo (2FA, confirmação de e-mail, código de colaborador)
-- 3) Impede escalada de privilégio, manipulação de assinatura/teste/desconto e imagens inseguras via cliente

ALTER TABLE public.usuario_2fa ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.usuario_2fa_codigos_recuperacao ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sessoes_2fa_verificadas ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admin_login_logs ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.auth_login_attempts DROP CONSTRAINT IF EXISTS auth_login_attempts_scope_check;
ALTER TABLE public.auth_login_attempts
  ADD CONSTRAINT auth_login_attempts_scope_check
  CHECK (
    scope = ANY (
      ARRAY[
        'email'::text,
        'ip'::text,
        'reset_email'::text,
        'reset_ip'::text,
        'tfa_user'::text,
        'email_confirm'::text,
        'colab_code'::text
      ]
    )
  );

CREATE OR REPLACE FUNCTION public.gp_is_safe_image_url(p_url text)
RETURNS boolean
LANGUAGE plpgsql
IMMUTABLE
AS $$
BEGIN
  IF p_url IS NULL OR btrim(p_url) = '' THEN
    RETURN true;
  END IF;
  IF length(p_url) > 1800000 THEN
    RETURN false;
  END IF;
  IF p_url ~* '^https://[^[:space:]<>"]{3,1024}$' THEN
    RETURN true;
  END IF;
  IF p_url ~* '^data:image/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$' THEN
    RETURN true;
  END IF;
  RETURN false;
END;
$$;

CREATE OR REPLACE FUNCTION public.gp_psicologos_lock_signup_privileges()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF auth.user_id() IS NOT NULL THEN
    NEW.role := 'psicologo';
    NEW.tipo_acesso := 'psicologo';
    NEW.clinica_id := NULL;
    NEW.clinica_papel := NULL;
    NEW.permissoes_colaborador := NULL;
    NEW.status_conta := 'ativo';
    NEW.status_assinatura := 'trial';
    NEW.plano_nome := 'GimPsique';
    NEW.valor_mensalidade := 49.00;
    NEW.paid_until := NULL;
    NEW.trial_ends_at := NOW() + INTERVAL '14 days';
    NEW.trial_ate := (NOW() + INTERVAL '14 days')::date;
    NEW.desconto_proxima_fatura_percent := 0;
    NEW.desconto_valor_fixo := NULL;
    NEW.desconto_motivo := NULL;
    NEW.desconto_inicio := NULL;
    NEW.desconto_fim := NULL;
    NEW.asaas_customer_id := NULL;
    NEW.asaas_subscription_id := NULL;
    NEW.ia_limite_mensal := NULL;
    NEW.thami_limite_diario := NULL;
    NEW.observacao_admin := NULL;
    NEW.aprovado_em := NULL;
    NEW.two_factor_ativo := false;
    NEW.two_factor_ja_configurado := false;
    NEW.email_confirmado := false;
    NEW.email_confirmado_em := NULL;
  END IF;

  IF NOT public.gp_is_safe_image_url(NEW.logo_url)
     OR NOT public.gp_is_safe_image_url(NEW.foto_url)
     OR NOT public.gp_is_safe_image_url(NEW.assinatura_url) THEN
    RAISE EXCEPTION 'Imagem fora do formato seguro permitido.';
  END IF;

  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.gp_psicologos_lock_privileged_columns()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF auth.user_id() IS NOT NULL THEN
    NEW.role := OLD.role;
    NEW.tipo_acesso := OLD.tipo_acesso;
    NEW.clinica_id := OLD.clinica_id;
    NEW.clinica_papel := OLD.clinica_papel;
    NEW.permissoes_colaborador := OLD.permissoes_colaborador;
    NEW.status_conta := OLD.status_conta;
    NEW.status_assinatura := OLD.status_assinatura;
    NEW.paid_until := OLD.paid_until;
    NEW.trial_ends_at := OLD.trial_ends_at;
    NEW.trial_ate := OLD.trial_ate;
    NEW.valor_mensalidade := OLD.valor_mensalidade;
    NEW.plano_nome := OLD.plano_nome;
    NEW.desconto_proxima_fatura_percent := OLD.desconto_proxima_fatura_percent;
    NEW.desconto_valor_fixo := OLD.desconto_valor_fixo;
    NEW.desconto_motivo := OLD.desconto_motivo;
    NEW.desconto_inicio := OLD.desconto_inicio;
    NEW.desconto_fim := OLD.desconto_fim;
    NEW.asaas_customer_id := OLD.asaas_customer_id;
    NEW.asaas_subscription_id := OLD.asaas_subscription_id;
    NEW.ia_limite_mensal := OLD.ia_limite_mensal;
    NEW.thami_limite_diario := OLD.thami_limite_diario;
    NEW.email_confirmado := OLD.email_confirmado;
    NEW.email_confirmado_em := OLD.email_confirmado_em;
    NEW.two_factor_ativo := OLD.two_factor_ativo;
    NEW.two_factor_ja_configurado := OLD.two_factor_ja_configurado;
    NEW.observacao_admin := OLD.observacao_admin;
    NEW.aprovado_em := OLD.aprovado_em;
    NEW.ultimo_paciente_seq := OLD.ultimo_paciente_seq;
    NEW.ultimo_colaborador_seq := OLD.ultimo_colaborador_seq;
    NEW.ultimo_afiliado_seq := OLD.ultimo_afiliado_seq;
  END IF;

  IF NOT public.gp_is_safe_image_url(NEW.logo_url)
     OR NOT public.gp_is_safe_image_url(NEW.foto_url)
     OR NOT public.gp_is_safe_image_url(NEW.assinatura_url) THEN
    RAISE EXCEPTION 'Imagem fora do formato seguro permitido.';
  END IF;

  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.gp_clinicas_lock_billing_columns()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF auth.user_id() IS NOT NULL THEN
    IF TG_OP = 'INSERT' THEN
      NEW.desconto_percent := 0;
      NEW.desconto_valor_fixo_acesso := NULL;
      NEW.desconto_motivo := NULL;
      NEW.desconto_inicio := NULL;
      NEW.desconto_fim := NULL;
      NEW.aviso_pagamento_falho_em := NULL;
    ELSE
      NEW.desconto_percent := OLD.desconto_percent;
      NEW.desconto_valor_fixo_acesso := OLD.desconto_valor_fixo_acesso;
      NEW.desconto_motivo := OLD.desconto_motivo;
      NEW.desconto_inicio := OLD.desconto_inicio;
      NEW.desconto_fim := OLD.desconto_fim;
      NEW.aviso_pagamento_falho_em := OLD.aviso_pagamento_falho_em;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.gp_clinica_membros_lock_billing_columns()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF auth.user_id() IS NOT NULL THEN
    IF TG_OP = 'INSERT' THEN
      NEW.valor_acesso_personalizado := NULL;
      NEW.desconto_percent := 0;
      NEW.desconto_motivo := NULL;
      NEW.desconto_inicio := NULL;
      NEW.desconto_fim := NULL;
    ELSE
      NEW.valor_acesso_personalizado := OLD.valor_acesso_personalizado;
      NEW.desconto_percent := OLD.desconto_percent;
      NEW.desconto_motivo := OLD.desconto_motivo;
      NEW.desconto_inicio := OLD.desconto_inicio;
      NEW.desconto_fim := OLD.desconto_fim;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_psicologos_lock_signup_privileges ON public.psicologos;
CREATE TRIGGER trg_psicologos_lock_signup_privileges
  BEFORE INSERT ON public.psicologos
  FOR EACH ROW EXECUTE FUNCTION public.gp_psicologos_lock_signup_privileges();

DROP TRIGGER IF EXISTS trg_psicologos_lock_privileged_columns ON public.psicologos;
CREATE TRIGGER trg_psicologos_lock_privileged_columns
  BEFORE UPDATE ON public.psicologos
  FOR EACH ROW EXECUTE FUNCTION public.gp_psicologos_lock_privileged_columns();

DROP TRIGGER IF EXISTS trg_clinicas_lock_billing_columns ON public.clinicas;
CREATE TRIGGER trg_clinicas_lock_billing_columns
  BEFORE INSERT OR UPDATE ON public.clinicas
  FOR EACH ROW EXECUTE FUNCTION public.gp_clinicas_lock_billing_columns();

DROP TRIGGER IF EXISTS trg_clinica_membros_lock_billing_columns ON public.clinica_membros;
CREATE TRIGGER trg_clinica_membros_lock_billing_columns
  BEFORE INSERT OR UPDATE ON public.clinica_membros
  FOR EACH ROW EXECUTE FUNCTION public.gp_clinica_membros_lock_billing_columns();

NOTIFY pgrst, 'reload schema';
