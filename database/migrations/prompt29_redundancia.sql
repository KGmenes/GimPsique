-- Prompt 29: Redundância, Backup fora do Neon e Vigia de Quedas
-- Tabelas internas de operação (acesso restrito ao backend / super_admin — zero acesso de psicólogo comum)

CREATE TABLE IF NOT EXISTS public.sistema_backups_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  origem text NOT NULL CHECK (origem IN ('cron_noturno', 'manual_admin', 'teste_restauracao')),
  status text NOT NULL CHECK (status IN ('sucesso', 'falha')),
  destino text NOT NULL DEFAULT 'vercel_blob_privado',
  blob_pathname text,
  tamanho_bytes bigint NOT NULL DEFAULT 0,
  sha256_criptografado text,
  criptografia text NOT NULL DEFAULT 'aes-256-gcm',
  tabelas_incluidas integer NOT NULL DEFAULT 0,
  total_registros bigint NOT NULL DEFAULT 0,
  retencao_dias integer NOT NULL DEFAULT 14,
  erro_resumo text,
  executado_por text,
  created_at timestamptz NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_sistema_backups_log_created
  ON public.sistema_backups_log (created_at DESC);

CREATE TABLE IF NOT EXISTS public.sistema_monitor_status (
  servico text PRIMARY KEY CHECK (servico IN ('site', 'banco', 'email', 'pagamento')),
  status text NOT NULL CHECK (status IN ('ok', 'falhou')),
  latencia_ms integer,
  detalhe text,
  falhou_desde timestamptz,
  ultima_checagem_em timestamptz NOT NULL DEFAULT NOW(),
  ultimo_alerta_em timestamptz,
  ultimo_normalizado_em timestamptz
);

ALTER TABLE public.sistema_backups_log ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sistema_monitor_status ENABLE ROW LEVEL SECURITY;

-- Nenhuma policy SELECT/INSERT/UPDATE/DELETE para usuários comuns:
-- psicólogo comum jamais enxerga metadados operacionais de backup ou infraestrutura.
-- Todo acesso ocorre exclusivamente no servidor via DATABASE_URL + validação super_admin/2FA.

INSERT INTO public.sistema_monitor_status (servico, status, detalhe)
VALUES
  ('site', 'ok', 'Aguardando primeira checagem'),
  ('banco', 'ok', 'Aguardando primeira checagem'),
  ('email', 'ok', 'Aguardando primeira checagem'),
  ('pagamento', 'ok', 'Aguardando primeira checagem')
ON CONFLICT (servico) DO NOTHING;
