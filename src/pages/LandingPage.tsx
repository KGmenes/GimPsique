import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowRight,
  CalendarClock,
  Check,
  ChevronDown,
  EyeOff,
  Lock,
  Mail,
  ShieldCheck,
  Sparkles,
} from 'lucide-react'
import { GimPsiqueLogo } from '@/components/brand/GimPsiqueLogo'
import {
  FacebookLogo,
  InstagramLogo,
  WhatsAppLogo,
} from '@/components/brand/SocialIcons'
import {
  AgendaSceneFrame,
  FinanceiroReceitaSceneFrame,
  HeroShowcaseCarousel,
  MigracaoBackupSceneFrame,
  PersonalizacaoSceneFrame,
  ProntuarioSceneFrame,
} from '@/components/landing/CinematicProductFrames'
import { LegalDocumentModal, type LegalDocKind } from '@/components/legal/LegalDocumentModal'
import {
  SITE_CONFIG,
  formatPlanPriceBrl,
  getSupportWhatsAppUrl,
} from '@/config/siteConfig'
import { cn } from '@/lib/utils'

const PLAN_BENEFITS = [
  'Pacientes ilimitados na sua conta',
  'Agenda com recorrência e confirmação no WhatsApp',
  'Prontuário CFP + anotações privadas separadas',
  'Modo Privacidade real com um clique',
  'Financeiro completo + comprovante em PDF',
  'Arquivo em lote do Receita Saúde (sem senha gov.br)',
  'Importação de planilha + backup semanal por e-mail',
  'Personalização (logo, cor, tema, assinatura e Pix)',
  'Assistente com IA para documentos do paciente',
  'Suporte humano direto no WhatsApp',
] as const

const FAQ_ITEMS = [
  {
    question: 'Preciso cadastrar cartão para testar?',
    answer: `Não. Você testa o GimPsique completo por ${SITE_CONFIG.trialDays} dias grátis, sem informar cartão de crédito.`,
  },
  {
    question: 'O GimPsique pede minha senha do gov.br para o Receita Saúde?',
    answer:
      'Nunca. O GimPsique gera o arquivo CSV oficial do mês para você importar diretamente no Carnê-Leão Web (e-CAC) usando o seu próprio acesso gov.br.',
  },
  {
    question: 'Meus prontuários e anotações privadas ficam realmente protegidos?',
    answer:
      'Sim. Cada profissional acessa apenas os próprios dados (isolamento por conta no banco), as anotações privadas ficam separadas do prontuário oficial e o Modo Privacidade protege a tela com um clique.',
  },
  {
    question: 'Consigo trazer meus pacientes de uma planilha ou de outro sistema?',
    answer:
      'Sim. Você importa arquivos .csv, .xlsx ou .xls com detecção automática de colunas e tela de conferência antes de salvar — sem duplicar pacientes e sem guardar o arquivo no servidor.',
  },
  {
    question: 'Posso cancelar quando quiser e levar meus dados?',
    answer:
      'Sim, sem multa e sem fidelidade. Você pode exportar pacientes, sessões, prontuários e financeiro em Excel ou JSON quando precisar, além de ativar o backup automático semanal por e-mail.',
  },
  {
    question: 'Quais são as formas de pagamento após o teste?',
    answer: `Plano único de ${formatPlanPriceBrl(SITE_CONFIG.planPriceBrl)}/mês via Pix, cartão de crédito ou boleto, em checkout seguro hospedado no Asaas.`,
  },
] as const

/**
 * Revelação suave ao rolar — anima uma única vez por elemento (não repete ao voltar).
 */
function SceneReveal({
  children,
  className,
  variant = 'text',
  delayMs = 0,
}: {
  children: ReactNode
  className?: string
  variant?: 'text' | 'stage'
  delayMs?: number
}) {
  const ref = useRef<HTMLDivElement | null>(null)
  const [visible, setVisible] = useState(false)

  useEffect(() => {
    const el = ref.current
    if (!el) return

    const reduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (reduced || typeof IntersectionObserver === 'undefined') {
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
      { threshold: 0.1, rootMargin: '0px 0px -30px 0px' },
    )
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  const baseClass = variant === 'stage' ? 'gp-stage-reveal' : 'gp-reveal'
  const visibleClass = variant === 'stage' ? 'gp-stage-reveal-visible' : 'gp-reveal-visible'

  return (
    <div
      ref={ref}
      style={delayMs ? { transitionDelay: `${delayMs}ms` } : undefined}
      className={cn(baseClass, visible && visibleClass, className)}
    >
      {children}
    </div>
  )
}

/**
 * Contador numérico discreto que anima uma única vez ao entrar em cena.
 */
function OnceCounter({ target }: { target: number }) {
  const ref = useRef<HTMLSpanElement | null>(null)
  const [val, setVal] = useState(target)
  const startedRef = useRef(false)

  useEffect(() => {
    const el = ref.current
    if (!el) return

    const reduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (reduced || typeof IntersectionObserver === 'undefined') {
      setVal(target)
      return
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries[0]?.isIntersecting || startedRef.current) return
        startedRef.current = true
        observer.disconnect()

        const duration = 700
        const startTime = performance.now()
        const startVal = Math.max(1, Math.floor(target * 0.25))

        function step(now: number) {
          const progress = Math.min(1, (now - startTime) / duration)
          const eased = 1 - Math.pow(1 - progress, 3)
          setVal(Math.round(startVal + (target - startVal) * eased))
          if (progress < 1) window.requestAnimationFrame(step)
        }
        window.requestAnimationFrame(step)
      },
      { threshold: 0.3 },
    )
    observer.observe(el)
    return () => observer.disconnect()
  }, [target])

  return <span ref={ref}>{val}</span>
}

function SceneAmbientLight({
  tint = 'blue',
  reverse = false,
}: {
  tint?: 'blue' | 'emerald' | 'violet'
  reverse?: boolean
}) {
  const beamColor =
    tint === 'emerald'
      ? 'via-emerald-500/45'
      : tint === 'violet'
        ? 'via-violet-500/45'
        : 'via-blue-500/45'
  const auroraColor =
    tint === 'emerald'
      ? 'from-emerald-200/40 via-sky-200/30 to-transparent'
      : tint === 'violet'
        ? 'from-violet-200/40 via-blue-200/30 to-transparent'
        : 'from-blue-200/40 via-sky-200/30 to-transparent'

  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
      <div
        className="gp-dot-grid-light absolute -inset-y-16 inset-x-0 opacity-50"
        style={{ transform: 'translate3d(0, var(--gp-py-grid, 0px), 0)' }}
      />
      <div
        className={cn(
          'gp-aurora-breathe-slow absolute -top-24 h-72 w-[540px] rounded-full bg-gradient-to-b blur-3xl',
          reverse ? 'left-0' : 'right-0',
          auroraColor,
        )}
      />
      <div className="absolute top-[22%] left-0 right-0 h-[1.5px] overflow-hidden">
        <div
          className={cn(
            reverse ? 'gp-beam-glide-reverse' : 'gp-beam-glide',
            'h-full w-[38%] bg-gradient-to-r from-transparent to-transparent',
            beamColor,
          )}
        />
      </div>
      <div className="absolute bottom-[16%] left-0 right-0 h-[1.5px] overflow-hidden">
        <div
          className={cn(
            reverse ? 'gp-beam-glide-slow' : 'gp-beam-glide-reverse',
            'h-full w-[32%] bg-gradient-to-r from-transparent to-transparent',
            beamColor,
          )}
        />
      </div>
    </div>
  )
}

export function LandingPage() {
  const [openFaq, setOpenFaq] = useState<number | null>(0)
  const [legalModal, setLegalModal] = useState<LegalDocKind | null>(null)
  const [compactFab, setCompactFab] = useState(false)
  const pageRef = useRef<HTMLDivElement | null>(null)

  const whatsAppUrl = getSupportWhatsAppUrl()
  const formattedPrice = formatPlanPriceBrl(SITE_CONFIG.planPriceBrl)
  const currentYear = new Date().getFullYear()
  const hasSocialLinks = Boolean(
    SITE_CONFIG.socialLinks.instagram.trim() || SITE_CONFIG.socialLinks.facebook.trim(),
  )

  // Parallax discreto na grade/aurora de fundo + recolhimento suave do botão flutuante ao rolar
  useEffect(() => {
    const rootEl = pageRef.current
    if (!rootEl || typeof window === 'undefined') return

    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    let rafId = 0

    const onScroll = () => {
      if (rafId) return
      rafId = window.requestAnimationFrame(() => {
        rafId = 0
        const y = window.scrollY || 0
        setCompactFab(y > 220)
        if (!reduced) {
          const clamped = Math.min(y, 2600)
          rootEl.style.setProperty('--gp-py-grid', `${(clamped * 0.06).toFixed(1)}px`)
          rootEl.style.setProperty('--gp-py-glow', `${(clamped * 0.09).toFixed(1)}px`)
        }
      })
    }

    window.addEventListener('scroll', onScroll, { passive: true })
    return () => {
      window.removeEventListener('scroll', onScroll)
      if (rafId) window.cancelAnimationFrame(rafId)
    }
  }, [])

  return (
    <div
      ref={pageRef}
      style={{ colorScheme: 'light only' }}
      className="relative min-h-screen overflow-x-clip bg-[#f8fbff] text-slate-900 antialiased selection:bg-blue-200 selection:text-blue-950"
    >
      {/* =================================================================== */}
      {/* 1. TOPO FIXO CLARO — LOGO COMPLETA (2 LINHAS), ENTRAR E TESTAR      */}
      {/* =================================================================== */}
      <header className="sticky top-0 z-40 border-b border-slate-200/80 bg-white/95 backdrop-blur-xl">
        <div className="mx-auto flex h-16 sm:h-18 w-full max-w-7xl items-center justify-between gap-2 px-3 sm:px-6 lg:px-8">
          <a href="#inicio" className="shrink-0" aria-label="GimPsique — Sistema para Psicólogos">
            <GimPsiqueLogo size="sm" />
          </a>

          <nav
            aria-label="Seções da página"
            className="hidden lg:flex items-center gap-6 text-xs font-semibold text-slate-600"
          >
            <a href="#agenda" className="hover:text-blue-700 transition-colors">
              Agenda
            </a>
            <a href="#prontuario" className="hover:text-blue-700 transition-colors">
              Prontuário
            </a>
            <a href="#financeiro" className="hover:text-blue-700 transition-colors">
              Financeiro & Receita Saúde
            </a>
            <a href="#migracao" className="hover:text-blue-700 transition-colors">
              Migração
            </a>
            <a href="#personalizacao" className="hover:text-blue-700 transition-colors">
              Personalização
            </a>
            <a href="#preco" className="hover:text-blue-700 transition-colors">
              Preço
            </a>
            <a href="#faq" className="hover:text-blue-700 transition-colors">
              FAQ
            </a>
          </nav>

          {/* Entrar e Testar grátis sempre visíveis sem apertar a logo no celular */}
          <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
            <Link
              to="/login"
              className="rounded-xl border border-slate-200 bg-white px-2.5 py-2 sm:px-4 text-xs sm:text-sm font-semibold text-slate-700 transition-all hover:border-blue-300 hover:bg-blue-50/70 hover:text-blue-800 whitespace-nowrap"
            >
              Entrar
            </Link>
            <Link
              to="/cadastro"
              className="inline-flex items-center gap-1.5 rounded-xl bg-blue-700 px-3 py-2 sm:px-4.5 text-xs sm:text-sm font-bold text-white shadow-md shadow-blue-700/25 transition-all hover:bg-blue-800 hover:-translate-y-0.5 whitespace-nowrap"
            >
              <span>Testar grátis</span>
              <ArrowRight className="hidden sm:inline h-3.5 w-3.5" />
            </Link>
          </div>
        </div>
      </header>

      <main className="relative">
        {/* =================================================================== */}
        {/* 2. ABERTURA CLARA CINEMATOGRÁFICA (IMEDIATA — TELA NA 1ª DOBRA)     */}
        {/* =================================================================== */}
        <section
          id="inicio"
          className="relative overflow-hidden bg-gradient-to-b from-white via-[#f5f9ff] to-[#f8fbff] pt-8 pb-16 sm:pt-14 sm:pb-24 lg:pt-18 lg:pb-28"
        >
          {/* Fundo cinematográfico claro: grade de pontos com parallax + aurora + trilhas finas */}
          <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
            <div
              className="gp-dot-grid-light absolute -inset-y-20 inset-x-0 opacity-70"
              style={{ transform: 'translate3d(0, var(--gp-py-grid, 0px), 0)' }}
            />
            <div
              className="gp-aurora-breathe-slow absolute -top-32 left-1/2 h-[420px] w-[820px] -translate-x-1/2 rounded-full bg-gradient-to-b from-blue-300/45 via-sky-200/35 to-transparent blur-3xl"
              style={{ transform: 'translate3d(-50%, var(--gp-py-glow, 0px), 0)' }}
            />
            {/* Trilhas finas de luz azul deslizando suavemente */}
            <div className="absolute top-[18%] left-0 right-0 h-[1.5px] overflow-hidden">
              <div className="gp-beam-glide h-full w-[42%] bg-gradient-to-r from-transparent via-blue-500/50 to-transparent" />
            </div>
            <div className="absolute top-[62%] left-0 right-0 h-[1.5px] overflow-hidden">
              <div className="gp-beam-glide-reverse h-full w-[38%] bg-gradient-to-r from-transparent via-sky-500/45 to-transparent" />
            </div>
          </div>

          <div className="relative z-10 mx-auto w-full max-w-6xl px-4 sm:px-6 lg:px-8">
            <div className="mx-auto max-w-3xl text-center space-y-4 sm:space-y-5">
              <div className="inline-flex flex-wrap items-center justify-center gap-2 rounded-full border border-blue-200 bg-white/90 px-4 py-1.5 text-xs font-semibold text-blue-900 shadow-2xs backdrop-blur-md">
                <CalendarClock className="h-3.5 w-3.5 text-blue-700" />
                <span>
                  {SITE_CONFIG.trialDays} dias grátis sem cartão • Plano único {formattedPrice}/mês
                </span>
              </div>

              <h1 className="font-display text-3xl font-extrabold tracking-[-0.03em] text-slate-950 sm:text-5xl lg:text-[3.85rem] lg:leading-[1.07]">
                O sistema feito para psicólogos e psicólogas atenderem{' '}
                <span className="text-blue-700">
                  com calma e sigilo.
                </span>
              </h1>

              <p className="mx-auto max-w-2xl text-sm sm:text-lg leading-relaxed text-slate-600">
                Agenda, prontuário separado das anotações privadas, financeiro, Receita Saúde e
                personalização da sua clínica — tudo no mesmo lugar, claro e rápido.
              </p>

              <div className="flex flex-col sm:flex-row items-center justify-center gap-2.5 sm:gap-3 pt-1">
                <Link
                  to="/cadastro"
                  className="inline-flex h-12 sm:h-13 w-full sm:w-auto items-center justify-center gap-2 rounded-2xl bg-blue-700 px-7 text-sm sm:text-base font-bold text-white shadow-lg shadow-blue-700/25 transition-all hover:bg-blue-800 hover:-translate-y-0.5"
                >
                  <span>Testar {SITE_CONFIG.trialDays} dias grátis</span>
                  <ArrowRight className="h-4 w-4" />
                </Link>
                <a
                  href="#agenda"
                  className="inline-flex h-12 sm:h-13 w-full sm:w-auto items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-white/90 px-7 text-sm sm:text-base font-semibold text-slate-800 shadow-2xs backdrop-blur-md transition-all hover:border-blue-300 hover:bg-blue-50/70 hover:text-blue-900 hover:-translate-y-0.5"
                >
                  Ver como funciona
                </a>
              </div>
            </div>

            {/* Palco principal da tela real já visível na 1ª dobra + cartões flutuantes posicionados fora da área interna */}
            <div className="relative mt-8 sm:mt-10 space-y-4">
              <div
                aria-hidden="true"
                className="hidden lg:flex items-center justify-between gap-4 px-2"
              >
                <div className="gp-float-card pointer-events-none inline-flex items-center gap-2.5 rounded-2xl border border-blue-200/80 bg-white/95 px-4 py-2.5 text-xs shadow-lg shadow-blue-950/10 backdrop-blur-md">
                  <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-blue-50 text-blue-700">
                    <EyeOff className="h-4 w-4" />
                  </span>
                  <div>
                    <p className="font-bold text-slate-900">Modo Privacidade</p>
                    <p className="text-[11px] text-slate-500">Oculta a tela em 1 clique</p>
                  </div>
                </div>

                <div className="gp-float-card-delayed pointer-events-none inline-flex items-center gap-2.5 rounded-2xl border border-emerald-200/80 bg-white/95 px-4 py-2.5 text-xs shadow-lg shadow-emerald-950/10 backdrop-blur-md">
                  <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
                    <ShieldCheck className="h-4 w-4" />
                  </span>
                  <div>
                    <p className="font-bold text-slate-900">Receita Saúde</p>
                    <p className="text-[11px] text-slate-500">Sem pedir senha gov.br</p>
                  </div>
                </div>
              </div>

              <HeroShowcaseCarousel />
            </div>
          </div>
        </section>

        {/* =================================================================== */}
        {/* 3. CENA AGENDA (CLARA COM MOVIMENTO SUTIL CONTÍNUO)                 */}
        {/* =================================================================== */}
        <section
          id="agenda"
          className="relative overflow-hidden scroll-mt-24 border-t border-slate-200/70 bg-[#f8fbff] pt-18 pb-22 sm:py-26"
        >
          <SceneAmbientLight tint="blue" />
          <div className="relative z-10 mx-auto w-full max-w-6xl px-4 sm:px-6 lg:px-8 space-y-10">
            <SceneReveal className="max-w-2xl space-y-3.5">
              <p className="text-xs font-bold uppercase tracking-[0.18em] text-blue-700">
                01 — Agenda clínica
              </p>
              <h2 className="font-display text-3xl font-extrabold tracking-[-0.025em] text-slate-950 sm:text-4xl lg:text-5xl leading-[1.1]">
                Sua semana organizada, com privacidade em um clique.
              </h2>
              <p className="text-base sm:text-lg text-slate-600 leading-relaxed">
                Sessões recorrentes com datas previstas, aviso de conflito e de fora do expediente,
                confirmação pelo WhatsApp e Modo Privacidade real para testar agora abaixo.
              </p>
            </SceneReveal>

            <SceneReveal variant="stage" delayMs={80}>
              <AgendaSceneFrame />
            </SceneReveal>
          </div>
        </section>

        {/* =================================================================== */}
        {/* TRANSIÇÃO SUAVE CLARO → AZUL-MARINHO PROFUNDO (SEM CORTE SECO)      */}
        {/* =================================================================== */}
        <div
          aria-hidden="true"
          className="h-24 sm:h-36 bg-gradient-to-b from-[#f8fbff] via-[#1c3468]/85 to-[#061126]"
        />

        {/* =================================================================== */}
        {/* 4. CENA PRONTUÁRIO & SIGILO (CENA ESCURA CINEMATOGRÁFICA)           */}
        {/* =================================================================== */}
        <section
          id="prontuario"
          className="relative scroll-mt-24 overflow-hidden bg-[#061126] py-16 sm:py-26 text-white"
        >
          {/* Movimento constante na cena escura: grade + trilhas finas de luz */}
          <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
            <div className="gp-dot-grid absolute inset-0 opacity-25" />
            <div className="absolute top-[22%] left-0 right-0 h-px overflow-hidden">
              <div className="gp-beam-glide h-px w-[38%] bg-gradient-to-r from-transparent via-sky-400/75 to-transparent" />
            </div>
            <div className="absolute bottom-[18%] left-0 right-0 h-px overflow-hidden">
              <div className="gp-beam-glide-reverse h-px w-[34%] bg-gradient-to-r from-transparent via-indigo-400/70 to-transparent" />
            </div>
          </div>

          <div className="relative z-10 mx-auto w-full max-w-6xl px-4 sm:px-6 lg:px-8 space-y-10">
            <SceneReveal className="max-w-2xl space-y-3.5">
              <p className="text-xs font-bold uppercase tracking-[0.18em] text-sky-300">
                02 — Prontuário e sigilo
              </p>
              <h2 className="font-display text-3xl font-extrabold tracking-[-0.025em] text-white sm:text-4xl lg:text-5xl leading-[1.1]">
                Evolução oficial de um lado. Notas privadas trancadas do outro.
              </h2>
              <p className="text-base sm:text-lg text-slate-300 leading-relaxed">
                Prontuário no padrão CFP nº 001/2009 com gráfico de Humor × Ansiedade, anotações
                privadas ocultas por padrão e isolamento total por conta no banco de dados.
              </p>
            </SceneReveal>

            <SceneReveal variant="stage" delayMs={80}>
              <ProntuarioSceneFrame />
            </SceneReveal>
          </div>
        </section>

        {/* =================================================================== */}
        {/* TRANSIÇÃO SUAVE AZUL-MARINHO PROFUNDO → CLARO                       */}
        {/* =================================================================== */}
        <div
          aria-hidden="true"
          className="h-24 sm:h-36 bg-gradient-to-b from-[#061126] via-[#1c3468]/85 to-[#f8fbff]"
        />

        {/* =================================================================== */}
        {/* 5. CENA FINANCEIRO + RECEITA SAÚDE (CLARA COM MOVIMENTO SUTIL)      */}
        {/* =================================================================== */}
        <section
          id="financeiro"
          className="relative overflow-hidden scroll-mt-24 bg-[#f8fbff] pt-18 pb-22 sm:py-26"
        >
          <SceneAmbientLight tint="emerald" reverse />
          <div className="relative z-10 mx-auto w-full max-w-6xl px-4 sm:px-6 lg:px-8 space-y-10">
            <SceneReveal className="max-w-2xl space-y-3.5">
              <p className="text-xs font-bold uppercase tracking-[0.18em] text-emerald-700">
                03 — Financeiro + Receita Saúde
              </p>
              <h2 className="font-display text-3xl font-extrabold tracking-[-0.025em] text-slate-950 sm:text-4xl lg:text-5xl leading-[1.1]">
                Saiba quem pagou, quem deve e gere o Receita Saúde em lote.
              </h2>
              <p className="text-base sm:text-lg text-slate-600 leading-relaxed">
                Comprovante de pagamento em PDF, cobrança no WhatsApp com sua Chave Pix e arquivo
                CSV oficial do mês para importar no Carnê-Leão Web — sem nunca pedir senha gov.br.
              </p>
            </SceneReveal>

            <SceneReveal variant="stage" delayMs={80}>
              <FinanceiroReceitaSceneFrame />
            </SceneReveal>
          </div>
        </section>

        {/* =================================================================== */}
        {/* 6. CENA MIGRAÇÃO FÁCIL & BACKUP AUTOMÁTICO (CLARA COM MOVIMENTO)    */}
        {/* =================================================================== */}
        <section
          id="migracao"
          className="relative overflow-hidden scroll-mt-24 border-t border-slate-200/70 bg-white pt-18 pb-22 sm:py-26"
        >
          <SceneAmbientLight tint="blue" />
          <div className="relative z-10 mx-auto w-full max-w-6xl px-4 sm:px-6 lg:px-8 space-y-10">
            <SceneReveal className="max-w-2xl space-y-3.5">
              <p className="text-xs font-bold uppercase tracking-[0.18em] text-blue-700">
                04 — Migração fácil e backup automático
              </p>
              <h2 className="font-display text-3xl font-extrabold tracking-[-0.025em] text-slate-950 sm:text-4xl lg:text-5xl leading-[1.1]">
                Traga sua planilha sem digitar de novo. Seus dados são sempre seus.
              </h2>
              <p className="text-base sm:text-lg text-slate-600 leading-relaxed">
                Importe pacientes em CSV ou Excel com identificação automática de colunas e
                conferência antes de salvar. Exporte tudo em Excel e ative o backup semanal por
                e-mail.
              </p>
            </SceneReveal>

            <SceneReveal variant="stage" delayMs={80}>
              <MigracaoBackupSceneFrame />
            </SceneReveal>
          </div>
        </section>

        {/* =================================================================== */}
        {/* 7. CENA PERSONALIZAÇÃO (CLARA + PRÉVIA INTERATIVA AO VIVO)          */}
        {/* =================================================================== */}
        <section
          id="personalizacao"
          className="relative overflow-hidden scroll-mt-24 border-t border-slate-200/70 bg-[#f8fbff] pt-18 pb-22 sm:py-26"
        >
          <SceneAmbientLight tint="violet" reverse />
          <div className="relative z-10 mx-auto w-full max-w-6xl px-4 sm:px-6 lg:px-8 space-y-10">
            <SceneReveal className="max-w-2xl space-y-3.5">
              <p className="text-xs font-bold uppercase tracking-[0.18em] text-violet-700">
                05 — Personalização
              </p>
              <h2 className="font-display text-3xl font-extrabold tracking-[-0.025em] text-slate-950 sm:text-4xl lg:text-5xl leading-[1.1]">
                O sistema com a sua cara — e a marca GimPsique sempre junto.
              </h2>
              <p className="text-base sm:text-lg text-slate-600 leading-relaxed">
                Seu logo, sua paleta de cores, tema claro ou escuro, tamanho da letra, assinatura
                digitalizada e Chave Pix nos comprovantes e documentos em PDF.
              </p>
            </SceneReveal>

            <SceneReveal variant="stage" delayMs={80}>
              <PersonalizacaoSceneFrame />
            </SceneReveal>
          </div>
        </section>

        {/* =================================================================== */}
        {/* 8. PREÇO — SELO NUNCA ESCONDIDO SOB O TOPO FIXO                     */}
        {/* =================================================================== */}
        <section
          id="preco"
          className="relative overflow-hidden scroll-mt-28 border-t border-slate-200/70 bg-white pt-20 pb-20 sm:pt-28 sm:pb-28"
        >
          <SceneAmbientLight tint="blue" />
          <div className="relative z-10 mx-auto w-full max-w-5xl px-4 sm:px-6 lg:px-8">
            <SceneReveal className="mx-auto max-w-2xl text-center space-y-3.5">
              <p className="text-xs font-bold uppercase tracking-[0.18em] text-blue-700">
                Preço único e transparente
              </p>
              <h2 className="font-display text-3xl font-extrabold tracking-[-0.025em] text-slate-950 sm:text-4xl lg:text-5xl">
                Um plano só. Tudo incluído.
              </h2>
              <p className="text-base text-slate-600">
                Sem cobrar por paciente extra, sem módulos trancados e sem fidelidade.
              </p>
            </SceneReveal>

            <SceneReveal variant="stage" delayMs={80} className="mt-10 sm:mt-12">
              <div className="relative overflow-hidden rounded-3xl border border-blue-200 bg-gradient-to-br from-[#071530] via-[#0c2048] to-[#12306b] p-6 sm:p-10 text-white shadow-[0_32px_90px_-24px_rgba(15,23,42,0.45)]">
                <div
                  aria-hidden="true"
                  className="gp-aurora-breathe pointer-events-none absolute -top-24 right-0 h-72 w-72 rounded-full bg-sky-400/25 blur-3xl"
                />

                <div className="relative grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-center">
                  <div className="lg:col-span-5 space-y-5">
                    {/* Selo dentro do cartão com respiro — nunca coberto pelo topo fixo */}
                    <div className="inline-flex items-center gap-2 rounded-full border border-emerald-400/35 bg-emerald-500/20 px-3.5 py-1.5 text-xs font-bold text-emerald-200">
                      <CalendarClock className="h-3.5 w-3.5 text-emerald-300" />
                      <span>
                        <OnceCounter target={SITE_CONFIG.trialDays} /> dias grátis, sem cartão
                      </span>
                    </div>

                    <div>
                      <p className="text-sm font-semibold text-blue-100">{SITE_CONFIG.planName}</p>
                      <div className="mt-1 flex items-baseline gap-2">
                        <span className="font-display text-5xl sm:text-6xl font-extrabold tracking-tight text-white">
                          {formattedPrice}
                        </span>
                        <span className="text-base font-medium text-blue-200">/mês</span>
                      </div>
                      <p className="mt-2 text-xs sm:text-sm text-blue-100/85">
                        Pix, cartão de crédito ou boleto. Cancele quando quiser, sem multa.
                      </p>
                    </div>

                    <div className="space-y-2.5 pt-1">
                      <Link
                        to="/cadastro"
                        className="flex h-13 w-full items-center justify-center gap-2 rounded-2xl bg-white px-6 text-sm sm:text-base font-bold text-blue-950 shadow-xl transition-all hover:bg-sky-50 hover:-translate-y-0.5"
                      >
                        <span>Começar {SITE_CONFIG.trialDays} dias grátis</span>
                        <ArrowRight className="h-4 w-4 text-blue-700" />
                      </Link>
                      <p className="text-center text-[11px] text-blue-200/80">
                        Telas acima exibem dados ilustrativos. Acesso imediato ao criar sua conta.
                      </p>
                    </div>
                  </div>

                  <div className="lg:col-span-7 lg:border-l lg:border-white/15 lg:pl-8">
                    <p className="text-xs font-bold uppercase tracking-wider text-blue-200 mb-4">
                      Incluído desde o primeiro dia
                    </p>
                    <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      {PLAN_BENEFITS.map((item) => (
                        <li
                          key={item}
                          className="flex items-start gap-2.5 text-xs sm:text-sm text-blue-50"
                        >
                          <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-sky-400/20 text-sky-300">
                            <Check className="h-3 w-3" />
                          </span>
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>

                    <div className="mt-4 rounded-2xl border border-white/15 bg-white/[0.06] px-4 py-3 text-xs leading-relaxed text-blue-100">
                      <span className="font-semibold text-white">Sobre a IA: </span>
                      A IA ajuda a escrever documentos do paciente. Você lê, ajusta e só salva se
                      aprovar. Nada é enviado sem a sua revisão.
                    </div>
                  </div>
                </div>
              </div>
            </SceneReveal>

            {/* Aviso discreto sobre Cantinho Lúdico já ativo e novidades em preparação */}
            <SceneReveal delayMs={120} className="mt-6">
              <div className="mx-auto flex max-w-3xl items-start sm:items-center gap-2.5 rounded-2xl border border-slate-200/90 bg-slate-50/90 px-4 py-3 text-xs sm:text-sm text-slate-600 leading-relaxed">
                <Sparkles className="mt-0.5 sm:mt-0 h-4 w-4 shrink-0 text-blue-600" />
                <p>
                  <strong className="text-slate-800">Cantinho Lúdico já está no sistema:</strong>{' '}
                  jogos calmos pra criança e adolescente, incluindo foco em TEA, pra mostrar na
                  sessão ou mandar o link pra fazer em casa.{' '}
                  <strong className="text-slate-800">Em breve:</strong> site próprio e sistema sob
                  medida, feitos pra você, aqui mesmo.
                </p>
              </div>
            </SceneReveal>
          </div>
        </section>

        {/* =================================================================== */}
        {/* 9. PERGUNTAS FREQUENTES CURTAS                                      */}
        {/* =================================================================== */}
        <section
          id="faq"
          className="scroll-mt-24 border-t border-slate-200/70 bg-[#f8fbff] pt-18 pb-24 sm:py-26"
        >
          <div className="mx-auto w-full max-w-4xl px-4 sm:px-6 lg:px-8 space-y-10">
            <SceneReveal className="text-center space-y-3">
              <p className="text-xs font-bold uppercase tracking-[0.18em] text-blue-700">
                Dúvidas rápidas
              </p>
              <h2 className="font-display text-3xl font-extrabold tracking-[-0.025em] text-slate-950 sm:text-4xl">
                Perguntas frequentes
              </h2>
            </SceneReveal>

            <div className="space-y-3">
              {FAQ_ITEMS.map((item, idx) => {
                const isOpen = openFaq === idx
                return (
                  <SceneReveal key={item.question} delayMs={idx * 35}>
                    <div className="overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-2xs">
                      <button
                        type="button"
                        aria-expanded={isOpen}
                        onClick={() => setOpenFaq(isOpen ? null : idx)}
                        className="flex w-full items-center justify-between gap-4 px-5 py-4 sm:px-6 sm:py-5 text-left font-display text-sm sm:text-base font-bold text-slate-900 hover:bg-blue-50/40 transition-colors cursor-pointer"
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
                        <div className="border-t border-slate-100 px-5 pb-5 pt-3.5 sm:px-6 text-xs sm:text-sm leading-relaxed text-slate-600">
                          {item.answer}
                        </div>
                      )}
                    </div>
                  </SceneReveal>
                )
              })}
            </div>

            <SceneReveal>
              <div className="flex flex-col gap-4 rounded-2xl border border-emerald-200 bg-emerald-50/60 p-5 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="font-display text-sm sm:text-base font-bold text-emerald-950">
                    Prefere tirar uma dúvida direto com a gente?
                  </p>
                  <p className="text-xs sm:text-sm text-emerald-900/85">
                    Atendimento humano no WhatsApp, sem robôs.
                  </p>
                </div>
                <a
                  href={whatsAppUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-xl bg-[#25D366] px-5 text-sm font-bold text-white shadow-md shadow-[#25D366]/25 transition-all hover:bg-[#1ebe5d] hover:-translate-y-0.5"
                >
                  <WhatsAppLogo className="h-4.5 w-4.5 text-white" />
                  <span>Falar no WhatsApp</span>
                </a>
              </div>
            </SceneReveal>
          </div>
        </section>
      </main>

      {/* =================================================================== */}
      {/* RODAPÉ COMPLETO (RESPIRO EXTRA PARA O BOTÃO FLUTUANTE)              */}
      {/* =================================================================== */}
      <footer className="border-t border-slate-200 bg-white pt-14 pb-28 sm:pb-24">
        <div className="mx-auto w-full max-w-6xl px-4 sm:px-6 lg:px-8 space-y-10">
          <div className="grid grid-cols-1 gap-8 md:grid-cols-12">
            <div className="md:col-span-5 space-y-3">
              <GimPsiqueLogo size="md" />
              <p className="max-w-sm text-xs sm:text-sm text-slate-600 leading-relaxed">
                Gestão clínica pensada para psicólogos e psicólogas atenderem com organização,
                privacidade e autonomia.
              </p>

              {/* Estrutura pronta para Instagram e Facebook oficiais (exibidos assim que os links forem configurados) */}
              {hasSocialLinks && (
                <div className="flex items-center gap-2.5 pt-1">
                  {SITE_CONFIG.socialLinks.instagram.trim() && (
                    <a
                      href={SITE_CONFIG.socialLinks.instagram}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label="Instagram oficial do GimPsique"
                      className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-600 transition-colors hover:border-pink-300 hover:text-pink-600"
                    >
                      <InstagramLogo className="h-4 w-4" />
                    </a>
                  )}
                  {SITE_CONFIG.socialLinks.facebook.trim() && (
                    <a
                      href={SITE_CONFIG.socialLinks.facebook}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label="Facebook oficial do GimPsique"
                      className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-600 transition-colors hover:border-blue-300 hover:text-blue-700"
                    >
                      <FacebookLogo className="h-4 w-4" />
                    </a>
                  )}
                </div>
              )}
            </div>

            <div className="md:col-span-3 space-y-3">
              <p className="text-xs font-bold uppercase tracking-wider text-slate-900">Acesso</p>
              <div className="flex flex-col gap-2 text-sm text-slate-600">
                <Link to="/login" className="hover:text-blue-700 transition-colors">
                  Entrar
                </Link>
                <Link to="/cadastro" className="hover:text-blue-700 transition-colors">
                  Testar {SITE_CONFIG.trialDays} dias grátis
                </Link>
                <button
                  type="button"
                  onClick={() => setLegalModal('termos')}
                  className="text-left hover:text-blue-700 transition-colors cursor-pointer"
                >
                  Termos de Uso
                </button>
                <button
                  type="button"
                  onClick={() => setLegalModal('privacidade')}
                  className="text-left hover:text-blue-700 transition-colors cursor-pointer"
                >
                  Política de Privacidade
                </button>
              </div>
            </div>

            <div className="md:col-span-4 space-y-3">
              <p className="text-xs font-bold uppercase tracking-wider text-slate-900">
                Contato e suporte humano
              </p>
              <div className="flex flex-col gap-2.5 text-sm text-slate-600">
                <a
                  href={whatsAppUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2.5 font-medium text-slate-700 hover:text-emerald-700 transition-colors"
                >
                  <WhatsAppLogo variant="color" className="h-5 w-5 shrink-0" />
                  <span>{SITE_CONFIG.supportWhatsAppDisplay} (WhatsApp)</span>
                </a>
                <a
                  href={`mailto:${SITE_CONFIG.supportEmail}`}
                  className="inline-flex items-center gap-2.5 font-medium text-slate-700 hover:text-blue-700 transition-colors break-all"
                >
                  <Mail className="h-4.5 w-4.5 text-blue-700 shrink-0" />
                  <span>{SITE_CONFIG.supportEmail}</span>
                </a>
              </div>
            </div>
          </div>

          <div className="flex flex-col gap-2 border-t border-slate-200/80 pt-6 text-xs text-slate-500 sm:flex-row sm:items-center sm:justify-between">
            <p>
              © {currentYear} {SITE_CONFIG.brandName} •{' '}
              <a
                href={SITE_CONFIG.siteUrl}
                className="font-medium text-slate-600 hover:text-blue-700 transition-colors"
              >
                {SITE_CONFIG.siteDomain}
              </a>
              . Todos os direitos reservados.
            </p>
            <p className="inline-flex items-center gap-1.5">
              <Lock className="h-3.5 w-3.5 text-slate-400" />
              Sigilo profissional • LGPD & Resolução CFP nº 001/2009
            </p>
          </div>
        </div>
      </footer>

      {/* =================================================================== */}
      {/* BOTÃO FLUTUANTE OFICIAL DE WHATSAPP (COMPACTO, NA BORDA, SEM TAPAR) */}
      {/* =================================================================== */}
      {!legalModal && (
        <a
          href={whatsAppUrl}
          target="_blank"
          rel="noopener noreferrer"
          aria-label="Falar com o suporte do GimPsique no WhatsApp"
          className={cn(
            'fixed bottom-2.5 right-2.5 sm:bottom-5 sm:right-5 z-20 inline-flex items-center justify-center gap-2 rounded-full bg-[#25D366] text-white shadow-md shadow-[#25D366]/30 ring-2 ring-white transition-all duration-200 hover:bg-[#1ebe5d] hover:opacity-100 hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-emerald-300',
            compactFab
              ? 'h-9 w-9 p-0 opacity-85 sm:h-11 sm:w-11 sm:opacity-95'
              : 'h-9 w-9 p-0 sm:h-11 sm:w-auto sm:px-4',
          )}
        >
          <WhatsAppLogo className="h-4.5 w-4.5 sm:h-5 sm:w-5 text-white" />
          <span
            className={cn(
              'text-xs sm:text-sm font-bold',
              compactFab ? 'hidden' : 'hidden sm:inline',
            )}
          >
            WhatsApp
          </span>
        </a>
      )}

      {/* Modal completo para Termos de Uso e Política de Privacidade */}
      <LegalDocumentModal doc={legalModal} onClose={() => setLegalModal(null)} />
    </div>
  )
}
