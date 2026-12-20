-- Prompt 33: Mundo da Psicologia (jornalzinho interno com fontes oficiais gratuitas)
-- Tabelas: mundo_fontes, mundo_noticias, mundo_leitura_psicologo

CREATE TABLE IF NOT EXISTS public.mundo_fontes (
  id text PRIMARY KEY,
  nome text NOT NULL,
  site_url text NOT NULL,
  feed_url text NOT NULL UNIQUE,
  formato text NOT NULL CHECK (formato IN ('rss', 'atom')),
  categoria text NOT NULL,
  idioma text NOT NULL DEFAULT 'pt' CHECK (idioma IN ('pt', 'en')),
  pais text NOT NULL DEFAULT 'BR',
  filtro_relevancia boolean NOT NULL DEFAULT false,
  limite_itens integer NOT NULL DEFAULT 15,
  ativa boolean NOT NULL DEFAULT true,
  ultima_checagem_em timestamptz,
  ultimo_sucesso_em timestamptz,
  parou_desde timestamptz,
  ultimo_erro text,
  itens_no_feed integer NOT NULL DEFAULT 0,
  itens_ativos integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT NOW(),
  updated_at timestamptz NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.mundo_noticias (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  fonte_id text NOT NULL REFERENCES public.mundo_fontes(id) ON DELETE CASCADE,
  link_original text NOT NULL UNIQUE,
  titulo text NOT NULL,
  resumo text,
  imagem_url text,
  assunto text NOT NULL,
  idioma text NOT NULL DEFAULT 'pt' CHECK (idioma IN ('pt', 'en')),
  publicado_em timestamptz NOT NULL,
  carga_inicial boolean NOT NULL DEFAULT false,
  status text NOT NULL DEFAULT 'ativa' CHECK (status IN ('ativa', 'retirada_fonte', 'oculta_admin')),
  oculta_motivo text,
  oculta_em timestamptz,
  oculta_por text,
  ultima_vez_vista_em timestamptz NOT NULL DEFAULT NOW(),
  created_at timestamptz NOT NULL DEFAULT NOW(),
  updated_at timestamptz NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_mundo_noticias_ativa_pub
  ON public.mundo_noticias (status, publicado_em DESC);

CREATE INDEX IF NOT EXISTS idx_mundo_noticias_fonte_pub
  ON public.mundo_noticias (fonte_id, publicado_em DESC);

CREATE TABLE IF NOT EXISTS public.mundo_leitura_psicologo (
  psicologo_id uuid PRIMARY KEY REFERENCES public.psicologos(id) ON DELETE CASCADE,
  ultimo_visto_em timestamptz NOT NULL DEFAULT NOW(),
  updated_at timestamptz NOT NULL DEFAULT NOW()
);

ALTER TABLE public.mundo_fontes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mundo_noticias ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mundo_leitura_psicologo ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS mundo_fontes_auth_select ON public.mundo_fontes;
CREATE POLICY mundo_fontes_auth_select
  ON public.mundo_fontes
  FOR SELECT
  USING (auth.user_id() IS NOT NULL);

DROP POLICY IF EXISTS mundo_noticias_auth_select ON public.mundo_noticias;
CREATE POLICY mundo_noticias_auth_select
  ON public.mundo_noticias
  FOR SELECT
  USING (auth.user_id() IS NOT NULL AND status = 'ativa');

DROP POLICY IF EXISTS mundo_leitura_own_select ON public.mundo_leitura_psicologo;
CREATE POLICY mundo_leitura_own_select
  ON public.mundo_leitura_psicologo
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.psicologos p
      WHERE p.id = mundo_leitura_psicologo.psicologo_id
        AND p.auth_user_id = auth.user_id()
    )
  );

DROP POLICY IF EXISTS mundo_leitura_own_insert ON public.mundo_leitura_psicologo;
CREATE POLICY mundo_leitura_own_insert
  ON public.mundo_leitura_psicologo
  FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.psicologos p
      WHERE p.id = mundo_leitura_psicologo.psicologo_id
        AND p.auth_user_id = auth.user_id()
    )
  );

DROP POLICY IF EXISTS mundo_leitura_own_update ON public.mundo_leitura_psicologo;
CREATE POLICY mundo_leitura_own_update
  ON public.mundo_leitura_psicologo
  FOR UPDATE
  USING (
    EXISTS (
      SELECT 1 FROM public.psicologos p
      WHERE p.id = mundo_leitura_psicologo.psicologo_id
        AND p.auth_user_id = auth.user_id()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.psicologos p
      WHERE p.id = mundo_leitura_psicologo.psicologo_id
        AND p.auth_user_id = auth.user_id()
    )
  );

-- Seed das 22 fontes oficiais, gratuitas e provadas ao vivo em 19/12/2026
INSERT INTO public.mundo_fontes
  (id, nome, site_url, feed_url, formato, categoria, idioma, pais, filtro_relevancia, limite_itens)
VALUES
  ('cfp', 'Conselho Federal de Psicologia (CFP)', 'https://site.cfp.org.br', 'https://site.cfp.org.br/feed/', 'rss', 'Conselhos', 'pt', 'BR', false, 10),
  ('crp-mg', 'CRP-MG (Minas Gerais)', 'https://crpmg.org.br', 'https://crpmg.org.br/feed/', 'rss', 'Conselhos', 'pt', 'BR', false, 10),
  ('crp-es', 'CRP-16/ES (Espírito Santo)', 'https://crp16.org.br', 'https://crp16.org.br/feed/', 'rss', 'Conselhos', 'pt', 'BR', false, 10),
  ('crp-ms', 'CRP-14/MS (Mato Grosso do Sul)', 'https://www.crpms.org.br', 'https://www.crpms.org.br/feed/', 'rss', 'Conselhos', 'pt', 'BR', false, 10),
  ('crp-ba', 'CRP-03/BA (Bahia)', 'https://crp03.org.br', 'https://crp03.org.br/feed/', 'rss', 'Conselhos', 'pt', 'BR', false, 9),
  ('usp-sm', 'Jornal da USP — Saúde Mental', 'https://jornal.usp.br', 'https://jornal.usp.br/tag/saude-mental/feed/', 'rss', 'Universidades', 'pt', 'BR', false, 15),
  ('usp-psi', 'Jornal da USP — Psicologia', 'https://jornal.usp.br', 'https://jornal.usp.br/tag/psicologia/feed/', 'rss', 'Universidades', 'pt', 'BR', false, 12),
  ('unesp-psi', 'Jornal da Unesp — Psicologia', 'https://jornal.unesp.br', 'https://jornal.unesp.br/tag/psicologia/feed/', 'rss', 'Universidades', 'pt', 'BR', false, 8),
  ('agencia-brasil', 'Agência Brasil — Saúde', 'https://agenciabrasil.ebc.com.br', 'https://agenciabrasil.ebc.com.br/rss/saude/feed.xml', 'rss', 'Saúde Pública', 'pt', 'BR', true, 10),
  ('fiocruz', 'Agência Fiocruz de Notícias', 'https://agencia.fiocruz.br', 'https://agencia.fiocruz.br/rss.xml', 'rss', 'Saúde Pública', 'pt', 'BR', true, 10),
  ('scielo-pcp', 'SciELO — Psicologia: Ciência e Profissão', 'https://www.scielo.br/j/pcp/', 'https://www.scielo.br/journal/pcp/feed/', 'atom', 'Pesquisa', 'pt', 'BR', false, 8),
  ('scielo-estpsi', 'SciELO — Estudos de Psicologia (Campinas)', 'https://www.scielo.br/j/estpsi/', 'https://www.scielo.br/journal/estpsi/feed/', 'atom', 'Pesquisa', 'pt', 'BR', false, 6),
  ('scielo-prc', 'SciELO — Psicologia: Reflexão e Crítica', 'https://www.scielo.br/j/prc/', 'https://www.scielo.br/journal/prc/feed/', 'atom', 'Pesquisa', 'pt', 'BR', false, 6),
  ('scielo-ptp', 'SciELO — Psicologia: Teoria e Pesquisa', 'https://www.scielo.br/j/ptp/', 'https://www.scielo.br/journal/ptp/feed/', 'atom', 'Pesquisa', 'pt', 'BR', false, 6),
  ('scielo-psoc', 'SciELO — Psicologia & Sociedade', 'https://www.scielo.br/j/psoc/', 'https://www.scielo.br/journal/psoc/feed/', 'atom', 'Pesquisa', 'pt', 'BR', false, 6),
  ('scielo-pusp', 'SciELO — Psicologia USP', 'https://www.scielo.br/j/pusp/', 'https://www.scielo.br/journal/pusp/feed/', 'atom', 'Pesquisa', 'pt', 'BR', false, 6),
  ('scielo-paideia', 'SciELO — Paidéia (USP-RP)', 'https://www.scielo.br/j/paideia/', 'https://www.scielo.br/journal/paideia/feed/', 'atom', 'Pesquisa', 'pt', 'BR', false, 6),
  ('scielo-pe', 'SciELO — Psicologia em Estudo', 'https://www.scielo.br/j/pe/', 'https://www.scielo.br/journal/pe/feed/', 'atom', 'Pesquisa', 'pt', 'BR', false, 6),
  ('scielo-agora', 'SciELO — Ágora (Psicanálise)', 'https://www.scielo.br/j/agora/', 'https://www.scielo.br/journal/agora/feed/', 'atom', 'Pesquisa', 'pt', 'BR', false, 5),
  ('apa-press', 'APA — Press Releases', 'https://www.apa.org', 'https://www.apa.org/news/press/releases/press-release-rss.xml', 'rss', 'Internacional', 'en', 'US', false, 10),
  ('apa-monitor', 'APA — Monitor on Psychology', 'https://www.apa.org/monitor', 'https://www.apa.org/monitor/monitor-rss.xml', 'rss', 'Internacional', 'en', 'US', false, 8),
  ('apa-psycport', 'APA — PsycPORT Newswire', 'https://www.apa.org/news/psycport', 'https://www.apa.org/news/psycport/psycport-rss.xml', 'rss', 'Internacional', 'en', 'US', false, 5)
ON CONFLICT (id) DO NOTHING;

-- Chave de controle da última sincronização automática (evita excesso de requisições)
INSERT INTO public.configuracoes_sistema (chave, valor_texto)
VALUES ('mundo_psicologia_carga_inicial_concluida', '0')
ON CONFLICT (chave) DO NOTHING;
