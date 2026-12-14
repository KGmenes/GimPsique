import { useEffect, useRef, useState, type ReactNode, type TouchEvent } from 'react'
import {
  AlertTriangle,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  Eye,
  EyeOff,
  FileSpreadsheet,
  KeyRound,
  LayoutDashboard,
  Lock,
  Mail,
  Moon,
  Palette,
  PenTool,
  Receipt,
  Repeat,
  Settings,
  ShieldCheck,
  Sun,
  Upload,
  Users,
  Video,
  Wallet,
} from 'lucide-react'
import { WhatsAppLogo } from '@/components/brand/SocialIcons'
import { ACCENT_PALETTE_LIST, getAccentPalette } from '@/lib/personalizacao'
import { cn } from '@/lib/utils'
import type { CorPrincipal } from '@/types/database'

type SidebarSection = 'dashboard' | 'agenda' | 'pacientes' | 'financeiro' | 'configuracoes'

const MINI_NAV: { id: SidebarSection; label: string; icon: typeof LayoutDashboard }[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'agenda', label: 'Agenda', icon: CalendarDays },
  { id: 'pacientes', label: 'Pacientes', icon: Users },
  { id: 'financeiro', label: 'Financeiro', icon: Wallet },
  { id: 'configuracoes', label: 'Configurações', icon: Settings },
]

/* ============================================================================
   Moldura Fiel do Navegador GimPsique (barra curta "www.gimpsique.com.br")
   ============================================================================ */
export function BrowserStageFrame({
  activeNav,
  surface = 'light',
  accentGlow = 'from-blue-400/35 via-sky-300/25 to-indigo-400/30',
  badge,
  accentHex,
  clinicBrandName,
  children,
  className,
}: {
  activeNav?: SidebarSection
  surface?: 'light' | 'dark'
  accentGlow?: string
  badge?: ReactNode
  accentHex?: string
  clinicBrandName?: string
  children: ReactNode
  className?: string
}) {
  const isDark = surface === 'dark'
  const activeBg = accentHex ?? '#1d4ed8'

  return (
    <div className={cn('relative', className)}>
      {/* Aurora viva respirando suavemente atrás da tela */}
      <div
        aria-hidden="true"
        className={cn(
          'gp-aurora-breathe pointer-events-none absolute -inset-4 sm:-inset-8 rounded-[2.5rem] bg-gradient-to-tr blur-3xl',
          accentGlow,
        )}
      />

      <div
        className={cn(
          'relative overflow-hidden rounded-2xl sm:rounded-3xl border transition-colors',
          isDark
            ? 'border-white/[0.14] bg-[#0b152a] shadow-[0_32px_90px_-20px_rgba(2,6,23,0.92),inset_0_1px_0_rgba(255,255,255,0.12)]'
            : 'border-slate-200/90 bg-white shadow-[0_28px_80px_-24px_rgba(15,23,42,0.22),0_0_0_1px_rgba(255,255,255,0.9)_inset]',
        )}
      >
        {/* Barra superior de navegador limpa — endereço curto sem cortar */}
        <div
          className={cn(
            'flex items-center justify-between gap-2 border-b px-3.5 py-2.5 sm:px-5 sm:py-3',
            isDark
              ? 'border-white/[0.08] bg-[#070f20]'
              : 'border-slate-200/80 bg-slate-50/95',
          )}
        >
          <div className="flex items-center gap-1.5 shrink-0">
            <span className={cn('h-2.5 w-2.5 rounded-full', isDark ? 'bg-white/20' : 'bg-rose-400/80')} />
            <span className={cn('h-2.5 w-2.5 rounded-full', isDark ? 'bg-white/15' : 'bg-amber-400/80')} />
            <span className={cn('h-2.5 w-2.5 rounded-full', isDark ? 'bg-white/15' : 'bg-emerald-400/80')} />
          </div>

          <div
            className={cn(
              'inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-medium whitespace-nowrap',
              isDark
                ? 'border-white/10 bg-white/[0.05] text-slate-200'
                : 'border-slate-200 bg-white text-slate-600 shadow-2xs',
            )}
          >
            <Lock className="h-3 w-3 shrink-0 text-emerald-500" />
            <span className="font-mono">www.gimpsique.com.br</span>
          </div>

          <div className="shrink-0">{badge ?? <span className="inline-block w-6" />}</div>
        </div>

        {/* Corpo fiel do GimPsique: sidebar real (md+) + área de conteúdo */}
        <div className="flex flex-col md:flex-row">
          {activeNav && (
            <aside
              className={cn(
                'hidden md:flex md:w-48 lg:w-52 shrink-0 flex-col justify-between border-r p-3.5',
                isDark
                  ? 'border-white/[0.08] bg-[#091224]'
                  : 'border-slate-200/80 bg-white',
              )}
            >
              <div className="space-y-4">
                {/* Marca no menu lateral fiel ao sistema */}
                <div className="flex items-center gap-2 px-1.5 py-1">
                  {clinicBrandName ? (
                    <>
                      <span
                        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-[11px] font-bold text-white"
                        style={{ backgroundColor: activeBg }}
                      >
                        ML
                      </span>
                      <div className="min-w-0">
                        <p
                          className={cn(
                            'text-xs font-bold leading-tight',
                            isDark ? 'text-white' : 'text-slate-900',
                          )}
                        >
                          {clinicBrandName}
                        </p>
                        <p className="text-[10px] text-slate-400">por GimPsique</p>
                      </div>
                    </>
                  ) : (
                    <>
                      <img
                        src="/brand/logo-icon.png"
                        alt="GimPsique"
                        className="h-7 w-7 shrink-0 rounded-lg object-contain"
                      />
                      <div>
                        <p
                          className={cn(
                            'font-display text-xs font-extrabold leading-tight',
                            isDark ? 'text-white' : 'text-blue-950',
                          )}
                        >
                          GimPsique
                        </p>
                        <p className="text-[9px] font-semibold uppercase tracking-wider text-slate-400">
                          Psicologia
                        </p>
                      </div>
                    </>
                  )}
                </div>

                <nav className="space-y-1" aria-label="Prévia do menu do sistema">
                  {MINI_NAV.map((item) => {
                    const Icon = item.icon
                    const isActive = item.id === activeNav
                    return (
                      <div
                        key={item.id}
                        style={isActive ? { backgroundColor: activeBg } : undefined}
                        className={cn(
                          'flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-semibold',
                          isActive
                            ? 'text-white shadow-xs'
                            : isDark
                              ? 'text-slate-300'
                              : 'text-slate-600',
                        )}
                      >
                        <Icon
                          className={cn(
                            'h-3.5 w-3.5 shrink-0',
                            isActive ? 'text-white' : 'text-slate-400',
                          )}
                        />
                        <span>{item.label}</span>
                      </div>
                    )
                  })}
                </nav>
              </div>

              <div
                className={cn(
                  'mt-6 flex items-center gap-1.5 border-t pt-3 text-[10px]',
                  isDark
                    ? 'border-white/[0.08] text-slate-400'
                    : 'border-slate-100 text-slate-400',
                )}
              >
                <img
                  src="/brand/logo-icon.png"
                  alt=""
                  aria-hidden="true"
                  className="h-3.5 w-3.5 object-contain opacity-80"
                />
                <span>
                  <strong className={isDark ? 'text-slate-300' : 'text-slate-600'}>GimPsique</strong>{' '}
                  • Gestão Clínica
                </span>
              </div>
            </aside>
          )}

          {/* Conteúdo principal */}
          <div
            className={cn(
              'flex-1 p-4 sm:p-5 lg:p-6',
              isDark ? 'bg-[#0b152a]' : 'bg-slate-50/70',
            )}
          >
            {children}
          </div>
        </div>
      </div>
    </div>
  )
}

/* ============================================================================
   Carrossel da Abertura — Chips em 1 linha no celular, 1 clique = 1 tela
   ============================================================================ */
interface HeroSlide {
  id: 'agenda' | 'prontuario' | 'financeiro' | 'migracao' | 'personalizacao'
  label: string
  nav: SidebarSection
  caption: string
  icon: typeof CalendarDays
}

const HERO_SLIDES: HeroSlide[] = [
  {
    id: 'agenda',
    label: 'Agenda',
    nav: 'agenda',
    caption: 'Recorrência semanal, confirmação no WhatsApp e Modo Privacidade real.',
    icon: CalendarDays,
  },
  {
    id: 'prontuario',
    label: 'Prontuário',
    nav: 'pacientes',
    caption: 'Evolução padrão CFP separada das anotações privadas trancadas.',
    icon: Lock,
  },
  {
    id: 'financeiro',
    label: 'Financeiro & Receita Saúde',
    nav: 'financeiro',
    caption: 'Quem pagou, quem deve e arquivo CSV do Receita Saúde sem senha gov.br.',
    icon: Wallet,
  },
  {
    id: 'migracao',
    label: 'Importação & Backup',
    nav: 'pacientes',
    caption: 'Importe sua planilha com conferência e receba backup semanal por e-mail.',
    icon: FileSpreadsheet,
  },
  {
    id: 'personalizacao',
    label: 'Personalização',
    nav: 'configuracoes',
    caption: 'Seu logo, paleta de cores, tema claro/escuro, assinatura e Pix no comprovante.',
    icon: Palette,
  },
]

export function HeroShowcaseCarousel() {
  const [activeIdx, setActiveIdx] = useState(0)
  const [pausedByInteraction, setPausedByInteraction] = useState(false)
  const [hovered, setHovered] = useState(false)
  const [heroPrivacy, setHeroPrivacy] = useState(false)
  const touchStartX = useRef<number | null>(null)

  useEffect(() => {
    if (pausedByInteraction || hovered) return
    const reduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (reduced) return

    const timer = window.setInterval(() => {
      setActiveIdx((prev) => (prev + 1) % HERO_SLIDES.length)
    }, 9500)
    return () => window.clearInterval(timer)
  }, [pausedByInteraction, hovered])

  function selectSlide(nextIndex: number) {
    setPausedByInteraction(true)
    setActiveIdx((nextIndex + HERO_SLIDES.length) % HERO_SLIDES.length)
  }

  function handleTouchStart(e: TouchEvent<HTMLDivElement>) {
    setPausedByInteraction(true)
    touchStartX.current = e.touches[0]?.clientX ?? null
  }

  function handleTouchEnd(e: TouchEvent<HTMLDivElement>) {
    if (touchStartX.current === null) return
    const delta = touchStartX.current - (e.changedTouches[0]?.clientX ?? touchStartX.current)
    touchStartX.current = null
    if (Math.abs(delta) < 36) return
    selectSlide(delta > 0 ? activeIdx + 1 : activeIdx - 1)
  }

  const current = HERO_SLIDES[activeIdx]

  return (
    <div
      className="space-y-4"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onFocusCapture={() => setPausedByInteraction(true)}
    >
      {/* Abaixo de 640px quebra em pills compactas (sem corte/rolagem escondida, toque >= 40px); no desktop mantém linha centralizada */}
      <div className="flex flex-wrap items-center justify-center gap-2 sm:flex-nowrap">
        {HERO_SLIDES.map((slide, idx) => {
          const Icon = slide.icon
          const active = idx === activeIdx
          return (
            <button
              key={slide.id}
              type="button"
              onClick={() => selectSlide(idx)}
              className={cn(
                'inline-flex min-h-[40px] shrink-0 items-center gap-1.5 sm:gap-2 whitespace-nowrap rounded-full border px-3 py-2 sm:px-3.5 text-xs font-semibold transition-all cursor-pointer',
                active
                  ? 'border-blue-700 bg-blue-700 text-white shadow-md shadow-blue-700/20'
                  : 'border-slate-200 bg-white text-slate-700 hover:border-blue-300 hover:bg-blue-50/70 hover:text-blue-900',
              )}
            >
              <Icon className={cn('h-3.5 w-3.5 shrink-0', active ? 'text-blue-100' : 'text-blue-700')} />
              <span>{slide.label}</span>
            </button>
          )
        })}
      </div>

      {/* Palco fiel do GimPsique */}
      <div onTouchStart={handleTouchStart} onTouchEnd={handleTouchEnd}>
        <BrowserStageFrame
          activeNav={current.nav}
          surface="light"
          badge={
            <div className="flex items-center gap-1">
              <button
                type="button"
                aria-label="Tela anterior"
                onClick={() => selectSlide(activeIdx - 1)}
                className="flex h-7 w-7 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                aria-label="Próxima tela"
                onClick={() => selectSlide(activeIdx + 1)}
                className="flex h-7 w-7 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          }
        >
          <div key={current.id} className="gp-slide-enter">
            {current.id === 'agenda' && (
              <FaithfulHeroAgenda
                privacyOn={heroPrivacy}
                onTogglePrivacy={() => {
                  setPausedByInteraction(true)
                  setHeroPrivacy((v) => !v)
                }}
              />
            )}
            {current.id === 'prontuario' && <FaithfulHeroProntuario />}
            {current.id === 'financeiro' && <FaithfulHeroFinanceiro />}
            {current.id === 'migracao' && <FaithfulHeroMigracao />}
            {current.id === 'personalizacao' && <FaithfulHeroPersonalizacao />}
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/80 pt-3 text-xs text-slate-500">
            <span>{current.caption}</span>
            <span className="font-mono text-[11px] font-semibold text-slate-400">
              0{activeIdx + 1} / 0{HERO_SLIDES.length}
            </span>
          </div>
        </BrowserStageFrame>
      </div>
    </div>
  )
}

function FaithfulHeroAgenda({
  privacyOn,
  onTogglePrivacy,
}: {
  privacyOn: boolean
  onTogglePrivacy: () => void
}) {
  const rows = [
    {
      time: '09:00',
      name: 'Camila Andrade',
      mode: 'Online • 50 min',
      status: 'Confirmada',
      border: 'border-l-sky-600',
      pill: 'bg-sky-50 text-sky-800 border-sky-200',
    },
    {
      time: '10:30',
      name: 'Lucas Ferreira',
      mode: 'Presencial • 50 min',
      status: 'Realizada',
      border: 'border-l-emerald-600',
      pill: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    },
    {
      time: '14:00',
      name: 'Beatriz Nogueira',
      mode: 'Online • Recorrente (8 sessões)',
      status: 'Agendada',
      border: 'border-l-blue-600',
      pill: 'bg-blue-50 text-blue-800 border-blue-200',
    },
  ]

  return (
    <div className="space-y-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="font-display text-sm sm:text-base font-bold text-slate-900">
            Agenda Clínica — Segunda, 14 de dezembro
          </p>
          <p className="text-xs text-slate-500">
            Dados ilustrativos • Confirmação rápida e controle de faltas
          </p>
        </div>

        <button
          type="button"
          onClick={onTogglePrivacy}
          className={cn(
            'inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition-all cursor-pointer',
            privacyOn
              ? 'border-blue-600 bg-blue-700 text-white shadow-xs'
              : 'border-blue-200 bg-blue-50 text-blue-800 hover:bg-blue-100',
          )}
        >
          {privacyOn ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
          <span>{privacyOn ? 'Privacidade ligada' : 'Testar Modo Privacidade'}</span>
        </button>
      </div>

      <div className="space-y-2.5">
        {rows.map((r) => (
          <div
            key={r.time}
            className={cn(
              'flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 border-l-4 bg-white px-4 py-3 shadow-2xs',
              r.border,
            )}
          >
            <div className="flex items-center gap-3">
              <span className="rounded-lg bg-blue-700 px-2.5 py-1 font-mono text-xs font-bold text-white">
                {r.time}
              </span>
              <div>
                <p
                  className={cn(
                    'text-sm font-bold text-slate-900 transition-all',
                    privacyOn && 'blur-[5px] select-none text-slate-500',
                  )}
                >
                  {privacyOn ? 'Paciente oculto' : r.name}
                </p>
                <p className="text-xs text-slate-500">{r.mode}</p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <span className={cn('rounded-full border px-2.5 py-0.5 text-[11px] font-semibold', r.pill)}>
                {r.status}
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-lg bg-[#25D366]/15 px-2.5 py-1 text-[11px] font-semibold text-emerald-800">
                <WhatsAppLogo variant="color" className="h-3.5 w-3.5" />
                <span>Confirmar</span>
              </span>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

function FaithfulHeroProntuario() {
  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
      <div className="lg:col-span-7 rounded-2xl border border-slate-200 bg-white p-4 space-y-2.5 shadow-2xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-bold text-blue-900">
            Evolução de Prontuário — CFP nº 001/2009
          </span>
          <span className="rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800">
            Humor 8/10 • Ansiedade 3/10
          </span>
        </div>
        <p className="text-xs sm:text-sm text-slate-700 leading-relaxed">
          Paciente relata melhora consistente do sono após reorganização da rotina noturna e treino
          de limites no trabalho. Plano terapêutico mantido com acompanhamento semanal.
        </p>
        <p className="text-[11px] text-slate-500">
          Histórico de edições preservado com data e hora.
        </p>
      </div>

      <div className="lg:col-span-5 rounded-2xl border border-amber-200 bg-amber-50/70 p-4 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-xs font-bold text-amber-950">
            <Lock className="h-3.5 w-3.5 text-amber-700" />
            Anotações Privadas
          </span>
          <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-900">
            Separadas
          </span>
        </div>
        <p className="text-xs text-amber-950/85 leading-relaxed">
          Ficam ocultas até você clicar em revelar e nunca aparecem em relatórios, declarações ou
          impressões.
        </p>
      </div>
    </div>
  )
}

function FaithfulHeroFinanceiro() {
  return (
    <div className="space-y-3.5">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="rounded-xl border border-emerald-200 bg-white p-3.5 shadow-2xs">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Recebido</p>
          <p className="mt-1 font-display text-xl font-extrabold text-emerald-700">R$ 6.480,00</p>
          <p className="text-[11px] text-slate-500">Sessões efetivamente pagas</p>
        </div>
        <div className="rounded-xl border border-amber-200 bg-white p-3.5 shadow-2xs">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">A receber</p>
          <p className="mt-1 font-display text-xl font-extrabold text-amber-700">R$ 540,00</p>
          <p className="text-[11px] text-slate-500">Pendente de sessões ocorridas</p>
        </div>
        <div className="rounded-xl border border-blue-200 bg-blue-50/60 p-3.5 shadow-2xs">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-blue-800">
            Receita Saúde (e-CAC)
          </p>
          <p className="mt-1 font-display text-sm font-bold text-blue-950">CSV oficial pronto</p>
          <p className="text-[11px] text-emerald-800 font-semibold">Sem pedir senha gov.br</p>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 text-xs shadow-2xs">
        <div>
          <p className="font-bold text-slate-900">Camila Andrade — Sessão realizada</p>
          <p className="text-slate-500">Pago via Pix • Comprovante de pagamento disponível</p>
        </div>
        <div className="flex items-center gap-2">
          <span className="font-bold text-emerald-700">+ R$ 180,00</span>
          <span className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 font-semibold text-slate-700">
            <Receipt className="h-3.5 w-3.5 text-blue-700" />
            Comprovante
          </span>
        </div>
      </div>
    </div>
  )
}

function FaithfulHeroMigracao() {
  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
      <div className="lg:col-span-7 rounded-2xl border border-slate-200 bg-white p-4 space-y-3 shadow-2xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-900">
            <Upload className="h-4 w-4 text-blue-700" />
            Importar pacientes (.csv, .xlsx, .xls)
          </span>
          <span className="rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800">
            Colunas identificadas
          </span>
        </div>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3 text-xs">
          {[
            { src: 'Paciente', dst: 'Nome completo' },
            { src: 'Celular', dst: 'WhatsApp' },
            { src: 'Documento', dst: 'CPF' },
          ].map((c) => (
            <div key={c.src} className="rounded-xl border border-blue-200 bg-blue-50/40 p-2.5">
              <p className="text-[11px] text-slate-500">{c.src}</p>
              <p className="font-bold text-blue-900">→ {c.dst}</p>
            </div>
          ))}
        </div>
      </div>

      <div className="lg:col-span-5 rounded-2xl border border-emerald-200 bg-emerald-50/50 p-4 space-y-2">
        <span className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-950">
          <Mail className="h-4 w-4 text-emerald-700" />
          Backup automático a cada 7 dias
        </span>
        <p className="text-xs text-emerald-900/90 leading-relaxed">
          Receba semanalmente no seu e-mail a cópia em Excel dos pacientes e do financeiro, ou
          exporte tudo a qualquer momento.
        </p>
      </div>
    </div>
  )
}

function FaithfulHeroPersonalizacao() {
  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
      <div className="lg:col-span-7 rounded-2xl border border-slate-200 bg-white p-4 space-y-3 shadow-2xs">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-700 text-xs font-bold text-white">
              ML
            </span>
            <div>
              <p className="text-sm font-bold text-slate-900">Clínica Mente Leve</p>
              <p className="text-xs text-slate-500">por GimPsique</p>
            </div>
          </div>
          <span className="rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800">
            Verde Equilíbrio
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {ACCENT_PALETTE_LIST.map((p) => (
            <span
              key={p.id}
              className="h-5 w-5 rounded-full ring-2 ring-slate-200"
              style={{ backgroundColor: p.swatch }}
            />
          ))}
          <span className="text-xs text-slate-500">6 paletas • Claro/escuro • 3 tamanhos de letra</span>
        </div>
      </div>

      <div className="lg:col-span-5 rounded-2xl border border-slate-200 bg-white p-4 space-y-2 shadow-2xs">
        <p className="text-xs font-bold text-emerald-800">Comprovante em PDF personalizado</p>
        <p className="text-xs text-slate-600">
          Seu logo, sua cor, assinatura digitalizada acima do CRP e Chave Pix visível.
        </p>
        <p className="text-[11px] text-slate-400">Rodapé discreto: Gerado pelo GimPsique</p>
      </div>
    </div>
  )
}

/* ============================================================================
   Cena 3 — Agenda Fiel Clara + Botão Interativo Real de Modo Privacidade
   ============================================================================ */
export function AgendaSceneFrame() {
  const [privacyOn, setPrivacyOn] = useState(false)

  const columns = [
    {
      day: 'SEG 14',
      today: true,
      sessions: [
        {
          time: '09:00',
          name: 'Camila Andrade',
          mode: 'Online • 50 min',
          status: 'Confirmada',
          border: 'border-l-sky-600 bg-sky-50/40',
        },
        {
          time: '14:00',
          name: 'Rafael Mendes',
          mode: 'Presencial • 50 min',
          status: 'Agendada',
          border: 'border-l-blue-600 bg-blue-50/40',
        },
      ],
    },
    {
      day: 'TER 15',
      today: false,
      sessions: [
        {
          time: '10:00',
          name: 'Beatriz Nogueira',
          mode: 'Online • 50 min',
          status: 'Realizada',
          border: 'border-l-emerald-600 bg-emerald-50/40',
        },
        {
          time: '16:00',
          name: 'Thiago Costa',
          mode: 'Online • 50 min',
          status: 'Confirmada',
          border: 'border-l-sky-600 bg-sky-50/40',
        },
      ],
    },
    {
      day: 'QUA 16',
      today: false,
      sessions: [
        {
          time: '11:00',
          name: 'Juliana Prado',
          mode: 'Presencial • 50 min',
          status: 'Confirmada',
          border: 'border-l-sky-600 bg-sky-50/40',
        },
        {
          time: '19:30',
          name: 'André Souza',
          mode: 'Online • 50 min',
          status: 'Fora do horário',
          border: 'border-l-amber-500 bg-amber-50/40',
        },
      ],
    },
  ]

  return (
    <BrowserStageFrame
      activeNav="agenda"
      surface="light"
      accentGlow="from-blue-400/30 via-sky-300/25 to-cyan-300/25"
      badge={
        <button
          type="button"
          onClick={() => setPrivacyOn((v) => !v)}
          className={cn(
            'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-all cursor-pointer',
            privacyOn
              ? 'border-blue-700 bg-blue-700 text-white'
              : 'border-blue-200 bg-blue-50 text-blue-800 hover:bg-blue-100',
          )}
        >
          {privacyOn ? <EyeOff className="h-3 w-3" /> : <Eye className="h-3 w-3" />}
          <span>{privacyOn ? 'Privacidade ativa' : 'Testar Privacidade'}</span>
        </button>
      }
    >
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-lg bg-blue-700 px-3 py-1 text-xs font-bold text-white">
              Semana
            </span>
            <span className="text-xs font-semibold text-slate-700">14 dez – 20 dez de 2026</span>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-blue-200 bg-blue-50 px-3 py-1 text-[11px] font-semibold text-blue-800">
            <Repeat className="h-3 w-3" />
            Repetir semanalmente: 8 sessões
          </span>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          {columns.map((col) => (
            <div
              key={col.day}
              className={cn(
                'overflow-hidden rounded-2xl border bg-white shadow-2xs',
                col.today ? 'border-blue-400 ring-2 ring-blue-100' : 'border-slate-200',
              )}
            >
              <div
                className={cn(
                  'flex items-center justify-between px-3.5 py-2 text-xs font-bold',
                  col.today ? 'bg-blue-700 text-white' : 'bg-slate-50 text-slate-800 border-b border-slate-100',
                )}
              >
                <span>{col.day}</span>
                <span className="text-[10px] font-semibold opacity-80">
                  {col.today ? 'Hoje' : 'Expediente'}
                </span>
              </div>

              <div className="p-2.5 space-y-2.5">
                {col.sessions.map((s) => (
                  <div
                    key={`${col.day}-${s.time}`}
                    className={cn('rounded-xl border border-slate-200/80 border-l-4 p-3 space-y-1.5', s.border)}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-1 text-[11px]">
                      <span className="inline-flex items-center gap-1 font-mono font-bold text-blue-900">
                        <Clock className="h-3 w-3" />
                        {s.time}
                      </span>
                      <span
                        className={cn(
                          'rounded-full px-2 py-0.5 text-[10px] font-semibold',
                          s.status === 'Fora do horário'
                            ? 'bg-amber-100 text-amber-900'
                            : s.status === 'Realizada'
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-white text-blue-800 ring-1 ring-blue-200',
                        )}
                      >
                        {s.status}
                      </span>
                    </div>

                    <p
                      className={cn(
                        'text-xs font-bold text-slate-900 transition-all',
                        privacyOn && 'blur-[5px] select-none text-slate-500',
                      )}
                    >
                      {privacyOn ? 'Paciente oculto' : s.name}
                    </p>

                    <div className="flex flex-wrap items-center justify-between gap-1 pt-1 text-[11px] text-slate-600">
                      <span className="inline-flex items-center gap-1">
                        <Video className="h-3 w-3 text-blue-600" />
                        {s.mode}
                      </span>
                      {!privacyOn && (
                        <span className="inline-flex items-center gap-1 font-semibold text-emerald-700">
                          <WhatsAppLogo variant="color" className="h-3.5 w-3.5" />
                          WhatsApp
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
   Cena 4 (CENA ESCURA) — Prontuário CLARO fiel sobre fundo azul-marinho profundo
   ============================================================================ */
export function ProntuarioSceneFrame() {
  const [privateRevealed, setPrivateRevealed] = useState(false)

  return (
    <BrowserStageFrame
      activeNav="pacientes"
      surface="light"
      accentGlow="from-sky-400/50 via-blue-500/35 to-indigo-400/45"
      badge={
        <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[10px] font-bold text-emerald-800">
          <ShieldCheck className="h-3 w-3" /> CFP nº 001/2009
        </span>
      }
    >
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Gráfico limpo em SVG: Humor x Ansiedade (visual real claro) */}
        <div className="lg:col-span-5 rounded-2xl border border-slate-200 bg-white p-4 space-y-3 shadow-2xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-bold text-slate-900">Evolução Humor × Ansiedade</p>
            <div className="flex items-center gap-3 text-[11px] font-semibold">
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

        {/* Evolução oficial + Bloco separado de anotações privadas (visual real claro) */}
        <div className="lg:col-span-7 space-y-3">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-2 shadow-2xs">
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
                Hipótese clínica em acompanhamento: aprofundar na próxima sessão a dinâmica familiar
                mencionada ao final do atendimento. Nunca exportada em relatórios ou declarações.
              </p>
            ) : (
              <p className="text-xs text-amber-900/75 italic">
                Conteúdo protegido por padrão. Só aparece quando você escolhe revelar.
              </p>
            )}
          </div>
        </div>
      </div>
    </BrowserStageFrame>
  )
}

/* ============================================================================
   Cena 5 — Financeiro + Receita Saúde (Fiel ao GimPsique claro)
   ============================================================================ */
export function FinanceiroReceitaSceneFrame() {
  return (
    <BrowserStageFrame
      activeNav="financeiro"
      surface="light"
      accentGlow="from-emerald-300/35 via-blue-300/25 to-sky-300/30"
      badge={
        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-[10px] font-bold text-emerald-800">
          <ShieldCheck className="h-3 w-3" /> Sem senha gov.br
        </span>
      }
    >
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Fluxo financeiro real */}
        <div className="lg:col-span-6 space-y-3">
          <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
            Movimentações e Fluxo — Dezembro/2026
          </p>

          <div className="grid grid-cols-3 gap-2">
            <div className="rounded-xl border border-emerald-200 bg-white p-3 shadow-2xs">
              <p className="text-[10px] font-semibold text-slate-500">Recebido</p>
              <p className="mt-1 font-display text-sm sm:text-base font-extrabold text-emerald-700">
                R$ 6.480
              </p>
            </div>
            <div className="rounded-xl border border-amber-200 bg-white p-3 shadow-2xs">
              <p className="text-[10px] font-semibold text-slate-500">A receber</p>
              <p className="mt-1 font-display text-sm sm:text-base font-extrabold text-amber-700">
                R$ 540
              </p>
            </div>
            <div className="rounded-xl border border-sky-200 bg-sky-50/50 p-3 shadow-2xs">
              <p className="text-[10px] font-semibold text-sky-800">Previsão</p>
              <p className="mt-1 font-display text-sm sm:text-base font-extrabold text-sky-900">
                R$ 1.800
              </p>
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs shadow-2xs">
              <div>
                <p className="font-bold text-slate-900">Camila Andrade</p>
                <p className="text-[11px] text-slate-500">Pago via Pix • 12/12/2026</p>
              </div>
              <div className="flex items-center gap-2">
                <span className="font-bold text-emerald-700">+ R$ 180,00</span>
                <span className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-slate-700">
                  Comprovante
                </span>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs shadow-2xs">
              <div>
                <p className="font-bold text-slate-900">Lucas Ferreira</p>
                <p className="text-[11px] text-amber-700 font-medium">Pendente • Sessão realizada</p>
              </div>
              <div className="flex items-center gap-2">
                <span className="font-bold text-amber-800">R$ 180,00</span>
                <span className="inline-flex items-center gap-1 rounded-lg bg-[#25D366]/15 px-2.5 py-1 text-[11px] font-semibold text-emerald-800">
                  <WhatsAppLogo variant="color" className="h-3.5 w-3.5" />
                  Cobrar + Pix
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Receita Saúde em lote fiel */}
        <div className="lg:col-span-6 rounded-2xl border border-blue-200 bg-white p-4 space-y-3 shadow-2xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-blue-950">
              <Receipt className="h-4 w-4 text-blue-700" />
              Receita Saúde — Arquivo em Lote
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
    </BrowserStageFrame>
  )
}

/* ============================================================================
   Cena 6 — Migração Fácil & Backup Semanal (Fiel ao GimPsique claro)
   ============================================================================ */
export function MigracaoBackupSceneFrame() {
  return (
    <BrowserStageFrame
      activeNav="pacientes"
      surface="light"
      accentGlow="from-sky-300/35 via-blue-300/25 to-emerald-300/25"
    >
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="lg:col-span-7 rounded-2xl border border-slate-200 bg-white p-4 space-y-3 shadow-2xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-900">
              <FileSpreadsheet className="h-4 w-4 text-blue-700" />
              Importar pacientes (.csv, .xlsx, .xls)
            </span>
            <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
              <span className="rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 font-semibold text-emerald-800">
                42 novos
              </span>
              <span className="rounded-full bg-amber-50 border border-amber-200 px-2.5 py-0.5 font-semibold text-amber-800">
                3 repetidos (pular)
              </span>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 text-xs">
            {[
              { col: 'Paciente', mapped: 'Nome completo' },
              { col: 'Celular', mapped: 'WhatsApp' },
              { col: 'Documento', mapped: 'CPF' },
              { col: 'Valor', mapped: 'Valor sessão' },
            ].map((item) => (
              <div key={item.col} className="rounded-xl border border-blue-200 bg-blue-50/40 p-2.5">
                <p className="text-[11px] text-slate-500">{item.col}</p>
                <p className="font-bold text-blue-900">→ {item.mapped}</p>
              </div>
            ))}
          </div>

          <p className="text-xs text-slate-500">
            Tela de conferência antes de importar. Nenhum arquivo fica guardado no servidor.
          </p>
        </div>

        <div className="lg:col-span-5 rounded-2xl border border-slate-200 bg-white p-4 space-y-3 shadow-2xs">
          <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-900">
            <Mail className="h-4 w-4 text-emerald-700" />
            Meus dados & Backup Automático
          </span>

          <div className="space-y-2 text-xs">
            <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3 py-2">
              <span className="font-medium text-slate-800">Exportar pacientes (Excel)</span>
              <span className="font-bold text-blue-700">.xlsx</span>
            </div>
            <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3 py-2">
              <span className="font-medium text-slate-800">Backup completo por período</span>
              <span className="font-bold text-blue-700">4 abas</span>
            </div>
            <div className="flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2">
              <span className="font-semibold text-emerald-900">Backup por e-mail (7 dias)</span>
              <span className="rounded-full bg-emerald-600 px-2 py-0.5 text-[10px] font-bold text-white">
                Ativo
              </span>
            </div>
          </div>
        </div>
      </div>
    </BrowserStageFrame>
  )
}

/* ============================================================================
   Cena 7 — Personalização Interativa Real (6 cores + Claro/Escuro)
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
      accentGlow="from-violet-400/30 via-blue-400/25 to-emerald-400/25"
      badge={
        <button
          type="button"
          onClick={() => setDarkDemo((v) => !v)}
          className={cn(
            'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer',
            darkDemo
              ? 'border-white/20 bg-white/10 text-white hover:bg-white/20'
              : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100',
          )}
        >
          {darkDemo ? <Sun className="h-3 w-3 text-amber-300" /> : <Moon className="h-3 w-3 text-blue-700" />}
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
          {/* Topo personalizado */}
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

          {/* Comprovante PDF personalizado */}
          <div className="lg:col-span-6 overflow-hidden rounded-2xl border border-slate-200 bg-white text-slate-900 shadow-sm">
            <div
              className="h-2 w-full"
              style={{
                background: `linear-gradient(90deg, ${palette.primaryDark}, ${palette.primary}, ${palette.primaryLight})`,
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

              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="inline-flex items-center gap-1 text-slate-600">
                  <KeyRound className="h-3.5 w-3.5" style={{ color: palette.primary }} />
                  Chave Pix visível no documento
                </span>
                <span className="font-display font-extrabold" style={{ color: palette.primary }}>
                  R$ 180,00
                </span>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2 text-[11px] text-slate-500">
                <span className="inline-flex items-center gap-1 font-medium text-slate-700">
                  <PenTool className="h-3 w-3" style={{ color: palette.primary }} />
                  Assinatura digitalizada no PDF
                </span>
                <span>Gerado pelo GimPsique</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </BrowserStageFrame>
  )
}
