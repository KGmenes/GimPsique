import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import {
  AlertTriangle,
  Building2,
  CalendarClock,
  CalendarDays,
  CalendarPlus,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  ExternalLink,
  Link2,
  Loader2,
  Mail,
  MapPin,
  RefreshCw,
  Users,
  Video,
} from 'lucide-react'
import { AgendaEquipePanel } from '@/components/agenda/AgendaEquipePanel'
import { ListaEsperaAlertsPanel } from '@/components/agenda/ListaEsperaAlertsPanel'
import { ListaEsperaManagerSection } from '@/components/agenda/ListaEsperaManagerSection'
import { WhatsAppLogo } from '@/components/brand/SocialIcons'
import { SessaoModal } from '@/components/sessao/SessaoModal'
import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Badge, Card, CardContent } from '@/components/ui/card'
import { useAuth } from '@/contexts/AuthContext'
import { usePrivacy } from '@/contexts/PrivacyContext'
import { registrarAuditoriaFinanceira } from '@/lib/auditoriaFinanceira'
import {
  consultarStatusServicoEmail,
  copySessionConfirmationLink,
  getCachedEmailServiceStatus,
  getSessionReminderBadgeInfo,
} from '@/lib/lembreteEmail'
import { neon } from '@/lib/neon'
import {
  buildSessionConfirmUrl,
  formatWhatsAppReminderMessage,
  getAttendanceSchedule,
  isDateTimeWithinAttendanceSchedule,
  isDateWithinAttendanceDays,
  resolveSessionClinicAddress,
} from '@/lib/personalizacao'
import { maskPatientName } from '@/lib/privacy'
import {
  getSessionReceivedAmount,
  isAbsenceStatus,
  isNonBillableStatus,
} from '@/lib/sessionBilling'
import {
  buildWhatsAppUrl,
  cn,
  formatCurrency,
  formatShortDatePtBr,
  formatTimePtBr,
} from '@/lib/utils'
import {
  SESSAO_STATUS_OPTIONS,
  type ConsultorioEndereco,
  type ListaEsperaItem,
  type Paciente,
  type Sessao,
  type SessaoStatus,
  type TratamentoCancelamento,
} from '@/types/database'

type ViewMode = 'semana' | 'dia'

const statusStyles: Record<
  SessaoStatus,
  { label: string; cardClass: string; tone: 'blue' | 'emerald' | 'rose' | 'amber' | 'slate' }
> = {
  aguardando_confirmacao: {
    label: 'Aguardando confirmação',
    cardClass: 'border-l-4 border-l-amber-500 bg-amber-50/70 border-amber-200',
    tone: 'amber',
  },
  agendada: {
    label: 'Agendada',
    cardClass: 'border-l-4 border-l-blue-600 bg-blue-50/40 border-blue-100',
    tone: 'blue',
  },
  confirmada: {
    label: 'Confirmada',
    cardClass: 'border-l-4 border-l-sky-600 bg-sky-50/50 border-sky-200',
    tone: 'blue',
  },
  realizada: {
    label: 'Realizada',
    cardClass: 'border-l-4 border-l-emerald-600 bg-emerald-50/40 border-emerald-100',
    tone: 'emerald',
  },
  falta: {
    label: 'Falta',
    cardClass: 'border-l-4 border-l-rose-500 bg-rose-50/40 border-rose-100',
    tone: 'rose',
  },
  falta_justificada: {
    label: 'Falta justificada',
    cardClass: 'border-l-4 border-l-amber-500 bg-amber-50/40 border-amber-100',
    tone: 'amber',
  },
  remarcada: {
    label: 'Remarcada',
    cardClass: 'border-l-4 border-l-slate-400 bg-slate-50 border-slate-200',
    tone: 'slate',
  },
  cancelada: {
    label: 'Cancelada',
    cardClass: 'border-l-4 border-l-slate-300 bg-slate-50/70 border-slate-200 opacity-75',
    tone: 'slate',
  },
}

function getStartOfWeek(date: Date): Date {
  const d = new Date(date)
  const day = d.getDay()
  const diff = day === 0 ? -6 : 1 - day
  d.setDate(d.getDate() + diff)
  d.setHours(0, 0, 0, 0)
  return d
}

function isSameDate(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  )
}

export function AgendaPage() {
  const { psicologo } = useAuth()
  const { privacyMode } = usePrivacy()
  const [searchParams, setSearchParams] = useSearchParams()

  const [activeTab, setActiveTab] = useState<'agenda' | 'espera' | 'equipe'>(() =>
    searchParams.get('aba') === 'espera'
      ? 'espera'
      : searchParams.get('aba') === 'equipe'
        ? 'equipe'
        : 'agenda',
  )
  const [viewMode, setViewMode] = useState<ViewMode>('semana')
  const [cursorDate, setCursorDate] = useState<Date>(() => new Date())
  const [pacientes, setPacientes] = useState<Paciente[]>([])
  const [sessoes, setSessoes] = useState<Sessao[]>([])
  const [waitlist, setWaitlist] = useState<ListaEsperaItem[]>([])
  const [consultorioEnderecos, setConsultorioEnderecos] = useState<ConsultorioEndereco[]>([])
  const [loading, setLoading] = useState(true)
  const [hasLoadedOnce, setHasLoadedOnce] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [pendingPaidCancel, setPendingPaidCancel] = useState<{
    sessao: Sessao
    newStatus: SessaoStatus
    paidAmount: number
  } | null>(null)
  const [savingPaidCancel, setSavingPaidCancel] = useState(false)

  // Modal
  const [modalOpen, setModalOpen] = useState(false)
  const [editingSessao, setEditingSessao] = useState<Sessao | null>(null)
  const [defaultModalDate, setDefaultModalDate] = useState<string | undefined>(undefined)
  const [copiedConfirmSessaoId, setCopiedConfirmSessaoId] = useState<string | null>(null)
  const [emailServiceConfigured, setEmailServiceConfigured] = useState<boolean | null>(() =>
    getCachedEmailServiceStatus(),
  )

  useEffect(() => {
    let active = true
    void consultarStatusServicoEmail().then((configured) => {
      if (active) setEmailServiceConfigured(configured)
    })
    return () => {
      active = false
    }
  }, [psicologo?.id])

  useEffect(() => {
    if (searchParams.get('aba') === 'espera') {
      setActiveTab('espera')
    }
  }, [searchParams])

  useEffect(() => {
    if (loading) return
    if (searchParams.get('nova') === '1') {
      if (pacientes.length > 0) {
        setEditingSessao(null)
        setDefaultModalDate(undefined)
        setModalOpen(true)
      }
      searchParams.delete('nova')
      setSearchParams(searchParams, { replace: true })
    }
  }, [loading, pacientes.length, searchParams, setSearchParams])

  const loadAgenda = useCallback(async () => {
    setLoading(true)
    setError(null)

    try {
      const [pacRes, sesRes, waitlistRes, enderecosRes] = await Promise.all([
        neon.from('pacientes').select('*').order('nome', { ascending: true }),
        neon.from('sessoes').select('*').order('data_hora', { ascending: true }),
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

      if (pacRes.error) throw new Error(pacRes.error.message)
      if (sesRes.error) throw new Error(sesRes.error.message)

      setPacientes((pacRes.data as Paciente[] | null) ?? [])
      setSessoes((sesRes.data as Sessao[] | null) ?? [])
      setWaitlist((waitlistRes.data as ListaEsperaItem[] | null) ?? [])
      setConsultorioEnderecos((enderecosRes.data as ConsultorioEndereco[] | null) ?? [])
      setHasLoadedOnce(true)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao carregar a agenda.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadAgenda()
  }, [loadAgenda])

  const pacientesById = useMemo(() => {
    const map = new Map<string, Paciente>()
    for (const p of pacientes) map.set(p.id, p)
    return map
  }, [pacientes])

  const daysToDisplay = useMemo(() => {
    if (viewMode === 'dia') {
      return [new Date(cursorDate)]
    }
    const start = getStartOfWeek(cursorDate)
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(start)
      d.setDate(start.getDate() + i)
      return d
    })
  }, [viewMode, cursorDate])

  const periodLabel = useMemo(() => {
    if (viewMode === 'dia') {
      const text = new Intl.DateTimeFormat('pt-BR', {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      }).format(cursorDate)
      return text.charAt(0).toUpperCase() + text.slice(1)
    }
    const first = daysToDisplay[0]
    const last = daysToDisplay[daysToDisplay.length - 1]
    const fmt = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: 'short' })
    return `${fmt.format(first)} – ${fmt.format(last)} de ${last.getFullYear()}`
  }, [viewMode, cursorDate, daysToDisplay])

  function navigatePeriod(direction: -1 | 1) {
    setCursorDate((prev) => {
      const next = new Date(prev)
      next.setDate(prev.getDate() + (viewMode === 'semana' ? direction * 7 : direction))
      return next
    })
  }

  async function handleQuickStatusChange(sessaoId: string, newStatus: SessaoStatus) {
    setError(null)
    const current = sessoes.find((s) => s.id === sessaoId)
    const paidAmount = current ? getSessionReceivedAmount(current) : 0

    // Nunca apagar silenciosamente receita de sessão já paga ao cancelar ou marcar falta
    if (
      current &&
      paidAmount > 0 &&
      (isNonBillableStatus(newStatus) || isAbsenceStatus(newStatus))
    ) {
      setPendingPaidCancel({ sessao: current, newStatus, paidAmount })
      return
    }

    const shouldResetCobrarFalta =
      isAbsenceStatus(newStatus) || isNonBillableStatus(newStatus)
    const payload = shouldResetCobrarFalta
      ? { status: newStatus, cobrar_falta: false }
      : { status: newStatus }

    const { error: updateErr } = await neon
      .from('sessoes')
      .update(payload)
      .eq('id', sessaoId)

    if (updateErr) {
      setError(updateErr.message)
      return
    }

    setSessoes((prev) =>
      prev.map((s) =>
        s.id === sessaoId
          ? {
              ...s,
              status: newStatus,
              ...(shouldResetCobrarFalta ? { cobrar_falta: false } : {}),
            }
          : s,
      ),
    )
  }

  async function applyPaidCancelChoice(choice: TratamentoCancelamento) {
    if (!pendingPaidCancel || savingPaidCancel) return
    const { sessao, newStatus, paidAmount } = pendingPaidCancel
    setSavingPaidCancel(true)
    setError(null)

    try {
      const nextStatusPagamento =
        choice === 'manter_receita' ? sessao.status_pagamento : 'isento'
      const nextValorRecebido = choice === 'manter_receita' ? paidAmount : 0

      const { error: updateErr } = await neon
        .from('sessoes')
        .update({
          status: newStatus,
          cobrar_falta: false,
          tratamento_cancelamento: choice,
          status_pagamento: nextStatusPagamento,
          valor_recebido: nextValorRecebido,
        })
        .eq('id', sessao.id)

      if (updateErr) throw new Error(updateErr.message)

      if (choice === 'credito' && paidAmount > 0) {
        const { data: pacRow } = await neon
          .from('pacientes')
          .select('credito_saldo')
          .eq('id', sessao.paciente_id)
          .maybeSingle()
        const curCred = Number((pacRow as { credito_saldo?: number } | null)?.credito_saldo ?? 0)
        await neon
          .from('pacientes')
          .update({ credito_saldo: Math.round((curCred + paidAmount) * 100) / 100 })
          .eq('id', sessao.paciente_id)
      }

      if (psicologo?.id) {
        const pac = pacientesById.get(sessao.paciente_id)
        await registrarAuditoriaFinanceira({
          psicologoId: psicologo.id,
          entidade: 'sessao',
          entidadeId: sessao.id,
          acao:
            choice === 'estorno'
              ? 'estorno'
              : choice === 'credito'
                ? 'credito'
                : 'cancelamento_pago',
          descricaoItem: `Sessão em ${formatShortDatePtBr(sessao.data_hora)} (${
            pac?.nome ?? 'Paciente'
          })`,
          usuarioNome: psicologo.nome,
          valorAnterior: paidAmount,
          valorNovo: choice === 'manter_receita' ? paidAmount : 0,
          statusAnterior: sessao.status,
          statusNovo: newStatus,
          detalhes:
            choice === 'manter_receita'
              ? 'Status alterado na Agenda com receita mantida.'
              : choice === 'estorno'
                ? `Estorno registrado no valor de ${formatCurrency(paidAmount)}.`
                : `Valor de ${formatCurrency(paidAmount)} convertido em crédito do paciente.`,
        })
      }

      setPendingPaidCancel(null)
      await loadAgenda()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao atualizar status da sessão paga.')
    } finally {
      setSavingPaidCancel(false)
    }
  }

  function openNewForDay(day: Date) {
    const d = new Date(day)
    d.setHours(9, 0, 0, 0)
    setEditingSessao(null)
    setDefaultModalDate(d.toISOString())
    setModalOpen(true)
  }

  const today = new Date()
  const tomorrow = new Date(today)
  tomorrow.setDate(today.getDate() + 1)

  const rescheduleRequestedSessions = sessoes
    .filter(
      (s) =>
        s.confirmacao_paciente_status === 'remarcacao_solicitada' &&
        (s.status === 'agendada' || s.status === 'confirmada'),
    )
    .sort((a, b) => new Date(a.data_hora).getTime() - new Date(b.data_hora).getTime())

  const tomorrowUnconfirmedSessions = sessoes
    .filter(
      (s) =>
        s.status === 'agendada' &&
        !s.confirmacao_paciente_status &&
        isSameDate(new Date(s.data_hora), tomorrow),
    )
    .sort((a, b) => new Date(a.data_hora).getTime() - new Date(b.data_hora).getTime())

  return (
    <div className="space-y-6">
      {error && (
        <Alert tone="error" title="Erro na Agenda">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span>{error}</span>
            <Button size="sm" variant="outline" onClick={() => void loadAgenda()}>
              <RefreshCw className="h-3.5 w-3.5" />
              Recarregar
            </Button>
          </div>
        </Alert>
      )}

      {/* Abas: Agenda vs Lista de Espera */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => {
            setActiveTab('agenda')
            if (searchParams.get('aba')) {
              searchParams.delete('aba')
              setSearchParams(searchParams, { replace: true })
            }
          }}
          className={cn(
            'inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs sm:text-sm font-semibold transition-all cursor-pointer',
            activeTab === 'agenda'
              ? 'bg-blue-700 text-white shadow-xs'
              : 'bg-white border border-slate-200 text-slate-600 hover:border-blue-300 hover:text-blue-800',
          )}
        >
          <CalendarDays className="h-4 w-4" />
          Agenda
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('espera')}
          className={cn(
            'inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs sm:text-sm font-semibold transition-all cursor-pointer',
            activeTab === 'espera'
              ? 'bg-blue-700 text-white shadow-xs'
              : 'bg-white border border-slate-200 text-slate-600 hover:border-blue-300 hover:text-blue-800',
          )}
        >
          <Users className="h-4 w-4" />
          Lista de Espera ({waitlist.length})
        </button>

        {psicologo?.clinica_id && (
          <button
            type="button"
            onClick={() => setActiveTab('equipe')}
            className={cn(
              'inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs sm:text-sm font-semibold transition-all cursor-pointer',
              activeTab === 'equipe'
                ? 'bg-blue-700 text-white shadow-xs'
                : 'bg-white border border-slate-200 text-slate-600 hover:border-blue-300 hover:text-blue-800',
            )}
          >
            <Building2 className="h-4 w-4" />
            Agenda da Equipe
          </button>
        )}
      </div>

      {/* Alerta inteligente: vagas liberadas que combinam com a lista de espera */}
      {!loading && (
        <ListaEsperaAlertsPanel
          sessoes={sessoes}
          waitlist={waitlist}
          pacientes={pacientes}
          psicologo={psicologo}
          privacyMode={privacyMode}
          onUpdated={loadAgenda}
        />
      )}

      {activeTab === 'equipe' ? (
        <AgendaEquipePanel />
      ) : activeTab === 'espera' ? (
        <ListaEsperaManagerSection
          waitlist={waitlist}
          pacientes={pacientes}
          psicologo={psicologo}
          privacyMode={privacyMode}
          loading={loading}
          onUpdated={loadAgenda}
        />
      ) : (
        <>
          {/* Barra de controles */}
      <Card>
        <CardContent className="p-4 sm:p-5 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1">
              <button
                type="button"
                onClick={() => navigatePeriod(-1)}
                className="rounded-lg p-1.5 text-slate-600 hover:bg-slate-100 cursor-pointer"
                aria-label="Período anterior"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setCursorDate(new Date())}
                className="rounded-lg px-3 py-1 text-xs font-semibold text-blue-800 hover:bg-blue-50 cursor-pointer"
              >
                Hoje
              </button>
              <button
                type="button"
                onClick={() => navigatePeriod(1)}
                className="rounded-lg p-1.5 text-slate-600 hover:bg-slate-100 cursor-pointer"
                aria-label="Próximo período"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>

            <h2 className="font-display text-base sm:text-lg font-bold text-slate-900 ml-1">
              {periodLabel}
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="inline-flex rounded-xl bg-slate-100 p-1">
              <button
                type="button"
                onClick={() => setViewMode('semana')}
                className={cn(
                  'rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-all cursor-pointer',
                  viewMode === 'semana'
                    ? 'bg-white text-blue-800 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900',
                )}
              >
                Semana
              </button>
              <button
                type="button"
                onClick={() => setViewMode('dia')}
                className={cn(
                  'rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-all cursor-pointer',
                  viewMode === 'dia'
                    ? 'bg-white text-blue-800 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900',
                )}
              >
                Dia
              </button>
            </div>

            <Button
              data-tour="agenda-nova-sessao"
              onClick={() => {
                setEditingSessao(null)
                setDefaultModalDate(undefined)
                setModalOpen(true)
              }}
              disabled={loading || (!error && pacientes.length === 0)}
              title={
                loading
                  ? 'Carregando pacientes...'
                  : !error && pacientes.length === 0
                    ? 'Cadastre ao menos um paciente antes de agendar'
                    : 'Agendar nova sessão'
              }
            >
              {loading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Carregando...
                </>
              ) : (
                <>
                  <CalendarPlus className="h-4 w-4" />
                  Agendar Sessão
                </>
              )}
            </Button>
          </div>
        </CardContent>
      </Card>

      {hasLoadedOnce && !loading && !error && pacientes.length === 0 && (
        <Alert tone="info" title="Nenhum paciente cadastrado ainda">
          Para começar a agendar sessões, cadastre primeiro um paciente em{' '}
          <Link to="/pacientes/novo" className="font-semibold underline">
            Novo Paciente
          </Link>
          .
        </Alert>
      )}

      {/* Alerta de pacientes que pediram remarcação pelo link de confirmação */}
      {!loading && rescheduleRequestedSessions.length > 0 && (
        <Card className="border-rose-200 bg-rose-50/60 shadow-xs">
          <CardContent className="p-4 sm:p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm font-bold text-rose-950 flex items-center gap-2">
                <CalendarClock className="h-4 w-4 text-rose-600" />
                {rescheduleRequestedSessions.length === 1
                  ? '1 paciente pediu remarcação'
                  : `${rescheduleRequestedSessions.length} pacientes pediram remarcação`}
              </p>
              <span className="text-[11px] text-rose-800/80">
                O horário original continua reservado até você remarcar ou cancelar
              </span>
            </div>
            <div className="space-y-2">
              {rescheduleRequestedSessions.map((sessao) => {
                const pac = pacientesById.get(sessao.paciente_id)
                const pacName = pac?.nome ?? 'Paciente'
                const whatsUrl = privacyMode
                  ? null
                  : buildWhatsAppUrl(
                      pac?.whatsapp || pac?.telefone,
                      `Olá, ${pacName.split(/\s+/)[0] || ''}! Recebi seu pedido de remarcação da sessão de ${formatShortDatePtBr(sessao.data_hora)} às ${formatTimePtBr(sessao.data_hora)}. Qual novo horário fica melhor para você?`,
                    )
                return (
                  <div
                    key={sessao.id}
                    className="flex flex-col gap-2 rounded-xl border border-rose-200/80 bg-white px-3.5 py-2.5 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="text-xs sm:text-sm min-w-0">
                      <span
                        className={cn(
                          'font-bold text-slate-900',
                          privacyMode && 'text-slate-500 italic select-none',
                        )}
                      >
                        {maskPatientName(privacyMode, pacName)}
                      </span>
                      <span className="text-slate-600">
                        {' '}
                        • {formatShortDatePtBr(sessao.data_hora)} às{' '}
                        {formatTimePtBr(sessao.data_hora)}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {whatsUrl && (
                        <a
                          href={whatsUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-800 hover:bg-emerald-100"
                        >
                          <WhatsAppLogo variant="color" className="h-3.5 w-3.5" />
                          Combinar no WhatsApp
                        </a>
                      )}
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          setEditingSessao(sessao)
                          setModalOpen(true)
                        }}
                      >
                        Remarcar horário
                      </Button>
                    </div>
                  </div>
                )
              })}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Aviso das sessões de amanhã ainda sem confirmação de presença */}
      {!loading && tomorrowUnconfirmedSessions.length > 0 && (
        <Card className="border-amber-200 bg-amber-50/50 shadow-xs">
          <CardContent className="p-4 sm:p-5 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm font-bold text-amber-950 flex items-center gap-2">
                <Clock className="h-4 w-4 text-amber-700" />
                Amanhã ({formatShortDatePtBr(tomorrow.toISOString())}):{' '}
                {tomorrowUnconfirmedSessions.length}{' '}
                {tomorrowUnconfirmedSessions.length === 1
                  ? 'sessão ainda sem confirmação'
                  : 'sessões ainda sem confirmação'}
              </p>
              <span className="text-[11px] text-amber-900/80">
                A sessão segue agendada normalmente — envie o link pelo WhatsApp se desejar
              </span>
            </div>
            <div className="flex flex-wrap gap-2">
              {tomorrowUnconfirmedSessions.map((sessao) => {
                const pac = pacientesById.get(sessao.paciente_id)
                const pacName = pac?.nome ?? 'Paciente'
                const confirmUrl = buildSessionConfirmUrl(sessao.confirmacao_token)
                const clinicAddr = resolveSessionClinicAddress(sessao, consultorioEnderecos)
                const whatsUrl = privacyMode
                  ? null
                  : buildWhatsAppUrl(
                      pac?.whatsapp || pac?.telefone,
                      formatWhatsAppReminderMessage({
                        template: psicologo?.mensagem_whatsapp_padrao,
                        patientName: pacName,
                        dataHoraIso: sessao.data_hora,
                        confirmUrl,
                        localNome: clinicAddr?.localNome,
                        localEndereco: clinicAddr?.localEndereco,
                      }),
                    )
                return (
                  <div
                    key={sessao.id}
                    className="inline-flex flex-wrap items-center gap-2 rounded-xl border border-amber-200/90 bg-white px-3 py-1.5 text-xs"
                  >
                    <span className="font-bold text-amber-900">
                      {formatTimePtBr(sessao.data_hora)}
                    </span>
                    <span
                      className={cn(
                        'font-medium text-slate-800',
                        privacyMode && 'text-slate-400 italic select-none',
                      )}
                    >
                      {maskPatientName(privacyMode, pacName)}
                    </span>
                    {whatsUrl && (
                      <a
                        href={whatsUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 rounded-md bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-800 ring-1 ring-emerald-200 hover:bg-emerald-100"
                      >
                        <WhatsAppLogo variant="color" className="h-3 w-3" />
                        Lembrar no WhatsApp
                      </a>
                    )}
                  </div>
                )
              })}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Grade Semanal / Diária */}
      {loading ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-7 animate-pulse">
          {[1, 2, 3, 4, 5, 6, 7].map((n) => (
            <div key={n} className="h-64 rounded-2xl border border-slate-200 bg-white" />
          ))}
        </div>
      ) : (
        <div
          className={cn(
            'grid gap-4',
            viewMode === 'semana' ? 'grid-cols-1 md:grid-cols-2 xl:grid-cols-7' : 'grid-cols-1',
          )}
        >
          {daysToDisplay.map((day) => {
            const isToday = isSameDate(day, today)
            const daySessions = sessoes
              .filter((s) => isSameDate(new Date(s.data_hora), day))
              .sort((a, b) => new Date(a.data_hora).getTime() - new Date(b.data_hora).getTime())

            const weekday = new Intl.DateTimeFormat('pt-BR', { weekday: 'short' })
              .format(day)
              .replace('.', '')
            const dayNumber = day.getDate()
            const isWorkingDay = isDateWithinAttendanceDays(day, psicologo)

            return (
              <Card
                key={day.toISOString()}
                className={cn(
                  'flex flex-col overflow-hidden',
                  isToday && 'border-blue-400 ring-2 ring-blue-100',
                  !isWorkingDay && !isToday && 'border-dashed border-slate-300/90 opacity-90',
                )}
              >
                <div
                  className={cn(
                    'flex items-center justify-between border-b px-3.5 py-2.5',
                    isToday
                      ? 'bg-blue-700 text-white border-blue-700'
                      : !isWorkingDay
                        ? 'bg-slate-100/90 border-slate-200/80'
                        : 'bg-slate-50/80 border-slate-100',
                  )}
                >
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span
                      className={cn(
                        'text-xs font-semibold uppercase',
                        isToday ? 'text-blue-100' : 'text-slate-500',
                      )}
                    >
                      {weekday}
                    </span>
                    <span
                      className={cn(
                        'font-display text-sm font-bold',
                        isToday ? 'text-white' : 'text-slate-900',
                      )}
                    >
                      {dayNumber}
                    </span>
                    {!isWorkingDay && (
                      <span
                        title="Dia fora dos seus dias de atendimento configurados"
                        className={cn(
                          'rounded-full px-1.5 py-0.5 text-[9px] font-semibold truncate',
                          isToday
                            ? 'bg-white/20 text-white'
                            : 'bg-amber-100/80 text-amber-800',
                        )}
                      >
                        Fora
                      </span>
                    )}
                  </div>

                  {pacientes.length > 0 && (
                    <button
                      type="button"
                      onClick={() => openNewForDay(day)}
                      title={`Agendar para ${formatShortDatePtBr(day.toISOString())}`}
                      className={cn(
                        'rounded-lg px-2 py-0.5 text-[11px] font-semibold transition-colors cursor-pointer',
                        isToday
                          ? 'bg-white/15 text-white hover:bg-white/25'
                          : 'bg-blue-50 text-blue-700 hover:bg-blue-100',
                      )}
                    >
                      +
                    </button>
                  )}
                </div>

                <CardContent className="flex-1 p-3 space-y-2.5">
                  {daySessions.length === 0 ? (
                    <div className="flex flex-col items-center justify-center py-8 text-center text-xs text-slate-400">
                      <CalendarDays className="h-5 w-5 opacity-40 mb-1" />
                      {isWorkingDay ? 'Livre' : 'Fora do expediente'}
                    </div>
                  ) : (
                    daySessions.map((sessao) => {
                      const patient = pacientesById.get(sessao.paciente_id)
                      const patientName = patient?.nome ?? 'Paciente'
                      const timeStr = formatTimePtBr(sessao.data_hora)
                      const st = statusStyles[sessao.status]
                      const scheduleCheck = isDateTimeWithinAttendanceSchedule(
                        sessao.data_hora,
                        psicologo,
                      )
                      const canSendWhatsappReminder =
                        sessao.status === 'agendada' ||
                        sessao.status === 'confirmada' ||
                        sessao.status === 'aguardando_confirmacao'
                      const confirmUrl = buildSessionConfirmUrl(sessao.confirmacao_token)
                      const clinicAddr = resolveSessionClinicAddress(sessao, consultorioEnderecos)
                      const whatsUrl =
                        privacyMode || !canSendWhatsappReminder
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
                      const isTomorrowUnconfirmed =
                        isSameDate(day, tomorrow) &&
                        sessao.status === 'agendada' &&
                        !sessao.confirmacao_paciente_status
                      const reminderBadge = getSessionReminderBadgeInfo({
                        sessao,
                        paciente: patient,
                        psicologo,
                        emailServiceConfigured,
                      })

                      return (
                        <div
                          key={sessao.id}
                          className={cn(
                            'rounded-xl border p-3 transition-shadow hover:shadow-xs space-y-2',
                            st.cardClass,
                          )}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingSessao(sessao)
                                setModalOpen(true)
                              }}
                              className="text-left min-w-0 flex-1 cursor-pointer"
                            >
                              <div className="flex flex-wrap items-center gap-1.5 text-xs font-bold text-blue-900">
                                <Clock className="h-3 w-3 shrink-0" />
                                <span>{timeStr}</span>
                                <span className="font-normal text-slate-500">
                                  ({sessao.duracao_minutos}m)
                                </span>
                                {!scheduleCheck.inSchedule && (
                                  <span
                                    title={`Fora do seu expediente (${getAttendanceSchedule(psicologo).startTime}–${getAttendanceSchedule(psicologo).endTime})`}
                                    className="rounded-full bg-amber-100 px-1.5 py-0.5 text-[9px] font-semibold text-amber-800"
                                  >
                                    Fora do horário
                                  </span>
                                )}
                                {sessao.origem_agendamento_online && (
                                  <span className="rounded-full bg-blue-100 px-1.5 py-0.5 text-[9px] font-semibold text-blue-800">
                                    Online
                                  </span>
                                )}
                              </div>
                              {sessao.confirmacao_paciente_status === 'confirmada' && (
                                <span className="mt-1 inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-semibold text-emerald-800">
                                  <CheckCircle2 className="h-3 w-3 shrink-0" />
                                  Presença confirmada
                                </span>
                              )}
                              {sessao.confirmacao_paciente_status === 'remarcacao_solicitada' &&
                                sessao.status !== 'aguardando_confirmacao' && (
                                <span className="mt-1 inline-flex items-center gap-1 rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-semibold text-rose-800">
                                  <CalendarClock className="h-3 w-3 shrink-0" />
                                  Paciente pediu remarcação
                                </span>
                              )}
                              {isTomorrowUnconfirmed && (
                                <span className="mt-1 inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-900">
                                  <Clock className="h-3 w-3 shrink-0" />
                                  Sem confirmação (amanhã)
                                </span>
                              )}
                              <p
                                className={cn(
                                  'mt-1 truncate text-sm font-semibold text-slate-900 hover:text-blue-700',
                                  privacyMode && 'text-slate-500 italic select-none',
                                )}
                              >
                                {maskPatientName(privacyMode, patientName)}
                              </p>
                              {clinicAddr && (
                                <p
                                  title={clinicAddr.localEndereco}
                                  className="mt-0.5 flex items-center gap-1 truncate text-[11px] text-slate-500"
                                >
                                  <MapPin className="h-3 w-3 shrink-0 text-slate-400" />
                                  <span className="truncate">{clinicAddr.localNome}</span>
                                </p>
                              )}
                            </button>
                          </div>

                          {sessao.status === 'aguardando_confirmacao' && (
                            <div className="flex items-center gap-1.5 pt-1">
                              <button
                                type="button"
                                onClick={() =>
                                  void handleQuickStatusChange(sessao.id, 'confirmada')
                                }
                                className="flex-1 rounded-lg bg-emerald-600 px-2 py-1 text-[11px] font-semibold text-white hover:bg-emerald-700 transition-colors cursor-pointer"
                              >
                                Confirmar
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  if (
                                    window.confirm(
                                      'Recusar esta solicitação e liberar o horário novamente?',
                                    )
                                  ) {
                                    void handleQuickStatusChange(sessao.id, 'cancelada')
                                  }
                                }}
                                className="flex-1 rounded-lg border border-rose-200 bg-white px-2 py-1 text-[11px] font-semibold text-rose-700 hover:bg-rose-50 transition-colors cursor-pointer"
                              >
                                Recusar
                              </button>
                            </div>
                          )}

                          <div className="flex flex-wrap items-center justify-between gap-1.5">
                            <span className="inline-flex items-center gap-1 text-[11px] text-slate-600">
                              {sessao.modalidade === 'online' ? (
                                <>
                                  <Video className="h-3 w-3 text-blue-600" />
                                  Online
                                </>
                              ) : (
                                <>
                                  <MapPin className="h-3 w-3" />
                                  Presencial
                                </>
                              )}
                            </span>

                            <select
                              aria-label="Alterar status da sessão"
                              value={sessao.status}
                              onChange={(e) =>
                                void handleQuickStatusChange(
                                  sessao.id,
                                  e.target.value as SessaoStatus,
                                )
                              }
                              className="rounded-lg border border-slate-200 bg-white px-1.5 py-0.5 text-[11px] font-semibold text-slate-700 focus:border-blue-500 focus:outline-none cursor-pointer"
                            >
                              {SESSAO_STATUS_OPTIONS.map((opt) => (
                                <option key={opt.value} value={opt.value}>
                                  {opt.shortLabel}
                                </option>
                              ))}
                            </select>
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-slate-200/60">
                            <Link
                              to={`/pacientes/${sessao.paciente_id}`}
                              className="rounded-md bg-white px-2 py-1 text-[11px] font-semibold text-blue-800 ring-1 ring-blue-100 hover:bg-blue-50"
                            >
                              Prontuário
                            </Link>
                            {sessao.modalidade === 'online' && sessao.link_teleconsulta && (
                              <a
                                href={sessao.link_teleconsulta}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-1 rounded-md bg-white px-2 py-1 text-[11px] font-semibold text-blue-700 ring-1 ring-blue-100 hover:bg-blue-50"
                              >
                                <ExternalLink className="h-3 w-3" />
                                Sala
                              </a>
                            )}
                            {reminderBadge && (
                              <span
                                title={reminderBadge.tooltip}
                                className={cn(
                                  'inline-flex items-center gap-1 rounded-md px-2 py-1 text-[10px] font-semibold ring-1',
                                  reminderBadge.state === 'enviado'
                                    ? 'bg-blue-50 text-blue-800 ring-blue-100'
                                    : reminderBadge.state === 'falhou'
                                      ? 'bg-rose-50 text-rose-800 ring-rose-200'
                                      : 'bg-slate-50 text-slate-700 ring-slate-200',
                                )}
                              >
                                <Mail className="h-3 w-3" />
                                {reminderBadge.shortLabel}
                              </span>
                            )}
                            {canSendWhatsappReminder && (
                              <button
                                type="button"
                                onClick={async () => {
                                  const res = await copySessionConfirmationLink(sessao)
                                  if (res.ok) {
                                    if (res.token && !sessao.confirmacao_token) {
                                      setSessoes((prev) =>
                                        prev.map((s) =>
                                          s.id === sessao.id
                                            ? { ...s, confirmacao_token: res.token }
                                            : s,
                                        ),
                                      )
                                    }
                                    setCopiedConfirmSessaoId(sessao.id)
                                    window.setTimeout(
                                      () =>
                                        setCopiedConfirmSessaoId((cur) =>
                                          cur === sessao.id ? null : cur,
                                        ),
                                      2400,
                                    )
                                  } else {
                                    setError('Não foi possível copiar o link de confirmação agora.')
                                  }
                                }}
                                title="Copiar link único para o paciente confirmar presença ou pedir remarcação"
                                className="inline-flex items-center gap-1 rounded-md bg-white px-2 py-1 text-[11px] font-semibold text-blue-700 ring-1 ring-blue-200 hover:bg-blue-50 cursor-pointer"
                              >
                                {copiedConfirmSessaoId === sessao.id ? (
                                  <>
                                    <Check className="h-3 w-3 text-emerald-600" />
                                    Link copiado!
                                  </>
                                ) : (
                                  <>
                                    <Link2 className="h-3 w-3" />
                                    Copiar link de confirmação
                                  </>
                                )}
                              </button>
                            )}
                            {whatsUrl && (
                              <a
                                href={whatsUrl}
                                target="_blank"
                                rel="noreferrer"
                                title="Abrir WhatsApp com lembrete pronto para enviar"
                                className="inline-flex items-center gap-1 rounded-md bg-emerald-50 px-2 py-1 text-[11px] font-semibold text-emerald-800 ring-1 ring-emerald-200 hover:bg-emerald-100"
                              >
                                <WhatsAppLogo variant="color" className="h-3.5 w-3.5" />
                                Lembrar no WhatsApp
                              </a>
                            )}
                          </div>
                        </div>
                      )
                    })
                  )}
                </CardContent>
              </Card>
            )
          })}
        </div>
      )}

      {/* Legenda */}
      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 pb-16 sm:pb-0">
        <span className="font-semibold text-slate-700">Legenda:</span>
        {Object.entries(statusStyles).map(([key, info]) => (
          <Badge key={key} tone={info.tone}>
            {info.label}
          </Badge>
        ))}
      </div>
        </>
      )}

      {/* Modal de decisão para cancelamento/falta de sessão já paga */}
      {pendingPaidCancel && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[2px]">
          <div className="w-full max-w-lg overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl">
            <div className="border-b border-rose-100 bg-rose-50/80 px-6 py-4 flex items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-rose-100 text-rose-700">
                <AlertTriangle className="h-5 w-5" />
              </div>
              <div>
                <h3 className="font-display text-base font-bold text-slate-900">
                  Sessão já paga ({formatCurrency(pendingPaidCancel.paidAmount)})
                </h3>
                <p className="text-xs text-slate-600">
                  Escolha o que fazer com o valor já recebido antes de alterar o status
                </p>
              </div>
            </div>
            <div className="p-6 space-y-4">
              <p className="text-sm text-slate-700 leading-relaxed">
                Esta sessão já tem{' '}
                <strong>{formatCurrency(pendingPaidCancel.paidAmount)}</strong> recebido. Para nunca
                apagar a receita silenciosamente, escolha o destino desse valor:
              </p>
              <div className="flex flex-col gap-2">
                <Button
                  type="button"
                  disabled={savingPaidCancel}
                  onClick={() => void applyPaidCancelChoice('manter_receita')}
                >
                  Manter como receita recebida
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  disabled={savingPaidCancel}
                  onClick={() => void applyPaidCancelChoice('credito')}
                >
                  Converter em crédito do paciente
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  disabled={savingPaidCancel}
                  onClick={() => void applyPaidCancelChoice('estorno')}
                  className="border-rose-200 text-rose-700 hover:bg-rose-50"
                >
                  Registrar estorno (devolver valor)
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  disabled={savingPaidCancel}
                  onClick={() => setPendingPaidCancel(null)}
                >
                  Voltar sem alterar
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal Agendar / Editar Sessão */}
      <SessaoModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        onSaved={() => void loadAgenda()}
        pacientes={pacientes}
        sessaoInicial={editingSessao}
        defaultDateIso={defaultModalDate}
        allowRecurrence
        context="agenda"
      />
    </div>
  )
}
