import { createHash, randomBytes } from 'node:crypto'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { Pool, type PoolClient } from 'pg'
import { handleColaboradoresActions } from '../scripts/colaboradores-core.mjs'
import {
  applyStrictApiOriginGuard,
  sanitizePublicErrorMessage,
} from '../scripts/security-guard.mjs'

const MAX_BODY_BYTES = 64 * 1024
const DEFAULT_PLAN_PRICE = 49.0
const INVITE_VALID_DAYS = 7

type SharingLevel = 'nao_compartilhar' | 'ocupado_livre' | 'agenda_completa'
type BillingMode = 'centralizada' | 'compartilhada'
type ClinicMemberRole = 'conta_principal' | 'psicologo_afiliado' | 'secretaria'

interface VercelLikeRequest extends IncomingMessage {
  body?: unknown
}

interface VercelLikeResponse extends ServerResponse {
  status?: (code: number) => VercelLikeResponse
  json?: (payload: unknown) => void
}

interface PsicologoCheckoutRow {
  id: string
  auth_user_id: string
  nome: string
  email: string
  tipo_acesso: 'psicologo' | 'secretaria'
  clinica_id: string | null
  clinica_papel: ClinicMemberRole | null
  valor_mensalidade: string | number | null
  desconto_proxima_fatura_percent: string | number | null
  desconto_valor_fixo: string | number | null
  desconto_motivo: string | null
  desconto_inicio: string | null
  desconto_fim: string | null
  status_conta: string
  status_assinatura: string | null
  trial_ends_at: string | null
  trial_ate: string | null
  paid_until: string | null
}

interface ClinicaRow {
  id: string
  nome: string
  dono_psicologo_id: string
  modo_cobranca: BillingMode
  proximo_modo_cobranca: BillingMode | null
  proximo_modo_vigencia_em: string | null
  agenda_compartilhada_nivel_padrao: SharingLevel
  desconto_valor_fixo_acesso: string | number | null
  desconto_percent: string | number | null
  desconto_motivo: string | null
  desconto_inicio: string | null
  desconto_fim: string | null
  trial_usado_em: string | null
  aviso_pagamento_falho_em: string | null
  created_at: string
}

interface ClinicaMembroRow {
  id: string
  clinica_id: string
  psicologo_id: string
  papel: ClinicMemberRole
  status: 'ativo' | 'pausado' | 'desligado'
  compartilhar_agenda_nivel: SharingLevel
  valor_acesso_personalizado: string | number | null
  desconto_percent: string | number | null
  desconto_motivo: string | null
  desconto_inicio: string | null
  desconto_fim: string | null
  entra_na_proxima_cobranca: boolean
  sai_na_proxima_cobranca: boolean
  adicionado_em: string
  desligado_em: string | null
  nome: string
  email: string
  crp: string | null
  status_conta: string
  status_assinatura: string | null
  paid_until: string | null
  trial_ends_at: string | null
  desconto_valor_fixo: string | number | null
  desconto_proxima_fatura_percent: string | number | null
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

function sha256(value: string): string {
  return createHash('sha256').update(value, 'utf8').digest('hex')
}

function getTodaySaoPauloIso(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date())
}

function normalizeIsoDate(value: unknown): string | null {
  if (!value) return null
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? null : value.toISOString().slice(0, 10)
  }
  const s = String(value).trim()
  const m = s.match(/^(\d{4}-\d{2}-\d{2})/)
  return m ? m[1] : null
}

function isDiscountDateActive(
  inicio: unknown,
  fim: unknown,
  todayIso: string,
): boolean {
  const start = normalizeIsoDate(inicio)
  const end = normalizeIsoDate(fim)
  if (start && todayIso < start) return false
  if (end && todayIso > end) return false
  return true
}

function roundMoney(v: number): number {
  return Math.round(v * 100) / 100
}

function computeSeatPricing(params: {
  papel: ClinicMemberRole
  memberFixedPrice: string | number | null
  memberPercent: string | number | null
  memberReason: string | null
  memberStart: string | null
  memberEnd: string | null
  profileFixedPrice?: string | number | null
  profileOneTimePercent?: string | number | null
  clinic?: ClinicaRow | null
  todayIso: string
}): {
  valorBase: number
  valorFinal: number
  descontoAplicado: boolean
  origemDesconto: 'nenhum' | 'acesso' | 'clinica' | 'fatura_unica'
  descontoMotivo: string | null
  descontoInicio: string | null
  descontoFim: string | null
  descontoPercentEfetivo: number
} {
  if (params.papel === 'secretaria') {
    return {
      valorBase: 0,
      valorFinal: 0,
      descontoAplicado: false,
      origemDesconto: 'nenhum',
      descontoMotivo: '1 acesso de secretária gratuito por clínica',
      descontoInicio: null,
      descontoFim: null,
      descontoPercentEfetivo: 0,
    }
  }

  const base = DEFAULT_PLAN_PRICE
  const today = params.todayIso

  // 1. Ajuste específico no acesso (concedido pelo Kevin)
  const seatDateOk = isDiscountDateActive(params.memberStart, params.memberEnd, today)
  const rawSeatFixed =
    params.memberFixedPrice !== null && params.memberFixedPrice !== undefined
      ? Number(params.memberFixedPrice)
      : params.profileFixedPrice !== null && params.profileFixedPrice !== undefined
        ? Number(params.profileFixedPrice)
        : NaN
  const rawSeatPct = Number(params.memberPercent ?? 0)

  if (seatDateOk && Number.isFinite(rawSeatFixed) && rawSeatFixed >= 0 && rawSeatFixed < base) {
    const finalVal = roundMoney(rawSeatFixed)
    return {
      valorBase: base,
      valorFinal: finalVal,
      descontoAplicado: true,
      origemDesconto: 'acesso',
      descontoMotivo: params.memberReason || 'Desconto personalizado no acesso',
      descontoInicio: normalizeIsoDate(params.memberStart),
      descontoFim: normalizeIsoDate(params.memberEnd),
      descontoPercentEfetivo: roundMoney(((base - finalVal) / base) * 100),
    }
  }

  if (seatDateOk && Number.isFinite(rawSeatPct) && rawSeatPct > 0 && rawSeatPct <= 100) {
    const finalVal = rawSeatPct >= 100 ? 0 : Math.max(5, roundMoney(base * (1 - rawSeatPct / 100)))
    return {
      valorBase: base,
      valorFinal: finalVal,
      descontoAplicado: true,
      origemDesconto: 'acesso',
      descontoMotivo: params.memberReason || `Desconto de ${rawSeatPct}% no acesso`,
      descontoInicio: normalizeIsoDate(params.memberStart),
      descontoFim: normalizeIsoDate(params.memberEnd),
      descontoPercentEfetivo: roundMoney(rawSeatPct),
    }
  }

  // 2. Desconto geral da clínica (concedido pelo Kevin)
  if (params.clinic) {
    const clinicDateOk = isDiscountDateActive(
      params.clinic.desconto_inicio,
      params.clinic.desconto_fim,
      today,
    )
    const rawClinicFixed =
      params.clinic.desconto_valor_fixo_acesso !== null &&
      params.clinic.desconto_valor_fixo_acesso !== undefined
        ? Number(params.clinic.desconto_valor_fixo_acesso)
        : NaN
    const rawClinicPct = Number(params.clinic.desconto_percent ?? 0)

    if (clinicDateOk && Number.isFinite(rawClinicFixed) && rawClinicFixed >= 0 && rawClinicFixed < base) {
      const finalVal = roundMoney(rawClinicFixed)
      return {
        valorBase: base,
        valorFinal: finalVal,
        descontoAplicado: true,
        origemDesconto: 'clinica',
        descontoMotivo: params.clinic.desconto_motivo || 'Desconto da clínica',
        descontoInicio: normalizeIsoDate(params.clinic.desconto_inicio),
        descontoFim: normalizeIsoDate(params.clinic.desconto_fim),
        descontoPercentEfetivo: roundMoney(((base - finalVal) / base) * 100),
      }
    }

    if (clinicDateOk && Number.isFinite(rawClinicPct) && rawClinicPct > 0 && rawClinicPct <= 100) {
      const finalVal =
        rawClinicPct >= 100 ? 0 : Math.max(5, roundMoney(base * (1 - rawClinicPct / 100)))
      return {
        valorBase: base,
        valorFinal: finalVal,
        descontoAplicado: true,
        origemDesconto: 'clinica',
        descontoMotivo: params.clinic.desconto_motivo || `Desconto de ${rawClinicPct}% da clínica`,
        descontoInicio: normalizeIsoDate(params.clinic.desconto_inicio),
        descontoFim: normalizeIsoDate(params.clinic.desconto_fim),
        descontoPercentEfetivo: roundMoney(rawClinicPct),
      }
    }
  }

  // 3. Desconto legado de próxima fatura (%) na conta
  const rawOneTime = Number(params.profileOneTimePercent ?? 0)
  if (Number.isFinite(rawOneTime) && rawOneTime > 0 && rawOneTime <= 100) {
    const finalVal = rawOneTime >= 100 ? 0 : Math.max(5, roundMoney(base * (1 - rawOneTime / 100)))
    return {
      valorBase: base,
      valorFinal: finalVal,
      descontoAplicado: true,
      origemDesconto: 'fatura_unica',
      descontoMotivo: `Desconto de ${rawOneTime}% na próxima fatura`,
      descontoInicio: null,
      descontoFim: null,
      descontoPercentEfetivo: roundMoney(rawOneTime),
    }
  }

  return {
    valorBase: base,
    valorFinal: base,
    descontoAplicado: false,
    origemDesconto: 'nenhum',
    descontoMotivo: null,
    descontoInicio: null,
    descontoFim: null,
    descontoPercentEfetivo: 0,
  }
}

function resolveEffectiveSharingLevel(
  clinicLevel: SharingLevel,
  memberLevel: SharingLevel,
): SharingLevel {
  const rank: Record<SharingLevel, number> = {
    nao_compartilhar: 0,
    ocupado_livre: 1,
    agenda_completa: 2,
  }
  const minRank = Math.min(rank[clinicLevel] ?? 0, rank[memberLevel] ?? 0)
  if (minRank === 2) return 'agenda_completa'
  if (minRank === 1) return 'ocupado_livre'
  return 'nao_compartilhar'
}

function getAsaasBaseUrl(asaasEnv: string | undefined): string {
  const normalized = (asaasEnv || 'production').trim().toLowerCase()
  if (normalized === 'sandbox') {
    return 'https://api-sandbox.asaas.com/v3'
  }
  return 'https://api.asaas.com/v3'
}

function resolveSafeOrigin(originHeader: string | string[] | undefined, appUrl: string | undefined): string {
  const raw = Array.isArray(originHeader) ? originHeader[0] : originHeader
  if (raw && /^https?:\/\//i.test(raw)) {
    return raw.replace(/\/+$/, '')
  }
  if (appUrl && /^https?:\/\//i.test(appUrl.trim())) {
    return appUrl.trim().replace(/\/+$/, '')
  }
  return 'https://www.gimpsique.com.br'
}

function asTrimmed(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return ''
  return value.trim().slice(0, maxLen)
}

function maskEmail(email: string): string {
  const [userPart, domain] = email.split('@')
  if (!userPart || !domain) return email
  const visible = userPart.slice(0, Math.min(2, userPart.length))
  return `${visible}***@${domain}`
}

async function resolveAuthenticatedUserId(
  authHeader: string | string[] | undefined,
  neonDataApiUrl: string | undefined,
): Promise<string | null> {
  const rawHeader = Array.isArray(authHeader) ? authHeader[0] : authHeader
  if (!rawHeader || !rawHeader.startsWith('Bearer ')) return null
  const token = rawHeader.slice('Bearer '.length).trim()
  if (!token || token.split('.').length !== 3) return null

  const baseUrl = neonDataApiUrl?.trim().replace(/\/+$/, '')
  if (!baseUrl) return null

  try {
    const response = await fetch(`${baseUrl}/psicologos?select=id,auth_user_id&limit=1`, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/json',
      },
    })
    if (!response.ok) return null
    const rows = (await response.json()) as { auth_user_id?: string }[]
    if (!Array.isArray(rows) || rows.length === 0 || !rows[0]?.auth_user_id) {
      return null
    }
    return rows[0].auth_user_id
  } catch {
    return null
  }
}

async function loadCurrentProfile(pool: Pool, authUserId: string): Promise<PsicologoCheckoutRow | null> {
  const { rows } = await pool.query<PsicologoCheckoutRow>(
    `SELECT id, auth_user_id, nome, email,
            COALESCE(tipo_acesso, 'psicologo') AS tipo_acesso,
            clinica_id, clinica_papel,
            valor_mensalidade, desconto_proxima_fatura_percent,
            desconto_valor_fixo, desconto_motivo, desconto_inicio, desconto_fim,
            status_conta, status_assinatura, trial_ends_at, trial_ate, paid_until
     FROM public.psicologos
     WHERE auth_user_id = $1
     LIMIT 1`,
    [authUserId],
  )
  return rows[0] ?? null
}

async function logClinicAudit(
  db: Pool | PoolClient,
  params: {
    clinicaId: string
    atorId: string
    atorNome: string
    acao: string
    alvoId?: string | null
    alvoNome?: string | null
    detalhes?: Record<string, unknown>
  },
) {
  await db.query(
    `INSERT INTO public.clinica_auditoria
       (clinica_id, ator_psicologo_id, ator_nome, acao, alvo_psicologo_id, alvo_nome, detalhes)
     VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb)`,
    [
      params.clinicaId,
      params.atorId,
      params.atorNome,
      params.acao,
      params.alvoId ?? null,
      params.alvoNome ?? null,
      JSON.stringify(params.detalhes ?? {}),
    ],
  )
}

async function sendClinicInviteEmail(params: {
  resendApiKey: string | undefined
  emailFrom: string | undefined
  toEmail: string
  nomeConvidado: string
  clinicaNome: string
  convidadoPor: string
  papel: 'psicologo_afiliado' | 'secretaria'
  inviteUrl: string
}): Promise<boolean> {
  const apiKey = params.resendApiKey?.trim()
  if (!apiKey) return false
  const from = params.emailFrom?.trim() || 'GimPsique <nao-responder@gimpsique.com.br>'
  const papelLabel =
    params.papel === 'secretaria'
      ? 'Secretária / Recepção (acesso gratuito)'
      : 'Psicólogo(a) afiliado(a)'
  const html = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 560px; margin: 0 auto; padding: 24px; color: #0f172a;">
      <p style="font-size: 18px; font-weight: 700; color: #1d4ed8; margin: 0 0 2px;">GimPsique</p>
      <p style="font-size: 10px; letter-spacing: 0.16em; color: #64748b; text-transform: uppercase; margin: 0 0 20px;">SISTEMA PARA PSICÓLOGOS</p>
      <h1 style="font-size: 20px; margin: 0 0 12px;">Convite para a equipe da clínica ${params.clinicaNome}</h1>
      <p style="font-size: 14px; line-height: 1.6; color: #334155;">
        Olá, ${params.nomeConvidado}! <strong>${params.convidadoPor}</strong> convidou você para acessar o GimPsique como <strong>${papelLabel}</strong> na clínica <strong>${params.clinicaNome}</strong>.
      </p>
      <p style="font-size: 14px; line-height: 1.6; color: #334155;">
        Você vai criar o seu próprio login e senha individuais (nunca há senha compartilhada).
      </p>
      <p style="margin: 24px 0;">
        <a href="${params.inviteUrl}" style="display: inline-block; background: #1d4ed8; color: #ffffff; text-decoration: none; font-weight: 600; font-size: 14px; padding: 12px 22px; border-radius: 10px;">
          Aceitar convite e criar meu acesso
        </a>
      </p>
      <p style="font-size: 12px; color: #64748b; line-height: 1.5;">
        Este link é pessoal, de uso único e expira automaticamente se não for aceito. Os 14 dias grátis valem uma única vez para a clínica na entrada da conta principal — não há novo período de teste por convidado. Caso não reconheça este convite, pode ignorar este e-mail.
      </p>
    </div>
  `
  try {
    const resp = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from,
        to: [params.toEmail],
        subject: `Convite para a clínica ${params.clinicaNome} no GimPsique`,
        html,
      }),
    })
    return resp.ok
  } catch {
    return false
  }
}

async function buildClinicSummary(pool: Pool, clinica: ClinicaRow) {
  const todayIso = getTodaySaoPauloIso()
  const { rows: membros } = await pool.query<ClinicaMembroRow>(
    `SELECT m.id, m.clinica_id, m.psicologo_id, m.papel, m.status,
            m.compartilhar_agenda_nivel,
            m.valor_acesso_personalizado, m.desconto_percent,
            m.desconto_motivo, m.desconto_inicio, m.desconto_fim,
            m.entra_na_proxima_cobranca, m.sai_na_proxima_cobranca,
            m.adicionado_em, m.desligado_em,
            p.nome, p.email, p.crp, p.status_conta, p.status_assinatura,
            p.paid_until, p.trial_ends_at,
            p.desconto_valor_fixo, p.desconto_proxima_fatura_percent
     FROM public.clinica_membros m
     JOIN public.psicologos p ON p.id = m.psicologo_id
     WHERE m.clinica_id = $1 AND m.status IN ('ativo', 'pausado')
     ORDER BY CASE m.papel WHEN 'conta_principal' THEN 0 WHEN 'psicologo_afiliado' THEN 1 ELSE 2 END,
              m.adicionado_em ASC`,
    [clinica.id],
  )

  let acessosPagantes = 0
  let temSecretariaGratis = false
  let valorBaseTotal = 0
  let valorMensalFinal = 0

  const membrosComPreco = membros.map((m) => {
    const pricing = computeSeatPricing({
      papel: m.papel,
      memberFixedPrice: m.valor_acesso_personalizado,
      memberPercent: m.desconto_percent,
      memberReason: m.desconto_motivo,
      memberStart: m.desconto_inicio,
      memberEnd: m.desconto_fim,
      profileFixedPrice: m.desconto_valor_fixo,
      profileOneTimePercent: m.desconto_proxima_fatura_percent,
      clinic: clinica,
      todayIso,
    })

    if (m.papel === 'secretaria' && m.status === 'ativo') {
      temSecretariaGratis = true
    }
    if (m.papel !== 'secretaria' && m.status === 'ativo') {
      acessosPagantes += 1
      valorBaseTotal = roundMoney(valorBaseTotal + pricing.valorBase)
      valorMensalFinal = roundMoney(valorMensalFinal + pricing.valorFinal)
    }

    return {
      ...m,
      pricing,
    }
  })

  // Quanto custaria adicionar +1 psicólogo agora (considerando desconto geral da clínica se ativo)
  const novoAcessoPricing = computeSeatPricing({
    papel: 'psicologo_afiliado',
    memberFixedPrice: null,
    memberPercent: 0,
    memberReason: null,
    memberStart: null,
    memberEnd: null,
    clinic: clinica,
    todayIso,
  })

  return {
    membrosComPreco,
    resumoCobranca: {
      acessos_pagantes: acessosPagantes,
      tem_secretaria_gratis: temSecretariaGratis,
      valor_base_unitario: DEFAULT_PLAN_PRICE,
      valor_novo_acesso: novoAcessoPricing.valorFinal,
      valor_base_total: valorBaseTotal,
      valor_mensal_final: valorMensalFinal,
      valor_se_adicionar_um: roundMoney(valorMensalFinal + novoAcessoPricing.valorFinal),
      modo_cobranca: clinica.modo_cobranca,
      proximo_modo_cobranca: clinica.proximo_modo_cobranca,
      proximo_modo_vigencia_em: clinica.proximo_modo_vigencia_em,
      desconto_clinica_ativo: novoAcessoPricing.origemDesconto === 'clinica',
      desconto_clinica_motivo:
        novoAcessoPricing.origemDesconto === 'clinica' ? novoAcessoPricing.descontoMotivo : null,
      desconto_clinica_inicio:
        novoAcessoPricing.origemDesconto === 'clinica' ? novoAcessoPricing.descontoInicio : null,
      desconto_clinica_fim:
        novoAcessoPricing.origemDesconto === 'clinica' ? novoAcessoPricing.descontoFim : null,
    },
  }
}

async function handleClinicActions(params: {
  acao: string
  reqData: Record<string, unknown>
  authHeader: string | string[] | undefined
  originHeader?: string | string[] | undefined
  databaseUrl: string | undefined
  neonDataApiUrl: string | undefined
  resendApiKey: string | undefined
  emailFrom: string | undefined
  appUrl: string | undefined
}): Promise<{ status: number; payload: Record<string, unknown> }> {
  const { acao, reqData, authHeader, originHeader, databaseUrl, neonDataApiUrl, resendApiKey, emailFrom, appUrl } =
    params

  if (!databaseUrl?.trim()) {
    return { status: 503, payload: { error: 'Banco de dados não configurado no servidor.' } }
  }

  const pool = getPool(databaseUrl.trim())
  const safeOrigin = resolveSafeOrigin(originHeader, appUrl)

  // --------------------------------------------------------------------------
  // PÚBLICO: consultar dados básicos de um convite (sem dados clínicos!)
  // --------------------------------------------------------------------------
  if (acao === 'clinica_info_convite') {
    const rawToken = asTrimmed(reqData.token, 128)
    if (!rawToken || rawToken.length < 16) {
      return { status: 400, payload: { error: 'Link de convite inválido ou incompleto.' } }
    }
    const tokenHash = sha256(rawToken)
    const { rows } = await pool.query<{
      id: string
      clinica_id: string
      clinica_nome: string
      convidado_por_nome: string
      email: string
      nome_sugerido: string
      papel: 'psicologo_afiliado' | 'secretaria'
      status: string
      expires_at: string
    }>(
      `SELECT cv.id, cv.clinica_id, c.nome AS clinica_nome, p.nome AS convidado_por_nome,
              cv.email, cv.nome_sugerido, cv.papel, cv.status, cv.expires_at
       FROM public.clinica_convites cv
       JOIN public.clinicas c ON c.id = cv.clinica_id
       JOIN public.psicologos p ON p.id = cv.convidado_por_psicologo_id
       WHERE cv.token_hash = $1
       LIMIT 1`,
      [tokenHash],
    )
    const inv = rows[0]
    if (!inv) {
      return { status: 404, payload: { error: 'Convite não encontrado ou inválido.' } }
    }
    if (inv.status !== 'pendente') {
      return {
        status: 410,
        payload: {
          error:
            inv.status === 'aceito'
              ? 'Este convite já foi aceito anteriormente.'
              : 'Este convite foi cancelado ou não está mais disponível.',
        },
      }
    }
    if (new Date(inv.expires_at).getTime() < Date.now()) {
      return {
        status: 410,
        payload: { error: 'Este convite expirou. Peça um novo convite para a conta principal da clínica.' },
      }
    }

    const existingAcc = await pool.query<{ id: string }>(
      `SELECT id FROM public.psicologos WHERE lower(email) = lower($1) LIMIT 1`,
      [inv.email],
    )

    return {
      status: 200,
      payload: {
        ok: true,
        convite: {
          clinica_nome: inv.clinica_nome,
          convidado_por_nome: inv.convidado_por_nome,
          email: inv.email,
          email_mascarado: maskEmail(inv.email),
          nome_sugerido: inv.nome_sugerido,
          papel: inv.papel,
          expires_at: inv.expires_at,
          ja_tem_conta: existingAcc.rows.length > 0,
        },
      },
    }
  }

  // Todas as demais ações exigem autenticação válida
  const authUserId = await resolveAuthenticatedUserId(authHeader, neonDataApiUrl)
  if (!authUserId) {
    return { status: 401, payload: { error: 'Sessão não autenticada. Faça login novamente.' } }
  }
  const actor = await loadCurrentProfile(pool, authUserId)
  if (!actor) {
    return { status: 404, payload: { error: 'Perfil profissional não encontrado.' } }
  }
  if (actor.status_conta === 'bloqueado') {
    return { status: 403, payload: { error: 'Seu acesso está suspenso no momento.' } }
  }

  // --------------------------------------------------------------------------
  // 1. OBTER ESTADO COMPLETO DA CLÍNICA / EQUIPE
  // --------------------------------------------------------------------------
  if (acao === 'clinica_obter_estado') {
    const todayIso = getTodaySaoPauloIso()
    if (!actor.clinica_id) {
      const soloPricing = computeSeatPricing({
        papel: 'conta_principal',
        memberFixedPrice: actor.desconto_valor_fixo,
        memberPercent: 0,
        memberReason: actor.desconto_motivo,
        memberStart: actor.desconto_inicio,
        memberEnd: actor.desconto_fim,
        profileOneTimePercent: actor.desconto_proxima_fatura_percent,
        todayIso,
      })
      return {
        status: 200,
        payload: {
          ok: true,
          papel_atual: actor.tipo_acesso === 'secretaria' ? 'secretaria' : 'autonomo',
          clinica: null,
          meu_membro: null,
          membros: [],
          convites_pendentes: [],
          auditoria: [],
          resumo_cobranca: null,
          numeros_clinica: null,
          dono_assinatura: null,
          meu_preco: soloPricing,
        },
      }
    }

    const { rows: clinicaRows } = await pool.query<ClinicaRow>(
      `SELECT * FROM public.clinicas WHERE id = $1 LIMIT 1`,
      [actor.clinica_id],
    )
    const clinica = clinicaRows[0]
    if (!clinica) {
      return {
        status: 200,
        payload: {
          ok: true,
          papel_atual: 'autonomo',
          clinica: null,
          meu_membro: null,
          membros: [],
          convites_pendentes: [],
          auditoria: [],
          resumo_cobranca: null,
          numeros_clinica: null,
          dono_assinatura: null,
        },
      }
    }

    const { membrosComPreco, resumoCobranca } = await buildClinicSummary(pool, clinica)
    const meuMembro = membrosComPreco.find((m) => m.psicologo_id === actor.id) ?? null
    const papelAtual: ClinicMemberRole | 'autonomo' = meuMembro?.papel ?? 'autonomo'
    const isOwner = papelAtual === 'conta_principal'

    // Assinatura da dona da clínica (para avaliação de cobertura centralizada e secretária grátis)
    const ownerMember = membrosComPreco.find((m) => m.papel === 'conta_principal') ?? null
    const donoAssinatura = ownerMember
      ? {
          nome: ownerMember.nome,
          status_conta: ownerMember.status_conta,
          status_assinatura: ownerMember.status_assinatura,
          paid_until: ownerMember.paid_until,
          trial_ends_at: ownerMember.trial_ends_at,
          aviso_pagamento_falho_em: clinica.aviso_pagamento_falho_em,
        }
      : null

    let convitesPendentes: unknown[] = []
    let auditoria: unknown[] = []
    let numerosClinica: unknown = null

    if (isOwner) {
      const invRes = await pool.query(
        `SELECT id, email, nome_sugerido, papel, status, expires_at, created_at
         FROM public.clinica_convites
         WHERE clinica_id = $1 AND status = 'pendente' AND expires_at > NOW()
         ORDER BY created_at DESC`,
        [clinica.id],
      )
      convitesPendentes = invRes.rows

      const audRes = await pool.query(
        `SELECT id, ator_nome, acao, alvo_nome, detalhes, created_at
         FROM public.clinica_auditoria
         WHERE clinica_id = $1
         ORDER BY created_at DESC
         LIMIT 50`,
        [clinica.id],
      )
      auditoria = audRes.rows

      // Números agregados (NUNCA conteúdo de prontuário nem dados de pacientes alheios!)
      const activePsychIds = membrosComPreco
        .filter((m) => m.papel !== 'secretaria' && m.status === 'ativo')
        .map((m) => m.psicologo_id)

      if (activePsychIds.length > 0) {
        const statsRes = await pool.query<{
          psicologo_id: string
          sessoes_mes: string
          realizadas_mes: string
          agendadas_futuras: string
        }>(
          `SELECT
             s.psicologo_id,
             COUNT(*) FILTER (
               WHERE date_trunc('month', s.data_hora AT TIME ZONE 'America/Sao_Paulo')
                     = date_trunc('month', NOW() AT TIME ZONE 'America/Sao_Paulo')
                 AND s.status NOT IN ('cancelada', 'remarcada')
             )::text AS sessoes_mes,
             COUNT(*) FILTER (
               WHERE date_trunc('month', s.data_hora AT TIME ZONE 'America/Sao_Paulo')
                     = date_trunc('month', NOW() AT TIME ZONE 'America/Sao_Paulo')
                 AND s.status = 'realizada'
             )::text AS realizadas_mes,
             COUNT(*) FILTER (
               WHERE s.data_hora >= NOW()
                 AND s.status IN ('aguardando_confirmacao', 'agendada', 'confirmada')
             )::text AS agendadas_futuras
           FROM public.sessoes s
           WHERE s.psicologo_id = ANY($1::uuid[])
           GROUP BY s.psicologo_id`,
          [activePsychIds],
        )
        const byId = new Map(statsRes.rows.map((r) => [r.psicologo_id, r]))
        numerosClinica = {
          por_psicologo: membrosComPreco
            .filter((m) => m.papel !== 'secretaria')
            .map((m) => {
              const st = byId.get(m.psicologo_id)
              return {
                psicologo_id: m.psicologo_id,
                nome: m.nome,
                papel: m.papel,
                status: m.status,
                sessoes_mes: Number(st?.sessoes_mes ?? 0),
                realizadas_mes: Number(st?.realizadas_mes ?? 0),
                agendadas_futuras: Number(st?.agendadas_futuras ?? 0),
              }
            }),
        }
      }
    }

    // Filtra informações sensíveis de cobrança para quem não é conta_principal
    const membrosFiltrados = membrosComPreco.map((m) => ({
      id: m.id,
      psicologo_id: m.psicologo_id,
      nome: m.nome,
      email: isOwner || m.psicologo_id === actor.id ? m.email : undefined,
      crp: m.crp,
      papel: m.papel,
      status: m.status,
      compartilhar_agenda_nivel: m.compartilhar_agenda_nivel,
      adicionado_em: m.adicionado_em,
      entra_na_proxima_cobranca: m.entra_na_proxima_cobranca,
      pricing: isOwner || m.psicologo_id === actor.id ? m.pricing : undefined,
    }))

    return {
      status: 200,
      payload: {
        ok: true,
        papel_atual: papelAtual,
        clinica: {
          id: clinica.id,
          nome: clinica.nome,
          dono_psicologo_id: clinica.dono_psicologo_id,
          modo_cobranca: clinica.modo_cobranca,
          proximo_modo_cobranca: clinica.proximo_modo_cobranca,
          proximo_modo_vigencia_em: clinica.proximo_modo_vigencia_em,
          agenda_compartilhada_nivel_padrao: clinica.agenda_compartilhada_nivel_padrao,
          aviso_pagamento_falho_em: clinica.aviso_pagamento_falho_em,
        },
        meu_membro: meuMembro
          ? {
              id: meuMembro.id,
              papel: meuMembro.papel,
              status: meuMembro.status,
              compartilhar_agenda_nivel: meuMembro.compartilhar_agenda_nivel,
              pricing: meuMembro.pricing,
            }
          : null,
        membros: membrosFiltrados,
        convites_pendentes: convitesPendentes,
        auditoria,
        resumo_cobranca: isOwner
          ? resumoCobranca
          : {
              modo_cobranca: clinica.modo_cobranca,
              proximo_modo_cobranca: clinica.proximo_modo_cobranca,
              valor_meu_acesso: meuMembro?.pricing.valorFinal ?? DEFAULT_PLAN_PRICE,
              desconto_meu_acesso_ativo: meuMembro?.pricing.descontoAplicado ?? false,
              desconto_meu_acesso_motivo: meuMembro?.pricing.descontoMotivo ?? null,
              desconto_meu_acesso_inicio: meuMembro?.pricing.descontoInicio ?? null,
              desconto_meu_acesso_fim: meuMembro?.pricing.descontoFim ?? null,
            },
        numeros_clinica: numerosClinica,
        dono_assinatura: donoAssinatura,
      },
    }
  }

  // --------------------------------------------------------------------------
  // 2. ATIVAR CLÍNICA OU ATUALIZAR REGRAS DA CLÍNICA (APENAS CONTA PRINCIPAL)
  // --------------------------------------------------------------------------
  if (acao === 'clinica_ativar_ou_atualizar') {
    if (actor.tipo_acesso === 'secretaria') {
      return { status: 403, payload: { error: 'Acesso de secretária não pode criar ou editar clínica.' } }
    }

    const nomeClinica = asTrimmed(reqData.nome, 120)
    const rawNivel = asTrimmed(reqData.agenda_compartilhada_nivel_padrao, 40) as SharingLevel
    const nivelValido: SharingLevel = ['nao_compartilhar', 'ocupado_livre', 'agenda_completa'].includes(
      rawNivel,
    )
      ? rawNivel
      : 'nao_compartilhar'
    const rawModo = asTrimmed(reqData.modo_cobranca, 30) as BillingMode
    const modoSolicitado: BillingMode | null = ['centralizada', 'compartilhada'].includes(rawModo)
      ? rawModo
      : null

    const client = await pool.connect()
    try {
      await client.query('BEGIN')

      // Se ainda não tem clínica, cria e torna o usuário conta_principal
      if (!actor.clinica_id) {
        if (!nomeClinica || nomeClinica.length < 2) {
          await client.query('ROLLBACK')
          return { status: 400, payload: { error: 'Informe o nome da clínica (mínimo 2 caracteres).' } }
        }
        const modoInicial: BillingMode = modoSolicitado ?? 'centralizada'
        const insClinica = await client.query<{ id: string }>(
          `INSERT INTO public.clinicas
             (nome, dono_psicologo_id, modo_cobranca, agenda_compartilhada_nivel_padrao, trial_usado_em)
           VALUES ($1, $2, $3, $4, COALESCE($5::timestamptz, NOW()))
           RETURNING id`,
          [nomeClinica, actor.id, modoInicial, nivelValido, actor.trial_ends_at],
        )
        const clinicaId = insClinica.rows[0].id

        await client.query(
          `INSERT INTO public.clinica_membros
             (clinica_id, psicologo_id, papel, status, compartilhar_agenda_nivel)
           VALUES ($1, $2, 'conta_principal', 'ativo', $3)`,
          [clinicaId, actor.id, nivelValido],
        )

        await client.query(
          `UPDATE public.psicologos
           SET clinica_id = $1, clinica_papel = 'conta_principal',
               clinica_nome = COALESCE(NULLIF(clinica_nome, ''), $2),
               updated_at = NOW()
           WHERE id = $3`,
          [clinicaId, nomeClinica, actor.id],
        )

        await logClinicAudit(client, {
          clinicaId,
          atorId: actor.id,
          atorNome: actor.nome,
          acao: 'clinica_criada',
          detalhes: {
            nome: nomeClinica,
            modo_cobranca: modoInicial,
            agenda_compartilhada_nivel_padrao: nivelValido,
          },
        })

        await client.query('COMMIT')
        return {
          status: 200,
          payload: { ok: true, clinica_id: clinicaId, mensagem: 'Clínica ativada com sucesso!' },
        }
      }

      // Já pertence a uma clínica: exige ser conta_principal
      if (actor.clinica_papel !== 'conta_principal') {
        await client.query('ROLLBACK')
        return {
          status: 403,
          payload: { error: 'Somente a conta principal da clínica pode alterar estas configurações.' },
        }
      }

      const { rows: cRows } = await client.query<ClinicaRow>(
        `SELECT * FROM public.clinicas WHERE id = $1 FOR UPDATE`,
        [actor.clinica_id],
      )
      const atual = cRows[0]
      if (!atual) {
        await client.query('ROLLBACK')
        return { status: 404, payload: { error: 'Clínica não encontrada.' } }
      }

      const nextNome = nomeClinica && nomeClinica.length >= 2 ? nomeClinica : atual.nome
      const nextNivel = rawNivel ? nivelValido : atual.agenda_compartilhada_nivel_padrao

      // Trocar modo de cobrança vale a partir da PRÓXIMA cobrança (nunca cobra 2x no mesmo mês!)
      let nextProximoModo = atual.proximo_modo_cobranca
      let nextProximoVigencia = atual.proximo_modo_vigencia_em
      let modoMensagem = 'Configurações da clínica atualizadas.'

      if (modoSolicitado && modoSolicitado !== atual.modo_cobranca) {
        const nextVigencia = actor.paid_until || actor.trial_ends_at || new Date(Date.now() + 30 * 86400_000).toISOString()
        nextProximoModo = modoSolicitado
        nextProximoVigencia = nextVigencia
        modoMensagem = `Alteração de cobrança para "${
          modoSolicitado === 'centralizada' ? 'Centralizada (conta principal paga tudo)' : 'Compartilhada (cada psicólogo paga o seu)'
        }" agendada para a próxima cobrança, sem cobrar duas vezes no mesmo mês.`
      } else if (modoSolicitado && modoSolicitado === atual.modo_cobranca && atual.proximo_modo_cobranca) {
        nextProximoModo = null
        nextProximoVigencia = null
      }

      await client.query(
        `UPDATE public.clinicas
         SET nome = $1,
             agenda_compartilhada_nivel_padrao = $2,
             proximo_modo_cobranca = $3,
             proximo_modo_vigencia_em = $4,
             updated_at = NOW()
         WHERE id = $5`,
        [nextNome, nextNivel, nextProximoModo, nextProximoVigencia, atual.id],
      )

      await logClinicAudit(client, {
        clinicaId: atual.id,
        atorId: actor.id,
        atorNome: actor.nome,
        acao: 'clinica_atualizada',
        detalhes: {
          nome: nextNome,
          agenda_compartilhada_nivel_padrao: nextNivel,
          modo_cobranca_atual: atual.modo_cobranca,
          proximo_modo_cobranca: nextProximoModo,
        },
      })

      await client.query('COMMIT')
      return { status: 200, payload: { ok: true, mensagem: modoMensagem } }
    } catch (err) {
      await client.query('ROLLBACK').catch(() => {})
      console.error('[GimPsique clinica_ativar_ou_atualizar]', err)
      return { status: 500, payload: { error: 'Não foi possível salvar os dados da clínica agora.' } }
    } finally {
      client.release()
    }
  }

  // --------------------------------------------------------------------------
  // 3. CONVIDAR PSICÓLOGO OU SECRETÁRIA GRÁTIS (APENAS CONTA PRINCIPAL)
  // --------------------------------------------------------------------------
  if (acao === 'clinica_convidar_membro') {
    if (!actor.clinica_id || actor.clinica_papel !== 'conta_principal') {
      return { status: 403, payload: { error: 'Somente a conta principal da clínica pode convidar acessos.' } }
    }

    const nomeSugerido = asTrimmed(reqData.nome, 120)
    const email = asTrimmed(reqData.email, 160).toLowerCase()
    const papelRaw = asTrimmed(reqData.papel, 30)
    const papel: 'psicologo_afiliado' | 'secretaria' =
      papelRaw === 'secretaria' ? 'secretaria' : 'psicologo_afiliado'

    if (!nomeSugerido || nomeSugerido.length < 2) {
      return { status: 400, payload: { error: 'Informe o nome da pessoa convidada.' } }
    }
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return { status: 400, payload: { error: 'Informe um e-mail válido para o convite.' } }
    }
    if (email === actor.email.toLowerCase()) {
      return { status: 400, payload: { error: 'Você já é a conta principal desta clínica.' } }
    }

    const { rows: clinicaRows } = await pool.query<ClinicaRow>(
      `SELECT * FROM public.clinicas WHERE id = $1 LIMIT 1`,
      [actor.clinica_id],
    )
    const clinica = clinicaRows[0]
    if (!clinica) {
      return { status: 404, payload: { error: 'Clínica não encontrada.' } }
    }

    // Regra obrigatória: no máximo 1 acesso de secretária grátis por clínica
    if (papel === 'secretaria') {
      const secActive = await pool.query<{ id: string }>(
        `SELECT id FROM public.clinica_membros
         WHERE clinica_id = $1 AND papel = 'secretaria' AND status IN ('ativo', 'pausado')
         LIMIT 1`,
        [clinica.id],
      )
      const secPending = await pool.query<{ id: string }>(
        `SELECT id FROM public.clinica_convites
         WHERE clinica_id = $1 AND papel = 'secretaria' AND status = 'pendente' AND expires_at > NOW()
         LIMIT 1`,
        [clinica.id],
      )
      if (secActive.rows.length > 0 || secPending.rows.length > 0) {
        return {
          status: 409,
          payload: {
            error:
              'Cada clínica já tem direito a 1 acesso gratuito de secretária. Desligue ou cancele o convite atual antes de convidar outra secretária.',
          },
        }
      }
    }

    // Verifica se o e-mail já está em outra clínica ativa
    const existingMember = await pool.query<{ clinica_id: string }>(
      `SELECT m.clinica_id
       FROM public.clinica_membros m
       JOIN public.psicologos p ON p.id = m.psicologo_id
       WHERE lower(p.email) = lower($1) AND m.status IN ('ativo', 'pausado')
       LIMIT 1`,
      [email],
    )
    if (existingMember.rows.length > 0) {
      return {
        status: 409,
        payload: {
          error:
            existingMember.rows[0].clinica_id === clinica.id
              ? 'Esta pessoa já faz parte da sua clínica.'
              : 'Este e-mail já está vinculado a outra clínica ativa no GimPsique.',
        },
      }
    }

    // Cancela convite anterior pendente pro mesmo e-mail na mesma clínica
    await pool.query(
      `UPDATE public.clinica_convites
       SET status = 'cancelado'
       WHERE clinica_id = $1 AND lower(email) = lower($2) AND status = 'pendente'`,
      [clinica.id, email],
    )

    const rawToken = randomBytes(32).toString('hex')
    const tokenHash = sha256(rawToken)
    const inviteUrl = `${safeOrigin}/convite-clinica/${rawToken}`

    await pool.query(
      `INSERT INTO public.clinica_convites
         (clinica_id, email, nome_sugerido, papel, token_hash, convidado_por_psicologo_id, expires_at)
       VALUES ($1, $2, $3, $4, $5, $6, NOW() + make_interval(days => $7))`,
      [clinica.id, email, nomeSugerido, papel, tokenHash, actor.id, INVITE_VALID_DAYS],
    )

    const emailEnviado = await sendClinicInviteEmail({
      resendApiKey,
      emailFrom,
      toEmail: email,
      nomeConvidado: nomeSugerido,
      clinicaNome: clinica.nome,
      convidadoPor: actor.nome,
      papel,
      inviteUrl,
    })

    await logClinicAudit(pool, {
      clinicaId: clinica.id,
      atorId: actor.id,
      atorNome: actor.nome,
      acao: 'convidar_membro',
      alvoNome: nomeSugerido,
      detalhes: { email, papel, email_enviado: emailEnviado },
    })

    return {
      status: 200,
      payload: {
        ok: true,
        inviteUrl,
        emailEnviado,
        mensagem: emailEnviado
          ? `Convite enviado por e-mail para ${email}. Você também pode copiar o link abaixo para mandar no WhatsApp.`
          : 'Convite criado! Copie o link exclusivo abaixo e envie para a pessoa criar o próprio login e senha.',
      },
    }
  }

  // --------------------------------------------------------------------------
  // 4. CANCELAR CONVITE PENDENTE (APENAS CONTA PRINCIPAL)
  // --------------------------------------------------------------------------
  if (acao === 'clinica_cancelar_convite') {
    if (!actor.clinica_id || actor.clinica_papel !== 'conta_principal') {
      return { status: 403, payload: { error: 'Somente a conta principal pode cancelar convites.' } }
    }
    const conviteId = asTrimmed(reqData.conviteId, 80)
    if (!conviteId) {
      return { status: 400, payload: { error: 'Informe o convite.' } }
    }
    const res = await pool.query<{ email: string; nome_sugerido: string; papel: string }>(
      `UPDATE public.clinica_convites
       SET status = 'cancelado'
       WHERE id = $1 AND clinica_id = $2 AND status = 'pendente'
       RETURNING email, nome_sugerido, papel`,
      [conviteId, actor.clinica_id],
    )
    if (res.rows.length === 0) {
      return { status: 404, payload: { error: 'Convite pendente não encontrado.' } }
    }
    await logClinicAudit(pool, {
      clinicaId: actor.clinica_id,
      atorId: actor.id,
      atorNome: actor.nome,
      acao: 'cancelar_convite',
      alvoNome: res.rows[0].nome_sugerido,
      detalhes: { email: res.rows[0].email, papel: res.rows[0].papel },
    })
    return { status: 200, payload: { ok: true } }
  }

  // --------------------------------------------------------------------------
  // 5. ACEITAR CONVITE (USUÁRIO AUTENTICADO COM O PRÓPRIO LOGIN E SENHA)
  // --------------------------------------------------------------------------
  if (acao === 'clinica_aceitar_convite') {
    const rawToken = asTrimmed(reqData.token, 128)
    if (!rawToken || rawToken.length < 16) {
      return { status: 400, payload: { error: 'Link de convite inválido.' } }
    }
    const tokenHash = sha256(rawToken)

    const client = await pool.connect()
    try {
      await client.query('BEGIN')
      const invRes = await client.query<{
        id: string
        clinica_id: string
        email: string
        nome_sugerido: string
        papel: 'psicologo_afiliado' | 'secretaria'
        status: string
        expires_at: string
      }>(
        `SELECT id, clinica_id, email, nome_sugerido, papel, status, expires_at
         FROM public.clinica_convites
         WHERE token_hash = $1
         FOR UPDATE`,
        [tokenHash],
      )
      const inv = invRes.rows[0]
      if (!inv || inv.status !== 'pendente' || new Date(inv.expires_at).getTime() < Date.now()) {
        await client.query('ROLLBACK')
        return { status: 410, payload: { error: 'Este convite não é mais válido ou já expirou.' } }
      }

      if (inv.email.trim().toLowerCase() !== actor.email.trim().toLowerCase()) {
        await client.query('ROLLBACK')
        return {
          status: 403,
          payload: {
            error: `Este convite foi enviado para ${maskEmail(inv.email)}. Entre com o e-mail convidado para aceitar.`,
          },
        }
      }

      if (actor.clinica_id && actor.clinica_id !== inv.clinica_id) {
        await client.query('ROLLBACK')
        return {
          status: 409,
          payload: { error: 'Sua conta já está vinculada a outra clínica ativa.' },
        }
      }

      const { rows: clinicaRows } = await client.query<ClinicaRow>(
        `SELECT * FROM public.clinicas WHERE id = $1 FOR UPDATE`,
        [inv.clinica_id],
      )
      const clinica = clinicaRows[0]
      if (!clinica) {
        await client.query('ROLLBACK')
        return { status: 404, payload: { error: 'Clínica não encontrada.' } }
      }

      const { rows: ownerRows } = await client.query<{
        id: string
        trial_ends_at: string | null
        trial_ate: string | null
        paid_until: string | null
        status_assinatura: string | null
      }>(
        `SELECT id, trial_ends_at, trial_ate, paid_until, status_assinatura
         FROM public.psicologos
         WHERE id = $1
         LIMIT 1`,
        [clinica.dono_psicologo_id],
      )
      const owner = ownerRows[0]

      // Enforça 1 secretária ativa por clínica
      if (inv.papel === 'secretaria') {
        const secCheck = await client.query<{ id: string }>(
          `SELECT id FROM public.clinica_membros
           WHERE clinica_id = $1 AND papel = 'secretaria' AND status IN ('ativo', 'pausado')
           LIMIT 1`,
          [clinica.id],
        )
        if (secCheck.rows.length > 0) {
          await client.query('ROLLBACK')
          return {
            status: 409,
            payload: { error: 'Esta clínica já possui uma secretária ativa.' },
          }
        }
      }

      // Insere vínculo ativo (por padrão sem compartilhar agenda até o psicólogo liberar!)
      await client.query(
        `INSERT INTO public.clinica_membros
           (clinica_id, psicologo_id, papel, status, compartilhar_agenda_nivel, entra_na_proxima_cobranca)
         VALUES ($1, $2, $3, 'ativo', 'nao_compartilhar', TRUE)`,
        [clinica.id, actor.id, inv.papel],
      )

      // Regras de teste grátis e cobrança (Prompt 32 itens 3, 7 e 8):
      // - Secretária: gratuita (isenta), acompanha status da clínica.
      // - Psicólogo afiliado: os 14 dias grátis valem UMA VEZ pra clínica (data da conta principal).
      //   Quem entra depois do teste da clínica NÃO ganha novo teste grátis de 14 dias.
      if (inv.papel === 'secretaria') {
        await client.query(
          `UPDATE public.psicologos
           SET tipo_acesso = 'secretaria',
               clinica_id = $1,
               clinica_papel = 'secretaria',
               status_conta = 'ativo',
               status_assinatura = 'isenta',
               valor_mensalidade = 0,
               clinica_nome = $2,
               updated_at = NOW()
           WHERE id = $3`,
          [clinica.id, clinica.nome, actor.id],
        )
      } else {
        // Os 14 dias grátis valem UMA VEZ para a clínica toda (quando a conta principal entra).
        // Se o teste da clínica já acabou (ou se owner.trial_ends_at for nulo), o convidado NUNCA ganha
        // um novo teste grátis de 14 dias nem de 7 dias — entra direto na regra de cobrança da clínica.
        const ownerTrialEnds = owner?.trial_ends_at ?? null
        const ownerTrialAte = owner?.trial_ate ?? null
        const clinicStillInTrial =
          Boolean(ownerTrialEnds && new Date(ownerTrialEnds).getTime() > Date.now()) &&
          !owner?.paid_until
        const effectiveTrialEnds = clinicStillInTrial
          ? ownerTrialEnds
          : ownerTrialEnds || new Date(Date.now() - 60_000).toISOString()
        const effectiveTrialAte = clinicStillInTrial
          ? ownerTrialAte
          : ownerTrialAte || new Date(Date.now() - 86_400_000).toISOString().slice(0, 10)
        const inheritPaidUntil = clinica.modo_cobranca === 'centralizada' ? owner?.paid_until ?? null : null
        const nextStatusAssinatura =
          clinica.modo_cobranca === 'centralizada'
            ? owner?.status_assinatura || (clinicStillInTrial ? 'trial' : 'ativa')
            : clinicStillInTrial
              ? 'trial'
              : 'atrasada'

        await client.query(
          `UPDATE public.psicologos
           SET tipo_acesso = 'psicologo',
               clinica_id = $1,
               clinica_papel = 'psicologo_afiliado',
               status_conta = 'ativo',
               trial_ends_at = $2::timestamptz,
               trial_ate = $3::date,
               paid_until = COALESCE($4::timestamptz, paid_until),
               status_assinatura = $5,
               clinica_nome = COALESCE(NULLIF(clinica_nome, ''), $6),
               updated_at = NOW()
           WHERE id = $7`,
          [
            clinica.id,
            effectiveTrialEnds,
            effectiveTrialAte,
            inheritPaidUntil,
            nextStatusAssinatura,
            clinica.nome,
            actor.id,
          ],
        )
      }

      await client.query(
        `UPDATE public.clinica_convites
         SET status = 'aceito', aceito_em = NOW(), aceito_por_psicologo_id = $1
         WHERE id = $2`,
        [actor.id, inv.id],
      )

      await logClinicAudit(client, {
        clinicaId: clinica.id,
        atorId: actor.id,
        atorNome: actor.nome,
        acao: 'aceitar_convite',
        alvoId: actor.id,
        alvoNome: actor.nome,
        detalhes: { papel: inv.papel, email: actor.email },
      })

      await client.query('COMMIT')
      return {
        status: 200,
        payload: {
          ok: true,
          clinica_nome: clinica.nome,
          papel: inv.papel,
          mensagem:
            inv.papel === 'secretaria'
              ? `Acesso de secretária ativado na clínica ${clinica.nome}!`
              : `Bem-vindo(a) à clínica ${clinica.nome}! Seus pacientes e prontuários continuam 100% sigilosos e só você os vê.`,
        },
      }
    } catch (err) {
      await client.query('ROLLBACK').catch(() => {})
      console.error('[GimPsique clinica_aceitar_convite]', err)
      return { status: 500, payload: { error: 'Não foi possível concluir o vínculo com a clínica.' } }
    } finally {
      client.release()
    }
  }

  // --------------------------------------------------------------------------
  // 6. CADA PSICÓLOGO ESCOLHE SE COMPARTILHA A PRÓPRIA AGENDA E EM QUAL NÍVEL
  // --------------------------------------------------------------------------
  if (acao === 'clinica_atualizar_compartilhamento') {
    if (!actor.clinica_id || actor.tipo_acesso === 'secretaria') {
      return { status: 403, payload: { error: 'Recurso disponível para psicólogos vinculados a uma clínica.' } }
    }
    const nivel = asTrimmed(reqData.compartilhar_agenda_nivel, 30) as SharingLevel
    if (!['nao_compartilhar', 'ocupado_livre', 'agenda_completa'].includes(nivel)) {
      return { status: 400, payload: { error: 'Nível de compartilhamento inválido.' } }
    }
    await pool.query(
      `UPDATE public.clinica_membros
       SET compartilhar_agenda_nivel = $1, updated_at = NOW()
       WHERE clinica_id = $2 AND psicologo_id = $3 AND status = 'ativo'`,
      [nivel, actor.clinica_id, actor.id],
    )
    await logClinicAudit(pool, {
      clinicaId: actor.clinica_id,
      atorId: actor.id,
      atorNome: actor.nome,
      acao: 'alterar_compartilhamento_agenda',
      alvoId: actor.id,
      alvoNome: actor.nome,
      detalhes: { compartilhar_agenda_nivel: nivel },
    })
    return { status: 200, payload: { ok: true, compartilhar_agenda_nivel: nivel } }
  }

  // --------------------------------------------------------------------------
  // 7. DESLIGAR ACESSO NA HORA (CONTA PRINCIPAL) OU SAIR DA CLÍNICA (AFILIADO)
  // --------------------------------------------------------------------------
  if (acao === 'clinica_desligar_membro' || acao === 'clinica_sair_da_clinica') {
    if (!actor.clinica_id) {
      return { status: 400, payload: { error: 'Você não está vinculado a uma clínica.' } }
    }

    const isSelfLeave = acao === 'clinica_sair_da_clinica'
    let targetPsicologoId = actor.id

    if (!isSelfLeave) {
      if (actor.clinica_papel !== 'conta_principal') {
        return { status: 403, payload: { error: 'Somente a conta principal pode desligar acessos.' } }
      }
      targetPsicologoId = asTrimmed(reqData.psicologoId, 80)
      if (!targetPsicologoId || targetPsicologoId === actor.id) {
        return { status: 400, payload: { error: 'Informe um membro válido para desligar.' } }
      }
    } else if (actor.clinica_papel === 'conta_principal') {
      return {
        status: 400,
        payload: {
          error:
            'A conta principal não pode sair como afiliado. Desligue os outros acessos antes se quiser voltar a usar sozinho.',
        },
      }
    }

    const client = await pool.connect()
    try {
      await client.query('BEGIN')
      const mRes = await client.query<{
        id: string
        papel: ClinicMemberRole
        psicologo_id: string
        auth_user_id: string
        nome: string
        email: string
      }>(
        `SELECT m.id, m.papel, m.psicologo_id, p.auth_user_id, p.nome, p.email
         FROM public.clinica_membros m
         JOIN public.psicologos p ON p.id = m.psicologo_id
         WHERE m.clinica_id = $1 AND m.psicologo_id = $2 AND m.status IN ('ativo', 'pausado')
         FOR UPDATE`,
        [actor.clinica_id, targetPsicologoId],
      )
      const target = mRes.rows[0]
      if (!target) {
        await client.query('ROLLBACK')
        return { status: 404, payload: { error: 'Membro ativo não encontrado nesta clínica.' } }
      }

      await client.query(
        `UPDATE public.clinica_membros
         SET status = 'desligado',
             desligado_em = NOW(),
             desligado_por_psicologo_id = $1,
             sai_na_proxima_cobranca = TRUE,
             updated_at = NOW()
         WHERE id = $2`,
        [actor.id, target.id],
      )

      if (target.papel === 'secretaria') {
        // Secretária perde o acesso na hora e todas as sessões são encerradas imediatamente
        await client.query(
          `UPDATE public.psicologos
           SET clinica_id = NULL,
               clinica_papel = NULL,
               status_conta = 'bloqueado',
               updated_at = NOW()
           WHERE id = $1`,
          [target.psicologo_id],
        )
        await client.query(`DELETE FROM neon_auth.session WHERE "userId" = $1::uuid`, [
          target.auth_user_id,
        ])
      } else {
        // Psicólogo sai da clínica:
        // - Perde vínculo com a clínica NA HORA (clínica não vê mais nada dele!)
        // - Para de contar na mensalidade da clínica a partir da próxima cobrança
        // - TODOS os pacientes, prontuários, evoluções e financeiro continuam 100% com ele
        // - Pode exportar tudo e seguir como conta própria pagando R$ 49/mês!
        await client.query(
          `UPDATE public.psicologos
           SET clinica_id = NULL,
               clinica_papel = NULL,
               valor_mensalidade = $2,
               updated_at = NOW()
           WHERE id = $1`,
          [target.psicologo_id, DEFAULT_PLAN_PRICE],
        )
        // Se foi desligado pela clínica, revoga sessão atual para forçar recarga limpa sem vínculo
        if (!isSelfLeave) {
          await client.query(`DELETE FROM neon_auth.session WHERE "userId" = $1::uuid`, [
            target.auth_user_id,
          ])
        }
      }

      await logClinicAudit(client, {
        clinicaId: actor.clinica_id,
        atorId: actor.id,
        atorNome: actor.nome,
        acao: isSelfLeave ? 'sair_da_clinica' : 'desligar_membro',
        alvoId: target.psicologo_id,
        alvoNome: target.nome,
        detalhes: {
          papel: target.papel,
          email: target.email,
          dados_preservados_com_psicologo: target.papel !== 'secretaria',
        },
      })

      await client.query('COMMIT')
      return {
        status: 200,
        payload: {
          ok: true,
          mensagem:
            target.papel === 'secretaria'
              ? `Acesso da secretária ${target.nome} desligado imediatamente.`
              : isSelfLeave
                ? 'Você saiu da clínica. Seus pacientes, prontuários e financeiro continuam 100% com você — você pode exportar tudo ou continuar usando o GimPsique como conta própria (R$ 49/mês).'
                : `${target.nome} foi desligado(a) da clínica imediatamente e deixará de contar na próxima cobrança. Os pacientes e prontuários dele(a) continuam preservados com ele(a).`,
        },
      }
    } catch (err) {
      await client.query('ROLLBACK').catch(() => {})
      console.error('[GimPsique clinica_desligar_membro]', err)
      return { status: 500, payload: { error: 'Não foi possível concluir o desligamento agora.' } }
    } finally {
      client.release()
    }
  }

  // --------------------------------------------------------------------------
  // 8. AGENDA COMPARTILHADA DA EQUIPE / RECEPÇÃO (PROJEÇÃO ESTRITA SEM PRONTUÁRIO!)
  // --------------------------------------------------------------------------
  if (acao === 'clinica_agenda_equipe') {
    if (!actor.clinica_id) {
      return { status: 200, payload: { ok: true, clinica: null, profissionais: [], sessoes: [], pacientes_recepcao: [] } }
    }

    const { rows: clinicaRows } = await pool.query<ClinicaRow>(
      `SELECT * FROM public.clinicas WHERE id = $1 LIMIT 1`,
      [actor.clinica_id],
    )
    const clinica = clinicaRows[0]
    if (!clinica) {
      return { status: 404, payload: { error: 'Clínica não encontrada.' } }
    }

    // Confirma que o ator está ATIVO na clínica agora
    const myMem = await pool.query<{ papel: ClinicMemberRole; status: string }>(
      `SELECT papel, status FROM public.clinica_membros
       WHERE clinica_id = $1 AND psicologo_id = $2 AND status = 'ativo'
       LIMIT 1`,
      [clinica.id, actor.id],
    )
    if (myMem.rows.length === 0) {
      return { status: 403, payload: { error: 'Seu acesso a esta clínica não está ativo.' } }
    }
    const callerRole = myMem.rows[0].papel

    const inicioIso = asTrimmed(reqData.inicioIso, 40)
    const fimIso = asTrimmed(reqData.fimIso, 40)
    const startDate = inicioIso && !Number.isNaN(Date.parse(inicioIso))
      ? new Date(inicioIso)
      : new Date(Date.now() - 7 * 86400_000)
    const endDate = fimIso && !Number.isNaN(Date.parse(fimIso))
      ? new Date(fimIso)
      : new Date(Date.now() + 21 * 86400_000)

    const { rows: teamPsychs } = await pool.query<{
      psicologo_id: string
      nome: string
      papel: ClinicMemberRole
      compartilhar_agenda_nivel: SharingLevel
      duracao_sessao_padrao: number | null
      valor_sessao_padrao: string | number | null
    }>(
      `SELECT m.psicologo_id, p.nome, m.papel, m.compartilhar_agenda_nivel,
              p.duracao_sessao_padrao, p.valor_sessao_padrao
       FROM public.clinica_membros m
       JOIN public.psicologos p ON p.id = m.psicologo_id
       WHERE m.clinica_id = $1 AND m.status = 'ativo' AND m.papel IN ('conta_principal', 'psicologo_afiliado')
       ORDER BY p.nome ASC`,
      [clinica.id],
    )

    // Determina quais psicólogos podem aparecer e em qual nível
    const visibleByPsychId = new Map<string, { nome: string; nivel: SharingLevel }>()
    for (const prof of teamPsychs) {
      if (callerRole === 'secretaria') {
        // Secretária vê agenda completa de agendamento (sem NENHUM dado clínico!)
        visibleByPsychId.set(prof.psicologo_id, { nome: prof.nome, nivel: 'agenda_completa' })
      } else if (prof.psicologo_id === actor.id) {
        // O próprio psicólogo vê a própria agenda na visão da equipe
        visibleByPsychId.set(prof.psicologo_id, { nome: prof.nome, nivel: 'agenda_completa' })
      } else {
        const eff = resolveEffectiveSharingLevel(
          clinica.agenda_compartilhada_nivel_padrao,
          prof.compartilhar_agenda_nivel,
        )
        if (eff !== 'nao_compartilhar') {
          visibleByPsychId.set(prof.psicologo_id, { nome: prof.nome, nivel: eff })
        }
      }
    }

    const visibleIds = Array.from(visibleByPsychId.keys())
    let sessoesOut: Record<string, unknown>[] = []

    if (visibleIds.length > 0) {
      // PROJEÇÃO ESTRITA: NUNCA seleciona evolucao, anotacoes_privadas, humor, ansiedade,
      // emocoes, temas, queixa_principal, historico_clinico ou qualquer dado clínico!
      const { rows: sRows } = await pool.query<{
        id: string
        psicologo_id: string
        paciente_id: string
        data_hora: string
        duracao_minutos: number
        modalidade: string
        status: string
        confirmacao_status: string | null
        confirmacao_token: string | null
        paciente_nome: string
        paciente_telefone: string | null
      }>(
        `SELECT s.id, s.psicologo_id, s.paciente_id, s.data_hora, s.duracao_minutos,
                s.modalidade, s.status,
                s.confirmacao_paciente_status AS confirmacao_status,
                s.confirmacao_token,
                p.nome AS paciente_nome, p.telefone AS paciente_telefone
         FROM public.sessoes s
         JOIN public.pacientes p ON p.id = s.paciente_id
         WHERE s.psicologo_id = ANY($1::uuid[])
           AND s.data_hora >= $2::timestamptz
           AND s.data_hora <= $3::timestamptz
           AND s.status <> 'cancelada'
         ORDER BY s.data_hora ASC`,
        [visibleIds, startDate.toISOString(), endDate.toISOString()],
      )

      sessoesOut = sRows.map((row) => {
        const meta = visibleByPsychId.get(row.psicologo_id)!
        if (meta.nivel === 'ocupado_livre') {
          // Modo ocupado/livre: ZERO nome de paciente, ZERO telefone, ZERO modalidade
          return {
            id: row.id,
            psicologo_id: row.psicologo_id,
            psicologo_nome: meta.nome,
            data_hora: row.data_hora,
            duracao_minutos: row.duracao_minutos,
            status: 'ocupado',
            nivel: 'ocupado_livre',
          }
        }
        return {
          id: row.id,
          psicologo_id: row.psicologo_id,
          psicologo_nome: meta.nome,
          paciente_id: callerRole === 'secretaria' ? row.paciente_id : undefined,
          paciente_nome: row.paciente_nome,
          paciente_telefone: callerRole === 'secretaria' ? row.paciente_telefone : undefined,
          data_hora: row.data_hora,
          duracao_minutos: row.duracao_minutos,
          modalidade: row.modalidade,
          status: row.status,
          confirmacao_status: row.confirmacao_status,
          confirmacao_token: callerRole === 'secretaria' ? row.confirmacao_token : undefined,
          nivel: 'agenda_completa',
        }
      })
    }

    // Para a secretária, retorna também lista básica de pacientes (SOMENTE id, psicologo_id, nome, telefone!)
    let pacientesRecepcao: unknown[] = []
    if (callerRole === 'secretaria' && visibleIds.length > 0) {
      const pRes = await pool.query(
        `SELECT id, psicologo_id, nome, telefone
         FROM public.pacientes
         WHERE psicologo_id = ANY($1::uuid[]) AND status = 'ativo'
         ORDER BY nome ASC`,
        [visibleIds],
      )
      pacientesRecepcao = pRes.rows
    }

    return {
      status: 200,
      payload: {
        ok: true,
        papel_atual: callerRole,
        nivel_clinica: clinica.agenda_compartilhada_nivel_padrao,
        profissionais: teamPsychs.map((p) => ({
          psicologo_id: p.psicologo_id,
          nome: p.nome,
          duracao_sessao_padrao: p.duracao_sessao_padrao ?? 50,
          nivel_visivel: visibleByPsychId.get(p.psicologo_id)?.nivel ?? 'nao_compartilhar',
        })),
        sessoes: sessoesOut,
        pacientes_recepcao: pacientesRecepcao,
      },
    }
  }

  // --------------------------------------------------------------------------
  // 9. SECRETÁRIA: MARCAR, REMARCAR, CONFIRMAR PRESENÇA E CADASTRAR NOME+TELEFONE
  // --------------------------------------------------------------------------
  if (acao === 'clinica_secretaria_acao_agenda') {
    if (!actor.clinica_id || actor.clinica_papel !== 'secretaria') {
      return { status: 403, payload: { error: 'Ação exclusiva do acesso de secretária ativa.' } }
    }

    const activeSec = await pool.query<{ id: string }>(
      `SELECT id FROM public.clinica_membros
       WHERE clinica_id = $1 AND psicologo_id = $2 AND papel = 'secretaria' AND status = 'ativo'
       LIMIT 1`,
      [actor.clinica_id, actor.id],
    )
    if (activeSec.rows.length === 0) {
      return { status: 403, payload: { error: 'Seu acesso de secretária não está ativo.' } }
    }

    const sub = asTrimmed(reqData.subacao, 40)

    if (sub === 'cadastrar_paciente_basico') {
      const psicologoId = asTrimmed(reqData.psicologoId, 80)
      const nome = asTrimmed(reqData.nome, 140)
      const telefone = asTrimmed(reqData.telefone, 30)
      if (!psicologoId || !nome) {
        return { status: 400, payload: { error: 'Informe o psicólogo e o nome do paciente.' } }
      }
      const memberOk = await pool.query<{ id: string }>(
        `SELECT id FROM public.clinica_membros
         WHERE clinica_id = $1 AND psicologo_id = $2 AND status = 'ativo' AND papel <> 'secretaria'
         LIMIT 1`,
        [actor.clinica_id, psicologoId],
      )
      if (memberOk.rows.length === 0) {
        return { status: 403, payload: { error: 'Profissional não pertence a esta clínica.' } }
      }
      const ins = await pool.query<{ id: string; nome: string; telefone: string | null }>(
        `INSERT INTO public.pacientes (psicologo_id, nome, telefone, status)
         VALUES ($1, $2, NULLIF($3, ''), 'ativo')
         RETURNING id, nome, telefone`,
        [psicologoId, nome, telefone],
      )
      return { status: 200, payload: { ok: true, paciente: ins.rows[0] } }
    }

    if (sub === 'criar_sessao') {
      const psicologoId = asTrimmed(reqData.psicologoId, 80)
      const pacienteId = asTrimmed(reqData.pacienteId, 80)
      const dataHora = asTrimmed(reqData.dataHora, 40)
      const modalidade = reqData.modalidade === 'online' ? 'online' : 'presencial'
      const duracao = Math.min(240, Math.max(15, Number(reqData.duracaoMinutos) || 50))

      if (!psicologoId || !pacienteId || !dataHora || Number.isNaN(Date.parse(dataHora))) {
        return { status: 400, payload: { error: 'Informe profissional, paciente, data e horário válidos.' } }
      }

      const psychRes = await pool.query<{ valor_sessao_padrao: string | number | null }>(
        `SELECT p.valor_sessao_padrao
         FROM public.clinica_membros m
         JOIN public.psicologos p ON p.id = m.psicologo_id
         WHERE m.clinica_id = $1 AND m.psicologo_id = $2 AND m.status = 'ativo' AND m.papel <> 'secretaria'
         LIMIT 1`,
        [actor.clinica_id, psicologoId],
      )
      if (psychRes.rows.length === 0) {
        return { status: 403, payload: { error: 'Profissional não pertence a esta clínica.' } }
      }

      const pacRes = await pool.query<{ id: string; valor_sessao: string | number | null }>(
        `SELECT id, valor_sessao FROM public.pacientes WHERE id = $1 AND psicologo_id = $2 LIMIT 1`,
        [pacienteId, psicologoId],
      )
      if (pacRes.rows.length === 0) {
        return { status: 404, payload: { error: 'Paciente não encontrado na agenda deste profissional.' } }
      }

      // Secretária nunca altera preço: usa o valor já definido pelo psicólogo no paciente ou padrão
      const valorPadrao = Number(
        pacRes.rows[0].valor_sessao ?? psychRes.rows[0].valor_sessao_padrao ?? 0,
      )
      const confirmToken = randomBytes(16).toString('hex')

      const ins = await pool.query<{ id: string }>(
        `INSERT INTO public.sessoes
           (psicologo_id, paciente_id, data_hora, duracao_minutos, modalidade, status,
            valor, status_pagamento, confirmacao_token)
         VALUES ($1, $2, $3::timestamptz, $4, $5, 'agendada', $6, 'pendente', $7)
         RETURNING id`,
        [psicologoId, pacienteId, new Date(dataHora).toISOString(), duracao, modalidade, valorPadrao, confirmToken],
      )
      return { status: 200, payload: { ok: true, sessao_id: ins.rows[0].id } }
    }

    if (sub === 'remarcar_sessao') {
      const sessaoId = asTrimmed(reqData.sessaoId, 80)
      const dataHora = asTrimmed(reqData.dataHora, 40)
      if (!sessaoId || !dataHora || Number.isNaN(Date.parse(dataHora))) {
        return { status: 400, payload: { error: 'Informe sessão e nova data/horário válidos.' } }
      }
      const upd = await pool.query<{ id: string }>(
        `UPDATE public.sessoes s
         SET data_hora = $1::timestamptz,
             status = 'agendada',
             confirmacao_paciente_status = NULL,
             lembrete_email_enviado_em = NULL,
             updated_at = NOW()
         FROM public.clinica_membros m
         WHERE s.id = $2
           AND m.clinica_id = $3
           AND m.psicologo_id = s.psicologo_id
           AND m.status = 'ativo'
           AND m.papel <> 'secretaria'
         RETURNING s.id`,
        [new Date(dataHora).toISOString(), sessaoId, actor.clinica_id],
      )
      if (upd.rows.length === 0) {
        return { status: 404, payload: { error: 'Sessão não encontrada nesta clínica.' } }
      }
      return { status: 200, payload: { ok: true } }
    }

    if (sub === 'confirmar_presenca') {
      const sessaoId = asTrimmed(reqData.sessaoId, 80)
      if (!sessaoId) {
        return { status: 400, payload: { error: 'Informe a sessão.' } }
      }
      const upd = await pool.query<{ id: string }>(
        `UPDATE public.sessoes s
         SET status = CASE WHEN s.status IN ('aguardando_confirmacao', 'agendada') THEN 'confirmada' ELSE s.status END,
             confirmacao_paciente_status = 'confirmada',
             confirmacao_paciente_em = NOW(),
             updated_at = NOW()
         FROM public.clinica_membros m
         WHERE s.id = $1
           AND m.clinica_id = $2
           AND m.psicologo_id = s.psicologo_id
           AND m.status = 'ativo'
           AND m.papel <> 'secretaria'
         RETURNING s.id`,
        [sessaoId, actor.clinica_id],
      )
      if (upd.rows.length === 0) {
        return { status: 404, payload: { error: 'Sessão não encontrada nesta clínica.' } }
      }
      return { status: 200, payload: { ok: true } }
    }

    return { status: 400, payload: { error: 'Subação de recepção não reconhecida.' } }
  }

  // --------------------------------------------------------------------------
  // 10. SECRETÁRIA: PAGAMENTOS (QUEM PAGOU, PENDENTES E COBRANÇA PRONTA — ZERO PRONTUÁRIO!)
  // --------------------------------------------------------------------------
  if (acao === 'clinica_secretaria_pagamentos') {
    if (!actor.clinica_id || actor.clinica_papel !== 'secretaria') {
      return { status: 403, payload: { error: 'Ação exclusiva do acesso de secretária ativa.' } }
    }
    const activeSec = await pool.query<{ id: string }>(
      `SELECT id FROM public.clinica_membros
       WHERE clinica_id = $1 AND psicologo_id = $2 AND papel = 'secretaria' AND status = 'ativo'
       LIMIT 1`,
      [actor.clinica_id, actor.id],
    )
    if (activeSec.rows.length === 0) {
      return { status: 403, payload: { error: 'Seu acesso de secretária não está ativo.' } }
    }

    const mesIso = asTrimmed(reqData.mes, 7) || getTodaySaoPauloIso().slice(0, 7)
    const { rows } = await pool.query<{
      sessao_id: string
      psicologo_id: string
      psicologo_nome: string
      chave_pix: string | null
      cobranca_gentil_template: string | null
      paciente_nome: string
      paciente_telefone: string | null
      data_hora: string
      status: string
      status_pagamento: string
      valor: string | number | null
      valor_pago: string | number | null
      forma_pagamento: string | null
      data_pagamento: string | null
    }>(
      `SELECT s.id AS sessao_id,
              s.psicologo_id,
              pr.nome AS psicologo_nome,
              pr.chave_pix,
              pr.mensagem_cobranca_padrao AS cobranca_gentil_template,
              pa.nome AS paciente_nome,
              pa.telefone AS paciente_telefone,
              s.data_hora,
              s.status,
              s.status_pagamento,
              s.valor,
              s.valor_recebido AS valor_pago,
              s.forma_pagamento,
              s.data_pagamento
       FROM public.sessoes s
       JOIN public.clinica_membros m ON m.psicologo_id = s.psicologo_id
       JOIN public.psicologos pr ON pr.id = s.psicologo_id
       JOIN public.pacientes pa ON pa.id = s.paciente_id
       WHERE m.clinica_id = $1
         AND m.status = 'ativo'
         AND m.papel <> 'secretaria'
         AND to_char(s.data_hora AT TIME ZONE 'America/Sao_Paulo', 'YYYY-MM') = $2
         AND (s.status = 'realizada' OR s.status_pagamento IN ('pago', 'parcial') OR s.cobrar_falta = TRUE)
         AND s.status <> 'cancelada'
       ORDER BY s.data_hora DESC`,
      [actor.clinica_id, mesIso],
    )

    const itens = rows.map((r) => {
      const valorNum = Number(r.valor ?? 0)
      const dataBr = new Intl.DateTimeFormat('pt-BR', {
        timeZone: 'America/Sao_Paulo',
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
      }).format(new Date(r.data_hora))
      const valorBr = valorNum.toFixed(2).replace('.', ',')
      const template =
        r.cobranca_gentil_template?.trim() ||
        'Olá, {nome}! Passando para lembrar do pagamento da sessão do dia {data}, no valor de R$ {valor}. Pode ser por Pix: {chave_pix}. Qualquer dúvida, me chama por aqui. Obrigado(a)!'
      const mensagemCobranca = template
        .replace(/\{nome\}/gi, r.paciente_nome.split(' ')[0] || r.paciente_nome)
        .replace(/\{data\}/gi, dataBr)
        .replace(/\{valor\}/gi, valorBr)
        .replace(/\{chave_pix\}/gi, r.chave_pix?.trim() || '(solicitar chave Pix)')

      return {
        sessao_id: r.sessao_id,
        psicologo_id: r.psicologo_id,
        psicologo_nome: r.psicologo_nome,
        paciente_nome: r.paciente_nome,
        paciente_telefone: r.paciente_telefone,
        data_hora: r.data_hora,
        status: r.status,
        status_pagamento: r.status_pagamento,
        valor: valorNum,
        valor_pago: Number(r.valor_pago ?? 0),
        forma_pagamento: r.forma_pagamento,
        data_pagamento: r.data_pagamento,
        mensagem_cobranca: mensagemCobranca,
      }
    })

    return { status: 200, payload: { ok: true, mes: mesIso, itens } }
  }

  if (acao === 'clinica_secretaria_marcar_pago') {
    if (!actor.clinica_id || actor.clinica_papel !== 'secretaria') {
      return { status: 403, payload: { error: 'Ação exclusiva do acesso de secretária ativa.' } }
    }
    const sessaoId = asTrimmed(reqData.sessaoId, 80)
    const forma = asTrimmed(reqData.formaPagamento, 30) || 'pix'
    const validFormas = ['pix', 'cartao_credito', 'cartao_debito', 'dinheiro', 'transferencia', 'convenio']
    const safeForma = validFormas.includes(forma) ? forma : 'pix'

    if (!sessaoId) {
      return { status: 400, payload: { error: 'Informe a sessão.' } }
    }

    // Secretária marca como pago SEM alterar o valor da sessão!
    const upd = await pool.query<{ id: string }>(
      `UPDATE public.sessoes s
       SET status_pagamento = 'pago',
           valor_recebido = COALESCE(s.valor, 0),
           forma_pagamento = $1,
           data_pagamento = CURRENT_DATE,
           updated_at = NOW()
       FROM public.clinica_membros m
       WHERE s.id = $2
         AND m.clinica_id = $3
         AND m.psicologo_id = s.psicologo_id
         AND m.status = 'ativo'
         AND m.papel <> 'secretaria'
       RETURNING s.id`,
      [safeForma, sessaoId, actor.clinica_id],
    )
    if (upd.rows.length === 0) {
      return { status: 404, payload: { error: 'Sessão não encontrada nesta clínica.' } }
    }
    return { status: 200, payload: { ok: true } }
  }

  return { status: 400, payload: { error: 'Ação de clínica não reconhecida.' } }
}

export async function executarCriarCheckoutAsaas(params: {
  authHeader: string | string[] | undefined
  originHeader?: string | string[] | undefined
  databaseUrl: string | undefined
  neonDataApiUrl: string | undefined
  asaasApiKey: string | undefined
  asaasEnv: string | undefined
  appUrl: string | undefined
}): Promise<{ status: number; payload: Record<string, unknown> }> {
  const {
    authHeader,
    originHeader,
    databaseUrl,
    neonDataApiUrl,
    asaasApiKey,
    asaasEnv,
    appUrl,
  } = params

  if (!databaseUrl?.trim()) {
    return {
      status: 503,
      payload: { error: 'Banco de dados não configurado no servidor.' },
    }
  }

  if (!asaasApiKey?.trim()) {
    return {
      status: 503,
      payload: {
        error:
          'O pagamento online via Asaas ainda está sendo ativado. Fale com o suporte no WhatsApp para liberar seu acesso.',
      },
    }
  }

  const authUserId = await resolveAuthenticatedUserId(authHeader, neonDataApiUrl)
  if (!authUserId) {
    return {
      status: 401,
      payload: { error: 'Sessão não autenticada. Faça login novamente.' },
    }
  }

  const pool = getPool(databaseUrl.trim())
  const psicologo = await loadCurrentProfile(pool, authUserId)
  if (!psicologo) {
    return {
      status: 404,
      payload: { error: 'Conta profissional não encontrada.' },
    }
  }

  if (psicologo.tipo_acesso === 'secretaria' || psicologo.clinica_papel === 'secretaria') {
    return {
      status: 403,
      payload: {
        error: 'O acesso de secretária é gratuito (1 por clínica) e não precisa de assinatura própria.',
      },
    }
  }

  const todayIso = getTodaySaoPauloIso()
  let valorBase = DEFAULT_PLAN_PRICE
  let valorFinal = DEFAULT_PLAN_PRICE
  let descontoPercent = 0
  let quantidadeAcessos = 1
  let isClinicCentralized = false
  let hasOneTimeDiscount = false
  let checkoutLabel = 'GimPsique - Sistema Para Psicólogos'
  let checkoutDescription = 'GimPsique - Sistema Para Psicólogos'

  if (psicologo.clinica_id) {
    const { rows: clinicaRows } = await pool.query<ClinicaRow>(
      `SELECT * FROM public.clinicas WHERE id = $1 LIMIT 1`,
      [psicologo.clinica_id],
    )
    const clinica = clinicaRows[0]

    if (clinica) {
      if (clinica.modo_cobranca === 'centralizada' && psicologo.clinica_papel === 'psicologo_afiliado') {
        return {
          status: 403,
          payload: {
            error:
              'A assinatura desta clínica está no modo centralizado e é paga pela conta principal. Fale com a responsável da clínica.',
          },
        }
      }

      if (clinica.modo_cobranca === 'centralizada' && psicologo.clinica_papel === 'conta_principal') {
        const { resumoCobranca } = await buildClinicSummary(pool, clinica)
        isClinicCentralized = true
        quantidadeAcessos = Math.max(1, resumoCobranca.acessos_pagantes)
        valorBase = resumoCobranca.valor_base_total || roundMoney(quantidadeAcessos * DEFAULT_PLAN_PRICE)
        valorFinal = resumoCobranca.valor_mensal_final
        if (valorFinal <= 0) {
          return {
            status: 400,
            payload: {
              error:
                'Sua clínica possui 100% de desconto cadastrado. Solicite a liberação gratuita pelo suporte no WhatsApp.',
            },
          }
        }
        valorFinal = Math.max(5.0, valorFinal)
        descontoPercent =
          valorBase > 0 && valorFinal < valorBase
            ? roundMoney(((valorBase - valorFinal) / valorBase) * 100)
            : 0
        checkoutLabel =
          quantidadeAcessos > 1
            ? `GimPsique - Clínica ${clinica.nome} (${quantidadeAcessos} acessos)`
            : 'GimPsique - Sistema Para Psicólogos'
        checkoutDescription =
          descontoPercent > 0
            ? `GimPsique - Clínica ${clinica.nome} — ${quantidadeAcessos} acesso(s) ativo(s) com desconto aplicado`
            : `GimPsique - Clínica ${clinica.nome} — ${quantidadeAcessos} acesso(s) ativo(s) (R$ 49,00 por acesso)`
      } else {
        // Modo compartilhado: cada psicólogo paga seu próprio acesso (com desconto de acesso/clínica se houver)
        const mRes = await pool.query<{
          valor_acesso_personalizado: string | number | null
          desconto_percent: string | number | null
          desconto_motivo: string | null
          desconto_inicio: string | null
          desconto_fim: string | null
        }>(
          `SELECT valor_acesso_personalizado, desconto_percent, desconto_motivo, desconto_inicio, desconto_fim
           FROM public.clinica_membros
           WHERE clinica_id = $1 AND psicologo_id = $2 AND status = 'ativo'
           LIMIT 1`,
          [clinica.id, psicologo.id],
        )
        const m = mRes.rows[0]
        const seatPricing = computeSeatPricing({
          papel: psicologo.clinica_papel ?? 'psicologo_afiliado',
          memberFixedPrice: m?.valor_acesso_personalizado ?? null,
          memberPercent: m?.desconto_percent ?? 0,
          memberReason: m?.desconto_motivo ?? null,
          memberStart: m?.desconto_inicio ?? null,
          memberEnd: m?.desconto_fim ?? null,
          profileFixedPrice: psicologo.desconto_valor_fixo,
          profileOneTimePercent: psicologo.desconto_proxima_fatura_percent,
          clinic: clinica,
          todayIso,
        })
        valorBase = seatPricing.valorBase
        valorFinal = seatPricing.valorFinal
        descontoPercent = seatPricing.descontoPercentEfetivo
        hasOneTimeDiscount = seatPricing.origemDesconto === 'fatura_unica'
      }
    }
  } else {
    // Psicólogo autônomo
    const soloPricing = computeSeatPricing({
      papel: 'conta_principal',
      memberFixedPrice: psicologo.desconto_valor_fixo,
      memberPercent: 0,
      memberReason: psicologo.desconto_motivo,
      memberStart: psicologo.desconto_inicio,
      memberEnd: psicologo.desconto_fim,
      profileOneTimePercent: psicologo.desconto_proxima_fatura_percent,
      todayIso,
    })
    valorBase = soloPricing.valorBase
    valorFinal = soloPricing.valorFinal
    descontoPercent = soloPricing.descontoPercentEfetivo
    hasOneTimeDiscount = soloPricing.origemDesconto === 'fatura_unica'
  }

  if (valorFinal <= 0) {
    return {
      status: 400,
      payload: {
        error:
          'Sua conta possui 100% de desconto cadastrado. Solicite a liberação gratuita pelo suporte no WhatsApp.',
      },
    }
  }

  valorFinal = Math.max(5.0, valorFinal)
  const chargeType: 'DETACHED' | 'RECURRENT' =
    hasOneTimeDiscount || (isClinicCentralized && descontoPercent > 0) ? 'DETACHED' : 'RECURRENT'

  if (!isClinicCentralized && descontoPercent > 0) {
    checkoutLabel = `GimPsique - Sistema Para Psicólogos (${descontoPercent}% OFF)`
    checkoutDescription = `GimPsique - Sistema Para Psicólogos — Mensalidade com desconto aplicado (R$ ${valorFinal.toFixed(2).replace('.', ',')})`
  }

  const resolvedOrigin = resolveSafeOrigin(originHeader, appUrl)
  const externalReference = `gimpsique:${psicologo.id}`
  const asaasBaseUrl = getAsaasBaseUrl(asaasEnv)

  const asaasBody: Record<string, unknown> = {
    name: checkoutLabel.slice(0, 100),
    description: checkoutDescription.slice(0, 240),
    value: valorFinal,
    billingType: 'UNDEFINED',
    chargeType,
    dueDateLimitDays: 5,
    maxInstallmentCount: 1,
    externalReference,
    notificationEnabled: true,
    callback: {
      successUrl: `${resolvedOrigin}/configuracoes?checkout=enviado`,
      autoRedirect: true,
    },
  }

  if (chargeType === 'RECURRENT') {
    asaasBody.subscriptionCycle = 'MONTHLY'
  }

  try {
    const asaasResponse = await fetch(`${asaasBaseUrl}/paymentLinks`, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        access_token: asaasApiKey.trim(),
        'User-Agent': 'GimPsique/1.0',
      },
      body: JSON.stringify(asaasBody),
    })

    const rawText = await asaasResponse.text()
    let parsed: Record<string, unknown> | null = null
    try {
      parsed = rawText ? (JSON.parse(rawText) as Record<string, unknown>) : null
    } catch {
      parsed = null
    }

    if (!asaasResponse.ok || !parsed || typeof parsed.url !== 'string' || typeof parsed.id !== 'string') {
      const apiErrors = Array.isArray(parsed?.errors)
        ? (parsed.errors as { description?: string }[])
            .map((e) => e.description)
            .filter(Boolean)
            .join(' ')
        : ''
      console.error('[GimPsique /api/assinatura-checkout] Asaas error:', asaasResponse.status, rawText)
      return {
        status: 502,
        payload: {
          error:
            apiErrors ||
            'Não foi possível gerar o link de pagamento no Asaas agora. Tente novamente em instantes.',
        },
      }
    }

    const paymentLinkId = parsed.id
    const checkoutUrl = parsed.url

    await pool.query(
      `INSERT INTO public.asaas_checkout_links
         (psicologo_id, payment_link_id, checkout_url, charge_type, valor_base, desconto_percent_aplicado, valor_final)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       ON CONFLICT (payment_link_id) DO NOTHING`,
      [psicologo.id, paymentLinkId, checkoutUrl, chargeType, valorBase, descontoPercent, valorFinal],
    )

    await pool.query(
      `INSERT INTO public.assinatura_eventos
         (psicologo_id, tipo, descricao, valor, desconto_percent, metadata)
       VALUES ($1, 'checkout_criado', $2, $3, $4, $5::jsonb)`,
      [
        psicologo.id,
        isClinicCentralized
          ? `Link de pagamento da clínica (${quantidadeAcessos} acessos) gerado no Asaas (R$ ${valorFinal.toFixed(2).replace('.', ',')})`
          : descontoPercent > 0
            ? `Link de pagamento gerado no Asaas com desconto (R$ ${valorFinal.toFixed(2).replace('.', ',')})`
            : `Link de assinatura mensal gerado no Asaas (R$ ${valorFinal.toFixed(2).replace('.', ',')})`,
        valorFinal,
        descontoPercent > 0 ? descontoPercent : null,
        JSON.stringify({
          payment_link_id: paymentLinkId,
          charge_type: chargeType,
          quantidade_acessos: quantidadeAcessos,
          clinica_centralizada: isClinicCentralized,
        }),
      ],
    )

    return {
      status: 200,
      payload: {
        ok: true,
        checkoutUrl,
        valorBase,
        descontoPercent,
        valorFinal,
        chargeType,
        quantidadeAcessos,
      },
    }
  } catch (err) {
    console.error('[GimPsique /api/assinatura-checkout] Exception:', err)
    return {
      status: 500,
      payload: { error: 'Erro interno ao preparar o checkout de assinatura.' },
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

async function readJsonBody(req: VercelLikeRequest): Promise<Record<string, unknown>> {
  if (req.body !== undefined) {
    if (typeof req.body === 'string') {
      if (Buffer.byteLength(req.body, 'utf8') > MAX_BODY_BYTES) {
        throw new Error('PAYLOAD_TOO_LARGE')
      }
      return req.body.trim() ? (JSON.parse(req.body) as Record<string, unknown>) : {}
    }
    if (req.body && typeof req.body === 'object') {
      return req.body as Record<string, unknown>
    }
    return {}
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
  if (!raw) return {}
  return JSON.parse(raw) as Record<string, unknown>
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

  let reqData: Record<string, unknown> = {}
  try {
    reqData = await readJsonBody(req)
  } catch (err) {
    if (err instanceof Error && err.message === 'PAYLOAD_TOO_LARGE') {
      sendJson(res, 413, { error: 'Payload excede o limite permitido.' })
      return
    }
    sendJson(res, 400, { error: 'JSON inválido no corpo da requisição.' })
    return
  }

  const acao = typeof reqData.acao === 'string' ? reqData.acao.trim() : ''

  if (acao.startsWith('colab_') || acao.startsWith('suporte_')) {
    const result = await handleColaboradoresActions({
      acao,
      reqData,
      authHeader: req.headers.authorization,
      originHeader: req.headers.origin,
      databaseUrl: process.env.DATABASE_URL,
      neonDataApiUrl: process.env.VITE_NEON_DATA_API_URL,
      resendApiKey: process.env.RESEND_API_KEY,
      emailFrom: process.env.EMAIL_FROM,
      appUrl: process.env.APP_URL,
    })
    sendJson(res, result.status, result.payload)
    return
  }

  if (acao.startsWith('clinica_')) {
    const result = await handleClinicActions({
      acao,
      reqData,
      authHeader: req.headers.authorization,
      originHeader: req.headers.origin,
      databaseUrl: process.env.DATABASE_URL,
      neonDataApiUrl: process.env.VITE_NEON_DATA_API_URL,
      resendApiKey: process.env.RESEND_API_KEY,
      emailFrom: process.env.EMAIL_FROM,
      appUrl: process.env.APP_URL,
    })
    sendJson(res, result.status, result.payload)
    return
  }

  // Rejeita qualquer tentativa do navegador de enviar preço, desconto ou liberação de assinatura
  const forbiddenBillingKeys = [
    'valor',
    'value',
    'price',
    'preco',
    'valor_final',
    'valorFinal',
    'desconto',
    'discount',
    'desconto_percent',
    'paid_until',
    'trial_ends_at',
    'status_assinatura',
  ]
  for (const key of forbiddenBillingKeys) {
    if (key in reqData && reqData[key] !== undefined && reqData[key] !== null) {
      sendJson(res, 400, {
        error: 'O valor da assinatura é definido exclusivamente pelo servidor e não pode ser alterado pelo navegador.',
      })
      return
    }
  }

  const result = await executarCriarCheckoutAsaas({
    authHeader: req.headers.authorization,
    originHeader: req.headers.origin,
    databaseUrl: process.env.DATABASE_URL,
    neonDataApiUrl: process.env.VITE_NEON_DATA_API_URL,
    asaasApiKey: process.env.ASAAS_API_KEY,
    asaasEnv: process.env.ASAAS_ENV,
    appUrl: process.env.APP_URL,
  })
  sendJson(res, result.status, result.payload)
}
