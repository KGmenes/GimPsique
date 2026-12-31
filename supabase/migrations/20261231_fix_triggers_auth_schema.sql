-- Corrige permission denied for schema auth nos triggers de proteção (role authenticated não tem USAGE em auth)
-- Troca IF auth.user_id() IS NOT NULL por IF current_user IN ('authenticated', 'anonymous')

CREATE OR REPLACE FUNCTION public.gp_psicologos_lock_signup_privileges()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF current_user IN ('authenticated', 'anonymous') THEN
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
    NEW.pagina_publica_bloqueada_admin := false;
    NEW.pagina_publica_bloqueio_motivo := NULL;
    NEW.pagina_publica_bloqueada_em := NULL;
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
  IF current_user IN ('authenticated', 'anonymous') THEN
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
    NEW.pagina_publica_bloqueada_admin := OLD.pagina_publica_bloqueada_admin;
    NEW.pagina_publica_bloqueio_motivo := OLD.pagina_publica_bloqueio_motivo;
    NEW.pagina_publica_bloqueada_em := OLD.pagina_publica_bloqueada_em;

    IF COALESCE(OLD.pagina_publica_bloqueada_admin, false) = true THEN
      NEW.pagina_publica_ativa := false;
    END IF;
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
  IF current_user IN ('authenticated', 'anonymous') THEN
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
  IF current_user IN ('authenticated', 'anonymous') THEN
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

NOTIFY pgrst, 'reload schema';
