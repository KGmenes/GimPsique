import { neon } from '@/lib/neon'
import {
  getSessionPendingAmount,
  getSessionReceivedAmount,
  isAbsenceStatus,
  isFutureSession,
  shouldCountSessionAsPending,
  shouldCountSessionAsRecebido,
  shouldIncludeSessionInFinanceiro,
} from '@/lib/sessionBilling'
import {
  formatCurrency,
  getSaoPauloDateParts,
  getTodaySaoPauloIso,
  toSaoPauloDateIso,
} from '@/lib/utils'
import type { Paciente, Sessao, TransacaoFinanceira } from '@/types/database'

export const RELATORIO_MENSAL_VISTO_EVENT = 'gimpsique:relatorio-mensal-visto'

export interface MonthlyReportPeriod {
  year: number
  /** Mês 1–12 (janeiro = 1, dezembro = 12) */
  month: number
}

export interface RelatorioMensalLeituraRow {
  psicologo_id: string
  ano: number
  mes: number
  visto_em: string
  ultima_atualizacao_dados_em: string | null
}

export interface MonthlyReportData {
  year: number
  month: number
  periodKey: string
  monthName: string
  monthLabel: string
  shortLabel: string
  hasAnyData: boolean
  // Atendimentos (sempre separados, sem nenhum nome de paciente)
  sessoesRealizadas: number
  pacientesNovos: number
  faltas: number
  faltasJustificadas: number
  faltasNaoJustificadas: number
  cancelamentos: number
  remarcacoes: number
  outrasNaoConcluidas: number
  // Dinheiro (sempre separado: recebido, a receber e vencido — NUNCA somados como recebido!)
  recebido: number
  aReceber: number
  vencido: number
  /** Soma apenas de aReceber + vencido para conferência direta com o cartão "A receber" do Financeiro */
  totalPendenteFinanceiro: number
  despesasPagas: number
  despesasEmAberto: number
  qtdItensRecebidos: number
  qtdItensAReceber: number
  qtdItensVencidos: number
  // Detecção de correção após o fechamento do mês
  atualizadoAposFechamento: boolean
  ultimaAtualizacaoAposFechamentoIso: string | null
  ultimaAtualizacaoDadosIso: string | null
}

export interface MetricDelta {
  diff: number
  direction: 'up' | 'down' | 'same'
  text: string
}

export interface MonthlyComparison {
  hasPreviousData: boolean
  previousLabel: string
  previousMonthName: string
  sessoesRealizadas: MetricDelta | null
  pacientesNovos: MetricDelta | null
  faltas: MetricDelta | null
  cancelamentos: MetricDelta | null
  recebido: MetricDelta | null
}

const MONTH_NAMES_PT = [
  '',
  'janeiro',
  'fevereiro',
  'março',
  'abril',
  'maio',
  'junho',
  'julho',
  'agosto',
  'setembro',
  'outubro',
  'novembro',
  'dezembro',
] as const

const MONTH_SHORT_PT = [
  '',
  'Jan',
  'Fev',
  'Mar',
  'Abr',
  'Mai',
  'Jun',
  'Jul',
  'Ago',
  'Set',
  'Out',
  'Nov',
  'Dez',
] as const

function roundMoney2(value: number): number {
  return Math.round(value * 100) / 100
}

export function formatPeriodKey(year: number, month: number): string {
  return `${year}-${String(month).padStart(2, '0')}`
}

export function getMonthNamePt(month: number): string {
  return MONTH_NAMES_PT[month] ?? ''
}

export function getMonthLabelPt(year: number, month: number): string {
  const name = getMonthNamePt(month)
  if (!name) return `${month}/${year}`
  return `${name.charAt(0).toUpperCase()}${name.slice(1)} de ${year}`
}

export function getShortMonthLabelPt(year: number, month: number): string {
  const short = MONTH_SHORT_PT[month] ?? String(month)
  return `${short}/${String(year).slice(-2)}`
}

export function getPreviousMonthPeriod(period: MonthlyReportPeriod): MonthlyReportPeriod {
  if (period.month <= 1) {
    return { year: period.year - 1, month: 12 }
  }
  return { year: period.year, month: period.month - 1 }
}

export function getNextMonthPeriod(period: MonthlyReportPeriod): MonthlyReportPeriod {
  if (period.month >= 12) {
    return { year: period.year + 1, month: 1 }
  }
  return { year: period.year, month: period.month + 1 }
}

export function getCurrentSaoPauloPeriod(now = new Date()): MonthlyReportPeriod {
  const sp = getSaoPauloDateParts(now.toISOString())
  if (!sp) {
    return { year: now.getFullYear(), month: now.getMonth() + 1 }
  }
  return { year: sp.year, month: sp.month + 1 }
}

/**
 * Retorna o último mês fechado (mês imediatamente anterior ao mês atual no fuso de São Paulo).
 */
export function getLastClosedMonthPeriod(now = new Date()): MonthlyReportPeriod {
  return getPreviousMonthPeriod(getCurrentSaoPauloPeriod(now))
}

export function isClosedPeriod(period: MonthlyReportPeriod, now = new Date()): boolean {
  const current = getCurrentSaoPauloPeriod(now)
  if (period.year < current.year) return true
  if (period.year === current.year && period.month < current.month) return true
  return false
}

function addDaysToIsoDate(dateIso: string, days: number): string {
  const dt = new Date(`${dateIso}T12:00:00-03:00`)
  if (Number.isNaN(dt.getTime())) return dateIso
  dt.setDate(dt.getDate() + days)
  return toSaoPauloDateIso(dt.toISOString())
}

function parseTransactionMonthYear(dateIso: string | null | undefined): MonthlyReportPeriod | null {
  if (!dateIso) return null
  const m = String(dateIso).trim().match(/^(\d{4})-(\d{2})-\d{2}/)
  if (!m) return null
  const year = Number(m[1])
  const month = Number(m[2])
  if (!Number.isFinite(year) || year < 2020 || month < 1 || month > 12) return null
  return { year, month }
}

function maxIsoTimestamp(a: string | null, b: string | null | undefined): string | null {
  if (!b) return a
  const bMs = new Date(b).getTime()
  if (!Number.isFinite(bMs)) return a
  if (!a) return b
  const aMs = new Date(a).getTime()
  return bMs > aMs ? b : a
}

/**
 * Lista todos os meses já fechados (em ordem do mais recente para o mais antigo)
 * em que a psicóloga teve qualquer sessão, lançamento financeiro ou paciente novo,
 * incluindo sempre o último mês fechado se a conta já existia antes do mês atual.
 */
export function listAvailableClosedPeriods(params: {
  sessoes: Sessao[]
  transacoes: TransacaoFinanceira[]
  pacientes: Paciente[]
  accountCreatedAt?: string | null
  now?: Date
}): MonthlyReportPeriod[] {
  const { sessoes, transacoes, pacientes, accountCreatedAt, now = new Date() } = params
  const current = getCurrentSaoPauloPeriod(now)
  const lastClosed = getPreviousMonthPeriod(current)
  const map = new Map<string, MonthlyReportPeriod>()

  const addIfClosed = (year: number, month: number) => {
    if (year < 2020 || month < 1 || month > 12) return
    if (!isClosedPeriod({ year, month }, now)) return
    map.set(formatPeriodKey(year, month), { year, month })
  }

  for (const s of sessoes) {
    const sp = getSaoPauloDateParts(s.data_hora)
    if (sp) addIfClosed(sp.year, sp.month + 1)
  }

  for (const t of transacoes) {
    if (t.status === 'cancelado') continue
    const parsed = parseTransactionMonthYear(t.data_vencimento)
    if (parsed) addIfClosed(parsed.year, parsed.month)
  }

  for (const p of pacientes) {
    const sp = getSaoPauloDateParts(p.created_at)
    if (sp) addIfClosed(sp.year, sp.month + 1)
  }

  // Se a conta já existia antes do mês atual (ou já tem histórico anterior), garante o último mês fechado na lista
  if (accountCreatedAt) {
    const accSp = getSaoPauloDateParts(accountCreatedAt)
    if (accSp && isClosedPeriod({ year: accSp.year, month: accSp.month + 1 }, now)) {
      addIfClosed(lastClosed.year, lastClosed.month)
    }
  } else if (map.size > 0) {
    addIfClosed(lastClosed.year, lastClosed.month)
  }

  return [...map.values()].sort((a, b) =>
    a.year !== b.year ? b.year - a.year : b.month - a.month,
  )
}

/**
 * Lista todos os meses fechados selecionáveis no seletor do Relatório do Mês:
 * sempre inclui os últimos 12 meses fechados consecutivos (mesmo sem registro,
 * para a psicóloga poder navegar livremente pelas setas e seletor) somados a
 * qualquer mês fechado mais antigo em que exista registro real, além do período
 * atualmente selecionado caso ela tenha navegado mais para trás pelas setas.
 */
export function listSelectableClosedPeriods(params: {
  periodsWithRecords: MonthlyReportPeriod[]
  selectedPeriod?: MonthlyReportPeriod | null
  minRecentMonths?: number
  now?: Date
}): MonthlyReportPeriod[] {
  const { periodsWithRecords, selectedPeriod, minRecentMonths = 12, now = new Date() } = params
  const lastClosed = getLastClosedMonthPeriod(now)
  const map = new Map<string, MonthlyReportPeriod>()

  const addIfClosed = (p: MonthlyReportPeriod) => {
    if (p.year < 2020 || p.month < 1 || p.month > 12) return
    if (!isClosedPeriod(p, now)) return
    map.set(formatPeriodKey(p.year, p.month), { year: p.year, month: p.month })
  }

  let cursor = lastClosed
  for (let i = 0; i < minRecentMonths; i += 1) {
    addIfClosed(cursor)
    cursor = getPreviousMonthPeriod(cursor)
  }

  for (const p of periodsWithRecords) {
    addIfClosed(p)
  }

  if (selectedPeriod) {
    addIfClosed(selectedPeriod)
  }

  return [...map.values()].sort((a, b) =>
    a.year !== b.year ? b.year - a.year : b.month - a.month,
  )
}

/**
 * Calcula o relatório determinístico de um mês fechado usando exatamente a mesma fonte
 * e as mesmas regras de negócio da página Financeiro (sessionBilling.ts + linkedSessionIds).
 * Zero IA, zero nomes de pacientes, dinheiro sempre separado em Recebido, A receber e Vencido.
 */
export function computeMonthlyReport(params: {
  year: number
  month: number
  sessoes: Sessao[]
  transacoes: TransacaoFinanceira[]
  pacientes: Paciente[]
  graceDays?: number | null
  now?: Date
}): MonthlyReportData {
  const { year, month, sessoes, transacoes, pacientes, now = new Date() } = params
  const graceDays =
    typeof params.graceDays === 'number' && Number.isFinite(params.graceDays) && params.graceDays >= 0
      ? Math.floor(params.graceDays)
      : 3
  const month0 = month - 1
  const nowMs = now.getTime()
  const todayIso = getTodaySaoPauloIso()

  // Momento exato em que este mês fechou (dia 1 do mês seguinte às 00:00 de Brasília)
  const nextPeriod = getNextMonthPeriod({ year, month })
  const monthCloseCutoffMs = new Date(
    `${nextPeriod.year}-${String(nextPeriod.month).padStart(2, '0')}-01T00:00:00-03:00`,
  ).getTime()

  // Mesma regra exata do FinanceiroPage.tsx para evitar contagem duplicada
  const linkedSessionIds = new Set(
    transacoes.filter((t) => Boolean(t.sessao_id)).map((t) => t.sessao_id as string),
  )

  let sessoesRealizadas = 0
  let faltas = 0
  let faltasJustificadas = 0
  let faltasNaoJustificadas = 0
  let cancelamentos = 0
  let remarcacoes = 0
  let outrasNaoConcluidas = 0
  let pacientesNovos = 0

  let recebido = 0
  let aReceber = 0
  let vencido = 0
  let despesasPagas = 0
  let despesasEmAberto = 0
  let qtdItensRecebidos = 0
  let qtdItensAReceber = 0
  let qtdItensVencidos = 0

  let hasAnyRecord = false
  let ultimaAtualizacaoDadosIso: string | null = null
  let ultimaAtualizacaoAposFechamentoIso: string | null = null

  const considerUpdatedAt = (updatedAt?: string | null) => {
    if (!updatedAt) return
    ultimaAtualizacaoDadosIso = maxIsoTimestamp(ultimaAtualizacaoDadosIso, updatedAt)
    const ts = new Date(updatedAt).getTime()
    if (Number.isFinite(ts) && ts > monthCloseCutoffMs) {
      ultimaAtualizacaoAposFechamentoIso = maxIsoTimestamp(
        ultimaAtualizacaoAposFechamentoIso,
        updatedAt,
      )
    }
  }

  for (const p of pacientes) {
    const sp = getSaoPauloDateParts(p.created_at)
    if (!sp || sp.year !== year || sp.month !== month0) continue
    pacientesNovos += 1
    hasAnyRecord = true
  }

  for (const s of sessoes) {
    const sp = getSaoPauloDateParts(s.data_hora)
    if (!sp || sp.year !== year || sp.month !== month0) continue
    hasAnyRecord = true
    considerUpdatedAt(s.updated_at || s.created_at)

    const future = isFutureSession(s, nowMs)

    if (s.status === 'realizada' && !future) {
      sessoesRealizadas += 1
    } else if (isAbsenceStatus(s.status)) {
      faltas += 1
      if (s.status === 'falta_justificada') faltasJustificadas += 1
      else faltasNaoJustificadas += 1
    } else if (s.status === 'cancelada') {
      cancelamentos += 1
    } else if (s.status === 'remarcada') {
      remarcacoes += 1
    } else if (!future) {
      outrasNaoConcluidas += 1
    }

    if (linkedSessionIds.has(s.id) || !shouldIncludeSessionInFinanceiro(s) || future) continue

    if (shouldCountSessionAsRecebido(s)) {
      const recVal = getSessionReceivedAmount(s)
      if (recVal > 0) {
        recebido = roundMoney2(recebido + recVal)
        qtdItensRecebidos += 1
      }
    }

    if (shouldCountSessionAsPending(s)) {
      const pendVal = getSessionPendingAmount(s)
      if (pendVal > 0) {
        const sesIso = toSaoPauloDateIso(s.data_hora)
        const dueIso = addDaysToIsoDate(sesIso, graceDays)
        if (dueIso < todayIso) {
          vencido = roundMoney2(vencido + pendVal)
          qtdItensVencidos += 1
        } else {
          aReceber = roundMoney2(aReceber + pendVal)
          qtdItensAReceber += 1
        }
      }
    }
  }

  for (const t of transacoes) {
    if (t.status === 'cancelado') continue
    const parsed = parseTransactionMonthYear(t.data_vencimento)
    if (!parsed || parsed.year !== year || parsed.month !== month) continue
    hasAnyRecord = true
    considerUpdatedAt(t.updated_at || t.created_at)

    const val = Number(t.valor ?? 0)
    if (!Number.isFinite(val) || val <= 0) continue

    if (t.tipo === 'receita') {
      if (t.status === 'pago') {
        recebido = roundMoney2(recebido + val)
        qtdItensRecebidos += 1
      } else if (t.status === 'atrasado') {
        vencido = roundMoney2(vencido + val)
        qtdItensVencidos += 1
      } else if (t.status === 'pendente') {
        if (t.data_vencimento < todayIso) {
          vencido = roundMoney2(vencido + val)
          qtdItensVencidos += 1
        } else {
          aReceber = roundMoney2(aReceber + val)
          qtdItensAReceber += 1
        }
      }
    } else {
      if (t.status === 'pago') {
        despesasPagas = roundMoney2(despesasPagas + val)
      } else if (t.status === 'pendente' || t.status === 'atrasado') {
        despesasEmAberto = roundMoney2(despesasEmAberto + val)
      }
    }
  }

  const totalPendenteFinanceiro = roundMoney2(aReceber + vencido)

  return {
    year,
    month,
    periodKey: formatPeriodKey(year, month),
    monthName: getMonthNamePt(month),
    monthLabel: getMonthLabelPt(year, month),
    shortLabel: getShortMonthLabelPt(year, month),
    hasAnyData: hasAnyRecord,
    sessoesRealizadas,
    pacientesNovos,
    faltas,
    faltasJustificadas,
    faltasNaoJustificadas,
    cancelamentos,
    remarcacoes,
    outrasNaoConcluidas,
    recebido,
    aReceber,
    vencido,
    totalPendenteFinanceiro,
    despesasPagas,
    despesasEmAberto,
    qtdItensRecebidos,
    qtdItensAReceber,
    qtdItensVencidos,
    atualizadoAposFechamento: Boolean(ultimaAtualizacaoAposFechamentoIso),
    ultimaAtualizacaoAposFechamentoIso,
    ultimaAtualizacaoDadosIso,
  }
}

function buildCountDelta(
  current: number,
  previous: number,
  prevMonthName: string,
  singular: string,
  plural: string,
): MetricDelta {
  const diff = current - previous
  if (diff === 0) {
    return { diff: 0, direction: 'same', text: `Igual a ${prevMonthName} (${previous})` }
  }
  const abs = Math.abs(diff)
  const unit = abs === 1 ? singular : plural
  if (diff > 0) {
    return { diff, direction: 'up', text: `${abs} ${unit} a mais que em ${prevMonthName}` }
  }
  return { diff, direction: 'down', text: `${abs} ${unit} a menos que em ${prevMonthName}` }
}

function buildCurrencyDelta(
  current: number,
  previous: number,
  prevMonthName: string,
  maskValue?: (val: number) => string,
): MetricDelta {
  const diff = roundMoney2(current - previous)
  if (Math.abs(diff) < 0.01) {
    return { diff: 0, direction: 'same', text: `Igual ao recebido em ${prevMonthName}` }
  }
  const absFormatted = maskValue ? maskValue(Math.abs(diff)) : formatCurrency(Math.abs(diff))
  if (diff > 0) {
    return {
      diff,
      direction: 'up',
      text: `${absFormatted} a mais recebido que em ${prevMonthName}`,
    }
  }
  return {
    diff,
    direction: 'down',
    text: `${absFormatted} a menos recebido que em ${prevMonthName}`,
  }
}

export function compareMonthlyReports(
  current: MonthlyReportData,
  previous: MonthlyReportData | null,
  maskValue?: (val: number) => string,
): MonthlyComparison {
  if (!previous || !previous.hasAnyData) {
    return {
      hasPreviousData: false,
      previousLabel: previous?.monthLabel ?? '',
      previousMonthName: previous?.monthName ?? '',
      sessoesRealizadas: null,
      pacientesNovos: null,
      faltas: null,
      cancelamentos: null,
      recebido: null,
    }
  }

  return {
    hasPreviousData: true,
    previousLabel: previous.monthLabel,
    previousMonthName: previous.monthName,
    sessoesRealizadas: buildCountDelta(
      current.sessoesRealizadas,
      previous.sessoesRealizadas,
      previous.monthName,
      'sessão',
      'sessões',
    ),
    pacientesNovos: buildCountDelta(
      current.pacientesNovos,
      previous.pacientesNovos,
      previous.monthName,
      'paciente novo',
      'pacientes novos',
    ),
    faltas: buildCountDelta(
      current.faltas,
      previous.faltas,
      previous.monthName,
      'falta',
      'faltas',
    ),
    cancelamentos: buildCountDelta(
      current.cancelamentos,
      previous.cancelamentos,
      previous.monthName,
      'cancelamento',
      'cancelamentos',
    ),
    recebido: buildCurrencyDelta(current.recebido, previous.recebido, previous.monthName, maskValue),
  }
}

/**
 * Monta um resumo acolhedor em português simples, 100% determinístico (sem IA),
 * sem jargão, sem nomes de pacientes e sem prometer crescimento ou resultado.
 */
export function buildCalmMonthlySummaryParagraphs(
  report: MonthlyReportData,
  comparison: MonthlyComparison,
  formatVal: (val: number) => string,
): string[] {
  if (!report.hasAnyData) {
    return [
      `Em ${report.monthLabel} não houve sessões, cadastros novos nem lançamentos registrados na sua conta.`,
    ]
  }

  const sessaoTxt =
    report.sessoesRealizadas === 1
      ? '1 sessão realizada'
      : `${report.sessoesRealizadas} sessões realizadas`
  const novosTxt =
    report.pacientesNovos === 0
      ? 'nenhum paciente novo cadastrado'
      : report.pacientesNovos === 1
        ? '1 paciente novo cadastrado'
        : `${report.pacientesNovos} pacientes novos cadastrados`
  const faltasTxt = report.faltas === 1 ? '1 falta' : `${report.faltas} faltas`
  const cancelTxt =
    report.cancelamentos === 1 ? '1 cancelamento' : `${report.cancelamentos} cancelamentos`

  const p1 = `Em ${report.monthLabel}, você registrou ${sessaoTxt} e ${novosTxt}. Faltas (${faltasTxt}) e cancelamentos (${cancelTxt}) ficaram contabilizados separadamente.`

  const finParts: string[] = [`Entrou efetivamente ${formatVal(report.recebido)} (recebido)`]
  if (report.aReceber > 0) {
    finParts.push(`${formatVal(report.aReceber)} segue a receber dentro do prazo`)
  }
  if (report.vencido > 0) {
    finParts.push(`${formatVal(report.vencido)} consta como vencido em aberto`)
  }
  if (report.aReceber === 0 && report.vencido === 0) {
    finParts.push('não há valores pendentes ou vencidos desse mês')
  }
  const p2 = `No financeiro desse mês: ${finParts.join('; ')}.`

  const paragraphs = [p1, p2]
  if (comparison.hasPreviousData && comparison.sessoesRealizadas) {
    paragraphs.push(
      `Na comparação simples com ${comparison.previousMonthName}: ${comparison.sessoesRealizadas.text.toLowerCase()}.`,
    )
  }

  return paragraphs
}

export async function fetchRelatorioMensalLeituras(
  psicologoId: string,
): Promise<RelatorioMensalLeituraRow[]> {
  try {
    const { data, error } = await neon
      .from('relatorios_mensais_leitura')
      .select('psicologo_id, ano, mes, visto_em, ultima_atualizacao_dados_em')
      .eq('psicologo_id', psicologoId)
      .order('ano', { ascending: false })
      .order('mes', { ascending: false })
      .limit(36)

    if (error || !Array.isArray(data)) return []
    return data as RelatorioMensalLeituraRow[]
  } catch {
    return []
  }
}

export async function marcarRelatorioMensalVisto(params: {
  psicologoId: string
  year: number
  month: number
  ultimaAtualizacaoDadosIso?: string | null
}): Promise<void> {
  const { psicologoId, year, month, ultimaAtualizacaoDadosIso = null } = params
  const nowIso = new Date().toISOString()
  try {
    await neon.from('relatorios_mensais_leitura').upsert(
      {
        psicologo_id: psicologoId,
        ano: year,
        mes: month,
        visto_em: nowIso,
        ultima_atualizacao_dados_em: ultimaAtualizacaoDadosIso,
        updated_at: nowIso,
      },
      { onConflict: 'psicologo_id,ano,mes' },
    )
  } catch {
    // não bloqueia a tela caso o registro de leitura falhe
  } finally {
    if (typeof window !== 'undefined') {
      window.dispatchEvent(
        new CustomEvent(RELATORIO_MENSAL_VISTO_EVENT, {
          detail: { year, month },
        }),
      )
    }
  }
}

/**
 * Verifica de forma leve se existe relatório fechado recente ainda não visto pela psicóloga.
 */
export async function checkHasUnreadClosedMonthlyReport(
  psicologoId: string,
  accountCreatedAt?: string | null,
): Promise<{
  hasUnread: boolean
  period: MonthlyReportPeriod
  periodLabel: string
}> {
  const lastClosed = getLastClosedMonthPeriod()
  const periodLabel = getMonthLabelPt(lastClosed.year, lastClosed.month)

  try {
    // Primeiro verifica se já foi visto
    const { data: seenRow } = await neon
      .from('relatorios_mensais_leitura')
      .select('ano, mes, visto_em')
      .eq('psicologo_id', psicologoId)
      .eq('ano', lastClosed.year)
      .eq('mes', lastClosed.month)
      .maybeSingle()

    if (seenRow) {
      return { hasUnread: false, period: lastClosed, periodLabel }
    }

    // Só avisa se a conta já existia antes do mês atual OU possui qualquer sessão/lançamento no mês fechado
    const nextPeriod = getNextMonthPeriod(lastClosed)
    const startIso = `${lastClosed.year}-${String(lastClosed.month).padStart(2, '0')}-01`
    const endExclusiveIso = `${nextPeriod.year}-${String(nextPeriod.month).padStart(2, '0')}-01`

    const [sesRes, txRes] = await Promise.all([
      neon
        .from('sessoes')
        .select('id')
        .gte('data_hora', `${startIso}T00:00:00-03:00`)
        .lt('data_hora', `${endExclusiveIso}T00:00:00-03:00`)
        .limit(1),
      neon
        .from('transacoes_financeiras')
        .select('id')
        .neq('status', 'cancelado')
        .gte('data_vencimento', startIso)
        .lt('data_vencimento', endExclusiveIso)
        .limit(1),
    ])

    const hasActivity =
      (Array.isArray(sesRes.data) && sesRes.data.length > 0) ||
      (Array.isArray(txRes.data) && txRes.data.length > 0)

    if (hasActivity) {
      return { hasUnread: true, period: lastClosed, periodLabel }
    }

    if (accountCreatedAt) {
      const sp = getSaoPauloDateParts(accountCreatedAt)
      if (sp && isClosedPeriod({ year: sp.year, month: sp.month + 1 })) {
        return { hasUnread: true, period: lastClosed, periodLabel }
      }
    }

    return { hasUnread: false, period: lastClosed, periodLabel }
  } catch {
    return { hasUnread: false, period: lastClosed, periodLabel }
  }
}
