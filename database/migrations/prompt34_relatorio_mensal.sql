-- Prompt 34: Relatório do Mês para o psicólogo/psicóloga
-- Registro de leitura e controle de aviso discreto por mês fechado (RLS estrito por dono).
-- Também atualiza o cartão de novidades para a versão 1.10.

CREATE TABLE IF NOT EXISTS public.relatorios_mensais_leitura (
  psicologo_id uuid NOT NULL REFERENCES public.psicologos(id) ON DELETE CASCADE,
  ano integer NOT NULL CHECK (ano >= 2020 AND ano <= 2100),
  mes integer NOT NULL CHECK (mes >= 1 AND mes <= 12),
  visto_em timestamptz NOT NULL DEFAULT NOW(),
  ultima_atualizacao_dados_em timestamptz,
  created_at timestamptz NOT NULL DEFAULT NOW(),
  updated_at timestamptz NOT NULL DEFAULT NOW(),
  PRIMARY KEY (psicologo_id, ano, mes)
);

CREATE INDEX IF NOT EXISTS idx_relatorios_mensais_leitura_psicologo
  ON public.relatorios_mensais_leitura (psicologo_id, ano DESC, mes DESC);

ALTER TABLE public.relatorios_mensais_leitura ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS relatorios_mensais_leitura_own_select ON public.relatorios_mensais_leitura;
CREATE POLICY relatorios_mensais_leitura_own_select
  ON public.relatorios_mensais_leitura
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.psicologos p
      WHERE p.id = relatorios_mensais_leitura.psicologo_id
        AND p.auth_user_id = auth.user_id()
        AND COALESCE(p.tipo_acesso, 'psicologo') = 'psicologo'
    )
  );

DROP POLICY IF EXISTS relatorios_mensais_leitura_own_insert ON public.relatorios_mensais_leitura;
CREATE POLICY relatorios_mensais_leitura_own_insert
  ON public.relatorios_mensais_leitura
  FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.psicologos p
      WHERE p.id = relatorios_mensais_leitura.psicologo_id
        AND p.auth_user_id = auth.user_id()
        AND COALESCE(p.tipo_acesso, 'psicologo') = 'psicologo'
    )
  );

DROP POLICY IF EXISTS relatorios_mensais_leitura_own_update ON public.relatorios_mensais_leitura;
CREATE POLICY relatorios_mensais_leitura_own_update
  ON public.relatorios_mensais_leitura
  FOR UPDATE
  USING (
    EXISTS (
      SELECT 1 FROM public.psicologos p
      WHERE p.id = relatorios_mensais_leitura.psicologo_id
        AND p.auth_user_id = auth.user_id()
        AND COALESCE(p.tipo_acesso, 'psicologo') = 'psicologo'
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.psicologos p
      WHERE p.id = relatorios_mensais_leitura.psicologo_id
        AND p.auth_user_id = auth.user_id()
        AND COALESCE(p.tipo_acesso, 'psicologo') = 'psicologo'
    )
  );

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    GRANT SELECT, INSERT, UPDATE ON public.relatorios_mensais_leitura TO authenticated;
  END IF;
END $$;

-- Atualiza o cartão de novidades para a versão 1.10 (somente recursos no ar, sem prometer o que não entrou)
UPDATE public.sistema_versoes_novidades SET ativa = false WHERE ativa = true AND versao <> '1.10';

INSERT INTO public.sistema_versoes_novidades (versao, titulo, itens, ativa, publicada_em, updated_at)
VALUES (
  '1.10',
  'Novidades da versão 1.10',
  jsonb_build_array(
    'Novo Relatório do Mês no menu: resumo claro do mês que fechou (e acesso a todos os meses anteriores) com sessões realizadas, pacientes novos, faltas e cancelamentos separados, comparação simples com o mês anterior e dinheiro sempre separado em Recebido, A receber e Vencido — usando as mesmas regras do Financeiro, sem nomes de pacientes e sem IA.',
    'Aviso discreto quando um novo relatório mensal fecha e marcação automática quando um lançamento antigo for corrigido depois do fechamento do mês.',
    'Novas páginas públicas abertas com endereço próprio: Termos de Uso (/termos), Política de Privacidade completa LGPD (/privacidade), Segurança (/seguranca) e Quem faz (/quem-faz), com responsável e cidade no rodapé.'
  ),
  true,
  NOW(),
  NOW()
)
ON CONFLICT (versao) DO UPDATE SET
  titulo = EXCLUDED.titulo,
  itens = EXCLUDED.itens,
  ativa = true,
  publicada_em = NOW(),
  updated_at = NOW();

NOTIFY pgrst, 'reload schema';
