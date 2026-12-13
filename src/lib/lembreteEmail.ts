import { getAuthBearerToken, neon } from '@/lib/neon'
import { buildSessionConfirmUrl } from '@/lib/personalizacao'
import { formatShortDatePtBr, formatTimePtBr } from '@/lib/utils'
import type { Paciente, Psicologo, Sessao } from '@/types/database'

let cachedEmailServiceStatus: boolean | null = null
let pendingStatusPromise: Promise<boolean> | null = null

/**
 * Consulta no backend (sem expor nenhuma chave) se o serviço transacional de e-mail
 * está ativado no ambiente atual.
 */
export async function consultarStatusServicoEmail(forceRefresh = false): Promise<boolean> {
  if (!forceRefresh && cachedEmailServiceStatus !== null) {
    return cachedEmailServiceStatus
  }
  if (!forceRefresh && pendingStatusPromise) {
    return pendingStatusPromise
  }

  pendingStatusPromise = (async () => {
    try {
      const token = await getAuthBearerToken()
      if (!token) return false
      const res = await fetch('/api/lembrete-sessoes', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ acao: 'status_servico' }),
      })
      if (!res.ok) return false
      const data = (await res.json().catch(() => null)) as {
        ok?: boolean
        emailServiceConfigured?: boolean
      } | null
      const configured = Boolean(data?.emailServiceConfigured)
      cachedEmailServiceStatus = configured
      return configured
    } catch {
      return false
    } finally {
      pendingStatusPromise = null
    }
  })()

  return pendingStatusPromise
}

export function getCachedEmailServiceStatus(): boolean | null {
  return cachedEmailServiceStatus
}

export type SessionReminderVisualStatus = {
  state: 'enviado' | 'falhou' | 'agendado'
  shortLabel: string
  fullLabel: string
  tooltip: string
  tone: 'emerald' | 'blue' | 'rose' | 'slate'
}

function isValidEmailSimple(email: string | null | undefined): boolean {
  if (!email) return false
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim())
}

/**
 * Determina o selo real de lembrete por e-mail da sessão (enviado / falhou / agendado).
 */
export function getSessionReminderBadgeInfo(params: {
  sessao: Sessao
  paciente?: Paciente | null
  psicologo?: Psicologo | null
  emailServiceConfigured: boolean | null
}): SessionReminderVisualStatus | null {
  const { sessao, paciente, psicologo, emailServiceConfigured } = params

  const sentMatchesCurrentDate =
    Boolean(sessao.lembrete_email_enviado_em) &&
    (!sessao.lembrete_email_para_data_hora ||
      Math.abs(
        new Date(sessao.lembrete_email_para_data_hora).getTime() -
          new Date(sessao.data_hora).getTime(),
      ) < 60_000)

  if (sentMatchesCurrentDate && sessao.lembrete_email_enviado_em) {
    const dtStr = `${formatShortDatePtBr(sessao.lembrete_email_enviado_em)} às ${formatTimePtBr(
      sessao.lembrete_email_enviado_em,
    )}`
    return {
      state: 'enviado',
      shortLabel: 'Lembrete enviado',
      fullLabel: `Lembrete enviado em ${dtStr}`,
      tooltip: `Lembrete por e-mail enviado em ${dtStr}`,
      tone: 'blue',
    }
  }

  if (sessao.lembrete_email_falhou_em) {
    const failAt = `${formatShortDatePtBr(sessao.lembrete_email_falhou_em)} às ${formatTimePtBr(
      sessao.lembrete_email_falhou_em,
    )}`
    return {
      state: 'falhou',
      shortLabel: 'Lembrete falhou',
      fullLabel: 'Lembrete por e-mail falhou',
      tooltip: sessao.lembrete_email_erro
        ? `Falhou em ${failAt}: ${sessao.lembrete_email_erro}`
        : `Não foi possível enviar o lembrete por e-mail em ${failAt}.`,
      tone: 'rose',
    }
  }

  // Lembrete agendado: apenas sessões futuras ativas, quando e-mail está ativo, serviço ativado e paciente tem e-mail
  const isUpcomingEligible =
    (sessao.status === 'agendada' || sessao.status === 'confirmada') &&
    new Date(sessao.data_hora).getTime() > Date.now() + 30 * 60_000

  if (
    isUpcomingEligible &&
    Boolean(psicologo?.lembrete_email_ativo) &&
    emailServiceConfigured === true &&
    paciente &&
    paciente.status !== 'inativo' &&
    paciente.receber_lembrete_email !== false &&
    isValidEmailSimple(paciente.email)
  ) {
    return {
      state: 'agendado',
      shortLabel: 'Lembrete agendado',
      fullLabel: 'Lembrete por e-mail agendado (24h antes)',
      tooltip: 'O lembrete automático por e-mail será enviado cerca de 24h antes desta sessão.',
      tone: 'slate',
    }
  }

  return null
}

function generateRandomHexToken(bytesLength = 24): string {
  const bytes = new Uint8Array(bytesLength)
  crypto.getRandomValues(bytes)
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
}

async function copyTextToClipboard(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    try {
      const textarea = document.createElement('textarea')
      textarea.value = text
      textarea.style.position = 'fixed'
      textarea.style.opacity = '0'
      document.body.appendChild(textarea)
      textarea.focus()
      textarea.select()
      const ok = document.execCommand('copy')
      document.body.removeChild(textarea)
      return ok
    } catch {
      return false
    }
  }
}

/**
 * Garante que a sessão possua um token aleatório de confirmação e copia o link completo com o domínio atual.
 */
export async function copySessionConfirmationLink(
  sessao: Pick<Sessao, 'id' | 'confirmacao_token'>,
): Promise<{ ok: boolean; url: string | null; token: string | null }> {
  let token = (sessao.confirmacao_token ?? '').trim()
  if (!token) {
    token = generateRandomHexToken(24)
    const { error } = await neon
      .from('sessoes')
      .update({ confirmacao_token: token })
      .eq('id', sessao.id)
    if (error) {
      return { ok: false, url: null, token: null }
    }
  }

  const url = buildSessionConfirmUrl(token)
  if (!url) return { ok: false, url: null, token }

  const copied = await copyTextToClipboard(url)
  return { ok: copied, url, token }
}
