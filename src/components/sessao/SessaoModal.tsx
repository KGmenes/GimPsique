import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import {
  Activity,
  AlertTriangle,
  Calendar,
  Check,
  EyeOff,
  FileCheck2,
  Link2,
  Loader2,
  Lock,
  MapPin,
  Repeat,
  Save,
  ShieldCheck,
  Smile,
  Sparkles,
  Trash2,
  Video,
  Wallet,
  X,
} from 'lucide-react'
import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/card'
import { Input, Label, Select, Textarea } from '@/components/ui/input'
import { useAuth } from '@/contexts/AuthContext'
import { usePrivacy } from '@/contexts/PrivacyContext'
import { emitToast } from '@/contexts/ToastContext'
import {
  AiLimitReachedError,
  consultarUsoMensalIA,
  estruturarEvolucaoIA,
  getCachedUsoMensalIA,
  subscribeUsoMensalIA,
  type UsoMensalIA,
} from '@/lib/assistenteClinico'
import { registrarAuditoriaFinanceira } from '@/lib/auditoriaFinanceira'
import { copySessionConfirmationLink } from '@/lib/lembreteEmail'
import { neon } from '@/lib/neon'
import {
  DIAS_SEMANA_OPTIONS,
  getAttendanceSchedule,
  isDateTimeWithinAttendanceSchedule,
  normalizeModalidadePadrao,
} from '@/lib/personalizacao'
import { maskPatientName } from '@/lib/privacy'
import {
  getSessionReceivedAmount,
  isAbsenceStatus,
  isNonBillableStatus,
} from '@/lib/sessionBilling'
import {
  cn,
  formatCurrency,
  formatDateBrInput,
  formatDateTimeBrInput,
  formatMonetaryInputBr,
  formatShortDatePtBr,
  formatTimeBrInput,
  formatTimePtBr,
  formatTimeShortcut,
  getTodaySaoPauloIso,
  isoDateTimeToBr,
  isoDateToBr,
  MAX_SESSION_VALUE,
  parseDateBrToIso,
  parseDateTimeBrToDate,
  parseTimeBr,
  validateMonetaryValue,
} from '@/lib/utils'
import {
  EMOCOES_OPTIONS,
  SESSAO_STATUS_OPTIONS,
  type ConsultorioEndereco,
  type EvolucaoHistoricoEntry,
  type FormaPagamentoSessao,
  type ModalidadeSessao,
  type Paciente,
  type Sessao,
  type SessaoStatus,
  type StatusPagamentoSessao,
  type TratamentoCancelamento,
} from '@/types/database'

interface SessaoModalProps {
  open: boolean
  onClose: () => void
  onSaved: (reason?: 'created' | 'updated' | 'deleted') => void
  /** Quando aberto a partir do perfil de um paciente específico */
  pacienteFixo?: Paciente
  /** Lista de pacientes quando aberto a partir da Agenda */
  pacientes?: Paciente[]
  /** Sessão existente para edição */
  sessaoInicial?: Sessao | null
  /** Data/hora padrão ao clicar em um dia na Agenda */
  defaultDateIso?: string
  /** Habilita opção de recorrência semanal (para novos agendamentos) */
  allowRecurrence?: boolean
  /** Contexto onde o modal foi aberto: na Agenda só mostra agendamento; no Prontuário libera registro a partir do dia */
  context?: 'agenda' | 'prontuario'
}

function normalizeScaleValue(raw: number | null | undefined): number | null {
  if (raw === null || raw === undefined) return null
  const n = Number(raw)
  if (!Number.isFinite(n) || n < 1 || n > 10) return null
  return Math.round(n)
}

function addDays(date: Date, days: number): Date {
  const next = new Date(date)
  next.setDate(next.getDate() + days)
  return next
}

function buildLocalDateFromParts(dataText: string, horaText: string): Date | null {
  const isoDate = parseDateBrToIso(dataText)
  const time = parseTimeBr(horaText)
  if (!isoDate || !time) return null
  const [y, m, d] = isoDate.split('-').map((v) => Number.parseInt(v, 10))
  // Valida que dia/mês existem no calendário sem rollover
  const calendarCheck = new Date(Date.UTC(y, m - 1, d, 12, 0, 0))
  if (
    Number.isNaN(calendarCheck.getTime()) ||
    calendarCheck.getUTCFullYear() !== y ||
    calendarCheck.getUTCMonth() !== m - 1 ||
    calendarCheck.getUTCDate() !== d
  ) {
    return null
  }
  const hh = String(time.hour).padStart(2, '0')
  const mm = String(time.minute).padStart(2, '0')
  // Sempre interpreta a data e hora da sessão no fuso oficial de Brasília (America/Sao_Paulo, UTC-3)
  const parsed = new Date(`${isoDate}T${hh}:${mm}:00-03:00`)
  return Number.isNaN(parsed.getTime()) ? null : parsed
}

function formatDatePartFromDate(date: Date): string {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'America/Sao_Paulo',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).formatToParts(date)
  const d = parts.find((p) => p.type === 'day')?.value ?? '01'
  const m = parts.find((p) => p.type === 'month')?.value ?? '01'
  const y = parts.find((p) => p.type === 'year')?.value ?? '2026'
  return `${d}/${m}/${y}`
}

function formatTimePartFromDate(date: Date): string {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'America/Sao_Paulo',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date)
  const h = parts.find((p) => p.type === 'hour')?.value ?? '09'
  const m = parts.find((p) => p.type === 'minute')?.value ?? '00'
  return `${h}:${m}`
}

interface ConflictDetail {
  id: string
  dateLabel: string
  timeLabel: string
  endTimeLabel: string
  otherPatientName: string | null
  samePatient: boolean
  statusLabel: string
}

const conflictStatusLabels: Record<SessaoStatus, string> = {
  aguardando_confirmacao: 'Aguardando confirmação',
  agendada: 'Agendada',
  confirmada: 'Confirmada',
  realizada: 'Realizada',
  falta: 'Falta',
  falta_justificada: 'Falta justif.',
  remarcada: 'Remarcada',
  cancelada: 'Cancelada',
}

const EMPTY_PACIENTES: Paciente[] = []

export function SessaoModal({
  open,
  onClose,
  onSaved,
  pacienteFixo,
  pacientes = EMPTY_PACIENTES,
  sessaoInicial,
  defaultDateIso,
  allowRecurrence = false,
  context,
}: SessaoModalProps) {
  const { psicologo } = useAuth()
  const { privacyMode, setPrivacyMode } = usePrivacy()
  const isEditing = Boolean(sessaoInicial)
  const resolvedContext = context ?? (pacienteFixo ? 'prontuario' : 'agenda')
  const isProntuarioContext = resolvedContext === 'prontuario'

  const [pacienteId, setPacienteId] = useState('')
  const [dataText, setDataText] = useState('')
  const [horaText, setHoraText] = useState('')
  const [duracaoMinutos, setDuracaoMinutos] = useState('50')
  const [modalidade, setModalidade] = useState<ModalidadeSessao>('online')
  const [consultorioEnderecos, setConsultorioEnderecos] = useState<ConsultorioEndereco[]>([])
  const [consultorioEnderecoId, setConsultorioEnderecoId] = useState('')
  const [linkTeleconsulta, setLinkTeleconsulta] = useState('')
  const [status, setStatus] = useState<SessaoStatus>('realizada')

  // Recorrência semanal
  const [recorrente, setRecorrente] = useState(false)
  const [recorrenciaModo, setRecorrenciaModo] = useState<'quantidade' | 'ate_data'>('quantidade')
  const [quantidadeSessoes, setQuantidadeSessoes] = useState('4')
  const [repetirAte, setRepetirAte] = useState('')

  // Evolução Emocional & Prontuário CFP
  const [humorEscala, setHumorEscala] = useState<number | null>(null)
  const [ansiedadeEscala, setAnsiedadeEscala] = useState<number | null>(null)
  const [emocoes, setEmocoes] = useState<string[]>([])
  const [temasAbordados, setTemasAbordados] = useState('')
  const [evolucaoProntuario, setEvolucaoProntuario] = useState('')
  const [anotacoesPrivadas, setAnotacoesPrivadas] = useState('')
  const [planoAcaoCasa, setPlanoAcaoCasa] = useState('')
  const [proximaSessao, setProximaSessao] = useState('')

  // Financeiro da sessão
  const [valor, setValor] = useState('')
  const [cobrarFalta, setCobrarFalta] = useState(false)
  const [statusPagamento, setStatusPagamento] = useState<StatusPagamentoSessao>('pendente')
  const [formaPagamento, setFormaPagamento] = useState<FormaPagamentoSessao | ''>('')
  const [dataPagamento, setDataPagamento] = useState('')

  const [submitting, setSubmitting] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [valorRoundingNotice, setValorRoundingNotice] = useState<string | null>(null)
  const [conflictDetails, setConflictDetails] = useState<ConflictDetail[] | null>(null)
  const [conflictCheckboxAck, setConflictCheckboxAck] = useState(false)
  const [extremeDateWarning, setExtremeDateWarning] = useState<{
    kind: 'past' | 'far_future'
    dateLabel: string
  } | null>(null)
  const [futureStatusWarning, setFutureStatusWarning] = useState<{
    wantsRealizada: boolean
    wantsPago: boolean
    dateTimeLabel: string
  } | null>(null)
  const [zeroValueWarningOpen, setZeroValueWarningOpen] = useState(false)
  const [inactivePatientWarning, setInactivePatientWarning] = useState(false)
  const [emptyEvolutionWarning, setEmptyEvolutionWarning] = useState(false)
  const [paidCancelWarning, setPaidCancelWarning] = useState<{
    paidAmount: number
    targetStatus: SessaoStatus
  } | null>(null)
  const [paidEditWarning, setPaidEditWarning] = useState<{
    oldValor: number
    newValor: number
    oldStatus: StatusPagamentoSessao
    newStatus: StatusPagamentoSessao
  } | null>(null)
  const [confirmDiscardOpen, setConfirmDiscardOpen] = useState(false)
  const [copiedConfirmLink, setCopiedConfirmLink] = useState(false)
  const [copyingConfirmLink, setCopyingConfirmLink] = useState(false)
  const [aiStructuring, setAiStructuring] = useState(false)
  const [aiNotice, setAiNotice] = useState<string | null>(null)
  const [aiError, setAiError] = useState<string | null>(null)
  const [aiLimitMessage, setAiLimitMessage] = useState<string | null>(null)
  const [usoIA, setUsoIA] = useState<UsoMensalIA | null>(() => getCachedUsoMensalIA())
  const aiStructuringLockRef = useRef(false)
  const initializedKeyRef = useRef<string | null>(null)
  const initialSnapshotRef = useRef<string>('')
  const bodyScrollRef = useRef<HTMLDivElement | null>(null)

  const isAiLimitReached = usoIA !== null && usoIA.restantes <= 0

  useEffect(() => {
    if (!open) return
    let active = true
    const unsubscribe = subscribeUsoMensalIA((nextUso) => {
      if (!active) return
      setUsoIA(nextUso)
      if (nextUso.restantes > 0) setAiLimitMessage(null)
    })
    void consultarUsoMensalIA().then((res) => {
      if (!active || !res) return
      setUsoIA(res)
      if (res.restantes > 0) setAiLimitMessage(null)
    })
    return () => {
      active = false
      unsubscribe()
    }
  }, [open, psicologo?.id])

  useEffect(() => {
    if (!open || !psicologo?.id) return
    let active = true
    void neon
      .from('consultorio_enderecos')
      .select('*')
      .eq('psicologo_id', psicologo.id)
      .order('is_principal', { ascending: false })
      .order('created_at', { ascending: true })
      .then(({ data }) => {
        if (!active) return
        const list = (data as ConsultorioEndereco[] | null) ?? []
        setConsultorioEnderecos(list)
        const principalId = list.find((e) => e.is_principal)?.id ?? list[0]?.id ?? ''
        setConsultorioEnderecoId((prev) => {
          if (prev && list.some((e) => e.id === prev)) return prev
          return principalId
        })
      })
    return () => {
      active = false
    }
  }, [open, psicologo?.id])

  const initKey = open
    ? `${sessaoInicial?.id ?? 'new'}|${pacienteFixo?.id ?? ''}|${defaultDateIso ?? ''}|${allowRecurrence ? '1' : '0'}`
    : null

  const selectablePacientes = useMemo(() => {
    if (isEditing) return pacientes
    return pacientes.filter((p) => p.status !== 'inativo')
  }, [isEditing, pacientes])

  useEffect(() => {
    if (!open || !initKey) {
      initializedKeyRef.current = null
      return
    }
    if (initializedKeyRef.current === initKey) {
      return
    }
    initializedKeyRef.current = initKey

    setError(null)
    setValorRoundingNotice(null)
    setConflictDetails(null)
    setConflictCheckboxAck(false)
    setExtremeDateWarning(null)
    setFutureStatusWarning(null)
    setZeroValueWarningOpen(false)
    setInactivePatientWarning(false)
    setEmptyEvolutionWarning(false)
    setPaidCancelWarning(null)
    setPaidEditWarning(null)
    setConfirmDiscardOpen(false)
    setConfirmDeleteOpen(false)
    setAiNotice(null)
    setAiError(null)
    setAiLimitMessage(null)

    if (sessaoInicial) {
      const existingDate = new Date(sessaoInicial.data_hora)
      const initData = Number.isNaN(existingDate.getTime())
        ? ''
        : formatDatePartFromDate(existingDate)
      const initHora = Number.isNaN(existingDate.getTime())
        ? ''
        : formatTimePartFromDate(existingDate)
      const initValor =
        sessaoInicial.valor !== null && sessaoInicial.valor !== undefined
          ? formatMonetaryInputBr(Number(sessaoInicial.valor))
          : ''
      setPacienteId(sessaoInicial.paciente_id)
      setDataText(initData)
      setHoraText(initHora)
      setDuracaoMinutos(String(sessaoInicial.duracao_minutos ?? 50))
      setModalidade(sessaoInicial.modalidade)
      setConsultorioEnderecoId(sessaoInicial.consultorio_endereco_id ?? '')
      setLinkTeleconsulta(sessaoInicial.link_teleconsulta ?? '')
      setStatus(sessaoInicial.status)
      setRecorrente(false)
      const initHumor = normalizeScaleValue(sessaoInicial.humor_escala)
      const initAnsiedade = normalizeScaleValue(sessaoInicial.ansiedade_escala)
      const initEmocoes = Array.isArray(sessaoInicial.emocoes) ? sessaoInicial.emocoes : []
      setHumorEscala(initHumor)
      setAnsiedadeEscala(initAnsiedade)
      setEmocoes(initEmocoes)
      setTemasAbordados(sessaoInicial.temas_abordados ?? '')
      setEvolucaoProntuario(sessaoInicial.evolucao_prontuario ?? '')
      setAnotacoesPrivadas(sessaoInicial.anotacoes_privadas ?? '')
      setPlanoAcaoCasa(sessaoInicial.plano_acao_casa ?? '')
      setProximaSessao(
        sessaoInicial.proxima_sessao ? isoDateTimeToBr(sessaoInicial.proxima_sessao) : '',
      )
      setValor(initValor)
      setCobrarFalta(Boolean(sessaoInicial.cobrar_falta))
      setStatusPagamento(sessaoInicial.status_pagamento)
      setFormaPagamento(sessaoInicial.forma_pagamento ?? '')
      setDataPagamento(isoDateToBr(sessaoInicial.data_pagamento))
      initialSnapshotRef.current = JSON.stringify({
        pacienteId: sessaoInicial.paciente_id,
        dataText: initData,
        horaText: initHora,
        duracaoMinutos: String(sessaoInicial.duracao_minutos ?? 50),
        modalidade: sessaoInicial.modalidade,
        status: sessaoInicial.status,
        humorEscala: initHumor,
        ansiedadeEscala: initAnsiedade,
        emocoes: initEmocoes,
        temasAbordados: sessaoInicial.temas_abordados ?? '',
        evolucaoProntuario: sessaoInicial.evolucao_prontuario ?? '',
        anotacoesPrivadas: sessaoInicial.anotacoes_privadas ?? '',
        planoAcaoCasa: sessaoInicial.plano_acao_casa ?? '',
        valor: initValor,
        statusPagamento: sessaoInicial.status_pagamento,
      })
      return
    }

    const selectedPatient = pacienteFixo ?? null
    const initialDate = defaultDateIso ? new Date(defaultDateIso) : new Date()
    const sched = getAttendanceSchedule(psicologo)
    const initData = formatDatePartFromDate(initialDate)
    let initHora = formatTimePartFromDate(initialDate)
    if (!defaultDateIso) {
      // Ao abrir Nova Sessão fora do expediente atual (ex.: à noite), sugere o início do expediente em vez da hora atual
      const spTime = parseTimeBr(initHora)
      const spMins = spTime ? spTime.hour * 60 + spTime.minute : 0
      if (spMins < sched.startMinutes || spMins > sched.endMinutes) {
        initHora = sched.startTime
      }
    }
    const initDur = String(psicologo?.duracao_sessao_padrao ?? 50)
    const defaultOfficeMod = normalizeModalidadePadrao(psicologo?.modalidade_sessao_padrao)
    const initMod: ModalidadeSessao =
      selectedPatient?.modalidade_preferida === 'presencial'
        ? 'presencial'
        : selectedPatient?.modalidade_preferida === 'online'
          ? 'online'
          : defaultOfficeMod
    const defaultPrice =
      selectedPatient?.valor_sessao ?? psicologo?.valor_sessao_padrao ?? null
    const initValor =
      defaultPrice !== null && defaultPrice !== undefined
        ? formatMonetaryInputBr(Number(defaultPrice))
        : ''

    setPacienteId(selectedPatient?.id ?? '')
    setDataText(initData)
    setHoraText(initHora)
    setDuracaoMinutos(initDur)
    setModalidade(initMod)
    setConsultorioEnderecoId('')
    setLinkTeleconsulta('')
    setStatus('agendada')
    setRecorrente(false)
    setRecorrenciaModo('quantidade')
    setQuantidadeSessoes('4')
    setRepetirAte(isoDateToBr(addDays(initialDate, 21).toISOString().slice(0, 10)))
    setHumorEscala(null)
    setAnsiedadeEscala(null)
    setEmocoes([])
    setTemasAbordados('')
    setEvolucaoProntuario('')
    setAnotacoesPrivadas('')
    setPlanoAcaoCasa('')
    setProximaSessao('')
    setValor(initValor)
    setCobrarFalta(false)
    setStatusPagamento('pendente')
    setFormaPagamento('')
    setDataPagamento('')
    initialSnapshotRef.current = JSON.stringify({
      pacienteId: selectedPatient?.id ?? '',
      dataText: initData,
      horaText: initHora,
      duracaoMinutos: initDur,
      modalidade: initMod,
      status: 'agendada',
      humorEscala: null,
      ansiedadeEscala: null,
      emocoes: [],
      temasAbordados: '',
      evolucaoProntuario: '',
      anotacoesPrivadas: '',
      planoAcaoCasa: '',
      valor: initValor,
      statusPagamento: 'pendente',
    })
  }, [open, initKey, sessaoInicial, pacienteFixo, pacientes, defaultDateIso, psicologo, allowRecurrence])

  // Limpa avisos de confirmação sempre que os campos correspondentes mudarem
  useEffect(() => {
    setConflictDetails(null)
    setConflictCheckboxAck(false)
    setExtremeDateWarning(null)
    setFutureStatusWarning(null)
    setPaidCancelWarning(null)
    setPaidEditWarning(null)
  }, [dataText, horaText, duracaoMinutos, recorrente, recorrenciaModo, quantidadeSessoes, repetirAte, status, statusPagamento, cobrarFalta])

  useEffect(() => {
    setZeroValueWarningOpen(false)
    setPaidEditWarning(null)
  }, [valor, statusPagamento, status])

  useEffect(() => {
    setEmptyEvolutionWarning(false)
  }, [evolucaoProntuario, status])

  const isDirty = useMemo(() => {
    if (!open || !initialSnapshotRef.current) return false
    const current = JSON.stringify({
      pacienteId,
      dataText,
      horaText,
      duracaoMinutos,
      modalidade,
      status,
      humorEscala,
      ansiedadeEscala,
      emocoes,
      temasAbordados,
      evolucaoProntuario,
      anotacoesPrivadas,
      planoAcaoCasa,
      valor,
      statusPagamento,
    })
    return current !== initialSnapshotRef.current
  }, [
    open,
    pacienteId,
    dataText,
    horaText,
    duracaoMinutos,
    modalidade,
    status,
    humorEscala,
    ansiedadeEscala,
    emocoes,
    temasAbordados,
    evolucaoProntuario,
    anotacoesPrivadas,
    planoAcaoCasa,
    valor,
    statusPagamento,
  ])

  // Separar agendar de atender:
  // - Nova sessão e editar sessão futura pedem só os dados do agendamento.
  // - Indicadores emocionais e registro clínico aparecem apenas no prontuário a partir do dia da consulta,
  //   e nunca em sessões canceladas ou com falta.
  const todaySpYmd = getTodaySaoPauloIso()
  const sessionSpYmd = parseDateBrToIso(dataText)
  const isFutureDaySession = Boolean(sessionSpYmd && sessionSpYmd > todaySpYmd)
  const hasConsultationDayArrived = Boolean(sessionSpYmd && sessionSpYmd <= todaySpYmd)
  const isCanceledOrAbsence = status === 'cancelada' || isAbsenceStatus(status)
  const showClinicalRecordSection =
    isEditing && isProntuarioContext && hasConsultationDayArrived && !isCanceledOrAbsence
  const hasSavedClinicalData = Boolean(
    normalizeScaleValue(humorEscala) !== null ||
      normalizeScaleValue(ansiedadeEscala) !== null ||
      emocoes.length > 0 ||
      temasAbordados.trim() ||
      evolucaoProntuario.trim() ||
      anotacoesPrivadas.trim() ||
      planoAcaoCasa.trim(),
  )

  useEffect(() => {
    if (!open || !isDirty || submitting) return
    function handleBeforeUnload(event: BeforeUnloadEvent) {
      event.preventDefault()
      event.returnValue = ''
    }
    window.addEventListener('beforeunload', handleBeforeUnload)
    return () => window.removeEventListener('beforeunload', handleBeforeUnload)
  }, [open, isDirty, submitting])

  function handleRequestClose() {
    if (isDirty && !submitting && !deleting) {
      setConfirmDiscardOpen(true)
      return
    }
    onClose()
  }

  const selectedPatientForDisplay = useMemo(() => {
    if (pacienteFixo) return pacienteFixo
    return pacientes.find((p) => p.id === pacienteId) ?? null
  }, [pacienteFixo, pacientes, pacienteId])

  const recurrenceDates = useMemo(() => {
    if (!allowRecurrence || isEditing || !recorrente) return [] as Date[]
    const base = buildLocalDateFromParts(dataText, horaText)
    if (!base) return [] as Date[]

    if (recorrenciaModo === 'quantidade') {
      const parsed = Number.parseInt(quantidadeSessoes, 10)
      if (!Number.isFinite(parsed) || parsed < 1) return [] as Date[]
      const count = Math.min(52, Math.max(1, parsed))
      return Array.from({ length: count }, (_, idx) => addDays(base, idx * 7))
    }

    const endIso = parseDateBrToIso(repetirAte)
    if (!endIso) return [] as Date[]
    const endLimit = new Date(`${endIso}T23:59:59`)
    if (Number.isNaN(endLimit.getTime()) || endLimit < base) return [] as Date[]

    const dates: Date[] = []
    for (let idx = 0; idx < 52; idx += 1) {
      const candidate = addDays(base, idx * 7)
      if (candidate > endLimit) break
      dates.push(candidate)
    }
    return dates
  }, [allowRecurrence, isEditing, recorrente, dataText, horaText, recorrenciaModo, quantidadeSessoes, repetirAte])

  if (!open) return null

  function handleSelectPatientChange(newId: string) {
    setPacienteId(newId)
    const found = pacientes.find((p) => p.id === newId)
    if (found) {
      if (found.valor_sessao !== null && found.valor_sessao !== undefined) {
        setValor(formatMonetaryInputBr(Number(found.valor_sessao)))
      } else if (
        psicologo?.valor_sessao_padrao !== null &&
        psicologo?.valor_sessao_padrao !== undefined
      ) {
        setValor(formatMonetaryInputBr(Number(psicologo.valor_sessao_padrao)))
      } else {
        setValor('')
      }
      if (found.modalidade_preferida === 'presencial') {
        setModalidade('presencial')
      } else if (found.modalidade_preferida === 'online') {
        setModalidade('online')
      } else {
        setModalidade(normalizeModalidadePadrao(psicologo?.modalidade_sessao_padrao))
      }
    }
  }

  function handleStatusChange(nextStatus: SessaoStatus) {
    setStatus(nextStatus)
    if (!isAbsenceStatus(nextStatus)) {
      setCobrarFalta(false)
    } else if (!isAbsenceStatus(status)) {
      // Ao marcar como falta, cobrança começa sempre desligada por padrão
      setCobrarFalta(false)
    }
  }

  function toggleEmocao(tag: string) {
    setEmocoes((prev) => (prev.includes(tag) ? prev.filter((item) => item !== tag) : [...prev, tag]))
  }

  async function handleEstruturarEvolucaoIA() {
    if (aiStructuring || aiStructuringLockRef.current) return
    if (isAiLimitReached && usoIA) {
      setAiError(null)
      setAiLimitMessage(
        usoIA.limite <= 0
          ? 'O uso do Assistente Clínico com IA está temporariamente desativado para esta conta.'
          : `Você atingiu o limite de ${usoIA.limite} gerações do Assistente IA neste mês. O contador renova automaticamente no dia 1º (${usoIA.proximaRenovacao}).`,
      )
      return
    }
    setAiError(null)
    setAiNotice(null)
    setAiLimitMessage(null)

    const rascunho = evolucaoProntuario.trim() || temasAbordados.trim()
    if (!rascunho) {
      setAiError(
        'Digite alguns tópicos rápidos nos temas abordados ou na evolução de prontuário antes de estruturar com IA.',
      )
      return
    }

    aiStructuringLockRef.current = true
    setAiStructuring(true)
    try {
      const parsedDuracao = Math.min(240, Math.max(15, Number.parseInt(duracaoMinutos, 10) || 50))
      // Envia estritamente dados anonimizados — nunca inclui nome do paciente nem anotações privadas
      const res = await estruturarEvolucaoIA({
        abordagem_psicologo:
          psicologo?.abordagem?.trim() || 'Terapia Cognitivo-Comportamental (TCC)',
        modalidade,
        duracao_minutos: parsedDuracao,
        humor_escala: humorEscala,
        ansiedade_escala: ansiedadeEscala,
        emocoes,
        temas_abordados: temasAbordados.trim() || null,
        topicos_rascunho: rascunho,
        plano_acao_casa_atual: planoAcaoCasa.trim() || null,
      })

      setEvolucaoProntuario(res.evolucao_prontuario)
      if (!temasAbordados.trim() && res.temas_sugeridos) {
        setTemasAbordados(res.temas_sugeridos)
      }
      if (!planoAcaoCasa.trim() && res.plano_acao_casa_sugerido) {
        setPlanoAcaoCasa(res.plano_acao_casa_sugerido)
      }
      setAiNotice(res.aviso_etico)
    } catch (err) {
      if (err instanceof AiLimitReachedError) {
        if (err.uso) setUsoIA(err.uso)
        setAiLimitMessage(err.message)
        setAiError(null)
      } else {
        setAiError(
          err instanceof Error
            ? err.message
            : 'Não foi possível estruturar a evolução com IA no momento.',
        )
      }
    } finally {
      aiStructuringLockRef.current = false
      setAiStructuring(false)
    }
  }

  function showValidationError(message: string) {
    setError(message)
    bodyScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' })
  }

  async function saveSession(options: {
    allowConflictOverride?: boolean
    allowExtremeDate?: boolean
    allowFutureCompleted?: boolean
    confirmZeroAsIsento?: boolean
    allowInactivePatient?: boolean
    allowEmptyEvolution?: boolean
    paidCancelAction?: TratamentoCancelamento
    allowPaidEdit?: boolean
  } = {}) {
    const {
      allowConflictOverride = false,
      allowExtremeDate = false,
      allowFutureCompleted = false,
      confirmZeroAsIsento = false,
      allowInactivePatient = false,
      allowEmptyEvolution = false,
      paidCancelAction,
      allowPaidEdit = false,
    } = options
    setError(null)

    const targetPacienteId = pacienteFixo?.id || pacienteId
    if (!targetPacienteId) {
      showValidationError('Selecione um paciente para registrar a sessão.')
      return
    }

    const targetPatientObj = pacienteFixo ?? pacientes.find((p) => p.id === targetPacienteId) ?? null
    if (!isEditing && targetPatientObj?.status === 'inativo' && !allowInactivePatient) {
      setInactivePatientWarning(true)
      bodyScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' })
      return
    }
    if (!dataText.trim() || !horaText.trim()) {
      showValidationError('Informe a data e o horário da sessão.')
      return
    }

    const baseDate = buildLocalDateFromParts(dataText, horaText)
    if (!baseDate) {
      showValidationError(
        'Data ou horário inválido. Use o formato dd/mm/aaaa na data e hh:mm no horário (ex.: 14/12/2026 e 09:00).',
      )
      return
    }

    // Validação clara de duração em português (evita mensagem genérica do navegador)
    const parsedDuracaoRaw = Number.parseInt(duracaoMinutos, 10)
    if (!Number.isFinite(parsedDuracaoRaw) || parsedDuracaoRaw < 15) {
      showValidationError('A duração mínima da sessão é 15 minutos.')
      return
    }
    if (parsedDuracaoRaw > 240) {
      showValidationError('A duração máxima da sessão é 240 minutos (4 horas).')
      return
    }
    const parsedDuracao = parsedDuracaoRaw

    // Validação de valor monetário (evita "numeric field overflow")
    const valorCheck = validateMonetaryValue(valor, MAX_SESSION_VALUE)
    if (valorCheck.error) {
      showValidationError(valorCheck.error)
      return
    }
    const parsedValor = valorCheck.value

    let parsedProximaIso: string | null = null
    if (proximaSessao.trim() !== '') {
      const parsedNext = parseDateTimeBrToDate(proximaSessao)
      if (!parsedNext) {
        showValidationError(
          'Data da próxima sessão inválida. Use o formato dd/mm/aaaa hh:mm ou deixe em branco.',
        )
        return
      }
      parsedProximaIso = parsedNext.toISOString()
    }

    let parsedDataPagIso: string | null = null
    if (dataPagamento.trim() !== '') {
      const parsedPayDate = parseDateBrToIso(dataPagamento)
      if (!parsedPayDate) {
        showValidationError('Data do pagamento inválida. Use o formato dd/mm/aaaa ou deixe em branco.')
        return
      }
      parsedDataPagIso = parsedPayDate
    }

    if (!isEditing && allowRecurrence && recorrente) {
      if (recurrenceDates.length < 2) {
        showValidationError(
          'Para repetir semanalmente, informe ao menos 2 sessões ou uma data final com pelo menos 7 dias após a primeira sessão.',
        )
        return
      }
    }

    // 1. Confirmação para data no passado ou mais de 1 ano no futuro
    const now = new Date()
    if (!allowExtremeDate) {
      const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0)
      const oneYearAhead = new Date(now)
      oneYearAhead.setFullYear(oneYearAhead.getFullYear() + 1)

      const isDateChangedWhenEditing =
        !isEditing ||
        !sessaoInicial ||
        Math.abs(baseDate.getTime() - new Date(sessaoInicial.data_hora).getTime()) > 60_000

      if (isDateChangedWhenEditing && baseDate < startOfToday) {
        setExtremeDateWarning({
          kind: 'past',
          dateLabel: formatShortDatePtBr(baseDate.toISOString()),
        })
        bodyScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' })
        return
      }
      if (isDateChangedWhenEditing && baseDate > oneYearAhead) {
        setExtremeDateWarning({
          kind: 'far_future',
          dateLabel: formatShortDatePtBr(baseDate.toISOString()),
        })
        bodyScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' })
        return
      }
    }

    // 2. Confirmação para valor R$ 0,00 (sessão gratuita/isenta)
    let effectiveStatusPagamento: StatusPagamentoSessao = statusPagamento
    if (confirmZeroAsIsento) {
      effectiveStatusPagamento = 'isento'
      setStatusPagamento('isento')
    } else if (
      parsedValor === 0 &&
      statusPagamento !== 'isento' &&
      statusPagamento !== 'pacote' &&
      !isNonBillableStatus(status)
    ) {
      setZeroValueWarningOpen(true)
      bodyScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' })
      return
    }

    // 3. Confirmação ao marcar sessão futura como Realizada ou Pago
    if (!allowFutureCompleted && baseDate.getTime() > now.getTime()) {
      const wantsRealizada = status === 'realizada'
      const wantsPago = effectiveStatusPagamento === 'pago'
      if (wantsRealizada || wantsPago) {
        setFutureStatusWarning({
          wantsRealizada,
          wantsPago,
          dateTimeLabel: `${formatShortDatePtBr(baseDate.toISOString())} às ${formatTimePtBr(
            baseDate.toISOString(),
          )}`,
        })
        bodyScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' })
        return
      }
    }

    // 3b. Permite salvar o registro da sessão aos poucos, sem travar por campo clínico ou indicador vazio
    void allowEmptyEvolution

    // 3c. Cancelar ou marcar como falta (não cobrada) uma sessão que JÁ FOI PAGA exige escolha explícita
    const originalReceived = sessaoInicial ? getSessionReceivedAmount(sessaoInicial) : 0
    const isCancelingPaidSession =
      isEditing &&
      sessaoInicial &&
      originalReceived > 0 &&
      (isNonBillableStatus(status) || (isAbsenceStatus(status) && !cobrarFalta))

    if (isCancelingPaidSession && !paidCancelAction) {
      setPaidCancelWarning({ paidAmount: originalReceived, targetStatus: status })
      bodyScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' })
      return
    }

    // 3d. Editar valor ou status financeiro de uma sessão já paga exige ciência + auditoria
    const oldValorNum = Number(sessaoInicial?.valor ?? 0)
    const newValorNum = parsedValor !== null && Number.isFinite(parsedValor) ? parsedValor : 0
    const isEditingPaidSessionValues =
      isEditing &&
      sessaoInicial &&
      !isCancelingPaidSession &&
      (sessaoInicial.status_pagamento === 'pago' || sessaoInicial.status_pagamento === 'parcial') &&
      (Math.abs(oldValorNum - newValorNum) >= 0.01 ||
        sessaoInicial.status_pagamento !== effectiveStatusPagamento)

    if (isEditingPaidSessionValues && !allowPaidEdit) {
      setPaidEditWarning({
        oldValor: oldValorNum,
        newValor: newValorNum,
        oldStatus: sessaoInicial.status_pagamento,
        newStatus: effectiveStatusPagamento,
      })
      bodyScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' })
      return
    }

    const candidateDates =
      !isEditing && allowRecurrence && recorrente ? recurrenceDates : [baseDate]

    setSubmitting(true)
    try {
      // 4. Verifica TODOS os conflitos com outras sessões ativas antes de salvar
      if (!allowConflictOverride && !isNonBillableStatus(status)) {
        const { data: existingRaw, error: checkErr } = await neon
          .from('sessoes')
          .select('id, paciente_id, data_hora, duracao_minutos, status')
          .neq('status', 'cancelada')
          .neq('status', 'remarcada')

        if (!checkErr && Array.isArray(existingRaw)) {
          const existingSessions = existingRaw as Pick<
            Sessao,
            'id' | 'paciente_id' | 'data_hora' | 'duracao_minutos' | 'status'
          >[]

          const patientNameMap = new Map<string, string>()
          for (const p of pacientes) patientNameMap.set(p.id, p.nome)
          if (pacienteFixo) patientNameMap.set(pacienteFixo.id, pacienteFixo.nome)

          const foundConflicts: ConflictDetail[] = []
          const seenConflictKeys = new Set<string>()
          const missingNameIds = new Set<string>()
          const conflictSessionPatientMap = new Map<string, string>()

          for (const candStart of candidateDates) {
            const candStartMs = candStart.getTime()
            const candEndMs = candStartMs + parsedDuracao * 60_000

            for (const ex of existingSessions) {
              if (isEditing && sessaoInicial && ex.id === sessaoInicial.id) continue
              const exStartMs = new Date(ex.data_hora).getTime()
              if (Number.isNaN(exStartMs)) continue
              const exDur = Number(ex.duracao_minutos) || 50
              const exEndMs = exStartMs + exDur * 60_000

              if (candStartMs < exEndMs && exStartMs < candEndMs) {
                const uniqueKey = `${ex.id}|${candStartMs}`
                if (seenConflictKeys.has(uniqueKey)) continue
                seenConflictKeys.add(uniqueKey)

                const samePatient = ex.paciente_id === targetPacienteId
                const knownName = patientNameMap.get(ex.paciente_id) ?? null
                if (!knownName && !samePatient) missingNameIds.add(ex.paciente_id)
                conflictSessionPatientMap.set(ex.id, ex.paciente_id)

                foundConflicts.push({
                  id: ex.id,
                  dateLabel: formatShortDatePtBr(ex.data_hora),
                  timeLabel: formatTimePtBr(ex.data_hora),
                  endTimeLabel: formatTimePtBr(new Date(exEndMs).toISOString()),
                  otherPatientName: knownName,
                  samePatient,
                  statusLabel: conflictStatusLabels[ex.status] ?? ex.status,
                })
              }
            }
          }

          if (foundConflicts.length > 0) {
            if (!privacyMode && missingNameIds.size > 0) {
              const { data: pacNames } = await neon
                .from('pacientes')
                .select('id, nome')
                .in('id', Array.from(missingNameIds))
              if (Array.isArray(pacNames)) {
                for (const row of pacNames as { id: string; nome: string }[]) {
                  patientNameMap.set(row.id, row.nome)
                }
                for (const c of foundConflicts) {
                  if (!c.otherPatientName && !c.samePatient) {
                    const pid = conflictSessionPatientMap.get(c.id)
                    if (pid) {
                      c.otherPatientName = patientNameMap.get(pid) ?? null
                    }
                  }
                }
              }
            }

            setConflictDetails(foundConflicts)
            setConflictCheckboxAck(false)
            setSubmitting(false)
            bodyScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' })
            return
          }
        }
      }

      const effectiveCobrarFalta = isAbsenceStatus(status) ? cobrarFalta : false

      // Calcula tratamento financeiro explícito para cancelamento de sessão paga + valor_recebido
      let finalStatusPagamento: StatusPagamentoSessao = effectiveStatusPagamento
      let finalValorRecebido: number | null =
        effectiveStatusPagamento === 'pago'
          ? parsedValor !== null && Number.isFinite(parsedValor)
            ? parsedValor
            : 0
          : effectiveStatusPagamento === 'parcial'
            ? Number(sessaoInicial?.valor_recebido ?? 0)
            : 0
      let finalTratamentoCancelamento: TratamentoCancelamento | null =
        sessaoInicial?.tratamento_cancelamento ?? null

      if (isCancelingPaidSession && paidCancelAction) {
        finalTratamentoCancelamento = paidCancelAction
        if (paidCancelAction === 'manter_receita') {
          finalStatusPagamento = sessaoInicial!.status_pagamento
          finalValorRecebido = originalReceived
        } else {
          finalStatusPagamento = 'isento'
          finalValorRecebido = 0
        }
      } else if (!isNonBillableStatus(status)) {
        finalTratamentoCancelamento = null
      }

      // Histórico de edição de evolução de prontuário (CFP)
      const trimmedEvolucao = evolucaoProntuario.trim() || null
      let evolucaoEditadaEm: string | null = sessaoInicial?.evolucao_editada_em ?? null
      let evolucaoHistorico: EvolucaoHistoricoEntry[] = Array.isArray(
        sessaoInicial?.evolucao_historico,
      )
        ? [...sessaoInicial.evolucao_historico]
        : []

      if (
        isEditing &&
        sessaoInicial &&
        sessaoInicial.evolucao_prontuario &&
        sessaoInicial.evolucao_prontuario.trim() !== (trimmedEvolucao ?? '')
      ) {
        const editedNowIso = new Date().toISOString()
        evolucaoEditadaEm = editedNowIso
        evolucaoHistorico = [
          ...evolucaoHistorico,
          {
            texto: sessaoInicial.evolucao_prontuario,
            editado_em: editedNowIso,
          },
        ]
      }

      // Se havia pedido de remarcação e uma nova data/horário foi sugerida, limpa o aviso vermelho
      // e deixa a sessão em "Aguardando confirmação" até o paciente confirmar (ou pedir nova remarcação).
      const hadRescheduleRequest =
        isEditing && sessaoInicial?.confirmacao_paciente_status === 'remarcacao_solicitada'
      const dateTimeChanged =
        isEditing &&
        sessaoInicial &&
        Math.abs(baseDate.getTime() - new Date(sessaoInicial.data_hora).getTime()) > 60_000
      const shouldClearRescheduleFlag =
        hadRescheduleRequest && (dateTimeChanged || status === 'aguardando_confirmacao')
      const finalStatusForSave: SessaoStatus =
        shouldClearRescheduleFlag &&
        (status === 'remarcada' || status === 'agendada' || status === 'confirmada')
          ? 'aguardando_confirmacao'
          : status

      const baseRecord = {
        ...(psicologo?.id ? { psicologo_id: psicologo.id } : {}),
        paciente_id: targetPacienteId,
        data_hora: baseDate.toISOString(),
        duracao_minutos: parsedDuracao,
        modalidade,
        consultorio_endereco_id:
          modalidade === 'presencial'
            ? consultorioEnderecoId ||
              consultorioEnderecos.find((e) => e.is_principal)?.id ||
              consultorioEnderecos[0]?.id ||
              null
            : null,
        link_teleconsulta: modalidade === 'online' ? linkTeleconsulta.trim() || null : null,
        status: finalStatusForSave,
        ...(shouldClearRescheduleFlag
          ? { confirmacao_paciente_status: null, confirmacao_paciente_em: null }
          : {}),
        cobrar_falta: effectiveCobrarFalta,
        tratamento_cancelamento: finalTratamentoCancelamento,
        humor_escala: isEditing ? normalizeScaleValue(humorEscala) : null,
        ansiedade_escala: isEditing ? normalizeScaleValue(ansiedadeEscala) : null,
        emocoes: isEditing ? emocoes : [],
        temas_abordados: isEditing ? temasAbordados.trim() || null : null,
        evolucao_prontuario: isEditing ? trimmedEvolucao : null,
        evolucao_editada_em: isEditing ? evolucaoEditadaEm : null,
        evolucao_historico: isEditing ? evolucaoHistorico : [],
        anotacoes_privadas: isEditing ? anotacoesPrivadas.trim() || null : null,
        plano_acao_casa: isEditing ? planoAcaoCasa.trim() || null : null,
        proxima_sessao: isEditing ? parsedProximaIso : null,
        valor: parsedValor !== null && Number.isFinite(parsedValor) ? parsedValor : null,
        valor_recebido: finalValorRecebido,
        status_pagamento: finalStatusPagamento,
        forma_pagamento: formaPagamento || null,
        data_pagamento:
          finalStatusPagamento === 'pago'
            ? parsedDataPagIso || getTodaySaoPauloIso()
            : parsedDataPagIso,
      }

      let saveReason: 'created' | 'updated' = 'created'
      if (isEditing && sessaoInicial) {
        const { data: updatedRows, error: updateErr } = await neon
          .from('sessoes')
          .update(baseRecord)
          .eq('id', sessaoInicial.id)
          .select('id')
        if (updateErr) throw new Error(updateErr.message)
        if (!updatedRows || updatedRows.length === 0) {
          throw new Error('Não foi possível atualizar a sessão. Tente novamente.')
        }
        saveReason = 'updated'

        // Aplica crédito ao paciente se psicólogo escolheu converter sessão paga cancelada em crédito
        if (isCancelingPaidSession && paidCancelAction === 'credito' && originalReceived > 0) {
          const { data: pacRow } = await neon
            .from('pacientes')
            .select('credito_saldo')
            .eq('id', targetPacienteId)
            .maybeSingle()
          const currentCredit = Number((pacRow as { credito_saldo?: number } | null)?.credito_saldo ?? 0)
          const nextCredit = Math.round((currentCredit + originalReceived) * 100) / 100
          await neon
            .from('pacientes')
            .update({ credito_saldo: nextCredit })
            .eq('id', targetPacienteId)
        }

        // Registra auditoria financeira quando há cancelamento de sessão paga ou edição de sessão paga
        if (psicologo?.id && isCancelingPaidSession && paidCancelAction) {
          await registrarAuditoriaFinanceira({
            psicologoId: psicologo.id,
            entidade: 'sessao',
            entidadeId: sessaoInicial.id,
            acao:
              paidCancelAction === 'estorno'
                ? 'estorno'
                : paidCancelAction === 'credito'
                  ? 'credito'
                  : 'cancelamento_pago',
            descricaoItem: `Sessão em ${formatShortDatePtBr(baseDate.toISOString())} (${
              targetPatientObj?.nome ?? 'Paciente'
            })`,
            usuarioNome: psicologo.nome,
            valorAnterior: originalReceived,
            valorNovo: paidCancelAction === 'manter_receita' ? originalReceived : 0,
            statusAnterior: sessaoInicial.status,
            statusNovo: status,
            detalhes:
              paidCancelAction === 'manter_receita'
                ? 'Sessão cancelada/falta com receita mantida por decisão do profissional.'
                : paidCancelAction === 'estorno'
                  ? `Estorno registrado no valor de ${formatCurrency(originalReceived)}.`
                  : `Valor de ${formatCurrency(originalReceived)} convertido em crédito para o paciente.`,
          })
        } else if (psicologo?.id && isEditingPaidSessionValues) {
          await registrarAuditoriaFinanceira({
            psicologoId: psicologo.id,
            entidade: 'sessao',
            entidadeId: sessaoInicial.id,
            acao: 'edicao',
            descricaoItem: `Sessão em ${formatShortDatePtBr(baseDate.toISOString())} (${
              targetPatientObj?.nome ?? 'Paciente'
            })`,
            usuarioNome: psicologo.nome,
            valorAnterior: oldValorNum,
            valorNovo: newValorNum,
            statusAnterior: sessaoInicial.status_pagamento,
            statusNovo: finalStatusPagamento,
            detalhes: `Alteração de sessão já paga (${formatCurrency(oldValorNum)} → ${formatCurrency(
              newValorNum,
            )}).`,
          })
        }
      } else if (allowRecurrence && recorrente) {
        const rows = recurrenceDates.map((d, idx) => ({
          ...baseRecord,
          data_hora: d.toISOString(),
          status: idx === 0 ? status : 'agendada',
          cobrar_falta: idx === 0 ? effectiveCobrarFalta : false,
          humor_escala: idx === 0 ? humorEscala : null,
          ansiedade_escala: idx === 0 ? ansiedadeEscala : null,
          emocoes: idx === 0 ? emocoes : [],
          evolucao_prontuario: idx === 0 ? baseRecord.evolucao_prontuario : null,
          anotacoes_privadas: idx === 0 ? baseRecord.anotacoes_privadas : null,
          status_pagamento:
            idx === 0
              ? effectiveStatusPagamento
              : effectiveStatusPagamento === 'isento'
                ? 'isento'
                : 'pendente',
          data_pagamento: idx === 0 ? baseRecord.data_pagamento : null,
        }))
        const { data: insertedRows, error: batchErr } = await neon
          .from('sessoes')
          .insert(rows)
          .select('id')
        if (batchErr) throw new Error(batchErr.message)
        if (!insertedRows || insertedRows.length === 0) {
          throw new Error('Nenhuma sessão recorrente foi registrada. Tente novamente.')
        }
      } else {
        const { data: insertedRows, error: insertErr } = await neon
          .from('sessoes')
          .insert(baseRecord)
          .select('id')
        if (insertErr) throw new Error(insertErr.message)
        if (!insertedRows || insertedRows.length === 0) {
          throw new Error('A sessão não pôde ser registrada. Tente novamente.')
        }
      }

      setConflictDetails(null)
      setExtremeDateWarning(null)
      setFutureStatusWarning(null)
      setZeroValueWarningOpen(false)
      emitToast(isEditing ? 'Sessão atualizada.' : 'Sessão agendada com sucesso.')
      onSaved(saveReason)
      onClose()
    } catch (err) {
      showValidationError(err instanceof Error ? err.message : 'Erro ao salvar a sessão.')
    } finally {
      setSubmitting(false)
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    await saveSession()
  }

  async function handleDeleteConfirmed() {
    if (!sessaoInicial || deleting) return
    setDeleting(true)
    setError(null)
    try {
      const { error: delErr } = await neon.from('sessoes').delete().eq('id', sessaoInicial.id)
      if (delErr) throw new Error(delErr.message)
      setConfirmDeleteOpen(false)
      emitToast('Sessão excluída.', 'info')
      onSaved('deleted')
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível excluir a sessão.')
    } finally {
      setDeleting(false)
    }
  }

  return (
    <div className="gp-backdrop-in fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-3 sm:p-5 backdrop-blur-[2px]">
      <div className="gp-modal-in flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-100 bg-gradient-to-r from-blue-950 via-blue-800 to-blue-700 px-6 py-4 text-white">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/15">
              <Calendar className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-display text-lg font-bold leading-tight">
                {!isEditing
                  ? 'Nova Sessão'
                  : showClinicalRecordSection
                    ? 'Registro da Sessão e Prontuário'
                    : 'Editar Agendamento'}
              </h2>
              <p className="text-xs text-blue-100">
                {pacienteFixo
                  ? `Paciente: ${maskPatientName(privacyMode, pacienteFixo.nome)}`
                  : 'Agendamento, modalidade, lembrete e pagamento'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleRequestClose}
            className="rounded-xl p-1.5 text-blue-100 hover:bg-white/15 hover:text-white cursor-pointer"
            aria-label="Fechar modal"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {confirmDiscardOpen && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-200 bg-amber-50 px-6 py-3 text-xs text-amber-950">
            <span className="font-semibold">
              Você tem alterações não salvas nesta sessão. Deseja descartar e fechar?
            </span>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => setConfirmDiscardOpen(false)}
                className="bg-white"
              >
                Continuar editando
              </Button>
              <Button
                type="button"
                size="sm"
                onClick={() => {
                  setConfirmDiscardOpen(false)
                  onClose()
                }}
                className="bg-rose-600 text-white hover:bg-rose-700"
              >
                Descartar e fechar
              </Button>
            </div>
          </div>
        )}

        {privacyMode && isEditing && showClinicalRecordSection ? (
          <div className="flex flex-1 flex-col items-center justify-center p-8 text-center space-y-4">
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-blue-50 text-blue-700">
              <EyeOff className="h-7 w-7" />
            </div>
            <div className="max-w-md space-y-1.5">
              <h3 className="font-display text-base font-bold text-slate-900">
                Prontuário e detalhes da sessão ocultos no Modo Privacidade
              </h3>
              <p className="text-sm text-slate-600">
                Para proteger o sigilo clínico, temas abordados, evolução de prontuário e anotações
                privadas não são carregados na tela enquanto o Modo Privacidade estiver ligado.
              </p>
            </div>
            <div className="flex flex-wrap justify-center gap-2">
              <Button type="button" variant="outline" onClick={onClose}>
                Fechar
              </Button>
              <Button type="button" onClick={() => setPrivacyMode(false)}>
                Desligar Modo Privacidade para editar sessão
              </Button>
            </div>
          </div>
        ) : (
        /* Body */
        <form onSubmit={handleSubmit} className="flex flex-1 flex-col overflow-hidden" noValidate>
          <div ref={bodyScrollRef} className="flex-1 overflow-y-auto px-6 py-5 space-y-6">
            {error && (
              <Alert tone="error" title="Não foi possível salvar">
                {error}
              </Alert>
            )}

            {extremeDateWarning && (
              <div
                role="alert"
                className="rounded-2xl border border-amber-300 bg-amber-50 p-4 text-amber-950 space-y-3 shadow-xs"
              >
                <div className="flex items-start gap-3">
                  <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
                  <div className="space-y-1 text-sm">
                    <p className="font-bold text-amber-950">
                      {extremeDateWarning.kind === 'past'
                        ? `Esta data está no passado (${extremeDateWarning.dateLabel}). É isso mesmo?`
                        : `Esta data está muito longe no futuro (${extremeDateWarning.dateLabel}, mais de 1 ano à frente). É isso mesmo?`}
                    </p>
                    <p className="text-xs text-amber-900/90">
                      Confira o ano digitado para evitar que a sessão fique em um mês distante da
                      sua agenda atual.
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap justify-end gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={(e) => {
                      e.preventDefault()
                      e.stopPropagation()
                      setExtremeDateWarning(null)
                      document.getElementById('ses-data')?.focus()
                    }}
                    disabled={submitting}
                    className="border-amber-300 bg-white text-amber-950 hover:bg-amber-100"
                  >
                    Voltar e corrigir data
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => {
                      setExtremeDateWarning(null)
                      void saveSession({ allowExtremeDate: true })
                    }}
                    disabled={submitting}
                    className="bg-amber-600 text-white hover:bg-amber-700"
                  >
                    Sim, salvar nesta data
                  </Button>
                </div>
              </div>
            )}

            {zeroValueWarningOpen && (
              <div
                role="alert"
                className="rounded-2xl border border-amber-300 bg-amber-50 p-4 text-amber-950 space-y-3 shadow-xs"
              >
                <div className="flex items-start gap-3">
                  <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
                  <div className="space-y-1 text-sm">
                    <p className="font-bold text-amber-950">
                      Valor R$ 0,00: esta sessão é gratuita/isenta?
                    </p>
                    <p className="text-xs text-amber-900/90">
                      Se confirmar, a sessão será marcada como <strong>Isento / Social</strong> (não
                      entra como pendente no Financeiro e não gera botão de recibo).
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap justify-end gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={(e) => {
                      e.preventDefault()
                      e.stopPropagation()
                      setZeroValueWarningOpen(false)
                      document.getElementById('ses-valor')?.focus()
                    }}
                    disabled={submitting}
                    className="border-amber-300 bg-white text-amber-950 hover:bg-amber-100"
                  >
                    Voltar e corrigir valor
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => {
                      setZeroValueWarningOpen(false)
                      void saveSession({
                        allowExtremeDate: true,
                        confirmZeroAsIsento: true,
                      })
                    }}
                    disabled={submitting}
                    className="bg-amber-600 text-white hover:bg-amber-700"
                  >
                    Sim, marcar como Isento / Social
                  </Button>
                </div>
              </div>
            )}

            {futureStatusWarning && (
              <div
                role="alert"
                className="rounded-2xl border border-amber-300 bg-amber-50 p-4 text-amber-950 space-y-3 shadow-xs"
              >
                <div className="flex items-start gap-3">
                  <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
                  <div className="space-y-1 text-sm">
                    <p className="font-bold text-amber-950">
                      Esta sessão ainda não aconteceu ({futureStatusWarning.dateTimeLabel}). Marcar
                      como{' '}
                      {futureStatusWarning.wantsRealizada && futureStatusWarning.wantsPago
                        ? 'realizada e paga'
                        : futureStatusWarning.wantsRealizada
                          ? 'realizada'
                          : 'paga'}{' '}
                      mesmo assim?
                    </p>
                    <p className="text-xs text-amber-900/90">
                      Para agendamentos futuros, normalmente usa-se status{' '}
                      <strong>Agendada</strong> e pagamento <strong>Pendente</strong>.
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap justify-end gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={(e) => {
                      e.preventDefault()
                      e.stopPropagation()
                      setFutureStatusWarning(null)
                      document.getElementById('ses-status')?.focus()
                    }}
                    disabled={submitting}
                    className="border-amber-300 bg-white text-amber-950 hover:bg-amber-100"
                  >
                    Voltar e ajustar
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => {
                      setFutureStatusWarning(null)
                      void saveSession({
                        allowExtremeDate: true,
                        allowFutureCompleted: true,
                        confirmZeroAsIsento: statusPagamento === 'isento',
                      })
                    }}
                    disabled={submitting}
                    className="bg-amber-600 text-white hover:bg-amber-700"
                  >
                    Sim, salvar mesmo assim
                  </Button>
                </div>
              </div>
            )}

            {inactivePatientWarning && (
              <div
                role="alert"
                className="rounded-2xl border border-amber-300 bg-amber-50 p-4 text-amber-950 space-y-3 shadow-xs"
              >
                <div className="flex items-start gap-3">
                  <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
                  <div className="space-y-1 text-sm">
                    <p className="font-bold text-amber-950">
                      Este paciente está marcado como Inativo. Criar sessão e cobrança mesmo assim?
                    </p>
                    <p className="text-xs text-amber-900/90">
                      Registrar uma nova sessão para um paciente inativo criará agendamento e
                      lançamento financeiro. Se o atendimento foi retomado, considere reativar o
                      cadastro do paciente.
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap justify-end gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={(e) => {
                      e.preventDefault()
                      e.stopPropagation()
                      setInactivePatientWarning(false)
                    }}
                    disabled={submitting}
                    className="border-amber-300 bg-white text-amber-950 hover:bg-amber-100"
                  >
                    Voltar
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => {
                      setInactivePatientWarning(false)
                      void saveSession({ allowInactivePatient: true })
                    }}
                    disabled={submitting}
                    className="bg-amber-600 text-white hover:bg-amber-700"
                  >
                    Sim, registrar sessão mesmo assim
                  </Button>
                </div>
              </div>
            )}

            {emptyEvolutionWarning && (
              <div
                role="alert"
                className="rounded-2xl border border-amber-300 bg-amber-50 p-4 text-amber-950 space-y-3 shadow-xs"
              >
                <div className="flex items-start gap-3">
                  <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
                  <div className="space-y-1 text-sm">
                    <p className="font-bold text-amber-950">
                      Sessão marcada como Realizada sem texto de evolução de prontuário
                    </p>
                    <p className="text-xs text-amber-900/90">
                      Conforme a Resolução CFP nº 001/2009, recomenda-se registrar a evolução de
                      cada sessão realizada. Deseja preencher agora ou salvar mesmo assim?
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap justify-end gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={(e) => {
                      e.preventDefault()
                      e.stopPropagation()
                      setEmptyEvolutionWarning(false)
                      document.getElementById('ses-evolucao')?.focus()
                    }}
                    disabled={submitting}
                    className="border-amber-300 bg-white text-amber-950 hover:bg-amber-100"
                  >
                    Voltar e preencher evolução
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => {
                      setEmptyEvolutionWarning(false)
                      void saveSession({
                        allowInactivePatient: true,
                        allowExtremeDate: true,
                        allowFutureCompleted: true,
                        allowEmptyEvolution: true,
                        confirmZeroAsIsento: statusPagamento === 'isento',
                      })
                    }}
                    disabled={submitting}
                    className="bg-amber-600 text-white hover:bg-amber-700"
                  >
                    Salvar sem evolução
                  </Button>
                </div>
              </div>
            )}

            {paidCancelWarning && (
              <div
                role="alert"
                className="rounded-2xl border border-rose-300 bg-rose-50 p-4 text-rose-950 space-y-3 shadow-xs"
              >
                <div className="flex items-start gap-3">
                  <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
                  <div className="space-y-1 text-sm">
                    <p className="font-bold text-rose-950">
                      Esta sessão já possui pagamento registrado (
                      {formatCurrency(paidCancelWarning.paidAmount)}). O que deseja fazer com esse
                      valor?
                    </p>
                    <p className="text-xs text-rose-900/90">
                      Para nunca apagar receita silenciosamente, escolha abaixo o destino do valor
                      já pago. A decisão será registrada no histórico financeiro.
                    </p>
                  </div>
                </div>
                <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:justify-end">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={(e) => {
                      e.preventDefault()
                      e.stopPropagation()
                      setPaidCancelWarning(null)
                    }}
                    disabled={submitting}
                    className="bg-white"
                  >
                    Voltar sem alterar
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setPaidCancelWarning(null)
                      void saveSession({
                        allowInactivePatient: true,
                        allowExtremeDate: true,
                        allowFutureCompleted: true,
                        allowEmptyEvolution: true,
                        paidCancelAction: 'manter_receita',
                      })
                    }}
                    disabled={submitting}
                    className="border-emerald-300 bg-emerald-50 text-emerald-900 hover:bg-emerald-100"
                  >
                    Manter como receita
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setPaidCancelWarning(null)
                      void saveSession({
                        allowInactivePatient: true,
                        allowExtremeDate: true,
                        allowFutureCompleted: true,
                        allowEmptyEvolution: true,
                        paidCancelAction: 'credito',
                      })
                    }}
                    disabled={submitting}
                    className="border-blue-300 bg-blue-50 text-blue-900 hover:bg-blue-100"
                  >
                    Virar crédito do paciente
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => {
                      setPaidCancelWarning(null)
                      void saveSession({
                        allowInactivePatient: true,
                        allowExtremeDate: true,
                        allowFutureCompleted: true,
                        allowEmptyEvolution: true,
                        paidCancelAction: 'estorno',
                      })
                    }}
                    disabled={submitting}
                    className="bg-rose-600 text-white hover:bg-rose-700"
                  >
                    Registrar estorno
                  </Button>
                </div>
              </div>
            )}

            {paidEditWarning && (
              <div
                role="alert"
                className="rounded-2xl border border-amber-300 bg-amber-50 p-4 text-amber-950 space-y-3 shadow-xs"
              >
                <div className="flex items-start gap-3">
                  <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
                  <div className="space-y-1 text-sm">
                    <p className="font-bold text-amber-950">
                      Alteração financeira em sessão já paga
                    </p>
                    <p className="text-xs text-amber-900/90">
                      Você está alterando o valor/status desta sessão já quitada (
                      {formatCurrency(paidEditWarning.oldValor)} →{' '}
                      {formatCurrency(paidEditWarning.newValor)}). A mudança será registrada no
                      histórico de auditoria financeira, e reemitir o recibo gerará uma nova versão
                      marcada como retificação.
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap justify-end gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={(e) => {
                      e.preventDefault()
                      e.stopPropagation()
                      setPaidEditWarning(null)
                    }}
                    disabled={submitting}
                    className="border-amber-300 bg-white text-amber-950 hover:bg-amber-100"
                  >
                    Voltar e revisar
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => {
                      setPaidEditWarning(null)
                      void saveSession({
                        allowInactivePatient: true,
                        allowExtremeDate: true,
                        allowFutureCompleted: true,
                        allowEmptyEvolution: true,
                        allowPaidEdit: true,
                      })
                    }}
                    disabled={submitting}
                    className="bg-amber-600 text-white hover:bg-amber-700"
                  >
                    Confirmar alteração auditada
                  </Button>
                </div>
              </div>
            )}

            {conflictDetails && conflictDetails.length > 0 && (
              <div
                role="alert"
                className="rounded-2xl border border-amber-300 bg-amber-50 p-4 text-amber-950 space-y-3 shadow-xs"
              >
                <div className="flex items-start gap-3">
                  <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
                  <div className="space-y-2 text-sm flex-1 min-w-0">
                    <p className="font-bold text-amber-950">
                      {conflictDetails.length === 1
                        ? 'Você já tem 1 sessão em conflito neste horário:'
                        : `Você já tem ${conflictDetails.length} sessões em conflito neste horário:`}
                    </p>
                    <ul className="space-y-1 rounded-xl border border-amber-200/90 bg-white/80 p-2.5 text-xs text-amber-950">
                      {conflictDetails.map((c, idx) => (
                        <li key={`${c.id}-${idx}`} className="flex flex-wrap items-center gap-1.5">
                          <span className="font-bold">
                            {c.dateLabel} ({c.timeLabel}–{c.endTimeLabel})
                          </span>
                          <span>•</span>
                          <span>
                            {privacyMode
                              ? 'Paciente oculto'
                              : c.samePatient
                                ? 'Este mesmo paciente'
                                : c.otherPatientName || 'Outro paciente'}
                          </span>
                          <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-900">
                            {c.statusLabel}
                          </span>
                        </li>
                      ))}
                    </ul>
                    <label className="flex items-start gap-2 text-xs font-semibold text-amber-950 cursor-pointer pt-1">
                      <input
                        type="checkbox"
                        checked={conflictCheckboxAck}
                        onChange={(e) => setConflictCheckboxAck(e.target.checked)}
                        className="mt-0.5 h-4 w-4 rounded border-amber-400 text-blue-700"
                      />
                      <span>
                        Estou ciente {conflictDetails.length === 1 ? 'do conflito' : `dos ${conflictDetails.length} conflitos`} acima e desejo marcar mesmo assim
                      </span>
                    </label>
                  </div>
                </div>
                <div className="flex flex-wrap justify-end gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={(e) => {
                      e.preventDefault()
                      e.stopPropagation()
                      setConflictDetails(null)
                      setConflictCheckboxAck(false)
                      document.getElementById('ses-hora')?.focus()
                    }}
                    disabled={submitting}
                    className="border-amber-300 bg-white text-amber-950 hover:bg-amber-100"
                  >
                    Voltar e trocar horário
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    onClick={() =>
                      void saveSession({
                        allowConflictOverride: true,
                        allowExtremeDate: true,
                        allowFutureCompleted: true,
                        allowInactivePatient: true,
                        allowEmptyEvolution: true,
                        allowPaidEdit: true,
                        confirmZeroAsIsento: statusPagamento === 'isento',
                      })
                    }
                    disabled={submitting || !conflictCheckboxAck}
                    className="bg-amber-600 text-white hover:bg-amber-700"
                  >
                    {submitting ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        Salvando...
                      </>
                    ) : (
                      'Marcar mesmo assim'
                    )}
                  </Button>
                </div>
              </div>
            )}

            {/* Dados da Sessão */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {!pacienteFixo && (
                <div className="sm:col-span-2 lg:col-span-3">
                  <Label htmlFor="ses-paciente">Paciente *</Label>
                  <Select
                    id="ses-paciente"
                    value={pacienteId}
                    onChange={(e) => handleSelectPatientChange(e.target.value)}
                    required
                    disabled={submitting}
                  >
                    <option value="">Selecione o paciente...</option>
                    {selectablePacientes.map((p, idx) => (
                      <option key={p.id} value={p.id}>
                        {privacyMode ? `Paciente oculto #${idx + 1}` : p.nome}
                      </option>
                    ))}
                  </Select>
                </div>
              )}

              <div className="grid grid-cols-5 gap-2">
                <div className="col-span-3">
                  <Label htmlFor="ses-data">Data *</Label>
                  <Input
                    id="ses-data"
                    type="text"
                    inputMode="numeric"
                    maxLength={10}
                    placeholder="dd/mm/aaaa"
                    value={dataText}
                    onChange={(e) => setDataText(formatDateBrInput(e.target.value))}
                    onPaste={(e) => {
                      e.preventDefault()
                      const pasted = e.clipboardData.getData('text').trim()
                      const fullParsed = parseDateTimeBrToDate(pasted)
                      if (fullParsed) {
                        setDataText(formatDatePartFromDate(fullParsed))
                        setHoraText(formatTimePartFromDate(fullParsed))
                        return
                      }
                      setDataText(formatDateBrInput(pasted))
                    }}
                    required
                    disabled={submitting}
                  />
                </div>
                <div className="col-span-2">
                  <Label htmlFor="ses-hora">Horário *</Label>
                  <Input
                    id="ses-hora"
                    type="text"
                    inputMode="numeric"
                    maxLength={5}
                    placeholder="hh:mm"
                    value={horaText}
                    onChange={(e) => setHoraText(formatTimeBrInput(e.target.value))}
                    onBlur={() => {
                      if (horaText.trim()) {
                        const parsed = parseTimeBr(horaText)
                        if (parsed) {
                          setHoraText(
                            `${String(parsed.hour).padStart(2, '0')}:${String(parsed.minute).padStart(2, '0')}`,
                          )
                        } else {
                          setHoraText(formatTimeShortcut(horaText))
                        }
                      }
                    }}
                    onPaste={(e) => {
                      e.preventDefault()
                      const pasted = e.clipboardData.getData('text').trim()
                      const fullParsed = parseDateTimeBrToDate(pasted)
                      if (fullParsed) {
                        setDataText(formatDatePartFromDate(fullParsed))
                        setHoraText(formatTimePartFromDate(fullParsed))
                        return
                      }
                      setHoraText(formatTimeBrInput(pasted))
                    }}
                    required
                    disabled={submitting}
                  />
                </div>
              </div>

              {(() => {
                const candidate = buildLocalDateFromParts(dataText, horaText)
                if (!candidate) return null
                const check = isDateTimeWithinAttendanceSchedule(candidate, psicologo)
                if (check.inSchedule) return null
                const sched = getAttendanceSchedule(psicologo)
                const diasLabels = DIAS_SEMANA_OPTIONS.filter((opt) => sched.days.includes(opt.day))
                  .map((opt) => opt.short)
                  .join(', ')
                return (
                  <p className="sm:col-span-2 lg:col-span-3 rounded-xl border border-amber-200 bg-amber-50/70 px-3 py-2 text-xs text-amber-900">
                    {check.reason === 'dia' ? (
                      <>
                        <strong>Atenção:</strong> o dia escolhido ({dataText}) está fora dos seus
                        dias de atendimento configurados ({diasLabels}). Você pode agendar
                        normalmente se for um encaixe.
                      </>
                    ) : (
                      <>
                        <strong>Atenção:</strong> o horário da sessão ({horaText}) está fora do seu
                        expediente configurado ({sched.startTime} às {sched.endTime}, horário de
                        Brasília). Você pode agendar normalmente se for um encaixe.
                      </>
                    )}
                  </p>
                )
              })()}

              {isEditing &&
                sessaoInicial &&
                (status === 'agendada' ||
                  status === 'confirmada' ||
                  status === 'aguardando_confirmacao') && (
                  <div className="sm:col-span-2 lg:col-span-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-blue-200/80 bg-blue-50/50 px-3.5 py-2.5">
                    <div className="text-xs text-blue-950">
                      <span className="font-semibold">Link de confirmação em 1 clique:</span>{' '}
                      <span className="text-blue-800/85">
                        envie ao paciente para confirmar presença ou solicitar remarcação.
                      </span>
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={copyingConfirmLink}
                      onClick={async () => {
                        setCopyingConfirmLink(true)
                        try {
                          const res = await copySessionConfirmationLink(sessaoInicial)
                          if (res.ok) {
                            setCopiedConfirmLink(true)
                            window.setTimeout(() => setCopiedConfirmLink(false), 2600)
                          } else {
                            setError(
                              'Não foi possível copiar o link de confirmação agora. Tente novamente.',
                            )
                          }
                        } finally {
                          setCopyingConfirmLink(false)
                        }
                      }}
                      className="border-blue-200 bg-white text-blue-800 hover:bg-blue-50"
                    >
                      {copyingConfirmLink ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : copiedConfirmLink ? (
                        <Check className="h-3.5 w-3.5 text-emerald-600" />
                      ) : (
                        <Link2 className="h-3.5 w-3.5" />
                      )}
                      {copiedConfirmLink ? 'Link copiado!' : 'Copiar link de confirmação'}
                    </Button>
                  </div>
                )}

              <div>
                <Label htmlFor="ses-duracao">Duração (minutos)</Label>
                <Input
                  id="ses-duracao"
                  type="number"
                  min={15}
                  max={240}
                  step={5}
                  value={duracaoMinutos}
                  onChange={(e) => setDuracaoMinutos(e.target.value)}
                  disabled={submitting}
                />
              </div>

              <div>
                <Label htmlFor="ses-status">Status da sessão</Label>
                <Select
                  id="ses-status"
                  value={status}
                  onChange={(e) => handleStatusChange(e.target.value as SessaoStatus)}
                  disabled={submitting}
                >
                  {SESSAO_STATUS_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </Select>
              </div>

              <div>
                <Label htmlFor="ses-modalidade">Modalidade</Label>
                <Select
                  id="ses-modalidade"
                  value={modalidade}
                  onChange={(e) => setModalidade(e.target.value as ModalidadeSessao)}
                  disabled={submitting}
                >
                  <option value="online">Online (Teleconsulta)</option>
                  <option value="presencial">Presencial</option>
                </Select>
              </div>

              {modalidade === 'online' && (
                <div className="sm:col-span-2">
                  <Label htmlFor="ses-link">Link da teleconsulta (Meet, Zoom, etc.)</Label>
                  <div className="relative">
                    <Video className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <Input
                      id="ses-link"
                      type="url"
                      placeholder="https://meet.google.com/..."
                      value={linkTeleconsulta}
                      onChange={(e) => setLinkTeleconsulta(e.target.value)}
                      className="pl-10"
                      disabled={submitting}
                    />
                  </div>
                </div>
              )}

              {modalidade === 'presencial' && (
                <div className="sm:col-span-2">
                  <Label htmlFor="ses-consultorio-endereco">Local do atendimento (consultório)</Label>
                  {consultorioEnderecos.length > 0 ? (
                    <div className="relative">
                      <MapPin className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                      <Select
                        id="ses-consultorio-endereco"
                        value={consultorioEnderecoId}
                        onChange={(e) => setConsultorioEnderecoId(e.target.value)}
                        className="pl-10"
                        disabled={submitting}
                      >
                        {consultorioEnderecos.map((end) => (
                          <option key={end.id} value={end.id}>
                            {end.nome_local}
                            {end.is_principal ? ' (Principal)' : ''}: {end.endereco_completo}
                          </option>
                        ))}
                      </Select>
                    </div>
                  ) : (
                    <p className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-600">
                      Nenhum endereço cadastrado ainda. Você pode cadastrar seus locais em{' '}
                      <strong>Configurações → Consultório / Endereços</strong> para exibir nos
                      lembretes e na confirmação.
                    </p>
                  )}
                </div>
              )}
            </div>

            {/* Opção explícita de cobrança quando status for Falta */}
            {isAbsenceStatus(status) && (
              <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-4">
                <label className="flex items-start gap-3 cursor-pointer">
                  <input
                    id="ses-cobrar-falta"
                    type="checkbox"
                    checked={cobrarFalta}
                    onChange={(e) => setCobrarFalta(e.target.checked)}
                    disabled={submitting}
                    className="mt-0.5 h-4 w-4 rounded border-amber-400 text-blue-700 focus:ring-blue-600"
                  />
                  <div>
                    <span className="block text-sm font-semibold text-amber-950">
                      Cobrar esta falta
                    </span>
                    <span className="block text-xs text-amber-900/80 mt-0.5">
                      Desligado por padrão. Faltas não cobradas não entram no total &ldquo;A
                      receber&rdquo; do Financeiro.
                    </span>
                  </div>
                </label>
              </div>
            )}

            {/* Recorrência Semanal (apenas novos agendamentos) */}
            {allowRecurrence && !isEditing && (
              <div className="rounded-2xl border border-blue-100 bg-blue-50/50 p-4 space-y-3">
                <label className="flex items-center gap-2.5 cursor-pointer">
                  <input
                    id="ses-recorrente"
                    type="checkbox"
                    checked={recorrente}
                    onChange={(e) => {
                      const checked = e.target.checked
                      setRecorrente(checked)
                      if (checked && !repetirAte) {
                        const base = buildLocalDateFromParts(dataText, horaText)
                        if (base) {
                          setRepetirAte(isoDateToBr(addDays(base, 21).toISOString().slice(0, 10)))
                        }
                      }
                    }}
                    disabled={submitting}
                    className="h-4 w-4 rounded border-slate-300 text-blue-700 focus:ring-blue-600"
                  />
                  <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-blue-950">
                    <Repeat className="h-4 w-4 text-blue-700" />
                    Repetir semanalmente no mesmo dia e horário
                  </span>
                </label>

                {recorrente && (
                  <div className="space-y-3 border-t border-blue-100 pt-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <div className="inline-flex rounded-xl bg-white p-1 border border-blue-100">
                        <button
                          type="button"
                          onClick={() => setRecorrenciaModo('quantidade')}
                          className={cn(
                            'rounded-lg px-3 py-1.5 text-xs font-semibold transition-all cursor-pointer',
                            recorrenciaModo === 'quantidade'
                              ? 'bg-blue-700 text-white shadow-xs'
                              : 'text-slate-600 hover:text-blue-900',
                          )}
                        >
                          Quantidade de sessões
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setRecorrenciaModo('ate_data')
                            if (!repetirAte) {
                              const base = buildLocalDateFromParts(dataText, horaText)
                              if (base) {
                                const qtd = Math.max(2, Number.parseInt(quantidadeSessoes, 10) || 4)
                                setRepetirAte(
                                  isoDateToBr(addDays(base, (qtd - 1) * 7).toISOString().slice(0, 10)),
                                )
                              }
                            }
                          }}
                          className={cn(
                            'rounded-lg px-3 py-1.5 text-xs font-semibold transition-all cursor-pointer',
                            recorrenciaModo === 'ate_data'
                              ? 'bg-blue-700 text-white shadow-xs'
                              : 'text-slate-600 hover:text-blue-900',
                          )}
                        >
                          Repetir até
                        </button>
                      </div>

                      {recorrenciaModo === 'quantidade' ? (
                        <div className="flex flex-wrap items-center gap-2">
                          <label
                            htmlFor="ses-recorrencia-qtd"
                            className="text-xs font-medium text-slate-700"
                          >
                            Quantidade:
                          </label>
                          <Input
                            id="ses-recorrencia-qtd"
                            type="number"
                            min={2}
                            max={52}
                            value={quantidadeSessoes}
                            onChange={(e) => setQuantidadeSessoes(e.target.value)}
                            disabled={submitting}
                            className="h-9 w-24 text-xs bg-white"
                          />
                          <div className="flex items-center gap-1">
                            {[4, 8, 12].map((preset) => (
                              <button
                                key={preset}
                                type="button"
                                onClick={() => setQuantidadeSessoes(String(preset))}
                                className={cn(
                                  'rounded-lg px-2 py-1 text-[11px] font-semibold transition-colors cursor-pointer',
                                  quantidadeSessoes === String(preset)
                                    ? 'bg-blue-700 text-white'
                                    : 'bg-white text-blue-800 ring-1 ring-blue-200 hover:bg-blue-100',
                                )}
                              >
                                {preset}x
                              </button>
                            ))}
                          </div>
                        </div>
                      ) : (
                        <div className="flex items-center gap-2">
                          <label
                            htmlFor="ses-recorrencia-ate"
                            className="text-xs font-medium text-slate-700"
                          >
                            Data final:
                          </label>
                          <Input
                            id="ses-recorrencia-ate"
                            type="text"
                            inputMode="numeric"
                            maxLength={10}
                            placeholder="dd/mm/aaaa"
                            value={repetirAte}
                            onChange={(e) => setRepetirAte(formatDateBrInput(e.target.value))}
                            onPaste={(e) => {
                              e.preventDefault()
                              setRepetirAte(formatDateBrInput(e.clipboardData.getData('text')))
                            }}
                            disabled={submitting}
                            className="h-9 w-36 text-xs bg-white"
                          />
                        </div>
                      )}
                    </div>

                    {recurrenceDates.length >= 2 ? (
                      <div className="rounded-xl border border-blue-200 bg-white/90 px-3.5 py-2.5 text-xs font-medium text-blue-950">
                        Serão criadas <strong>{recurrenceDates.length} sessões</strong>, de{' '}
                        <strong>
                          {formatShortDatePtBr(recurrenceDates[0].toISOString())}
                        </strong>{' '}
                        a{' '}
                        <strong>
                          {formatShortDatePtBr(
                            recurrenceDates[recurrenceDates.length - 1].toISOString(),
                          )}
                        </strong>
                        .
                      </div>
                    ) : (
                      <div className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2 text-xs text-amber-900">
                        Informe ao menos 2 sessões ou uma data final pelo menos 7 dias após a
                        primeira sessão.
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Atalho discreto na Agenda para abrir o prontuário a partir do dia da consulta */}
            {isEditing && !isProntuarioContext && hasConsultationDayArrived && !isCanceledOrAbsence && pacienteId && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-blue-200/80 bg-blue-50/50 px-4 py-3 text-xs text-blue-950">
                <span>
                  O registro da consulta (indicadores emocionais e evolução CFP) fica dentro do
                  prontuário do paciente.
                </span>
                <Link
                  to={`/pacientes/${pacienteId}?tab=sessoes`}
                  onClick={onClose}
                  className="shrink-0 font-semibold text-blue-700 underline hover:text-blue-900"
                >
                  Abrir prontuário
                </Link>
              </div>
            )}

            {/* Aviso calmo quando uma sessão com registro salvo foi remarcada para data futura ou cancelada/falta */}
            {isEditing && isProntuarioContext && !showClinicalRecordSection && hasSavedClinicalData && (
              <div className="rounded-2xl border border-blue-200/80 bg-blue-50/50 px-4 py-3 text-xs text-blue-950 leading-relaxed">
                {isFutureDaySession
                  ? 'Esta sessão está agendada para uma data futura. Os indicadores emocionais e o registro da consulta já preenchidos continuam salvos e voltam a aparecer automaticamente a partir do dia do atendimento.'
                  : 'Sessões canceladas ou com falta não pedem indicadores emocionais. Caso o status volte ao normal no dia do atendimento, os dados já preenchidos permanecem guardados.'}
              </div>
            )}

            {/* Indicadores Emocionais e Registro da Consulta — apenas no prontuário a partir do dia da consulta */}
            {showClinicalRecordSection && (
            <>
            {/* Indicadores Emocionais */}
            <div className="rounded-2xl border border-slate-200/80 bg-slate-50/60 p-4 sm:p-5 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="font-display text-sm font-bold text-slate-900">
                    Indicadores Emocionais da Sessão
                  </h3>
                  <p className="text-xs text-slate-500">
                    Alimentam automaticamente o gráfico de evolução emocional do paciente.
                  </p>
                </div>
              </div>

              {/* Escalas separadas verticalmente e diferenciadas por cor e ícone para evitar troca acidental */}
              <div className="space-y-3.5">
                {/* Escala de Humor — Azul */}
                <div className="rounded-2xl border border-blue-200/90 bg-blue-50/60 p-4 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-blue-700 text-white">
                        <Smile className="h-4 w-4" />
                      </span>
                      <div>
                        <p className="text-sm font-bold text-blue-950 leading-tight">
                          Escala de Humor (1 a 10)
                        </p>
                        <p className="text-[11px] text-blue-800/80">
                          1 = Muito baixo / deprimido • 10 = Excelente / estável
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <span
                        className={cn(
                          'rounded-full px-3 py-1 text-xs font-bold',
                          humorEscala !== null
                            ? 'bg-blue-700 text-white shadow-xs'
                            : 'bg-white text-slate-500 ring-1 ring-slate-200',
                        )}
                      >
                        {humorEscala !== null ? `Humor: ${humorEscala}/10` : 'Não informado'}
                      </span>
                      {humorEscala !== null && (
                        <button
                          type="button"
                          onClick={() => setHumorEscala(null)}
                          className="text-xs font-medium text-blue-700 hover:text-blue-900 underline cursor-pointer"
                        >
                          Limpar
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="grid grid-cols-10 gap-1.5" role="group" aria-label="Escala de Humor">
                    {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((val) => (
                      <button
                        key={val}
                        type="button"
                        aria-label={`Humor ${val} de 10`}
                        aria-pressed={humorEscala === val}
                        onClick={() => setHumorEscala((prev) => (prev === val ? null : val))}
                        className={cn(
                          'h-9 rounded-lg text-sm font-bold transition-all cursor-pointer',
                          humorEscala === val
                            ? 'bg-blue-700 text-white shadow-sm ring-2 ring-blue-300 scale-[1.03]'
                            : 'border border-blue-200/80 bg-white text-blue-900 hover:border-blue-400 hover:bg-blue-100/60',
                        )}
                      >
                        {val}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Escala de Ansiedade — Âmbar/Laranja */}
                <div className="rounded-2xl border border-amber-200/90 bg-amber-50/70 p-4 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-amber-600 text-white">
                        <Activity className="h-4 w-4" />
                      </span>
                      <div>
                        <p className="text-sm font-bold text-amber-950 leading-tight">
                          Escala de Ansiedade (1 a 10)
                        </p>
                        <p className="text-[11px] text-amber-900/80">
                          1 = Calmo / ansiedade mínima • 10 = Muito intensa / crise
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <span
                        className={cn(
                          'rounded-full px-3 py-1 text-xs font-bold',
                          ansiedadeEscala !== null
                            ? 'bg-amber-600 text-white shadow-xs'
                            : 'bg-white text-slate-500 ring-1 ring-slate-200',
                        )}
                      >
                        {ansiedadeEscala !== null
                          ? `Ansiedade: ${ansiedadeEscala}/10`
                          : 'Não informado'}
                      </span>
                      {ansiedadeEscala !== null && (
                        <button
                          type="button"
                          onClick={() => setAnsiedadeEscala(null)}
                          className="text-xs font-medium text-amber-800 hover:text-amber-950 underline cursor-pointer"
                        >
                          Limpar
                        </button>
                      )}
                    </div>
                  </div>
                  <div
                    className="grid grid-cols-10 gap-1.5"
                    role="group"
                    aria-label="Escala de Ansiedade"
                  >
                    {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((val) => (
                      <button
                        key={val}
                        type="button"
                        aria-label={`Ansiedade ${val} de 10`}
                        aria-pressed={ansiedadeEscala === val}
                        onClick={() => setAnsiedadeEscala((prev) => (prev === val ? null : val))}
                        className={cn(
                          'h-9 rounded-lg text-sm font-bold transition-all cursor-pointer',
                          ansiedadeEscala === val
                            ? 'bg-amber-600 text-white shadow-sm ring-2 ring-amber-300 scale-[1.03]'
                            : 'border border-amber-200/80 bg-white text-amber-950 hover:border-amber-400 hover:bg-amber-100/70',
                        )}
                      >
                        {val}
                      </button>
                    ))}
                  </div>
                </div>

                {(humorEscala !== null || ansiedadeEscala !== null) && (
                  <div className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs text-slate-700">
                    <span className="font-semibold text-slate-500">Resumo que será salvo:</span>
                    <Badge tone="blue">
                      Humor: {humorEscala !== null ? `${humorEscala}/10` : '-'}
                    </Badge>
                    <Badge tone="amber">
                      Ansiedade: {ansiedadeEscala !== null ? `${ansiedadeEscala}/10` : '-'}
                    </Badge>
                  </div>
                )}
              </div>

              <div>
                <Label>Emoções predominantes</Label>
                <div className="flex flex-wrap gap-1.5">
                  {EMOCOES_OPTIONS.map((tag) => {
                    const selected = emocoes.includes(tag)
                    return (
                      <button
                        key={tag}
                        type="button"
                        onClick={() => toggleEmocao(tag)}
                        className={cn(
                          'inline-flex items-center gap-1 rounded-full border px-3 py-1 text-xs font-medium transition-all cursor-pointer',
                          selected
                            ? 'border-blue-600 bg-blue-700 text-white'
                            : 'border-slate-200 bg-white text-slate-600 hover:border-blue-300',
                        )}
                      >
                        {selected && <Check className="h-3 w-3" />}
                        {tag}
                      </button>
                    )
                  })}
                </div>
              </div>
            </div>

            {/* Prontuário Oficial CFP vs. Anotações Privadas */}
            {privacyMode ? (
              <div className="rounded-2xl border border-blue-200 bg-blue-50/50 p-4 text-xs text-blue-950 flex flex-wrap items-center justify-between gap-2">
                <span>
                  <strong>Modo Privacidade ativo:</strong> campos de evolução clínica e anotações
                  privadas estão ocultos. Você pode agendar normalmente ou desligar a privacidade
                  para preencher o prontuário.
                </span>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => setPrivacyMode(false)}
                  className="bg-white"
                >
                  Desligar Privacidade
                </Button>
              </div>
            ) : (
            <div className="space-y-4">
              <div>
                <Label htmlFor="ses-temas">Temas abordados na sessão</Label>
                <Input
                  id="ses-temas"
                  placeholder="Ex.: Sobrecarga no trabalho, limites familiares, higiene do sono..."
                  value={temasAbordados}
                  onChange={(e) => setTemasAbordados(e.target.value)}
                  disabled={submitting}
                />
              </div>

              {/* Registro Oficial CFP */}
              <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <Label htmlFor="ses-evolucao" className="mb-0 font-semibold text-slate-900">
                      Evolução de Prontuário
                    </Label>
                    <Badge tone="blue">
                      <FileCheck2 className="h-3 w-3" />
                      Registro Oficial (CFP nº 001/2009)
                    </Badge>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {usoIA && (
                      <span
                        className={cn(
                          'rounded-full px-2.5 py-0.5 text-[11px] font-semibold',
                          isAiLimitReached
                            ? 'bg-amber-100 text-amber-900'
                            : 'bg-slate-100 text-slate-600',
                        )}
                      >
                        Você usou {usoIA.usadas} de {usoIA.limite} gerações este mês
                      </span>
                    )}
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={submitting || aiStructuring || isAiLimitReached}
                      onClick={() => void handleEstruturarEvolucaoIA()}
                      className="h-8 text-xs border-blue-200 bg-blue-50/70 text-blue-800 hover:bg-blue-100"
                    >
                      {aiStructuring ? (
                        <>
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          Estruturando CFP...
                        </>
                      ) : (
                        <>
                          <Sparkles className="h-3.5 w-3.5 text-blue-700" />
                          Estruturar com IA (Rascunho CFP)
                        </>
                      )}
                    </Button>
                  </div>
                </div>

                {(isAiLimitReached || aiLimitMessage) && (
                  <Alert tone="warning" title="Limite mensal do Assistente IA atingido">
                    {aiLimitMessage ??
                      (usoIA && usoIA.limite <= 0
                        ? 'O uso do Assistente Clínico com IA está temporariamente desativado para esta conta.'
                        : `Você usou todas as ${usoIA?.limite ?? 30} gerações disponíveis neste mês. O contador renova automaticamente no dia 1º${usoIA?.proximaRenovacao ? ` (${usoIA.proximaRenovacao})` : ''}.`)}{' '}
                    O texto que você digitou foi mantido. Você pode continuar redigindo a evolução
                    manualmente abaixo.
                  </Alert>
                )}

                {aiError && (
                  <Alert tone="error" title="Assistente IA indisponível">
                    {aiError} Você pode continuar redigindo a evolução manualmente abaixo.
                  </Alert>
                )}

                {aiNotice && (
                  <div className="flex items-start gap-2 rounded-xl border border-blue-200 bg-blue-50/60 px-3 py-2 text-[11px] text-blue-950">
                    <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-blue-700" />
                    <span>{aiNotice}</span>
                  </div>
                )}

                <Textarea
                  id="ses-evolucao"
                  rows={4}
                  placeholder="Digite tópicos rápidos para estruturar com IA ou redija diretamente o registro técnico da evolução clínica, intervenções realizadas e encaminhamentos..."
                  value={evolucaoProntuario}
                  onChange={(e) => setEvolucaoProntuario(e.target.value)}
                  disabled={submitting || aiStructuring}
                />
              </div>

              {/* Anotações Privadas Sigilosas */}
              <div className="rounded-2xl border border-blue-200/80 bg-blue-50/50 p-4 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Label
                    htmlFor="ses-privadas"
                    className="mb-0 inline-flex items-center gap-1.5 font-semibold text-blue-950"
                  >
                    <Lock className="h-3.5 w-3.5 text-blue-700" />
                    Anotações Privadas Sigilosas
                  </Label>
                  <span className="text-[11px] font-medium text-blue-800">
                    Uso exclusivo do psicólogo, nunca exportado em prontuário
                  </span>
                </div>
                <Textarea
                  id="ses-privadas"
                  rows={3}
                  placeholder="Impressões clínicas pessoais, hipóteses em elaboração ou pontos para supervisão..."
                  value={anotacoesPrivadas}
                  onChange={(e) => setAnotacoesPrivadas(e.target.value)}
                  className="bg-white/90"
                  disabled={submitting}
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <Label htmlFor="ses-casa">Plano de ação / Atividade para casa</Label>
                  <Input
                    id="ses-casa"
                    placeholder="Ex.: Diário de pensamentos 3x na semana"
                    value={planoAcaoCasa}
                    onChange={(e) => setPlanoAcaoCasa(e.target.value)}
                    disabled={submitting}
                  />
                </div>

                <div>
                  <Label htmlFor="ses-proxima">Próxima sessão (opcional)</Label>
                  <Input
                    id="ses-proxima"
                    type="text"
                    inputMode="numeric"
                    maxLength={16}
                    placeholder="dd/mm/aaaa hh:mm"
                    value={proximaSessao}
                    onChange={(e) => setProximaSessao(formatDateTimeBrInput(e.target.value))}
                    onPaste={(e) => {
                      e.preventDefault()
                      setProximaSessao(formatDateTimeBrInput(e.clipboardData.getData('text')))
                    }}
                    disabled={submitting}
                  />
                </div>
              </div>
            </div>
            )}
            </>
            )}

            {/* Financeiro da Sessão */}
            <div className="rounded-2xl border border-slate-200/80 bg-slate-50/60 p-4 sm:p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Wallet className="h-4 w-4 text-blue-700" />
                  <h3 className="font-display text-sm font-bold text-slate-900">
                    Pagamento da Sessão
                  </h3>
                </div>
                {isNonBillableStatus(status) && (
                  <Badge tone="slate">Não entra no &ldquo;A receber&rdquo;</Badge>
                )}
                {isAbsenceStatus(status) && !cobrarFalta && (
                  <Badge tone="slate">Falta não cobrada</Badge>
                )}
                {isAbsenceStatus(status) && cobrarFalta && (
                  <Badge tone="amber">Falta com cobrança ativa</Badge>
                )}
              </div>

              {isNonBillableStatus(status) && (
                <p className="text-xs text-slate-600">
                  Sessões marcadas como canceladas ou remarcadas não geram lançamento a receber no
                  Financeiro.
                </p>
              )}

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <div>
                  <Label htmlFor="ses-valor">Valor (R$)</Label>
                  <Input
                    id="ses-valor"
                    type="text"
                    inputMode="decimal"
                    placeholder="Ex.: 150,00 ou 1.234,56"
                    value={valor}
                    onChange={(e) => {
                      setValor(e.target.value)
                      setValorRoundingNotice(null)
                    }}
                    onBlur={() => {
                      const check = validateMonetaryValue(valor, MAX_SESSION_VALUE)
                      if (!check.error && check.value !== null) {
                        setValor(formatMonetaryInputBr(check.value))
                        if (check.wasRounded) {
                          setValorRoundingNotice(
                            `Arredondado para 2 casas decimais: ${formatCurrency(check.value)}.`,
                          )
                        }
                      }
                    }}
                    disabled={submitting}
                  />
                  {valorRoundingNotice && (
                    <p className="mt-1 text-[11px] font-medium text-blue-700">
                      {valorRoundingNotice}
                    </p>
                  )}
                  {!isEditing && (
                    <p className="mt-1 text-[11px] text-slate-500">
                      {selectedPatientForDisplay?.valor_sessao !== null &&
                      selectedPatientForDisplay?.valor_sessao !== undefined
                        ? 'Valor do cadastro do paciente'
                        : psicologo?.valor_sessao_padrao !== null &&
                            psicologo?.valor_sessao_padrao !== undefined
                          ? 'Valor padrão das Configurações'
                          : 'Defina aqui ou nas Configurações'}
                    </p>
                  )}
                </div>

                <div>
                  <Label htmlFor="ses-pag-status">Status</Label>
                  <Select
                    id="ses-pag-status"
                    value={statusPagamento}
                    onChange={(e) => setStatusPagamento(e.target.value as StatusPagamentoSessao)}
                    disabled={submitting}
                  >
                    <option value="pendente">Pendente</option>
                    <option value="pago">Pago</option>
                    {statusPagamento === 'parcial' && <option value="parcial">Parcial</option>}
                    <option value="pacote">Pacote mensal</option>
                    <option value="isento">Isento / Social</option>
                  </Select>
                </div>

                <div>
                  <Label htmlFor="ses-forma">Forma de pagamento</Label>
                  <Select
                    id="ses-forma"
                    value={formaPagamento}
                    onChange={(e) =>
                      setFormaPagamento(e.target.value as FormaPagamentoSessao | '')
                    }
                    disabled={submitting}
                  >
                    <option value="">Selecione...</option>
                    <option value="pix">PIX</option>
                    <option value="cartao_credito">Cartão de Crédito</option>
                    <option value="cartao_debito">Cartão de Débito</option>
                    <option value="dinheiro">Dinheiro</option>
                    <option value="transferencia">Transferência</option>
                    <option value="convenio">Convênio</option>
                  </Select>
                </div>

                <div>
                  <Label htmlFor="ses-data-pag">Data do pagamento</Label>
                  <Input
                    id="ses-data-pag"
                    type="text"
                    inputMode="numeric"
                    maxLength={10}
                    placeholder="dd/mm/aaaa"
                    value={dataPagamento}
                    onChange={(e) => setDataPagamento(formatDateBrInput(e.target.value))}
                    onPaste={(e) => {
                      e.preventDefault()
                      setDataPagamento(formatDateBrInput(e.clipboardData.getData('text')))
                    }}
                    disabled={submitting}
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Footer */}
          <div className="border-t border-slate-100 bg-slate-50/70 px-6 py-4 space-y-3">
            {(error ||
              conflictDetails ||
              extremeDateWarning ||
              zeroValueWarningOpen ||
              futureStatusWarning ||
              inactivePatientWarning ||
              emptyEvolutionWarning ||
              paidCancelWarning ||
              paidEditWarning) && (
              <div
                role="status"
                className={cn(
                  'flex items-center justify-between gap-2 rounded-xl border px-3.5 py-2 text-xs font-medium',
                  error || paidCancelWarning
                    ? 'border-rose-200 bg-rose-50 text-rose-800'
                    : 'border-amber-200 bg-amber-50 text-amber-900',
                )}
              >
                <span className="min-w-0">
                  {error
                    ? error
                    : paidCancelWarning
                      ? 'Sessão já paga: escolha acima o que fazer com o valor (manter, estornar ou crédito).'
                      : paidEditWarning
                        ? 'Alteração em sessão paga: confirme acima para registrar na auditoria.'
                        : conflictDetails
                          ? `Conflito com ${conflictDetails.length} sessão(ões): confira a lista acima.`
                          : inactivePatientWarning
                            ? 'Paciente inativo: confirme acima antes de criar sessão/cobrança.'
                            : emptyEvolutionWarning
                              ? 'Sessão Realizada sem evolução: preencha ou confirme acima.'
                              : extremeDateWarning
                                ? 'Data fora do período habitual: confirme acima ou corrija a data.'
                                : zeroValueWarningOpen
                                  ? 'Valor R$ 0,00: confirme acima se a sessão é gratuita/isenta.'
                                  : 'Sessão futura marcada como realizada/paga: confirme acima ou ajuste.'}
                </span>
                <button
                  type="button"
                  onClick={() => bodyScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' })}
                  className="shrink-0 font-semibold underline underline-offset-2 cursor-pointer"
                >
                  Ver aviso
                </button>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              {isEditing && !confirmDeleteOpen && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setConfirmDeleteOpen(true)}
                  disabled={deleting || submitting}
                  className="text-rose-600 hover:bg-rose-50 hover:text-rose-700"
                >
                  <Trash2 className="h-4 w-4" />
                  Excluir sessão
                </Button>
              )}
              {isEditing && confirmDeleteOpen && (
                <div className="flex items-center gap-2">
                  <span className="text-xs font-semibold text-rose-700">Excluir esta sessão?</span>
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => void handleDeleteConfirmed()}
                    disabled={deleting || submitting}
                    className="h-8 bg-rose-600 text-white hover:bg-rose-700 text-xs"
                  >
                    {deleting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : 'Confirmar'}
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => setConfirmDeleteOpen(false)}
                    disabled={deleting || submitting}
                    className="h-8 text-xs"
                  >
                    Cancelar
                  </Button>
                </div>
              )}
            </div>

            <div className="flex items-center gap-2.5">
              <Button
                type="button"
                variant="outline"
                onClick={handleRequestClose}
                disabled={submitting}
              >
                Cancelar
              </Button>
              <Button type="submit" loading={submitting} disabled={submitting}>
                {submitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Salvando...
                  </>
                ) : (
                  <>
                    <Save className="h-4 w-4" />
                    {isEditing
                      ? 'Salvar alterações'
                      : allowRecurrence && recorrente && recurrenceDates.length >= 2
                        ? `Salvar ${recurrenceDates.length} sessões`
                        : 'Salvar sessão'}
                  </>
                )}
              </Button>
            </div>
            </div>
          </div>
        </form>
        )}
      </div>
    </div>
  )
}
