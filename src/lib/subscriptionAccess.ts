import { SITE_CONFIG } from '@/config/siteConfig'
import { getAuthBearerToken } from '@/lib/neon'
import type { Psicologo } from '@/types/database'

const SUPER_ADMIN_EMAIL = 'gimeneskevin@gmail.com'
const DAY_MS = 24 * 60 * 60 * 1000
export const GRACE_PERIOD_DAYS = 3

export type SubscriptionAccessState =
  | 'owner_or_staff'
  | 'active_paid'
  | 'active_trial'
  | 'grace_period'
  | 'expired_blocked'
  | 'blocked_manual'

export interface SubscriptionAccessInfo {
  state: SubscriptionAccessState
  daysRemaining: number
  graceDaysRemaining: number
  trialEndsAt: string | null
  paidUntil: string | null
  activeUntil: string | null
  graceUntil: string | null
  discountPercent: number
  basePrice: number
  finalPrice: number
  wasEverPaid: boolean
  expiringSoon: boolean
}

function parseTimestamp(value: string | null | undefined): number | null {
  if (!value) return null
  const trimmed = value.trim()
  if (!trimmed) return null
  const iso = /^\d{4}-\d{2}-\d{2}$/.test(trimmed) ? `${trimmed}T23:59:59-03:00` : trimmed
  const ms = new Date(iso).getTime()
  return Number.isFinite(ms) ? ms : null
}

export function evaluateSubscriptionAccess(
  psicologo: Partial<Psicologo> | null | undefined,
  fallbackEmail?: string | null,
  nowMs = Date.now(),
): SubscriptionAccessInfo {
  const rawBase = Number(psicologo?.valor_mensalidade ?? SITE_CONFIG.planPriceBrl)
  const basePrice = Number.isFinite(rawBase) && rawBase > 0 ? rawBase : SITE_CONFIG.planPriceBrl
  const rawDiscount = Number(psicologo?.desconto_proxima_fatura_percent ?? 0)
  const discountPercent = Number.isFinite(rawDiscount)
    ? Math.min(100, Math.max(0, Math.round(rawDiscount * 100) / 100))
    : 0
  const finalPrice =
    discountPercent >= 100
      ? 0
      : Math.max(5, Math.round(basePrice * (1 - discountPercent / 100) * 100) / 100)

  const normalizedEmail = (psicologo?.email || fallbackEmail || '').trim().toLowerCase()
  const isOwner = normalizedEmail === SUPER_ADMIN_EMAIL || psicologo?.role === 'super_admin'
  const isStaff = psicologo?.role === 'colaborador' && psicologo?.status_conta === 'ativo'

  const trialIso =
    psicologo?.trial_ends_at ||
    (psicologo?.trial_ate ? `${psicologo.trial_ate}T23:59:59-03:00` : null)
  const paidIso = psicologo?.paid_until || null

  const trialMs = parseTimestamp(trialIso)
  const paidMs = parseTimestamp(paidIso)
  const wasEverPaid = paidMs !== null

  if (isOwner || isStaff) {
    return {
      state: 'owner_or_staff',
      daysRemaining: 9999,
      graceDaysRemaining: 0,
      trialEndsAt: trialIso,
      paidUntil: paidIso,
      activeUntil: paidIso ?? trialIso,
      graceUntil: null,
      discountPercent,
      basePrice,
      finalPrice,
      wasEverPaid,
      expiringSoon: false,
    }
  }

  if (psicologo?.status_conta === 'bloqueado') {
    return {
      state: 'blocked_manual',
      daysRemaining: 0,
      graceDaysRemaining: 0,
      trialEndsAt: trialIso,
      paidUntil: paidIso,
      activeUntil: paidIso ?? trialIso,
      graceUntil: null,
      discountPercent,
      basePrice,
      finalPrice,
      wasEverPaid,
      expiringSoon: false,
    }
  }

  // Conta isenta configurada manualmente pelo dono
  if (psicologo?.status_assinatura === 'isenta') {
    return {
      state: 'active_paid',
      daysRemaining: 9999,
      graceDaysRemaining: 0,
      trialEndsAt: trialIso,
      paidUntil: paidIso,
      activeUntil: paidIso,
      graceUntil: null,
      discountPercent,
      basePrice,
      finalPrice,
      wasEverPaid: true,
      expiringSoon: false,
    }
  }

  // 1. Assinatura paga ativa
  if (paidMs !== null && paidMs > nowMs) {
    const daysRemaining = Math.max(1, Math.ceil((paidMs - nowMs) / DAY_MS))
    return {
      state: 'active_paid',
      daysRemaining,
      graceDaysRemaining: 0,
      trialEndsAt: trialIso,
      paidUntil: paidIso,
      activeUntil: paidIso,
      graceUntil: new Date(paidMs + GRACE_PERIOD_DAYS * DAY_MS).toISOString(),
      discountPercent,
      basePrice,
      finalPrice,
      wasEverPaid: true,
      expiringSoon: daysRemaining <= 5,
    }
  }

  // 2. Período de teste grátis ativo
  if (trialMs !== null && trialMs > nowMs) {
    const daysRemaining = Math.max(1, Math.ceil((trialMs - nowMs) / DAY_MS))
    return {
      state: 'active_trial',
      daysRemaining,
      graceDaysRemaining: 0,
      trialEndsAt: trialIso,
      paidUntil: paidIso,
      activeUntil: trialIso,
      graceUntil: new Date(trialMs + GRACE_PERIOD_DAYS * DAY_MS).toISOString(),
      discountPercent,
      basePrice,
      finalPrice,
      wasEverPaid,
      expiringSoon: daysRemaining <= 3,
    }
  }

  // 3. Verifica janela de tolerância de 3 dias após vencimento do teste ou paid_until
  const latestEndMs = Math.max(paidMs ?? 0, trialMs ?? 0)
  if (latestEndMs > 0) {
    const graceUntilMs = latestEndMs + GRACE_PERIOD_DAYS * DAY_MS
    const latestIso = new Date(latestEndMs).toISOString()
    const graceUntilIso = new Date(graceUntilMs).toISOString()

    if (nowMs < graceUntilMs) {
      const graceDaysRemaining = Math.max(1, Math.ceil((graceUntilMs - nowMs) / DAY_MS))
      return {
        state: 'grace_period',
        daysRemaining: 0,
        graceDaysRemaining,
        trialEndsAt: trialIso,
        paidUntil: paidIso,
        activeUntil: latestIso,
        graceUntil: graceUntilIso,
        discountPercent,
        basePrice,
        finalPrice,
        wasEverPaid,
        expiringSoon: true,
      }
    }

    return {
      state: 'expired_blocked',
      daysRemaining: 0,
      graceDaysRemaining: 0,
      trialEndsAt: trialIso,
      paidUntil: paidIso,
      activeUntil: latestIso,
      graceUntil: graceUntilIso,
      discountPercent,
      basePrice,
      finalPrice,
      wasEverPaid,
      expiringSoon: false,
    }
  }

  // Fallback para contas legadas sem datas gravadas
  return {
    state: 'active_trial',
    daysRemaining: SITE_CONFIG.trialDays,
    graceDaysRemaining: 0,
    trialEndsAt: trialIso,
    paidUntil: paidIso,
    activeUntil: trialIso,
    graceUntil: null,
    discountPercent,
    basePrice,
    finalPrice,
    wasEverPaid,
    expiringSoon: false,
  }
}

export interface CheckoutAsaasResponse {
  ok: true
  checkoutUrl: string
  valorBase: number
  descontoPercent: number
  valorFinal: number
  chargeType: 'DETACHED' | 'RECURRENT'
}

export async function criarCheckoutAssinaturaAsaas(): Promise<CheckoutAsaasResponse> {
  const token = await getAuthBearerToken()
  if (!token) {
    throw new Error('Sessão expirada. Faça login novamente para assinar.')
  }

  const response = await fetch('/api/assinatura-checkout', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({}),
  })

  const rawText = await response.text()
  let parsed: unknown = null
  try {
    parsed = rawText ? (JSON.parse(rawText) as unknown) : null
  } catch {
    throw new Error('Resposta inválida do servidor de pagamentos.')
  }

  if (!response.ok) {
    const errMsg =
      parsed &&
      typeof parsed === 'object' &&
      'error' in parsed &&
      typeof (parsed as { error?: unknown }).error === 'string'
        ? (parsed as { error: string }).error
        : 'Não foi possível abrir a página de pagamento agora. Tente novamente.'
    throw new Error(errMsg)
  }

  return parsed as CheckoutAsaasResponse
}
