import { createHash, randomBytes, scryptSync } from 'node:crypto'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { Pool, type PoolClient } from 'pg'
import {
  BACKUP_RETENTION_COPIES,
  downloadPrivateBackupFromBlob,
  runEncryptedDatabaseBackupToBlob,
  runHealthChecksAndAlerts,
} from '../scripts/redundancia-core.mjs'
import {
  applyStrictApiOriginGuard,
  sanitizePublicErrorMessage,
} from '../scripts/security-guard.mjs'

const SUPER_ADMIN_EMAIL = 'gimeneskevin@gmail.com'
const MAX_BODY_BYTES = 32 * 1024
const TWO_FACTOR_COOKIE_NAME = 'gp_2fa_session'

function extractCookieValue(cookieHeader: string | string[] | undefined, name: string): string | null {
  const raw = Array.isArray(cookieHeader) ? cookieHeader.join('; ') : cookieHeader
  if (!raw || typeof raw !== 'string') return null
  for (const part of raw.split(';')) {
    const idx = part.indexOf('=')
    if (idx === -1) continue
    if (part.slice(0, idx).trim() === name) {
      const val = part.slice(idx + 1).trim()
      return val || null
    }
  }
  return null
}

interface VercelLikeRequest extends IncomingMessage {
  body?: unknown
}

interface VercelLikeResponse extends ServerResponse {
  status?: (code: number) => VercelLikeResponse
  json?: (payload: unknown) => void
}

export interface PermissoesColaborador {
  pode_aprovar_psicologos: boolean
  pode_resetar_senhas: boolean
  pode_editar_perfil_suporte: boolean
  pode_ver_documentacao?: boolean
}

interface ActorRecord {
  id: string
  auth_user_id: string
  nome: string
  email: string
  role: 'super_admin' | 'colaborador' | 'psicologo'
  status_conta: 'pendente' | 'ativo' | 'bloqueado'
  permissoes_colaborador: Partial<PermissoesColaborador> | null
}

let cachedPool: Pool | null = null
let cachedConnectionString = ''

function getPool(databaseUrl: string): Pool {
  if (cachedPool && cachedConnectionString === databaseUrl) {
    return cachedPool
  }
  cachedConnectionString = databaseUrl
  cachedPool = new Pool({
    connectionString: databaseUrl,
    max: 5,
    idleTimeoutMillis: 15000,
    connectionTimeoutMillis: 10000,
  })
  return cachedPool
}

/**
 * Gera hash de senha 100% compatível com Better Auth / Neon Auth (@better-auth/utils).
 * Formato: "<saltHex32>:<keyHex128>" usando scrypt(N=16384, r=16, p=1, dkLen=64).
 */
function hashBetterAuthPassword(password: string): string {
  const salt = randomBytes(16).toString('hex')
  const key = scryptSync(password.normalize('NFKC'), salt, 64, {
    N: 16384,
    r: 16,
    p: 1,
    maxmem: 128 * 16384 * 16 * 2,
  })
  return `${salt}:${key.toString('hex')}`
}

function generateStrongTempPassword(): string {
  const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ'
  const lower = 'abcdefghijkmnopqrstuvwxyz'
  const digits = '23456789'
  const symbols = '@#$%&*!'
  const all = upper + lower + digits + symbols
  const pick = (chars: string) => chars[randomBytes(1)[0] % chars.length]
  const raw = [
    'G',
    'i',
    'm',
    pick(symbols),
    pick(upper),
    pick(lower),
    pick(digits),
    pick(upper),
    pick(lower),
    pick(digits),
    pick(symbols),
    pick(all),
    pick(all),
    pick(all),
  ]
  return raw.join('')
}

function sanitizePermissoes(raw: unknown): PermissoesColaborador {
  const obj = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {}
  return {
    pode_aprovar_psicologos: Boolean(obj.pode_aprovar_psicologos),
    pode_resetar_senhas: Boolean(obj.pode_resetar_senhas),
    pode_editar_perfil_suporte: Boolean(obj.pode_editar_perfil_suporte),
    pode_ver_documentacao: Boolean(obj.pode_ver_documentacao),
  }
}

function getCurrentSaoPauloYearMonth(): { ano: number; mes: number } {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric',
    month: '2-digit',
  }).formatToParts(new Date())
  const ano = Number(parts.find((p) => p.type === 'year')?.value ?? new Date().getFullYear())
  const mes = Number(parts.find((p) => p.type === 'month')?.value ?? new Date().getMonth() + 1)
  return { ano, mes }
}

function asTrimmed(value: unknown, maxLen = 200): string | null {
  if (typeof value !== 'string') return null
  const clean = value.trim()
  if (!clean) return null
  return clean.slice(0, maxLen)
}

function isSuperAdmin(actor: ActorRecord): boolean {
  return (
    actor.role === 'super_admin' &&
    actor.status_conta === 'ativo' &&
    actor.email.trim().toLowerCase() === SUPER_ADMIN_EMAIL
  )
}

function hasColabPermission(
  actor: ActorRecord,
  key: keyof PermissoesColaborador,
): boolean {
  if (isSuperAdmin(actor)) return true
  if (actor.role !== 'colaborador' || actor.status_conta !== 'ativo') return false
  return Boolean(actor.permissoes_colaborador?.[key])
}

async function resolveAuthenticatedActor(
  authHeader: string | string[] | undefined,
  neonDataApiUrl: string | undefined,
  pool: Pool,
): Promise<ActorRecord | null> {
  const rawHeader = Array.isArray(authHeader) ? authHeader[0] : authHeader
  if (!rawHeader || !rawHeader.startsWith('Bearer ')) return null
  const token = rawHeader.slice('Bearer '.length).trim()
  if (!token || token.split('.').length !== 3) return null

  const baseUrl = neonDataApiUrl?.trim().replace(/\/+$/, '')
  if (!baseUrl) return null

  // Verifica o JWT criptograficamente via Neon Data API + JWKS do Neon Auth
  let authUserId: string | null = null
  try {
    const response = await fetch(
      `${baseUrl}/psicologos?select=id,auth_user_id&limit=1`,
      {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: 'application/json',
        },
      },
    )
    if (!response.ok) return null
    const rows = (await response.json()) as { id?: string; auth_user_id?: string }[]
    if (!Array.isArray(rows) || rows.length === 0 || !rows[0]?.auth_user_id) {
      return null
    }
    authUserId = rows[0].auth_user_id
  } catch {
    return null
  }

  const { rows } = await pool.query<ActorRecord>(
    `SELECT id, auth_user_id, nome, email, role, status_conta, permissoes_colaborador
     FROM public.psicologos
     WHERE auth_user_id = $1
     LIMIT 1`,
    [authUserId],
  )
  return rows[0] ?? null
}

async function logAudit(
  client: Pool | PoolClient,
  actor: ActorRecord,
  acao: string,
  alvo: { id?: string | null; email?: string | null },
  detalhes: Record<string, unknown> = {},
) {
  await client.query(
    `INSERT INTO public.admin_audit_logs
       (actor_psicologo_id, actor_email, actor_role, acao, alvo_psicologo_id, alvo_email, detalhes)
     VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb)`,
    [
      actor.id,
      actor.email,
      actor.role,
      acao,
      alvo.id ?? null,
      alvo.email ?? null,
      JSON.stringify(detalhes),
    ],
  )
}

async function gerarNumeroRecibo(client: Pool | PoolClient, competencia: string): Promise<string> {
  const ym = competencia.replace('-', '')
  const { rows } = await client.query<{ total: number }>(
    `SELECT count(*)::int AS total FROM public.cobrancas_assinatura WHERE numero_recibo LIKE $1`,
    [`GIMP-${ym}-%`],
  )
  const seq = (rows[0]?.total ?? 0) + 1
  const suffix = randomBytes(2).toString('hex').toUpperCase()
  return `GIMP-${ym}-${String(seq).padStart(3, '0')}-${suffix}`
}

export interface AdminExecResult {
  status: number
  payload: Record<string, unknown>
}

export async function executarAdminAction(params: {
  body: unknown
  authHeader: string | string[] | undefined
  cookieHeader?: string | string[] | undefined
  databaseUrl: string | undefined
  neonDataApiUrl: string | undefined
}): Promise<AdminExecResult> {
  const { body, authHeader, cookieHeader, databaseUrl, neonDataApiUrl } = params

  if (!databaseUrl || !databaseUrl.trim()) {
    return {
      status: 503,
      payload: {
        error:
          'DATABASE_URL não configurada no servidor. Configure no .env local e nas variáveis de ambiente da Vercel.',
      },
    }
  }

  if (!body || typeof body !== 'object') {
    return { status: 400, payload: { error: 'Corpo JSON inválido.' } }
  }

  const pool = getPool(databaseUrl.trim())
  const actor = await resolveAuthenticatedActor(authHeader, neonDataApiUrl, pool)

  if (!actor) {
    return {
      status: 401,
      payload: { error: 'Sessão não autenticada. Faça login novamente.' },
    }
  }

  const actorIsSuperAdmin = isSuperAdmin(actor)
  const actorIsColab = actor.role === 'colaborador' && actor.status_conta === 'ativo'

  if (!actorIsSuperAdmin && !actorIsColab) {
    return {
      status: 403,
      payload: { error: 'Acesso restrito à administração do GimPsique.' },
    }
  }

  // Segurança reforçada do Admin (Prompt 25 + Bug19):
  // - Sessão comum de psicólogo NUNCA alcança /api/admin (barrada acima).
  // - Enquanto o 2FA do dono ainda estiver pendente (ativo = false), não tranca a sessão admin aberta
  //   para que ele possa concluir a ativação sem ficar bloqueado fora.
  // - Assim que o 2FA for confirmado e ativado (ativo = true), TODA chamada a /api/admin exige
  //   sessão verificada em duas etapas (cookie HttpOnly validado no servidor).
  if (actorIsSuperAdmin) {
    const tfaRes = await pool.query<{ ativo: boolean }>(
      `SELECT ativo FROM public.usuario_2fa WHERE psicologo_id = $1 LIMIT 1`,
      [actor.id],
    )
    if (tfaRes.rows[0]?.ativo) {
      const cookieToken = extractCookieValue(cookieHeader, TWO_FACTOR_COOKIE_NAME)
      if (!cookieToken) {
        return {
          status: 403,
          payload: {
            code: 'ADMIN_2FA_REQUIRED',
            error:
              'Confirme o código de 6 dígitos do aplicativo autenticador para acessar o painel administrativo.',
          },
        }
      }
      const sessionHash = createHash('sha256').update(cookieToken).digest('hex')
      const verRes = await pool.query<{ id: string }>(
        `UPDATE public.sessoes_2fa_verificadas
         SET ultima_atividade_em = NOW()
         WHERE psicologo_id = $1
           AND session_fingerprint = $2
           AND expires_at > NOW()
           AND ultima_atividade_em > NOW() - INTERVAL '10 minutes'
         RETURNING id`,
        [actor.id, sessionHash],
      )
      if (verRes.rows.length === 0) {
        void pool
          .query(`DELETE FROM public.sessoes_2fa_verificadas WHERE session_fingerprint = $1`, [
            sessionHash,
          ])
          .catch(() => {})
        return {
          status: 403,
          payload: {
            code: 'ADMIN_2FA_REQUIRED',
            error:
              'Sua sessão de administrador expirou por inatividade. Entre novamente com e-mail, senha e verificação em duas etapas.',
          },
        }
      }
    }
  }

  const reqData = body as Record<string, unknown>
  const acao = typeof reqData.acao === 'string' ? reqData.acao : ''

  try {
    // ------------------------------------------------------------------------
    // 1. LISTAR PAINEL (psicólogos, colaboradores [só super_admin], financeiro SaaS [só super_admin] e auditoria)
    // ------------------------------------------------------------------------
    if (acao === 'listar_painel') {
      const { ano: anoAtual, mes: mesAtual } = getCurrentSaoPauloYearMonth()
      const hojeSpIso = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'America/Sao_Paulo',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
      }).format(new Date())
      const { rows: psicologosRaw } = await pool.query(
        `SELECT
           p.id,
           p.auth_user_id,
           p.nome,
           p.email,
           p.crp,
           p.abordagem,
           p.telefone,
           p.clinica_nome,
           p.cidade_uf,
           p.role,
           p.status_conta,
           p.permissoes_colaborador,
           p.aprovado_em,
           p.observacao_admin,
           p.plano_nome,
           p.valor_mensalidade,
           p.dia_vencimento,
           p.status_assinatura,
           p.trial_ate,
           p.trial_ends_at,
           p.paid_until,
           p.desconto_proxima_fatura_percent,
           p.desconto_valor_fixo,
           p.desconto_motivo,
           p.desconto_inicio,
           p.desconto_fim,
           COALESCE(p.tipo_acesso, 'psicologo') AS tipo_acesso,
           p.clinica_id,
           p.clinica_papel,
           p.asaas_customer_id,
           p.ia_limite_mensal,
           p.thami_limite_diario,
           p.termos_aceitos_em,
           p.termos_versao,
           p.termos_aceitos_ip,
           p.termos_aceitos_navegador,
           p.email_confirmado,
           p.email_confirmado_em,
           p.email_confirmacao_envio_status,
           p.pagina_publica_ativa,
           p.pagina_publica_slug,
           p.pagina_publica_bloqueada_admin,
           p.pagina_publica_bloqueio_motivo,
           p.pagina_publica_bloqueada_em,
           p.created_at,
          p.codigo_id,
           COALESCE(u_cur.geracoes_usadas, 0)::int AS ia_uso_mes_atual,
           COALESCE(tm_cur.mensagens_usadas, 0)::int AS thami_uso_mes_atual,
           COALESCE(td_cur.mensagens_usadas, 0)::int AS thami_uso_hoje,
           (SELECT COALESCE(SUM(u_all.geracoes_usadas), 0)::int FROM public.ia_uso_mensal u_all WHERE u_all.psicologo_id = p.id) AS ia_uso_total,
           (SELECT count(*)::int FROM public.pacientes pac WHERE pac.psicologo_id = p.id) AS total_pacientes,
           (SELECT count(*)::int FROM public.sessoes ses WHERE ses.psicologo_id = p.id) AS total_sessoes
         FROM public.psicologos p
         LEFT JOIN public.ia_uso_mensal u_cur
           ON u_cur.psicologo_id = p.id
          AND u_cur.ano = $1
          AND u_cur.mes = $2
         LEFT JOIN public.thami_uso_mensal tm_cur
           ON tm_cur.psicologo_id = p.id
          AND tm_cur.ano = $1
          AND tm_cur.mes = $2
         LEFT JOIN public.thami_uso_diario td_cur
           ON td_cur.psicologo_id = p.id
          AND td_cur.data_ref = $3::date
         WHERE p.role = 'psicologo'
         ORDER BY
           CASE p.status_conta WHEN 'bloqueado' THEN 2 WHEN 'pendente' THEN 0 ELSE 1 END,
           p.created_at DESC`,
        [anoAtual, mesAtual, hojeSpIso],
      )

      // Oculta dados financeiros/assinatura e consumo de IA para colaboradores (somente super_admin vê)
      const psicologos = actorIsSuperAdmin
        ? psicologosRaw
        : psicologosRaw.map((row) => ({
            ...row,
            plano_nome: null,
            valor_mensalidade: null,
            dia_vencimento: null,
            status_assinatura: null,
            trial_ate: null,
            trial_ends_at: null,
            paid_until: null,
            desconto_proxima_fatura_percent: null,
            asaas_customer_id: null,
            ia_limite_mensal: null,
            thami_limite_diario: null,
            ia_uso_mes_atual: null,
            thami_uso_mes_atual: null,
            thami_uso_hoje: null,
            ia_uso_total: null,
            termos_aceitos_ip: null,
            termos_aceitos_navegador: null,
            email_confirmacao_envio_status: null,
          }))

      let colaboradores: unknown[] = []
      let auditLogs: unknown[] = []
      let cobrancasAssinatura: unknown[] = []
      let iaLimitePadrao = 10
      let iaHistoricoMensal: unknown[] = []
      let thamiLimiteDiarioPadrao = 20
      let thamiHistoricoMensal: unknown[] = []
      let feedbacksUsuarios: unknown[] = []
      let seedMktInteresses: unknown[] = []
      let vitrineDigitalInteresses: unknown[] = []
      let jogosPersonalizadosPedidos: unknown[] = []
      let versoesNovidades: unknown[] = []
      let adminLoginLogs: unknown[] = []
      let clinicasAdmin: unknown[] = []

      if (actorIsSuperAdmin) {
        const colabRes = await pool.query(
          `SELECT
             id, auth_user_id, nome, email, telefone, role, status_conta,
             permissoes_colaborador, aprovado_em, observacao_admin, created_at
           FROM public.psicologos
           WHERE role = 'colaborador'
           ORDER BY created_at DESC`,
        )
        colaboradores = colabRes.rows

        const cobrancasRes = await pool.query(
          `SELECT
             c.id,
             c.psicologo_id,
             c.competencia,
             c.descricao,
             c.valor,
             c.data_vencimento,
             c.data_pagamento,
             c.status,
             c.forma_pagamento,
             c.numero_recibo,
             c.observacoes,
             c.created_at,
             p.nome AS psicologo_nome,
             p.email AS psicologo_email,
             p.crp AS psicologo_crp,
             p.telefone AS psicologo_telefone,
             p.clinica_nome AS psicologo_clinica,
             p.plano_nome AS psicologo_plano
           FROM public.cobrancas_assinatura c
           JOIN public.psicologos p ON p.id = c.psicologo_id
           ORDER BY c.competencia DESC, c.data_vencimento DESC, c.created_at DESC
           LIMIT 300`,
        )
        cobrancasAssinatura = cobrancasRes.rows

        const iaCfgRes = await pool.query<{ chave: string; valor_texto: string }>(
          `SELECT chave, valor_texto
           FROM public.configuracoes_sistema
           WHERE chave IN ('ia_limite_mensal_padrao', 'thami_limite_diario_padrao')`,
        )
        for (const cfg of iaCfgRes.rows) {
          const val = cfg.valor_texto?.trim()
          if (!val || !/^\d+$/.test(val)) continue
          if (cfg.chave === 'ia_limite_mensal_padrao') iaLimitePadrao = Number(val)
          if (cfg.chave === 'thami_limite_diario_padrao') thamiLimiteDiarioPadrao = Number(val)
        }

        const thamiHistRes = await pool.query(
          `SELECT
             t.id,
             t.psicologo_id,
             p.nome AS psicologo_nome,
             p.email AS psicologo_email,
             p.thami_limite_diario,
             t.ano,
             t.mes,
             t.mensagens_usadas,
             t.ultima_mensagem_em
           FROM public.thami_uso_mensal t
           JOIN public.psicologos p ON p.id = t.psicologo_id
           ORDER BY t.ano DESC, t.mes DESC, t.mensagens_usadas DESC, p.nome ASC
           LIMIT 500`,
        )
        thamiHistoricoMensal = thamiHistRes.rows

        const iaHistRes = await pool.query(
          `SELECT
             u.id,
             u.psicologo_id,
             p.nome AS psicologo_nome,
             p.email AS psicologo_email,
             p.ia_limite_mensal,
             u.ano,
             u.mes,
             u.geracoes_usadas,
             u.ultima_geracao_em
           FROM public.ia_uso_mensal u
           JOIN public.psicologos p ON p.id = u.psicologo_id
           ORDER BY u.ano DESC, u.mes DESC, u.geracoes_usadas DESC, p.nome ASC
           LIMIT 500`,
        )
        iaHistoricoMensal = iaHistRes.rows

        const logsRes = await pool.query(
          `SELECT id, actor_email, actor_role, acao, alvo_email, detalhes, created_at
           FROM public.admin_audit_logs
           ORDER BY created_at DESC
           LIMIT 50`,
        )
        auditLogs = logsRes.rows

        const fbRes = await pool.query(
          `SELECT
             f.id,
             f.psicologo_id,
             f.tipo,
             f.titulo,
             f.mensagem,
             f.status,
             f.lida_em,
             f.resolvida_em,
             f.created_at,
             f.updated_at,
             p.nome AS psicologo_nome,
             p.email AS psicologo_email
           FROM public.feedbacks_usuarios f
           JOIN public.psicologos p ON p.id = f.psicologo_id
           ORDER BY
             CASE f.status WHEN 'nova' THEN 0 WHEN 'lida' THEN 1 ELSE 2 END,
             f.created_at DESC
           LIMIT 300`,
        )
        feedbacksUsuarios = fbRes.rows

        const seedRes = await pool.query(
          `SELECT
             s.id,
             s.psicologo_id,
             s.nome,
             s.email,
             s.created_at,
             p.crp AS psicologo_crp,
             p.telefone AS psicologo_telefone
           FROM public.seedmkt_interesses s
           JOIN public.psicologos p ON p.id = s.psicologo_id
           ORDER BY s.created_at DESC
           LIMIT 300`,
        )
        seedMktInteresses = seedRes.rows

        const vitrineRes = await pool.query(
          `SELECT
             v.id,
             v.psicologo_id,
             v.nome,
             v.email,
             v.tipo,
             v.created_at,
             p.crp AS psicologo_crp,
             p.telefone AS psicologo_telefone
           FROM public.vitrine_digital_interesses v
           JOIN public.psicologos p ON p.id = v.psicologo_id
           ORDER BY v.created_at DESC
           LIMIT 300`,
        )
        vitrineDigitalInteresses = vitrineRes.rows

        const jogosPedRes = await pool.query(
          `SELECT
             j.id,
             j.psicologo_id,
             j.nome,
             j.email,
             j.ideia,
             j.status,
             j.created_at,
             j.updated_at,
             p.crp AS psicologo_crp,
             p.telefone AS psicologo_telefone
           FROM public.jogos_personalizados_pedidos j
           JOIN public.psicologos p ON p.id = j.psicologo_id
           ORDER BY j.created_at DESC
           LIMIT 300`,
        )
        jogosPersonalizadosPedidos = jogosPedRes.rows

        const versoesRes = await pool.query(
          `SELECT versao, titulo, itens, ativa, publicada_em, updated_at
           FROM public.sistema_versoes_novidades
           ORDER BY ativa DESC, publicada_em DESC
           LIMIT 30`,
        )
        versoesNovidades = versoesRes.rows

        const loginLogsRes = await pool.query(
          `SELECT id, psicologo_id, evento, ip, aparelho, detalhes, created_at
           FROM public.admin_login_logs
           ORDER BY created_at DESC
           LIMIT 50`,
        )
        adminLoginLogs = loginLogsRes.rows

        // Clínicas e afiliados (Prompt 32: agrupamento limpo na dona da clínica + valor total já com desconto)
        const clinicasRes = await pool.query<{
          id: string
          nome: string
          dono_psicologo_id: string
          modo_cobranca: 'centralizada' | 'compartilhada'
          proximo_modo_cobranca: 'centralizada' | 'compartilhada' | null
          agenda_compartilhada_nivel_padrao: string
          desconto_valor_fixo_acesso: string | number | null
          desconto_percent: string | number | null
          desconto_motivo: string | null
          desconto_inicio: string | null
          desconto_fim: string | null
          aviso_pagamento_falho_em: string | null
          created_at: string
        }>(
          `SELECT id, nome, dono_psicologo_id, modo_cobranca, proximo_modo_cobranca,
                  agenda_compartilhada_nivel_padrao, desconto_valor_fixo_acesso, desconto_percent,
                  desconto_motivo, desconto_inicio, desconto_fim, aviso_pagamento_falho_em, created_at
           FROM public.clinicas
           ORDER BY created_at DESC`,
        )
        const membrosRes = await pool.query<{
          id: string
          clinica_id: string
          psicologo_id: string
          papel: 'conta_principal' | 'psicologo_afiliado' | 'secretaria'
          status: 'ativo' | 'pausado' | 'desligado'
          compartilhar_agenda_nivel: string
          valor_acesso_personalizado: string | number | null
          desconto_percent: string | number | null
          desconto_motivo: string | null
          desconto_inicio: string | null
          desconto_fim: string | null
          adicionado_em: string
          nome: string
          email: string
          crp: string | null
          status_conta: string
          status_assinatura: string | null
          paid_until: string | null
          trial_ends_at: string | null
          desconto_valor_fixo: string | number | null
          desconto_proxima_fatura_percent: string | number | null
        }>(
          `SELECT m.id, m.clinica_id, m.psicologo_id, m.papel, m.status, m.compartilhar_agenda_nivel,
                  m.valor_acesso_personalizado, m.desconto_percent, m.desconto_motivo,
                  m.desconto_inicio, m.desconto_fim, m.adicionado_em,
                  p.nome, p.email, p.crp, p.status_conta, p.status_assinatura,
                  p.paid_until, p.trial_ends_at, p.desconto_valor_fixo, p.desconto_proxima_fatura_percent
           FROM public.clinica_membros m
           JOIN public.psicologos p ON p.id = m.psicologo_id
           WHERE m.status IN ('ativo', 'pausado')
           ORDER BY CASE m.papel WHEN 'conta_principal' THEN 0 WHEN 'psicologo_afiliado' THEN 1 ELSE 2 END,
                    m.adicionado_em ASC`,
        )

        const normalizeDateOnly = (val: unknown): string | null => {
          if (!val) return null
          if (val instanceof Date) {
            return Number.isNaN(val.getTime()) ? null : val.toISOString().slice(0, 10)
          }
          const m = String(val).trim().match(/^(\d{4}-\d{2}-\d{2})/)
          return m ? m[1] : null
        }

        const isDateActive = (ini: unknown, fim: unknown) => {
          const s = normalizeDateOnly(ini)
          const e = normalizeDateOnly(fim)
          if (s && hojeSpIso < s) return false
          if (e && hojeSpIso > e) return false
          return true
        }

        const membrosByClinica = new Map<string, typeof membrosRes.rows>()
        for (const m of membrosRes.rows) {
          const list = membrosByClinica.get(m.clinica_id) ?? []
          list.push(m)
          membrosByClinica.set(m.clinica_id, list)
        }

        clinicasAdmin = clinicasRes.rows.map((cl) => {
          const mList = membrosByClinica.get(cl.id) ?? []
          const clinicDiscOk = isDateActive(cl.desconto_inicio, cl.desconto_fim)
          const clFixed =
            clinicDiscOk && cl.desconto_valor_fixo_acesso !== null
              ? Number(cl.desconto_valor_fixo_acesso)
              : NaN
          const clPct = clinicDiscOk ? Number(cl.desconto_percent ?? 0) : 0

          let acessosPagantes = 0
          let temSecretariaGratis = false
          let valorTotalMensal = 0

          const membrosDetalhes = mList.map((m) => {
            let valorFinal = 49
            let descontoOrigem: 'nenhum' | 'acesso' | 'clinica' = 'nenhum'
            let descontoMotivo: string | null = null
            let descontoInicio: string | null = null
            let descontoFim: string | null = null

            if (m.papel === 'secretaria') {
              valorFinal = 0
              descontoMotivo = 'Secretária gratuita (1 por clínica)'
            } else {
              const mOk = isDateActive(m.desconto_inicio, m.desconto_fim)
              const mFixed =
                mOk && m.valor_acesso_personalizado !== null
                  ? Number(m.valor_acesso_personalizado)
                  : NaN
              const mPct = mOk ? Number(m.desconto_percent ?? 0) : 0

              if (Number.isFinite(mFixed) && mFixed >= 0 && mFixed < 49) {
                valorFinal = Math.round(mFixed * 100) / 100
                descontoOrigem = 'acesso'
                descontoMotivo = m.desconto_motivo
                descontoInicio = normalizeDateOnly(m.desconto_inicio)
                descontoFim = normalizeDateOnly(m.desconto_fim)
              } else if (mPct > 0 && mPct <= 100) {
                valorFinal = mPct >= 100 ? 0 : Math.max(5, Math.round(49 * (1 - mPct / 100) * 100) / 100)
                descontoOrigem = 'acesso'
                descontoMotivo = m.desconto_motivo
                descontoInicio = normalizeDateOnly(m.desconto_inicio)
                descontoFim = normalizeDateOnly(m.desconto_fim)
              } else if (Number.isFinite(clFixed) && clFixed >= 0 && clFixed < 49) {
                valorFinal = Math.round(clFixed * 100) / 100
                descontoOrigem = 'clinica'
                descontoMotivo = cl.desconto_motivo
                descontoInicio = normalizeDateOnly(cl.desconto_inicio)
                descontoFim = normalizeDateOnly(cl.desconto_fim)
              } else if (clPct > 0 && clPct <= 100) {
                valorFinal = clPct >= 100 ? 0 : Math.max(5, Math.round(49 * (1 - clPct / 100) * 100) / 100)
                descontoOrigem = 'clinica'
                descontoMotivo = cl.desconto_motivo
                descontoInicio = normalizeDateOnly(cl.desconto_inicio)
                descontoFim = normalizeDateOnly(cl.desconto_fim)
              }
            }

            if (m.papel === 'secretaria' && m.status === 'ativo') {
              temSecretariaGratis = true
            }
            if (m.papel !== 'secretaria' && m.status === 'ativo') {
              acessosPagantes += 1
              valorTotalMensal = Math.round((valorTotalMensal + valorFinal) * 100) / 100
            }

            return {
              ...m,
              valor_final_acesso: valorFinal,
              desconto_origem: descontoOrigem,
              desconto_motivo_efetivo: descontoMotivo,
              desconto_inicio_efetivo: descontoInicio,
              desconto_fim_efetivo: descontoFim,
            }
          })

          const afiliados = membrosDetalhes.filter((m) => m.papel !== 'conta_principal')
          return {
            ...cl,
            acessos_pagantes: acessosPagantes,
            total_afiliados: afiliados.length,
            tem_secretaria_gratis: temSecretariaGratis,
            valor_total_mensal: valorTotalMensal,
            membros: membrosDetalhes,
            afiliados,
          }
        })
      }

      return {
        status: 200,
        payload: {
          ok: true,
          actor: {
            id: actor.id,
            nome: actor.nome,
            email: actor.email,
            role: actor.role,
            is_super_admin: actorIsSuperAdmin,
            permissoes: actorIsSuperAdmin
              ? {
                  pode_aprovar_psicologos: true,
                  pode_resetar_senhas: true,
                  pode_editar_perfil_suporte: true,
                }
              : sanitizePermissoes(actor.permissoes_colaborador),
          },
          psicologos,
          colaboradores,
          cobrancasAssinatura,
          auditLogs,
          iaLimitePadrao,
          iaHistoricoMensal,
          thamiLimiteDiarioPadrao,
          thamiHistoricoMensal,
          feedbacksUsuarios,
          seedMktInteresses,
          vitrineDigitalInteresses,
          jogosPersonalizadosPedidos,
          versoesNovidades,
          adminLoginLogs,
          clinicas: clinicasAdmin,
          emailServiceConfigured: actorIsSuperAdmin ? Boolean(process.env.RESEND_API_KEY?.trim()) : undefined,
        },
      }
    }

    // ------------------------------------------------------------------------
    // 2. APROVAR / BLOQUEAR / REATIVAR PSICÓLOGO
    // ------------------------------------------------------------------------
    if (acao === 'alterar_status_psicologo') {
      if (!hasColabPermission(actor, 'pode_aprovar_psicologos')) {
        return {
          status: 403,
          payload: { error: 'Você não tem permissão para aprovar ou alterar status de psicólogos.' },
        }
      }

      const targetId = asTrimmed(reqData.targetId, 80)
      const novoStatus = asTrimmed(reqData.status_conta, 20)
      const motivo = asTrimmed(reqData.motivo, 300)

      if (!targetId || (novoStatus !== 'ativo' && novoStatus !== 'bloqueado' && novoStatus !== 'pendente')) {
        return { status: 400, payload: { error: 'Parâmetros inválidos para alteração de status.' } }
      }

      const { rows: targetRows } = await pool.query<ActorRecord>(
        `SELECT id, auth_user_id, nome, email, role, status_conta FROM public.psicologos WHERE id = $1`,
        [targetId],
      )
      const target = targetRows[0]
      if (!target) {
        return { status: 404, payload: { error: 'Psicólogo não encontrado.' } }
      }
      if (target.role !== 'psicologo' || target.email.toLowerCase() === SUPER_ADMIN_EMAIL) {
        return {
          status: 403,
          payload: { error: 'Esta ação é permitida apenas para contas de psicólogos.' },
        }
      }

      const client = await pool.connect()
      try {
        await client.query('BEGIN')
        await client.query(
          `UPDATE public.psicologos
           SET status_conta = $1,
               aprovado_por = CASE WHEN $1 = 'ativo' THEN $2 ELSE aprovado_por END,
               aprovado_em = CASE WHEN $1 = 'ativo' THEN now() ELSE aprovado_em END,
               trial_ate = CASE
                 WHEN $1 = 'ativo' AND status_assinatura = 'trial' AND trial_ate IS NULL
                   THEN (CURRENT_DATE + INTERVAL '14 days')::date
                 ELSE trial_ate
               END,
               observacao_admin = COALESCE($3, observacao_admin)
           WHERE id = $4`,
          [novoStatus, actor.id, motivo, target.id],
        )

        if (novoStatus === 'bloqueado') {
          await client.query(`DELETE FROM neon_auth.session WHERE "userId" = $1::uuid`, [
            target.auth_user_id,
          ])
          await client.query(
            `INSERT INTO public.assinatura_eventos (psicologo_id, tipo, descricao, ator_email, metadata)
             VALUES ($1, 'bloqueio_manual', $2, $3, $4::jsonb)`,
            [
              target.id,
              motivo ? `Acesso bloqueado manualmente (${motivo})` : 'Acesso bloqueado manualmente pelo administrador',
              actor.email,
              JSON.stringify({ motivo }),
            ],
          )
        } else {
          await client.query(
            `UPDATE neon_auth."user" SET banned = false, "banReason" = NULL, "updatedAt" = now() WHERE id = $1::uuid`,
            [target.auth_user_id],
          )
          if (target.status_conta === 'bloqueado' && novoStatus === 'ativo') {
            await client.query(
              `INSERT INTO public.assinatura_eventos (psicologo_id, tipo, descricao, ator_email, metadata)
               VALUES ($1, 'desbloqueio_manual', $2, $3, $4::jsonb)`,
              [
                target.id,
                motivo
                  ? `Acesso desbloqueado manualmente (${motivo})`
                  : 'Acesso desbloqueado manualmente pelo administrador',
                actor.email,
                JSON.stringify({ motivo }),
              ],
            )
          }
        }

        await logAudit(
          client,
          actor,
          novoStatus === 'ativo'
            ? 'aprovar_ou_reativar_psicologo'
            : novoStatus === 'bloqueado'
              ? 'bloquear_psicologo'
              : 'retornar_para_pendente',
          { id: target.id, email: target.email },
          { status_anterior: target.status_conta, status_novo: novoStatus, motivo },
        )

        await client.query('COMMIT')
        return { status: 200, payload: { ok: true, status_conta: novoStatus } }
      } catch (err) {
        await client.query('ROLLBACK')
        throw err
      } finally {
        client.release()
      }
    }

    // ------------------------------------------------------------------------
    // 3. RESETAR SENHA (gera senha forte ou define senha escolhida + encerra sessões)
    // ------------------------------------------------------------------------
    if (acao === 'resetar_senha') {
      if (!hasColabPermission(actor, 'pode_resetar_senhas')) {
        return {
          status: 403,
          payload: { error: 'Você não tem permissão para resetar senhas.' },
        }
      }

      const targetId = asTrimmed(reqData.targetId, 80)
      const customPassword = asTrimmed(reqData.novaSenha, 128)
      if (!targetId) {
        return { status: 400, payload: { error: 'Informe o usuário alvo.' } }
      }
      if (customPassword && customPassword.length < 9) {
        return {
          status: 400,
          payload: { error: 'A nova senha deve conter no mínimo 9 caracteres.' },
        }
      }

      const { rows: targetRows } = await pool.query<ActorRecord>(
        `SELECT id, auth_user_id, nome, email, role, status_conta FROM public.psicologos WHERE id = $1`,
        [targetId],
      )
      const target = targetRows[0]
      if (!target) {
        return { status: 404, payload: { error: 'Usuário não encontrado.' } }
      }
      if (target.role === 'super_admin' || target.email.toLowerCase() === SUPER_ADMIN_EMAIL) {
        return {
          status: 403,
          payload: { error: 'A senha do administrador principal não pode ser resetada por esta rota.' },
        }
      }
      if (!actorIsSuperAdmin && target.role !== 'psicologo') {
        return {
          status: 403,
          payload: { error: 'Colaboradores só podem resetar senhas de contas de psicólogos.' },
        }
      }

      const novaSenha = customPassword || generateStrongTempPassword()
      const hashedPassword = hashBetterAuthPassword(novaSenha)

      const client = await pool.connect()
      try {
        await client.query('BEGIN')
        const updated = await client.query(
          `UPDATE neon_auth.account
           SET password = $1, "updatedAt" = now()
           WHERE "userId" = $2::uuid AND "providerId" = 'credential'`,
          [hashedPassword, target.auth_user_id],
        )

        if (updated.rowCount === 0) {
          await client.query(
            `INSERT INTO neon_auth.account (id, "accountId", "providerId", "userId", password, "createdAt", "updatedAt")
             VALUES (gen_random_uuid(), $1, 'credential', $1::uuid, $2, now(), now())`,
            [target.auth_user_id, hashedPassword],
          )
        }

        // Encerra todas as sessões ativas para forçar novo login com a nova senha
        await client.query(`DELETE FROM neon_auth.session WHERE "userId" = $1::uuid`, [
          target.auth_user_id,
        ])

        await logAudit(
          client,
          actor,
          'resetar_senha',
          { id: target.id, email: target.email },
          { role_alvo: target.role, sessoes_revogadas: true },
        )
        await client.query('COMMIT')

        return {
          status: 200,
          payload: {
            ok: true,
            email: target.email,
            senhaTemporaria: novaSenha,
          },
        }
      } catch (err) {
        await client.query('ROLLBACK')
        throw err
      } finally {
        client.release()
      }
    }

    // ------------------------------------------------------------------------
    // 4. EDITAR PERFIL EM SUPORTE (ajudar psicólogo com CRP, nome, clínica, etc.)
    // ------------------------------------------------------------------------
    if (acao === 'editar_perfil_suporte') {
      if (!hasColabPermission(actor, 'pode_editar_perfil_suporte')) {
        return {
          status: 403,
          payload: { error: 'Você não tem permissão para editar dados de suporte.' },
        }
      }

      const targetId = asTrimmed(reqData.targetId, 80)
      if (!targetId) {
        return { status: 400, payload: { error: 'Informe o psicólogo alvo.' } }
      }

      const { rows: targetRows } = await pool.query<ActorRecord>(
        `SELECT id, auth_user_id, nome, email, role, status_conta FROM public.psicologos WHERE id = $1`,
        [targetId],
      )
      const target = targetRows[0]
      if (!target) {
        return { status: 404, payload: { error: 'Psicólogo não encontrado.' } }
      }
      if (target.role !== 'psicologo' || target.email.toLowerCase() === SUPER_ADMIN_EMAIL) {
        return {
          status: 403,
          payload: { error: 'A edição de suporte é permitida apenas para contas de psicólogos.' },
        }
      }

      const nome = asTrimmed(reqData.nome, 140) || target.nome
      const crp = asTrimmed(reqData.crp, 40)
      const abordagem = asTrimmed(reqData.abordagem, 120)
      const telefone = asTrimmed(reqData.telefone, 40)
      const clinicaNome = asTrimmed(reqData.clinica_nome, 140)
      const cidadeUf = asTrimmed(reqData.cidade_uf, 100)
      const observacaoAdmin = asTrimmed(reqData.observacao_admin, 500)

      const client = await pool.connect()
      try {
        await client.query('BEGIN')
        await client.query(
          `UPDATE public.psicologos
           SET nome = $1,
               crp = $2,
               abordagem = $3,
               telefone = $4,
               clinica_nome = $5,
               cidade_uf = $6,
               observacao_admin = $7
           WHERE id = $8`,
          [nome, crp, abordagem, telefone, clinicaNome, cidadeUf, observacaoAdmin, target.id],
        )
        await client.query(
          `UPDATE neon_auth."user" SET name = $1, "updatedAt" = now() WHERE id = $2::uuid`,
          [nome, target.auth_user_id],
        )
        await logAudit(
          client,
          actor,
          'editar_perfil_suporte',
          { id: target.id, email: target.email },
          { campos_atualizados: ['nome', 'crp', 'abordagem', 'telefone', 'clinica_nome', 'cidade_uf', 'observacao_admin'] },
        )
        await client.query('COMMIT')
        return { status: 200, payload: { ok: true } }
      } catch (err) {
        await client.query('ROLLBACK')
        throw err
      } finally {
        client.release()
      }
    }

    // ------------------------------------------------------------------------
    // 5. REMOVER PSICÓLOGO — EXCLUSIVO DO SUPER ADMIN (KEVIN)
    // ------------------------------------------------------------------------
    if (acao === 'remover_psicologo') {
      if (!actorIsSuperAdmin) {
        return {
          status: 403,
          payload: { error: 'Apenas o administrador principal (Kevin Gimenes) pode remover contas.' },
        }
      }

      const targetId = asTrimmed(reqData.targetId, 80)
      if (!targetId) {
        return { status: 400, payload: { error: 'Informe o psicólogo a remover.' } }
      }

      const { rows: targetRows } = await pool.query<ActorRecord>(
        `SELECT id, auth_user_id, nome, email, role, status_conta FROM public.psicologos WHERE id = $1`,
        [targetId],
      )
      const target = targetRows[0]
      if (!target) {
        return { status: 404, payload: { error: 'Psicólogo não encontrado.' } }
      }
      if (target.role !== 'psicologo' || target.email.toLowerCase() === SUPER_ADMIN_EMAIL) {
        return {
          status: 403,
          payload: { error: 'Esta conta não pode ser removida por esta ação.' },
        }
      }

      const client = await pool.connect()
      try {
        await client.query('BEGIN')
        await logAudit(
          client,
          actor,
          'remover_psicologo',
          { id: target.id, email: target.email },
          { nome: target.nome },
        )
        await client.query(`DELETE FROM public.psicologos WHERE id = $1`, [target.id])
        await client.query(`DELETE FROM neon_auth.session WHERE "userId" = $1::uuid`, [
          target.auth_user_id,
        ])
        await client.query(`DELETE FROM neon_auth.account WHERE "userId" = $1::uuid`, [
          target.auth_user_id,
        ])
        await client.query(`DELETE FROM neon_auth."user" WHERE id = $1::uuid`, [
          target.auth_user_id,
        ])
        await client.query('COMMIT')
        return { status: 200, payload: { ok: true } }
      } catch (err) {
        await client.query('ROLLBACK')
        throw err
      } finally {
        client.release()
      }
    }

    // ------------------------------------------------------------------------
    // 9. CONFIGURAR PLANO / ASSINATURA DO PSICÓLOGO — EXCLUSIVO SUPER ADMIN (KEVIN)
    // ------------------------------------------------------------------------
    if (acao === 'configurar_assinatura_psicologo') {
      if (!actorIsSuperAdmin) {
        return {
          status: 403,
          payload: { error: 'Controle financeiro SaaS exclusivo do Administrador Principal.' },
        }
      }

      const targetId = asTrimmed(reqData.targetId, 80)
      const planoNome = asTrimmed(reqData.plano_nome, 80) || 'Profissional'
      const valorRaw = Number(reqData.valor_mensalidade)
      const diaRaw = Number.parseInt(String(reqData.dia_vencimento ?? 10), 10)
      const statusAssinatura = asTrimmed(reqData.status_assinatura, 20) || 'ativa'
      const trialAte = asTrimmed(reqData.trial_ate, 20)

      if (!targetId) {
        return { status: 400, payload: { error: 'Informe o psicólogo.' } }
      }
      if (!Number.isFinite(valorRaw) || valorRaw < 0) {
        return { status: 400, payload: { error: 'Valor de mensalidade inválido.' } }
      }
      if (!['trial', 'ativa', 'atrasada', 'cancelada', 'isenta'].includes(statusAssinatura)) {
        return { status: 400, payload: { error: 'Status de assinatura inválido.' } }
      }
      const diaVencimento = Math.min(28, Math.max(1, Number.isFinite(diaRaw) ? diaRaw : 10))

      const { rows: targetRows } = await pool.query<ActorRecord>(
        `SELECT id, email, role FROM public.psicologos WHERE id = $1`,
        [targetId],
      )
      const target = targetRows[0]
      if (!target || target.role !== 'psicologo') {
        return { status: 404, payload: { error: 'Psicólogo não encontrado.' } }
      }

      await pool.query(
        `UPDATE public.psicologos
         SET plano_nome = $1,
             valor_mensalidade = $2,
             dia_vencimento = $3,
             status_assinatura = $4,
             trial_ate = $5
         WHERE id = $6`,
        [planoNome, valorRaw, diaVencimento, statusAssinatura, trialAte || null, target.id],
      )

      await logAudit(
        pool,
        actor,
        'configurar_assinatura_psicologo',
        { id: target.id, email: target.email },
        { plano_nome: planoNome, valor_mensalidade: valorRaw, dia_vencimento: diaVencimento, status_assinatura: statusAssinatura },
      )

      return { status: 200, payload: { ok: true } }
    }

    // ------------------------------------------------------------------------
    // 10. GERAR MENSALIDADES DO MÊS EM LOTE — EXCLUSIVO SUPER ADMIN (KEVIN)
    // ------------------------------------------------------------------------
    if (acao === 'gerar_cobrancas_mes') {
      if (!actorIsSuperAdmin) {
        return {
          status: 403,
          payload: { error: 'Controle financeiro SaaS exclusivo do Administrador Principal.' },
        }
      }

      const competencia = asTrimmed(reqData.competencia, 7)
      if (!competencia || !/^\d{4}-\d{2}$/.test(competencia)) {
        return { status: 400, payload: { error: 'Informe uma competência válida no formato AAAA-MM.' } }
      }

      const [yearStr, monthStr] = competencia.split('-')
      const { rows: elegiveis } = await pool.query<{
        id: string
        nome: string
        email: string
        plano_nome: string
        valor_mensalidade: number
        dia_vencimento: number
      }>(
        `SELECT p.id, p.nome, p.email, p.plano_nome, p.valor_mensalidade::float8, p.dia_vencimento
         FROM public.psicologos p
         WHERE p.role = 'psicologo'
           AND p.status_conta = 'ativo'
           AND p.status_assinatura IN ('ativa', 'atrasada')
           AND p.valor_mensalidade > 0
           AND NOT EXISTS (
             SELECT 1 FROM public.cobrancas_assinatura c
             WHERE c.psicologo_id = p.id
               AND c.competencia = $1
               AND c.status <> 'cancelado'
           )`,
        [competencia],
      )

      if (elegiveis.length === 0) {
        return {
          status: 200,
          payload: { ok: true, criadas: 0 },
        }
      }

      const client = await pool.connect()
      try {
        await client.query('BEGIN')
        for (const p of elegiveis) {
          const day = String(Math.min(28, Math.max(1, p.dia_vencimento || 10))).padStart(2, '0')
          const dueDate = `${yearStr}-${monthStr}-${day}`
          const descricao = `Assinatura GimPsique — Plano ${p.plano_nome} (${monthStr}/${yearStr})`
          await client.query(
            `INSERT INTO public.cobrancas_assinatura
               (psicologo_id, competencia, descricao, valor, data_vencimento, status, criado_por)
             VALUES ($1, $2, $3, $4, $5::date, 'pendente', $6)`,
            [p.id, competencia, descricao, p.valor_mensalidade, dueDate, actor.id],
          )
        }

        await logAudit(
          client,
          actor,
          'gerar_cobrancas_mes',
          { id: null, email: null },
          { competencia, criadas: elegiveis.length },
        )
        await client.query('COMMIT')
        return { status: 200, payload: { ok: true, criadas: elegiveis.length } }
      } catch (err) {
        await client.query('ROLLBACK')
        throw err
      } finally {
        client.release()
      }
    }

    // ------------------------------------------------------------------------
    // 11. CRIAR COBRANÇA INDIVIDUAL — EXCLUSIVO SUPER ADMIN (KEVIN)
    // ------------------------------------------------------------------------
    if (acao === 'criar_cobranca_assinatura') {
      if (!actorIsSuperAdmin) {
        return {
          status: 403,
          payload: { error: 'Controle financeiro SaaS exclusivo do Administrador Principal.' },
        }
      }

      const psicologoId = asTrimmed(reqData.psicologo_id, 80)
      const competencia = asTrimmed(reqData.competencia, 7)
      const descricao = asTrimmed(reqData.descricao, 200)
      const valor = Number(reqData.valor)
      const dataVencimento = asTrimmed(reqData.data_vencimento, 20)
      const status = asTrimmed(reqData.status, 20) || 'pendente'
      const formaPagamento = asTrimmed(reqData.forma_pagamento, 30)
      const dataPagamento = asTrimmed(reqData.data_pagamento, 20)
      const observacoes = asTrimmed(reqData.observacoes, 400)

      if (!psicologoId || !competencia || !/^\d{4}-\d{2}$/.test(competencia) || !descricao || !dataVencimento) {
        return { status: 400, payload: { error: 'Preencha psicólogo, competência, descrição e vencimento.' } }
      }
      if (!Number.isFinite(valor) || valor < 0) {
        return { status: 400, payload: { error: 'Informe um valor válido.' } }
      }
      if (!['pendente', 'pago', 'atrasado', 'isento', 'cancelado'].includes(status)) {
        return { status: 400, payload: { error: 'Status de cobrança inválido.' } }
      }

      const { rows: targetRows } = await pool.query<ActorRecord>(
        `SELECT id, email, role FROM public.psicologos WHERE id = $1`,
        [psicologoId],
      )
      const target = targetRows[0]
      if (!target || target.role !== 'psicologo') {
        return { status: 404, payload: { error: 'Psicólogo não encontrado.' } }
      }

      const client = await pool.connect()
      try {
        await client.query('BEGIN')
        const numeroRecibo =
          status === 'pago' ? await gerarNumeroRecibo(client, competencia) : null
        const effectiveDataPag =
          status === 'pago' ? dataPagamento || new Date().toISOString().slice(0, 10) : null

        const inserted = await client.query<{ id: string }>(
          `INSERT INTO public.cobrancas_assinatura
             (psicologo_id, competencia, descricao, valor, data_vencimento, data_pagamento, status, forma_pagamento, numero_recibo, observacoes, criado_por)
           VALUES ($1, $2, $3, $4, $5::date, $6::date, $7, $8, $9, $10, $11)
           RETURNING id`,
          [
            target.id,
            competencia,
            descricao,
            valor,
            dataVencimento,
            effectiveDataPag,
            status,
            formaPagamento || null,
            numeroRecibo,
            observacoes,
            actor.id,
          ],
        )

        if (status === 'pago') {
          await client.query(
            `UPDATE public.psicologos SET status_assinatura = 'ativa' WHERE id = $1 AND status_assinatura IN ('trial', 'atrasada')`,
            [target.id],
          )
        }

        await logAudit(
          client,
          actor,
          'criar_cobranca_assinatura',
          { id: target.id, email: target.email },
          { cobranca_id: inserted.rows[0].id, competencia, valor, status },
        )
        await client.query('COMMIT')
        return { status: 201, payload: { ok: true, id: inserted.rows[0].id, numero_recibo: numeroRecibo } }
      } catch (err) {
        await client.query('ROLLBACK')
        throw err
      } finally {
        client.release()
      }
    }

    // ------------------------------------------------------------------------
    // 12. ATUALIZAR / DAR BAIXA EM COBRANÇA (gera recibo automático ao pagar)
    // ------------------------------------------------------------------------
    if (acao === 'atualizar_cobranca_assinatura') {
      if (!actorIsSuperAdmin) {
        return {
          status: 403,
          payload: { error: 'Controle financeiro SaaS exclusivo do Administrador Principal.' },
        }
      }

      const cobrancaId = asTrimmed(reqData.cobrancaId, 80)
      if (!cobrancaId) {
        return { status: 400, payload: { error: 'Informe a cobrança.' } }
      }

      const { rows: existingRows } = await pool.query<{
        id: string
        psicologo_id: string
        competencia: string
        status: string
        numero_recibo: string | null
        valor: number
        forma_pagamento: string | null
        data_pagamento: string | null
        observacoes: string | null
        psicologo_email: string
      }>(
        `SELECT c.*, p.email AS psicologo_email
         FROM public.cobrancas_assinatura c
         JOIN public.psicologos p ON p.id = c.psicologo_id
         WHERE c.id = $1`,
        [cobrancaId],
      )
      const current = existingRows[0]
      if (!current) {
        return { status: 404, payload: { error: 'Cobrança não encontrada.' } }
      }

      const novoStatus = asTrimmed(reqData.status, 20) || current.status
      if (!['pendente', 'pago', 'atrasado', 'isento', 'cancelado'].includes(novoStatus)) {
        return { status: 400, payload: { error: 'Status de cobrança inválido.' } }
      }

      const novoValor =
        reqData.valor !== undefined && Number.isFinite(Number(reqData.valor))
          ? Number(reqData.valor)
          : current.valor
      const novaForma =
        reqData.forma_pagamento !== undefined
          ? asTrimmed(reqData.forma_pagamento, 30)
          : current.forma_pagamento
      const novaObs =
        reqData.observacoes !== undefined
          ? asTrimmed(reqData.observacoes, 400)
          : current.observacoes

      const client = await pool.connect()
      try {
        await client.query('BEGIN')
        const numeroRecibo =
          novoStatus === 'pago'
            ? current.numero_recibo || (await gerarNumeroRecibo(client, current.competencia))
            : current.numero_recibo
        const novaDataPag =
          novoStatus === 'pago'
            ? asTrimmed(reqData.data_pagamento, 20) ||
              current.data_pagamento ||
              new Date().toISOString().slice(0, 10)
            : novoStatus === 'pendente' || novoStatus === 'atrasado'
              ? null
              : current.data_pagamento

        await client.query(
          `UPDATE public.cobrancas_assinatura
           SET status = $1,
               valor = $2,
               forma_pagamento = $3,
               data_pagamento = $4::date,
               numero_recibo = $5,
               observacoes = $6
           WHERE id = $7`,
          [novoStatus, novoValor, novaForma, novaDataPag, numeroRecibo, novaObs, current.id],
        )

        if (novoStatus === 'pago') {
          await client.query(
            `UPDATE public.psicologos SET status_assinatura = 'ativa' WHERE id = $1 AND status_assinatura IN ('trial', 'atrasada')`,
            [current.psicologo_id],
          )
        } else if (novoStatus === 'atrasado') {
          await client.query(
            `UPDATE public.psicologos SET status_assinatura = 'atrasada' WHERE id = $1 AND status_assinatura = 'ativa'`,
            [current.psicologo_id],
          )
        }

        await logAudit(
          client,
          actor,
          'atualizar_cobranca_assinatura',
          { id: current.psicologo_id, email: current.psicologo_email },
          { cobranca_id: current.id, status_novo: novoStatus, valor: novoValor, numero_recibo: numeroRecibo },
        )
        await client.query('COMMIT')
        return { status: 200, payload: { ok: true, numero_recibo: numeroRecibo } }
      } catch (err) {
        await client.query('ROLLBACK')
        throw err
      } finally {
        client.release()
      }
    }

    // ------------------------------------------------------------------------
    // 13. EXCLUIR COBRANÇA — EXCLUSIVO SUPER ADMIN (KEVIN)
    // ------------------------------------------------------------------------
    if (acao === 'excluir_cobranca_assinatura') {
      if (!actorIsSuperAdmin) {
        return {
          status: 403,
          payload: { error: 'Controle financeiro SaaS exclusivo do Administrador Principal.' },
        }
      }

      const cobrancaId = asTrimmed(reqData.cobrancaId, 80)
      if (!cobrancaId) {
        return { status: 400, payload: { error: 'Informe a cobrança.' } }
      }

      const { rows } = await pool.query<{ id: string; psicologo_id: string; competencia: string }>(
        `DELETE FROM public.cobrancas_assinatura WHERE id = $1 RETURNING id, psicologo_id, competencia`,
        [cobrancaId],
      )
      if (rows.length === 0) {
        return { status: 404, payload: { error: 'Cobrança não encontrada.' } }
      }

      await logAudit(
        pool,
        actor,
        'excluir_cobranca_assinatura',
        { id: rows[0].psicologo_id, email: null },
        { cobranca_id: rows[0].id, competencia: rows[0].competencia },
      )
      return { status: 200, payload: { ok: true } }
    }

    // ------------------------------------------------------------------------
    // 6. CRIAR COLABORADOR — EXCLUSIVO DO SUPER ADMIN (KEVIN)
    //    Colaboradores JAMAIS recebem role super_admin!
    // ------------------------------------------------------------------------
    if (acao === 'criar_colaborador') {
      if (!actorIsSuperAdmin) {
        return {
          status: 403,
          payload: { error: 'Apenas o administrador principal (Kevin Gimenes) pode cadastrar colaboradores.' },
        }
      }

      const nome = asTrimmed(reqData.nome, 140)
      const email = asTrimmed(reqData.email, 160)?.toLowerCase() ?? null
      const senha = asTrimmed(reqData.senha, 128) || generateStrongTempPassword()
      const permissoes = sanitizePermissoes(reqData.permissoes)
      const observacao = asTrimmed(reqData.observacao_admin, 400)

      if (!nome || !email || !email.includes('@')) {
        return { status: 400, payload: { error: 'Informe nome e um e-mail válido para o colaborador.' } }
      }
      if (email === SUPER_ADMIN_EMAIL) {
        return { status: 400, payload: { error: 'Este e-mail pertence ao administrador principal.' } }
      }
      if (senha.length < 9) {
        return { status: 400, payload: { error: 'A senha inicial deve ter no mínimo 9 caracteres.' } }
      }

      const hashedPassword = hashBetterAuthPassword(senha)
      const client = await pool.connect()
      try {
        await client.query('BEGIN')

        const dupCheck = await client.query(
          `SELECT id FROM neon_auth."user" WHERE lower(email) = $1 LIMIT 1`,
          [email],
        )
        if (dupCheck.rowCount && dupCheck.rowCount > 0) {
          await client.query('ROLLBACK')
          return {
            status: 409,
            payload: { error: 'Já existe uma conta cadastrada com este e-mail.' },
          }
        }

        const userInsert = await client.query<{ id: string }>(
          `INSERT INTO neon_auth."user" (id, name, email, "emailVerified", role, banned, "createdAt", "updatedAt")
           VALUES (gen_random_uuid(), $1, $2, true, 'user', false, now(), now())
           RETURNING id::text`,
          [nome, email],
        )
        const newUserId = userInsert.rows[0].id

        await client.query(
          `INSERT INTO neon_auth.account (id, "accountId", "providerId", "userId", password, "createdAt", "updatedAt")
           VALUES (gen_random_uuid(), $1, 'credential', $1::uuid, $2, now(), now())`,
          [newUserId, hashedPassword],
        )

        const psicInsert = await client.query<{ id: string }>(
          `INSERT INTO public.psicologos
             (auth_user_id, nome, email, role, status_conta, permissoes_colaborador, aprovado_por, aprovado_em, observacao_admin)
           VALUES ($1, $2, $3, 'colaborador', 'ativo', $4::jsonb, $5, now(), $6)
           RETURNING id`,
          [newUserId, nome, email, JSON.stringify(permissoes), actor.id, observacao],
        )

        await logAudit(
          client,
          actor,
          'criar_colaborador',
          { id: psicInsert.rows[0].id, email },
          { nome, permissoes },
        )
        await client.query('COMMIT')

        return {
          status: 201,
          payload: {
            ok: true,
            email,
            senhaInicial: senha,
          },
        }
      } catch (err) {
        await client.query('ROLLBACK')
        throw err
      } finally {
        client.release()
      }
    }

    // ------------------------------------------------------------------------
    // 7. ATUALIZAR COLABORADOR — EXCLUSIVO DO SUPER ADMIN (KEVIN)
    // ------------------------------------------------------------------------
    if (acao === 'atualizar_colaborador') {
      if (!actorIsSuperAdmin) {
        return {
          status: 403,
          payload: { error: 'Apenas o administrador principal pode gerenciar colaboradores.' },
        }
      }

      const targetId = asTrimmed(reqData.targetId, 80)
      if (!targetId) {
        return { status: 400, payload: { error: 'Informe o colaborador.' } }
      }

      const { rows: targetRows } = await pool.query<ActorRecord>(
        `SELECT id, auth_user_id, nome, email, role, status_conta, permissoes_colaborador
         FROM public.psicologos WHERE id = $1`,
        [targetId],
      )
      const target = targetRows[0]
      if (!target || target.role !== 'colaborador') {
        return { status: 404, payload: { error: 'Colaborador não encontrado.' } }
      }

      const novoStatus =
        reqData.status_conta === 'bloqueado' || reqData.status_conta === 'ativo'
          ? reqData.status_conta
          : target.status_conta
      const novasPermissoes = reqData.permissoes
        ? sanitizePermissoes(reqData.permissoes)
        : sanitizePermissoes(target.permissoes_colaborador)

      const client = await pool.connect()
      try {
        await client.query('BEGIN')
        await client.query(
          `UPDATE public.psicologos
           SET status_conta = $1, permissoes_colaborador = $2::jsonb
           WHERE id = $3 AND role = 'colaborador'`,
          [novoStatus, JSON.stringify(novasPermissoes), target.id],
        )

        if (novoStatus === 'bloqueado') {
          await client.query(
            `UPDATE neon_auth."user" SET banned = true, "banReason" = 'Acesso de colaborador suspenso pelo administrador principal.', "updatedAt" = now() WHERE id = $1::uuid`,
            [target.auth_user_id],
          )
          await client.query(`DELETE FROM neon_auth.session WHERE "userId" = $1::uuid`, [
            target.auth_user_id,
          ])
        } else {
          await client.query(
            `UPDATE neon_auth."user" SET banned = false, "banReason" = NULL, "updatedAt" = now() WHERE id = $1::uuid`,
            [target.auth_user_id],
          )
        }

        await logAudit(
          client,
          actor,
          'atualizar_colaborador',
          { id: target.id, email: target.email },
          { status_conta: novoStatus, permissoes: novasPermissoes },
        )
        await client.query('COMMIT')
        return { status: 200, payload: { ok: true } }
      } catch (err) {
        await client.query('ROLLBACK')
        throw err
      } finally {
        client.release()
      }
    }

    // ------------------------------------------------------------------------
    // 8. REMOVER COLABORADOR — EXCLUSIVO DO SUPER ADMIN (KEVIN)
    // ------------------------------------------------------------------------
    if (acao === 'remover_colaborador') {
      if (!actorIsSuperAdmin) {
        return {
          status: 403,
          payload: { error: 'Apenas o administrador principal pode remover colaboradores.' },
        }
      }

      const targetId = asTrimmed(reqData.targetId, 80)
      if (!targetId) {
        return { status: 400, payload: { error: 'Informe o colaborador a remover.' } }
      }

      const { rows: targetRows } = await pool.query<ActorRecord>(
        `SELECT id, auth_user_id, nome, email, role, status_conta FROM public.psicologos WHERE id = $1`,
        [targetId],
      )
      const target = targetRows[0]
      if (!target || target.role !== 'colaborador') {
        return { status: 404, payload: { error: 'Colaborador não encontrado.' } }
      }

      const client = await pool.connect()
      try {
        await client.query('BEGIN')
        await logAudit(
          client,
          actor,
          'remover_colaborador',
          { id: target.id, email: target.email },
          { nome: target.nome },
        )
        await client.query(`DELETE FROM public.psicologos WHERE id = $1 AND role = 'colaborador'`, [
          target.id,
        ])
        await client.query(`DELETE FROM neon_auth.session WHERE "userId" = $1::uuid`, [
          target.auth_user_id,
        ])
        await client.query(`DELETE FROM neon_auth.account WHERE "userId" = $1::uuid`, [
          target.auth_user_id,
        ])
        await client.query(`DELETE FROM neon_auth."user" WHERE id = $1::uuid`, [
          target.auth_user_id,
        ])
        await client.query('COMMIT')
        return { status: 200, payload: { ok: true } }
      } catch (err) {
        await client.query('ROLLBACK')
        throw err
      } finally {
        client.release()
      }
    }

    // ------------------------------------------------------------------------
    // 9. CONFIGURAR PLANO / ASSINATURA DO PSICÓLOGO — EXCLUSIVO SUPER ADMIN (KEVIN)
    // ------------------------------------------------------------------------
    if (acao === 'configurar_assinatura_psicologo') {
      if (!actorIsSuperAdmin) {
        return {
          status: 403,
          payload: { error: 'Controle financeiro SaaS exclusivo do Administrador Principal.' },
        }
      }

      const targetId = asTrimmed(reqData.targetId, 80)
      const planoNome = asTrimmed(reqData.plano_nome, 80) || 'Profissional'
      const valorRaw = Number(reqData.valor_mensalidade)
      const diaRaw = Number.parseInt(String(reqData.dia_vencimento ?? 10), 10)
      const statusAssinatura = asTrimmed(reqData.status_assinatura, 20) || 'ativa'
      const trialAte = asTrimmed(reqData.trial_ate, 20)

      if (!targetId) {
        return { status: 400, payload: { error: 'Informe o psicólogo.' } }
      }
      if (!Number.isFinite(valorRaw) || valorRaw < 0) {
        return { status: 400, payload: { error: 'Valor de mensalidade inválido.' } }
      }
      if (!['trial', 'ativa', 'atrasada', 'cancelada', 'isenta'].includes(statusAssinatura)) {
        return { status: 400, payload: { error: 'Status de assinatura inválido.' } }
      }
      const diaVencimento = Math.min(28, Math.max(1, Number.isFinite(diaRaw) ? diaRaw : 10))

      const { rows: targetRows } = await pool.query<ActorRecord>(
        `SELECT id, email, role FROM public.psicologos WHERE id = $1`,
        [targetId],
      )
      const target = targetRows[0]
      if (!target || target.role !== 'psicologo') {
        return { status: 404, payload: { error: 'Psicólogo não encontrado.' } }
      }

      await pool.query(
        `UPDATE public.psicologos
         SET plano_nome = $1,
             valor_mensalidade = $2,
             dia_vencimento = $3,
             status_assinatura = $4,
             trial_ate = $5
         WHERE id = $6`,
        [planoNome, valorRaw, diaVencimento, statusAssinatura, trialAte || null, target.id],
      )

      await logAudit(
        pool,
        actor,
        'configurar_assinatura_psicologo',
        { id: target.id, email: target.email },
        { plano_nome: planoNome, valor_mensalidade: valorRaw, dia_vencimento: diaVencimento, status_assinatura: statusAssinatura },
      )

      return { status: 200, payload: { ok: true } }
    }

    // ------------------------------------------------------------------------
    // 10. GERAR MENSALIDADES DO MÊS EM LOTE — EXCLUSIVO SUPER ADMIN (KEVIN)
    // ------------------------------------------------------------------------
    if (acao === 'gerar_cobrancas_mes') {
      if (!actorIsSuperAdmin) {
        return {
          status: 403,
          payload: { error: 'Controle financeiro SaaS exclusivo do Administrador Principal.' },
        }
      }

      const competencia = asTrimmed(reqData.competencia, 7)
      if (!competencia || !/^\d{4}-\d{2}$/.test(competencia)) {
        return { status: 400, payload: { error: 'Informe uma competência válida no formato AAAA-MM.' } }
      }

      const [yearStr, monthStr] = competencia.split('-')
      const { rows: elegiveis } = await pool.query<{
        id: string
        nome: string
        email: string
        plano_nome: string
        valor_mensalidade: number
        dia_vencimento: number
      }>(
        `SELECT p.id, p.nome, p.email, p.plano_nome, p.valor_mensalidade::float8, p.dia_vencimento
         FROM public.psicologos p
         WHERE p.role = 'psicologo'
           AND p.status_conta = 'ativo'
           AND p.status_assinatura IN ('ativa', 'atrasada')
           AND p.valor_mensalidade > 0
           AND NOT EXISTS (
             SELECT 1 FROM public.cobrancas_assinatura c
             WHERE c.psicologo_id = p.id
               AND c.competencia = $1
               AND c.status <> 'cancelado'
           )`,
        [competencia],
      )

      if (elegiveis.length === 0) {
        return {
          status: 200,
          payload: { ok: true, criadas: 0 },
        }
      }

      const client = await pool.connect()
      try {
        await client.query('BEGIN')
        for (const p of elegiveis) {
          const day = String(Math.min(28, Math.max(1, p.dia_vencimento || 10))).padStart(2, '0')
          const dueDate = `${yearStr}-${monthStr}-${day}`
          const descricao = `Assinatura GimPsique — Plano ${p.plano_nome} (${monthStr}/${yearStr})`
          await client.query(
            `INSERT INTO public.cobrancas_assinatura
               (psicologo_id, competencia, descricao, valor, data_vencimento, status, criado_por)
             VALUES ($1, $2, $3, $4, $5::date, 'pendente', $6)`,
            [p.id, competencia, descricao, p.valor_mensalidade, dueDate, actor.id],
          )
        }

        await logAudit(
          client,
          actor,
          'gerar_cobrancas_mes',
          { id: null, email: null },
          { competencia, criadas: elegiveis.length },
        )
        await client.query('COMMIT')
        return { status: 200, payload: { ok: true, criadas: elegiveis.length } }
      } catch (err) {
        await client.query('ROLLBACK')
        throw err
      } finally {
        client.release()
      }
    }

    // ------------------------------------------------------------------------
    // 11. CRIAR COBRANÇA INDIVIDUAL — EXCLUSIVO SUPER ADMIN (KEVIN)
    // ------------------------------------------------------------------------
    if (acao === 'criar_cobranca_assinatura') {
      if (!actorIsSuperAdmin) {
        return {
          status: 403,
          payload: { error: 'Controle financeiro SaaS exclusivo do Administrador Principal.' },
        }
      }

      const psicologoId = asTrimmed(reqData.psicologo_id, 80)
      const competencia = asTrimmed(reqData.competencia, 7)
      const descricao = asTrimmed(reqData.descricao, 200)
      const valor = Number(reqData.valor)
      const dataVencimento = asTrimmed(reqData.data_vencimento, 20)
      const status = asTrimmed(reqData.status, 20) || 'pendente'
      const formaPagamento = asTrimmed(reqData.forma_pagamento, 30)
      const dataPagamento = asTrimmed(reqData.data_pagamento, 20)
      const observacoes = asTrimmed(reqData.observacoes, 400)

      if (!psicologoId || !competencia || !/^\d{4}-\d{2}$/.test(competencia) || !descricao || !dataVencimento) {
        return { status: 400, payload: { error: 'Preencha psicólogo, competência, descrição e vencimento.' } }
      }
      if (!Number.isFinite(valor) || valor < 0) {
        return { status: 400, payload: { error: 'Informe um valor válido.' } }
      }
      if (!['pendente', 'pago', 'atrasado', 'isento', 'cancelado'].includes(status)) {
        return { status: 400, payload: { error: 'Status de cobrança inválido.' } }
      }

      const { rows: targetRows } = await pool.query<ActorRecord>(
        `SELECT id, email, role FROM public.psicologos WHERE id = $1`,
        [psicologoId],
      )
      const target = targetRows[0]
      if (!target || target.role !== 'psicologo') {
        return { status: 404, payload: { error: 'Psicólogo não encontrado.' } }
      }

      const client = await pool.connect()
      try {
        await client.query('BEGIN')
        const numeroRecibo =
          status === 'pago' ? await gerarNumeroRecibo(client, competencia) : null
        const effectiveDataPag =
          status === 'pago' ? dataPagamento || new Date().toISOString().slice(0, 10) : null

        const inserted = await client.query<{ id: string }>(
          `INSERT INTO public.cobrancas_assinatura
             (psicologo_id, competencia, descricao, valor, data_vencimento, data_pagamento, status, forma_pagamento, numero_recibo, observacoes, criado_por)
           VALUES ($1, $2, $3, $4, $5::date, $6::date, $7, $8, $9, $10, $11)
           RETURNING id`,
          [
            target.id,
            competencia,
            descricao,
            valor,
            dataVencimento,
            effectiveDataPag,
            status,
            formaPagamento || null,
            numeroRecibo,
            observacoes,
            actor.id,
          ],
        )

        if (status === 'pago') {
          await client.query(
            `UPDATE public.psicologos SET status_assinatura = 'ativa' WHERE id = $1 AND status_assinatura IN ('trial', 'atrasada')`,
            [target.id],
          )
        }

        await logAudit(
          client,
          actor,
          'criar_cobranca_assinatura',
          { id: target.id, email: target.email },
          { cobranca_id: inserted.rows[0].id, competencia, valor, status },
        )
        await client.query('COMMIT')
        return { status: 201, payload: { ok: true, id: inserted.rows[0].id, numero_recibo: numeroRecibo } }
      } catch (err) {
        await client.query('ROLLBACK')
        throw err
      } finally {
        client.release()
      }
    }

    // ------------------------------------------------------------------------
    // 12. ATUALIZAR / DAR BAIXA EM COBRANÇA (gera recibo automático ao pagar)
    // ------------------------------------------------------------------------
    if (acao === 'atualizar_cobranca_assinatura') {
      if (!actorIsSuperAdmin) {
        return {
          status: 403,
          payload: { error: 'Controle financeiro SaaS exclusivo do Administrador Principal.' },
        }
      }

      const cobrancaId = asTrimmed(reqData.cobrancaId, 80)
      if (!cobrancaId) {
        return { status: 400, payload: { error: 'Informe a cobrança.' } }
      }

      const { rows: existingRows } = await pool.query<{
        id: string
        psicologo_id: string
        competencia: string
        status: string
        numero_recibo: string | null
        valor: number
        forma_pagamento: string | null
        data_pagamento: string | null
        observacoes: string | null
        psicologo_email: string
      }>(
        `SELECT c.*, p.email AS psicologo_email
         FROM public.cobrancas_assinatura c
         JOIN public.psicologos p ON p.id = c.psicologo_id
         WHERE c.id = $1`,
        [cobrancaId],
      )
      const current = existingRows[0]
      if (!current) {
        return { status: 404, payload: { error: 'Cobrança não encontrada.' } }
      }

      const novoStatus = asTrimmed(reqData.status, 20) || current.status
      if (!['pendente', 'pago', 'atrasado', 'isento', 'cancelado'].includes(novoStatus)) {
        return { status: 400, payload: { error: 'Status de cobrança inválido.' } }
      }

      const novoValor =
        reqData.valor !== undefined && Number.isFinite(Number(reqData.valor))
          ? Number(reqData.valor)
          : current.valor
      const novaForma =
        reqData.forma_pagamento !== undefined
          ? asTrimmed(reqData.forma_pagamento, 30)
          : current.forma_pagamento
      const novaObs =
        reqData.observacoes !== undefined
          ? asTrimmed(reqData.observacoes, 400)
          : current.observacoes

      const client = await pool.connect()
      try {
        await client.query('BEGIN')
        const numeroRecibo =
          novoStatus === 'pago'
            ? current.numero_recibo || (await gerarNumeroRecibo(client, current.competencia))
            : current.numero_recibo
        const novaDataPag =
          novoStatus === 'pago'
            ? asTrimmed(reqData.data_pagamento, 20) ||
              current.data_pagamento ||
              new Date().toISOString().slice(0, 10)
            : novoStatus === 'pendente' || novoStatus === 'atrasado'
              ? null
              : current.data_pagamento

        await client.query(
          `UPDATE public.cobrancas_assinatura
           SET status = $1,
               valor = $2,
               forma_pagamento = $3,
               data_pagamento = $4::date,
               numero_recibo = $5,
               observacoes = $6
           WHERE id = $7`,
          [novoStatus, novoValor, novaForma, novaDataPag, numeroRecibo, novaObs, current.id],
        )

        if (novoStatus === 'pago') {
          await client.query(
            `UPDATE public.psicologos SET status_assinatura = 'ativa' WHERE id = $1 AND status_assinatura IN ('trial', 'atrasada')`,
            [current.psicologo_id],
          )
        } else if (novoStatus === 'atrasado') {
          await client.query(
            `UPDATE public.psicologos SET status_assinatura = 'atrasada' WHERE id = $1 AND status_assinatura = 'ativa'`,
            [current.psicologo_id],
          )
        }

        await logAudit(
          client,
          actor,
          'atualizar_cobranca_assinatura',
          { id: current.psicologo_id, email: current.psicologo_email },
          { cobranca_id: current.id, status_novo: novoStatus, valor: novoValor, numero_recibo: numeroRecibo },
        )
        await client.query('COMMIT')
        return { status: 200, payload: { ok: true, numero_recibo: numeroRecibo } }
      } catch (err) {
        await client.query('ROLLBACK')
        throw err
      } finally {
        client.release()
      }
    }

    // ------------------------------------------------------------------------
    // 13. EXCLUIR COBRANÇA — EXCLUSIVO SUPER ADMIN (KEVIN)
    // ------------------------------------------------------------------------
    if (acao === 'excluir_cobranca_assinatura') {
      if (!actorIsSuperAdmin) {
        return {
          status: 403,
          payload: { error: 'Controle financeiro SaaS exclusivo do Administrador Principal.' },
        }
      }

      const cobrancaId = asTrimmed(reqData.cobrancaId, 80)
      if (!cobrancaId) {
        return { status: 400, payload: { error: 'Informe a cobrança.' } }
      }

      const { rows } = await pool.query<{ id: string; psicologo_id: string; competencia: string }>(
        `DELETE FROM public.cobrancas_assinatura WHERE id = $1 RETURNING id, psicologo_id, competencia`,
        [cobrancaId],
      )
      if (rows.length === 0) {
        return { status: 404, payload: { error: 'Cobrança não encontrada.' } }
      }

      await logAudit(
        pool,
        actor,
        'excluir_cobranca_assinatura',
        { id: rows[0].psicologo_id, email: null },
        { cobranca_id: rows[0].id, competencia: rows[0].competencia },
      )
      return { status: 200, payload: { ok: true } }
    }

    // ------------------------------------------------------------------------
    // 14. LIBERAR ACESSO MANUAL POR X DIAS (EXCLUSIVO SUPER ADMIN)
    //     Soma a partir de hoje ou do paid_until atual, o que for maior — nunca encurta.
    // ------------------------------------------------------------------------
    if (acao === 'liberar_acesso_dias') {
      if (!actorIsSuperAdmin) {
        return {
          status: 403,
          payload: { error: 'Somente o administrador principal pode liberar dias de acesso.' },
        }
      }

      const targetId = asTrimmed(reqData.targetId, 80)
      const dias = Math.floor(Number(reqData.dias))
      const motivo = asTrimmed(reqData.motivo, 300)

      if (!targetId || !Number.isFinite(dias) || dias < 1 || dias > 3650) {
        return {
          status: 400,
          payload: { error: 'Informe uma quantidade válida de dias (entre 1 e 3650).' },
        }
      }

      const client = await pool.connect()
      try {
        await client.query('BEGIN')
        const targetRes = await client.query<{
          id: string
          auth_user_id: string
          nome: string
          email: string
          role: string
          paid_until: string | null
        }>(
          `SELECT id, auth_user_id, nome, email, role, paid_until
           FROM public.psicologos
           WHERE id = $1 AND role = 'psicologo'
           FOR UPDATE`,
          [targetId],
        )
        const target = targetRes.rows[0]
        if (!target) {
          await client.query('ROLLBACK')
          return { status: 404, payload: { error: 'Conta de psicólogo não encontrada.' } }
        }

        const updateRes = await client.query<{ paid_until: string }>(
          `UPDATE public.psicologos
           SET
             paid_until = GREATEST(COALESCE(paid_until, NOW()), NOW()) + ($2::text || ' days')::interval,
             status_conta = 'ativo',
             status_assinatura = 'ativa',
             updated_at = NOW()
           WHERE id = $1
           RETURNING paid_until`,
          [target.id, dias],
        )
        const newPaidUntil = updateRes.rows[0]?.paid_until ?? null

        await client.query(
          `UPDATE neon_auth."user" SET banned = false, "banReason" = NULL, "updatedAt" = now() WHERE id = $1::uuid`,
          [target.auth_user_id],
        )

        // Se for conta principal de clínica centralizada, estende também os psicólogos afiliados ativos
        if (newPaidUntil) {
          await client.query(
            `UPDATE public.psicologos p
             SET paid_until = GREATEST(COALESCE(p.paid_until, $1::timestamptz), $1::timestamptz),
                 status_assinatura = 'ativa',
                 status_conta = 'ativo',
                 updated_at = NOW()
             FROM public.clinicas c
             JOIN public.clinica_membros m ON m.clinica_id = c.id
             WHERE c.dono_psicologo_id = $2
               AND c.modo_cobranca = 'centralizada'
               AND m.psicologo_id = p.id
               AND m.status = 'ativo'
               AND m.papel = 'psicologo_afiliado'`,
            [newPaidUntil, target.id],
          )
          await client.query(
            `UPDATE public.clinicas SET aviso_pagamento_falho_em = NULL, updated_at = NOW()
             WHERE dono_psicologo_id = $1`,
            [target.id],
          )
        }

        await client.query(
          `INSERT INTO public.assinatura_eventos
             (psicologo_id, tipo, descricao, dias_adicionados, ator_email, metadata)
           VALUES ($1, 'liberacao_manual', $2, $3, $4, $5::jsonb)`,
          [
            target.id,
            motivo
              ? `Liberação manual de +${dias} dia(s) (${motivo})`
              : `Liberação manual de +${dias} dia(s) pelo administrador`,
            dias,
            actor.email,
            JSON.stringify({
              paid_until_anterior: target.paid_until,
              paid_until_novo: newPaidUntil,
              motivo,
            }),
          ],
        )

        await logAudit(
          client,
          actor,
          'liberar_acesso_dias',
          { id: target.id, email: target.email },
          {
            dias,
            paid_until_anterior: target.paid_until,
            paid_until_novo: newPaidUntil,
            motivo,
          },
        )

        await client.query('COMMIT')
        return {
          status: 200,
          payload: { ok: true, paid_until: newPaidUntil, dias },
        }
      } catch (err) {
        await client.query('ROLLBACK').catch(() => undefined)
        throw err
      } finally {
        client.release()
      }
    }

    // ------------------------------------------------------------------------
    // 15. DEFINIR DESCONTO (%) NA PRÓXIMA FATURA (EXCLUSIVO SUPER ADMIN)
    //     Vale somente para a próxima cobrança do Asaas; consumido ao pagar.
    // ------------------------------------------------------------------------
    if (acao === 'definir_desconto_proxima_fatura') {
      if (!actorIsSuperAdmin) {
        return {
          status: 403,
          payload: { error: 'Somente o administrador principal pode conceder descontos.' },
        }
      }

      const targetId = asTrimmed(reqData.targetId, 80)
      const descontoRaw = Number(reqData.desconto_percent)
      const motivo = asTrimmed(reqData.motivo, 300)

      if (!targetId || !Number.isFinite(descontoRaw) || descontoRaw < 0 || descontoRaw > 99) {
        return {
          status: 400,
          payload: { error: 'Informe uma porcentagem de desconto válida entre 0% e 99%.' },
        }
      }
      const desconto = Math.round(descontoRaw * 100) / 100

      const { rows: targetRows } = await pool.query<{
        id: string
        email: string
        valor_mensalidade: string | number
        desconto_proxima_fatura_percent: string | number
      }>(
        `SELECT id, email, valor_mensalidade, desconto_proxima_fatura_percent
         FROM public.psicologos
         WHERE id = $1 AND role = 'psicologo'`,
        [targetId],
      )
      const target = targetRows[0]
      if (!target) {
        return { status: 404, payload: { error: 'Conta de psicólogo não encontrada.' } }
      }

      const valorBase = Number(target.valor_mensalidade ?? 49) || 49
      const valorComDesconto = Math.max(5, Math.round(valorBase * (1 - desconto / 100) * 100) / 100)

      await pool.query(
        `UPDATE public.psicologos
         SET desconto_proxima_fatura_percent = $1, updated_at = NOW()
         WHERE id = $2`,
        [desconto, target.id],
      )

      await pool.query(
        `INSERT INTO public.assinatura_eventos
           (psicologo_id, tipo, descricao, desconto_percent, valor, ator_email, metadata)
         VALUES ($1, 'desconto_concedido', $2, $3, $4, $5, $6::jsonb)`,
        [
          target.id,
          desconto > 0
            ? `Desconto de ${desconto}% concedido para a próxima fatura (valor: R$ ${valorComDesconto
                .toFixed(2)
                .replace('.', ',')})${motivo ? ` — ${motivo}` : ''}`
            : `Desconto da próxima fatura removido (volta ao preço cheio R$ ${valorBase
                .toFixed(2)
                .replace('.', ',')})`,
          desconto,
          valorComDesconto,
          actor.email,
          JSON.stringify({ motivo, valor_base: valorBase }),
        ],
      )

      await logAudit(
        pool,
        actor,
        'definir_desconto_proxima_fatura',
        { id: target.id, email: target.email },
        {
          desconto_anterior: Number(target.desconto_proxima_fatura_percent ?? 0),
          desconto_novo: desconto,
          valor_com_desconto: valorComDesconto,
          motivo,
        },
      )

      return {
        status: 200,
        payload: { ok: true, desconto_percent: desconto, valor_com_desconto: valorComDesconto },
      }
    }

    // ------------------------------------------------------------------------
    // 16. LISTAR HISTÓRICO COMPLETO DE UMA CONTA (EXCLUSIVO SUPER ADMIN)
    // ------------------------------------------------------------------------
    if (acao === 'listar_historico_conta') {
      if (!actorIsSuperAdmin) {
        return {
          status: 403,
          payload: { error: 'Somente o administrador principal pode ver o histórico completo da conta.' },
        }
      }

      const targetId = asTrimmed(reqData.targetId, 80)
      if (!targetId) {
        return { status: 400, payload: { error: 'Informe a conta desejada.' } }
      }

      const [profRes, eventosRes] = await Promise.all([
        pool.query(
          `SELECT id, nome, email, status_conta, status_assinatura, valor_mensalidade,
                  trial_ends_at, trial_ate, paid_until, desconto_proxima_fatura_percent, created_at
           FROM public.psicologos
           WHERE id = $1 AND role = 'psicologo'
           LIMIT 1`,
          [targetId],
        ),
        pool.query(
          `SELECT id, tipo, descricao, valor, forma_pagamento, dias_adicionados,
                  desconto_percent, ator_email, created_at
           FROM public.assinatura_eventos
           WHERE psicologo_id = $1
           ORDER BY created_at DESC
           LIMIT 100`,
          [targetId],
        ),
      ])

      if (profRes.rows.length === 0) {
        return { status: 404, payload: { error: 'Conta não encontrada.' } }
      }

      return {
        status: 200,
        payload: {
          ok: true,
          conta: profRes.rows[0],
          eventos: eventosRes.rows,
        },
      }
    }

    // ------------------------------------------------------------------------
    // 17. ATUALIZAR LIMITE MENSAL DE IA DE UM PSICÓLOGO (EXCLUSIVO SUPER ADMIN)
    // ------------------------------------------------------------------------
    if (acao === 'atualizar_limite_ia_psicologo') {
      if (!actorIsSuperAdmin) {
        return {
          status: 403,
          payload: {
            error: 'Somente o administrador principal pode alterar o limite de gerações de IA.',
          },
        }
      }

      const targetId = asTrimmed(reqData.targetId, 80)
      const limiteRaw = Number(reqData.limite)
      if (!targetId) {
        return { status: 400, payload: { error: 'Informe a conta do psicólogo.' } }
      }
      if (!Number.isInteger(limiteRaw) || limiteRaw < 0 || limiteRaw > 10000) {
        return {
          status: 400,
          payload: { error: 'Informe um limite mensal inteiro entre 0 e 10.000 gerações.' },
        }
      }

      const targetRes = await pool.query<{
        id: string
        email: string
        ia_limite_mensal: number | null
      }>(
        `SELECT id, email, ia_limite_mensal
         FROM public.psicologos
         WHERE id = $1 AND role = 'psicologo'
         LIMIT 1`,
        [targetId],
      )
      const target = targetRes.rows[0]
      if (!target) {
        return { status: 404, payload: { error: 'Psicólogo não encontrado.' } }
      }

      await pool.query(
        `UPDATE public.psicologos
         SET ia_limite_mensal = $1, updated_at = NOW()
         WHERE id = $2`,
        [limiteRaw, target.id],
      )

      await logAudit(
        pool,
        actor,
        'atualizar_limite_ia_psicologo',
        { id: target.id, email: target.email },
        {
          limite_anterior: target.ia_limite_mensal ?? 10,
          limite_novo: limiteRaw,
        },
      )

      return {
        status: 200,
        payload: { ok: true, ia_limite_mensal: limiteRaw },
      }
    }

    // ------------------------------------------------------------------------
    // 18. ATUALIZAR LIMITE PADRÃO GLOBAL DE IA (EXCLUSIVO SUPER ADMIN)
    // ------------------------------------------------------------------------
    if (acao === 'atualizar_limite_ia_padrao') {
      if (!actorIsSuperAdmin) {
        return {
          status: 403,
          payload: {
            error: 'Somente o administrador principal pode alterar o limite padrão global de IA.',
          },
        }
      }

      const limiteRaw = Number(reqData.limite)
      const aplicarEmTodas = Boolean(reqData.aplicar_em_todas_contas)
      if (!Number.isInteger(limiteRaw) || limiteRaw < 0 || limiteRaw > 10000) {
        return {
          status: 400,
          payload: { error: 'Informe um limite mensal inteiro entre 0 e 10.000 gerações.' },
        }
      }

      await pool.query(
        `INSERT INTO public.configuracoes_sistema (chave, valor_texto, updated_at)
         VALUES ('ia_limite_mensal_padrao', $1, NOW())
         ON CONFLICT (chave)
         DO UPDATE SET valor_texto = EXCLUDED.valor_texto, updated_at = NOW()`,
        [String(limiteRaw)],
      )

      let contasAtualizadas = 0
      if (aplicarEmTodas) {
        const updRes = await pool.query(
          `UPDATE public.psicologos
           SET ia_limite_mensal = $1, updated_at = NOW()
           WHERE role = 'psicologo'`,
          [limiteRaw],
        )
        contasAtualizadas = updRes.rowCount ?? 0
      }

      await logAudit(
        pool,
        actor,
        'atualizar_limite_ia_padrao',
        { id: null, email: null },
        {
          limite_novo: limiteRaw,
          aplicar_em_todas_contas: aplicarEmTodas,
          contas_atualizadas: contasAtualizadas,
        },
      )

      return {
        status: 200,
        payload: {
          ok: true,
          ia_limite_padrao: limiteRaw,
          contas_atualizadas: contasAtualizadas,
        },
      }
    }

    // ------------------------------------------------------------------------
    // 18B. ATUALIZAR LIMITE DIÁRIO DA THAMI (INDIVIDUAL E GLOBAL — SUPER ADMIN)
    // ------------------------------------------------------------------------
    if (acao === 'atualizar_limite_thami_psicologo') {
      if (!actorIsSuperAdmin) {
        return {
          status: 403,
          payload: { error: 'Somente o administrador principal pode alterar o limite da Thami.' },
        }
      }
      const targetId = typeof reqData.targetId === 'string' ? reqData.targetId.trim() : ''
      const limiteRaw = Number(reqData.limite)
      if (!targetId || !Number.isInteger(limiteRaw) || limiteRaw < 0 || limiteRaw > 500) {
        return {
          status: 400,
          payload: { error: 'Informe um limite diário inteiro entre 0 e 500 mensagens.' },
        }
      }
      const targetRes = await pool.query<{ id: string; email: string; thami_limite_diario: number | null }>(
        `SELECT id, email, thami_limite_diario FROM public.psicologos WHERE id = $1 AND role = 'psicologo' LIMIT 1`,
        [targetId],
      )
      const target = targetRes.rows[0]
      if (!target) {
        return { status: 404, payload: { error: 'Psicólogo não encontrado.' } }
      }
      await pool.query(
        `UPDATE public.psicologos SET thami_limite_diario = $1, updated_at = NOW() WHERE id = $2`,
        [limiteRaw, target.id],
      )
      await logAudit(
        pool,
        actor,
        'atualizar_limite_thami_psicologo',
        { id: target.id, email: target.email },
        { limite_anterior: target.thami_limite_diario ?? 20, limite_novo: limiteRaw },
      )
      return { status: 200, payload: { ok: true, thami_limite_diario: limiteRaw } }
    }

    if (acao === 'atualizar_limite_thami_padrao') {
      if (!actorIsSuperAdmin) {
        return {
          status: 403,
          payload: { error: 'Somente o administrador principal pode alterar o limite padrão da Thami.' },
        }
      }
      const limiteRaw = Number(reqData.limite)
      const aplicarEmTodas = Boolean(reqData.aplicar_em_todas_contas)
      if (!Number.isInteger(limiteRaw) || limiteRaw < 0 || limiteRaw > 500) {
        return {
          status: 400,
          payload: { error: 'Informe um limite diário inteiro entre 0 e 500 mensagens.' },
        }
      }
      await pool.query(
        `INSERT INTO public.configuracoes_sistema (chave, valor_texto, updated_at)
         VALUES ('thami_limite_diario_padrao', $1, NOW())
         ON CONFLICT (chave)
         DO UPDATE SET valor_texto = EXCLUDED.valor_texto, updated_at = NOW()`,
        [String(limiteRaw)],
      )
      let contasAtualizadas = 0
      if (aplicarEmTodas) {
        const updRes = await pool.query(
          `UPDATE public.psicologos SET thami_limite_diario = $1, updated_at = NOW() WHERE role = 'psicologo'`,
          [limiteRaw],
        )
        contasAtualizadas = updRes.rowCount ?? 0
      }
      await logAudit(
        pool,
        actor,
        'atualizar_limite_thami_padrao',
        { id: null, email: null },
        { limite_novo: limiteRaw, aplicar_em_todas_contas: aplicarEmTodas, contas_atualizadas: contasAtualizadas },
      )
      return {
        status: 200,
        payload: { ok: true, thami_limite_diario_padrao: limiteRaw, contas_atualizadas: contasAtualizadas },
      }
    }

    // ------------------------------------------------------------------------
    // 19. ATUALIZAR STATUS DE SUGESTÃO / RECLAMAÇÃO (EXCLUSIVO SUPER ADMIN)
    // ------------------------------------------------------------------------
    if (acao === 'atualizar_status_feedback') {
      if (!actorIsSuperAdmin) {
        return {
          status: 403,
          payload: {
            error: 'Somente o administrador principal pode gerenciar sugestões e reclamações.',
          },
        }
      }

      const feedbackId = asTrimmed(reqData.feedbackId, 80)
      const novoStatus = asTrimmed(reqData.status, 20)
      if (
        !feedbackId ||
        (novoStatus !== 'nova' && novoStatus !== 'lida' && novoStatus !== 'resolvida')
      ) {
        return {
          status: 400,
          payload: { error: 'Informe o identificador e um status válido (nova, lida ou resolvida).' },
        }
      }

      const { rows: updatedRows } = await pool.query<{
        id: string
        psicologo_id: string
        titulo: string
        status: string
      }>(
        `UPDATE public.feedbacks_usuarios
         SET status = $1,
             lida_em = CASE
               WHEN $1 IN ('lida', 'resolvida') THEN COALESCE(lida_em, NOW())
               ELSE NULL
             END,
             resolvida_em = CASE
               WHEN $1 = 'resolvida' THEN NOW()
               ELSE NULL
             END,
             updated_at = NOW()
         WHERE id = $2
         RETURNING id, psicologo_id, titulo, status`,
        [novoStatus, feedbackId],
      )

      const updated = updatedRows[0]
      if (!updated) {
        return { status: 404, payload: { error: 'Mensagem não encontrada.' } }
      }

      await logAudit(
        pool,
        actor,
        'atualizar_status_feedback',
        { id: updated.psicologo_id, email: null },
        { feedback_id: updated.id, titulo: updated.titulo, novo_status: updated.status },
      )

      return {
        status: 200,
        payload: { ok: true, id: updated.id, status: updated.status },
      }
    }

    // ------------------------------------------------------------------------
    // CONFIRMAR E-MAIL MANUALMENTE (DESTRAVA CONTAS QUE CAÍRAM NO SPAM OU PENDENTES)
    // ------------------------------------------------------------------------
    if (acao === 'confirmar_email_manual') {
      if (!hasColabPermission(actor, 'pode_aprovar_psicologos')) {
        return {
          status: 403,
          payload: { error: 'Você não tem permissão para confirmar e-mails manualmente.' },
        }
      }

      const targetId = asTrimmed(reqData.targetId, 80)
      if (!targetId) {
        return { status: 400, payload: { error: 'Psicólogo inválido.' } }
      }

      const { rows: targetRows } = await pool.query<ActorRecord>(
        `SELECT id, auth_user_id, nome, email, role, status_conta
         FROM public.psicologos
         WHERE id = $1`,
        [targetId],
      )
      const target = targetRows[0]
      if (!target) {
        return { status: 404, payload: { error: 'Psicólogo não encontrado.' } }
      }
      if (target.role !== 'psicologo' || target.email.toLowerCase() === SUPER_ADMIN_EMAIL) {
        return {
          status: 403,
          payload: { error: 'Esta ação é permitida apenas para contas de psicólogos.' },
        }
      }

      const client = await pool.connect()
      try {
        await client.query('BEGIN')
        await client.query(
          `UPDATE public.psicologos
           SET email_confirmado = true,
               email_confirmado_em = COALESCE(email_confirmado_em, NOW()),
               email_confirmacao_envio_status = 'confirmado_manual',
               updated_at = NOW()
           WHERE id = $1`,
          [target.id],
        )
        await client.query(
          `UPDATE neon_auth."user"
           SET "emailVerified" = true,
               "updatedAt" = NOW()
           WHERE id = $1::uuid`,
          [target.auth_user_id],
        )
        await client.query(
          `UPDATE public.codigos_verificacao_email
           SET usado_em = NOW()
           WHERE email = $1 AND finalidade = 'confirmacao_email' AND usado_em IS NULL`,
          [target.email.toLowerCase()],
        )
        await client.query('COMMIT')
      } catch (txErr) {
        await client.query('ROLLBACK').catch(() => {})
        throw txErr
      } finally {
        client.release()
      }

      await logAudit(
        pool,
        actor,
        'confirmar_email_manual',
        { id: target.id, email: target.email },
        { origem: 'painel_admin' },
      )

      return {
        status: 200,
        payload: {
          ok: true,
          message: `E-mail de ${target.nome} marcado como confirmado manualmente.`,
        },
      }
    }

    // ------------------------------------------------------------------------
    // PUBLICAR / ATUALIZAR NOVIDADES DE UMA VERSÃO DO SISTEMA (EXCLUSIVO DONO)
    // ------------------------------------------------------------------------
    if (acao === 'salvar_novidades_versao') {
      if (!actorIsSuperAdmin) {
        return {
          status: 403,
          payload: { error: 'Apenas o administrador principal pode publicar novidades de versão.' },
        }
      }

      const versao = asTrimmed(reqData.versao, 24)
      const titulo = asTrimmed(reqData.titulo, 120)
      const rawItens = Array.isArray(reqData.itens) ? reqData.itens : []
      const itens = rawItens
        .map((v) => (typeof v === 'string' ? v.trim().slice(0, 240) : ''))
        .filter((v) => v.length > 0)
        .slice(0, 6)

      if (!versao || !/^[0-9]+(\.[0-9]+)*$/.test(versao)) {
        return {
          status: 400,
          payload: { error: 'Informe um número de versão válido (ex.: 1.1, 1.2, 1.3).' },
        }
      }
      if (!titulo) {
        return {
          status: 400,
          payload: { error: 'Informe o título do comunicado (ex.: Novidades da versão 1.2).' },
        }
      }
      if (itens.length === 0) {
        return {
          status: 400,
          payload: { error: 'Adicione pelo menos 1 item curto descrevendo o que mudou.' },
        }
      }

      const client = await pool.connect()
      try {
        await client.query('BEGIN')
        await client.query(`UPDATE public.sistema_versoes_novidades SET ativa = false WHERE versao <> $1`, [
          versao,
        ])
        await client.query(
          `INSERT INTO public.sistema_versoes_novidades (versao, titulo, itens, ativa, publicada_em, updated_at)
           VALUES ($1, $2, $3::jsonb, true, NOW(), NOW())
           ON CONFLICT (versao) DO UPDATE SET
             titulo = EXCLUDED.titulo,
             itens = EXCLUDED.itens,
             ativa = true,
             publicada_em = NOW(),
             updated_at = NOW()`,
          [versao, titulo, JSON.stringify(itens)],
        )
        await client.query('COMMIT')
      } catch (txErr) {
        await client.query('ROLLBACK').catch(() => {})
        throw txErr
      } finally {
        client.release()
      }

      await logAudit(
        pool,
        actor,
        'publicar_novidades_versao',
        { id: null, email: null },
        { versao, titulo, total_itens: itens.length },
      )

      return {
        status: 200,
        payload: {
          ok: true,
          message: `Novidades da versão ${versao} publicadas! Aparecerão uma vez para cada psicólogo no próximo acesso.`,
        },
      }
    }

    // --- Prompt 29: Redundância, Backup fora do Neon e Vigia de Quedas (somente super_admin) ---
    if (acao === 'redundancia_painel') {
      if (!actorIsSuperAdmin) {
        return { status: 403, payload: { error: 'Somente o administrador principal acessa backups e monitor.' } }
      }
      const [backupsRes, monitorRes] = await Promise.all([
        pool.query(
          `SELECT id, origem, status, destino, blob_pathname, tamanho_bytes,
                  sha256_criptografado, criptografia, tabelas_incluidas,
                  total_registros, retencao_dias, erro_resumo, executado_por, created_at
           FROM public.sistema_backups_log
           ORDER BY created_at DESC
           LIMIT 20`,
        ),
        pool.query(
          `SELECT servico, status, latencia_ms, detalhe, falhou_desde,
                  ultima_checagem_em, ultimo_alerta_em, ultimo_normalizado_em
           FROM public.sistema_monitor_status
           ORDER BY servico ASC`,
        ),
      ])
      return {
        status: 200,
        payload: {
          ok: true,
          config: {
            blobConfigurado: Boolean(process.env.BLOB_READ_WRITE_TOKEN?.trim()),
            chaveCriptografiaConfigurada: Boolean(process.env.BACKUP_ENCRYPTION_KEY?.trim()),
            retencaoCopias: BACKUP_RETENTION_COPIES,
            horarioAutomatico: '03:00 (Brasília) — todos os dias',
            destino: 'Vercel Blob Privado (fora do Neon, região São Paulo)',
            criptografia: 'AES-256-GCM + gzip',
          },
          backups: backupsRes.rows,
          monitor: monitorRes.rows,
        },
      }
    }

    if (acao === 'executar_backup_agora') {
      if (!actorIsSuperAdmin) {
        return { status: 403, payload: { error: 'Somente o administrador principal pode gerar backup.' } }
      }
      const resBackup = await runEncryptedDatabaseBackupToBlob({
        pool,
        origem: 'manual_admin',
        executadoPor: actor.email,
      })
      await logAudit(
        pool,
        actor,
        'executar_backup_off_neon',
        { id: null, email: null },
        { ok: resBackup.ok, bytes: resBackup.bytes ?? 0, pathname: resBackup.pathname ?? null },
      )
      return {
        status: resBackup.ok ? 200 : 500,
        payload: resBackup.ok
          ? { ok: true, backup: resBackup }
          : { ok: false, error: resBackup.error || 'Falha ao executar backup criptografado.' },
      }
    }

    if (acao === 'baixar_backup_recente') {
      if (!actorIsSuperAdmin) {
        return { status: 403, payload: { error: 'Somente o administrador principal pode baixar backups.' } }
      }
      const latestRes = await pool.query<{
        id: string
        blob_pathname: string | null
        sha256_criptografado: string | null
        created_at: string
      }>(
        `SELECT id, blob_pathname, sha256_criptografado, created_at
         FROM public.sistema_backups_log
         WHERE status = 'sucesso' AND blob_pathname IS NOT NULL
         ORDER BY created_at DESC
         LIMIT 1`,
      )
      const latest = latestRes.rows[0]
      if (!latest?.blob_pathname) {
        return { status: 404, payload: { error: 'Ainda não há nenhum backup criptografado salvo.' } }
      }
      const buf = await downloadPrivateBackupFromBlob({ pathname: latest.blob_pathname })
      const filename = latest.blob_pathname.split('/').pop() || 'gimpsique-backup.json.gz.enc'
      await logAudit(
        pool,
        actor,
        'baixar_backup_off_neon',
        { id: null, email: null },
        { backup_id: latest.id, filename, bytes: buf.length },
      )
      return {
        status: 200,
        payload: {
          ok: true,
          filename,
          sha256: latest.sha256_criptografado,
          criadoEm: latest.created_at,
          bytes: buf.length,
          base64: buf.toString('base64'),
        },
      }
    }

    if (acao === 'checar_vigia_agora') {
      if (!actorIsSuperAdmin) {
        return { status: 403, payload: { error: 'Somente o administrador principal pode checar o monitor.' } }
      }
      const summary = await runHealthChecksAndAlerts({
        pool,
        resendApiKey: process.env.RESEND_API_KEY,
        asaasApiKey: process.env.ASAAS_API_KEY,
        sendEmails: true,
      })
      return { status: 200, payload: summary as unknown as Record<string, unknown> }
    }

    // ------------------------------------------------------------------------
    // PROMPT 32: DESCONTO DO KEVIN NA CLÍNICA TODA OU NUM ACESSO ESPECÍFICO
    // ------------------------------------------------------------------------
    if (acao === 'definir_desconto_clinica_ou_acesso') {
      if (!actorIsSuperAdmin) {
        return { status: 403, payload: { error: 'Somente o administrador principal pode conceder descontos.' } }
      }

      const escopo = asTrimmed(reqData.escopo, 20) // 'clinica' | 'acesso'
      const clinicaId = asTrimmed(reqData.clinicaId, 80)
      const psicologoId = asTrimmed(reqData.psicologoId, 80)
      const limpar = Boolean(reqData.limpar)
      const motivo = asTrimmed(reqData.motivo, 240)
      const dataInicio = asTrimmed(reqData.dataInicio, 10) || null
      const dataFim = asTrimmed(reqData.dataFim, 10) || null
      const valorFixoRaw =
        reqData.valorFixo !== null && reqData.valorFixo !== undefined && reqData.valorFixo !== ''
          ? Number(String(reqData.valorFixo).replace(',', '.'))
          : null
      const percentRaw =
        reqData.percentual !== null && reqData.percentual !== undefined && reqData.percentual !== ''
          ? Number(String(reqData.percentual).replace(',', '.'))
          : 0

      if (!limpar && !motivo) {
        return {
          status: 400,
          payload: { error: 'Informe o motivo do desconto (ex.: desconto por volume de acessos).' },
        }
      }
      if (dataInicio && !/^\d{4}-\d{2}-\d{2}$/.test(dataInicio)) {
        return { status: 400, payload: { error: 'Data de início inválida (use AAAA-MM-DD).' } }
      }
      if (dataFim && !/^\d{4}-\d{2}-\d{2}$/.test(dataFim)) {
        return { status: 400, payload: { error: 'Data de fim inválida (use AAAA-MM-DD).' } }
      }
      if (dataInicio && dataFim && dataFim < dataInicio) {
        return { status: 400, payload: { error: 'A data de fim não pode ser anterior à data de início.' } }
      }
      if (!limpar && valorFixoRaw !== null && (!Number.isFinite(valorFixoRaw) || valorFixoRaw < 0 || valorFixoRaw >= 49)) {
        return { status: 400, payload: { error: 'Informe um valor por acesso menor que R$ 49,00 (ex.: 45 ou 40).' } }
      }
      if (!limpar && (valorFixoRaw === null) && (!Number.isFinite(percentRaw) || percentRaw <= 0 || percentRaw > 100)) {
        return { status: 400, payload: { error: 'Informe um valor fixo por acesso (ex.: R$ 40) ou percentual de desconto (1% a 100%).' } }
      }

      const client = await pool.connect()
      try {
        await client.query('BEGIN')
        if (escopo === 'clinica') {
          if (!clinicaId) {
            await client.query('ROLLBACK')
            return { status: 400, payload: { error: 'Informe a clínica.' } }
          }
          const cRes = await client.query<{ id: string; nome: string; dono_psicologo_id: string }>(
            `UPDATE public.clinicas
             SET desconto_valor_fixo_acesso = $1,
                 desconto_percent = $2,
                 desconto_motivo = $3,
                 desconto_inicio = $4::date,
                 desconto_fim = $5::date,
                 updated_at = NOW()
             WHERE id = $6
             RETURNING id, nome, dono_psicologo_id`,
            [
              limpar ? null : valorFixoRaw,
              limpar ? 0 : valorFixoRaw !== null ? 0 : Math.round(percentRaw * 100) / 100,
              limpar ? null : motivo,
              limpar ? null : dataInicio,
              limpar ? null : dataFim,
              clinicaId,
            ],
          )
          if (cRes.rows.length === 0) {
            await client.query('ROLLBACK')
            return { status: 404, payload: { error: 'Clínica não encontrada.' } }
          }
          await client.query(
            `INSERT INTO public.clinica_auditoria (clinica_id, ator_psicologo_id, ator_nome, acao, alvo_nome, detalhes)
             VALUES ($1, $2, $3, $4, $5, $6::jsonb)`,
            [
              clinicaId,
              actor.id,
              actor.nome,
              limpar ? 'desconto_clinica_removido' : 'desconto_clinica_aplicado',
              cRes.rows[0].nome,
              JSON.stringify({ valor_fixo: valorFixoRaw, percentual: percentRaw, motivo, dataInicio, dataFim }),
            ],
          )
          await logAudit(
            client,
            actor,
            'definir_desconto_clinica',
            { id: cRes.rows[0].dono_psicologo_id, email: cRes.rows[0].nome },
            { clinicaId, limpar, valorFixo: valorFixoRaw, percentual: percentRaw, motivo, dataInicio, dataFim },
          )
          await client.query('COMMIT')
          return { status: 200, payload: { ok: true } }
        }

        // escopo === 'acesso'
        if (!psicologoId) {
          await client.query('ROLLBACK')
          return { status: 400, payload: { error: 'Informe o psicólogo.' } }
        }
        const pRes = await client.query<{ id: string; nome: string; email: string; clinica_id: string | null }>(
          `SELECT id, nome, email, clinica_id FROM public.psicologos WHERE id = $1 LIMIT 1`,
          [psicologoId],
        )
        const target = pRes.rows[0]
        if (!target) {
          await client.query('ROLLBACK')
          return { status: 404, payload: { error: 'Acesso não encontrado.' } }
        }

        const fixedToSave = limpar ? null : valorFixoRaw
        const pctToSave = limpar ? 0 : valorFixoRaw !== null ? 0 : Math.round(percentRaw * 100) / 100

        await client.query(
          `UPDATE public.psicologos
           SET desconto_valor_fixo = $1,
               desconto_motivo = $2,
               desconto_inicio = $3::date,
               desconto_fim = $4::date,
               desconto_proxima_fatura_percent = CASE WHEN $5::boolean THEN 0 ELSE desconto_proxima_fatura_percent END,
               updated_at = NOW()
           WHERE id = $6`,
          [fixedToSave, limpar ? null : motivo, limpar ? null : dataInicio, limpar ? null : dataFim, limpar, target.id],
        )

        const targetClinicaId = clinicaId || target.clinica_id
        if (targetClinicaId) {
          await client.query(
            `UPDATE public.clinica_membros
             SET valor_acesso_personalizado = $1,
                 desconto_percent = $2,
                 desconto_motivo = $3,
                 desconto_inicio = $4::date,
                 desconto_fim = $5::date,
                 updated_at = NOW()
             WHERE clinica_id = $6 AND psicologo_id = $7 AND status IN ('ativo', 'pausado')`,
            [
              fixedToSave,
              pctToSave,
              limpar ? null : motivo,
              limpar ? null : dataInicio,
              limpar ? null : dataFim,
              targetClinicaId,
              target.id,
            ],
          )
          await client.query(
            `INSERT INTO public.clinica_auditoria (clinica_id, ator_psicologo_id, ator_nome, acao, alvo_psicologo_id, alvo_nome, detalhes)
             VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb)`,
            [
              targetClinicaId,
              actor.id,
              actor.nome,
              limpar ? 'desconto_acesso_removido' : 'desconto_acesso_aplicado',
              target.id,
              target.nome,
              JSON.stringify({ valor_fixo: fixedToSave, percentual: pctToSave, motivo, dataInicio, dataFim }),
            ],
          )
        }

        await logAudit(
          client,
          actor,
          'definir_desconto_acesso',
          { id: target.id, email: target.email },
          { clinicaId: targetClinicaId, limpar, valorFixo: fixedToSave, percentual: pctToSave, motivo, dataInicio, dataFim },
        )
        await client.query('COMMIT')
        return { status: 200, payload: { ok: true } }
      } catch (err) {
        await client.query('ROLLBACK').catch(() => {})
        console.error('[GimPsique definir_desconto_clinica_ou_acesso]', err)
        return { status: 500, payload: { error: 'Não foi possível salvar o desconto agora.' } }
      } finally {
        client.release()
      }
    }

    // ------------------------------------------------------------------------
    // PROMPT 32: PAUSAR, REATIVAR OU DESLIGAR AFILIADO DE CLÍNICA NO ADMIN
    // ------------------------------------------------------------------------
    if (acao === 'alterar_status_membro_clinica') {
      if (!actorIsSuperAdmin) {
        return { status: 403, payload: { error: 'Somente o administrador principal pode alterar vínculos de clínica.' } }
      }
      const clinicaId = asTrimmed(reqData.clinicaId, 80)
      const psicologoId = asTrimmed(reqData.psicologoId, 80)
      const operacao = asTrimmed(reqData.operacao, 20) // 'pausar' | 'reativar' | 'desligar'

      if (!clinicaId || !psicologoId || !operacao || !['pausar', 'reativar', 'desligar'].includes(operacao)) {
        return { status: 400, payload: { error: 'Informe clínica, afiliado e operação válida.' } }
      }

      const client = await pool.connect()
      try {
        await client.query('BEGIN')
        const mRes = await client.query<{
          id: string
          papel: string
          auth_user_id: string
          nome: string
          email: string
        }>(
          `SELECT m.id, m.papel, p.auth_user_id, p.nome, p.email
           FROM public.clinica_membros m
           JOIN public.psicologos p ON p.id = m.psicologo_id
           WHERE m.clinica_id = $1 AND m.psicologo_id = $2 AND m.papel <> 'conta_principal' AND m.status IN ('ativo', 'pausado')
           FOR UPDATE`,
          [clinicaId, psicologoId],
        )
        const target = mRes.rows[0]
        if (!target) {
          await client.query('ROLLBACK')
          return { status: 404, payload: { error: 'Afiliado ativo ou pausado não encontrado nesta clínica.' } }
        }

        if (operacao === 'pausar') {
          await client.query(
            `UPDATE public.clinica_membros SET status = 'pausado', updated_at = NOW() WHERE id = $1`,
            [target.id],
          )
          await client.query(
            `UPDATE public.psicologos SET status_conta = 'bloqueado', updated_at = NOW() WHERE id = $1`,
            [psicologoId],
          )
          await client.query(`DELETE FROM neon_auth.session WHERE "userId" = $1::uuid`, [target.auth_user_id])
        } else if (operacao === 'reativar') {
          await client.query(
            `UPDATE public.clinica_membros SET status = 'ativo', updated_at = NOW() WHERE id = $1`,
            [target.id],
          )
          await client.query(
            `UPDATE public.psicologos SET status_conta = 'ativo', updated_at = NOW() WHERE id = $1`,
            [psicologoId],
          )
        } else {
          // desligar: secretária perde acesso; psicólogo mantém todos os pacientes/prontuários e vira autônomo!
          await client.query(
            `UPDATE public.clinica_membros
             SET status = 'desligado', desligado_em = NOW(), desligado_por_psicologo_id = $1,
                 sai_na_proxima_cobranca = TRUE, updated_at = NOW()
             WHERE id = $2`,
            [actor.id, target.id],
          )
          if (target.papel === 'secretaria') {
            await client.query(
              `UPDATE public.psicologos SET clinica_id = NULL, clinica_papel = NULL, status_conta = 'bloqueado', updated_at = NOW() WHERE id = $1`,
              [psicologoId],
            )
          } else {
            await client.query(
              `UPDATE public.psicologos SET clinica_id = NULL, clinica_papel = NULL, valor_mensalidade = 49, updated_at = NOW() WHERE id = $1`,
              [psicologoId],
            )
          }
          await client.query(`DELETE FROM neon_auth.session WHERE "userId" = $1::uuid`, [target.auth_user_id])
        }

        await client.query(
          `INSERT INTO public.clinica_auditoria (clinica_id, ator_psicologo_id, ator_nome, acao, alvo_psicologo_id, alvo_nome, detalhes)
           VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb)`,
          [clinicaId, actor.id, actor.nome, `admin_${operacao}_membro`, psicologoId, target.nome, JSON.stringify({ papel: target.papel })],
        )
        await logAudit(
          client,
          actor,
          `admin_${operacao}_membro_clinica`,
          { id: psicologoId, email: target.email },
          { clinicaId, papel: target.papel },
        )
        await client.query('COMMIT')
        return { status: 200, payload: { ok: true } }
      } catch (err) {
        await client.query('ROLLBACK').catch(() => {})
        console.error('[GimPsique alterar_status_membro_clinica]', err)
        return { status: 500, payload: { error: 'Não foi possível atualizar o status do afiliado agora.' } }
      } finally {
        client.release()
      }
    }

    // ------------------------------------------------------------------------
    // PROMPT 32: ENVIAR LINK PARA REDEFINIR A SENHA (NUNCA VER/TROCAR SENHA NA MÃO!)
    // ------------------------------------------------------------------------
    if (acao === 'enviar_link_redefinir_senha') {
      if (!hasColabPermission(actor, 'pode_resetar_senhas')) {
        return { status: 403, payload: { error: 'Você não tem permissão para enviar link de redefinição de senha.' } }
      }
      const targetId = asTrimmed(reqData.targetId, 80)
      if (!targetId) {
        return { status: 400, payload: { error: 'Informe o usuário alvo.' } }
      }

      const { rows: targetRows } = await pool.query<ActorRecord>(
        `SELECT id, auth_user_id, nome, email, role, status_conta FROM public.psicologos WHERE id = $1`,
        [targetId],
      )
      const target = targetRows[0]
      if (!target) {
        return { status: 404, payload: { error: 'Usuário não encontrado.' } }
      }
      if (target.role === 'super_admin' || target.email.toLowerCase() === SUPER_ADMIN_EMAIL) {
        return { status: 403, payload: { error: 'A conta principal do administrador não usa esta rota.' } }
      }

      const resendApiKey = process.env.RESEND_API_KEY?.trim()
      if (!resendApiKey) {
        return {
          status: 503,
          payload: {
            error:
              'O serviço de e-mail (Resend) não está configurado na Vercel para enviar o link de redefinição.',
          },
        }
      }

      const rawToken = randomBytes(32).toString('hex')
      const tokenHash = createHash('sha256').update(rawToken, 'utf8').digest('hex')
      const baseOrigin = (process.env.APP_URL?.trim() || 'https://www.gimpsique.com.br').replace(/\/+$/, '')
      const resetUrl = `${baseOrigin}/redefinir-senha?token=${rawToken}`
      const emailFrom = process.env.EMAIL_FROM?.trim() || 'GimPsique <nao-responder@gimpsique.com.br>'

      // Invalida links anteriores não usados do mesmo usuário
      await pool.query(
        `UPDATE public.password_reset_links
         SET usado_em = NOW()
         WHERE psicologo_id = $1 AND usado_em IS NULL`,
        [target.id],
      )

      await pool.query(
        `INSERT INTO public.password_reset_links
           (psicologo_id, auth_user_id, token_hash, solicitado_por_psicologo_id, expires_at)
         VALUES ($1, $2::uuid, $3, $4, NOW() + INTERVAL '1 hour')`,
        [target.id, target.auth_user_id, tokenHash, actor.id],
      )

      const html = `
        <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 560px; margin: 0 auto; padding: 24px; color: #0f172a;">
          <p style="font-size: 18px; font-weight: 700; color: #1d4ed8; margin: 0 0 2px;">GimPsique</p>
          <p style="font-size: 10px; letter-spacing: 0.16em; color: #64748b; text-transform: uppercase; margin: 0 0 20px;">SISTEMA PARA PSICÓLOGOS</p>
          <h1 style="font-size: 20px; margin: 0 0 12px;">Link para redefinir sua senha</h1>
          <p style="font-size: 14px; line-height: 1.6; color: #334155;">
            Olá, ${target.nome}! O suporte do GimPsique enviou este link seguro para você escolher uma nova senha pessoal. Ninguém do suporte vê ou escolhe sua senha por você.
          </p>
          <p style="margin: 24px 0;">
            <a href="${resetUrl}" style="display: inline-block; background: #1d4ed8; color: #ffffff; text-decoration: none; font-weight: 600; font-size: 14px; padding: 12px 22px; border-radius: 10px;">
              Escolher minha nova senha
            </a>
          </p>
          <p style="font-size: 12px; color: #64748b; line-height: 1.5;">
            Este link é de uso único e expira em 1 hora. Se você não pediu ajuda com sua senha, basta ignorar este e-mail.
          </p>
        </div>
      `

      const resp = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${resendApiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: emailFrom,
          to: [target.email],
          subject: 'GimPsique — Link para redefinir sua senha',
          html,
        }),
      })

      if (!resp.ok) {
        return {
          status: 502,
          payload: { error: 'Não foi possível enviar o e-mail de redefinição agora. Tente novamente.' },
        }
      }

      const client = await pool.connect()
      try {
        await logAudit(
          client,
          actor,
          'enviar_link_redefinir_senha',
          { id: target.id, email: target.email },
          { canal: 'email', expira_em_minutos: 60 },
        )
      } finally {
        client.release()
      }

      return {
        status: 200,
        payload: {
          ok: true,
          email: target.email,
          mensagem: `Link de redefinição de senha enviado para ${target.email} (válido por 1 hora, uso único).`,
        },
      }
    }

    // ------------------------------------------------------------------------
    // 25. MODERAR PÁGINA PÚBLICA DO PSICÓLOGO (TIRAR DO AR / LIBERAR)
    // ------------------------------------------------------------------------
    if (acao === 'moderar_pagina_publica') {
      if (actor.role !== 'super_admin') {
        return {
          status: 403,
          payload: { error: 'Somente o administrador principal pode moderar páginas públicas.' },
        }
      }

      const targetId = asTrimmed(reqData.targetId, 80)
      const operacao = reqData.operacao === 'liberar' ? 'liberar' : 'bloquear'
      const motivo = asTrimmed(reqData.motivo, 300)

      if (!targetId) {
        return { status: 400, payload: { error: 'Informe o profissional alvo.' } }
      }

      const { rows: targetRows } = await pool.query<{
        id: string
        nome: string
        email: string
        pagina_publica_slug: string | null
      }>(
        `SELECT id, nome, email, pagina_publica_slug FROM public.psicologos WHERE id = $1 LIMIT 1`,
        [targetId],
      )
      const target = targetRows[0]
      if (!target) {
        return { status: 404, payload: { error: 'Profissional não encontrado.' } }
      }

      const client = await pool.connect()
      try {
        await client.query('BEGIN')
        if (operacao === 'bloquear') {
          await client.query(
            `UPDATE public.psicologos
             SET pagina_publica_ativa = false,
                 pagina_publica_bloqueada_admin = true,
                 pagina_publica_bloqueio_motivo = $2,
                 pagina_publica_bloqueada_em = NOW(),
                 updated_at = NOW()
             WHERE id = $1`,
            [target.id, motivo || 'Retirada do ar pela administração por violação de uso.'],
          )
        } else {
          await client.query(
            `UPDATE public.psicologos
             SET pagina_publica_bloqueada_admin = false,
                 pagina_publica_bloqueio_motivo = NULL,
                 pagina_publica_bloqueada_em = NULL,
                 updated_at = NOW()
             WHERE id = $1`,
            [target.id],
          )
        }

        await logAudit(
          client,
          actor,
          operacao === 'bloquear'
            ? 'bloquear_pagina_publica'
            : 'liberar_pagina_publica',
          { id: target.id, email: target.email },
          {
            slug: target.pagina_publica_slug,
            motivo: operacao === 'bloquear' ? motivo || null : null,
          },
        )
        await client.query('COMMIT')
      } catch (txErr) {
        await client.query('ROLLBACK').catch(() => {})
        throw txErr
      } finally {
        client.release()
      }

      return {
        status: 200,
        payload: {
          ok: true,
          operacao,
          mensagem:
            operacao === 'bloquear'
              ? `Página pública de ${target.nome} retirada do ar imediatamente.`
              : `Bloqueio removido. ${target.nome} pode reativar a página pública nas Configurações.`,
        },
      }
    }

    return { status: 400, payload: { error: `Ação administrativa inválida: ${acao}` } }
  } catch (err) {
    console.error('[GimPsique /api/admin] Erro interno:', err)
    return {
      status: 500,
      payload: { error: 'Erro interno ao processar a operação administrativa.' },
    }
  }
}

function sendJson(res: VercelLikeResponse, statusCode: number, payload: Record<string, unknown>) {
  res.setHeader('Cache-Control', 'no-store, max-age=0')
  res.setHeader('Pragma', 'no-cache')
  res.setHeader('X-Content-Type-Options', 'nosniff')
  const safePayload =
    typeof payload.error === 'string'
      ? { ...payload, error: sanitizePublicErrorMessage(payload.error) }
      : payload
  if (typeof res.status === 'function' && typeof res.json === 'function') {
    const withStatus = res.status(statusCode)
    if (typeof withStatus.json === 'function') {
      withStatus.json(safePayload)
      return
    }
  }
  res.statusCode = statusCode
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  res.end(JSON.stringify(safePayload))
}

async function readJsonBody(req: VercelLikeRequest): Promise<unknown> {
  if (req.body !== undefined) {
    if (typeof req.body === 'string') {
      if (Buffer.byteLength(req.body, 'utf8') > MAX_BODY_BYTES) {
        throw new Error('PAYLOAD_TOO_LARGE')
      }
      return JSON.parse(req.body) as unknown
    }
    return req.body
  }

  const chunks: Buffer[] = []
  let totalBytes = 0
  for await (const chunk of req) {
    const buf = typeof chunk === 'string' ? Buffer.from(chunk) : (chunk as Buffer)
    totalBytes += buf.length
    if (totalBytes > MAX_BODY_BYTES) {
      throw new Error('PAYLOAD_TOO_LARGE')
    }
    chunks.push(buf)
  }
  const raw = Buffer.concat(chunks).toString('utf8').trim()
  if (!raw) return null
  return JSON.parse(raw) as unknown
}

export default async function handler(req: VercelLikeRequest, res: VercelLikeResponse) {
  if (!applyStrictApiOriginGuard(req, res)) {
    return
  }

  if (req.method === 'OPTIONS') {
    res.statusCode = 204
    res.end()
    return
  }

  if (req.method !== 'POST') {
    sendJson(res, 405, { error: 'Método não permitido. Use POST.' })
    return
  }

  let body: unknown
  try {
    body = await readJsonBody(req)
  } catch (err) {
    if (err instanceof Error && err.message === 'PAYLOAD_TOO_LARGE') {
      sendJson(res, 413, { error: 'Payload excede o limite permitido.' })
      return
    }
    sendJson(res, 400, { error: 'JSON inválido no corpo da requisição.' })
    return
  }

  const result = await executarAdminAction({
    body,
    authHeader: req.headers.authorization,
    cookieHeader: req.headers.cookie,
    databaseUrl: process.env.DATABASE_URL,
    neonDataApiUrl: process.env.VITE_NEON_DATA_API_URL,
  })
  sendJson(res, result.status, result.payload)
}
