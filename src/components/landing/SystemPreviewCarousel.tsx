import { useEffect, useRef, useState, type TouchEvent } from 'react'
import {
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  EyeOff,
  FileCheck2,
  Lock,
  Receipt,
  Repeat,
  Video,
  Wallet,
} from 'lucide-react'
import { cn } from '@/lib/utils'

interface SlideMeta {
  id: 'agenda' | 'prontuario' | 'financeiro'
  tabLabel: string
  title: string
  description: string
}

const SLIDES: SlideMeta[] = [
  {
    id: 'agenda',
    tabLabel: 'Agenda',
    title: 'Agenda — suas sessões da semana num olhar só',
    description:
      'Sessões recorrentes semanais, atendimentos online ou presenciais e controle de faltas sem complicação.',
  },
  {
    id: 'prontuario',
    tabLabel: 'Prontuário',
    title: 'Prontuário — evolução oficial separada das anotações privadas',
    description:
      'Escalas de humor e ansiedade, registro oficial organizado e suas anotações pessoais trancadas até você revelar.',
  },
  {
    id: 'financeiro',
    tabLabel: 'Financeiro',
    title: 'Financeiro — quem pagou, quem está pendente e recibo na hora',
    description:
      'Veja receitas, despesas e pendências do mês com clareza e emita o comprovante do paciente em segundos.',
  },
]

const FLOATING_BADGES = [
  {
    id: 'sessao',
    label: 'Sessão confirmada',
    icon: CheckCircle2,
    tone: 'text-emerald-700 bg-emerald-50 border-emerald-200',
    position: 'hidden md:flex -top-4 -left-5 gp-float',
    delayMs: 180,
  },
  {
    id: 'recibo',
    label: 'Recibo gerado',
    icon: FileCheck2,
    tone: 'text-blue-700 bg-blue-50 border-blue-200',
    position: 'hidden md:flex -top-4 -right-4 gp-float-delayed',
    delayMs: 520,
  },
  {
    id: 'privacidade',
    label: 'Modo Privacidade ativado',
    icon: EyeOff,
    tone: 'text-indigo-700 bg-indigo-50 border-indigo-200',
    position: 'hidden lg:flex bottom-20 -left-8 gp-float-delayed',
    delayMs: 860,
  },
  {
    id: 'pix',
    label: 'Pagamento recebido via Pix',
    icon: Wallet,
    tone: 'text-emerald-800 bg-white border-emerald-200',
    position: 'hidden md:flex bottom-16 -right-5 gp-float',
    delayMs: 1200,
  },
] as const

export function SystemPreviewCarousel() {
  const [activeIndex, setActiveIndex] = useState(0)
  const [pausedByUser, setPausedByUser] = useState(false)
  const [demoPrivacyBlur, setDemoPrivacyBlur] = useState(false)
  const [visibleBadges, setVisibleBadges] = useState<number>(0)
  const touchStartX = useRef<number | null>(null)

  // Entrada sequencial suave dos cartões flutuantes
  useEffect(() => {
    const timers = FLOATING_BADGES.map((badge, idx) =>
      window.setTimeout(() => {
        setVisibleBadges((prev) => Math.max(prev, idx + 1))
      }, badge.delayMs),
    )
    return () => timers.forEach((t) => window.clearTimeout(t))
  }, [])

  // Avança sozinho a cada 4.5s e pausa assim que o usuário interage
  useEffect(() => {
    if (pausedByUser) return
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (prefersReduced) return

    const interval = window.setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % SLIDES.length)
    }, 4500)
    return () => window.clearInterval(interval)
  }, [pausedByUser])

  function goToSlide(index: number) {
    setPausedByUser(true)
    setActiveIndex((index + SLIDES.length) % SLIDES.length)
  }

  function handleTouchStart(event: TouchEvent<HTMLDivElement>) {
    touchStartX.current = event.touches[0]?.clientX ?? null
  }

  function handleTouchEnd(event: TouchEvent<HTMLDivElement>) {
    if (touchStartX.current === null) return
    const endX = event.changedTouches[0]?.clientX ?? touchStartX.current
    const diff = touchStartX.current - endX
    touchStartX.current = null
    if (Math.abs(diff) < 38) return
    setPausedByUser(true)
    if (diff > 0) {
      setActiveIndex((prev) => (prev + 1) % SLIDES.length)
    } else {
      setActiveIndex((prev) => (prev - 1 + SLIDES.length) % SLIDES.length)
    }
  }

  const currentSlide = SLIDES[activeIndex]

  return (
    <div className="relative mx-auto w-full max-w-2xl">
      {/* Cartõezinhos flutuantes ao redor da prévia */}
      {FLOATING_BADGES.map((badge, idx) => {
        const Icon = badge.icon
        const shown = visibleBadges > idx
        return (
          <div
            key={badge.id}
            aria-hidden="true"
            className={cn(
              'pointer-events-none absolute z-20 items-center gap-2 rounded-2xl border px-3.5 py-2 text-xs font-semibold shadow-lg shadow-blue-950/15 backdrop-blur-sm transition-all duration-500',
              badge.tone,
              badge.position,
              shown ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-3',
            )}
          >
            <Icon className="h-3.5 w-3.5 shrink-0" />
            <span className="whitespace-nowrap">{badge.label}</span>
          </div>
        )
      })}

      {/* Moldura de navegador do sistema */}
      <div
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
        className="relative overflow-hidden rounded-3xl border border-white/25 bg-white shadow-2xl shadow-blue-950/35"
      >
        {/* Barra superior do navegador */}
        <div className="flex items-center justify-between gap-3 border-b border-slate-100 bg-slate-50 px-4 py-3">
          <div className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-rose-300" />
            <span className="h-2.5 w-2.5 rounded-full bg-amber-300" />
            <span className="h-2.5 w-2.5 rounded-full bg-emerald-300" />
          </div>

          {/* Abas clicáveis das 3 telas */}
          <div className="flex items-center gap-1 rounded-xl bg-slate-200/70 p-1">
            {SLIDES.map((slide, idx) => (
              <button
                key={slide.id}
                type="button"
                onClick={() => goToSlide(idx)}
                className={cn(
                  'rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-all cursor-pointer',
                  activeIndex === idx
                    ? 'bg-blue-700 text-white shadow-xs'
                    : 'text-slate-600 hover:text-blue-800',
                )}
              >
                {slide.tabLabel}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => {
              setPausedByUser(true)
              setDemoPrivacyBlur((prev) => !prev)
            }}
            title="Experimentar Modo Privacidade na prévia"
            className={cn(
              'hidden sm:inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-semibold transition-colors cursor-pointer',
              demoPrivacyBlur
                ? 'border-blue-300 bg-blue-100 text-blue-900'
                : 'border-slate-200 bg-white text-slate-600 hover:border-blue-300',
            )}
          >
            <EyeOff className="h-3 w-3" />
            <span>{demoPrivacyBlur ? 'Privacidade ativa' : 'Privacidade'}</span>
          </button>
        </div>

        {/* Área do carrossel com transição suave */}
        <div className="relative min-h-[300px] sm:min-h-[320px] bg-slate-50/60 p-4 sm:p-5">
          {/* SLIDE 1: AGENDA */}
          {activeIndex === 0 && (
            <div key="slide-agenda" className="gp-fade-up space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-blue-100 text-blue-700">
                    <CalendarDays className="h-4 w-4" />
                  </div>
                  <div>
                    <p className="font-display text-xs font-bold text-slate-900">
                      Semana Atual — Terça-feira
                    </p>
                    <p className="text-[11px] text-slate-500">
                      3 sessões agendadas • Dados fictícios de demonstração
                    </p>
                  </div>
                </div>
                <span className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-2.5 py-1 text-[10px] font-semibold text-blue-700">
                  <Repeat className="h-3 w-3" />
                  Recorrente
                </span>
              </div>

              <div className="space-y-2.5">
                {[
                  {
                    hora: '09:00',
                    paciente: 'Mariana Souza',
                    tipo: 'Online',
                    status: 'Realizada',
                    tone: 'border-l-emerald-600 bg-emerald-50/40',
                    badge: 'bg-emerald-100 text-emerald-800',
                  },
                  {
                    hora: '14:00',
                    paciente: 'Lucas Pereira',
                    tipo: 'Online',
                    status: 'Confirmada',
                    tone: 'border-l-blue-600 bg-blue-50/40',
                    badge: 'bg-blue-100 text-blue-800',
                  },
                  {
                    hora: '16:30',
                    paciente: 'Beatriz Alves',
                    tipo: 'Presencial',
                    status: 'Agendada',
                    tone: 'border-l-indigo-500 bg-white',
                    badge: 'bg-slate-100 text-slate-700',
                  },
                ].map((item) => (
                  <div
                    key={item.hora}
                    className={cn(
                      'flex items-center justify-between gap-3 rounded-2xl border border-slate-200/80 border-l-4 px-3.5 py-2.5',
                      item.tone,
                    )}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="inline-flex items-center gap-1 font-display text-xs font-bold text-slate-700">
                        <Clock className="h-3.5 w-3.5 text-blue-600" />
                        {item.hora}
                      </span>
                      <div className="min-w-0">
                        <p
                          className={cn(
                            'truncate text-xs font-semibold text-slate-900',
                            demoPrivacyBlur && 'privacy-blur',
                          )}
                        >
                          {item.paciente}
                        </p>
                        <p className="flex items-center gap-1 text-[11px] text-slate-500">
                          {item.tipo === 'Online' && <Video className="h-3 w-3 text-blue-600" />}
                          {item.tipo} • 50 min
                        </p>
                      </div>
                    </div>
                    <span
                      className={cn(
                        'shrink-0 rounded-full px-2.5 py-0.5 text-[10px] font-bold',
                        item.badge,
                      )}
                    >
                      {item.status}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* SLIDE 2: PRONTUÁRIO */}
          {activeIndex === 1 && (
            <div key="slide-prontuario" className="gp-fade-up space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p
                    className={cn(
                      'font-display text-sm font-bold text-slate-900',
                      demoPrivacyBlur && 'privacy-blur',
                    )}
                  >
                    Mariana Souza
                  </p>
                  <p className="text-[11px] text-slate-500">
                    Sessão realizada • Humor 7/10 • Ansiedade 4/10
                  </p>
                </div>
                <span className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-2.5 py-1 text-[10px] font-bold text-blue-800 border border-blue-200">
                  <FileCheck2 className="h-3 w-3" />
                  Registro Oficial
                </span>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-3.5 space-y-1.5">
                <p className="text-[11px] font-bold text-blue-900">Evolução do Prontuário</p>
                <p
                  className={cn(
                    'text-xs leading-relaxed text-slate-600',
                    demoPrivacyBlur && 'privacy-blur',
                  )}
                >
                  Paciente relatou melhora consistente na rotina de sono após aplicar os acordos
                  combinados na sessão anterior. Trabalhamos regulação emocional e limites no
                  trabalho.
                </p>
              </div>

              <div className="flex items-center justify-between gap-3 rounded-2xl border border-blue-200/80 bg-blue-50/70 px-3.5 py-3">
                <div className="flex items-center gap-2 min-w-0">
                  <Lock className="h-4 w-4 shrink-0 text-blue-700" />
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-blue-950">Anotações Privadas Sigilosas</p>
                    <p className="text-[11px] text-blue-800/80 truncate">
                      Ocultas por padrão — nunca entram em documentos ou recibos
                    </p>
                  </div>
                </div>
                <span className="shrink-0 rounded-lg bg-white px-2.5 py-1 text-[10px] font-semibold text-blue-800 ring-1 ring-blue-200">
                  Oculta
                </span>
              </div>
            </div>
          )}

          {/* SLIDE 3: FINANCEIRO */}
          {activeIndex === 2 && (
            <div key="slide-financeiro" className="gp-fade-up space-y-3">
              <div className="grid grid-cols-3 gap-2">
                <div className="rounded-2xl border border-emerald-200/80 bg-emerald-50/60 p-2.5">
                  <p className="text-[10px] font-semibold text-emerald-800">Recebido</p>
                  <p
                    className={cn(
                      'font-display text-sm font-extrabold text-emerald-700',
                      demoPrivacyBlur && 'privacy-blur',
                    )}
                  >
                    R$ 4.320
                  </p>
                </div>
                <div className="rounded-2xl border border-amber-200/80 bg-amber-50/60 p-2.5">
                  <p className="text-[10px] font-semibold text-amber-800">Pendente</p>
                  <p
                    className={cn(
                      'font-display text-sm font-extrabold text-amber-700',
                      demoPrivacyBlur && 'privacy-blur',
                    )}
                  >
                    R$ 540
                  </p>
                </div>
                <div className="rounded-2xl border border-blue-200/80 bg-blue-50/60 p-2.5">
                  <p className="text-[10px] font-semibold text-blue-800">Saldo do mês</p>
                  <p
                    className={cn(
                      'font-display text-sm font-extrabold text-blue-800',
                      demoPrivacyBlur && 'privacy-blur',
                    )}
                  >
                    R$ 3.790
                  </p>
                </div>
              </div>

              <div className="space-y-2">
                {[
                  {
                    paciente: 'Mariana Souza',
                    valor: 'R$ 180,00',
                    forma: 'Pix',
                    pago: true,
                  },
                  {
                    paciente: 'Lucas Pereira',
                    valor: 'R$ 180,00',
                    forma: 'Aguardando pagamento',
                    pago: false,
                  },
                ].map((row) => (
                  <div
                    key={row.paciente}
                    className="flex items-center justify-between gap-2 rounded-2xl border border-slate-200/80 bg-white px-3.5 py-2.5"
                  >
                    <div>
                      <p
                        className={cn(
                          'text-xs font-semibold text-slate-900',
                          demoPrivacyBlur && 'privacy-blur',
                        )}
                      >
                        {row.paciente}
                      </p>
                      <p className="text-[11px] text-slate-500">{row.forma}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <span
                        className={cn(
                          'font-display text-xs font-bold text-slate-800',
                          demoPrivacyBlur && 'privacy-blur',
                        )}
                      >
                        {row.valor}
                      </span>
                      {row.pago ? (
                        <span className="inline-flex items-center gap-1 rounded-lg bg-blue-50 px-2 py-1 text-[10px] font-bold text-blue-700 border border-blue-200">
                          <Receipt className="h-3 w-3" />
                          Recibo PDF
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2 py-1 text-[10px] font-bold text-white">
                          <Check className="h-3 w-3" />
                          Dar baixa
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Rodapé do carrossel: legenda + setas + bolinhas */}
        <div className="border-t border-slate-100 bg-white px-4 py-3.5 sm:px-5">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="font-display text-xs sm:text-sm font-bold text-blue-950">
                {currentSlide.title}
              </p>
              <p className="mt-0.5 text-xs text-slate-600 leading-relaxed">
                {currentSlide.description}
              </p>
            </div>

            <div className="flex items-center gap-1 shrink-0 pt-0.5">
              <button
                type="button"
                onClick={() => goToSlide(activeIndex - 1)}
                aria-label="Tela anterior"
                className="flex h-8 w-8 items-center justify-center rounded-xl border border-slate-200 text-slate-600 hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700 transition-colors cursor-pointer"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => goToSlide(activeIndex + 1)}
                aria-label="Próxima tela"
                className="flex h-8 w-8 items-center justify-center rounded-xl border border-slate-200 text-slate-600 hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700 transition-colors cursor-pointer"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Bolinhas de navegação */}
          <div className="mt-3 flex items-center justify-between">
            <div className="flex items-center gap-1.5" role="tablist" aria-label="Telas do sistema">
              {SLIDES.map((slide, idx) => (
                <button
                  key={slide.id}
                  type="button"
                  role="tab"
                  aria-selected={activeIndex === idx}
                  aria-label={`Ver tela ${slide.tabLabel}`}
                  onClick={() => goToSlide(idx)}
                  className={cn(
                    'h-2 rounded-full transition-all duration-300 cursor-pointer',
                    activeIndex === idx
                      ? 'w-7 bg-blue-700'
                      : 'w-2 bg-slate-300 hover:bg-blue-300',
                  )}
                />
              ))}
            </div>
            <span className="text-[11px] text-slate-400">
              {pausedByUser ? 'Pausado para você explorar' : 'Deslize ou clique para explorar'}
            </span>
          </div>
        </div>
      </div>
    </div>
  )
}
