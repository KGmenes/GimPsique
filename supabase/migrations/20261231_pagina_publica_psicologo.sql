-- Prompt 38: Página pública opt-in do psicólogo (gimpsique.com.br/nome-dele)
-- 1) Colunas opt-in na tabela public.psicologos + campos de moderação do admin
-- 2) Índice único case-insensitive para pagina_publica_slug (sem quebrar slugs existentes)
-- 3) Função SECURITY DEFINER para reservar slug único com sufixo numérico automático
-- 4) Blindagem dos campos de bloqueio admin nos triggers de privilégio

ALTER TABLE public.psicologos
  ADD COLUMN IF NOT EXISTS pagina_publica_ativa boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS pagina_publica_slug text,
  ADD COLUMN IF NOT EXISTS pagina_publica_bio text,
  ADD COLUMN IF NOT EXISTS pagina_publica_especialidades text[] NOT NULL DEFAULT '{}'::text[],
  ADD COLUMN IF NOT EXISTS pagina_publica_mostrar_abordagem boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS pagina_publica_cidade text,
  ADD COLUMN IF NOT EXISTS pagina_publica_atendimento_online boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS pagina_publica_atendimento_presencial boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS pagina_publica_mostrar_endereco_consultorio boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS pagina_publica_endereco_consultorio_id uuid REFERENCES public.consultorio_enderecos(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS pagina_publica_bloqueada_admin boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS pagina_publica_bloqueio_motivo text,
  ADD COLUMN IF NOT EXISTS pagina_publica_bloqueada_em timestamptz;

CREATE UNIQUE INDEX IF NOT EXISTS idx_psicologos_pagina_publica_slug_unique
  ON public.psicologos (lower(pagina_publica_slug))
  WHERE pagina_publica_slug IS NOT NULL AND btrim(pagina_publica_slug) <> '';

-- Corrige limite de repetição de regex do Postgres (máximo 255) na validação segura de URLs de imagem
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
  IF length(p_url) BETWEEN 11 AND 1024 AND p_url ~* '^https://[^[:space:]<>"]+$' THEN
    RETURN true;
  END IF;
  IF p_url ~* '^data:image/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$' THEN
    RETURN true;
  END IF;
  RETURN false;
END;
$$;

-- Atualiza trigger de cadastro para impedir definição de bloqueio admin pelo cliente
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

-- Atualiza trigger de update para impedir que usuário comum desbloqueie página suspensa pelo admin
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

-- Função segura (SECURITY DEFINER) para resolver endereço único sem expor dados de outros psicólogos
-- Se o nome já estiver em uso por outro profissional, acrescenta número no final (-2, -3, ...)
CREATE OR REPLACE FUNCTION public.resolver_slug_pagina_publica(p_slug_desejado text)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid text := auth.user_id();
  v_self_id uuid;
  v_base text;
  v_candidate text;
  v_suffix integer := 2;
  v_reserved text[] := ARRAY[
    'agenda', 'pacientes', 'financeiro', 'relatorio-mensal', 'colaboradores',
    'clinica', 'configuracoes', 'cantinho-ludico', 'mundo-da-psicologia',
    'seedmkt', 'vitrine-digital', 'admin', 'login', 'cadastro', 'esqueci-senha',
    'redefinir-senha', 'confirmar-email', 'agendar', 'confirmar', 'convite-clinica',
    'jogos', 'termos', 'privacidade', 'seguranca', 'quem-faz',
    'agenda-para-psicologos', 'receita-saude-psicologos',
    'prontuario-psicologico-online', 'cobranca-pacientes-psicologia',
    'api', 'assets', 'brand', 'videos', 'suporte', 'ajuda', 'planos', 'precos',
    'sobre', 'contato', 'blog', 'app', 'sistema', 'dashboard', 'auth',
    'logout', 'sair', 'entrar', 'criar-conta', 'perfil', 'psicologo',
    'psicologa', 'gimpsique', 'robots.txt', 'sitemap.xml', 'favicon.ico'
  ];
BEGIN
  IF v_uid IS NULL OR btrim(v_uid) = '' THEN
    RAISE EXCEPTION 'Sessão inválida para reservar endereço.';
  END IF;

  SELECT id INTO v_self_id
  FROM public.psicologos
  WHERE auth_user_id::text = v_uid
  LIMIT 1;

  IF v_self_id IS NULL THEN
    RAISE EXCEPTION 'Conta profissional não encontrada.';
  END IF;

  v_base := lower(coalesce(p_slug_desejado, ''));
  v_base := translate(
    v_base,
    'áàâãäéèêëíìîïóòôõöúùûüçñ',
    'aaaaaeeeeiiiiooooouuuucn'
  );
  v_base := regexp_replace(v_base, '[^a-z0-9]+', '-', 'g');
  v_base := regexp_replace(v_base, '^-+|-+$', '', 'g');
  v_base := left(v_base, 54);
  v_base := regexp_replace(v_base, '-+$', '', 'g');

  IF length(v_base) < 3 THEN
    v_base := 'psicologia';
  END IF;

  IF v_base = ANY(v_reserved) THEN
    v_base := left(v_base, 44) || '-psicologia';
  END IF;

  v_candidate := v_base;

  WHILE v_candidate = ANY(v_reserved) OR EXISTS (
    SELECT 1
    FROM public.psicologos p
    WHERE lower(p.pagina_publica_slug) = v_candidate
      AND p.id <> v_self_id
  ) LOOP
    v_candidate := left(v_base, 50) || '-' || v_suffix::text;
    v_suffix := v_suffix + 1;
    IF v_suffix > 9999 THEN
      RAISE EXCEPTION 'Não foi possível gerar um endereço disponível agora.';
    END IF;
  END LOOP;

  RETURN v_candidate;
END;
$$;

REVOKE ALL ON FUNCTION public.resolver_slug_pagina_publica(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.resolver_slug_pagina_publica(text) TO authenticated;
