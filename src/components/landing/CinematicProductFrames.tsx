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
  Lock,
  Mail,
  MessageCircle,
  Moon,
  Palette,
  PenTool,
  Receipt,
  Repeat,
  ShieldCheck,
  Sun,
  Upload,
  Video,
  Wallet,
} from 'lucide-react'
import { ACCENT_PALETTE_LIST, getAccentPalette } from '@/lib/personalizacao'
import { cn } from '@/lib/utils'
import type { CorPrincipal } from '@/types/database'

/* ============================================================================
   Moldura de Navegador Cinematográfica (estilo Linear / Apple)
   ============================================================================ */
export function BrowserStageFrame({
  path,
  accentGlow = 'from-blue-600/35 via-sky-500/20 to-indigo-600/30',
  badge,
  children,
  className,
}: {
  path: string
  accentGlow?: string
  badge?: ReactNode
  children: ReactNode
  className?: string
}) {
  return (
    <div className={cn('relative', className)}>
      {/* Aurora respirando suavemente atrás da tela do sistema */}
      <div
        aria-hidden="true"
        className={cn(
          'gp-aurora-breathe pointer-events-none absolute -inset-4 sm:-inset-8 rounded-[2.5rem] bg-gradient-to-tr blur-3xl',
          accentGlow,
        )}
      />

      <div className="relative overflow-hidden rounded-2xl sm:rounded-3xl border border-white/[0.12] bg-[#091326]/95 shadow-[0_32px_90px_-20px_rgba(2,6,23,0.9),inset_0_1px_0_rgba(255,255,255,0.12)] backdrop-blur-xl">
        {/* Barra superior de navegador */}
        <div className="flex items-center justify-between gap-3 border-b border-white/[0.08] bg-[#060e1f]/90 px-4 py-3">
          <div className="flex items-center gap-1.5 shrink-0">
            <span className="h-2.5 w-2.5 rounded-full bg-white/20" />
            <span className="h-2.5 w-2.5 rounded-full bg-white/15" />
            <span className="h-2.5 w-2.5 rounded-full bg-white/15" />
          </div>

          <div className="flex min-w-0 items-center gap-2 rounded-full border border-white/[0.08] bg-white/[0.04] px-3 py-1 text-[11px] text-slate-300/90">
            <Lock className="h-3 w-3 shrink-0 text-emerald-400" />
            <span className="truncate font-mono">gim-psique.vercel.app/{path}</span>
          </div>

          <div className="shrink-0">{badge ?? <span className="inline-block w-8" />}</div>
        </div>

        {/* Conteúdo da tela real */}
        <div className="p-4 sm:p-6">{children}</div>
      </div>
    </div>
  )
}

/* ============================================================================
   Cena 2 (Hero) — Carrossel Interativo das 5 Telas Principais
   1 clique = 1 tela | avanço automático pausa na interação
   ============================================================================ */
interface HeroSlide {
  id: 'agenda' | 'prontuario' | 'financeiro' | 'migracao' | 'personalizacao'
  label: string
  path: string
  caption: string
  icon: typeof CalendarDays
}

const HERO_SLIDES: HeroSlide[] = [
  {
    id: 'agenda',
    label: 'Agenda',
    path: 'agenda',
    caption: 'Recorrência semanal, confirmação no WhatsApp e Modo Privacidade.',
    icon: CalendarDays,
  },
  {
    id: 'prontuario',
    label: 'Prontuário',
    path: 'pacientes/prontuario',
    caption: 'Evolução oficial CFP separada das anotações privadas trancadas.',
    icon: Lock,
  },
  {
    id: 'financeiro',
    label: 'Financeiro & Receita Saúde',
    path: 'financeiro',
    caption: 'Fluxo claro + arquivo CSV do Receita Saúde sem pedir senha gov.br.',
    icon: Wallet,
  },
  {
    id: 'migracao',
    label: 'Migração & Backup',
    path: 'pacientes',
    caption: 'Importe sua planilha com conferência e receba backup semanal por e-mail.',
    icon: FileSpreadsheet,
  },
  {
    id: 'personalizacao',
    label: 'Personalização',
    path: 'configuracoes',
    caption: 'Seu logo, paleta de cores, tema claro/escuro, assinatura e Pix.',
    icon: Palette,
  },
]

export function HeroShowcaseCarousel() {
  const [activeIdx, setActiveIdx] = useState(0)
  const [paused, setPaused] = useState(false)
  const touchStartX = useRef<number | null>(null)

  useEffect(() => {
    if (paused) return
    const reduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (reduced) return

    const timer = window.setInterval(() => {
      setActiveIdx((prev) => (prev + 1) % HERO_SLIDES.length)
    }, 5400)
    return () => window.clearInterval(timer)
  }, [paused])

  function selectSlide(nextIndex: number) {
    setPaused(true)
    setActiveIdx((nextIndex + HERO_SLIDES.length) % HERO_SLIDES.length)
  }

  function handleTouchStart(e: TouchEvent<HTMLDivElement>) {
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
    <div className="space-y-4">
      {/* Navegação por abas das 5 telas */}
      <div className="flex flex-wrap items-center justify-center gap-2">
        {HERO_SLIDES.map((slide, idx) => {
          const Icon = slide.icon
          const active = idx === activeIdx
          return (
            <button
              key={slide.id}
              type="button"
              onClick={() => selectSlide(idx)}
              className={cn(
                'inline-flex items-center gap-2 rounded-full border px-3.5 py-2 text-xs font-semibold transition-all cursor-pointer',
                active
                  ? 'border-sky-400/60 bg-sky-500/20 text-white shadow-[0_0_24px_rgba(56,189,248,0.22)]'
                  : 'border-white/[0.1] bg-white/[0.03] text-slate-300 hover:border-white/20 hover:bg-white/[0.07] hover:text-white',
              )}
            >
              <Icon className={cn('h-3.5 w-3.5', active ? 'text-sky-300' : 'text-slate-400')} />
              <span>{slide.label}</span>
            </button>
          )
        })}
      </div>

      {/* Palco principal em moldura de navegador */}
      <div onTouchStart={handleTouchStart} onTouchEnd={handleTouchEnd}>
        <BrowserStageFrame
          path={current.path}
          badge={
            <div className="flex items-center gap-1">
              <button
                type="button"
                aria-label="Tela anterior"
                onClick={() => selectSlide(activeIdx - 1)}
                className="flex h-7 w-7 items-center justify-center rounded-lg border border-white/10 bg-white/[0.04] text-slate-300 hover:bg-white/10 hover:text-white cursor-pointer"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                aria-label="Próxima tela"
                onClick={() => selectSlide(activeIdx + 1)}
                className="flex h-7 w-7 items-center justify-center rounded-lg border border-white/10 bg-white/[0.04] text-slate-300 hover:bg-white/10 hover:text-white cursor-pointer"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          }
        >
          <div key={current.id} className="gp-slide-enter">
            {current.id === 'agenda' && <CompactAgendaPreview />}
            {current.id === 'prontuario' && <CompactProntuarioPreview />}
            {current.id === 'financeiro' && <CompactFinanceiroPreview />}
            {current.id === 'migracao' && <CompactMigracaoPreview />}
            {current.id === 'personalizacao' && <CompactPersonalizacaoPreview />}
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.07] pt-3 text-xs text-slate-400">
            <span>{current.caption}</span>
            <span className="font-mono text-[11px] text-slate-500">
              0{activeIdx + 1} / 0{HERO_SLIDES.length}
            </span>
          </div>
        </BrowserStageFrame>
      </div>
    </div>
  )
}

function CompactAgendaPreview() {
  const rows = [
    { time: '09:00', name: 'Camila Andrade', mode: 'Online', status: 'Confirmada', tone: 'sky' },
    { time: '10:30', name: 'Lucas Ferreira', mode: 'Presencial', status: 'Realizada', tone: 'emerald' },
    { time: '14:00', name: 'Beatriz Nogueira', mode: 'Online', status: 'Recorrente (8x)', tone: 'indigo' },
  ] as const

  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-12">
      <div className="md:col-span-8 space-y-2.5">
        <div className="flex items-center justify-between">
          <p className="font-display text-sm font-bold text-white">Agenda da Semana</p>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-sky-500/15 px-2.5 py-1 text-[11px] font-semibold text-sky-200 ring-1 ring-sky-400/30">
            <Repeat className="h-3 w-3" /> Recorrência ativa
          </span>
        </div>
        {rows.map((r) => (
          <div
            key={r.time}
            className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/[0.08] bg-white/[0.03] px-3.5 py-3"
          >
            <div className="flex items-center gap-3 min-w-0">
              <span className="rounded-lg bg-blue-600/25 px-2.5 py-1 font-mono text-xs font-bold text-sky-200 ring-1 ring-sky-400/30">
                {r.time}
              </span>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-white truncate">{r.name}</p>
                <p className="text-[11px] text-slate-400">{r.mode} • 50 min</p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <span
                className={cn(
                  'rounded-full px-2.5 py-0.5 text-[11px] font-semibold',
                  r.tone === 'emerald'
                    ? 'bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-400/30'
                    : r.tone === 'indigo'
                      ? 'bg-indigo-500/20 text-indigo-200 ring-1 ring-indigo-400/30'
                      : 'bg-sky-500/15 text-sky-200 ring-1 ring-sky-400/30',
                )}
              >
                {r.status}
              </span>
              <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-500/15 px-2 py-1 text-[11px] font-medium text-emerald-300">
                <MessageCircle className="h-3 w-3" /> WhatsApp
              </span>
            </div>
          </div>
        ))}
      </div>

      <div className="md:col-span-4 flex flex-col justify-between gap-3 rounded-2xl border border-white/[0.08] bg-white/[0.03] p-4">
        <div className="space-y-2">
          <span className="inline-flex items-center gap-1.5 text-xs font-bold text-sky-300">
            <EyeOff className="h-3.5 w-3.5" /> Modo Privacidade
          </span>
          <p className="text-xs text-slate-300 leading-relaxed">
            Um clique (ou Ctrl + Shift + P) substitui nomes, queixas e valores sem deixá-los
            expostos na tela.
          </p>
        </div>
        <div className="rounded-xl border border-white/10 bg-[#060d1d] p-3 text-xs space-y-1">
          <p className="text-[10px] uppercase tracking-wider text-slate-400">Expediente configurado</p>
          <p className="font-semibold text-white">Seg a Sex • 08:00 às 19:00</p>
          <p className="text-[11px] text-amber-300">Aviso automático fora do horário</p>
        </div>
      </div>
    </div>
  )
}

function CompactProntuarioPreview() {
  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-12">
      <div className="md:col-span-7 rounded-2xl border border-white/[0.08] bg-white/[0.03] p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-bold uppercase tracking-wider text-sky-300">
            Evolução Oficial — CFP nº 001/2009
          </span>
          <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-300">
            Humor 8/10 • Ansiedade 3/10
          </span>
        </div>
        <p className="text-xs sm:text-sm text-slate-200 leading-relaxed">
          Paciente relata melhora na rotina de sono após aplicação das estratégias de higiene do
          sono e registro de pensamentos automáticos. Mantido plano terapêutico semanal.
        </p>
        <div className="flex items-center gap-2 text-[11px] text-slate-400 pt-1">
          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
          Histórico de edições preservado com data e hora
        </div>
      </div>

      <div className="md:col-span-5 rounded-2xl border border-amber-400/25 bg-amber-500/[0.07] p-4 space-y-3">
        <div className="flex items-center justify-between">
          <span className="inline-flex items-center gap-1.5 text-xs font-bold text-amber-200">
            <Lock className="h-3.5 w-3.5" /> Anotações Privadas
          </span>
          <span className="rounded-full bg-amber-500/20 px-2 py-0.5 text-[10px] font-semibold text-amber-200">
            Ocultas por padrão
          </span>
        </div>
        <div className="rounded-xl border border-amber-400/20 bg-[#060d1d]/80 p-3 text-xs text-slate-400">
          Conteúdo reservado exclusivamente ao profissional — nunca sai em relatórios nem em
          declarações.
        </div>
        <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-amber-200">
          <ShieldCheck className="h-3.5 w-3.5" /> Isolamento rigoroso por conta (RLS)
        </div>
      </div>
    </div>
  )
}

function CompactFinanceiroPreview() {
  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-12">
      <div className="md:col-span-6 space-y-3">
        <div className="grid grid-cols-2 gap-2.5">
          <div className="rounded-xl border border-emerald-400/25 bg-emerald-500/10 p-3">
            <p className="text-[10px] uppercase tracking-wider text-emerald-200/80">Recebido</p>
            <p className="mt-1 font-display text-lg font-extrabold text-emerald-300">R$ 6.480,00</p>
          </div>
          <div className="rounded-xl border border-amber-400/25 bg-amber-500/10 p-3">
            <p className="text-[10px] uppercase tracking-wider text-amber-200/80">A receber</p>
            <p className="mt-1 font-display text-lg font-extrabold text-amber-300">R$ 540,00</p>
          </div>
        </div>
        <div className="rounded-xl border border-white/[0.08] bg-white/[0.03] px-3.5 py-2.5 flex items-center justify-between text-xs">
          <span className="text-slate-200 font-medium">Comprovante de pagamento + Pix</span>
          <span className="rounded-lg bg-white/10 px-2 py-1 text-[11px] font-semibold text-sky-200">
            PDF na hora
          </span>
        </div>
      </div>

      <div className="md:col-span-6 rounded-2xl border border-sky-400/25 bg-sky-500/[0.08] p-4 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-xs font-bold text-white">
            <Receipt className="h-4 w-4 text-sky-300" /> Receita Saúde (e-CAC)
          </span>
          <span className="rounded-full bg-emerald-500/20 px-2 py-0.5 text-[10px] font-semibold text-emerald-300">
            CSV oficial pronto
          </span>
        </div>
        <p className="text-xs text-slate-300 leading-relaxed">
          Arquivo em lote no padrão do Carnê-Leão Web (até 1.000 recibos por arquivo), separando
          pacientes sem CPF automaticamente.
        </p>
        <p className="text-[11px] font-semibold text-emerald-300">
          O GimPsique nunca pede nem guarda sua senha gov.br.
        </p>
      </div>
    </div>
  )
}

function CompactMigracaoPreview() {
  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-12">
      <div className="md:col-span-7 rounded-2xl border border-white/[0.08] bg-white/[0.03] p-4 space-y-3">
        <div className="flex items-center justify-between">
          <span className="inline-flex items-center gap-1.5 text-xs font-bold text-white">
            <Upload className="h-4 w-4 text-sky-300" /> Importar pacientes (.csv / .xlsx)
          </span>
          <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-300">
            Colunas detectadas
          </span>
        </div>
        <div className="grid grid-cols-3 gap-2 text-[11px]">
          {[
            { from: 'Paciente', to: 'Nome completo' },
            { from: 'Celular', to: 'WhatsApp' },
            { from: 'Valor', to: 'Valor da sessão' },
          ].map((col) => (
            <div
              key={col.from}
              className="rounded-lg border border-white/10 bg-[#060d1d] p-2 space-y-0.5"
            >
              <p className="text-slate-400">{col.from}</p>
              <p className="font-semibold text-sky-300">→ {col.to}</p>
            </div>
          ))}
        </div>
      </div>

      <div className="md:col-span-5 rounded-2xl border border-white/[0.08] bg-white/[0.03] p-4 space-y-2.5">
        <span className="inline-flex items-center gap-1.5 text-xs font-bold text-white">
          <Mail className="h-4 w-4 text-sky-300" /> Backup semanal automático
        </span>
        <p className="text-xs text-slate-300 leading-relaxed">
          Receba a cada 7 dias no seu e-mail uma cópia em Excel dos seus pacientes e do financeiro
          do mês.
        </p>
        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-300">
          <Download className="h-3.5 w-3.5" /> Exporte tudo quando quiser
        </span>
      </div>
    </div>
  )
}

function CompactPersonalizacaoPreview() {
  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-12">
      <div className="md:col-span-7 rounded-2xl border border-white/[0.08] bg-white/[0.03] p-4 space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-600 font-display text-xs font-bold text-white">
              ML
            </span>
            <div>
              <p className="text-sm font-bold text-white leading-tight">Clínica Mente Leve</p>
              <p className="text-[11px] text-slate-400">por GimPsique</p>
            </div>
          </div>
          <span className="rounded-full bg-emerald-500/20 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-300">
            Verde Equilíbrio
          </span>
        </div>
        <div className="flex items-center gap-2 pt-1">
          {ACCENT_PALETTE_LIST.map((p) => (
            <span
              key={p.id}
              className="h-5 w-5 rounded-full ring-2 ring-white/20"
              style={{ backgroundColor: p.swatch }}
            />
          ))}
          <span className="ml-2 text-[11px] text-slate-400">Tema claro ou escuro • 3 fontes</span>
        </div>
      </div>

      <div className="md:col-span-5 rounded-2xl border border-white/15 bg-white p-3.5 text-slate-900 space-y-2">
        <div className="flex items-center justify-between border-b border-slate-200 pb-2">
          <p className="text-xs font-bold text-emerald-800">Clínica Mente Leve</p>
          <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
            Comprovante
          </span>
        </div>
        <p className="text-[11px] text-slate-600">Assinatura digitalizada + Chave Pix no PDF</p>
        <p className="text-[10px] text-slate-400">Gerado pelo GimPsique</p>
      </div>
    </div>
  )
}

/* ============================================================================
   Cena 3 — Agenda (Interativa com botão real de Modo Privacidade)
   ============================================================================ */
export function AgendaSceneFrame() {
  const [privacyOn, setPrivacyOn] = useState(false)

  const columns = [
    {
      day: 'SEG 14',
      sessions: [
        { time: '09:00', name: 'Camila Andrade', mode: 'Online', tag: 'Confirmada', recur: true },
        { time: '14:00', name: 'Rafael Mendes', mode: 'Presencial', tag: 'Agendada', recur: true },
      ],
    },
    {
      day: 'TER 15',
      sessions: [
        { time: '10:00', name: 'Beatriz Nogueira', mode: 'Online', tag: 'Realizada', recur: false },
        { time: '16:00', name: 'Thiago Costa', mode: 'Online', tag: 'Confirmada', recur: true },
      ],
    },
    {
      day: 'QUA 16',
      sessions: [
        { time: '11:00', name: 'Juliana Prado', mode: 'Presencial', tag: 'Confirmada', recur: true },
        { time: '19:30', name: 'André Souza', mode: 'Online', tag: 'Fora do horário', recur: false },
      ],
    },
  ]

  return (
    <BrowserStageFrame
      path="agenda"
      accentGlow="from-sky-500/35 via-blue-600/20 to-cyan-500/25"
      badge={
        <button
          type="button"
          onClick={() => setPrivacyOn((v) => !v)}
          className={cn(
            'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-all cursor-pointer',
            privacyOn
              ? 'border-sky-400/60 bg-sky-500/25 text-sky-100'
              : 'border-white/15 bg-white/[0.05] text-slate-200 hover:bg-white/10',
          )}
        >
          {privacyOn ? <EyeOff className="h-3 w-3" /> : <Eye className="h-3 w-3" />}
          <span>{privacyOn ? 'Privacidade ativa' : 'Testar Privacidade'}</span>
        </button>
      }
    >
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="rounded-lg bg-blue-600 px-3 py-1 text-xs font-bold text-white">
              Semana
            </span>
            <span className="text-xs font-semibold text-slate-300">14 dez – 20 dez</span>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/[0.06] px-3 py-1 text-[11px] text-sky-200 ring-1 ring-white/10">
            <Repeat className="h-3 w-3 text-sky-300" />
            Recorrência semanal: 8 sessões previstas
          </span>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          {columns.map((col) => (
            <div
              key={col.day}
              className="rounded-2xl border border-white/[0.08] bg-white/[0.025] p-3 space-y-2.5"
            >
              <p className="text-[11px] font-bold uppercase tracking-wider text-sky-300">
                {col.day}
              </p>
              {col.sessions.map((s) => (
                <div
                  key={`${col.day}-${s.time}`}
                  className="rounded-xl border border-white/[0.08] bg-[#0b1730] p-3 space-y-2"
                >
                  <div className="flex items-center justify-between gap-1 text-[11px]">
                    <span className="inline-flex items-center gap-1 font-mono font-bold text-sky-200">
                      <Clock className="h-3 w-3" />
                      {s.time}
                    </span>
                    <span
                      className={cn(
                        'rounded-full px-2 py-0.5 text-[10px] font-semibold',
                        s.tag === 'Fora do horário'
                          ? 'bg-amber-500/20 text-amber-200'
                          : s.tag === 'Realizada'
                            ? 'bg-emerald-500/20 text-emerald-300'
                            : 'bg-sky-500/20 text-sky-200',
                      )}
                    >
                      {s.tag}
                    </span>
                  </div>
                  <p
                    className={cn(
                      'text-xs font-semibold truncate',
                      privacyOn ? 'text-slate-400 italic select-none' : 'text-white',
                    )}
                  >
                    {privacyOn ? 'Paciente oculto' : s.name}
                  </p>
                  <div className="flex items-center justify-between text-[10px] text-slate-400">
                    <span className="inline-flex items-center gap-1">
                      <Video className="h-3 w-3 text-sky-400" />
                      {s.mode}
                    </span>
                    {!privacyOn && (
                      <span className="inline-flex items-center gap-1 text-emerald-300 font-medium">
                        <MessageCircle className="h-3 w-3" /> Confirmar
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          ))}
        </div>
      </div>
    </BrowserStageFrame>
  )
}

/* ============================================================================
   Cena 4 — Prontuário com Sigilo (Evolução Oficial + Notas Privadas Separadas)
   ============================================================================ */
export function ProntuarioSceneFrame() {
  const [privateRevealed, setPrivateRevealed] = useState(false)

  return (
    <BrowserStageFrame
      path="pacientes/prontuario"
      accentGlow="from-indigo-500/35 via-blue-600/20 to-violet-500/25"
      badge={
        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[10px] font-semibold text-emerald-300 ring-1 ring-emerald-400/30">
          <ShieldCheck className="h-3 w-3" /> CFP nº 001/2009
        </span>
      }
    >
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Gráfico leve em SVG puro: Humor x Ansiedade */}
        <div className="lg:col-span-5 rounded-2xl border border-white/[0.08] bg-white/[0.03] p-4 space-y-3">
          <div className="flex items-center justify-between">
            <p className="text-xs font-bold text-white">Evolução Humor × Ansiedade</p>
            <div className="flex items-center gap-3 text-[10px]">
              <span className="inline-flex items-center gap-1 text-sky-300">
                <span className="h-2 w-2 rounded-full bg-sky-400" /> Humor
              </span>
              <span className="inline-flex items-center gap-1 text-amber-300">
                <span className="h-2 w-2 rounded-full bg-amber-400" /> Ansiedade
              </span>
            </div>
          </div>

          <svg
            viewBox="0 0 280 120"
            className="w-full h-32 overflow-visible"
            role="img"
            aria-label="Gráfico ilustrativo de evolução de humor e ansiedade"
          >
            {[25, 55, 85].map((y) => (
              <line
                key={y}
                x1="12"
                y1={y}
                x2="268"
                y2={y}
                stroke="rgba(148,163,184,0.16)"
                strokeDasharray="3 4"
              />
            ))}
            {/* Linha Humor (subindo) */}
            <polyline
              fill="none"
              stroke="#38bdf8"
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
                r="4"
                fill="#38bdf8"
                stroke="#091326"
                strokeWidth="2"
              />
            ))}
            {/* Linha Ansiedade (descendo) */}
            <polyline
              fill="none"
              stroke="#fbbf24"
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
                r="3.8"
                fill="#fbbf24"
                stroke="#091326"
                strokeWidth="2"
              />
            ))}
            {['02/11', '09/11', '16/11', '23/11', '30/11'].map((label, idx) => (
              <text
                key={label}
                x={20 + idx * 58}
                y="112"
                textAnchor="middle"
                fill="#94a3b8"
                fontSize="9"
              >
                {label}
              </text>
            ))}
          </svg>
        </div>

        {/* Evolução oficial + Bloco separado de Anotações Privadas */}
        <div className="lg:col-span-7 space-y-3">
          <div className="rounded-2xl border border-white/[0.08] bg-white/[0.03] p-4 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-sky-300">
                Evolução de Prontuário (Oficial)
              </span>
              <span className="text-[10px] text-slate-400">Sessão 14/12 • 50 min</span>
            </div>
            <p className="text-xs sm:text-sm text-slate-200 leading-relaxed">
              Trabalhada reorganização de limites no ambiente de trabalho e identificação de
              gatilhos ansiogênicos. Paciente apresenta maior clareza nas decisões cotidianas.
            </p>
          </div>

          <div className="rounded-2xl border border-amber-400/30 bg-amber-500/[0.08] p-4 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-amber-200">
                <Lock className="h-3.5 w-3.5" />
                Anotações Privadas do Profissional
              </span>
              <button
                type="button"
                onClick={() => setPrivateRevealed((v) => !v)}
                className="inline-flex items-center gap-1 rounded-lg border border-amber-300/35 bg-amber-400/10 px-2.5 py-1 text-[11px] font-semibold text-amber-100 hover:bg-amber-400/20 cursor-pointer"
              >
                {privateRevealed ? <EyeOff className="h-3 w-3" /> : <Eye className="h-3 w-3" />}
                {privateRevealed ? 'Ocultar nota' : 'Testar revelar'}
              </button>
            </div>

            {privateRevealed ? (
              <p className="text-xs text-amber-100/90 leading-relaxed">
                Hipótese clínica em investigação: explorar na próxima sessão a dinâmica familiar
                mencionada ao final do atendimento. (Nunca exportada em declarações ou relatórios.)
              </p>
            ) : (
              <p className="text-xs text-slate-400 italic">
                Conteúdo trancado por padrão. Só aparece quando você clica em revelar.
              </p>
            )}
          </div>
        </div>
      </div>
    </BrowserStageFrame>
  )
}

/* ============================================================================
   Cena 5 — Financeiro + Receita Saúde (sem senha gov.br)
   ============================================================================ */
export function FinanceiroReceitaSceneFrame() {
  return (
    <BrowserStageFrame
      path="financeiro"
      accentGlow="from-emerald-500/30 via-sky-500/20 to-blue-600/30"
      badge={
        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[10px] font-semibold text-emerald-300 ring-1 ring-emerald-400/30">
          <ShieldCheck className="h-3 w-3" /> Sem senha gov.br
        </span>
      }
    >
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Financeiro do mês */}
        <div className="lg:col-span-6 space-y-3">
          <p className="text-xs font-bold uppercase tracking-wider text-slate-400">
            Fluxo do mês em tempo real
          </p>
          <div className="grid grid-cols-3 gap-2">
            <div className="rounded-xl border border-emerald-400/25 bg-emerald-500/10 p-3">
              <p className="text-[10px] text-emerald-200/80">Recebido</p>
              <p className="mt-1 font-display text-sm sm:text-base font-extrabold text-emerald-300">
                R$ 6.480
              </p>
            </div>
            <div className="rounded-xl border border-amber-400/25 bg-amber-500/10 p-3">
              <p className="text-[10px] text-amber-200/80">A receber</p>
              <p className="mt-1 font-display text-sm sm:text-base font-extrabold text-amber-300">
                R$ 540
              </p>
            </div>
            <div className="rounded-xl border border-sky-400/25 bg-sky-500/10 p-3">
              <p className="text-[10px] text-sky-200/80">Previsão</p>
              <p className="mt-1 font-display text-sm sm:text-base font-extrabold text-sky-200">
                R$ 1.800
              </p>
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/[0.08] bg-[#0b1730] px-3 py-2.5 text-xs">
              <div>
                <p className="font-semibold text-white">Camila Andrade</p>
                <p className="text-[11px] text-slate-400">Pago via Pix • 12/12</p>
              </div>
              <div className="flex items-center gap-2">
                <span className="font-bold text-emerald-300">+ R$ 180,00</span>
                <span className="rounded-lg border border-white/15 bg-white/[0.06] px-2 py-1 text-[10px] font-semibold text-slate-200">
                  Comprovante
                </span>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/[0.08] bg-[#0b1730] px-3 py-2.5 text-xs">
              <div>
                <p className="font-semibold text-white">Lucas Ferreira</p>
                <p className="text-[11px] text-amber-300">Pendente • Sessão realizada</p>
              </div>
              <div className="flex items-center gap-2">
                <span className="font-bold text-amber-200">R$ 180,00</span>
                <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-500/20 px-2 py-1 text-[10px] font-semibold text-emerald-300">
                  <MessageCircle className="h-3 w-3" /> Cobrar + Pix
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Receita Saúde em lote */}
        <div className="lg:col-span-6 rounded-2xl border border-sky-400/25 bg-gradient-to-br from-sky-500/[0.1] to-blue-600/[0.05] p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-white">
              <Receipt className="h-4 w-4 text-sky-300" />
              Receita Saúde — Arquivo em Lote
            </span>
            <span className="rounded-full bg-sky-500/20 px-2.5 py-0.5 text-[10px] font-semibold text-sky-200">
              Dezembro/2026
            </span>
          </div>

          <div className="rounded-xl border border-white/10 bg-[#060d1d]/90 p-3 space-y-1.5 font-mono text-[10px] text-slate-300 overflow-x-auto">
            <p className="text-sky-300">receita-saude-2026-12.csv (padrão Carnê-Leão Web)</p>
            <p className="whitespace-nowrap text-slate-400">
              12/12/2026;R01.001.001;255;180,00;;Sessao psicoterapia;PF;•••;•••;;;
            </p>
          </div>

          <div className="flex items-start gap-2 rounded-xl border border-amber-400/25 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-100">
            <AlertTriangle className="h-3.5 w-3.5 text-amber-300 shrink-0 mt-0.5" />
            <span>Pacientes sem CPF ficam de fora automaticamente com atalho para completar.</span>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-emerald-300">
              <CheckCircle2 className="h-3.5 w-3.5" />
              Nunca pedimos sua senha gov.br
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-[11px] font-bold text-white">
              <Download className="h-3.5 w-3.5" />
              Gerar CSV oficial
            </span>
          </div>
        </div>
      </div>
    </BrowserStageFrame>
  )
}

/* ============================================================================
   Cena 6 — Migração Fácil e Backup Automático por E-mail
   ============================================================================ */
export function MigracaoBackupSceneFrame() {
  return (
    <BrowserStageFrame
      path="pacientes"
      accentGlow="from-cyan-500/30 via-blue-600/20 to-emerald-500/25"
    >
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Conferência de importação */}
        <div className="lg:col-span-7 rounded-2xl border border-white/[0.08] bg-white/[0.03] p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-white">
              <FileSpreadsheet className="h-4 w-4 text-sky-300" />
              Importar Pacientes (.csv, .xlsx, .xls)
            </span>
            <div className="flex items-center gap-1.5 text-[10px]">
              <span className="rounded-full bg-emerald-500/20 px-2 py-0.5 font-semibold text-emerald-300">
                42 novos
              </span>
              <span className="rounded-full bg-amber-500/20 px-2 py-0.5 font-semibold text-amber-200">
                3 repetidos (pular)
              </span>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
            {[
              { col: 'Nome do Cliente', mapped: 'Nome completo' },
              { col: 'Celular / Zap', mapped: 'WhatsApp' },
              { col: 'Documento', mapped: 'CPF' },
              { col: 'Valor Consulta', mapped: 'Valor sessão' },
            ].map((item) => (
              <div
                key={item.col}
                className="rounded-xl border border-white/10 bg-[#0b1730] p-2.5 space-y-1"
              >
                <p className="text-[10px] text-slate-400 truncate">{item.col}</p>
                <p className="font-semibold text-sky-200 truncate">→ {item.mapped}</p>
              </div>
            ))}
          </div>

          <p className="text-[11px] text-slate-400">
            Leitura feita localmente no navegador: nenhum arquivo enviado fica guardado no servidor.
          </p>
        </div>

        {/* Exportação + Backup automático semanal */}
        <div className="lg:col-span-5 rounded-2xl border border-white/[0.08] bg-white/[0.03] p-4 space-y-3">
          <span className="inline-flex items-center gap-1.5 text-xs font-bold text-white">
            <Mail className="h-4 w-4 text-emerald-300" />
            Exportação & Backup Automático
          </span>

          <div className="space-y-2 text-xs">
            <div className="flex items-center justify-between rounded-xl border border-white/10 bg-[#0b1730] px-3 py-2">
              <span className="text-slate-200">Exportar pacientes (Excel)</span>
              <span className="text-[11px] font-semibold text-sky-300">.xlsx</span>
            </div>
            <div className="flex items-center justify-between rounded-xl border border-white/10 bg-[#0b1730] px-3 py-2">
              <span className="text-slate-200">Backup completo por período</span>
              <span className="text-[11px] font-semibold text-sky-300">4 abas</span>
            </div>
            <div className="flex items-center justify-between rounded-xl border border-emerald-400/30 bg-emerald-500/10 px-3 py-2">
              <span className="font-semibold text-emerald-200">E-mail automático a cada 7 dias</span>
              <span className="rounded-full bg-emerald-500/25 px-2 py-0.5 text-[10px] font-bold text-emerald-200">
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
   Cena 7 — Personalização (Interativa ao vivo: 6 cores + Claro/Escuro)
   ============================================================================ */
export function PersonalizacaoSceneFrame() {
  const [cor, setCor] = useState<CorPrincipal>('azul')
  const [darkDemo, setDarkDemo] = useState(true)

  const palette = getAccentPalette(cor)

  return (
    <BrowserStageFrame
      path="configuracoes"
      accentGlow="from-violet-500/30 via-blue-500/25 to-emerald-500/25"
      badge={
        <button
          type="button"
          onClick={() => setDarkDemo((v) => !v)}
          className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.06] px-2.5 py-1 text-[11px] font-semibold text-slate-200 hover:bg-white/15 cursor-pointer"
        >
          {darkDemo ? <Sun className="h-3 w-3 text-amber-300" /> : <Moon className="h-3 w-3 text-sky-300" />}
          <span>{darkDemo ? 'Ver tema claro' : 'Ver tema escuro'}</span>
        </button>
      }
    >
      <div className="space-y-4">
        {/* Seletor real das 6 paletas */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            {ACCENT_PALETTE_LIST.map((item) => {
              const active = item.id === cor
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setCor(item.id)}
                  className={cn(
                    'inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-semibold transition-all cursor-pointer',
                    active
                      ? 'border-white/40 bg-white/15 text-white'
                      : 'border-white/10 bg-white/[0.03] text-slate-300 hover:bg-white/[0.08]',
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
          <span className="text-[11px] text-slate-400">Clique nas cores para testar ao vivo</span>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-12">
          {/* Topo personalizado */}
          <div
            className="md:col-span-6 rounded-2xl border p-4 space-y-3 transition-colors"
            style={{
              backgroundColor: darkDemo ? '#0c162b' : '#f8fafc',
              borderColor: darkDemo ? 'rgba(255,255,255,0.1)' : '#e2e8f0',
            }}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <div
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl font-display text-xs font-bold text-white shadow-sm"
                  style={{ backgroundColor: palette.primary }}
                >
                  ML
                </div>
                <div className="min-w-0">
                  <p
                    className="text-sm font-bold truncate"
                    style={{ color: darkDemo ? '#f8fafc' : '#0f172a' }}
                  >
                    Clínica Mente Leve
                  </p>
                  <p
                    className="text-[11px] truncate"
                    style={{ color: darkDemo ? '#94a3b8' : '#64748b' }}
                  >
                    por <strong style={{ color: darkDemo ? palette.chartStrokeDark : palette.primary }}>GimPsique</strong>
                  </p>
                </div>
              </div>
              <span
                className="rounded-lg px-2.5 py-1 text-[11px] font-bold text-white shrink-0"
                style={{ backgroundColor: palette.primary }}
              >
                + Sessão
              </span>
            </div>

            <div
              className="rounded-xl border p-3 flex items-center justify-between"
              style={{
                backgroundColor: darkDemo ? '#111e38' : '#ffffff',
                borderColor: darkDemo ? 'rgba(255,255,255,0.08)' : '#e2e8f0',
              }}
            >
              <div>
                <p
                  className="text-xs font-semibold"
                  style={{ color: darkDemo ? '#f1f5f9' : '#0f172a' }}
                >
                  Menu, botões e gráficos na sua cor
                </p>
                <p className="text-[11px]" style={{ color: darkDemo ? '#94a3b8' : '#64748b' }}>
                  Foto no perfil • 3 tamanhos de letra • Tela inicial
                </p>
              </div>
            </div>
          </div>

          {/* Comprovante PDF personalizado com assinatura + Pix */}
          <div className="md:col-span-6 overflow-hidden rounded-2xl border border-slate-200 bg-white text-slate-900 shadow-lg">
            <div
              className="h-2 w-full"
              style={{
                background: `linear-gradient(90deg, ${palette.primaryDark}, ${palette.primary}, ${palette.primaryLight})`,
              }}
            />
            <div className="p-4 space-y-2.5">
              <div className="flex items-center justify-between border-b border-slate-200 pb-2">
                <div>
                  <p className="text-xs font-bold" style={{ color: palette.primaryDark }}>
                    Clínica Mente Leve
                  </p>
                  <p className="text-[10px] text-slate-500">Psicologia Clínica • CRP 06/00000</p>
                </div>
                <span
                  className="rounded-full px-2 py-0.5 text-[10px] font-semibold"
                  style={{
                    backgroundColor: palette.softBg,
                    color: palette.primary,
                    border: `1px solid ${palette.softBorder}`,
                  }}
                >
                  Comprovante
                </span>
              </div>

              <div className="flex items-center justify-between text-xs">
                <span className="inline-flex items-center gap-1 text-slate-600">
                  <KeyRound className="h-3.5 w-3.5" style={{ color: palette.primary }} />
                  Chave Pix visível no recibo
                </span>
                <span className="font-display font-extrabold" style={{ color: palette.primary }}>
                  R$ 180,00
                </span>
              </div>

              <div className="flex items-center justify-between border-t border-slate-100 pt-2 text-[10px] text-slate-500">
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
