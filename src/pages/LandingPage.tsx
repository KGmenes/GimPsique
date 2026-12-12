import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowRight,
  ArrowRightLeft,
  BadgeCheck,
  CalendarCheck2,
  CalendarClock,
  CalendarDays,
  Check,
  ChevronDown,
  EyeOff,
  FileSpreadsheet,
  FileText,
  FolderOpen,
  Headphones,
  Lock,
  Menu,
  MessageCircle,
  Pause,
  Play,
  Receipt,
  ShieldCheck,
  Sparkles,
  Tag,
  Wallet,
  X,
} from 'lucide-react'
import { GimPsiqueLogo } from '@/components/brand/GimPsiqueLogo'
import { SystemPreviewCarousel } from '@/components/landing/SystemPreviewCarousel'
import {
  SITE_CONFIG,
  formatPlanPriceBrl,
  getSupportWhatsAppUrl,
} from '@/config/siteConfig'
import { cn } from '@/lib/utils'

const ROTATING_PHRASES = [
  'papelada e sem planilha',
  'bagunça na agenda',
  'planilha no fim do mês',
] as const

const HERO_PILLARS = [
  {
    icon: CalendarClock,
    title: `${SITE_CONFIG.trialDays} dias grátis`,
    subtitle: 'Teste completo sem cartão',
  },
  {
    icon: ShieldCheck,
    title: 'Sigilo padrão CFP',
    subtitle: 'Prontuário + notas privadas',
  },
  {
    icon: Receipt,
    title: 'Financeiro & Recibos',
    subtitle: 'Comprovante pronto na hora',
  },
  {
    icon: MessageCircle,
    title: 'Suporte humano',
    subtitle: 'Atendimento real no WhatsApp',
  },
] as const

const PAIN_POINTS = [
  {
    icon: FolderOpen,
    title: 'Prontuário espalhado em papel e arquivos',
    description:
      'Cadernos, pastas no computador e anotações soltas que dificultam achar o histórico na hora da sessão.',
  },
  {
    icon: EyeOff,
    title: 'Medo de alguém ver o nome ou a queixa na tela',
    description:
      'Basta alguém passar por perto ou você compartilhar a tela para expor informações delicadas de um paciente.',
  },
  {
    icon: Wallet,
    title: 'Financeiro confuso e paciente que esquece de pagar',
    description:
      'Fica difícil lembrar quem já pagou, quem está em aberto e quanto realmente sobrou no final do mês.',
  },
  {
    icon: FileSpreadsheet,
    title: 'Recibo e Receita Saúde tomando tempo todo mês',
    description:
      'Horas preciosas gastas emitindo comprovantes um por um e organizando dados para o imposto.',
  },
  {
    icon: Headphones,
    title: 'Suporte de sistema grande que nunca responde',
    description:
      'Quando surge uma dúvida simples no meio da rotina, você cai em robôs intermináveis e espera dias por ajuda.',
  },
] as const

const FEATURES = [
  {
    icon: CalendarDays,
    title: 'Agenda inteligente',
    description: 'Sessões recorrentes semanais, remarcação e controle de faltas.',
    comingSoon: false,
  },
  {
    icon: Lock,
    title: 'Prontuário com sigilo',
    description:
      'Evolução oficial separada das suas anotações privadas, que ficam escondidas até você revelar.',
    comingSoon: false,
  },
  {
    icon: EyeOff,
    title: 'Modo Privacidade',
    description: 'Um clique e nomes, queixas e valores ficam borrados na tela.',
    comingSoon: false,
  },
  {
    icon: Wallet,
    title: 'Financeiro claro',
    description: 'Quem pagou, quem está devendo, despesas e saldo do mês, sem planilha.',
    comingSoon: false,
  },
  {
    icon: Receipt,
    title: 'Recibo na hora',
    description: 'Comprovante de pagamento gerado em segundos para entregar ao paciente.',
    comingSoon: false,
  },
  {
    icon: FileText,
    title: 'Receita Saúde sem digitação',
    description:
      'Arquivo do mês pronto para importar no Carnê-Leão Web, sem nunca pedir sua senha do gov.br.',
    comingSoon: !SITE_CONFIG.featuresStatus.receitaSaudeReady,
  },
  {
    icon: CalendarCheck2,
    title: 'Agendamento online',
    description: 'Link próprio para o paciente escolher um horário livre sozinho.',
    comingSoon: !SITE_CONFIG.featuresStatus.agendamentoOnlineReady,
  },
  {
    icon: Sparkles,
    title: 'Assistente com IA',
    description: 'Sugestões de atividades para o paciente, já salvas no histórico dele.',
    comingSoon: false,
  },
] as const

const DIFFERENTIALS = [
  {
    icon: MessageCircle,
    title: 'Suporte humano no WhatsApp',
    description:
      'Você fala com uma pessoa de verdade, que conhece o sistema e resolve com você. Sem robô, sem espera de dias.',
  },
  {
    icon: ShieldCheck,
    title: 'Sigilo levado a sério',
    description:
      'Suas anotações privadas ficam separadas do prontuário oficial, e o Modo Privacidade protege a tela com um clique.',
  },
  {
    icon: ArrowRightLeft,
    title: 'Migração gratuita',
    description:
      'Já usa planilha ou outro sistema? A gente traz seus pacientes para o GimPsique para você, sem custo e sem você digitar tudo de novo.',
  },
  {
    icon: Tag,
    title: 'Preço único, sem pegadinha',
    description:
      'Um valor só, tudo incluído. Sem taxa para cancelar, sem cobrança escondida. Seus dados são seus: exporte quando quiser.',
  },
] as const

const STEPS = [
  {
    number: '01',
    title: 'Crie sua conta sem cartão',
    description: `Crie sua conta e teste grátis por ${SITE_CONFIG.trialDays} dias, sem informar cartão de crédito.`,
  },
  {
    number: '02',
    title: 'Traga seus pacientes',
    description: 'Cadastre seus pacientes em segundos ou solicite nossa migração gratuita.',
  },
  {
    number: '03',
    title: 'Atenda com tranquilidade',
    description: 'Organize agenda, prontuário, evoluções e financeiro em um único ambiente seguro.',
  },
] as const

const PLAN_INCLUDES = [
  'Pacientes ilimitados',
  'Agenda e prontuário completos',
  'Financeiro e recibos na hora',
  'Modo Privacidade com um clique',
  'Assistente com IA para atividades e evoluções',
  'Suporte humano no WhatsApp',
  'Atualizações incluídas sem custo extra',
] as const

const FAQ_ITEMS = [
  {
    question: 'Preciso de cartão para testar?',
    answer: `Não. Você testa ${SITE_CONFIG.trialDays} dias sem informar cartão nenhum. Só assina se fizer sentido para você.`,
  },
  {
    question: 'Meus dados e os dos meus pacientes estão seguros?',
    answer:
      'Sim. Cada profissional enxerga somente os próprios dados, suas anotações privadas ficam separadas do prontuário e o Modo Privacidade borra a tela com um clique.',
  },
  {
    question: 'Já uso outro sistema. Consigo migrar?',
    answer:
      'Sim, e a migração é gratuita: a gente traz seus pacientes a partir da sua planilha ou do sistema atual.',
  },
  {
    question: 'Posso cancelar quando quiser?',
    answer:
      'Pode, sem multa e sem taxa. E você pode exportar todos os seus dados antes de sair.',
  },
  {
    question: 'O GimPsique emite o recibo do Receita Saúde?',
    answer: SITE_CONFIG.featuresStatus.receitaSaudeReady
      ? 'Ele gera o arquivo do mês pronto para você importar no Carnê-Leão Web com seu gov.br. Nunca pedimos sua senha.'
      : 'Em breve! Estamos preparando a geração do arquivo mensal pronto para você importar no Carnê-Leão Web com seu gov.br — e nunca pediremos sua senha.',
  },
  {
    question: 'Como falo com o suporte?',
    answer: 'Direto no WhatsApp, com uma pessoa de verdade.',
  },
] as const

function Reveal({
  children,
  className,
  delayMs = 0,
}: {
  children: ReactNode
  className?: string
  delayMs?: number
}) {
  const ref = useRef<HTMLDivElement | null>(null)
  const [visible, setVisible] = useState(false)

  useEffect(() => {
    const el = ref.current
    if (!el) return
    if (typeof IntersectionObserver === 'undefined') {
      setVisible(true)
      return
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setVisible(true)
          observer.disconnect()
        }
      },
      { threshold: 0.1, rootMargin: '0px 0px -24px 0px' },
    )
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  return (
    <div
      ref={ref}
      style={delayMs > 0 ? { transitionDelay: `${delayMs}ms` } : undefined}
      className={cn('gp-reveal', visible && 'gp-reveal-visible', className)}
    >
      {children}
    </div>
  )
}

function AnimatedTrialCounter({ target }: { target: number }) {
  const ref = useRef<HTMLSpanElement | null>(null)
  const [count, setCount] = useState(target)
  const startedRef = useRef(false)

  useEffect(() => {
    const el = ref.current
    if (!el) return
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (prefersReduced || typeof IntersectionObserver === 'undefined') {
      setCount(target)
      return
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting && !startedRef.current) {
          startedRef.current = true
          observer.disconnect()
          const duration = 650
          const start = performance.now()
          const step = (now: number) => {
            const progress = Math.min(1, (now - start) / duration)
            const eased = 1 - Math.pow(1 - progress, 3)
            setCount(Math.max(1, Math.round(eased * target)))
            if (progress < 1) {
              window.requestAnimationFrame(step)
            }
          }
          setCount(1)
          window.requestAnimationFrame(step)
        }
      },
      { threshold: 0.4 },
    )
    observer.observe(el)
    return () => observer.disconnect()
  }, [target])

  return <span ref={ref}>{count}</span>
}

export function LandingPage() {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const [phraseIndex, setPhraseIndex] = useState(0)
  const [openFaqIndex, setOpenFaqIndex] = useState<number | null>(0)
  const [legalModal, setLegalModal] = useState<'termos' | 'privacidade' | null>(null)
  const [videoPlaying, setVideoPlaying] = useState(true)
  const videoRef = useRef<HTMLVideoElement | null>(null)

  const whatsAppUrl = getSupportWhatsAppUrl()
  const formattedPrice = formatPlanPriceBrl(SITE_CONFIG.planPriceBrl)
  const currentYear = new Date().getFullYear()

  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches

    const videoEl = videoRef.current
    if (videoEl) {
      videoEl.playbackRate = 0.85
      if (prefersReduced) {
        videoEl.pause()
        setVideoPlaying(false)
      }
    }

    if (prefersReduced) return

    const timer = window.setInterval(() => {
      setPhraseIndex((prev) => (prev + 1) % ROTATING_PHRASES.length)
    }, 3400)
    return () => window.clearInterval(timer)
  }, [])

  function toggleHeroVideo() {
    const videoEl = videoRef.current
    if (!videoEl) return
    if (videoEl.paused) {
      videoEl.playbackRate = 0.85
      void videoEl.play()
      setVideoPlaying(true)
    } else {
      videoEl.pause()
      setVideoPlaying(false)
    }
  }

  const navLinks = [
    { href: '#previa-sistema', label: 'Por dentro' },
    { href: '#funcionalidades', label: 'Funcionalidades' },
    { href: '#diferenciais', label: 'Diferenciais' },
    { href: '#preco', label: 'Preço' },
    { href: '#faq', label: 'Perguntas frequentes' },
  ]

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* =================================================================== */}
      {/* 1. TOPO FIXO FULL-WIDTH (VIDRO ESCURO INTEGRADO AO HERO)            */}
      {/* =================================================================== */}
      <header className="sticky top-0 z-40 border-b border-white/10 bg-[#061126]/88 backdrop-blur-xl">
        <div className="mx-auto flex h-[74px] w-full max-w-[1680px] items-center justify-between gap-6 px-5 sm:px-8 lg:px-12 xl:px-16">
          <a href="#inicio" className="flex items-center shrink-0" aria-label="GimPsique — Início">
            <GimPsiqueLogo variant="light" size="md" />
          </a>

          <nav className="hidden lg:flex items-center gap-8" aria-label="Navegação principal">
            {navLinks.map((item) => (
              <a
                key={item.href}
                href={item.href}
                className="text-sm font-medium text-blue-100/85 transition-colors hover:text-white"
              >
                {item.label}
              </a>
            ))}
          </nav>

          <div className="hidden sm:flex items-center gap-3 shrink-0">
            <Link
              to="/login"
              className="inline-flex h-10 items-center justify-center rounded-xl px-4 text-sm font-semibold text-blue-100 transition-colors hover:bg-white/10 hover:text-white"
            >
              Entrar
            </Link>
            <Link
              to="/cadastro"
              className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl bg-white px-5 text-sm font-bold text-blue-950 shadow-sm shadow-black/20 transition-all hover:bg-sky-100 hover:-translate-y-0.5"
            >
              Testar grátis
              <ArrowRight className="h-4 w-4 text-blue-700" />
            </Link>
          </div>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            aria-expanded={mobileMenuOpen}
            aria-label={mobileMenuOpen ? 'Fechar menu' : 'Abrir menu'}
            className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-white/15 bg-white/10 text-white hover:bg-white/20 lg:hidden cursor-pointer"
          >
            {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>

        {/* Menu mobile recolhido */}
        {mobileMenuOpen && (
          <div className="border-t border-white/10 bg-[#061126] px-5 pb-5 pt-3 shadow-2xl lg:hidden">
            <nav className="flex flex-col space-y-1" aria-label="Menu móvel">
              {navLinks.map((item) => (
                <a
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileMenuOpen(false)}
                  className="rounded-xl px-3.5 py-3 text-base font-medium text-blue-100 hover:bg-white/10 hover:text-white"
                >
                  {item.label}
                </a>
              ))}
            </nav>
            <div className="mt-4 grid grid-cols-2 gap-2.5 pt-3 border-t border-white/10">
              <Link
                to="/login"
                onClick={() => setMobileMenuOpen(false)}
                className="inline-flex h-11 items-center justify-center rounded-xl border border-white/20 bg-white/5 text-sm font-semibold text-white hover:bg-white/15"
              >
                Entrar
              </Link>
              <Link
                to="/cadastro"
                onClick={() => setMobileMenuOpen(false)}
                className="inline-flex h-11 items-center justify-center rounded-xl bg-white text-sm font-bold text-blue-950 hover:bg-sky-100"
              >
                Testar grátis
              </Link>
            </div>
          </div>
        )}
      </header>

      <main>
        {/* =================================================================== */}
        {/* 2. HERO CINEMATOGRÁFICO FULL-BLEED (VÍDEO REAL DE CONSULTÓRIO)      */}
        {/* =================================================================== */}
        <section
          id="inicio"
          className="relative flex min-h-[calc(100vh-74px)] w-full flex-col justify-between overflow-hidden bg-[#050f24] text-white"
        >
          {/* Vídeo real cinematográfico de atendimento clínico preenchendo 100% da tela */}
          <video
            ref={videoRef}
            autoPlay
            muted
            loop
            playsInline
            preload="auto"
            poster="/brand/hero-cinema-poster.jpg"
            aria-hidden="true"
            className="gp-cinema-video pointer-events-none absolute inset-0 h-full w-full object-cover object-center"
          >
            <source src="/brand/hero-cinema.mp4" type="video/mp4" />
          </video>

          {/* Camadas de iluminação cinematográfica para contraste perfeito do texto */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#050f24]/92 via-[#071838]/68 to-[#050f24]/25"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#061126] via-transparent to-[#061126]/55"
          />

          {/* Conteúdo principal widescreen */}
          <div className="relative z-10 mx-auto flex w-full max-w-[1680px] flex-1 items-center px-5 py-12 sm:px-8 lg:px-12 xl:px-16 lg:py-16">
            <div className="grid w-full grid-cols-1 items-end gap-10 lg:grid-cols-12 lg:items-center">
              {/* Bloco editorial esquerdo */}
              <div className="lg:col-span-7 xl:col-span-6 space-y-6">
                <div className="gp-fade-up inline-flex items-center gap-2 rounded-full border border-white/20 bg-[#061126]/60 px-4 py-1.5 text-xs sm:text-sm font-medium text-sky-100 backdrop-blur-md">
                  <ShieldCheck className="h-4 w-4 text-sky-300 shrink-0" />
                  <span>Feito para quem atende de forma independente na psicologia</span>
                </div>

                <h1
                  className="gp-fade-up font-display text-4xl font-extrabold leading-[1.09] tracking-tight text-white sm:text-5xl xl:text-[58px] drop-shadow-sm"
                  style={{ animationDelay: '90ms' }}
                >
                  Sua clínica organizada, sem{' '}
                  <span
                    key={ROTATING_PHRASES[phraseIndex]}
                    className="gp-word-swap text-sky-300 underline decoration-sky-300/45 underline-offset-4"
                  >
                    {ROTATING_PHRASES[phraseIndex]}
                  </span>
                </h1>

                <p
                  className="gp-fade-up max-w-2xl text-base leading-relaxed text-blue-50/90 sm:text-lg xl:text-xl"
                  style={{ animationDelay: '180ms' }}
                >
                  O GimPsique reúne agenda, prontuário, financeiro e recibos num lugar só — feito
                  para profissionais de psicologia que atendem de forma independente, com sigilo de
                  verdade e suporte humano no WhatsApp.
                </p>

                <div
                  className="gp-fade-up flex flex-col gap-3 pt-2 sm:flex-row sm:items-center"
                  style={{ animationDelay: '250ms' }}
                >
                  <Link
                    to="/cadastro"
                    className="inline-flex min-h-14 items-center justify-center gap-2 rounded-2xl bg-white px-8 py-3.5 text-base font-bold text-blue-950 shadow-2xl shadow-black/35 transition-all hover:bg-sky-50 hover:-translate-y-0.5 active:translate-y-0"
                  >
                    Testar grátis por {SITE_CONFIG.trialDays} dias
                    <ArrowRight className="h-5 w-5 text-blue-700" />
                  </Link>
                  <a
                    href="#previa-sistema"
                    className="inline-flex min-h-14 items-center justify-center gap-2 rounded-2xl border border-white/30 bg-[#061126]/55 px-7 py-3.5 text-sm sm:text-base font-semibold text-white backdrop-blur-md transition-colors hover:bg-white/20"
                  >
                    Ver o sistema por dentro
                  </a>
                </div>

                <p
                  className="gp-fade-up text-xs sm:text-sm text-blue-100/85"
                  style={{ animationDelay: '310ms' }}
                >
                  Sem cartão de crédito • Cancele quando quiser e leve seus dados.
                </p>
              </div>

              {/* Lado direito aberto para o vídeo cinematográfico + HUD discreto no canto inferior */}
              <div className="lg:col-span-5 xl:col-span-6 flex flex-col items-start lg:items-end justify-end lg:self-end gap-3 pt-4 lg:pt-28">
                <div className="gp-fade-up flex flex-wrap lg:flex-col items-start lg:items-end gap-2.5">
                  <div className="inline-flex items-center gap-2.5 rounded-2xl border border-white/15 bg-[#061126]/65 px-4 py-2.5 text-xs sm:text-sm text-blue-50 backdrop-blur-xl shadow-xl shadow-black/25">
                    <span className="flex h-2.5 w-2.5 rounded-full bg-emerald-400 shadow-[0_0_10px_rgba(52,211,153,0.9)]" />
                    <span className="font-medium">
                      Mais presença no consultório, menos tempo com burocracia
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={toggleHeroVideo}
                    className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-[#061126]/70 px-3.5 py-2 text-xs font-semibold text-blue-100 backdrop-blur-md transition-colors hover:bg-white/15 hover:text-white cursor-pointer"
                    aria-label={videoPlaying ? 'Pausar vídeo de fundo' : 'Reproduzir vídeo de fundo'}
                  >
                    {videoPlaying ? (
                      <>
                        <Pause className="h-3.5 w-3.5 text-sky-300" />
                        <span>Pausar cena</span>
                      </>
                    ) : (
                      <>
                        <Play className="h-3.5 w-3.5 text-sky-300" />
                        <span>Reproduzir cena</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Barra inferior full-width em vidro fosco fechando o hero sem espaços vazios */}
          <div className="relative z-10 w-full border-t border-white/12 bg-[#061126]/75 backdrop-blur-xl">
            <div className="mx-auto grid w-full max-w-[1680px] grid-cols-2 gap-4 px-5 py-4 sm:px-8 lg:grid-cols-4 lg:gap-8 lg:px-12 xl:px-16">
              {HERO_PILLARS.map((item) => {
                const Icon = item.icon
                return (
                  <div key={item.title} className="flex items-center gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/15 bg-white/10 text-sky-300">
                      <Icon className="h-5 w-5" />
                    </div>
                    <div className="min-w-0">
                      <p className="font-display text-sm font-bold text-white truncate">
                        {item.title}
                      </p>
                      <p className="text-xs text-blue-200/80 truncate">{item.subtitle}</p>
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        </section>

        {/* =================================================================== */}
        {/* 3. CONHEÇA O GIMPSIQUE POR DENTRO (FULL-WIDTH WIDESCREEN)           */}
        {/* =================================================================== */}
        <section
          id="previa-sistema"
          className="scroll-mt-18 relative overflow-hidden bg-gradient-to-b from-[#061126] via-[#0c1d42] to-[#102759] py-16 text-white sm:py-22"
        >
          <div
            aria-hidden="true"
            className="gp-grid-pattern pointer-events-none absolute inset-0 opacity-30"
          />
          <div className="relative mx-auto w-full max-w-[1600px] px-5 sm:px-8 lg:px-12 xl:px-16">
            <div className="mb-10 flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
              <div className="space-y-3 max-w-2xl">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-3.5 py-1 text-xs font-semibold text-sky-200">
                  <Sparkles className="h-3.5 w-3.5" />
                  Conheça o GimPsique por dentro
                </span>
                <h2 className="font-display text-3xl font-extrabold tracking-tight text-white sm:text-4xl">
                  Navegue pelas telas reais do consultório digital
                </h2>
              </div>
              <p className="max-w-md text-sm sm:text-base text-blue-100/80">
                Clique nos módulos à esquerda ou ative o Modo Privacidade para ver na prática como o
                sistema funciona no dia a dia.
              </p>
            </div>

            <SystemPreviewCarousel />
          </div>
        </section>

        {/* =================================================================== */}
        {/* 4. DORES QUE O SISTEMA RESOLVE                                      */}
        {/* =================================================================== */}
        <section className="py-16 sm:py-22 bg-white">
          <div className="mx-auto w-full max-w-[1600px] px-5 sm:px-8 lg:px-12 xl:px-16">
            <Reveal className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
              <div className="max-w-2xl space-y-2">
                <h2 className="font-display text-2xl font-extrabold tracking-tight text-slate-900 sm:text-4xl">
                  Você reconhece alguma dessas situações?
                </h2>
                <p className="text-base text-slate-600">
                  Quem atende de forma independente acaba acumulando tudo — e o tempo que era para
                  descansar vai embora com a organização.
                </p>
              </div>
              <Link
                to="/cadastro"
                className="inline-flex items-center gap-2 text-sm font-bold text-blue-700 hover:text-blue-900 transition-colors shrink-0"
              >
                Resolver isso no meu consultório
                <ArrowRight className="h-4 w-4" />
              </Link>
            </Reveal>

            <div className="mt-10 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {PAIN_POINTS.map((pain, idx) => {
                const Icon = pain.icon
                return (
                  <Reveal key={pain.title} delayMs={idx * 60}>
                    <div className="h-full rounded-3xl border border-slate-200/80 bg-slate-50/70 p-6 sm:p-7 transition-all hover:border-blue-200 hover:bg-white hover:shadow-md hover:shadow-blue-950/5">
                      <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-blue-100/80 text-blue-800">
                        <Icon className="h-5 w-5" />
                      </div>
                      <h3 className="mt-4 font-display text-lg font-bold text-slate-900">
                        {pain.title}
                      </h3>
                      <p className="mt-2 text-sm leading-relaxed text-slate-600">
                        {pain.description}
                      </p>
                    </div>
                  </Reveal>
                )
              })}

              {/* Card de fechamento da seção */}
              <Reveal delayMs={320}>
                <div className="flex h-full flex-col justify-between rounded-3xl bg-gradient-to-br from-blue-950 via-blue-900 to-blue-800 p-6 sm:p-7 text-white shadow-lg shadow-blue-950/15">
                  <div className="space-y-3">
                    <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-white/15 text-sky-200">
                      <BadgeCheck className="h-5 w-5" />
                    </div>
                    <p className="font-display text-xl font-extrabold leading-snug">
                      O GimPsique foi feito para resolver exatamente isso.
                    </p>
                  </div>
                  <Link
                    to="/cadastro"
                    className="mt-6 inline-flex items-center gap-2 text-sm font-bold text-sky-200 hover:text-white transition-colors"
                  >
                    Experimentar grátis por {SITE_CONFIG.trialDays} dias
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                </div>
              </Reveal>
            </div>
          </div>
        </section>

        {/* =================================================================== */}
        {/* 5. FUNCIONALIDADES                                                  */}
        {/* =================================================================== */}
        <section id="funcionalidades" className="scroll-mt-20 py-16 sm:py-22 bg-slate-50">
          <div className="mx-auto w-full max-w-[1600px] px-5 sm:px-8 lg:px-12 xl:px-16">
            <Reveal className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
              <div className="max-w-2xl space-y-2">
                <h2 className="font-display text-2xl font-extrabold tracking-tight text-slate-900 sm:text-4xl">
                  Tudo o que você precisa, num lugar só
                </h2>
                <p className="text-base text-slate-600">
                  Ferramentas pensadas para a rotina real do consultório — diretas, fáceis de usar e
                  sem excesso de botões.
                </p>
              </div>
            </Reveal>

            <div className="mt-10 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {FEATURES.map((feat, idx) => {
                const Icon = feat.icon
                return (
                  <Reveal key={feat.title} delayMs={idx * 45}>
                    <div className="flex h-full flex-col rounded-3xl border border-slate-200/80 bg-white p-6 sm:p-7 shadow-xs transition-all hover:border-blue-200 hover:-translate-y-0.5 hover:shadow-md hover:shadow-blue-950/5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-blue-50 text-blue-700 ring-1 ring-blue-100">
                          <Icon className="h-5 w-5" />
                        </div>
                        {feat.comingSoon && (
                          <span className="rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-[11px] font-bold text-amber-800">
                            Em breve
                          </span>
                        )}
                      </div>
                      <h3 className="mt-4 font-display text-base font-bold text-slate-900">
                        {feat.title}
                      </h3>
                      <p className="mt-2 text-sm leading-relaxed text-slate-600">
                        {feat.description}
                      </p>
                    </div>
                  </Reveal>
                )
              })}
            </div>
          </div>
        </section>

        {/* =================================================================== */}
        {/* 6. DIFERENCIAIS                                                     */}
        {/* =================================================================== */}
        <section id="diferenciais" className="scroll-mt-20 py-16 sm:py-22 bg-white">
          <div className="mx-auto w-full max-w-[1600px] px-5 sm:px-8 lg:px-12 xl:px-16">
            <Reveal className="max-w-2xl space-y-2">
              <h2 className="font-display text-2xl font-extrabold tracking-tight text-slate-900 sm:text-4xl">
                Feito para quem atende de forma independente
              </h2>
              <p className="text-base text-slate-600">
                Sem burocracia de grandes clínicas, sem letras miúdas e com gente de verdade pronta
                para ajudar.
              </p>
            </Reveal>

            <div className="mt-10 grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-4">
              {DIFFERENTIALS.map((item, idx) => {
                const Icon = item.icon
                return (
                  <Reveal key={item.title} delayMs={idx * 70}>
                    <div className="flex h-full flex-col gap-4 rounded-3xl border border-blue-100 bg-gradient-to-br from-blue-50/60 to-white p-6 sm:p-7 shadow-xs transition-all hover:border-blue-300 hover:shadow-md hover:shadow-blue-950/5">
                      <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-blue-700 text-white shadow-sm shadow-blue-700/25">
                        <Icon className="h-5 w-5" />
                      </div>
                      <div className="space-y-2">
                        <h3 className="font-display text-lg font-bold text-blue-950">
                          {item.title}
                        </h3>
                        <p className="text-sm leading-relaxed text-slate-600">
                          {item.description}
                        </p>
                      </div>
                    </div>
                  </Reveal>
                )
              })}
            </div>
          </div>
        </section>

        {/* =================================================================== */}
        {/* 7. COMO FUNCIONA                                                    */}
        {/* =================================================================== */}
        <section className="py-16 sm:py-22 bg-slate-50">
          <div className="mx-auto w-full max-w-[1600px] px-5 sm:px-8 lg:px-12 xl:px-16">
            <Reveal className="flex flex-col gap-2 lg:flex-row lg:items-end lg:justify-between">
              <div className="space-y-2">
                <h2 className="font-display text-2xl font-extrabold tracking-tight text-slate-900 sm:text-4xl">
                  Comece em minutos
                </h2>
                <p className="text-base text-slate-600">
                  Sem instalação complicada e sem precisar de equipe técnica.
                </p>
              </div>
            </Reveal>

            <div className="mt-10 grid grid-cols-1 gap-6 md:grid-cols-3">
              {STEPS.map((step, idx) => (
                <Reveal key={step.number} delayMs={idx * 80}>
                  <div className="relative h-full rounded-3xl border border-slate-200/80 bg-white p-7 sm:p-8 shadow-xs">
                    <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-950 font-display text-base font-extrabold text-white">
                      {step.number}
                    </div>
                    <h3 className="mt-5 font-display text-xl font-bold text-slate-900">
                      {step.title}
                    </h3>
                    <p className="mt-2.5 text-sm sm:text-base leading-relaxed text-slate-600">
                      {step.description}
                    </p>
                  </div>
                </Reveal>
              ))}
            </div>
          </div>
        </section>

        {/* =================================================================== */}
        {/* 8. PREÇO (LAYOUT WIDESCREEN EM 2 COLUNAS)                           */}
        {/* =================================================================== */}
        <section id="preco" className="scroll-mt-20 py-16 sm:py-22 bg-white">
          <div className="mx-auto w-full max-w-[1600px] px-5 sm:px-8 lg:px-12 xl:px-16">
            <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12 lg:gap-12">
              <Reveal className="lg:col-span-5 space-y-6">
                <span className="inline-flex items-center gap-2 rounded-full border border-blue-200 bg-blue-50 px-3.5 py-1 text-xs font-bold text-blue-800">
                  <Tag className="h-3.5 w-3.5" />
                  Transparência total
                </span>
                <h2 className="font-display text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl">
                  Um preço só, tudo incluído
                </h2>
                <p className="text-base leading-relaxed text-slate-600">
                  Sem cobrar por paciente extra, sem módulos trancados e sem surpresa na fatura.
                  Você tem acesso completo ao consultório digital desde o primeiro dia.
                </p>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 pt-2">
                  {[
                    { title: 'Sem fidelidade', desc: 'Cancele quando quiser, sem multa.' },
                    { title: 'Migração gratuita', desc: 'Trazemos seus dados para você.' },
                    { title: 'Dados portáteis', desc: 'Exporte suas informações quando precisar.' },
                    { title: 'Suporte no WhatsApp', desc: 'Atendimento humano de verdade.' },
                  ].map((g) => (
                    <div
                      key={g.title}
                      className="rounded-2xl border border-slate-200/80 bg-slate-50/80 p-4"
                    >
                      <p className="font-display text-sm font-bold text-slate-900">{g.title}</p>
                      <p className="mt-1 text-xs text-slate-600">{g.desc}</p>
                    </div>
                  ))}
                </div>
              </Reveal>

              <Reveal delayMs={100} className="lg:col-span-7">
                <div className="overflow-hidden rounded-3xl border-2 border-blue-700 bg-white shadow-2xl shadow-blue-950/10">
                  <div className="bg-gradient-to-r from-[#061126] via-blue-900 to-blue-700 px-6 py-7 text-white sm:px-9">
                    <div className="inline-flex items-center gap-2 rounded-full bg-white/15 px-3.5 py-1 text-xs font-bold text-sky-100 ring-1 ring-white/25">
                      <CalendarClock className="h-3.5 w-3.5 text-sky-300" />
                      <span>
                        <AnimatedTrialCounter target={SITE_CONFIG.trialDays} /> dias grátis para
                        testar, sem cartão
                      </span>
                    </div>
                    <div className="mt-4 flex flex-wrap items-baseline gap-2">
                      <span className="font-display text-lg font-bold text-blue-100">
                        {SITE_CONFIG.planName} —
                      </span>
                      <span className="font-display text-4xl font-extrabold tracking-tight text-white sm:text-5xl">
                        {formattedPrice}
                      </span>
                      <span className="text-base font-medium text-blue-100">/mês</span>
                    </div>
                  </div>

                  <div className="p-6 sm:p-9 space-y-7">
                    <ul className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                      {PLAN_INCLUDES.map((item) => (
                        <li
                          key={item}
                          className="flex items-start gap-3 text-sm sm:text-base text-slate-700"
                        >
                          <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
                            <Check className="h-3.5 w-3.5" />
                          </span>
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>

                    <div className="pt-2 space-y-3">
                      <Link
                        to="/cadastro"
                        className="flex min-h-14 w-full items-center justify-center gap-2 rounded-2xl bg-blue-700 px-6 py-3.5 text-base font-bold text-white shadow-lg shadow-blue-700/25 transition-all hover:bg-blue-800 hover:-translate-y-0.5"
                      >
                        Começar meus {SITE_CONFIG.trialDays} dias grátis
                        <ArrowRight className="h-5 w-5" />
                      </Link>
                      <p className="text-center text-xs text-slate-500">
                        Sem cartão de crédito. Cancele quando quiser e leve seus dados.
                      </p>
                    </div>
                  </div>
                </div>
              </Reveal>
            </div>
          </div>
        </section>

        {/* =================================================================== */}
        {/* 9. PERGUNTAS FREQUENTES (LAYOUT WIDESCREEN EM 2 COLUNAS)            */}
        {/* =================================================================== */}
        <section id="faq" className="scroll-mt-20 py-16 sm:py-22 bg-slate-50">
          <div className="mx-auto w-full max-w-[1600px] px-5 sm:px-8 lg:px-12 xl:px-16">
            <div className="grid grid-cols-1 gap-10 lg:grid-cols-12 lg:items-start">
              <Reveal className="lg:col-span-4 space-y-5 lg:sticky lg:top-24">
                <h2 className="font-display text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl">
                  Perguntas frequentes
                </h2>
                <p className="text-base text-slate-600">
                  Respostas diretas para as dúvidas mais comuns antes de começar no GimPsique.
                </p>
                <div className="rounded-3xl border border-emerald-200 bg-emerald-50/70 p-6 space-y-3">
                  <p className="font-display text-base font-bold text-emerald-950">
                    Ficou com alguma dúvida específica?
                  </p>
                  <p className="text-sm text-emerald-900/80">
                    Nossa equipe responde diretamente pelo WhatsApp, sem robôs e sem burocracia.
                  </p>
                  <a
                    href={whatsAppUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-bold text-white shadow-sm hover:bg-emerald-700 transition-colors"
                  >
                    <MessageCircle className="h-4 w-4" />
                    Falar no WhatsApp
                  </a>
                </div>
              </Reveal>

              <div className="lg:col-span-8 space-y-3">
                {FAQ_ITEMS.map((item, idx) => {
                  const isOpen = openFaqIndex === idx
                  return (
                    <Reveal key={item.question} delayMs={idx * 40}>
                      <div className="overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-2xs">
                        <button
                          type="button"
                          aria-expanded={isOpen}
                          onClick={() => setOpenFaqIndex(isOpen ? null : idx)}
                          className="flex w-full items-center justify-between gap-4 px-6 py-5 text-left font-display text-base font-bold text-slate-900 hover:bg-blue-50/40 transition-colors cursor-pointer"
                        >
                          <span>{item.question}</span>
                          <ChevronDown
                            className={cn(
                              'h-5 w-5 shrink-0 text-blue-700 transition-transform duration-200',
                              isOpen && 'rotate-180',
                            )}
                          />
                        </button>
                        {isOpen && (
                          <div className="border-t border-slate-100 px-6 pb-5 pt-3.5 text-sm sm:text-base leading-relaxed text-slate-600">
                            {item.answer}
                          </div>
                        )}
                      </div>
                    </Reveal>
                  )
                })}
              </div>
            </div>
          </div>
        </section>

        {/* =================================================================== */}
        {/* 10. CHAMADA FINAL FULL-WIDTH                                        */}
        {/* =================================================================== */}
        <section className="py-16 sm:py-20 bg-white">
          <div className="mx-auto w-full max-w-[1600px] px-5 sm:px-8 lg:px-12 xl:px-16">
            <Reveal>
              <div className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-[#061126] via-blue-900 to-blue-800 px-7 py-12 text-white shadow-2xl shadow-blue-950/20 sm:px-12 sm:py-16">
                <div
                  aria-hidden="true"
                  className="gp-grid-pattern pointer-events-none absolute inset-0 opacity-35"
                />
                <div className="relative flex flex-col gap-8 lg:flex-row lg:items-center lg:justify-between">
                  <div className="max-w-2xl space-y-3">
                    <h2 className="font-display text-3xl font-extrabold leading-tight sm:text-4xl">
                      Que tal organizar sua clínica sem papelada?
                    </h2>
                    <p className="text-sm sm:text-base text-blue-100">
                      Experimente na prática com calma durante {SITE_CONFIG.trialDays} dias e conte
                      com a gente no WhatsApp sempre que precisar.
                    </p>
                  </div>
                  <div className="flex flex-col items-start lg:items-end gap-2.5 shrink-0">
                    <Link
                      to="/cadastro"
                      className="inline-flex min-h-14 items-center justify-center gap-2 rounded-2xl bg-white px-8 py-3.5 text-base font-bold text-blue-950 shadow-xl shadow-black/25 transition-all hover:bg-sky-50 hover:-translate-y-0.5"
                    >
                      Testar grátis por {SITE_CONFIG.trialDays} dias
                      <ArrowRight className="h-5 w-5 text-blue-700" />
                    </Link>
                    <span className="text-xs sm:text-sm text-blue-200">Sem cartão de crédito</span>
                  </div>
                </div>
              </div>
            </Reveal>
          </div>
        </section>
      </main>

      {/* =================================================================== */}
      {/* 11. RODAPÉ FULL-WIDTH                                               */}
      {/* =================================================================== */}
      <footer className="border-t border-slate-200 bg-slate-50 pb-24 pt-12 sm:pb-14">
        <div className="mx-auto w-full max-w-[1600px] px-5 sm:px-8 lg:px-12 xl:px-16">
          <div className="flex flex-col gap-8 md:flex-row md:items-center md:justify-between">
            <div className="space-y-2.5">
              <GimPsiqueLogo size="md" />
              <p className="max-w-sm text-sm text-slate-600">
                Sistema de gestão para profissionais de psicologia com consultório próprio.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm font-medium text-slate-600">
              <Link to="/login" className="hover:text-blue-700 transition-colors">
                Entrar
              </Link>
              <Link to="/cadastro" className="hover:text-blue-700 transition-colors">
                Criar conta
              </Link>
              <button
                type="button"
                onClick={() => setLegalModal('termos')}
                className="hover:text-blue-700 transition-colors cursor-pointer"
              >
                Termos de Uso
              </button>
              <button
                type="button"
                onClick={() => setLegalModal('privacidade')}
                className="hover:text-blue-700 transition-colors cursor-pointer"
              >
                Privacidade
              </button>
            </div>
          </div>

          <div className="mt-8 border-t border-slate-200/80 pt-6 text-xs text-slate-500 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <p>
              © {currentYear} {SITE_CONFIG.brandName}. Todos os direitos reservados.
            </p>
            <p>Suporte humano no WhatsApp: {SITE_CONFIG.supportWhatsAppDisplay}</p>
          </div>
        </div>
      </footer>

      {/* =================================================================== */}
      {/* BOTÃO FLUTUANTE DE WHATSAPP                                         */}
      {/* =================================================================== */}
      <a
        href={whatsAppUrl}
        target="_blank"
        rel="noopener noreferrer"
        aria-label="Falar com o suporte do GimPsique no WhatsApp"
        className="fixed bottom-4 right-4 sm:bottom-6 sm:right-6 z-40 inline-flex items-center gap-2.5 rounded-full bg-emerald-600 px-4 py-3.5 sm:px-5 text-sm font-bold text-white shadow-xl shadow-emerald-900/25 transition-all hover:bg-emerald-700 hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-emerald-300"
      >
        <MessageCircle className="h-5 w-5 shrink-0" />
        <span className="hidden sm:inline">Falar no WhatsApp</span>
      </a>

      {/* Modal simples para Termos de Uso e Privacidade */}
      {legalModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={legalModal === 'termos' ? 'Termos de Uso' : 'Política de Privacidade'}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-4 backdrop-blur-[2px]"
        >
          <div className="max-h-[85vh] w-full max-w-xl overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl flex flex-col">
            <div className="flex items-center justify-between border-b border-slate-100 bg-blue-950 px-6 py-4 text-white">
              <h3 className="font-display text-base font-bold">
                {legalModal === 'termos'
                  ? 'Termos de Uso — GimPsique'
                  : 'Privacidade e Sigilo — GimPsique'}
              </h3>
              <button
                type="button"
                onClick={() => setLegalModal(null)}
                aria-label="Fechar"
                className="rounded-lg p-1 text-blue-100 hover:bg-white/15 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="overflow-y-auto p-6 space-y-3 text-sm leading-relaxed text-slate-600">
              {legalModal === 'termos' ? (
                <>
                  <p>
                    O <strong>GimPsique</strong> é um sistema de apoio à organização de consultórios
                    de psicologia. A responsabilidade ética, clínica e técnica sobre prontuários,
                    atendimentos e documentos emitidos permanece integralmente com cada profissional
                    responsável.
                  </p>
                  <p>
                    Você pode testar gratuitamente por {SITE_CONFIG.trialDays} dias sem informar
                    cartão de crédito. Caso decida assinar, o cancelamento pode ser solicitado a
                    qualquer momento sem multa ou taxa, com possibilidade de exportar seus dados.
                  </p>
                </>
              ) : (
                <>
                  <p>
                    Levamos o sigilo do seu consultório a sério. Cada profissional acessa
                    exclusivamente os próprios registros e pacientes, com isolamento de conta.
                  </p>
                  <p>
                    Suas anotações privadas ficam separadas do prontuário oficial, ocultas por padrão
                    na tela e nunca são incluídas em recibos, declarações ou sugestões geradas pelo
                    assistente de inteligência artificial — que também não recebe nome completo,
                    CPF, telefone ou e-mail do paciente.
                  </p>
                </>
              )}
            </div>
            <div className="border-t border-slate-100 bg-slate-50 px-6 py-3.5 flex justify-end">
              <button
                type="button"
                onClick={() => setLegalModal(null)}
                className="rounded-xl bg-blue-700 px-5 py-2 text-sm font-semibold text-white hover:bg-blue-800 cursor-pointer"
              >
                Entendi
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
