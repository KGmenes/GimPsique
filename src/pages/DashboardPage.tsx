import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  Bell,
  CalendarCheck2,
  CalendarClock,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  ExternalLink,
  Link2,
  Loader2,
  MapPin,
  Quote,
  RefreshCw,
  TrendingUp,
  UserCheck,
  Users,
  Video,
  Wallet,
  X,
} from 'lucide-react'
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { GimPsiqueLogo } from '@/components/brand/GimPsiqueLogo'
import { WhatsAppLogo } from '@/components/brand/SocialIcons'
import { ListaEsperaAlertsPanel } from '@/components/agenda/ListaEsperaAlertsPanel'
import { RemarcarSessaoModal } from '@/components/agenda/RemarcarSessaoModal'
import { NovidadesVersaoCard } from '@/components/dashboard/NovidadesVersaoCard'
import { CadastroProgressoCard } from '@/components/onboarding/CadastroProgressoCard'
import { CobrancaGentilPanel } from '@/components/financeiro/CobrancaGentilPanel'
import { SessaoModal } from '@/components/sessao/SessaoModal'
import { getFraseDoDia } from '@/lib/frasesDoDia'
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
import { useAuth } from '@/contexts/AuthContext'
import { usePrivacy } from '@/contexts/PrivacyContext'
import { useThemePreferences } from '@/contexts/ThemeContext'
import { copySessionConfirmationLink } from '@/lib/lembreteEmail'
import { neon } from '@/lib/neon'
import {
  buildSessionConfirmUrl,
  formatWhatsAppReminderMessage,
  resolveSessionClinicAddress,
} from '@/lib/personalizacao'
import { maskCurrency, maskInitials, maskPatientName } from '@/lib/privacy'
import {
  checkHasUnreadClosedMonthlyReport,
  marcarRelatorioMensalVisto,
  type MonthlyReportPeriod,
} from '@/lib/relatorioMensal'
import {
  getSessionPendingAmount,
  getSessionReceivedAmount,
  isAbsenceStatus,
  isFutureSession,
  shouldCountSessionAsPending,
  shouldCountSessionAsRecebido,
} from '@/lib/sessionBilling'
import {
  formatRelativeSessionDayTime,
  getPastSessionsAwaitingRegistration,
  getPendingConfirmationNext24h,
  isPastSessionAwaitingRegistration,
  isSessionConfirmationLinkAllowed,
} from '@/lib/sessionLifecycle'
import {
  buildWhatsAppUrl,
  cn,
  formatCurrency,
  formatFullDatePtBr,
  formatShortDatePtBr,
  formatTimePtBr,
  getGreetingByHour,
  getSaoPauloDateParts,
} from '@/lib/utils'
import { useVisualizacaoPrefs } from '@/lib/visualizacaoPrefs'
import type {
  ConsultorioEndereco,
  ListaEsperaItem,
  Paciente,
  Sessao,
  SessaoStatus,
  TransacaoFinanceira,
} from '@/types/database'

interface PacienteSemRetorno {
  paciente: Paciente
  ultimaSessaoIso: string
  diasSemSessao: number
}

interface MonthlyChartPoint {
  mes: string
  sessoes: number
  receita: number
}

const statusConfig: Record<
  SessaoStatus,
  { label: string; tone: 'blue' | 'emerald' | 'rose' | 'amber' | 'slate' }
> = {
  aguardando_confirmacao: { label: 'Aguardando confirmação', tone: 'amber' },
  agendada: { label: 'Agendada', tone: 'blue' },
  confirmada: { label: 'Confirmada', tone: 'blue' },
  realizada: { label: 'Realizada', tone: 'emerald' },
  falta: { label: 'Falta', tone: 'rose' },
  falta_justificada: { label: 'Falta justificada', tone: 'amber' },
  remarcada: { label: 'Remarcada', tone: 'slate' },
  cancelada: { label: 'Cancelada', tone: 'slate' },
}

function startOfWeek(date: Date): Date {
  const d = new Date(date)
  const day = d.getDay()
  const diff = day === 0 ? -6 : 1 - day // Segunda-feira como início da semana
  d.setDate(d.getDate() + diff)
  d.setHours(0, 0, 0, 0)
  return d
}

function endOfWeek(date: Date): Date {
  const start = startOfWeek(date)
  const end = new Date(start)
  end.setDate(start.getDate() + 6)
  end.setHours(23, 59, 59, 999)
  return end
}

function isSameDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  )
}

function DashboardSkeleton() {
  return (
    <div className="space-y-6 animate-pulse" aria-busy="true" aria-label="Carregando dados do dashboard">
      <div className="h-32 rounded-3xl bg-blue-100/80 p-6 sm:p-7 flex flex-col justify-between">
        <div className="h-3 w-40 rounded-full bg-blue-200/80" />
        <div className="h-7 w-64 rounded-xl bg-blue-200/80" />
        <div className="flex gap-2">
          <div className="h-5 w-24 rounded-full bg-blue-200/70" />
          <div className="h-5 w-36 rounded-full bg-blue-200/70" />
        </div>
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[1, 2, 3, 4].map((item) => (
          <div
            key={item}
            className="h-32 rounded-2xl border border-slate-200 bg-white p-5 flex flex-col justify-between"
          >
            <div className="flex items-start justify-between">
              <div className="space-y-2.5">
                <div className="h-3 w-28 rounded-full bg-slate-200" />
                <div className="h-8 w-20 rounded-lg bg-slate-200/90" />
              </div>
              <div className="h-11 w-11 rounded-2xl bg-slate-100" />
            </div>
            <div className="h-3 w-36 rounded-full bg-slate-100" />
          </div>
        ))}
      </div>
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="h-80 rounded-2xl border border-slate-200 bg-white p-5 space-y-3 lg:col-span-2">
          <div className="h-5 w-44 rounded-lg bg-slate-200" />
          <div className="h-16 rounded-xl bg-slate-100" />
          <div className="h-16 rounded-xl bg-slate-100" />
          <div className="h-16 rounded-xl bg-slate-100" />
        </div>
        <div className="h-80 rounded-2xl border border-slate-200 bg-white p-5 space-y-3">
          <div className="h-5 w-40 rounded-lg bg-slate-200" />
          <div className="h-14 rounded-xl bg-slate-100" />
          <div className="h-14 rounded-xl bg-slate-100" />
        </div>
      </div>
    </div>
  )
}

export function DashboardPage() {
  const { user, psicologo, loading: authLoading } = useAuth()
  const { privacyMode } = usePrivacy()
  const { palette, isDark } = useThemePreferences()
  const { prefs, setPref } = useVisualizacaoPrefs()
  const chartStroke = isDark ? palette.chartStrokeDark : palette.chartStroke
  const chartFill = isDark ? palette.chartStrokeDark : palette.chartFill
  const showDashboardDetails = Boolean(prefs.dashboard_detalhes_abertos)
  const showDashboardChart = prefs.dashboard_grafico_aberto !== false

  const [pacientes, setPacientes] = useState<Paciente[]>([])
  const [sessoes, setSessoes] = useState<Sessao[]>([])
  const [transacoes, setTransacoes] = useState<TransacaoFinanceira[]>([])
  const [waitlist, setWaitlist] = useState<ListaEsperaItem[]>([])
  const [consultorioEnderecos, setConsultorioEnderecos] = useState<ConsultorioEndereco[]>([])
  const [loading, setLoading] = useState(true)
  const [hasLoadedOnce, setHasLoadedOnce] = useState(false)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [bookingActionId, setBookingActionId] = useState<string | null>(null)
  const [bookingFeedback, setBookingFeedback] = useState<string | null>(null)
  const [bookingFeedbackPacienteId, setBookingFeedbackPacienteId] = useState<string | null>(null)
  const [copiedConfirmId, setCopiedConfirmId] = useState<string | null>(null)
  const [postActionBusyId, setPostActionBusyId] = useState<string | null>(null)
  const [showAllPastAwaiting, setShowAllPastAwaiting] = useState(false)
  const [rescheduleGuidedSessao, setRescheduleGuidedSessao] = useState<Sessao | null>(null)
  const [paidEditModalSessao, setPaidEditModalSessao] = useState<Sessao | null>(null)
  const [chartMetric, setChartMetric] = useState<'sessoes' | 'receita'>('sessoes')
  const [unreadMonthlyReport, setUnreadMonthlyReport] = useState<{
    period: MonthlyReportPeriod
    periodLabel: string
  } | null>(null)

  const loadDashboardData = useCallback(async (isRefresh = false) => {
    if (isRefresh) {
      setRefreshing(true)
    } else {
      setLoading(true)
    }
    setError(null)

    try {
      const [pacientesRes, sessoesRes, transacoesRes, waitlistRes, enderecosRes] =
        await Promise.all([
          neon.from('pacientes').select('*').order('nome', { ascending: true }),
          neon.from('sessoes').select('*').order('data_hora', { ascending: false }),
          neon
            .from('transacoes_financeiras')
            .select('*')
            .order('data_vencimento', { ascending: false }),
          neon
            .from('lista_espera')
            .select('*')
            .eq('status', 'aguardando')
            .order('ordem', { ascending: true }),
          neon
            .from('consultorio_enderecos')
            .select('*')
            .order('is_principal', { ascending: false })
            .order('created_at', { ascending: true }),
        ])

      if (pacientesRes.error) throw new Error(pacientesRes.error.message)
      if (sessoesRes.error) throw new Error(sessoesRes.error.message)
      if (transacoesRes.error) throw new Error(transacoesRes.error.message)

      setPacientes((pacientesRes.data as Paciente[] | null) ?? [])
      setSessoes((sessoesRes.data as Sessao[] | null) ?? [])
      setTransacoes((transacoesRes.data as TransacaoFinanceira[] | null) ?? [])
      setWaitlist((waitlistRes.data as ListaEsperaItem[] | null) ?? [])
      setConsultorioEnderecos((enderecosRes.data as ConsultorioEndereco[] | null) ?? [])
      setHasLoadedOnce(true)
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Não foi possível carregar os dados do consultório no momento.'
      setError(msg)
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [])

  useEffect(() => {
    if (authLoading || (user && !psicologo)) return
    void loadDashboardData(false)
  }, [authLoading, user, psicologo, loadDashboardData])

  useEffect(() => {
    if (!psicologo?.id) {
      setUnreadMonthlyReport(null)
      return
    }
    let active = true
    void checkHasUnreadClosedMonthlyReport(psicologo.id, psicologo.created_at)
      .then((res) => {
        if (!active) return
        if (res.hasUnread) {
          setUnreadMonthlyReport({ period: res.period, periodLabel: res.periodLabel })
        } else {
          setUnreadMonthlyReport(null)
        }
      })
      .catch(() => {
        // aviso discreto não bloqueia o painel
      })
    return () => {
      active = false
    }
  }, [psicologo?.id, psicologo?.created_at])

  async function handleDismissMonthlyReportNotice() {
    if (!psicologo?.id || !unreadMonthlyReport) return
    const target = unreadMonthlyReport.period
    setUnreadMonthlyReport(null)
    await marcarRelatorioMensalVisto({
      psicologoId: psicologo.id,
      year: target.year,
      month: target.month,
    })
  }

  const pacientesById = useMemo(() => {
    const map = new Map<string, Paciente>()
    for (const p of pacientes) {
      map.set(p.id, p)
    }
    return map
  }, [pacientes])

  const metrics = useMemo(() => {
    const now = new Date()
    const weekStart = startOfWeek(now)
    const weekEnd = endOfWeek(now)
    const currentMonth = now.getMonth()
    const currentYear = now.getFullYear()

    const activePatients = pacientes.filter((p) => p.status === 'ativo')

    // Sessões da semana atual: detalhamento completo para a conta sempre fechar
    const weekAllSessions = sessoes.filter((s) => {
      const dt = new Date(s.data_hora)
      return dt >= weekStart && dt <= weekEnd
    })
    const weekRealized = weekAllSessions.filter((s) => s.status === 'realizada').length
    const weekConfirmed = weekAllSessions.filter((s) => s.status === 'confirmada').length
    const weekScheduled = weekAllSessions.filter((s) => s.status === 'agendada').length
    const weekAwaitingConfirm = weekAllSessions.filter(
      (s) => s.status === 'aguardando_confirmacao',
    ).length
    const weekAbsences = weekAllSessions.filter((s) => isAbsenceStatus(s.status)).length
    const weekRescheduled = weekAllSessions.filter((s) => s.status === 'remarcada').length
    const weekCanceled = weekAllSessions.filter((s) => s.status === 'cancelada').length
    const weekSessionsCount =
      weekRealized +
      weekConfirmed +
      weekScheduled +
      weekAwaitingConfirm +
      weekAbsences +
      weekRescheduled

    // Somente agendamentos vindos da página pública entram em "Novos agendamentos online"
    const pendingOnlineBookings = sessoes
      .filter(
        (s) => s.status === 'aguardando_confirmacao' && Boolean(s.origem_agendamento_online),
      )
      .sort((a, b) => new Date(a.data_hora).getTime() - new Date(b.data_hora).getTime())

    // Sessões em que o paciente clicou em "Preciso remarcar" no link de confirmação
    const rescheduleRequestedSessions = sessoes
      .filter(
        (s) =>
          s.confirmacao_paciente_status === 'remarcacao_solicitada' &&
          (s.status === 'agendada' || s.status === 'confirmada'),
      )
      .sort((a, b) => new Date(a.data_hora).getTime() - new Date(b.data_hora).getTime())

    // Próxima sessão futura (incluindo aguardando confirmação)
    const nextUpcomingSession =
      sessoes
        .filter(
          (s) =>
            (s.status === 'agendada' ||
              s.status === 'confirmada' ||
              s.status === 'aguardando_confirmacao') &&
            new Date(s.data_hora) >= now,
        )
        .sort((a, b) => new Date(a.data_hora).getTime() - new Date(b.data_hora).getTime())[0] ??
      null

    const weekRangeLabel = `${formatShortDatePtBr(weekStart.toISOString()).slice(0, 5)} a ${formatShortDatePtBr(weekEnd.toISOString()).slice(0, 5)}`

    // Agenda de hoje (ordenada por horário crescente)
    const todaySessions = sessoes
      .filter((s) => s.status !== 'cancelada' && isSameDay(new Date(s.data_hora), now))
      .sort((a, b) => new Date(a.data_hora).getTime() - new Date(b.data_hora).getTime())

    // Faturamento do mês separado: recebido de sessões ocorridas, antecipado de futuras,
    // pendente de sessões já ocorridas e previsão de sessões futuras
    const linkedSessionIds = new Set(
      transacoes.filter((t) => t.sessao_id).map((t) => t.sessao_id as string),
    )

    const nowMs = now.getTime()
    let receivedMonth = 0
    let receivedFutureMonth = 0
    let pendingMonth = 0
    let forecastFutureMonth = 0

    for (const s of sessoes) {
      if (linkedSessionIds.has(s.id)) continue
      const sp = getSaoPauloDateParts(s.data_hora)
      if (!sp || sp.month !== currentMonth || sp.year !== currentYear) continue
      const future = isFutureSession(s, nowMs)
      if (shouldCountSessionAsRecebido(s)) {
        const amt = getSessionReceivedAmount(s)
        if (future) receivedFutureMonth += amt
        else receivedMonth += amt
      }
      if (shouldCountSessionAsPending(s)) {
        const pend = getSessionPendingAmount(s)
        if (future) forecastFutureMonth += pend
        else pendingMonth += pend
      }
    }

    for (const t of transacoes) {
      if (t.tipo !== 'receita' || t.status === 'cancelado') continue
      const dt = new Date(`${t.data_vencimento}T12:00:00`)
      if (dt.getMonth() !== currentMonth || dt.getFullYear() !== currentYear) continue
      const amount = Number(t.valor ?? 0)
      if (t.status === 'pago') receivedMonth += amount
      if (t.status === 'pendente' || t.status === 'atrasado') pendingMonth += amount
    }

    // Pacientes sem retorno (> 21 dias desde a última sessão realizada e sem sessão futura agendada)
    const msInDay = 1000 * 60 * 60 * 24
    const noReturnPatients: PacienteSemRetorno[] = []

    for (const patient of activePatients) {
      const patientSessions = sessoes.filter((s) => s.paciente_id === patient.id)
      const hasUpcoming = patientSessions.some(
        (s) =>
          (s.status === 'agendada' ||
            s.status === 'confirmada' ||
            s.status === 'aguardando_confirmacao') &&
          new Date(s.data_hora) >= now,
      )
      if (hasUpcoming) continue

      const realized = patientSessions
        .filter((s) => s.status === 'realizada' && !isFutureSession(s, nowMs))
        .sort((a, b) => new Date(b.data_hora).getTime() - new Date(a.data_hora).getTime())

      if (realized.length === 0) continue

      const lastSession = realized[0]
      const daysSince = Math.floor((now.getTime() - new Date(lastSession.data_hora).getTime()) / msInDay)

      if (daysSince > 21) {
        noReturnPatients.push({
          paciente: patient,
          ultimaSessaoIso: lastSession.data_hora,
          diasSemSessao: daysSince,
        })
      }
    }

    noReturnPatients.sort((a, b) => b.diasSemSessao - a.diasSemSessao)

    // Evolução mensal (últimos 6 meses)
    const monthlySeries: MonthlyChartPoint[] = []
    for (let offset = 5; offset >= 0; offset -= 1) {
      const refDate = new Date(currentYear, currentMonth - offset, 1)
      const targetMonth = refDate.getMonth()
      const targetYear = refDate.getFullYear()
      const label = new Intl.DateTimeFormat('pt-BR', { month: 'short' })
        .format(refDate)
        .replace('.', '')
      const capitalizedLabel = label.charAt(0).toUpperCase() + label.slice(1)

      let monthSessionsCount = 0
      let monthRevenue = 0

      for (const s of sessoes) {
        const sp = getSaoPauloDateParts(s.data_hora)
        if (!sp || sp.month !== targetMonth || sp.year !== targetYear) continue
        if (s.status === 'realizada' && !isFutureSession(s, nowMs)) monthSessionsCount += 1
        if (!linkedSessionIds.has(s.id) && shouldCountSessionAsRecebido(s) && !isFutureSession(s, nowMs)) {
          monthRevenue += getSessionReceivedAmount(s)
        }
      }

      for (const t of transacoes) {
        if (t.tipo !== 'receita' || t.status !== 'pago') continue
        const dt = new Date(`${t.data_vencimento}T12:00:00`)
        if (dt.getMonth() !== targetMonth || dt.getFullYear() !== targetYear) continue
        monthRevenue += Number(t.valor ?? 0)
      }

      monthlySeries.push({
        mes: capitalizedLabel,
        sessoes: monthSessionsCount,
        receita: monthRevenue,
      })
    }

    // PRÉ SESSÃO: consultas nas próximas 24h ainda sem confirmação do paciente
    const pendingConfirmation24h = getPendingConfirmationNext24h(sessoes, nowMs)

    // PÓS SESSÃO: horário da sessão já passou e status continua Agendada ou Confirmada
    const pastAwaitingRegistration = getPastSessionsAwaitingRegistration(sessoes, nowMs)

    return {
      activePatientsCount: activePatients.length,
      totalPatientsCount: pacientes.length,
      weekSessionsCount,
      weekRealized,
      weekConfirmed,
      weekScheduled,
      weekAwaitingConfirm,
      weekAbsences,
      weekRescheduled,
      weekCanceled,
      pendingOnlineBookings,
      rescheduleRequestedSessions,
      pendingConfirmation24h,
      pastAwaitingRegistration,
      weekRangeLabel,
      nextUpcomingSession,
      receivedMonth,
      receivedFutureMonth,
      pendingMonth,
      forecastFutureMonth,
      todaySessions,
      noReturnPatients,
      monthlySeries,
    }
  }, [pacientes, sessoes, transacoes])

  async function handleCopyConfirmLink(sessao: Sessao) {
    const res = await copySessionConfirmationLink(sessao)
    if (res.ok) {
      if (res.token && !sessao.confirmacao_token) {
        setSessoes((prev) =>
          prev.map((s) => (s.id === sessao.id ? { ...s, confirmacao_token: res.token } : s)),
        )
      }
      setCopiedConfirmId(sessao.id)
      window.setTimeout(
        () => setCopiedConfirmId((cur) => (cur === sessao.id ? null : cur)),
        2400,
      )
    } else {
      setError('Não foi possível copiar o link de confirmação agora.')
    }
  }

  async function handlePostSessionAconteceu(sessao: Sessao) {
    if (postActionBusyId) return
    setPostActionBusyId(sessao.id)
    setError(null)
    setBookingFeedback(null)
    setBookingFeedbackPacienteId(null)
    try {
      const { error: updErr } = await neon
        .from('sessoes')
        .update({ status: 'realizada' })
        .eq('id', sessao.id)
      if (updErr) throw new Error(updErr.message)
      setSessoes((prev) =>
        prev.map((s) => (s.id === sessao.id ? { ...s, status: 'realizada' } : s)),
      )
      const pacName = pacientesById.get(sessao.paciente_id)?.nome ?? 'Paciente'
      setBookingFeedback(`Sessão de ${maskPatientName(privacyMode, pacName)} marcada como realizada.`)
      setBookingFeedbackPacienteId(sessao.paciente_id)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível registrar a sessão.')
    } finally {
      setPostActionBusyId(null)
    }
  }

  async function handlePostSessionFaltou(sessao: Sessao) {
    if (postActionBusyId) return
    // Se a sessão já teve pagamento, abre o modal para decidir manter receita, estorno ou crédito
    if (getSessionReceivedAmount(sessao) > 0) {
      setPaidEditModalSessao(sessao)
      return
    }
    setPostActionBusyId(sessao.id)
    setError(null)
    setBookingFeedback(null)
    setBookingFeedbackPacienteId(null)
    try {
      const { error: updErr } = await neon
        .from('sessoes')
        .update({ status: 'falta', cobrar_falta: false })
        .eq('id', sessao.id)
      if (updErr) throw new Error(updErr.message)
      setSessoes((prev) =>
        prev.map((s) =>
          s.id === sessao.id ? { ...s, status: 'falta', cobrar_falta: false } : s,
        ),
      )
      const pacName = pacientesById.get(sessao.paciente_id)?.nome ?? 'Paciente'
      setBookingFeedback(`Sessão de ${maskPatientName(privacyMode, pacName)} registrada como falta.`)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível registrar a falta.')
    } finally {
      setPostActionBusyId(null)
    }
  }

  async function handleConfirmarAgendamentoOnline(sessao: Sessao) {
    if (bookingActionId) return
    setBookingActionId(sessao.id)
    setBookingFeedback(null)
    setError(null)
    try {
      const { error: updErr } = await neon
        .from('sessoes')
        .update({ status: 'confirmada' })
        .eq('id', sessao.id)
      if (updErr) throw new Error(updErr.message)
      setBookingFeedback(
        `Sessão de ${formatShortDatePtBr(sessao.data_hora)} às ${formatTimePtBr(sessao.data_hora)} confirmada na sua agenda!`,
      )
      await loadDashboardData(true)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível confirmar a sessão.')
    } finally {
      setBookingActionId(null)
    }
  }

  async function handleRecusarAgendamentoOnline(sessao: Sessao) {
    if (bookingActionId) return
    const ok = window.confirm(
      `Recusar a solicitação de ${formatShortDatePtBr(sessao.data_hora)} às ${formatTimePtBr(sessao.data_hora)}? O horário voltará a ficar livre na página pública.`,
    )
    if (!ok) return
    setBookingActionId(sessao.id)
    setBookingFeedback(null)
    setError(null)
    try {
      const { error: updErr } = await neon
        .from('sessoes')
        .update({ status: 'cancelada' })
        .eq('id', sessao.id)
      if (updErr) throw new Error(updErr.message)
      setBookingFeedback(
        'Solicitação recusada. O horário voltou a ficar disponível na página pública.',
      )
      await loadDashboardData(true)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível recusar a solicitação.')
    } finally {
      setBookingActionId(null)
    }
  }

  const displayName = psicologo?.nome || user?.name || 'Psicólogo(a)'
  const greeting = getGreetingByHour()
  const todayLabel = formatFullDatePtBr()
  const fraseDoDia = useMemo(() => getFraseDoDia(), [])

  if (loading || authLoading || (user && !psicologo) || (!hasLoadedOnce && !error)) {
    return <DashboardSkeleton />
  }

  if (error && !hasLoadedOnce) {
    return (
      <div className="space-y-6">
        <Alert tone="error" title="Erro ao carregar dados do consultório">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span>{error}</span>
            <Button size="sm" variant="outline" onClick={() => void loadDashboardData(false)}>
              <RefreshCw className="h-3.5 w-3.5" />
              Tentar novamente
            </Button>
          </div>
        </Alert>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {error && (
        <Alert tone="error" title="Erro ao carregar dados do consultório">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span>{error}</span>
            <Button size="sm" variant="outline" onClick={() => void loadDashboardData(true)}>
              <RefreshCw className="h-3.5 w-3.5" />
              Tentar novamente
            </Button>
          </div>
        </Alert>
      )}

      {/* Hero Greeting Banner */}
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-blue-950 via-blue-800 to-blue-600 p-6 sm:p-7 text-white shadow-sm">
        <div className="gp-grid-pattern pointer-events-none absolute inset-0 opacity-45" />
        <div className="pointer-events-none absolute -right-16 -top-16 h-56 w-56 rounded-full bg-sky-300/20 blur-3xl" />

        <div className="relative z-10 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-xs font-medium uppercase tracking-wider text-blue-200">
              {todayLabel}
            </p>
            <h2 className="mt-1 font-display text-2xl sm:text-3xl font-bold tracking-tight">
              {greeting}, {displayName}
            </h2>
            <div className="mt-2.5 flex flex-wrap items-center gap-2">
              {psicologo?.crp && (
                <span className="inline-flex items-center rounded-full bg-white/15 px-3 py-1 text-xs font-medium text-blue-50 ring-1 ring-white/20">
                  CRP {psicologo.crp}
                </span>
              )}
              {psicologo?.abordagem && (
                <span className="inline-flex items-center rounded-full bg-white/12 px-3 py-1 text-xs font-medium text-blue-100 ring-1 ring-white/15">
                  {psicologo.abordagem}
                </span>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between sm:justify-end gap-3 sm:gap-4">
            <GimPsiqueLogo
              variant="light"
              size="sm"
              showSubtitle
              className="md:hidden opacity-95"
            />
            <GimPsiqueLogo
              variant="light"
              size="md"
              showSubtitle
              className="hidden md:inline-flex opacity-95"
            />
            <Button
              variant="outline"
              size="sm"
              onClick={() => void loadDashboardData(true)}
              disabled={refreshing}
              className="border-white/25 bg-white/10 text-white hover:bg-white/20 hover:text-white hover:border-white/40"
            >
              <RefreshCw className={cn('h-4 w-4', refreshing && 'animate-spin')} />
              Atualizar
            </Button>
          </div>
        </div>
      </section>

      {/* Card calmo de novidades da versão (aparece 1x por versão apenas no Dashboard) */}
      <NovidadesVersaoCard />

      {/* Aviso discreto quando o relatório do último mês fechado está pronto */}
      {unreadMonthlyReport && (
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between rounded-2xl border border-blue-200/80 bg-blue-50/50 px-4 py-3.5 text-xs sm:text-sm text-slate-700">
          <div className="flex items-start gap-3 min-w-0">
            <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-blue-100 text-blue-700">
              <BarChart3 className="h-4 w-4" />
            </span>
            <div className="space-y-0.5 min-w-0">
              <p className="font-semibold text-slate-900">
                Seu relatório de {unreadMonthlyReport.periodLabel.toLowerCase()} está pronto
              </p>
              <p className="text-xs text-slate-600 leading-snug">
                Resumo calmo do mês que fechou com sessões, faltas, cancelamentos e valores sempre
                separados, visível só para você.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
            <Link to="/relatorio-mensal">
              <Button type="button" size="sm">
                Ver relatório
                <ArrowRight className="h-3.5 w-3.5" />
              </Button>
            </Link>
            <button
              type="button"
              onClick={() => void handleDismissMonthlyReportNotice()}
              aria-label="Dispensar aviso do relatório mensal"
              title="Dispensar aviso"
              className="rounded-lg p-1.5 text-slate-400 hover:bg-blue-100/70 hover:text-slate-700 transition-colors cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      <CadastroProgressoCard
        psicologo={psicologo}
        totalEnderecos={consultorioEnderecos.length}
        totalPacientes={pacientes.length}
        totalSessoes={sessoes.length}
      />

      {/* Card discreto: Frase do dia (psicologia e psicanálise) */}
      <Card className="border-slate-200/80 bg-gradient-to-r from-slate-50/90 via-white to-blue-50/40 shadow-2xs">
        <CardContent className="px-5 py-4 sm:px-6">
          <div className="flex items-start gap-3.5">
            <span
              aria-hidden="true"
              className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-700 ring-1 ring-blue-100"
            >
              <Quote className="h-4 w-4" />
            </span>
            <div className="min-w-0 flex-1 space-y-1">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Frase do dia
              </p>
              <blockquote className="text-sm sm:text-[15px] italic leading-relaxed text-slate-700">
                &ldquo;{fraseDoDia.texto}&rdquo;
              </blockquote>
              <p className="text-xs font-medium text-slate-500">
                <strong className="font-semibold text-slate-700">{fraseDoDia.autor}</strong>
                {fraseDoDia.obra ? <span className="text-slate-400"> • {fraseDoDia.obra}</span> : null}
              </p>
            </div>
          </div>
        </CardContent>
      </Card>

      {bookingFeedback && (
        <Alert tone="success" title="Atualizado">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span>{bookingFeedback}</span>
            <div className="flex items-center gap-2">
              {bookingFeedbackPacienteId && (
                <Link
                  to={`/pacientes/${bookingFeedbackPacienteId}`}
                  className="text-xs font-semibold text-emerald-800 underline hover:text-emerald-950"
                >
                  Abrir prontuário
                </Link>
              )}
              <button
                type="button"
                onClick={() => {
                  setBookingFeedback(null)
                  setBookingFeedbackPacienteId(null)
                }}
                className="text-xs font-medium text-emerald-800/80 hover:text-emerald-950 cursor-pointer"
              >
                Fechar
              </button>
            </div>
          </div>
        </Alert>
      )}

      {/* PÓS SESSÃO: sessões cujo horário passou e continuam Agendada ou Confirmada */}
      {metrics.pastAwaitingRegistration.length > 0 && (
        <Card data-dashboard-post-session="true" className="border-indigo-200 bg-indigo-50/50 shadow-2xs">
          <CardHeader className="border-b border-indigo-200/70 py-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <CardTitle className="flex items-center gap-2 text-base text-indigo-950">
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-indigo-600 text-white">
                  <CalendarClock className="h-4 w-4" />
                </span>
                Sessões aguardando registro ({metrics.pastAwaitingRegistration.length})
              </CardTitle>
              <Link
                to="/agenda"
                className="text-xs font-semibold text-indigo-900 hover:underline inline-flex items-center gap-1"
              >
                Abrir agenda
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </CardHeader>
          <CardContent className="pt-3.5 space-y-2">
            {(showAllPastAwaiting
              ? metrics.pastAwaitingRegistration
              : metrics.pastAwaitingRegistration.slice(0, 5)
            ).map((sessao) => {
              const patient = pacientesById.get(sessao.paciente_id)
              const patientName = patient?.nome ?? 'Paciente'
              const isBusy = postActionBusyId === sessao.id
              return (
                <div
                  key={sessao.id}
                  className="flex flex-col gap-2.5 rounded-xl border border-indigo-200/80 bg-white px-3.5 py-3 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 min-w-0">
                    <span className="text-xs font-bold text-indigo-900 whitespace-nowrap">
                      {formatRelativeSessionDayTime(sessao.data_hora)}
                    </span>
                    <Link
                      to={`/pacientes/${sessao.paciente_id}`}
                      className={cn(
                        'text-sm font-semibold text-slate-900 hover:text-blue-700 break-words',
                        privacyMode && 'text-slate-500 italic select-none',
                      )}
                    >
                      {maskPatientName(privacyMode, patientName)}
                    </Link>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    <Button
                      type="button"
                      size="sm"
                      disabled={isBusy}
                      onClick={() => void handlePostSessionAconteceu(sessao)}
                      className="bg-emerald-600 hover:bg-emerald-700 text-white h-8 px-3 text-xs"
                    >
                      {isBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : 'Aconteceu'}
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={isBusy}
                      onClick={() => void handlePostSessionFaltou(sessao)}
                      className="border-rose-200 text-rose-700 hover:bg-rose-50 h-8 px-3 text-xs"
                    >
                      Faltou
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={isBusy}
                      onClick={() => setRescheduleGuidedSessao(sessao)}
                      className="h-8 px-3 text-xs"
                    >
                      Remarcou
                    </Button>
                  </div>
                </div>
              )
            })}
            {metrics.pastAwaitingRegistration.length > 5 && (
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <span className="text-xs text-indigo-900/80">
                  {showAllPastAwaiting
                    ? `Mostrando todas as ${metrics.pastAwaitingRegistration.length} sessões`
                    : `Mostrando 5 de ${metrics.pastAwaitingRegistration.length} sessões`}
                </span>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => setShowAllPastAwaiting((prev) => !prev)}
                  className="h-8 border-indigo-200 bg-white text-xs text-indigo-900 hover:bg-indigo-50"
                >
                  {showAllPastAwaiting ? (
                    <>
                      <ChevronUp className="h-3.5 w-3.5" />
                      Recolher lista
                    </>
                  ) : (
                    <>
                      <ChevronDown className="h-3.5 w-3.5" />
                      Ver todas as {metrics.pastAwaitingRegistration.length} sessões
                    </>
                  )}
                </Button>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* PRÉ SESSÃO: consultas das próximas 24 horas ainda sem confirmação */}
      {metrics.pendingConfirmation24h.length > 0 && (
        <Card data-dashboard-pre-session="true" className="border-amber-200 bg-amber-50/45 shadow-2xs">
          <CardHeader className="border-b border-amber-200/70 py-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <CardTitle className="flex items-center gap-2 text-base text-amber-950">
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-amber-500 text-white">
                  <Clock className="h-4 w-4" />
                </span>
                Consultas pendentes de confirmação ({metrics.pendingConfirmation24h.length})
              </CardTitle>
              <span className="text-xs font-medium text-amber-900/75">Próximas 24h</span>
            </div>
          </CardHeader>
          <CardContent className="pt-3.5 space-y-2">
            {metrics.pendingConfirmation24h.map((sessao) => {
              const patient = pacientesById.get(sessao.paciente_id)
              const patientName = patient?.nome ?? 'Paciente'
              const confirmUrl = buildSessionConfirmUrl(sessao.confirmacao_token)
              const clinicAddr = resolveSessionClinicAddress(sessao, consultorioEnderecos)
              const whatsUrl = privacyMode
                ? null
                : buildWhatsAppUrl(
                    patient?.whatsapp || patient?.telefone,
                    formatWhatsAppReminderMessage({
                      template: psicologo?.mensagem_whatsapp_padrao,
                      patientName,
                      dataHoraIso: sessao.data_hora,
                      confirmUrl,
                      localNome: clinicAddr?.localNome,
                      localEndereco: clinicAddr?.localEndereco,
                    }),
                  )

              return (
                <div
                  key={sessao.id}
                  className="flex flex-col gap-2.5 rounded-xl border border-amber-200/80 bg-white px-3.5 py-3 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 min-w-0">
                    <span className="text-xs font-bold text-amber-900 whitespace-nowrap">
                      {formatRelativeSessionDayTime(sessao.data_hora)}
                    </span>
                    <Link
                      to={`/pacientes/${sessao.paciente_id}`}
                      className={cn(
                        'text-sm font-semibold text-slate-900 hover:text-blue-700 break-words',
                        privacyMode && 'text-slate-500 italic select-none',
                      )}
                    >
                      {maskPatientName(privacyMode, patientName)}
                    </Link>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => void handleCopyConfirmLink(sessao)}
                      className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-blue-700 hover:bg-blue-50 cursor-pointer"
                    >
                      {copiedConfirmId === sessao.id ? (
                        <>
                          <Check className="h-3.5 w-3.5 text-emerald-600" />
                          Link copiado
                        </>
                      ) : (
                        <>
                          <Link2 className="h-3.5 w-3.5" />
                          Copiar link
                        </>
                      )}
                    </button>
                    {whatsUrl ? (
                      <a
                        href={whatsUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 transition-colors"
                      >
                        <WhatsAppLogo variant="color" className="h-3.5 w-3.5" />
                        Lembrar no WhatsApp
                      </a>
                    ) : (
                      !privacyMode && (
                        <span className="inline-flex flex-wrap items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] text-slate-600">
                          Falta cadastrar WhatsApp para lembrar por lá.{' '}
                          <Link
                            to={`/pacientes/${sessao.paciente_id}?tab=dados`}
                            className="font-semibold text-blue-700 hover:underline"
                          >
                            Cadastrar
                          </Link>
                        </span>
                      )
                    )}
                  </div>
                </div>
              )
            })}
          </CardContent>
        </Card>
      )}

      {/* Notificação de solicitações de Agendamento Online */}
      {metrics.pendingOnlineBookings.length > 0 && (
        <Card className="border-amber-300 bg-amber-50/60 shadow-xs">
          <CardHeader className="border-b border-amber-200/80 pb-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <CardTitle className="flex items-center gap-2 text-base sm:text-lg text-amber-950">
                <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-amber-500 text-white">
                  <Bell className="h-4 w-4" />
                </span>
                Novos agendamentos online aguardando confirmação (
                {metrics.pendingOnlineBookings.length})
              </CardTitle>
              <Link
                to="/agenda"
                className="text-xs font-semibold text-amber-900 hover:underline inline-flex items-center gap-1"
              >
                Ver na agenda
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
            <CardDescription className="text-amber-900/80">
              Confirme para transformar em sessão normal na sua agenda ou recuse para liberar o
              horário novamente na página pública.
            </CardDescription>
          </CardHeader>
          <CardContent className="pt-4 space-y-2.5">
            {metrics.pendingOnlineBookings.map((sessao) => {
              const patient = pacientesById.get(sessao.paciente_id)
              const patientName = patient?.nome ?? 'Paciente'
              const isBusy = bookingActionId === sessao.id
              const whatsUrl = privacyMode
                ? null
                : buildWhatsAppUrl(
                    patient?.whatsapp || patient?.telefone,
                    `Olá ${patientName.split(/\s+/)[0] || ''}! Recebi sua solicitação de agendamento para ${formatShortDatePtBr(sessao.data_hora)} às ${formatTimePtBr(sessao.data_hora)}.`,
                  )

              return (
                <div
                  key={sessao.id}
                  className="flex flex-col gap-3 rounded-2xl border border-amber-200/90 bg-white p-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <Link
                        to={`/pacientes/${sessao.paciente_id}`}
                        className={cn(
                          'font-display text-sm sm:text-base font-bold text-slate-900 hover:text-blue-700 truncate',
                          privacyMode && 'text-slate-500 italic select-none',
                        )}
                      >
                        {maskPatientName(privacyMode, patientName)}
                      </Link>
                      <Badge tone="amber">Aguardando confirmação</Badge>
                      {patient?.origem_agendamento_online && (
                        <Badge tone="blue">Agendamento online</Badge>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600">
                      <span className="inline-flex items-center gap-1 font-semibold text-slate-800">
                        <Clock className="h-3.5 w-3.5 text-amber-600" />
                        {formatShortDatePtBr(sessao.data_hora)} às{' '}
                        {formatTimePtBr(sessao.data_hora)} ({sessao.duracao_minutos} min)
                      </span>
                      <span>
                        • {sessao.modalidade === 'online' ? 'Online' : 'Presencial'}
                      </span>
                      {!privacyMode && (patient?.whatsapp || patient?.telefone) && (
                        <span>• WhatsApp: {patient.whatsapp || patient.telefone}</span>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {whatsUrl && (
                      <a
                        href={whatsUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 transition-colors"
                      >
                        <WhatsAppLogo variant="color" className="h-3.5 w-3.5" />
                        WhatsApp
                      </a>
                    )}
                    <Button
                      type="button"
                      size="sm"
                      disabled={Boolean(bookingActionId)}
                      onClick={() => void handleConfirmarAgendamentoOnline(sessao)}
                      className="bg-emerald-600 hover:bg-emerald-700 text-white"
                    >
                      {isBusy ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Check className="h-3.5 w-3.5" />
                      )}
                      Confirmar
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={Boolean(bookingActionId)}
                      onClick={() => void handleRecusarAgendamentoOnline(sessao)}
                      className="border-rose-200 text-rose-700 hover:bg-rose-50"
                    >
                      <X className="h-3.5 w-3.5" />
                      Recusar
                    </Button>
                  </div>
                </div>
              )
            })}
          </CardContent>
        </Card>
      )}

      {/* Aviso de pacientes que pediram remarcação pelo link de 1 clique */}
      {metrics.rescheduleRequestedSessions.length > 0 && (
        <Card className="border-rose-300 bg-rose-50/60 shadow-xs">
          <CardHeader className="border-b border-rose-200/80 pb-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <CardTitle className="flex items-center gap-2 text-base sm:text-lg text-rose-950">
                <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-rose-600 text-white">
                  <CalendarClock className="h-4 w-4" />
                </span>
                Pacientes que pediram remarcação ({metrics.rescheduleRequestedSessions.length})
              </CardTitle>
              <Link
                to="/agenda"
                className="text-xs font-semibold text-rose-900 hover:underline inline-flex items-center gap-1"
              >
                Abrir na agenda
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
            <CardDescription className="text-rose-900/80">
              O horário original continua reservado até você combinar uma nova data e atualizar na
              agenda.
            </CardDescription>
          </CardHeader>
          <CardContent className="pt-4 space-y-2.5">
            {metrics.rescheduleRequestedSessions.map((sessao) => {
              const patient = pacientesById.get(sessao.paciente_id)
              const patientName = patient?.nome ?? 'Paciente'
              const whatsUrl = privacyMode
                ? null
                : buildWhatsAppUrl(
                    patient?.whatsapp || patient?.telefone,
                    `Olá, ${patientName.split(/\s+/)[0] || ''}! Vi que você pediu para remarcar a sessão de ${formatShortDatePtBr(sessao.data_hora)} às ${formatTimePtBr(sessao.data_hora)}. Qual horário fica melhor para você?`,
                  )

              return (
                <div
                  key={sessao.id}
                  className="flex flex-col gap-3 rounded-2xl border border-rose-200/90 bg-white p-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <Link
                        to={`/pacientes/${sessao.paciente_id}`}
                        className={cn(
                          'font-display text-sm sm:text-base font-bold text-slate-900 hover:text-blue-700 truncate',
                          privacyMode && 'text-slate-500 italic select-none',
                        )}
                      >
                        {maskPatientName(privacyMode, patientName)}
                      </Link>
                      <Badge tone="rose">Paciente pediu remarcação</Badge>
                    </div>
                    <p className="text-xs text-slate-600">
                      Horário original reservado:{' '}
                      <strong className="text-slate-800">
                        {formatShortDatePtBr(sessao.data_hora)} às {formatTimePtBr(sessao.data_hora)}
                      </strong>
                      {sessao.confirmacao_paciente_em
                        ? ` • Pedido em ${formatShortDatePtBr(sessao.confirmacao_paciente_em)} às ${formatTimePtBr(sessao.confirmacao_paciente_em)}`
                        : ''}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {whatsUrl ? (
                      <a
                        href={whatsUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 transition-colors"
                      >
                        <WhatsAppLogo variant="color" className="h-3.5 w-3.5" />
                        Combinar no WhatsApp
                      </a>
                    ) : (
                      !privacyMode && (
                        <span className="inline-flex flex-wrap items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px] text-slate-600">
                          Falta cadastrar WhatsApp para combinar por lá.{' '}
                          <Link
                            to={`/pacientes/${sessao.paciente_id}?tab=dados`}
                            className="font-semibold text-blue-700 hover:underline"
                          >
                            Cadastrar
                          </Link>
                        </span>
                      )
                    )}
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => setRescheduleGuidedSessao(sessao)}
                    >
                      Remarcar horário
                    </Button>
                  </div>
                </div>
              )
            })}
          </CardContent>
        </Card>
      )}

      {/* Alerta inteligente: horários livres com pessoas na Lista de Espera */}
      <ListaEsperaAlertsPanel
        sessoes={sessoes}
        waitlist={waitlist}
        pacientes={pacientes}
        psicologo={psicologo}
        privacyMode={privacyMode}
        onUpdated={() => loadDashboardData(true)}
        showManageLink
      />

      {/* Lista de pagamentos pendentes para cobrar (Cobrança Gentil) */}
      <CobrancaGentilPanel
        sessoes={sessoes}
        pacientesById={pacientesById}
        psicologo={psicologo}
        privacyMode={privacyMode}
        onUpdated={() => loadDashboardData(true)}
        maxItems={5}
      />

      {/* 4 Executive KPI Cards (limpos por padrão, sem vazar valores) */}
      <section className="space-y-3">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <Card className="transition-shadow hover:shadow-md overflow-hidden">
            <CardContent className="p-5 min-w-0">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Pacientes Ativos
                  </p>
                  <p className="mt-2 font-display text-2xl sm:text-3xl font-bold tabular-nums text-slate-900">
                    {metrics.activePatientsCount}
                  </p>
                </div>
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-blue-50 text-blue-700 ring-1 ring-blue-100">
                  <Users className="h-5 w-5" />
                </div>
              </div>
              {showDashboardDetails && (
                <p className="mt-2.5 text-xs text-slate-500">
                  {metrics.totalPatientsCount} cadastrados no total
                </p>
              )}
            </CardContent>
          </Card>

          <Card className="transition-shadow hover:shadow-md overflow-hidden">
            <CardContent className="p-5 min-w-0">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Sessões da Semana
                  </p>
                  <p className="mt-2 font-display text-2xl sm:text-3xl font-bold tabular-nums text-slate-900">
                    {metrics.weekSessionsCount}
                  </p>
                </div>
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-sky-50 text-sky-700 ring-1 ring-sky-100">
                  <CalendarCheck2 className="h-5 w-5" />
                </div>
              </div>
              {showDashboardDetails && (
                <div className="mt-2.5 space-y-1">
                  <p className="text-xs text-slate-500 leading-relaxed">
                    <span className="font-medium text-slate-600">{metrics.weekRangeLabel}</span>
                    {' · '}
                    <span className="font-semibold text-emerald-700">
                      {metrics.weekRealized} realizadas
                    </span>
                    {metrics.weekConfirmed > 0 && (
                      <>
                        {' · '}
                        <span className="font-semibold text-sky-700">
                          {metrics.weekConfirmed} confirmadas
                        </span>
                      </>
                    )}
                    {' · '}
                    <span className="font-semibold text-blue-700">
                      {metrics.weekScheduled} agendadas
                    </span>
                    {metrics.weekAbsences > 0 && (
                      <>
                        {' · '}
                        <span className="font-semibold text-rose-700">
                          {metrics.weekAbsences} faltas
                        </span>
                      </>
                    )}
                  </p>
                  {metrics.nextUpcomingSession && (
                    <p className="text-[11px] font-medium text-blue-700">
                      Próxima: {formatShortDatePtBr(metrics.nextUpcomingSession.data_hora).slice(0, 5)} às{' '}
                      {formatTimePtBr(metrics.nextUpcomingSession.data_hora)}
                    </p>
                  )}
                </div>
              )}
            </CardContent>
          </Card>

          <Card className="transition-shadow hover:shadow-md overflow-hidden">
            <CardContent className="p-5 min-w-0">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Recebido no Mês
                  </p>
                  <p
                    className={cn(
                      'mt-2 font-display text-xl sm:text-2xl font-bold tabular-nums leading-tight break-words text-slate-900',
                      privacyMode && 'text-slate-400 select-none',
                    )}
                  >
                    {maskCurrency(privacyMode, metrics.receivedMonth)}
                  </p>
                </div>
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-700 ring-1 ring-emerald-100">
                  <Wallet className="h-5 w-5" />
                </div>
              </div>
              {showDashboardDetails && (
                <div className="mt-2.5 space-y-0.5 text-xs text-slate-500">
                  <p>
                    A receber:{' '}
                    <span
                      className={cn(
                        'font-semibold text-amber-700 tabular-nums',
                        privacyMode && 'text-slate-400 select-none',
                      )}
                    >
                      {maskCurrency(privacyMode, metrics.pendingMonth)}
                    </span>
                  </p>
                  {metrics.forecastFutureMonth > 0 && (
                    <p className="text-[11px]">
                      Previsão:{' '}
                      <span
                        className={cn(
                          'font-semibold text-blue-700 tabular-nums',
                          privacyMode && 'text-slate-400 select-none',
                        )}
                      >
                        {maskCurrency(privacyMode, metrics.forecastFutureMonth)}
                      </span>
                    </p>
                  )}
                </div>
              )}
            </CardContent>
          </Card>

          <Card className="transition-shadow hover:shadow-md overflow-hidden">
            <CardContent className="p-5 min-w-0">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Sem Retorno
                  </p>
                  <p className="mt-2 font-display text-2xl sm:text-3xl font-bold tabular-nums text-slate-900">
                    {metrics.noReturnPatients.length}
                  </p>
                </div>
                <div
                  className={cn(
                    'flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl ring-1',
                    metrics.noReturnPatients.length > 0
                      ? 'bg-amber-50 text-amber-700 ring-amber-200/80'
                      : 'bg-blue-50 text-blue-700 ring-blue-100',
                  )}
                >
                  <AlertTriangle className="h-5 w-5" />
                </div>
              </div>
              {showDashboardDetails && (
                <p className="mt-2.5 text-xs text-slate-500">Mais de 21 dias sem consulta</p>
              )}
            </CardContent>
          </Card>
        </div>

        <div className="flex justify-start">
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={() => void setPref('dashboard_detalhes_abertos', !showDashboardDetails)}
            className="text-xs text-slate-600"
          >
            {showDashboardDetails ? (
              <>
                <ChevronUp className="h-3.5 w-3.5" />
                Ocultar detalhes dos cartões
              </>
            ) : (
              <>
                <ChevronDown className="h-3.5 w-3.5" />
                Ver detalhes dos cartões
              </>
            )}
          </Button>
        </div>
      </section>

      {/* Agenda de Hoje + Pacientes sem Retorno */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Agenda de Hoje */}
        <Card className="lg:col-span-2">
          <CardHeader className="flex flex-row items-center justify-between gap-4 border-b border-slate-100 pb-4">
            <div>
              <CardTitle className="flex items-center gap-2 text-base sm:text-lg">
                <CalendarClock className="h-5 w-5 text-blue-700" />
                Agenda de Hoje
              </CardTitle>
              <CardDescription>
                {metrics.todaySessions.length > 0
                  ? `${metrics.todaySessions.length} atendimento(s) programado(s) para hoje`
                  : 'Nenhum atendimento agendado para hoje'}
              </CardDescription>
            </div>
            <Link to="/agenda">
              <Button variant="ghost" size="sm" className="text-blue-700 hover:text-blue-800">
                Ver agenda
                <ArrowRight className="h-4 w-4" />
              </Button>
            </Link>
          </CardHeader>

          <CardContent className="pt-5">
            {metrics.todaySessions.length === 0 ? (
              <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-200 bg-slate-50/60 px-6 py-10 text-center">
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-50 text-blue-700">
                  <CalendarClock className="h-6 w-6" />
                </div>
                <p className="mt-3 text-sm font-semibold text-slate-800">
                  Sua agenda de hoje está livre
                </p>
                <p className="mt-1 max-w-sm text-xs text-slate-500">
                  Agende uma nova sessão ou cadastre um paciente para acompanhar seus atendimentos
                  aqui em tempo real.
                </p>
                <div className="mt-4 flex flex-wrap justify-center gap-2">
                  <Link to="/agenda?nova=1">
                    <Button size="sm">Agendar Sessão</Button>
                  </Link>
                  <Link to="/pacientes/novo">
                    <Button size="sm" variant="outline">
                      Cadastrar Paciente
                    </Button>
                  </Link>
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                {metrics.todaySessions.map((sessao) => {
                  const patient = pacientesById.get(sessao.paciente_id)
                  const patientName = patient?.nome ?? 'Paciente'
                  const timeStr = formatTimePtBr(sessao.data_hora)
                  const badgeInfo = statusConfig[sessao.status]
                  const awaitingPost = isPastSessionAwaitingRegistration(sessao)
                  const allowConfirm = isSessionConfirmationLinkAllowed(sessao)
                  const confirmUrl = buildSessionConfirmUrl(sessao.confirmacao_token)
                  const clinicAddr = resolveSessionClinicAddress(sessao, consultorioEnderecos)
                  const whatsUrl =
                    !privacyMode && allowConfirm
                      ? buildWhatsAppUrl(
                          patient?.whatsapp || patient?.telefone,
                          formatWhatsAppReminderMessage({
                            template: psicologo?.mensagem_whatsapp_padrao,
                            patientName,
                            dataHoraIso: sessao.data_hora,
                            confirmUrl,
                            localNome: clinicAddr?.localNome,
                            localEndereco: clinicAddr?.localEndereco,
                          }),
                        )
                      : null

                  return (
                    <div
                      key={sessao.id}
                      className="flex flex-col gap-3 rounded-2xl border border-slate-200/80 bg-slate-50/40 p-3.5 transition-all hover:border-blue-200 hover:bg-blue-50/30 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="flex flex-col items-center justify-center rounded-xl bg-blue-700 px-3 py-2 text-white min-w-[64px] shrink-0">
                          <span className="font-display text-sm font-bold leading-none">
                            {timeStr}
                          </span>
                          <span className="mt-1 flex items-center gap-0.5 text-[10px] text-blue-100">
                            <Clock className="h-2.5 w-2.5" />
                            {sessao.duracao_minutos}m
                          </span>
                        </div>

                        <div className="min-w-0">
                          <Link
                            to={`/pacientes/${sessao.paciente_id}`}
                            className={cn(
                              'block font-semibold text-slate-900 hover:text-blue-700 transition-colors break-words',
                              privacyMode && 'text-slate-500 italic select-none',
                            )}
                          >
                            {maskPatientName(privacyMode, patientName)}
                          </Link>
                          <div className="mt-1 flex flex-wrap items-center gap-2">
                            {awaitingPost ? (
                              <Badge tone="amber">Aguardando registro</Badge>
                            ) : (
                              <Badge tone={badgeInfo.tone}>{badgeInfo.label}</Badge>
                            )}
                            <span className="inline-flex items-center gap-1 text-xs text-slate-500">
                              {sessao.modalidade === 'online' ? (
                                <>
                                  <Video className="h-3.5 w-3.5 text-blue-600" />
                                  Online
                                </>
                              ) : (
                                <>
                                  <MapPin className="h-3.5 w-3.5 text-slate-500" />
                                  Presencial
                                </>
                              )}
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        {sessao.modalidade === 'online' && sessao.link_teleconsulta && (
                          <a
                            href={sessao.link_teleconsulta}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-medium text-blue-800 hover:bg-blue-100 transition-colors"
                          >
                            <ExternalLink className="h-3.5 w-3.5" />
                            Sala
                          </a>
                        )}
                        {whatsUrl ? (
                          <a
                            href={whatsUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-medium text-emerald-800 hover:bg-emerald-100 transition-colors"
                          >
                            <WhatsAppLogo variant="color" className="h-3.5 w-3.5" />
                            WhatsApp
                          </a>
                        ) : (
                          allowConfirm &&
                          !privacyMode && (
                            <Link
                              to={`/pacientes/${sessao.paciente_id}?tab=dados`}
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px] font-medium text-slate-600 hover:border-blue-200 hover:bg-blue-50 hover:text-blue-700"
                            >
                              Sem WhatsApp · Cadastrar
                            </Link>
                          )
                        )}
                        <Link to={`/pacientes/${sessao.paciente_id}`}>
                          <Button size="sm" variant="outline">
                            Prontuário
                          </Button>
                        </Link>
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Pacientes sem Retorno */}
        <Card>
          <CardHeader className="border-b border-slate-100 pb-4">
            <CardTitle className="flex items-center gap-2 text-base sm:text-lg">
              <UserCheck className="h-5 w-5 text-blue-700" />
              Atenção Clínica
            </CardTitle>
            <CardDescription>Pacientes ativos há mais de 21 dias sem retorno</CardDescription>
          </CardHeader>

          <CardContent className="pt-5">
            {metrics.noReturnPatients.length === 0 ? (
              <div className="flex flex-col items-center justify-center rounded-2xl border border-emerald-100 bg-emerald-50/50 px-5 py-10 text-center">
                <CheckCircle2 className="h-9 w-9 text-emerald-600" />
                <p className="mt-3 text-sm font-semibold text-emerald-950">
                  Nenhum paciente sem retorno no momento
                </p>
                <p className="mt-1 text-xs text-emerald-800/80">
                  Todos os pacientes ativos com histórico recente estão com acompanhamento em dia.
                </p>
              </div>
            ) : (
              <ul className="space-y-2.5">
                {metrics.noReturnPatients.slice(0, 6).map(({ paciente, ultimaSessaoIso, diasSemSessao }) => (
                  <li key={paciente.id}>
                    <Link
                      to={`/pacientes/${paciente.id}`}
                      className="group flex items-center justify-between gap-3 rounded-xl border border-slate-200/80 bg-white p-3 transition-all hover:border-blue-300 hover:bg-blue-50/50"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-xs font-bold text-blue-800">
                          {maskInitials(privacyMode, paciente.nome)}
                        </div>
                        <div className="min-w-0">
                          <p
                            className={cn(
                              'truncate text-sm font-semibold text-slate-900 group-hover:text-blue-800',
                              privacyMode && 'text-slate-500 italic select-none',
                            )}
                          >
                            {maskPatientName(privacyMode, paciente.nome)}
                          </p>
                          <p className="text-xs text-slate-500">
                            Última sessão: {formatShortDatePtBr(ultimaSessaoIso)}
                          </p>
                        </div>
                      </div>
                      <Badge tone="amber" className="shrink-0">
                        {diasSemSessao}d
                      </Badge>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </section>

      {/* Gráfico de Evolução Mensal (compacto se sem dados; expandir/encolher salvo por psicólogo) */}
      {(() => {
        const hasChartData = metrics.monthlySeries.some(
          (item) => item.sessoes > 0 || item.receita > 0,
        )
        return (
          <Card>
            <CardHeader className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between">
              <CardTitle className="flex items-center gap-2 text-base sm:text-lg">
                <TrendingUp className="h-5 w-5 text-blue-700" />
                Evolução Mensal (6 meses)
              </CardTitle>

              <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
                {hasChartData && showDashboardChart && (
                  <div className="inline-flex rounded-xl bg-slate-100 p-1">
                    <button
                      type="button"
                      onClick={() => setChartMetric('sessoes')}
                      className={cn(
                        'rounded-lg px-3 py-1 text-xs font-semibold transition-all cursor-pointer',
                        chartMetric === 'sessoes'
                          ? 'bg-white text-blue-800 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900',
                      )}
                    >
                      Sessões
                    </button>
                    <button
                      type="button"
                      onClick={() => setChartMetric('receita')}
                      className={cn(
                        'rounded-lg px-3 py-1 text-xs font-semibold transition-all cursor-pointer',
                        chartMetric === 'receita'
                          ? 'bg-white text-blue-800 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900',
                      )}
                    >
                      Receita
                    </button>
                  </div>
                )}
                {hasChartData && (
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() => void setPref('dashboard_grafico_aberto', !showDashboardChart)}
                    className="text-xs text-slate-600"
                  >
                    {showDashboardChart ? (
                      <>
                        <ChevronUp className="h-4 w-4" />
                        Encolher
                      </>
                    ) : (
                      <>
                        <ChevronDown className="h-4 w-4" />
                        Expandir
                      </>
                    )}
                  </Button>
                )}
              </div>
            </CardHeader>

            {!hasChartData ? (
              <CardContent className="pt-0 pb-4">
                <p className="text-xs text-slate-500">
                  Sem sessões realizadas ou receitas registradas nos últimos 6 meses.
                </p>
              </CardContent>
            ) : showDashboardChart ? (
              <CardContent className="border-t border-slate-100 pt-5">
                {chartMetric === 'receita' && privacyMode ? (
                  <p className="py-4 text-xs text-slate-500 select-none">
                    Valores ocultos no Modo Privacidade.
                  </p>
                ) : (
                  <div className="h-64 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart
                        data={metrics.monthlySeries}
                        margin={{ top: 10, right: 16, left: 0, bottom: 0 }}
                      >
                        <defs>
                          <linearGradient id="gpBlueArea" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor={chartFill} stopOpacity={0.28} />
                            <stop offset="95%" stopColor={chartFill} stopOpacity={0.02} />
                          </linearGradient>
                        </defs>
                        <CartesianGrid
                          strokeDasharray="3 3"
                          vertical={false}
                          stroke={isDark ? '#243249' : '#E2E8F0'}
                        />
                        <XAxis
                          dataKey="mes"
                          axisLine={false}
                          tickLine={false}
                          tick={{ fill: isDark ? '#94A3B8' : '#64748B', fontSize: 12 }}
                        />
                        <YAxis
                          allowDecimals={false}
                          axisLine={false}
                          tickLine={false}
                          tick={{ fill: isDark ? '#94A3B8' : '#64748B', fontSize: 12 }}
                          width={chartMetric === 'receita' ? 76 : 36}
                          tickFormatter={(val: number) =>
                            chartMetric === 'receita' ? `R$ ${val}` : String(val)
                          }
                        />
                        <Tooltip
                          contentStyle={{
                            borderRadius: '12px',
                            border: `1px solid ${isDark ? '#334155' : palette.softRing}`,
                            backgroundColor: isDark ? '#0f172a' : '#ffffff',
                            color: isDark ? '#f1f5f9' : '#0f172a',
                            boxShadow: '0 8px 24px -8px rgba(15, 23, 42, 0.2)',
                            fontSize: '13px',
                          }}
                          formatter={(value) => {
                            const num = Number(value ?? 0)
                            return chartMetric === 'receita'
                              ? [formatCurrency(num), 'Receita recebida']
                              : [`${num} sessão(ões)`, 'Atendimentos']
                          }}
                        />
                        <Area
                          type="monotone"
                          dataKey={chartMetric}
                          stroke={chartStroke}
                          strokeWidth={2.5}
                          fill="url(#gpBlueArea)"
                          activeDot={{
                            r: 5,
                            fill: chartStroke,
                            stroke: isDark ? '#0f172a' : '#FFFFFF',
                            strokeWidth: 2,
                          }}
                        />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </CardContent>
            ) : null}
          </Card>
        )
      })()}

      {/* Modal de remarcação guiada em 1 toque */}
      <RemarcarSessaoModal
        open={Boolean(rescheduleGuidedSessao)}
        sessao={rescheduleGuidedSessao}
        paciente={
          rescheduleGuidedSessao
            ? (pacientesById.get(rescheduleGuidedSessao.paciente_id) ?? null)
            : null
        }
        sessoesExistentes={sessoes}
        onClose={() => setRescheduleGuidedSessao(null)}
        onRescheduled={({ originalSessaoId, newSessao, paymentTransferred }) => {
          setSessoes((prev) => [
            ...prev.map((s) =>
              s.id === originalSessaoId
                ? {
                    ...s,
                    status: 'remarcada' as const,
                    cobrar_falta: false,
                    confirmacao_paciente_status: null,
                    ...(paymentTransferred
                      ? { status_pagamento: 'isento' as const, valor_recebido: 0 }
                      : {}),
                  }
                : s,
            ),
            newSessao,
          ])
          const pacName = pacientesById.get(newSessao.paciente_id)?.nome ?? 'Paciente'
          setBookingFeedback(
            `Sessão de ${maskPatientName(privacyMode, pacName)} remarcada para ${formatShortDatePtBr(newSessao.data_hora)} às ${formatTimePtBr(newSessao.data_hora)}.`,
          )
          setBookingFeedbackPacienteId(null)
        }}
      />

      {/* Modal de sessão reutilizado caso precise escolher destino do valor de sessão já paga */}
      <SessaoModal
        open={Boolean(paidEditModalSessao)}
        onClose={() => setPaidEditModalSessao(null)}
        onSaved={() => {
          setPaidEditModalSessao(null)
          void loadDashboardData(true)
        }}
        pacientes={pacientes}
        sessaoInicial={paidEditModalSessao}
        allowRecurrence={false}
        context="agenda"
      />
    </div>
  )
}
