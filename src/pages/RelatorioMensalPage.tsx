import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  BarChart3,
  CalendarCheck2,
  CalendarDays,
  CalendarX2,
  ChevronLeft,
  ChevronRight,
  Clock,
  History,
  Info,
  Loader2,
  Minus,
  Printer,
  RefreshCw,
  ShieldCheck,
  UserPlus,
  UserX,
  Wallet,
} from 'lucide-react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { GimPsiqueLogo } from '@/components/brand/GimPsiqueLogo'
import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import {
  Badge,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { Select } from '@/components/ui/input'
import { useAuth } from '@/contexts/AuthContext'
import { usePrivacy } from '@/contexts/PrivacyContext'
import { useThemePreferences } from '@/contexts/ThemeContext'
import { neon } from '@/lib/neon'
import { maskCurrency } from '@/lib/privacy'
import {
  buildCalmMonthlySummaryParagraphs,
  compareMonthlyReports,
  computeMonthlyReport,
  fetchRelatorioMensalLeituras,
  formatPeriodKey,
  getLastClosedMonthPeriod,
  getMonthLabelPt,
  getNextMonthPeriod,
  getPreviousMonthPeriod,
  isClosedPeriod,
  listAvailableClosedPeriods,
  listSelectableClosedPeriods,
  marcarRelatorioMensalVisto,
  type MetricDelta,
  type MonthlyReportPeriod,
  type RelatorioMensalLeituraRow,
} from '@/lib/relatorioMensal'
import { cn, formatCurrency, formatShortDatePtBr, formatTimePtBr } from '@/lib/utils'
import type { Paciente, Sessao, TransacaoFinanceira } from '@/types/database'

function DeltaChip({
  delta,
  neutralTone = false,
}: {
  delta: MetricDelta | null
  neutralTone?: boolean
}) {
  if (!delta) {
    return (
      <p className="text-[11px] text-slate-400">Sem mês anterior com registros para comparar</p>
    )
  }

  const Icon =
    delta.direction === 'up'
      ? ArrowUpRight
      : delta.direction === 'down'
        ? ArrowDownRight
        : Minus

  const colorClass =
    delta.direction === 'same' || neutralTone
      ? 'text-slate-500'
      : delta.direction === 'up'
        ? 'text-emerald-700'
        : 'text-slate-600'

  return (
    <p className={cn('inline-flex items-center gap-1 text-[11px] font-medium leading-snug', colorClass)}>
      <Icon className="h-3.5 w-3.5 shrink-0" />
      <span>{delta.text}</span>
    </p>
  )
}

export function RelatorioMensalPage() {
  const { psicologo } = useAuth()
  const { privacyMode } = usePrivacy()
  const { palette, isDark } = useThemePreferences()
  const primaryChartColor = isDark ? palette.chartStrokeDark : palette.chartStroke

  const [pacientes, setPacientes] = useState<Paciente[]>([])
  const [sessoes, setSessoes] = useState<Sessao[]>([])
  const [transacoes, setTransacoes] = useState<TransacaoFinanceira[]>([])
  const [leituras, setLeituras] = useState<RelatorioMensalLeituraRow[]>([])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const defaultClosed = useMemo(() => getLastClosedMonthPeriod(), [])
  const [selectedPeriod, setSelectedPeriod] = useState<MonthlyReportPeriod>(defaultClosed)

  const loadData = useCallback(
    async (isRefresh = false) => {
      if (isRefresh) setRefreshing(true)
      else setLoading(true)
      setError(null)
      try {
        const [pacRes, sesRes, txRes, seenRows] = await Promise.all([
          neon.from('pacientes').select('id, created_at, status'),
          neon
            .from('sessoes')
            .select(
              'id, data_hora, status, cobrar_falta, status_pagamento, valor, valor_recebido, tratamento_cancelamento, created_at, updated_at',
            ),
          neon
            .from('transacoes_financeiras')
            .select('id, tipo, status, valor, data_vencimento, sessao_id, created_at, updated_at'),
          psicologo?.id ? fetchRelatorioMensalLeituras(psicologo.id) : Promise.resolve([]),
        ])

        if (pacRes.error) throw new Error(pacRes.error.message)
        if (sesRes.error) throw new Error(sesRes.error.message)
        if (txRes.error) throw new Error(txRes.error.message)

        const loadedPac = (pacRes.data as Paciente[] | null) ?? []
        const loadedSes = (sesRes.data as Sessao[] | null) ?? []
        const loadedTx = (txRes.data as TransacaoFinanceira[] | null) ?? []

        setPacientes(loadedPac)
        setSessoes(loadedSes)
        setTransacoes(loadedTx)
        setLeituras(seenRows)

        const available = listAvailableClosedPeriods({
          sessoes: loadedSes,
          transacoes: loadedTx,
          pacientes: loadedPac,
          accountCreatedAt: psicologo?.created_at,
        })
        if (!isRefresh && available.length > 0) {
          setSelectedPeriod((prev) => {
            const exists = available.some(
              (item) => item.year === prev.year && item.month === prev.month,
            )
            return exists ? prev : available[0]
          })
        }
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : 'Não foi possível carregar os dados do relatório mensal agora.',
        )
      } finally {
        setLoading(false)
        setRefreshing(false)
      }
    },
    [psicologo?.id, psicologo?.created_at],
  )

  useEffect(() => {
    void loadData(false)
  }, [loadData])

  const periodsWithRecords = useMemo(
    () =>
      listAvailableClosedPeriods({
        sessoes,
        transacoes,
        pacientes,
        accountCreatedAt: psicologo?.created_at,
      }),
    [sessoes, transacoes, pacientes, psicologo?.created_at],
  )

  const selectablePeriods = useMemo(
    () =>
      listSelectableClosedPeriods({
        periodsWithRecords,
        selectedPeriod,
      }),
    [periodsWithRecords, selectedPeriod],
  )

  const recordKeysSet = useMemo(() => {
    const set = new Set<string>()
    for (const p of periodsWithRecords) {
      const check = computeMonthlyReport({
        year: p.year,
        month: p.month,
        sessoes,
        transacoes,
        pacientes,
        graceDays: psicologo?.cobranca_gentil_dias_apos_sessao ?? 3,
      })
      if (check.hasAnyData) set.add(formatPeriodKey(p.year, p.month))
    }
    return set
  }, [periodsWithRecords, sessoes, transacoes, pacientes, psicologo?.cobranca_gentil_dias_apos_sessao])

  const graceDays = psicologo?.cobranca_gentil_dias_apos_sessao ?? 3

  const report = useMemo(
    () =>
      computeMonthlyReport({
        year: selectedPeriod.year,
        month: selectedPeriod.month,
        sessoes,
        transacoes,
        pacientes,
        graceDays,
      }),
    [selectedPeriod.year, selectedPeriod.month, sessoes, transacoes, pacientes, graceDays],
  )

  const previousPeriod = useMemo(() => getPreviousMonthPeriod(selectedPeriod), [selectedPeriod])

  const previousReport = useMemo(
    () =>
      computeMonthlyReport({
        year: previousPeriod.year,
        month: previousPeriod.month,
        sessoes,
        transacoes,
        pacientes,
        graceDays,
      }),
    [previousPeriod.year, previousPeriod.month, sessoes, transacoes, pacientes, graceDays],
  )

  const displayMoney = useCallback(
    (value: number) => maskCurrency(privacyMode, value),
    [privacyMode],
  )

  const comparison = useMemo(
    () => compareMonthlyReports(report, previousReport, displayMoney),
    [report, previousReport, displayMoney],
  )

  const summaryParagraphs = useMemo(
    () => buildCalmMonthlySummaryParagraphs(report, comparison, displayMoney),
    [report, comparison, displayMoney],
  )

  // Registra leitura do mês fechado selecionado (e grava a última atualização vista)
  const seenRecordForSelected = useMemo(
    () =>
      leituras.find((r) => r.ano === selectedPeriod.year && r.mes === selectedPeriod.month) ?? null,
    [leituras, selectedPeriod.year, selectedPeriod.month],
  )

  const changedSinceLastView = useMemo(() => {
    if (!seenRecordForSelected?.ultima_atualizacao_dados_em || !report.ultimaAtualizacaoDadosIso) {
      return false
    }
    return (
      new Date(report.ultimaAtualizacaoDadosIso).getTime() >
      new Date(seenRecordForSelected.ultima_atualizacao_dados_em).getTime()
    )
  }, [seenRecordForSelected, report.ultimaAtualizacaoDadosIso])

  useEffect(() => {
    if (loading || !psicologo?.id) return
    void marcarRelatorioMensalVisto({
      psicologoId: psicologo.id,
      year: selectedPeriod.year,
      month: selectedPeriod.month,
      ultimaAtualizacaoDadosIso: report.ultimaAtualizacaoDadosIso,
    })
  }, [
    loading,
    psicologo?.id,
    selectedPeriod.year,
    selectedPeriod.month,
    report.ultimaAtualizacaoDadosIso,
  ])

  // Histórico visual dos últimos meses fechados com dados (até 6 meses, ordem cronológica)
  const recentMonthsHistory = useMemo(() => {
    const withData = periodsWithRecords
      .filter((p) => recordKeysSet.has(formatPeriodKey(p.year, p.month)))
      .slice(0, 6)
      .reverse()
    return withData.map((p) =>
      computeMonthlyReport({
        year: p.year,
        month: p.month,
        sessoes,
        transacoes,
        pacientes,
        graceDays,
      }),
    )
  }, [periodsWithRecords, recordKeysSet, sessoes, transacoes, pacientes, graceDays])

  const nextClosedCandidate = useMemo(() => getNextMonthPeriod(selectedPeriod), [selectedPeriod])
  const hasNewerClosed = isClosedPeriod(nextClosedCandidate)
  const hasOlderClosed = selectedPeriod.year > 2020 || selectedPeriod.month > 1
  const latestWithDataPeriod = useMemo(
    () => periodsWithRecords.find((p) => recordKeysSet.has(formatPeriodKey(p.year, p.month))) ?? null,
    [periodsWithRecords, recordKeysSet],
  )

  if (loading) {
    return (
      <div className="flex min-h-[280px] flex-col items-center justify-center gap-3 text-slate-500">
        <Loader2 className="h-6 w-6 animate-spin text-blue-700" />
        <p className="text-sm">Calculando os números do seu relatório mensal...</p>
      </div>
    )
  }

  return (
    <div className="space-y-6 pb-8">
      {error && (
        <Alert tone="error" title="Não foi possível carregar o relatório">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span>{error}</span>
            <Button size="sm" variant="outline" onClick={() => void loadData(false)}>
              <RefreshCw className="h-3.5 w-3.5" />
              Tentar novamente
            </Button>
          </div>
        </Alert>
      )}

      {/* Cabeçalho do Relatório + Seletor de Meses Fechados */}
      <Card className="border-slate-200/90 shadow-xs">
        <CardContent className="p-5 sm:p-6 space-y-4">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="space-y-2 min-w-0">
              <div className="flex flex-wrap items-center gap-2.5">
                <GimPsiqueLogo size="sm" showSubtitle />
                <Badge tone="blue">Mês fechado</Badge>
                {report.atualizadoAposFechamento && (
                  <Badge tone="amber">Atualizado após fechamento</Badge>
                )}
              </div>
              <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
                Relatório de {report.monthLabel}
              </h1>
              <p className="text-xs sm:text-sm text-slate-500 max-w-2xl">
                Resumo calmo do mês que fechou, calculado direto dos seus registros reais (mesmas
                regras do Financeiro), com somente números, sem nomes de pacientes e visível apenas
                para você.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0 print:hidden">
              <div className="flex items-center gap-1.5">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={!hasOlderClosed}
                  onClick={() => {
                    if (hasOlderClosed) setSelectedPeriod(getPreviousMonthPeriod(selectedPeriod))
                  }}
                  aria-label="Mês fechado anterior"
                  title="Mês anterior"
                >
                  <ChevronLeft className="h-4 w-4" />
                </Button>

                <Select
                  aria-label="Escolher mês fechado"
                  value={formatPeriodKey(selectedPeriod.year, selectedPeriod.month)}
                  onChange={(e) => {
                    const [yStr, mStr] = e.target.value.split('-')
                    const y = Number(yStr)
                    const m = Number(mStr)
                    if (Number.isFinite(y) && Number.isFinite(m) && isClosedPeriod({ year: y, month: m })) {
                      setSelectedPeriod({ year: y, month: m })
                    }
                  }}
                  className="h-9 min-w-[190px] text-xs sm:text-sm font-medium"
                >
                  {selectablePeriods.map((p) => {
                    const key = formatPeriodKey(p.year, p.month)
                    const hasData = recordKeysSet.has(key)
                    return (
                      <option key={key} value={key}>
                        {getMonthLabelPt(p.year, p.month)}
                        {hasData ? '' : ' (sem registros)'}
                      </option>
                    )
                  })}
                </Select>

                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={!hasNewerClosed}
                  onClick={() => {
                    if (hasNewerClosed) setSelectedPeriod(nextClosedCandidate)
                  }}
                  aria-label="Mês fechado mais recente"
                  title="Próximo mês fechado"
                >
                  <ChevronRight className="h-4 w-4" />
                </Button>
              </div>

              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => void loadData(true)}
                disabled={refreshing}
              >
                <RefreshCw className={cn('h-3.5 w-3.5', refreshing && 'animate-spin')} />
                Atualizar
              </Button>

              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => window.print()}
                className="hidden sm:inline-flex"
              >
                <Printer className="h-3.5 w-3.5" />
                Imprimir / PDF
              </Button>
            </div>
          </div>

          {/* Aviso de atualização após o fechamento do mês */}
          {report.atualizadoAposFechamento && report.ultimaAtualizacaoAposFechamentoIso && (
            <div className="flex items-start gap-3 rounded-2xl border border-amber-200/90 bg-amber-50/75 px-4 py-3 text-xs sm:text-sm text-amber-950">
              <History className="h-4.5 w-4.5 shrink-0 text-amber-700 mt-0.5" />
              <div className="space-y-0.5">
                <p className="font-semibold">
                  Relatório atualizado após o fechamento do mês
                  {changedSinceLastView ? ' (alterado desde a última vez que você abriu)' : ''}
                </p>
                <p className="text-amber-900/90 leading-relaxed">
                  Um lançamento ou sessão de {report.monthLabel} foi ajustado em{' '}
                  <strong>
                    {formatShortDatePtBr(report.ultimaAtualizacaoAposFechamentoIso)} às{' '}
                    {formatTimePtBr(report.ultimaAtualizacaoAposFechamentoIso)}
                  </strong>
                  . Os números abaixo já refletem exatamente os dados atuais do Financeiro.
                </p>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Mês sem registro mostra vazio com calma, sem erro e sem inventar número */}
      {!report.hasAnyData ? (
        <Card className="border-slate-200/80">
          <CardContent className="p-7 sm:p-8 text-center space-y-3.5">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-50 text-blue-700">
              <CalendarDays className="h-6 w-6" />
            </div>
            <h2 className="font-display text-lg font-bold text-slate-900">
              Nenhum registro em {report.monthLabel}
            </h2>
            <p className="mx-auto max-w-md text-sm text-slate-600 leading-relaxed">
              Não houve sessões, pacientes novos nem lançamentos financeiros registrados na sua
              conta em {report.monthLabel}. Você pode navegar para outro mês pelo seletor ou pelas
              setas acima.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
              {latestWithDataPeriod &&
                (latestWithDataPeriod.year !== selectedPeriod.year ||
                  latestWithDataPeriod.month !== selectedPeriod.month) && (
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => setSelectedPeriod(latestWithDataPeriod)}
                  >
                    Ir para {getMonthLabelPt(latestWithDataPeriod.year, latestWithDataPeriod.month)}
                  </Button>
                )}
              <Link to="/financeiro">
                <Button size="sm" variant="outline">
                  Ver Financeiro
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </Link>
            </div>
          </CardContent>
        </Card>
      ) : (
        <>
          {/* Resumo acolhedor em português simples (sem IA, sem promessa de resultado) */}
          <Card className="border-blue-100 bg-gradient-to-br from-blue-50/60 via-white to-slate-50/40 shadow-2xs">
            <CardContent className="p-5 sm:p-6 space-y-2.5">
              <p className="text-xs font-bold uppercase tracking-wider text-blue-700">
                Leitura rápida de {report.monthLabel}
              </p>
              <div className="space-y-1.5 text-sm sm:text-[15px] leading-relaxed text-slate-700">
                {summaryParagraphs.map((p) => (
                  <p key={p}>{p}</p>
                ))}
              </div>
            </CardContent>
          </Card>

          {/* 1. ATENDIMENTOS (SEMPRE SEPARADOS: REALIZADAS, PACIENTES NOVOS, FALTAS, CANCELAMENTOS) */}
          <section aria-label="Resumo de atendimentos do mês" className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-base sm:text-lg font-bold text-slate-900">
                  Atendimentos do mês
                </h2>
                <p className="text-xs text-slate-500">
                  Sessões realizadas, faltas e cancelamentos sempre separados.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <Card className="border-slate-200/80">
                <CardContent className="p-5 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="space-y-1">
                      <p className="text-xs font-semibold text-slate-500">Sessões realizadas</p>
                      <p className="font-display text-3xl font-bold text-slate-900">
                        {report.sessoesRealizadas}
                      </p>
                    </div>
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
                      <CalendarCheck2 className="h-5 w-5" />
                    </span>
                  </div>
                  <DeltaChip delta={comparison.sessoesRealizadas} />
                </CardContent>
              </Card>

              <Card className="border-slate-200/80">
                <CardContent className="p-5 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="space-y-1">
                      <p className="text-xs font-semibold text-slate-500">Pacientes novos</p>
                      <p className="font-display text-3xl font-bold text-slate-900">
                        {report.pacientesNovos}
                      </p>
                    </div>
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-700">
                      <UserPlus className="h-5 w-5" />
                    </span>
                  </div>
                  <DeltaChip delta={comparison.pacientesNovos} />
                </CardContent>
              </Card>

              <Card className="border-slate-200/80">
                <CardContent className="p-5 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="space-y-1">
                      <p className="text-xs font-semibold text-slate-500">Faltas</p>
                      <p className="font-display text-3xl font-bold text-slate-900">
                        {report.faltas}
                      </p>
                    </div>
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-700">
                      <UserX className="h-5 w-5" />
                    </span>
                  </div>
                  {report.faltas > 0 &&
                    (report.faltasJustificadas > 0 || report.faltasNaoJustificadas > 0) && (
                      <p className="text-[11px] text-slate-500">
                        {report.faltasNaoJustificadas} sem justificativa •{' '}
                        {report.faltasJustificadas} justificada(s)
                      </p>
                    )}
                  <DeltaChip delta={comparison.faltas} neutralTone />
                </CardContent>
              </Card>

              <Card className="border-slate-200/80">
                <CardContent className="p-5 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="space-y-1">
                      <p className="text-xs font-semibold text-slate-500">Cancelamentos</p>
                      <p className="font-display text-3xl font-bold text-slate-900">
                        {report.cancelamentos}
                      </p>
                    </div>
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-600">
                      <CalendarX2 className="h-5 w-5" />
                    </span>
                  </div>
                  <DeltaChip delta={comparison.cancelamentos} neutralTone />
                </CardContent>
              </Card>
            </div>

            {(report.remarcacoes > 0 || report.outrasNaoConcluidas > 0) && (
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-xl border border-slate-200/80 bg-slate-50/70 px-4 py-2.5 text-xs text-slate-600">
                <Info className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                {report.remarcacoes > 0 && (
                  <span>
                    <strong>{report.remarcacoes}</strong> sessão(ões) remarcada(s) no mês (não
                    contam como realizadas nem faltas).
                  </span>
                )}
                {report.outrasNaoConcluidas > 0 && (
                  <span>
                    <strong>{report.outrasNaoConcluidas}</strong> sessão(ões) ainda ficaram com
                    status agendada/confirmada (não marcadas como realizadas).
                  </span>
                )}
              </div>
            )}
          </section>

          {/* 2. FINANCEIRO DO MÊS (DINHEIRO SEMPRE SEPARADO: RECEBIDO, A RECEBER E VENCIDO) */}
          <section aria-label="Financeiro do mês com valores separados" className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-base sm:text-lg font-bold text-slate-900">
                  Dinheiro do mês (sempre separado)
                </h2>
                <p className="text-xs text-slate-500">
                  Recebido, a receber e vencido nunca são somados como se já tivessem entrado no
                  caixa.
                </p>
              </div>
              <Link
                to="/financeiro"
                className="inline-flex items-center gap-1 text-xs font-semibold text-blue-700 hover:text-blue-900 print:hidden"
              >
                <span>Conferir no Financeiro</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              {/* RECEBIDO */}
              <Card className="border-emerald-200/90 bg-emerald-50/35">
                <CardContent className="p-5 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="space-y-1">
                      <p className="text-xs font-bold uppercase tracking-wider text-emerald-800">
                        Recebido
                      </p>
                      <p className="font-display text-2xl sm:text-3xl font-bold text-emerald-950">
                        {displayMoney(report.recebido)}
                      </p>
                    </div>
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700">
                      <Wallet className="h-5 w-5" />
                    </span>
                  </div>
                  <p className="text-xs text-emerald-900/80">
                    {report.qtdItensRecebidos === 0
                      ? 'Nenhum pagamento recebido registrado nesse mês.'
                      : `${report.qtdItensRecebidos} recebimento(s) efetivamente pago(s).`}
                  </p>
                  <DeltaChip delta={comparison.recebido} />
                </CardContent>
              </Card>

              {/* A RECEBER (NO PRAZO) */}
              <Card className="border-blue-200/80 bg-blue-50/25">
                <CardContent className="p-5 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="space-y-1">
                      <p className="text-xs font-bold uppercase tracking-wider text-blue-800">
                        A receber (no prazo)
                      </p>
                      <p className="font-display text-2xl sm:text-3xl font-bold text-slate-900">
                        {displayMoney(report.aReceber)}
                      </p>
                    </div>
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-100 text-blue-700">
                      <Clock className="h-5 w-5" />
                    </span>
                  </div>
                  <p className="text-xs text-slate-600">
                    {report.qtdItensAReceber === 0
                      ? 'Nenhum valor pendente dentro do prazo.'
                      : `${report.qtdItensAReceber} pendência(s) ainda dentro do prazo de pagamento.`}
                  </p>
                </CardContent>
              </Card>

              {/* VENCIDO (EM ATRASO) */}
              <Card
                className={cn(
                  report.vencido > 0
                    ? 'border-rose-200/90 bg-rose-50/35'
                    : 'border-slate-200/80 bg-white',
                )}
              >
                <CardContent className="p-5 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="space-y-1">
                      <p
                        className={cn(
                          'text-xs font-bold uppercase tracking-wider',
                          report.vencido > 0 ? 'text-rose-800' : 'text-slate-600',
                        )}
                      >
                        Vencido (em atraso)
                      </p>
                      <p
                        className={cn(
                          'font-display text-2xl sm:text-3xl font-bold',
                          report.vencido > 0 ? 'text-rose-950' : 'text-slate-900',
                        )}
                      >
                        {displayMoney(report.vencido)}
                      </p>
                    </div>
                    <span
                      className={cn(
                        'flex h-10 w-10 shrink-0 items-center justify-center rounded-xl',
                        report.vencido > 0
                          ? 'bg-rose-100 text-rose-700'
                          : 'bg-slate-100 text-slate-500',
                      )}
                    >
                      <AlertTriangle className="h-5 w-5" />
                    </span>
                  </div>
                  <p className="text-xs text-slate-600">
                    {report.qtdItensVencidos === 0
                      ? 'Nenhum pagamento vencido em aberto nesse mês.'
                      : `${report.qtdItensVencidos} pendência(s) com data/prazo já ultrapassado.`}
                  </p>
                </CardContent>
              </Card>
            </div>

            {/* Faixa transparente de conferência com o Financeiro + Despesas se houver */}
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between rounded-2xl border border-slate-200/80 bg-slate-50/75 px-4 py-3 text-xs text-slate-600">
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                <span>
                  <strong>Total em aberto no Financeiro</strong> (a receber + vencido):{' '}
                  <strong className="text-slate-900">
                    {displayMoney(report.totalPendenteFinanceiro)}
                  </strong>
                </span>
                {report.despesasPagas > 0 && (
                  <span>
                    • <strong>Despesas pagas:</strong> {displayMoney(report.despesasPagas)}
                  </span>
                )}
                {report.despesasEmAberto > 0 && (
                  <span>
                    • <strong>Despesas a pagar:</strong> {displayMoney(report.despesasEmAberto)}
                  </span>
                )}
              </div>
              <span className="text-[11px] text-slate-500">
                Mesma regra de cálculo da aba Financeiro
              </span>
            </div>
          </section>

          {/* 3. COMPARAÇÃO SIMPLES COM O MÊS ANTERIOR */}
          <Card className="border-slate-200/80">
            <CardHeader className="pb-3">
              <CardTitle className="text-base">
                Comparação simples com o mês anterior ({previousReport.monthLabel})
              </CardTitle>
              <CardDescription>
                Apenas os números reais lado a lado, sem metas impostas e sem inventar dados.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {!comparison.hasPreviousData ? (
                <p className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 px-4 py-4 text-xs sm:text-sm text-slate-500">
                  Não há registros em <strong>{previousReport.monthLabel}</strong> para comparar
                  com {report.monthLabel}. Assim que houver dois meses com registros, a comparação
                  aparece aqui automaticamente.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs sm:text-sm">
                    <thead>
                      <tr className="border-b border-slate-200 text-slate-500">
                        <th className="py-2.5 pr-4 font-semibold">Indicador</th>
                        <th className="py-2.5 px-3 font-semibold">{previousReport.monthLabel}</th>
                        <th className="py-2.5 px-3 font-semibold text-slate-900">
                          {report.monthLabel}
                        </th>
                        <th className="py-2.5 pl-3 font-semibold">Diferença</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      <tr>
                        <td className="py-2.5 pr-4 font-medium text-slate-700">
                          Sessões realizadas
                        </td>
                        <td className="py-2.5 px-3 text-slate-600">
                          {previousReport.sessoesRealizadas}
                        </td>
                        <td className="py-2.5 px-3 font-bold text-slate-900">
                          {report.sessoesRealizadas}
                        </td>
                        <td className="py-2.5 pl-3">
                          <DeltaChip delta={comparison.sessoesRealizadas} />
                        </td>
                      </tr>
                      <tr>
                        <td className="py-2.5 pr-4 font-medium text-slate-700">Pacientes novos</td>
                        <td className="py-2.5 px-3 text-slate-600">
                          {previousReport.pacientesNovos}
                        </td>
                        <td className="py-2.5 px-3 font-bold text-slate-900">
                          {report.pacientesNovos}
                        </td>
                        <td className="py-2.5 pl-3">
                          <DeltaChip delta={comparison.pacientesNovos} />
                        </td>
                      </tr>
                      <tr>
                        <td className="py-2.5 pr-4 font-medium text-slate-700">Faltas</td>
                        <td className="py-2.5 px-3 text-slate-600">{previousReport.faltas}</td>
                        <td className="py-2.5 px-3 font-bold text-slate-900">{report.faltas}</td>
                        <td className="py-2.5 pl-3">
                          <DeltaChip delta={comparison.faltas} neutralTone />
                        </td>
                      </tr>
                      <tr>
                        <td className="py-2.5 pr-4 font-medium text-slate-700">Cancelamentos</td>
                        <td className="py-2.5 px-3 text-slate-600">
                          {previousReport.cancelamentos}
                        </td>
                        <td className="py-2.5 px-3 font-bold text-slate-900">
                          {report.cancelamentos}
                        </td>
                        <td className="py-2.5 pl-3">
                          <DeltaChip delta={comparison.cancelamentos} neutralTone />
                        </td>
                      </tr>
                      <tr>
                        <td className="py-2.5 pr-4 font-medium text-emerald-800">
                          Recebido (somente o que entrou)
                        </td>
                        <td className="py-2.5 px-3 text-slate-600">
                          {displayMoney(previousReport.recebido)}
                        </td>
                        <td className="py-2.5 px-3 font-bold text-emerald-900">
                          {displayMoney(report.recebido)}
                        </td>
                        <td className="py-2.5 pl-3">
                          <DeltaChip delta={comparison.recebido} />
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>

          {/* 4. GRÁFICO VISUAL DOS MESES FECHADOS (SOMENTE QUANDO HÁ 2+ MESES COM DADOS) */}
          {recentMonthsHistory.length >= 2 && (
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              <Card className="border-slate-200/80">
                <CardHeader className="pb-2">
                  <CardTitle className="text-base flex items-center gap-2">
                    <BarChart3 className="h-4.5 w-4.5 text-blue-700" />
                    <span>Atendimentos nos últimos meses fechados</span>
                  </CardTitle>
                  <CardDescription>
                    Sessões realizadas, faltas e cancelamentos em barras separadas.
                  </CardDescription>
                </CardHeader>
                <CardContent className="h-64 pt-2">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={recentMonthsHistory.map((m) => ({
                        mes: m.shortLabel,
                        Realizadas: m.sessoesRealizadas,
                        Faltas: m.faltas,
                        Cancelamentos: m.cancelamentos,
                      }))}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                      <XAxis dataKey="mes" tick={{ fontSize: 11 }} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                      <Tooltip />
                      <Legend wrapperStyle={{ fontSize: 11 }} />
                      <Bar dataKey="Realizadas" fill={primaryChartColor} radius={[4, 4, 0, 0]} />
                      <Bar dataKey="Faltas" fill="#d97706" radius={[4, 4, 0, 0]} />
                      <Bar dataKey="Cancelamentos" fill="#94a3b8" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </CardContent>
              </Card>

              <Card className="border-slate-200/80">
                <CardHeader className="pb-2">
                  <CardTitle className="text-base flex items-center gap-2">
                    <Wallet className="h-4.5 w-4.5 text-emerald-700" />
                    <span>Recebido x em aberto por mês fechado</span>
                  </CardTitle>
                  <CardDescription>
                    Valores recebidos e valores em aberto sempre em barras separadas.
                  </CardDescription>
                </CardHeader>
                <CardContent className="h-64 pt-2">
                  {privacyMode ? (
                    <div className="flex h-full items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/70 px-4 text-center text-xs text-slate-500">
                      Gráfico de valores oculto enquanto o Modo Privacidade estiver ligado.
                    </div>
                  ) : (
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        data={recentMonthsHistory.map((m) => ({
                          mes: m.shortLabel,
                          Recebido: m.recebido,
                          'A receber': m.aReceber,
                          Vencido: m.vencido,
                        }))}
                      >
                        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                        <XAxis dataKey="mes" tick={{ fontSize: 11 }} />
                        <YAxis tick={{ fontSize: 11 }} />
                        <Tooltip formatter={(val: unknown) => formatCurrency(Number(val ?? 0))} />
                        <Legend wrapperStyle={{ fontSize: 11 }} />
                        <Bar dataKey="Recebido" fill="#059669" radius={[4, 4, 0, 0]} />
                        <Bar dataKey="A receber" fill="#2563eb" radius={[4, 4, 0, 0]} />
                        <Bar dataKey="Vencido" fill="#e11d48" radius={[4, 4, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  )}
                </CardContent>
              </Card>
            </div>
          )}

        </>
      )}

      {/* 5. ACESSO RÁPIDO AOS MESES ANTERIORES (SEMPRE ACESSÍVEL, COM DESTAQUE PARA MESES COM REGISTROS) */}
      <Card className="border-slate-200/80 print:hidden">
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Meses anteriores</CardTitle>
          <CardDescription>
            Escolha qualquer mês fechado para abrir o resumo correspondente. Meses sem lançamento
            aparecem vazios, sem inventar números.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex flex-wrap gap-2">
            {selectablePeriods.map((p) => {
              const key = formatPeriodKey(p.year, p.month)
              const isSelected = p.year === selectedPeriod.year && p.month === selectedPeriod.month
              const hasData = recordKeysSet.has(key)
              const label = getMonthLabelPt(p.year, p.month)
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => setSelectedPeriod(p)}
                  className={cn(
                    'inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs sm:text-sm font-semibold transition-colors cursor-pointer',
                    isSelected
                      ? 'border-blue-700 bg-blue-700 text-white shadow-2xs'
                      : hasData
                        ? 'border-blue-200 bg-blue-50/50 text-blue-900 hover:border-blue-400 hover:bg-blue-50'
                        : 'border-slate-200 bg-white text-slate-500 hover:border-slate-300 hover:bg-slate-50 hover:text-slate-700',
                  )}
                >
                  <span>{label}</span>
                  {hasData && !isSelected && (
                    <span className="h-1.5 w-1.5 rounded-full bg-blue-600" aria-hidden="true" />
                  )}
                </button>
              )
            })}
          </div>
        </CardContent>
      </Card>

      {/* Rodapé discreto de sigilo */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/80 pt-4 text-[11px] text-slate-500">
        <span className="inline-flex items-center gap-1.5">
          <ShieldCheck className="h-3.5 w-3.5 text-blue-600 shrink-0" />
          Somente números reais da sua conta, sem nomes de pacientes e sem IA. Visível apenas para
          você.
        </span>
        <span>Gerado pelo GimPsique</span>
      </div>
    </div>
  )
}
