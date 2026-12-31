import { formatCurrency, formatShortDatePtBr, formatTimePtBr } from '@/lib/utils'
import type {
  ChavePixTipo,
  ConsultorioEndereco,
  CorPrincipal,
  LogoFormato,
  ModalidadeSessao,
  Psicologo,
  TamanhoFonte,
  TelaInicial,
  TemaSistema,
} from '@/types/database'

export interface AccentPalette {
  id: CorPrincipal
  label: string
  description: string
  swatch: string
  primary: string // ~700
  primaryHover: string // ~800
  primaryDark: string // ~900
  primaryLight: string // ~600
  softBg: string // ~50
  softBorder: string // ~200
  softRing: string // ~100
  chartStroke: string
  chartFill: string
  chartStrokeDark: string
}

export const ACCENT_PALETTES: Record<CorPrincipal, AccentPalette> = {
  azul: {
    id: 'azul',
    label: 'Azul GimPsique',
    description: 'Padrão clássico e confiável',
    swatch: '#1d4ed8',
    primary: '#1d4ed8',
    primaryHover: '#1e40af',
    primaryDark: '#1e3a8a',
    primaryLight: '#2563eb',
    softBg: '#eff6ff',
    softBorder: '#bfdbfe',
    softRing: '#dbeafe',
    chartStroke: '#1d4ed8',
    chartFill: '#2563eb',
    chartStrokeDark: '#60a5fa',
  },
  verde: {
    id: 'verde',
    label: 'Verde Equilíbrio',
    description: 'Sereno e acolhedor',
    swatch: '#047857',
    primary: '#047857',
    primaryHover: '#065f46',
    primaryDark: '#064e3b',
    primaryLight: '#059669',
    softBg: '#ecfdf5',
    softBorder: '#a7f3d0',
    softRing: '#d1fae5',
    chartStroke: '#047857',
    chartFill: '#059669',
    chartStrokeDark: '#34d399',
  },
  roxo: {
    id: 'roxo',
    label: 'Roxo Reflexão',
    description: 'Elegante e contemporâneo',
    swatch: '#6d28d9',
    primary: '#6d28d9',
    primaryHover: '#5b21b6',
    primaryDark: '#4c1d95',
    primaryLight: '#7c3aed',
    softBg: '#f5f3ff',
    softBorder: '#ddd6fe',
    softRing: '#ede9fe',
    chartStroke: '#6d28d9',
    chartFill: '#7c3aed',
    chartStrokeDark: '#a78bfa',
  },
  rosa: {
    id: 'rosa',
    label: 'Rosa Acolhimento',
    description: 'Suave e humano',
    swatch: '#be185d',
    primary: '#be185d',
    primaryHover: '#9d174d',
    primaryDark: '#831843',
    primaryLight: '#db2777',
    softBg: '#fdf2f8',
    softBorder: '#fbcfe8',
    softRing: '#fce7f3',
    chartStroke: '#be185d',
    chartFill: '#db2777',
    chartStrokeDark: '#f472b6',
  },
  laranja: {
    id: 'laranja',
    label: 'Laranja Energia',
    description: 'Caloroso e vivo',
    swatch: '#c2410c',
    primary: '#c2410c',
    primaryHover: '#9a3412',
    primaryDark: '#7c2d12',
    primaryLight: '#ea580c',
    softBg: '#fff7ed',
    softBorder: '#fed7aa',
    softRing: '#ffedd5',
    chartStroke: '#c2410c',
    chartFill: '#ea580c',
    chartStrokeDark: '#fb923c',
  },
  cinza: {
    id: 'cinza',
    label: 'Cinza Grafite',
    description: 'Minimalista e neutro',
    swatch: '#334155',
    primary: '#334155',
    primaryHover: '#1e293b',
    primaryDark: '#0f172a',
    primaryLight: '#475569',
    softBg: '#f8fafc',
    softBorder: '#cbd5e1',
    softRing: '#e2e8f0',
    chartStroke: '#334155',
    chartFill: '#475569',
    chartStrokeDark: '#94a3b8',
  },
}

export const ACCENT_PALETTE_LIST: AccentPalette[] = [
  ACCENT_PALETTES.azul,
  ACCENT_PALETTES.verde,
  ACCENT_PALETTES.roxo,
  ACCENT_PALETTES.rosa,
  ACCENT_PALETTES.laranja,
  ACCENT_PALETTES.cinza,
]

export const DEFAULT_WHATSAPP_TEMPLATE =
  'Olá, {nome}! Passando para lembrar da nossa sessão {data}, às {hora}. Qualquer imprevisto, me avise por aqui.'

export const DEFAULT_DIAS_ATENDIMENTO = [1, 2, 3, 4, 5] // Seg a Sex
export const DEFAULT_HORARIO_INICIO = '08:00'
export const DEFAULT_HORARIO_FIM = '19:00'

export const DIAS_SEMANA_OPTIONS: { day: number; short: string; label: string }[] = [
  { day: 1, short: 'Seg', label: 'Segunda' },
  { day: 2, short: 'Ter', label: 'Terça' },
  { day: 3, short: 'Qua', label: 'Quarta' },
  { day: 4, short: 'Qui', label: 'Quinta' },
  { day: 5, short: 'Sex', label: 'Sexta' },
  { day: 6, short: 'Sáb', label: 'Sábado' },
  { day: 0, short: 'Dom', label: 'Domingo' },
]

export const CHAVE_PIX_TIPO_OPTIONS: { value: ChavePixTipo; label: string }[] = [
  { value: 'aleatoria', label: 'Chave aleatória (recomendado)' },
  { value: 'email', label: 'E-mail' },
  { value: 'telefone', label: 'Telefone / Celular' },
  { value: 'cpf', label: 'CPF' },
  { value: 'cnpj', label: 'CNPJ' },
]

export const DEFAULT_PERSONALIZACAO_RESET = {
  logo_url: null as string | null,
  logo_formato: 'quadrado' as LogoFormato,
  cor_principal: 'azul' as CorPrincipal,
  clinica_nome: null as string | null,
  tema: 'claro' as TemaSistema,
  foto_url: null as string | null,
  tamanho_fonte: 'normal' as TamanhoFonte,
  tela_inicial: 'dashboard' as TelaInicial,
}

export function sanitizeSafeImageUrl(url: string | null | undefined): string | null {
  const raw = (url ?? '').trim()
  if (!raw || raw.length > 1_800_000) return null
  if (/^https:\/\/[^\s<>"]{3,1024}$/i.test(raw)) return raw
  if (/^\/brand\/[a-z0-9._-]+$/i.test(raw)) return raw
  if (/^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/i.test(raw)) return raw
  return null
}

export function normalizeCorPrincipal(value: string | null | undefined): CorPrincipal {
  if (value && value in ACCENT_PALETTES) return value as CorPrincipal
  return 'azul'
}

export function normalizeTemaSistema(value: string | null | undefined): TemaSistema {
  return value === 'escuro' ? 'escuro' : 'claro'
}

export function normalizeTamanhoFonte(value: string | null | undefined): TamanhoFonte {
  if (value === 'pequeno' || value === 'grande') return value
  return 'normal'
}

export function normalizeLogoFormato(value: string | null | undefined): LogoFormato {
  return value === 'redondo' ? 'redondo' : 'quadrado'
}

export function normalizeTelaInicial(value: string | null | undefined): TelaInicial {
  if (value === 'agenda' || value === 'pacientes') return value
  return 'dashboard'
}

export function normalizeModalidadePadrao(value: string | null | undefined): ModalidadeSessao {
  return value === 'presencial' ? 'presencial' : 'online'
}

export function getAccentPalette(value: string | null | undefined): AccentPalette {
  return ACCENT_PALETTES[normalizeCorPrincipal(value)]
}

export function getInitialRouteForPsicologo(
  psicologo: Pick<Psicologo, 'tela_inicial'> | null | undefined,
): string {
  const start = normalizeTelaInicial(psicologo?.tela_inicial)
  if (start === 'agenda') return '/agenda'
  if (start === 'pacientes') return '/pacientes'
  return '/'
}

export function getClinicDisplayName(
  psicologo: Pick<Psicologo, 'clinica_nome' | 'nome'> | null | undefined,
): string {
  const clinic = (psicologo?.clinica_nome ?? '').trim()
  if (clinic) return clinic
  const name = (psicologo?.nome ?? '').trim()
  if (name) return name
  return 'GimPsique'
}

export function hasCustomWorkspaceBrand(
  psicologo: Pick<Psicologo, 'logo_url' | 'clinica_nome'> | null | undefined,
): boolean {
  return Boolean((psicologo?.logo_url ?? '').trim() || (psicologo?.clinica_nome ?? '').trim())
}

export function formatChavePixTipoLabel(tipo: string | null | undefined): string {
  const found = CHAVE_PIX_TIPO_OPTIONS.find((item) => item.value === tipo)
  return found ? found.label.replace(' (recomendado)', '') : 'Pix'
}

function getSaoPauloYmd(date: Date): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date)
  const y = parts.find((p) => p.type === 'year')?.value ?? '2026'
  const m = parts.find((p) => p.type === 'month')?.value ?? '01'
  const d = parts.find((p) => p.type === 'day')?.value ?? '01'
  return `${y}-${m}-${d}`
}

/**
 * Monta o link único de confirmação de presença com o domínio atual do sistema (sem URL fixa no código).
 */
export function buildSessionConfirmUrl(
  confirmacaoToken: string | null | undefined,
): string | null {
  const token = (confirmacaoToken ?? '').trim()
  if (!token) return null
  if (typeof window === 'undefined' || !window.location?.origin) return null
  return `${window.location.origin}/confirmar/${encodeURIComponent(token)}`
}

/**
 * Resolve o endereço de consultório efetivo de uma sessão presencial:
 * usa o endereço escolhido na sessão ou faz fallback automático para o endereço principal.
 */
export function resolveSessionClinicAddress(
  sessao: { modalidade?: string | null; consultorio_endereco_id?: string | null } | null | undefined,
  enderecos: Pick<ConsultorioEndereco, 'id' | 'nome_local' | 'endereco_completo' | 'is_principal'>[],
): { localNome: string; localEndereco: string } | null {
  if (!sessao || sessao.modalidade !== 'presencial' || !enderecos || enderecos.length === 0) {
    return null
  }
  const matched =
    (sessao.consultorio_endereco_id
      ? enderecos.find((e) => e.id === sessao.consultorio_endereco_id)
      : undefined) ??
    enderecos.find((e) => e.is_principal) ??
    enderecos[0]
  if (!matched) return null
  return {
    localNome: matched.nome_local,
    localEndereco: matched.endereco_completo,
  }
}

/**
 * Formata a mensagem padrão de lembrete/confirmação de WhatsApp substituindo {nome}, {data} e {hora}.
 * Quando confirmUrl é informado, inclui o link único de confirmação em 1 clique.
 * Quando localNome/localEndereco são informados (sessão presencial), inclui o endereço do consultório.
 */
export function formatWhatsAppReminderMessage(params: {
  template?: string | null
  patientName: string
  dataHoraIso?: string | null
  confirmUrl?: string | null
  localNome?: string | null
  localEndereco?: string | null
}): string {
  const firstName = params.patientName.trim().split(/\s+/)[0] || 'Paciente'
  const customTemplate = (params.template ?? '').trim()
  const rawTemplate = customTemplate || DEFAULT_WHATSAPP_TEMPLATE
  const localParts = [params.localNome?.trim(), params.localEndereco?.trim()].filter(
    (v): v is string => Boolean(v),
  )
  const localSuffix = localParts.length > 0 ? `\nLocal: ${localParts.join(', ')}` : ''
  const confirmSuffix = params.confirmUrl
    ? `\n\nConfirme sua presença ou peça remarcação em 1 clique:\n${params.confirmUrl}`
    : ''

  if (!params.dataHoraIso) {
    // Quando não há sessão específica (ex.: botão geral no perfil do paciente), usa saudação educada
    if (rawTemplate.includes('{data}') || rawTemplate.includes('{hora}')) {
      return `Olá, ${firstName}! Tudo bem? Aqui é do consultório, passando para falar com você.`
    }
    return rawTemplate.replace(/\{nome\}/gi, firstName)
  }

  const dataStr = formatShortDatePtBr(params.dataHoraIso)
  const horaStr = formatTimePtBr(params.dataHoraIso)

  const sessionDate = new Date(params.dataHoraIso)
  const isDefaultTemplate =
    !customTemplate || customTemplate === DEFAULT_WHATSAPP_TEMPLATE
  if (isDefaultTemplate && !Number.isNaN(sessionDate.getTime())) {
    const todayYmd = getSaoPauloYmd(new Date())
    const sessionYmd = getSaoPauloYmd(sessionDate)
    const [ty, tm, td] = todayYmd.split('-').map((n) => Number.parseInt(n, 10))
    const tomDate = new Date(Date.UTC(ty, tm - 1, td + 1, 12, 0, 0))
    const tomorrowYmd = `${tomDate.getUTCFullYear()}-${String(tomDate.getUTCMonth() + 1).padStart(2, '0')}-${String(tomDate.getUTCDate()).padStart(2, '0')}`

    const whenLabel =
      sessionYmd === tomorrowYmd
        ? `amanhã, ${dataStr}`
        : sessionYmd === todayYmd
          ? `hoje, ${dataStr}`
          : `no dia ${dataStr}`

    return `Olá, ${firstName}! Passando para lembrar da nossa sessão ${whenLabel}, às ${horaStr}. Qualquer imprevisto, me avise por aqui.${localSuffix}${confirmSuffix}`
  }

  return (
    rawTemplate
      .replace(/\{nome\}/gi, firstName)
      .replace(/\{data\}/gi, dataStr)
      .replace(/\{hora\}/gi, horaStr) +
    localSuffix +
    confirmSuffix
  )
}

/**
 * Monta mensagem educada de cobrança por WhatsApp incluindo a Chave Pix do psicólogo (quando cadastrada).
 */
export function formatWhatsAppBillingMessage(params: {
  patientName: string
  amount: number
  dateLabel?: string | null
  pixKey?: string | null
  pixType?: string | null
  clinicOrProfName?: string | null
}): string {
  const firstName = params.patientName.trim().split(/\s+/)[0] || 'Paciente'
  const valorStr = formatCurrency(params.amount)
  const refDate = params.dateLabel ? ` referente ao atendimento de ${params.dateLabel}` : ''
  const pixClean = (params.pixKey ?? '').trim()
  const parts = [
    `Olá ${firstName}, tudo bem?`,
    `Passando com gentileza para enviar os dados referentes ao valor em aberto de ${valorStr}${refDate}.`,
  ]

  if (pixClean) {
    const tipoLabel = params.pixType ? ` (${formatChavePixTipoLabel(params.pixType)})` : ''
    parts.push(`Chave Pix${tipoLabel}: ${pixClean}`)
  }

  parts.push('Assim que realizar o pagamento, se puder me enviar o comprovante por aqui, agradeço muito!')
  if (params.clinicOrProfName?.trim()) {
    parts.push(`${params.clinicOrProfName.trim()}`)
  }
  return parts.join('\n\n')
}

function parseHmToMinutes(hm: string | null | undefined, fallbackMinutes: number): number {
  if (!hm) return fallbackMinutes
  const m = hm.trim().match(/^(\d{1,2}):(\d{2})$/)
  if (!m) return fallbackMinutes
  const h = Number.parseInt(m[1], 10)
  const min = Number.parseInt(m[2], 10)
  if (!Number.isFinite(h) || !Number.isFinite(min) || h < 0 || h > 23 || min < 0 || min > 59) {
    return fallbackMinutes
  }
  return h * 60 + min
}

export function getAttendanceSchedule(
  psicologo:
    | Pick<Psicologo, 'dias_atendimento' | 'horario_atendimento_inicio' | 'horario_atendimento_fim'>
    | null
    | undefined,
): {
  days: number[]
  startTime: string
  endTime: string
  startMinutes: number
  endMinutes: number
} {
  const rawDays = Array.isArray(psicologo?.dias_atendimento)
    ? psicologo!.dias_atendimento.filter((d) => Number.isInteger(d) && d >= 0 && d <= 6)
    : DEFAULT_DIAS_ATENDIMENTO
  const days = rawDays.length > 0 ? rawDays : DEFAULT_DIAS_ATENDIMENTO
  const startTime = (psicologo?.horario_atendimento_inicio ?? '').trim() || DEFAULT_HORARIO_INICIO
  const endTime = (psicologo?.horario_atendimento_fim ?? '').trim() || DEFAULT_HORARIO_FIM
  return {
    days,
    startTime,
    endTime,
    startMinutes: parseHmToMinutes(startTime, 8 * 60),
    endMinutes: parseHmToMinutes(endTime, 19 * 60),
  }
}

const WEEKDAY_EN_TO_NUM: Record<string, number> = {
  Sun: 0,
  Mon: 1,
  Tue: 2,
  Wed: 3,
  Thu: 4,
  Fri: 5,
  Sat: 6,
}

function getSaoPauloWeekdayAndMinutes(d: Date): { weekday: number; minutes: number } {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Sao_Paulo',
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(d)
  const wdRaw = parts.find((p) => p.type === 'weekday')?.value ?? 'Mon'
  const h = Number.parseInt(parts.find((p) => p.type === 'hour')?.value ?? '0', 10)
  const m = Number.parseInt(parts.find((p) => p.type === 'minute')?.value ?? '0', 10)
  return {
    weekday: WEEKDAY_EN_TO_NUM[wdRaw] ?? d.getDay(),
    minutes: (Number.isFinite(h) ? h : 0) * 60 + (Number.isFinite(m) ? m : 0),
  }
}

export function isDateWithinAttendanceDays(
  date: Date,
  psicologo:
    | Pick<Psicologo, 'dias_atendimento' | 'horario_atendimento_inicio' | 'horario_atendimento_fim'>
    | null
    | undefined,
): boolean {
  const schedule = getAttendanceSchedule(psicologo)
  return schedule.days.includes(date.getDay())
}

export function isDateTimeWithinAttendanceSchedule(
  dateInput: Date | string,
  psicologo:
    | Pick<Psicologo, 'dias_atendimento' | 'horario_atendimento_inicio' | 'horario_atendimento_fim'>
    | null
    | undefined,
): { inSchedule: boolean; reason?: 'dia' | 'horario' } {
  const d = typeof dateInput === 'string' ? new Date(dateInput) : dateInput
  if (Number.isNaN(d.getTime())) return { inSchedule: true }

  const schedule = getAttendanceSchedule(psicologo)
  const { weekday, minutes } = getSaoPauloWeekdayAndMinutes(d)

  if (!schedule.days.includes(weekday)) {
    return { inSchedule: false, reason: 'dia' }
  }

  if (minutes < schedule.startMinutes || minutes > schedule.endMinutes) {
    return { inSchedule: false, reason: 'horario' }
  }
  return { inSchedule: true }
}

/**
 * Helper pronto para a página pública de agendamento online (quando existir),
 * aplicando logo, nome da clínica, cor principal, horários disponíveis e rodapé fixo GimPsique.
 */
export function getPublicSchedulingBranding(psicologo: Psicologo | null | undefined) {
  const palette = getAccentPalette(psicologo?.cor_principal)
  const schedule = getAttendanceSchedule(psicologo)
  return {
    logoUrl: psicologo?.logo_url ?? null,
    logoFormato: normalizeLogoFormato(psicologo?.logo_formato),
    displayName: getClinicDisplayName(psicologo),
    palette,
    availableDays: schedule.days,
    startTime: schedule.startTime,
    endTime: schedule.endTime,
    footerCredit: 'Agendamento por GimPsique',
  }
}
