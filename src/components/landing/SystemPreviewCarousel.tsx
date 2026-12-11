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
  FileText,
  Lock,
  Receipt,
  Repeat,
  ShieldCheck,
  Sparkles,
  Users,
  Video,
  Wallet,
} from 'lucide-react'
import { cn } from '@/lib/utils'

interface SlideMeta {
  id: 'agenda' | 'prontuario' | 'financeiro'
  number: string
  tabLabel: string
  title: string
  shortDescription: string
  description: string
  highlights: string[]
  icon: typeof CalendarDays
}

const SLIDES: SlideMeta[] = [
  {
    id: 'agenda',
    number: '01',
    tabLabel: 'Agenda inteligente',
    title: 'Suas sessões da semana num olhar só',
    shortDescription:
      'Sessões recorrentes semanais, atendimentos online ou presenciais e controle claro de confirmações e faltas.',
    description:
      'Veja o dia inteiro organizado por horário, com status em tempo real e acesso direto ao registro de cada sessão.',
    highlights: ['Recorrência semanal automática', 'Online e presencial', 'Controle de faltas'],
    icon: CalendarDays,
  },
  {
    id: 'prontuario',
    number: '02',
    tabLabel: 'Prontuário com sigilo',
    title: 'Evolução oficial separada das anotações privadas',
    shortDescription:
      'Escalas de humor e ansiedade, registro técnico padrão CFP e anotações pessoais trancadas até você revelar.',
    description:
      'Mantenha o prontuário organizado com rapidez e total separação entre evolução oficial e impressões privadas.',
    highlights: ['Padrão CFP nº 001/2009', 'Anotações ocultas por padrão', 'Apoio de IA anonimizado'],
    icon: Lock,
  },
  {
    id: 'financeiro',
    number: '03',
    tabLabel: 'Financeiro & Recibos',
    title: 'Quem pagou, pendências e recibo em segundos',
    shortDescription:
      'Receitas, despesas, saldo do mês e emissão instantânea de comprovante em PDF para entregar ao paciente.',
    description:
      'Abandone planilhas manuais: dê baixa com um clique, acompanhe pendências e gere recibos profissionais na hora.',
    highlights: ['Baixa rápida em 1 clique', 'Recibo PDF imediato', 'Saldo líquido do mês'],
    icon: Wallet,
  },
]

export function SystemPreviewCarousel() {
  const [activeIndex, setActiveIndex] = useState(0)
  const [pausedByUser, setPausedByUser] = useState(false)
  const [demoPrivacyBlur, setDemoPrivacyBlur] = useState(false)
  const touchStartX = useRef<number | null>(null)

  // Avança automaticamente a cada 5s e pausa assim que a pessoa interage
  useEffect(() => {
    if (pausedByUser) return
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (prefersReduced) return

    const interval = window.setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % SLIDES.length)
    }, 5200)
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
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:gap-8 xl:gap-10 items-stretch w-full">
      {/* COLUNA ESQUERDA (5 cols): Seletor interativo dos módulos + teste de privacidade */}
      <div className="lg:col-span-5 flex flex-col justify-between gap-4">
        <div className="space-y-3" role="tablist" aria-label="Módulos do sistema">
          {SLIDES.map((slide, idx) => {
            const Icon = slide.icon
            const isActive = activeIndex === idx
            return (
              <button
                key={slide.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => goToSlide(idx)}
                className={cn(
                  'group w-full text-left rounded-2xl border p-5 transition-all duration-200 cursor-pointer',
                  isActive
                    ? 'border-blue-400/50 bg-white/12 shadow-lg shadow-blue-950/30 backdrop-blur-md'
                    : 'border-white/10 bg-white/[0.04] hover:border-white/25 hover:bg-white/[0.08]',
                )}
              >
                <div className="flex items-start gap-4">
                  <div
                    className={cn(
                      'flex h-11 w-11 shrink-0 items-center justify-center rounded-xl transition-colors',
                      isActive
                        ? 'bg-sky-400 text-blue-950 shadow-sm shadow-sky-400/30'
                        : 'bg-white/10 text-sky-200 group-hover:bg-white/15',
                    )}
                  >
                    <Icon className="h-5 w-5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-display text-base font-bold text-white">
                        {slide.tabLabel}
                      </span>
                      <span
                        className={cn(
                          'font-mono text-xs font-bold',
                          isActive ? 'text-sky-300' : 'text-blue-200/50',
                        )}
                      >
                        {slide.number}
                      </span>
                    </div>
                    <p className="mt-1.5 text-sm leading-relaxed text-blue-100/80">
                      {slide.shortDescription}
                    </p>
                    {isActive && (
                      <div className="mt-3 flex flex-wrap gap-1.5">
                        {slide.highlights.map((tag) => (
                          <span
                            key={tag}
                            className="inline-flex items-center gap-1 rounded-full border border-sky-300/25 bg-sky-400/15 px-2.5 py-0.5 text-[11px] font-semibold text-sky-100"
                          >
                            <Check className="h-3 w-3 text-sky-300" />
                            {tag}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </button>
            )
          })}
        </div>

        {/* Controle interativo do Modo Privacidade */}
        <div className="flex items-center justify-between gap-4 rounded-2xl border border-white/15 bg-white/[0.06] px-5 py-4 backdrop-blur-md">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-400/20 text-sky-200">
              <EyeOff className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-bold text-white">Experimente o Modo Privacidade</p>
              <p className="text-xs text-blue-200/80">
                Clique ao lado para borrar nomes e valores na prévia ao vivo.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              setPausedByUser(true)
              setDemoPrivacyBlur((prev) => !prev)
            }}
            aria-pressed={demoPrivacyBlur}
            className={cn(
              'shrink-0 rounded-xl px-4 py-2 text-xs font-bold transition-all cursor-pointer',
              demoPrivacyBlur
                ? 'bg-sky-400 text-blue-950 shadow-sm'
                : 'border border-white/25 bg-white/10 text-white hover:bg-white/20',
            )}
          >
            {demoPrivacyBlur ? 'Ativado' : 'Testar'}
          </button>
        </div>
      </div>

      {/* COLUNA DIREITA (7 cols): Moldura desktop widescreen realista do sistema */}
      <div className="lg:col-span-7 flex flex-col">
        <div
          onTouchStart={handleTouchStart}
          onTouchEnd={handleTouchEnd}
          className="flex h-full flex-col overflow-hidden rounded-3xl border border-white/20 bg-white shadow-2xl shadow-black/40"
        >
          {/* Barra superior de navegador */}
          <div className="flex items-center justify-between gap-3 border-b border-slate-200/80 bg-slate-100/90 px-4 py-3 sm:px-5">
            <div className="flex items-center gap-1.5">
              <span className="h-3 w-3 rounded-full bg-rose-400/80" />
              <span className="h-3 w-3 rounded-full bg-amber-400/80" />
              <span className="h-3 w-3 rounded-full bg-emerald-400/80" />
            </div>

            <div className="hidden sm:flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-1 text-xs font-medium text-slate-500">
              <Lock className="h-3 w-3 text-emerald-600" />
              <span>app.gimpsique.com.br/{currentSlide.id}</span>
            </div>

            <div className="flex items-center gap-1.5">
              <span className="hidden md:inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700">
                <CheckCircle2 className="h-3 w-3" />
                Dados fictícios
              </span>
              <button
                type="button"
                onClick={() => {
                  setPausedByUser(true)
                  setDemoPrivacyBlur((prev) => !prev)
                }}
                className={cn(
                  'inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer',
                  demoPrivacyBlur
                    ? 'border-blue-300 bg-blue-100 text-blue-900'
                    : 'border-slate-200 bg-white text-slate-600 hover:border-blue-300',
                )}
              >
                <EyeOff className="h-3 w-3" />
                <span>{demoPrivacyBlur ? 'Privacidade ativa' : 'Privacidade'}</span>
              </button>
            </div>
          </div>

          {/* Corpo desktop do aplicativo: Mini sidebar + Área principal */}
          <div className="grid flex-1 grid-cols-1 sm:grid-cols-12 bg-slate-50/70">
            {/* Mini sidebar lateral do sistema (visível em sm+) */}
            <div className="hidden sm:flex sm:col-span-3 flex-col justify-between border-r border-slate-200/80 bg-white p-3.5">
              <div className="space-y-1.5">
                <p className="px-2.5 pb-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Consultório
                </p>
                {[
                  { id: 'agenda' as const, label: 'Agenda', icon: CalendarDays, idx: 0 },
                  { id: 'prontuario' as const, label: 'Prontuário', icon: FileText, idx: 1 },
                  { id: 'financeiro' as const, label: 'Financeiro', icon: Wallet, idx: 2 },
                ].map((nav) => {
                  const NavIcon = nav.icon
                  const selected = activeIndex === nav.idx
                  return (
                    <button
                      key={nav.id}
                      type="button"
                      onClick={() => goToSlide(nav.idx)}
                      className={cn(
                        'flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-semibold transition-all cursor-pointer',
                        selected
                          ? 'bg-blue-700 text-white shadow-xs'
                          : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900',
                      )}
                    >
                      <NavIcon className="h-3.5 w-3.5 shrink-0" />
                      <span>{nav.label}</span>
                    </button>
                  )
                })}
                <div className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-slate-400">
                  <Users className="h-3.5 w-3.5 shrink-0" />
                  <span>Pacientes</span>
                </div>
                <div className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-slate-400">
                  <Sparkles className="h-3.5 w-3.5 shrink-0" />
                  <span>Assistente IA</span>
                </div>
              </div>

              <div className="rounded-xl border border-blue-100 bg-blue-50/70 p-2.5">
                <div className="flex items-center gap-1.5 text-[11px] font-bold text-blue-900">
                  <ShieldCheck className="h-3.5 w-3.5 text-blue-700" />
                  <span>Sigilo CFP ativo</span>
                </div>
                <p className="mt-0.5 text-[10px] leading-snug text-blue-800/75">
                  Isolamento de dados por profissional
                </p>
              </div>
            </div>

            {/* Área de conteúdo do slide ativo */}
            <div className="sm:col-span-9 p-5 sm:p-6 min-h-[340px] flex flex-col justify-between">
              {/* SLIDE 1: AGENDA */}
              {activeIndex === 0 && (
                <div key="slide-agenda" className="gp-fade-up space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="font-display text-base font-bold text-slate-900">
                        Agenda da Semana — Terça-feira
                      </p>
                      <p className="text-xs text-slate-500">
                        4 sessões organizadas • Recorrência semanal ativa
                      </p>
                    </div>
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-50 border border-blue-200 px-3 py-1 text-xs font-semibold text-blue-700">
                      <Repeat className="h-3.5 w-3.5" />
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
                        tone: 'border-l-emerald-600 bg-emerald-50/50',
                        badge: 'bg-emerald-100 text-emerald-800',
                      },
                      {
                        hora: '11:00',
                        paciente: 'Lucas Pereira',
                        tipo: 'Online',
                        status: 'Confirmada',
                        tone: 'border-l-blue-600 bg-blue-50/50',
                        badge: 'bg-blue-100 text-blue-800',
                      },
                      {
                        hora: '14:30',
                        paciente: 'Rafael Costa',
                        tipo: 'Presencial',
                        status: 'Confirmada',
                        tone: 'border-l-blue-600 bg-white',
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
                          'flex items-center justify-between gap-3 rounded-2xl border border-slate-200/80 border-l-4 px-4 py-3',
                          item.tone,
                        )}
                      >
                        <div className="flex items-center gap-3.5 min-w-0">
                          <span className="inline-flex items-center gap-1.5 font-display text-xs font-bold text-slate-700">
                            <Clock className="h-3.5 w-3.5 text-blue-600" />
                            {item.hora}
                          </span>
                          <div className="min-w-0">
                            <p
                              className={cn(
                                'truncate text-sm font-semibold text-slate-900',
                                demoPrivacyBlur && 'privacy-blur',
                              )}
                            >
                              {item.paciente}
                            </p>
                            <p className="flex items-center gap-1 text-xs text-slate-500">
                              {item.tipo === 'Online' && <Video className="h-3 w-3 text-blue-600" />}
                              {item.tipo} • 50 min
                            </p>
                          </div>
                        </div>
                        <span
                          className={cn(
                            'shrink-0 rounded-full px-3 py-1 text-[11px] font-bold',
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
                <div key="slide-prontuario" className="gp-fade-up space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p
                        className={cn(
                          'font-display text-base font-bold text-slate-900',
                          demoPrivacyBlur && 'privacy-blur',
                        )}
                      >
                        Lucas Pereira — Sessão #14
                      </p>
                      <p className="text-xs text-slate-500">
                        Sessão realizada • Humor 7/10 • Ansiedade 4/10
                      </p>
                    </div>
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-50 px-3 py-1 text-xs font-bold text-blue-800 border border-blue-200">
                      <FileCheck2 className="h-3.5 w-3.5" />
                      Registro Oficial CFP
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div className="rounded-2xl border border-slate-200 bg-white p-3.5">
                      <p className="text-[11px] font-semibold text-slate-500">Escala de Humor</p>
                      <div className="mt-2 h-2 w-full rounded-full bg-slate-100 overflow-hidden">
                        <div className="h-full w-[70%] rounded-full bg-emerald-500" />
                      </div>
                      <p className="mt-1.5 text-xs font-bold text-emerald-700">7 / 10 — Estável</p>
                    </div>
                    <div className="rounded-2xl border border-slate-200 bg-white p-3.5">
                      <p className="text-[11px] font-semibold text-slate-500">Nível de Ansiedade</p>
                      <div className="mt-2 h-2 w-full rounded-full bg-slate-100 overflow-hidden">
                        <div className="h-full w-[40%] rounded-full bg-blue-600" />
                      </div>
                      <p className="mt-1.5 text-xs font-bold text-blue-700">4 / 10 — Em redução</p>
                    </div>
                  </div>

                  <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-1.5">
                    <p className="text-xs font-bold text-blue-900">Evolução do Prontuário</p>
                    <p
                      className={cn(
                        'text-xs sm:text-sm leading-relaxed text-slate-600',
                        demoPrivacyBlur && 'privacy-blur',
                      )}
                    >
                      Paciente relatou melhora consistente na rotina de sono após aplicar os acordos
                      combinados na sessão anterior. Trabalhamos regulação emocional e limites no
                      ambiente profissional.
                    </p>
                  </div>

                  <div className="flex items-center justify-between gap-3 rounded-2xl border border-blue-200/80 bg-blue-50/80 px-4 py-3.5">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Lock className="h-4 w-4 shrink-0 text-blue-700" />
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-blue-950">
                          Anotações Privadas Sigilosas
                        </p>
                        <p className="text-[11px] text-blue-800/80 truncate">
                          Ocultas por padrão — nunca entram em recibos, relatórios ou IA
                        </p>
                      </div>
                    </div>
                    <span className="shrink-0 rounded-lg bg-white px-3 py-1 text-[11px] font-semibold text-blue-800 ring-1 ring-blue-200">
                      Oculta
                    </span>
                  </div>
                </div>
              )}

              {/* SLIDE 3: FINANCEIRO */}
              {activeIndex === 2 && (
                <div key="slide-financeiro" className="gp-fade-up space-y-4">
                  <div className="grid grid-cols-3 gap-3">
                    <div className="rounded-2xl border border-emerald-200/80 bg-emerald-50/70 p-3.5">
                      <p className="text-xs font-semibold text-emerald-800">Recebido</p>
                      <p
                        className={cn(
                          'mt-1 font-display text-lg font-extrabold text-emerald-700',
                          demoPrivacyBlur && 'privacy-blur',
                        )}
                      >
                        R$ 4.680
                      </p>
                    </div>
                    <div className="rounded-2xl border border-amber-200/80 bg-amber-50/70 p-3.5">
                      <p className="text-xs font-semibold text-amber-800">Pendente</p>
                      <p
                        className={cn(
                          'mt-1 font-display text-lg font-extrabold text-amber-700',
                          demoPrivacyBlur && 'privacy-blur',
                        )}
                      >
                        R$ 540
                      </p>
                    </div>
                    <div className="rounded-2xl border border-blue-200/80 bg-blue-50/70 p-3.5">
                      <p className="text-xs font-semibold text-blue-800">Saldo do mês</p>
                      <p
                        className={cn(
                          'mt-1 font-display text-lg font-extrabold text-blue-800',
                          demoPrivacyBlur && 'privacy-blur',
                        )}
                      >
                        R$ 4.120
                      </p>
                    </div>
                  </div>

                  <div className="space-y-2.5">
                    {[
                      {
                        paciente: 'Mariana Souza',
                        valor: 'R$ 180,00',
                        forma: 'Pago via Pix • Sessão 09:00',
                        pago: true,
                      },
                      {
                        paciente: 'Rafael Costa',
                        valor: 'R$ 200,00',
                        forma: 'Pago via Pix • Sessão 14:30',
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
                        className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200/80 bg-white px-4 py-3"
                      >
                        <div>
                          <p
                            className={cn(
                              'text-sm font-semibold text-slate-900',
                              demoPrivacyBlur && 'privacy-blur',
                            )}
                          >
                            {row.paciente}
                          </p>
                          <p className="text-xs text-slate-500">{row.forma}</p>
                        </div>
                        <div className="flex items-center gap-2.5">
                          <span
                            className={cn(
                              'font-display text-sm font-bold text-slate-800',
                              demoPrivacyBlur && 'privacy-blur',
                            )}
                          >
                            {row.valor}
                          </span>
                          {row.pago ? (
                            <span className="inline-flex items-center gap-1 rounded-lg bg-blue-50 px-2.5 py-1.5 text-xs font-bold text-blue-700 border border-blue-200">
                              <Receipt className="h-3.5 w-3.5" />
                              Recibo PDF
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1.5 text-xs font-bold text-white">
                              <Check className="h-3.5 w-3.5" />
                              Dar baixa
                            </span>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Rodapé do preview com navegação */}
              <div className="mt-5 flex items-center justify-between gap-3 border-t border-slate-200/80 pt-3.5">
                <p className="text-xs text-slate-600 line-clamp-1">{currentSlide.description}</p>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => goToSlide(activeIndex - 1)}
                    aria-label="Tela anterior"
                    className="flex h-8 w-8 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700 transition-colors cursor-pointer"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => goToSlide(activeIndex + 1)}
                    aria-label="Próxima tela"
                    className="flex h-8 w-8 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700 transition-colors cursor-pointer"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
