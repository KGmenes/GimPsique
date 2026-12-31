import { useState, type ReactNode } from 'react'
import {
  AlertTriangle,
  ArrowUpRight,
  BarChart3,
  Building2,
  CalendarDays,
  CalendarPlus,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  Eye,
  EyeOff,
  FileText,
  LayoutDashboard,
  Lock,
  MapPin,
  Moon,
  Newspaper,
  PanelLeftClose,
  Plus,
  Puzzle,
  Receipt,
  Settings,
  ShieldCheck,
  Sun,
  Users,
  Video,
  Wallet,
} from 'lucide-react'
import { WhatsAppLogo } from '@/components/brand/SocialIcons'
import { ACCENT_PALETTE_LIST, getAccentPalette } from '@/lib/personalizacao'
import { cn } from '@/lib/utils'
import type { CorPrincipal } from '@/types/database'

type SidebarSection =
  | 'dashboard'
  | 'agenda'
  | 'pacientes'
  | 'financeiro'
  | 'relatorio'
  | 'clinica'
  | 'configuracoes'
  | 'cantinho'
  | 'mundo'

const REAL_SIDEBAR_NAV: {
  id: SidebarSection
  label: string
  icon: typeof LayoutDashboard
  badge?: string
}[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'agenda', label: 'Agenda', icon: CalendarDays },
  { id: 'pacientes', label: 'Pacientes', icon: Users },
  { id: 'financeiro', label: 'Financeiro', icon: Wallet },
  { id: 'relatorio', label: 'Relatório do Mês', icon: BarChart3 },
  { id: 'clinica', label: 'Clínica / Equipe', icon: Building2 },
  { id: 'configuracoes', label: 'Configurações', icon: Settings },
  { id: 'cantinho', label: 'Cantinho Lúdico', icon: Puzzle, badge: 'Novo' },
  { id: 'mundo', label: 'Mundo da Psicologia', icon: Newspaper },
]

const PAGE_META_MAP: Record<SidebarSection, { title: string; subtitle: string }> = {
  dashboard: {
    title: 'Dashboard',
    subtitle: 'Visão geral do seu consultório com calma e clareza',
  },
  agenda: {
    title: 'Agenda Clínica',
    subtitle: 'Sessões presenciais, teleconsultas e confirmações',
  },
  pacientes: {
    title: 'Pacientes',
    subtitle: 'Gestão de prontuários, status e anamnese',
  },
  financeiro: {
    title: 'Financeiro',
    subtitle: 'Receitas de sessões, pendências, cobrança gentil e Receita Saúde',
  },
  relatorio: {
    title: 'Relatório do Mês',
    subtitle: 'Resumo calmo do mês fechado com números reais e valores sempre separados',
  },
  clinica: {
    title: 'Clínica e Equipe',
    subtitle: 'Acessos individuais, secretária grátis, agenda compartilhada e cobrança',
  },
  configuracoes: {
    title: 'Configurações',
    subtitle: 'Perfil, endereços, agenda, financeiro, notificações e segurança',
  },
  cantinho: {
    title: 'Cantinho Lúdico',
    subtitle: 'Jogos calmos para sessão e para enviar para casa',
  },
  mundo: {
    title: 'Mundo da Psicologia',
    subtitle: 'Notícias oficiais, conselhos, universidades e ciência',
  },
}

/* ============================================================================
   Logo completa dimensionada para caber 100% dentro do menu lateral das telas,
   sem cortar, sem transbordar e com folga antes da divisória vertical.
   ============================================================================ */
function SidebarFittedBrandLogo({ isDark }: { isDark: boolean }) {
  const markSrc = isDark ? '/brand/logo-mark-white.png' : '/brand/logo-mark.png'
  const wordmarkSrc = isDark ? '/brand/logo-wordmark-white.png' : '/brand/logo-wordmark.png'

  return (
    <div
      className="inline-flex min-w-0 max-w-full items-center gap-1.5 select-none"
      aria-label="GimPsique, Sistema para Psicólogos"
    >
      <img
        src={markSrc}
        alt=""
        aria-hidden="true"
        className="h-7 w-auto shrink-0 object-contain"
      />
      <div className="flex min-w-0 flex-col items-start justify-center">
        <img
          src={wordmarkSrc}
          alt="GimPsique"
          className="h-[14px] w-auto max-w-full object-contain"
        />
        <span
          className={cn(
            'mt-0.5 whitespace-nowrap font-sans text-[7.5px] font-semibold uppercase leading-none tracking-[0.04em] antialiased',
            isDark ? 'text-blue-100/95' : 'text-[#1E3A5F]',
          )}
        >
          SISTEMA PARA PSICÓLOGOS
        </span>
      </div>
    </div>
  )
}

/* ============================================================================
   Moldura fiel ao AppShell real do GimPsique (sem os 3 pontinhos coloridos de
   janelinha, com menu lateral real, logo completa ajustada e cabeçalho real).
   ============================================================================ */
export function BrowserStageFrame({
  activeNav,
  surface = 'light',
  badge,
  accentHex,
  clinicBrandName,
  pageTitle,
  pageSubtitle,
  children,
  className,
}: {
  activeNav?: SidebarSection
  surface?: 'light' | 'dark'
  badge?: ReactNode
  accentHex?: string
  clinicBrandName?: string
  pageTitle?: string
  pageSubtitle?: string
  children: ReactNode
  className?: string
}) {
  const isDark = surface === 'dark'
  const activeBg = accentHex ?? '#1d4ed8'
  const meta = activeNav ? PAGE_META_MAP[activeNav] : PAGE_META_MAP.dashboard
  const resolvedTitle = pageTitle ?? meta.title
  const resolvedSubtitle = pageSubtitle ?? meta.subtitle

  return (
    <div className={cn('relative', className)}>
      <div
        className={cn(
          'relative overflow-hidden rounded-2xl sm:rounded-3xl border transition-colors',
          isDark
            ? 'border-white/[0.14] bg-[#0b152a] shadow-[0_24px_64px_-24px_rgba(2,6,23,0.75)]'
            : 'border-[#DDD7CC] bg-slate-50/90 shadow-[0_20px_56px_-28px_rgba(19,46,83,0.16)]',
        )}
      >
        <div className="flex flex-col md:flex-row">
          {/* Menu lateral fiel ao AppShell real do GimPsique */}
          {activeNav && (
            <aside
              data-landing-sidebar="true"
              className={cn(
                'hidden md:flex md:w-[218px] lg:w-[228px] shrink-0 flex-col border-r overflow-hidden',
                isDark
                  ? 'border-white/[0.08] bg-[#091224]'
                  : 'border-slate-200/80 bg-white',
              )}
            >
              {/* Cabeçalho do menu lateral com logo completa dentro da divisória + botão recolher */}
              <div
                className={cn(
                  'flex h-15 items-center justify-between gap-1.5 border-b px-3 overflow-hidden',
                  isDark ? 'border-white/[0.08]' : 'border-slate-100',
                )}
              >
                <div className="min-w-0 flex-1 overflow-hidden">
                  {clinicBrandName ? (
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-[11px] font-bold text-white"
                        style={{ backgroundColor: activeBg }}
                      >
                        ML
                      </span>
                      <div className="min-w-0">
                        <p
                          className={cn(
                            'text-xs font-bold leading-tight truncate',
                            isDark ? 'text-white' : 'text-slate-900',
                          )}
                        >
                          {clinicBrandName}
                        </p>
                        <p className="text-[10px] text-slate-400 truncate">por GimPsique</p>
                      </div>
                    </div>
                  ) : (
                    <SidebarFittedBrandLogo isDark={isDark} />
                  )}
                </div>

                <span
                  aria-hidden="true"
                  className={cn(
                    'inline-flex shrink-0 rounded-lg p-1',
                    isDark ? 'text-slate-500' : 'text-slate-400',
                  )}
                >
                  <PanelLeftClose className="h-3.5 w-3.5" />
                </span>
              </div>

              {/* Navegação real do consultório */}
              <nav
                className="flex-1 px-2.5 py-3 space-y-0.5"
                aria-label="Prévia do menu do sistema"
              >
                <p className="px-2.5 pb-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                  Consultório
                </p>
                {REAL_SIDEBAR_NAV.map((item) => {
                  const Icon = item.icon
                  const isActive = item.id === activeNav
                  return (
                    <div
                      key={item.id}
                      style={isActive ? { backgroundColor: activeBg } : undefined}
                      className={cn(
                        'flex items-center justify-between gap-2 rounded-xl px-2.5 py-1.5 text-[11.5px] font-medium',
                        isActive
                          ? 'text-white font-semibold shadow-xs'
                          : isDark
                            ? 'text-slate-300'
                            : 'text-slate-600',
                      )}
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        <Icon
                          className={cn(
                            'h-3.5 w-3.5 shrink-0',
                            isActive
                              ? 'text-white'
                              : item.id === 'cantinho'
                                ? 'text-blue-600'
                                : 'text-slate-400',
                          )}
                        />
                        <span className="truncate">{item.label}</span>
                      </span>
                      {item.badge && (
                        <span
                          className={cn(
                            'shrink-0 rounded-full px-1.5 py-0.5 text-[9px] font-semibold leading-none',
                            isActive
                              ? 'bg-white/20 text-white'
                              : isDark
                                ? 'bg-blue-500/20 text-blue-200'
                                : 'bg-blue-50 text-blue-700 ring-1 ring-blue-200/80',
                          )}
                        >
                          {item.badge}
                        </span>
                      )}
                    </div>
                  )
                })}
              </nav>
            </aside>
          )}

          {/* Área principal fiel ao AppShell real */}
          <div className="flex-1 min-w-0 flex flex-col">
            {/* Barra superior real da página interna (título + subtítulo + ações) */}
            <div
              className={cn(
                'flex flex-wrap items-center justify-between gap-2 border-b px-3.5 py-3 sm:px-5',
                isDark
                  ? 'border-white/[0.08] bg-[#0d1931]'
                  : 'border-slate-200/80 bg-white',
              )}
            >
              <div className="min-w-0">
                <p
                  className={cn(
                    'font-display text-sm sm:text-base font-bold tracking-tight truncate',
                    isDark ? 'text-white' : 'text-slate-900',
                  )}
                >
                  {resolvedTitle}
                </p>
                <p
                  className={cn(
                    'text-[11px] truncate',
                    isDark ? 'text-slate-400' : 'text-slate-500',
                  )}
                >
                  {resolvedSubtitle}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                {badge}
                <span
                  style={{ backgroundColor: activeBg }}
                  className="hidden sm:inline-flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-[11px] font-semibold text-white"
                >
                  <Plus className="h-3 w-3" />
                  <span>Nova Sessão</span>
                </span>
              </div>
            </div>

            {/* Conteúdo real da tela */}
            <div
              className={cn(
                'flex-1 min-w-0 p-3 sm:p-4 lg:p-5',
                isDark ? 'bg-[#0b152a]' : 'bg-slate-50/90',
              )}
            >
              {children}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

/* ============================================================================
   Cena 1: Agenda Clínica fiel ao AgendaPage real + Modo Privacidade interativo
   ============================================================================ */
export function AgendaSceneFrame() {
  const [privacyOn, setPrivacyOn] = useState(false)

  const columns = [
    {
      weekday: 'seg',
      dayNum: '14',
      today: true,
      sessions: [
        {
          time: '09:00',
          duration: '50m',
          name: 'Mariana Costa',
          mode: 'Online',
          status: 'Realizada',
          confirmed: true,
          cardClass: 'border-l-4 border-l-emerald-600 bg-emerald-50/40 border-emerald-100',
        },
        {
          time: '11:00',
          duration: '50m',
          name: 'Rafael Mendes',
          mode: 'Presencial',
          status: 'Confirmada',
          confirmed: true,
          cardClass: 'border-l-4 border-l-sky-600 bg-sky-50/50 border-sky-200',
        },
      ],
    },
    {
      weekday: 'ter',
      dayNum: '15',
      today: false,
      sessions: [
        {
          time: '14:00',
          duration: '50m',
          name: 'Beatriz Almeida',
          mode: 'Online',
          status: 'Agendada',
          confirmed: false,
          cardClass: 'border-l-4 border-l-blue-600 bg-blue-50/40 border-blue-100',
        },
      ],
    },
    {
      weekday: 'qua',
      dayNum: '16',
      today: false,
      sessions: [
        {
          time: '18:30',
          duration: '50m',
          name: 'André Souza',
          mode: 'Online',
          status: 'Fora do horário',
          confirmed: false,
          cardClass: 'border-l-4 border-l-amber-500 bg-amber-50/60 border-amber-200',
        },
      ],
    },
  ]

  return (
    <BrowserStageFrame
      activeNav="agenda"
      surface="light"
      badge={
        <button
          type="button"
          onClick={() => setPrivacyOn((v) => !v)}
          className={cn(
            'inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-[11px] font-semibold transition-all cursor-pointer',
            privacyOn
              ? 'border-blue-300 bg-blue-50 text-blue-800 hover:bg-blue-100'
              : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50',
          )}
        >
          {privacyOn ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
          <span>{privacyOn ? 'Privacidade Ativa' : 'Testar Privacidade'}</span>
        </button>
      }
    >
      <div className="space-y-3">
        {/* Abas reais do AgendaPage: Agenda e Lista de Espera */}
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-xl bg-blue-700 px-3 py-1.5 text-xs font-semibold text-white shadow-xs">
            <CalendarDays className="h-3.5 w-3.5" />
            Agenda
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-600">
            <Users className="h-3.5 w-3.5" />
            Lista de Espera (2)
          </span>
        </div>

        {/* Barra de controles fiel ao AgendaPage */}
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200/80 bg-white p-3 shadow-2xs">
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center rounded-xl border border-slate-200 bg-white p-0.5 text-xs">
              <span className="p-1 text-slate-500">
                <ChevronLeft className="h-3.5 w-3.5" />
              </span>
              <span className="px-2 py-0.5 font-semibold text-blue-800">Hoje</span>
              <span className="p-1 text-slate-500">
                <ChevronRight className="h-3.5 w-3.5" />
              </span>
            </div>
            <span className="font-display text-xs sm:text-sm font-bold text-slate-900">
              14 dez a 20 dez de 2026
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-xl bg-slate-100 p-0.5 text-[11px] font-semibold">
              <span className="rounded-lg bg-white px-2.5 py-1 text-blue-800 shadow-2xs">
                Semana
              </span>
              <span className="px-2.5 py-1 text-slate-600">Dia</span>
            </div>
            <span className="hidden xl:inline-flex items-center gap-1 rounded-xl bg-blue-700 px-2.5 py-1.5 text-[11px] font-semibold text-white">
              <CalendarPlus className="h-3.5 w-3.5" />
              Agendar Sessão
            </span>
          </div>
        </div>

        {/* Colunas de dias fiéis ao AgendaPage */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          {columns.map((col) => (
            <div
              key={col.dayNum}
              className={cn(
                'overflow-hidden rounded-2xl border bg-white shadow-2xs',
                col.today ? 'border-blue-400 ring-2 ring-blue-100' : 'border-slate-200/80',
              )}
            >
              <div
                className={cn(
                  'flex items-center justify-between border-b px-3 py-2',
                  col.today
                    ? 'bg-blue-700 text-white border-blue-700'
                    : 'bg-slate-50/80 border-slate-100',
                )}
              >
                <div className="flex items-center gap-1.5">
                  <span
                    className={cn(
                      'text-[11px] font-semibold uppercase',
                      col.today ? 'text-blue-100' : 'text-slate-500',
                    )}
                  >
                    {col.weekday}
                  </span>
                  <span
                    className={cn(
                      'font-display text-sm font-bold',
                      col.today ? 'text-white' : 'text-slate-900',
                    )}
                  >
                    {col.dayNum}
                  </span>
                </div>
                <span
                  className={cn(
                    'rounded-lg px-2 py-0.5 text-[11px] font-semibold',
                    col.today ? 'bg-white/15 text-white' : 'bg-blue-50 text-blue-700',
                  )}
                >
                  +
                </span>
              </div>

              <div className="p-2.5 space-y-2">
                {col.sessions.map((s) => (
                  <div
                    key={`${col.dayNum}-${s.time}`}
                    className={cn('rounded-xl border p-2.5 space-y-1.5', s.cardClass)}
                  >
                    <div className="flex flex-wrap items-center gap-1 text-[11px] font-bold text-blue-900">
                      <Clock className="h-3 w-3 shrink-0" />
                      <span>{s.time}</span>
                      <span className="font-normal text-slate-500">({s.duration})</span>
                      {s.status === 'Fora do horário' && (
                        <span className="rounded-full bg-amber-100 px-1.5 py-0.5 text-[9px] font-semibold text-amber-800">
                          Fora do horário
                        </span>
                      )}
                    </div>

                    {s.confirmed && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[9.5px] font-semibold text-emerald-800">
                        <CheckCircle2 className="h-2.5 w-2.5 shrink-0" />
                        Presença confirmada
                      </span>
                    )}

                    <p
                      className={cn(
                        'text-xs font-bold',
                        privacyOn ? 'text-slate-500 italic select-none' : 'text-slate-900',
                      )}
                    >
                      {privacyOn ? 'Paciente oculto' : s.name}
                    </p>

                    <div className="flex flex-wrap items-center justify-between gap-1 pt-0.5 text-[10.5px] text-slate-600">
                      <span className="inline-flex items-center gap-1">
                        {s.mode === 'Online' ? (
                          <Video className="h-3 w-3 text-blue-600" />
                        ) : (
                          <MapPin className="h-3 w-3 text-slate-500" />
                        )}
                        {s.mode}
                      </span>
                      {!privacyOn && (
                        <span className="inline-flex items-center gap-1 rounded-md bg-emerald-50 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-800 ring-1 ring-emerald-200">
                          <WhatsAppLogo variant="color" className="h-3 w-3" />
                          Lembrar
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </BrowserStageFrame>
  )
}

/* ============================================================================
   Cena 2: Prontuário fiel ao Perfil do Paciente real (CFP + Notas Privadas)
   ============================================================================ */
export function ProntuarioSceneFrame() {
  const [privateRevealed, setPrivateRevealed] = useState(false)

  return (
    <BrowserStageFrame
      activeNav="pacientes"
      surface="light"
      pageTitle="Perfil do Paciente"
      pageSubtitle="Prontuário CFP, evolução emocional e documentos"
      badge={
        <span className="inline-flex items-center gap-1 rounded-xl border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[10.5px] font-bold text-emerald-800">
          <ShieldCheck className="h-3.5 w-3.5" /> CFP nº 001/2009
        </span>
      }
    >
      <div className="space-y-3">
        {/* Abas reais do Perfil do Paciente */}
        <div className="flex flex-wrap items-center gap-1.5 rounded-2xl border border-slate-200/80 bg-white p-1.5 shadow-2xs text-[11px] font-semibold">
          <span className="rounded-xl px-2.5 py-1 text-slate-600">Resumo</span>
          <span className="rounded-xl bg-blue-700 px-2.5 py-1 text-white shadow-2xs">
            Sessões & Prontuário
          </span>
          <span className="rounded-xl px-2.5 py-1 text-slate-600">Documentos</span>
          <span className="rounded-xl px-2.5 py-1 text-slate-600">Materiais</span>
        </div>

        <div className="grid grid-cols-1 gap-3.5 lg:grid-cols-12">
          {/* Gráfico limpo em SVG: Humor × Ansiedade */}
          <div className="lg:col-span-5 rounded-2xl border border-slate-200/80 bg-white p-4 space-y-3 shadow-2xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-bold text-slate-900">Evolução Humor × Ansiedade</p>
              <div className="flex items-center gap-2.5 text-[10.5px] font-semibold">
                <span className="inline-flex items-center gap-1 text-blue-700">
                  <span className="h-2 w-2 rounded-full bg-blue-700" /> Humor
                </span>
                <span className="inline-flex items-center gap-1 text-amber-700">
                  <span className="h-2 w-2 rounded-full bg-amber-600" /> Ansiedade
                </span>
              </div>
            </div>

            <svg
              viewBox="0 0 280 120"
              className="h-32 w-full overflow-visible"
              role="img"
              aria-label="Gráfico ilustrativo de evolução emocional"
            >
              {[24, 54, 84].map((y) => (
                <line
                  key={y}
                  x1="12"
                  y1={y}
                  x2="268"
                  y2={y}
                  stroke="#E2E8F0"
                  strokeDasharray="3 4"
                />
              ))}
              <polyline
                fill="none"
                stroke="#1D4ED8"
                strokeWidth="2.8"
                strokeLinecap="round"
                strokeLinejoin="round"
                points="20,86 78,74 136,56 194,44 252,26"
              />
              {[
                [20, 86],
                [78, 74],
                [136, 56],
                [194, 44],
                [252, 26],
              ].map(([cx, cy]) => (
                <circle
                  key={`h-${cx}`}
                  cx={cx}
                  cy={cy}
                  r="4.2"
                  fill="#1D4ED8"
                  stroke="#FFFFFF"
                  strokeWidth="2"
                />
              ))}
              <polyline
                fill="none"
                stroke="#D97706"
                strokeWidth="2.4"
                strokeLinecap="round"
                strokeLinejoin="round"
                points="20,28 78,40 136,54 194,70 252,82"
              />
              {[
                [20, 28],
                [78, 40],
                [136, 54],
                [194, 70],
                [252, 82],
              ].map(([cx, cy]) => (
                <circle
                  key={`a-${cx}`}
                  cx={cx}
                  cy={cy}
                  r="4"
                  fill="#D97706"
                  stroke="#FFFFFF"
                  strokeWidth="2"
                />
              ))}
              {['02/11', '09/11', '16/11', '23/11', '30/11'].map((label, idx) => (
                <text
                  key={label}
                  x={20 + idx * 58}
                  y="112"
                  textAnchor="middle"
                  fill="#475569"
                  fontSize="9.5"
                >
                  {label}
                </text>
              ))}
            </svg>
          </div>

          {/* Evolução oficial + Bloco separado de anotações privadas */}
          <div className="lg:col-span-7 space-y-3">
            <div className="rounded-2xl border border-slate-200/80 bg-white p-4 space-y-2 shadow-2xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold uppercase tracking-wider text-blue-800">
                  Evolução de Prontuário (Oficial)
                </span>
                <span className="text-[11px] font-medium text-slate-500">Sessão 14/12 • 50 min</span>
              </div>
              <p className="text-xs sm:text-sm text-slate-700 leading-relaxed">
                Trabalhada reorganização de limites no ambiente de trabalho e identificação de
                gatilhos ansiogênicos. Paciente apresenta maior clareza nas decisões cotidianas.
              </p>
            </div>

            <div className="rounded-2xl border border-amber-200 bg-amber-50/90 p-4 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-amber-950">
                  <Lock className="h-3.5 w-3.5 text-amber-700" />
                  Anotações Privadas do Profissional
                </span>
                <button
                  type="button"
                  onClick={() => setPrivateRevealed((v) => !v)}
                  className="inline-flex items-center gap-1 rounded-lg border border-amber-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-amber-950 shadow-2xs hover:bg-amber-100 cursor-pointer"
                >
                  {privateRevealed ? <EyeOff className="h-3 w-3" /> : <Eye className="h-3 w-3" />}
                  {privateRevealed ? 'Ocultar nota' : 'Testar revelar'}
                </button>
              </div>

              {privateRevealed ? (
                <p className="text-xs text-amber-950 leading-relaxed">
                  Hipótese clínica em acompanhamento: aprofundar na próxima sessão a dinâmica
                  familiar mencionada ao final do atendimento. Nunca exportada em relatórios ou
                  declarações.
                </p>
              ) : (
                <p className="text-xs text-amber-900/75 italic">
                  Conteúdo protegido por padrão. Só aparece quando você escolhe revelar.
                </p>
              )}
            </div>
          </div>
        </div>
      </div>
    </BrowserStageFrame>
  )
}

/* ============================================================================
   Cena 3: Financeiro + Receita Saúde fiel ao FinanceiroPage real
   ============================================================================ */
export function FinanceiroReceitaSceneFrame() {
  const [activeSubTab, setActiveSubTab] = useState<'fluxo' | 'receita'>('fluxo')

  return (
    <BrowserStageFrame
      activeNav="financeiro"
      surface="light"
      badge={
        <span className="inline-flex items-center gap-1 rounded-xl bg-emerald-50 border border-emerald-200 px-2.5 py-1 text-[10.5px] font-bold text-emerald-800">
          <ShieldCheck className="h-3.5 w-3.5" /> Sem senha gov.br
        </span>
      }
    >
      <div className="space-y-3.5">
        {/* Alternador real do FinanceiroPage: Movimentações e Fluxo vs Receita Saúde */}
        <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-slate-200/80 bg-white p-1.5 shadow-2xs">
          <button
            type="button"
            onClick={() => setActiveSubTab('fluxo')}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition-all cursor-pointer',
              activeSubTab === 'fluxo'
                ? 'bg-blue-700 text-white shadow-xs'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900',
            )}
          >
            <Wallet className="h-3.5 w-3.5" />
            Movimentações e Fluxo
          </button>
          <button
            type="button"
            onClick={() => setActiveSubTab('receita')}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition-all cursor-pointer',
              activeSubTab === 'receita'
                ? 'bg-blue-700 text-white shadow-xs'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900',
            )}
          >
            <Receipt className="h-3.5 w-3.5" />
            Receita Saúde (Recibo oficial e-CAC)
          </button>
        </div>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          {/* Fluxo financeiro real (KPIs + lançamentos com cobrança gentil) */}
          <div
            className={cn(
              'lg:col-span-6 space-y-3 rounded-2xl transition-opacity',
              activeSubTab === 'receita' && 'opacity-70 lg:opacity-100',
            )}
          >
            <div className="grid grid-cols-1 gap-2 min-[380px]:grid-cols-3">
              <div className="rounded-xl border border-slate-200/80 bg-white p-3 shadow-2xs">
                <div className="flex items-center justify-between">
                  <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                    Recebido
                  </p>
                  <ArrowUpRight className="h-3.5 w-3.5 text-emerald-600" />
                </div>
                <p className="mt-1 font-display text-sm sm:text-base font-extrabold text-emerald-700">
                  R$ 6.480
                </p>
                <p className="mt-0.5 text-[10px] text-slate-500 leading-tight">
                  Sessões ocorridas pagas
                </p>
              </div>
              <div className="rounded-xl border border-slate-200/80 bg-white p-3 shadow-2xs">
                <div className="flex items-center justify-between">
                  <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                    A Receber
                  </p>
                  <Wallet className="h-3.5 w-3.5 text-amber-600" />
                </div>
                <p className="mt-1 font-display text-sm sm:text-base font-extrabold text-amber-700">
                  R$ 540
                </p>
                <p className="mt-0.5 text-[10px] text-slate-500 leading-tight">
                  Sessões já ocorridas
                </p>
              </div>
              <div className="rounded-xl border border-sky-200/80 bg-sky-50/40 p-3 shadow-2xs">
                <div className="flex items-center justify-between">
                  <p className="text-[10px] font-semibold uppercase tracking-wide text-sky-800">
                    Previsão
                  </p>
                  <Clock className="h-3.5 w-3.5 text-sky-600" />
                </div>
                <p className="mt-1 font-display text-sm sm:text-base font-extrabold text-sky-900">
                  R$ 1.800
                </p>
                <p className="mt-0.5 text-[10px] text-sky-800/80 leading-tight">
                  Sessões futuras
                </p>
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200/80 bg-white px-3.5 py-2.5 text-xs shadow-2xs">
                <div>
                  <p className="font-bold text-slate-900">Camila Andrade</p>
                  <p className="text-[11px] text-slate-500">Pago via Pix • 12/12/2026</p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="font-bold text-emerald-700">+ R$ 180,00</span>
                  <span className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-slate-700">
                    <FileText className="h-3 w-3 text-blue-700" />
                    Comprovante
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200/80 bg-white px-3.5 py-2.5 text-xs shadow-2xs">
                <div>
                  <p className="font-bold text-slate-900">Lucas Ferreira</p>
                  <p className="text-[11px] text-amber-700 font-medium">
                    Pendente • Sessão realizada
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="font-bold text-amber-800">R$ 180,00</span>
                  <span className="inline-flex items-center gap-1 rounded-lg bg-[#25D366]/15 px-2.5 py-1 text-[11px] font-semibold text-emerald-800">
                    <WhatsAppLogo variant="color" className="h-3.5 w-3.5" />
                    Cobrar no WhatsApp
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Receita Saúde em lote fiel ao ReceitaSaudeSection real */}
          <div
            className={cn(
              'lg:col-span-6 rounded-2xl border bg-white p-4 space-y-3 shadow-2xs transition-all',
              activeSubTab === 'receita'
                ? 'border-blue-400 ring-2 ring-blue-100'
                : 'border-blue-200',
            )}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-blue-950">
                <Receipt className="h-4 w-4 text-blue-700" />
                Receita Saúde: Arquivo em Lote
              </span>
              <span className="rounded-full bg-blue-50 border border-blue-200 px-2.5 py-0.5 text-[10px] font-semibold text-blue-800">
                Carnê-Leão Web
              </span>
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-1 font-mono text-[11px] text-slate-700">
              <p className="font-semibold text-blue-800">receita-saude-2026-12.csv</p>
              <p className="break-all text-[10px] text-slate-500">
                12/12/2026;R01.001.001;255;180,00;;Sessao psicoterapia;PF;CPF;CPF;;;
              </p>
            </div>

            <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] text-amber-950">
              <AlertTriangle className="h-3.5 w-3.5 text-amber-600 shrink-0 mt-0.5" />
              <span>
                Pagamentos sem CPF ou com data futura ficam separados automaticamente, com atalho
                para completar.
              </span>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700">
                <CheckCircle2 className="h-3.5 w-3.5" />
                Nunca pedimos sua senha gov.br
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-xl bg-blue-700 px-3 py-1.5 text-[11px] font-bold text-white">
                <Download className="h-3.5 w-3.5" />
                Gerar arquivo
              </span>
            </div>
          </div>
        </div>
      </div>
    </BrowserStageFrame>
  )
}

/* ============================================================================
   Cena 4: Personalização Interativa fiel ao PersonalizacaoSection real
   ============================================================================ */
export function PersonalizacaoSceneFrame() {
  const [cor, setCor] = useState<CorPrincipal>('azul')
  const [darkDemo, setDarkDemo] = useState(false)

  const palette = getAccentPalette(cor)

  return (
    <BrowserStageFrame
      activeNav="configuracoes"
      surface={darkDemo ? 'dark' : 'light'}
      accentHex={palette.primary}
      clinicBrandName="Clínica Mente Leve"
      badge={
        <button
          type="button"
          onClick={() => setDarkDemo((v) => !v)}
          className={cn(
            'inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-[11px] font-semibold transition-colors cursor-pointer',
            darkDemo
              ? 'border-white/20 bg-white/10 text-white hover:bg-white/20'
              : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100',
          )}
        >
          {darkDemo ? <Sun className="h-3.5 w-3.5 text-amber-300" /> : <Moon className="h-3.5 w-3.5 text-blue-700" />}
          <span>{darkDemo ? 'Tema claro' : 'Testar escuro'}</span>
        </button>
      }
    >
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {ACCENT_PALETTE_LIST.map((item) => {
              const active = item.id === cor
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setCor(item.id)}
                  className={cn(
                    'inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition-all cursor-pointer',
                    active
                      ? darkDemo
                        ? 'border-white/50 bg-white/15 text-white'
                        : 'border-slate-900 bg-slate-900 text-white'
                      : darkDemo
                        ? 'border-white/15 bg-white/[0.04] text-slate-200 hover:bg-white/10'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100',
                  )}
                >
                  <span
                    className="flex h-3.5 w-3.5 items-center justify-center rounded-full"
                    style={{ backgroundColor: item.swatch }}
                  >
                    {active && <Check className="h-2.5 w-2.5 text-white" />}
                  </span>
                  <span>{item.label.split(' ')[0]}</span>
                </button>
              )
            })}
          </div>
          <span className={cn('text-xs font-medium', darkDemo ? 'text-slate-300' : 'text-slate-500')}>
            Teste as cores e o tema ao vivo
          </span>
        </div>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          {/* Topo personalizado fiel ao PersonalizacaoSection */}
          <div
            className="lg:col-span-6 rounded-2xl border p-4 space-y-3 transition-colors"
            style={{
              backgroundColor: darkDemo ? '#111e38' : '#ffffff',
              borderColor: darkDemo ? 'rgba(255,255,255,0.1)' : '#e2e8f0',
            }}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl font-display text-xs font-bold text-white"
                  style={{ backgroundColor: palette.primary }}
                >
                  ML
                </div>
                <div>
                  <p className="text-sm font-bold" style={{ color: darkDemo ? '#f8fafc' : '#0f172a' }}>
                    Clínica Mente Leve
                  </p>
                  <p className="text-xs" style={{ color: darkDemo ? '#94a3b8' : '#64748b' }}>
                    por{' '}
                    <strong style={{ color: darkDemo ? palette.chartStrokeDark : palette.primary }}>
                      GimPsique
                    </strong>
                  </p>
                </div>
              </div>
              <span
                className="rounded-lg px-3 py-1 text-xs font-bold text-white"
                style={{ backgroundColor: palette.primary }}
              >
                + Nova Sessão
              </span>
            </div>

            <p className="text-xs leading-relaxed" style={{ color: darkDemo ? '#cbd5e1' : '#475569' }}>
              Logo quadrado ou redondo, foto de perfil, tamanho da letra (pequeno, normal ou grande)
              e tela inicial à sua escolha.
            </p>
          </div>

          {/* Comprovante PDF personalizado fiel (barra sólida, sem degradê) */}
          <div className="lg:col-span-6 overflow-hidden rounded-2xl border border-slate-200 bg-white text-slate-900 shadow-sm">
            <div
              className="h-2 w-full"
              style={{
                backgroundColor: palette.primary,
              }}
            />
            <div className="p-4 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2">
                <div>
                  <p className="text-xs font-bold" style={{ color: palette.primaryDark }}>
                    Clínica Mente Leve
                  </p>
                  <p className="text-[11px] text-slate-500">Psicologia Clínica • CRP 06/00000</p>
                </div>
                <span
                  className="rounded-full px-2.5 py-0.5 text-[10px] font-semibold"
                  style={{
                    backgroundColor: palette.softBg,
                    color: palette.primary,
                    border: `1px solid ${palette.softBorder}`,
                  }}
                >
                  Comprovante
                </span>
              </div>

              <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs">
                <span className="text-slate-600">Sessão de psicoterapia</span>
                <strong style={{ color: palette.primary }}>R$ 180,00</strong>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] text-slate-400">
                <span>Assinatura e Chave Pix incluídas</span>
                <span>Gerado pelo GimPsique</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </BrowserStageFrame>
  )
}
