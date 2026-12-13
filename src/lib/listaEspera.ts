import { formatShortDatePtBr, formatTimePtBr } from '@/lib/utils'
import type { ListaEsperaItem, PeriodoListaEspera, Sessao } from '@/types/database'

export const DEFAULT_WAITLIST_WHATSAPP_TEMPLATE =
  'Olá, {nome}! Abriu um horário na {dia} às {hora}. Você quer ficar com ele?'

export const PERIODO_OPTIONS: {
  id: PeriodoListaEspera
  label: string
  rangeLabel: string
}[] = [
  { id: 'manha', label: 'Manhã', rangeLabel: '06h–12h' },
  { id: 'tarde', label: 'Tarde', rangeLabel: '12h–18h' },
  { id: 'noite', label: 'Noite', rangeLabel: '18h–22h' },
]

const WEEKDAY_SHORT_MAP: Record<number, string> = {
  0: 'Dom',
  1: 'Seg',
  2: 'Ter',
  3: 'Qua',
  4: 'Qui',
  5: 'Sex',
  6: 'Sáb',
}

const WEEKDAY_FULL_LOWER: Record<number, string> = {
  0: 'domingo',
  1: 'segunda-feira',
  2: 'terça-feira',
  3: 'quarta-feira',
  4: 'quinta-feira',
  5: 'sexta-feira',
  6: 'sábado',
}

export interface FreedSlotWaitlistMatch {
  slotKey: string
  dataHoraIso: string
  duracaoMinutos: number
  modalidade: 'online' | 'presencial'
  weekday: number
  periodo: PeriodoListaEspera
  tituloCurto: string // ex.: "quinta 14h (17/12)"
  diaMensagem: string // ex.: "quinta-feira (17/12)"
  horaMensagem: string // ex.: "14:00"
  matches: ListaEsperaItem[]
}

function getSaoPauloSlotMeta(dateInput: Date | string): {
  weekday: number
  hour: number
  minute: number
  periodo: PeriodoListaEspera
  dateBr: string
  timeBr: string
} | null {
  const d = typeof dateInput === 'string' ? new Date(dateInput) : dateInput
  if (Number.isNaN(d.getTime())) return null

  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(d)
  const y = Number(parts.find((p) => p.type === 'year')?.value ?? 2026)
  const m = Number(parts.find((p) => p.type === 'month')?.value ?? 1)
  const day = Number(parts.find((p) => p.type === 'day')?.value ?? 1)
  const hour = Number(parts.find((p) => p.type === 'hour')?.value ?? 0)
  const minute = Number(parts.find((p) => p.type === 'minute')?.value ?? 0)

  const utcMidday = new Date(Date.UTC(y, m - 1, day, 12, 0, 0))
  const weekday = utcMidday.getUTCDay()
  const periodo: PeriodoListaEspera = hour < 12 ? 'manha' : hour < 18 ? 'tarde' : 'noite'

  return {
    weekday,
    hour,
    minute,
    periodo,
    dateBr: formatShortDatePtBr(d.toISOString()),
    timeBr: formatTimePtBr(d.toISOString()),
  }
}

export function sortWaitlistEntries(items: ListaEsperaItem[]): ListaEsperaItem[] {
  return [...items].sort((a, b) => {
    const orderDiff = Number(a.ordem ?? 0) - Number(b.ordem ?? 0)
    if (orderDiff !== 0) return orderDiff
    return new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
  })
}

export function doesWaitlistItemMatchSlot(
  item: ListaEsperaItem,
  weekday: number,
  periodo: PeriodoListaEspera,
): boolean {
  if (item.status !== 'aguardando') return false

  const days = Array.isArray(item.dias_preferidos) ? item.dias_preferidos : []
  const periods = Array.isArray(item.periodos_preferidos) ? item.periodos_preferidos : []

  const dayMatches = days.length === 0 || days.includes(weekday)
  const periodMatches = periods.length === 0 || periods.includes(periodo)
  return dayMatches && periodMatches
}

/**
 * Identifica horários futuros liberados por sessões canceladas ou remarcadas
 * que ainda estão realmente livres na agenda e combinam com pessoas da lista de espera.
 */
export function findFreedSlotsWithWaitlistMatches(params: {
  sessoes: Sessao[]
  waitlist: ListaEsperaItem[]
  nowMs?: number
}): FreedSlotWaitlistMatch[] {
  const { sessoes, waitlist, nowMs = Date.now() } = params
  const activeWaitlist = sortWaitlistEntries(waitlist.filter((w) => w.status === 'aguardando'))
  if (activeWaitlist.length === 0) return []

  const maxAheadMs = nowMs + 21 * 24 * 60 * 60 * 1000
  const minAheadMs = nowMs + 20 * 60 * 1000

  // Sessões ativas que ocupam a agenda
  const activeIntervals = sessoes
    .filter((s) => !['cancelada', 'falta', 'falta_justificada', 'remarcada'].includes(s.status))
    .map((s) => {
      const start = new Date(s.data_hora).getTime()
      const dur = Math.max(15, Number(s.duracao_minutos || 50))
      return { start, end: start + dur * 60_000 }
    })
    .filter((i) => Number.isFinite(i.start))

  // Sessões futuras canceladas/remarcadas que liberaram uma vaga
  const freedCandidates = sessoes
    .filter((s) => s.status === 'cancelada' || s.status === 'remarcada')
    .filter((s) => {
      const ms = new Date(s.data_hora).getTime()
      return Number.isFinite(ms) && ms >= minAheadMs && ms <= maxAheadMs
    })
    .sort((a, b) => new Date(a.data_hora).getTime() - new Date(b.data_hora).getTime())

  const seenSlots = new Set<string>()
  const results: FreedSlotWaitlistMatch[] = []

  for (const cand of freedCandidates) {
    const startMs = new Date(cand.data_hora).getTime()
    const dur = Math.max(15, Number(cand.duracao_minutos || 50))
    const endMs = startMs + dur * 60_000

    // Se outra sessão ativa já ocupou esse horário, não é mais vaga livre
    const occupied = activeIntervals.some((i) => startMs < i.end && endMs > i.start)
    if (occupied) continue

    const meta = getSaoPauloSlotMeta(cand.data_hora)
    if (!meta) continue

    const slotKey = `${meta.dateBr}|${meta.timeBr}`
    if (seenSlots.has(slotKey)) continue
    seenSlots.add(slotKey)

    const matches = activeWaitlist.filter((w) =>
      doesWaitlistItemMatchSlot(w, meta.weekday, meta.periodo),
    )
    if (matches.length === 0) continue

    const shortWeekday = (WEEKDAY_FULL_LOWER[meta.weekday] ?? '').replace('-feira', '')
    const shortHour = meta.minute === 0 ? `${meta.hour}h` : meta.timeBr
    const shortDate = meta.dateBr.slice(0, 5)
    const diaMensagem = `${WEEKDAY_FULL_LOWER[meta.weekday] ?? meta.dateBr} (${shortDate})`

    results.push({
      slotKey,
      dataHoraIso: cand.data_hora,
      duracaoMinutos: dur,
      modalidade: cand.modalidade === 'presencial' ? 'presencial' : 'online',
      weekday: meta.weekday,
      periodo: meta.periodo,
      tituloCurto: `${shortWeekday} ${shortHour} (${shortDate})`,
      diaMensagem,
      horaMensagem: meta.timeBr,
      matches,
    })
  }

  return results
}

/**
 * Monta mensagem de oferta de vaga para WhatsApp — sem nenhum dado clínico e sem citar outras pessoas.
 */
export function formatWaitlistOfferMessage(params: {
  template?: string | null
  personName: string
  dia: string
  hora: string
}): string {
  const firstName = params.personName.trim().split(/\s+/)[0] || 'Olá'
  const raw = (params.template ?? '').trim() || DEFAULT_WAITLIST_WHATSAPP_TEMPLATE
  return raw
    .replace(/\{nome\}/gi, firstName)
    .replace(/\{dia\}/gi, params.dia)
    .replace(/\{hora\}/gi, params.hora)
}

export function formatWaitingTimeLabel(createdAtIso: string, nowMs = Date.now()): string {
  const createdMs = new Date(createdAtIso).getTime()
  if (!Number.isFinite(createdMs)) return 'Recente'
  const diffDays = Math.max(0, Math.floor((nowMs - createdMs) / (24 * 60 * 60 * 1000)))
  if (diffDays === 0) return 'Entrou hoje'
  if (diffDays === 1) return 'Espera há 1 dia'
  if (diffDays < 14) return `Espera há ${diffDays} dias`
  const weeks = Math.floor(diffDays / 7)
  if (diffDays < 60) return `Espera há ${weeks} ${weeks === 1 ? 'semana' : 'semanas'}`
  const months = Math.floor(diffDays / 30)
  return `Espera há ${months} ${months === 1 ? 'mês' : 'meses'}`
}

export function formatWaitlistPreferencesSummary(item: ListaEsperaItem): string {
  const days = Array.isArray(item.dias_preferidos) ? item.dias_preferidos : []
  const periods = Array.isArray(item.periodos_preferidos) ? item.periodos_preferidos : []

  const daysLabel =
    days.length === 0 || days.length === 7
      ? 'Qualquer dia'
      : days.length === 5 && [1, 2, 3, 4, 5].every((d) => days.includes(d))
        ? 'Seg a Sex'
        : days
            .slice()
            .sort((a, b) => (a === 0 ? 7 : a) - (b === 0 ? 7 : b))
            .map((d) => WEEKDAY_SHORT_MAP[d] ?? '')
            .filter(Boolean)
            .join(', ')

  const periodLabels =
    periods.length === 0 || periods.length === 3
      ? 'Qualquer horário'
      : periods
          .map((p) => PERIODO_OPTIONS.find((opt) => opt.id === p)?.label ?? p)
          .join(' / ')

  return `${daysLabel} • ${periodLabels}`
}
