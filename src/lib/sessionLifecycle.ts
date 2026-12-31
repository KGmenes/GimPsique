import { formatShortDatePtBr, formatTimePtBr } from '@/lib/utils'
import type { Sessao } from '@/types/database'

const HOURS_24_MS = 24 * 60 * 60 * 1000

/**
 * Retorna o timestamp (ms) de término estimado da sessão.
 */
export function getSessionEndMs(sessao: Pick<Sessao, 'data_hora' | 'duracao_minutos'>): number {
  const startMs = new Date(sessao.data_hora).getTime()
  if (Number.isNaN(startMs)) return NaN
  const durationMin =
    typeof sessao.duracao_minutos === 'number' && sessao.duracao_minutos > 0
      ? sessao.duracao_minutos
      : 50
  return startMs + durationMin * 60 * 1000
}

/**
 * PRÉ SESSÃO: consulta nas próximas 24 horas que ainda não foi confirmada pelo paciente.
 * Sai da lista automaticamente assim que o status vira 'confirmada' ou o paciente confirma pelo link.
 */
export function isPendingConfirmationNext24h(
  sessao: Pick<Sessao, 'data_hora' | 'status' | 'confirmacao_paciente_status'>,
  nowMs: number = Date.now(),
): boolean {
  if (sessao.status !== 'agendada' && sessao.status !== 'aguardando_confirmacao') {
    return false
  }
  if (sessao.confirmacao_paciente_status === 'confirmada') {
    return false
  }
  const startMs = new Date(sessao.data_hora).getTime()
  if (Number.isNaN(startMs)) return false
  return startMs > nowMs && startMs <= nowMs + HOURS_24_MS
}

/**
 * PÓS SESSÃO: o horário da sessão já passou e o status continua Agendada ou Confirmada.
 * Permanece aguardando decisão explícita do psicólogo (aconteceu, faltou ou remarcou).
 */
export function isPastSessionAwaitingRegistration(
  sessao: Pick<Sessao, 'data_hora' | 'duracao_minutos' | 'status'>,
  nowMs: number = Date.now(),
): boolean {
  if (sessao.status !== 'agendada' && sessao.status !== 'confirmada') {
    return false
  }
  const endMs = getSessionEndMs(sessao)
  if (Number.isNaN(endMs)) return false
  return endMs <= nowMs
}

/**
 * Indica se faz sentido exibir link de confirmação ou lembrete de WhatsApp para a sessão.
 * Some automaticamente quando o horário já passou ou quando a sessão foi encerrada.
 */
export function isSessionConfirmationLinkAllowed(
  sessao: Pick<Sessao, 'data_hora' | 'status'>,
  nowMs: number = Date.now(),
): boolean {
  if (
    sessao.status !== 'agendada' &&
    sessao.status !== 'confirmada' &&
    sessao.status !== 'aguardando_confirmacao'
  ) {
    return false
  }
  const startMs = new Date(sessao.data_hora).getTime()
  if (Number.isNaN(startMs)) return false
  return startMs > nowMs
}

export function getPendingConfirmationNext24h(
  sessoes: Sessao[],
  nowMs: number = Date.now(),
): Sessao[] {
  return sessoes
    .filter((s) => isPendingConfirmationNext24h(s, nowMs))
    .sort((a, b) => new Date(a.data_hora).getTime() - new Date(b.data_hora).getTime())
}

export function getPastSessionsAwaitingRegistration(
  sessoes: Sessao[],
  nowMs: number = Date.now(),
): Sessao[] {
  return sessoes
    .filter((s) => isPastSessionAwaitingRegistration(s, nowMs))
    .sort((a, b) => new Date(b.data_hora).getTime() - new Date(a.data_hora).getTime())
}

/**
 * Rótulo curto e amigável de data/hora ("Hoje às 14:00", "Amanhã às 09:00", "Ontem às 16:00" ou "12/12 às 10:00").
 */
export function formatRelativeSessionDayTime(iso: string, now: Date = new Date()): string {
  const dt = new Date(iso)
  if (Number.isNaN(dt.getTime())) return ''

  const sameDay = (a: Date, b: Date) =>
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()

  const tomorrow = new Date(now)
  tomorrow.setDate(tomorrow.getDate() + 1)

  const yesterday = new Date(now)
  yesterday.setDate(yesterday.getDate() - 1)

  const timeStr = formatTimePtBr(iso)
  if (sameDay(dt, now)) return `Hoje às ${timeStr}`
  if (sameDay(dt, tomorrow)) return `Amanhã às ${timeStr}`
  if (sameDay(dt, yesterday)) return `Ontem às ${timeStr}`
  return `${formatShortDatePtBr(iso).slice(0, 5)} às ${timeStr}`
}
