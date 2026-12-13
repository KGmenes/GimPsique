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
  MessageCircle,
  ShieldCheck,
} from 'lucide-react'
import { GimPsiqueLogo } from '@/components/brand/GimPsiqueLogo'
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
  'Assistente clínico com IA anonimizado',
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
      'Sim. Cada profissional acessa apenas os próprios dados (isolamento por conta no banco), as anotações privadas ficam separadas do prontuário oficial e o Modo Privacidade oculta nomes e valores na tela com um clique.',
  },
  {
    question: 'Consigo trazer meus pacientes de uma planilha ou de outro sistema?',
    answer:
      'Sim. Você importa arquivos .csv, .xlsx ou .xls com detecção automática de colunas e conferência antes de salvar — sem duplicar pacientes e sem guardar o arquivo no servidor.',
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
 * Revelação suave ao rolar — dispara uma única vez por elemento (nunca repete ao voltar).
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
      { threshold: 0.12, rootMargin: '0px 0px -36px 0px' },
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
 * Contador numérico discreto que anima uma única vez quando entra em cena.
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

        const duration = 650
        const startTime = performance.now()
        const startVal = Math.max(1, Math.floor(target * 0.35))

        function step(now: number) {
          const progress = Math.min(1, (now - startTime) / duration)
          const eased = 1 - Math.pow(1 - progress, 3)
          setVal(Math.round(startVal + (target - startVal) * eased))
          if (progress < 1) window.requestAnimationFrame(step)
        }
        window.requestAnimationFrame(step)
      },
      { threshold: 0.35 },
    )
    observer.observe(el)
    return () => observer.disconnect()
  }, [target])

  return <span ref={ref}>{val}</span>
}

export function LandingPage() {
  const [openFaq, setOpenFaq] = useState<number | null>(0)
  const [legalModal, setLegalModal] = useState<LegalDocKind | null>(null)
  const pageRef = useRef<HTMLDivElement | null>(null)

  const whatsAppUrl = getSupportWhatsAppUrl()
  const formattedPrice = formatPlanPriceBrl(SITE_CONFIG.planPriceBrl)
  const currentYear = new Date().getFullYear()

  // Parallax bem discreto apenas no brilho/grade de fundo e nos cartões flutuantes (rAF + GPU)
  useEffect(() => {
    const rootEl = pageRef.current
    if (!rootEl || typeof window === 'undefined') return

    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (reduced) return

    let rafId = 0
    const onScroll = () => {
      if (rafId) return
      rafId = window.requestAnimationFrame(() => {
        rafId = 0
        const y = Math.min(window.scrollY || 0, 2400)
        rootEl.style.setProperty('--gp-py-grid', `${(y * 0.06).toFixed(1)}px`)
        rootEl.style.setProperty('--gp-py-glow', `${(y * 0.1).toFixed(1)}px`)
        rootEl.style.setProperty('--gp-py-float', `${(-y * 0.045).toFixed(1)}px`)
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
      className="relative min-h-screen overflow-x-clip bg-[#040a17] text-slate-100 antialiased selection:bg-sky-400/30 selection:text-white"
    >
      {/* =================================================================== */}
      {/* AMBIENTE DE FUNDO: GRADE COM PARALLAX + TRILHAS DE LUZ FINAS        */}
      {/* =================================================================== */}
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-0 overflow-hidden">
        {/* Grade sutil de pontos com parallax bem discreto */}
        <div
          className="gp-dot-grid absolute -inset-y-24 inset-x-0 opacity-[0.22]"
          style={{ transform: 'translate3d(0, var(--gp-py-grid, 0px), 0)' }}
        />

        {/* Aurora principal no topo */}
        <div
          className="gp-aurora-breathe-slow absolute -top-40 left-1/2 h-[520px] w-[880px] -translate-x-1/2 rounded-full bg-gradient-to-b from-blue-600/30 via-sky-500/15 to-transparent blur-3xl"
          style={{ transform: 'translate3d(-50%, var(--gp-py-glow, 0px), 0)' }}
        />

        {/* Linhas de luz finas deslizando devagar ao fundo */}
        <div className="absolute top-[16%] left-0 right-0 h-px overflow-hidden opacity-70">
          <div className="gp-beam-glide h-px w-[38%] bg-gradient-to-r from-transparent via-sky-400/70 to-transparent" />
        </div>
        <div className="absolute top-[48%] left-0 right-0 h-px overflow-hidden opacity-60">
          <div className="gp-beam-glide-reverse h-px w-[34%] bg-gradient-to-r from-transparent via-blue-400/60 to-transparent" />
        </div>
        <div className="absolute top-[78%] left-0 right-0 h-px overflow-hidden opacity-55">
          <div className="gp-beam-glide-slow h-px w-[32%] bg-gradient-to-r from-transparent via-indigo-400/60 to-transparent" />
        </div>
      </div>

      {/* =================================================================== */}
      {/* 1. TOPO FIXO — LOGO, ENTRAR SEMPRE VISÍVEL E TESTAR GRÁTIS          */}
      {/* =================================================================== */}
      <header className="sticky top-0 z-40 border-b border-white/[0.08] bg-[#040a17]/80 backdrop-blur-xl">
        <div className="mx-auto flex h-16 sm:h-18 w-full max-w-7xl items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
          <a href="#inicio" className="shrink-0" aria-label="GimPsique — Início">
            <GimPsiqueLogo variant="light" size="sm" showSubtitle={false} />
          </a>

          <nav
            aria-label="Seções da página"
            className="hidden lg:flex items-center gap-7 text-xs font-medium text-slate-300"
          >
            <a href="#agenda" className="hover:text-white transition-colors">
              Agenda
            </a>
            <a href="#prontuario" className="hover:text-white transition-colors">
              Prontuário
            </a>
            <a href="#financeiro" className="hover:text-white transition-colors">
              Financeiro & Receita Saúde
            </a>
            <a href="#migracao" className="hover:text-white transition-colors">
              Migração
            </a>
            <a href="#personalizacao" className="hover:text-white transition-colors">
              Personalização
            </a>
            <a href="#preco" className="hover:text-white transition-colors">
              Preço
            </a>
            <a href="#faq" className="hover:text-white transition-colors">
              FAQ
            </a>
          </nav>

          {/* Entrar e Testar grátis sempre visíveis no celular e no computador */}
          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <Link
              to="/login"
              className="rounded-xl border border-white/15 bg-white/[0.04] px-3 py-2 sm:px-4 text-xs sm:text-sm font-semibold text-white transition-colors hover:bg-white/[0.1]"
            >
              Entrar
            </Link>
            <Link
              to="/cadastro"
              className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-3.5 py-2 sm:px-4.5 text-xs sm:text-sm font-bold text-white shadow-[0_0_24px_rgba(37,99,235,0.45)] transition-all hover:bg-blue-500"
            >
              <span>Testar grátis</span>
              <ArrowRight className="hidden sm:inline h-3.5 w-3.5" />
            </Link>
          </div>
        </div>
      </header>

      <main className="relative z-10">
        {/* =================================================================== */}
        {/* 2. CENA DE ABERTURA (IMEDIATA — ZERO TELA BRANCA)                   */}
        {/* =================================================================== */}
        <section id="inicio" className="relative pt-14 pb-20 sm:pt-20 sm:pb-28 lg:pt-24 lg:pb-32">
          <div className="mx-auto w-full max-w-6xl px-4 sm:px-6 lg:px-8">
            <div className="mx-auto max-w-3xl text-center space-y-6">
              <div className="inline-flex flex-wrap items-center justify-center gap-2 rounded-full border border-sky-400/25 bg-sky-500/10 px-4 py-1.5 text-xs font-semibold text-sky-200">
                <CalendarClock className="h-3.5 w-3.5 text-sky-300" />
                <span>
                  {SITE_CONFIG.trialDays} dias grátis sem cartão • Plano único {formattedPrice}/mês
                </span>
              </div>

              <h1 className="font-display text-4xl font-extrabold tracking-[-0.03em] text-white sm:text-5xl lg:text-[4.15rem] lg:leading-[1.06]">
                O sistema feito para psicólogos e psicólogas atenderem{' '}
                <span className="bg-gradient-to-r from-sky-300 via-blue-200 to-indigo-200 bg-clip-text text-transparent">
                  com calma e sigilo.
                </span>
              </h1>

              <p className="mx-auto max-w-2xl text-base sm:text-lg leading-relaxed text-slate-300">
                Agenda, prontuário separado das anotações privadas, financeiro, Receita Saúde e
                personalização da sua clínica — tudo em um só lugar, rápido e seguro.
              </p>

              <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
                <Link
                  to="/cadastro"
                  className="inline-flex h-13 w-full sm:w-auto items-center justify-center gap-2 rounded-2xl bg-white px-7 text-sm sm:text-base font-bold text-slate-950 shadow-[0_14px_40px_-10px_rgba(255,255,255,0.4)] transition-all hover:bg-sky-50 hover:-translate-y-0.5"
                >
                  <span>Testar {SITE_CONFIG.trialDays} dias grátis</span>
                  <ArrowRight className="h-4 w-4 text-blue-700" />
                </Link>
                <a
                  href="#agenda"
                  className="inline-flex h-13 w-full sm:w-auto items-center justify-center gap-2 rounded-2xl border border-white/15 bg-white/[0.04] px-7 text-sm sm:text-base font-semibold text-white backdrop-blur-md transition-colors hover:bg-white/[0.1]"
                >
                  Ver como funciona
                </a>
              </div>
            </div>

            {/* Palco principal do produto + cartões flutuantes com parallax discreto */}
            <div className="relative mt-12 sm:mt-16">
              {/* Cartões flutuantes (desktop, parallax sutil, sem atrapalhar a leitura) */}
              <div
                aria-hidden="true"
                className="pointer-events-none hidden xl:flex items-center gap-2.5 absolute -left-8 top-24 z-20 rounded-2xl border border-white/15 bg-[#0a162e]/90 px-4 py-3 text-xs shadow-2xl backdrop-blur-xl"
                style={{ transform: 'translate3d(0, var(--gp-py-float, 0px), 0)' }}
              >
                <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-sky-500/20 text-sky-300">
                  <EyeOff className="h-4 w-4" />
                </span>
                <div>
                  <p className="font-bold text-white">Modo Privacidade</p>
                  <p className="text-[11px] text-slate-400">Oculta a tela em 1 clique</p>
                </div>
              </div>

              <div
                aria-hidden="true"
                className="pointer-events-none hidden xl:flex items-center gap-2.5 absolute -right-8 top-32 z-20 rounded-2xl border border-emerald-400/25 bg-[#0a162e]/90 px-4 py-3 text-xs shadow-2xl backdrop-blur-xl"
                style={{ transform: 'translate3d(0, calc(var(--gp-py-float, 0px) * 0.7), 0)' }}
              >
                <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-500/20 text-emerald-300">
                  <ShieldCheck className="h-4 w-4" />
                </span>
                <div>
                  <p className="font-bold text-white">Receita Saúde</p>
                  <p className="text-[11px] text-slate-400">Sem pedir senha gov.br</p>
                </div>
              </div>

              <HeroShowcaseCarousel />
            </div>
          </div>
        </section>

        {/* =================================================================== */}
        {/* 3. CENA AGENDA                                                      */}
        {/* =================================================================== */}
        <section
          id="agenda"
          className="scroll-mt-20 border-t border-white/[0.06] py-20 sm:py-28 lg:py-32"
        >
          <div className="mx-auto w-full max-w-6xl px-4 sm:px-6 lg:px-8 space-y-12">
            <SceneReveal className="max-w-2xl space-y-4">
              <p className="text-xs font-bold uppercase tracking-[0.18em] text-sky-400">
                01 — Agenda clínica
              </p>
              <h2 className="font-display text-3xl font-extrabold tracking-[-0.025em] text-white sm:text-4xl lg:text-5xl leading-[1.1]">
                Sua semana inteira organizada em segundos.
              </h2>
              <p className="text-base sm:text-lg text-slate-300 leading-relaxed">
                Sessões recorrentes com prévia de datas, aviso de conflito, confirmação rápida no
                WhatsApp e Modo Privacidade para proteger a tela quando alguém passar por perto.
              </p>
            </SceneReveal>

            <SceneReveal variant="stage" delayMs={80}>
              <AgendaSceneFrame />
            </SceneReveal>
          </div>
        </section>

        {/* =================================================================== */}
        {/* 4. CENA PRONTUÁRIO                                                  */}
        {/* =================================================================== */}
        <section
          id="prontuario"
          className="scroll-mt-20 border-t border-white/[0.06] bg-white/[0.015] py-20 sm:py-28 lg:py-32"
        >
          <div className="mx-auto w-full max-w-6xl px-4 sm:px-6 lg:px-8 space-y-12">
            <SceneReveal className="max-w-2xl space-y-4">
              <p className="text-xs font-bold uppercase tracking-[0.18em] text-indigo-300">
                02 — Prontuário e sigilo
              </p>
              <h2 className="font-display text-3xl font-extrabold tracking-[-0.025em] text-white sm:text-4xl lg:text-5xl leading-[1.1]">
                Evolução oficial de um lado. Notas privadas trancadas do outro.
              </h2>
              <p className="text-base sm:text-lg text-slate-300 leading-relaxed">
                Registre a evolução no padrão CFP nº 001/2009 com gráfico de Humor × Ansiedade e
                mantenha suas anotações pessoais separadas, ocultas por padrão e isoladas por conta.
              </p>
            </SceneReveal>

            <SceneReveal variant="stage" delayMs={80}>
              <ProntuarioSceneFrame />
            </SceneReveal>
          </div>
        </section>

        {/* =================================================================== */}
        {/* 5. CENA FINANCEIRO + RECEITA SAÚDE                                  */}
        {/* =================================================================== */}
        <section
          id="financeiro"
          className="scroll-mt-20 border-t border-white/[0.06] py-20 sm:py-28 lg:py-32"
        >
          <div className="mx-auto w-full max-w-6xl px-4 sm:px-6 lg:px-8 space-y-12">
            <SceneReveal className="max-w-2xl space-y-4">
              <p className="text-xs font-bold uppercase tracking-[0.18em] text-emerald-300">
                03 — Financeiro + Receita Saúde
              </p>
              <h2 className="font-display text-3xl font-extrabold tracking-[-0.025em] text-white sm:text-4xl lg:text-5xl leading-[1.1]">
                Saiba quem pagou, quem deve e gere o Receita Saúde em lote.
              </h2>
              <p className="text-base sm:text-lg text-slate-300 leading-relaxed">
                Comprovante de pagamento na hora, cobrança pelo WhatsApp com sua Chave Pix e arquivo
                CSV pronto para importar no Carnê-Leão Web — sem nunca pedir sua senha gov.br.
              </p>
            </SceneReveal>

            <SceneReveal variant="stage" delayMs={80}>
              <FinanceiroReceitaSceneFrame />
            </SceneReveal>
          </div>
        </section>

        {/* =================================================================== */}
        {/* 6. CENA MIGRAÇÃO FÁCIL & BACKUP AUTOMÁTICO                          */}
        {/* =================================================================== */}
        <section
          id="migracao"
          className="scroll-mt-20 border-t border-white/[0.06] bg-white/[0.015] py-20 sm:py-28 lg:py-32"
        >
          <div className="mx-auto w-full max-w-6xl px-4 sm:px-6 lg:px-8 space-y-12">
            <SceneReveal className="max-w-2xl space-y-4">
              <p className="text-xs font-bold uppercase tracking-[0.18em] text-cyan-300">
                04 — Migração fácil e dados seus
              </p>
              <h2 className="font-display text-3xl font-extrabold tracking-[-0.025em] text-white sm:text-4xl lg:text-5xl leading-[1.1]">
                Traga sua planilha em minutos. Leve seus dados quando quiser.
              </h2>
              <p className="text-base sm:text-lg text-slate-300 leading-relaxed">
                Importe pacientes de CSV ou Excel com identificação automática de colunas e tela de
                conferência. Exporte tudo em Excel e ative o backup semanal automático por e-mail.
              </p>
            </SceneReveal>

            <SceneReveal variant="stage" delayMs={80}>
              <MigracaoBackupSceneFrame />
            </SceneReveal>
          </div>
        </section>

        {/* =================================================================== */}
        {/* 7. CENA PERSONALIZAÇÃO                                              */}
        {/* =================================================================== */}
        <section
          id="personalizacao"
          className="scroll-mt-20 border-t border-white/[0.06] py-20 sm:py-28 lg:py-32"
        >
          <div className="mx-auto w-full max-w-6xl px-4 sm:px-6 lg:px-8 space-y-12">
            <SceneReveal className="max-w-2xl space-y-4">
              <p className="text-xs font-bold uppercase tracking-[0.18em] text-violet-300">
                05 — Personalização
              </p>
              <h2 className="font-display text-3xl font-extrabold tracking-[-0.025em] text-white sm:text-4xl lg:text-5xl leading-[1.1]">
                O sistema com a sua cara, por GimPsique.
              </h2>
              <p className="text-base sm:text-lg text-slate-300 leading-relaxed">
                Adicione seu logo, escolha sua cor, alterne entre tema claro e escuro, defina o
                tamanho da letra e inclua assinatura digitalizada e Chave Pix nos comprovantes e
                documentos em PDF.
              </p>
            </SceneReveal>

            <SceneReveal variant="stage" delayMs={80}>
              <PersonalizacaoSceneFrame />
            </SceneReveal>
          </div>
        </section>

        {/* =================================================================== */}
        {/* 8. PREÇO — PLANO ÚNICO R$ 49,00/MÊS, 14 DIAS GRÁTIS SEM CARTÃO      */}
        {/* =================================================================== */}
        <section
          id="preco"
          className="scroll-mt-20 border-t border-white/[0.06] bg-white/[0.015] py-20 sm:py-28 lg:py-32"
        >
          <div className="mx-auto w-full max-w-5xl px-4 sm:px-6 lg:px-8">
            <SceneReveal className="text-center max-w-2xl mx-auto space-y-4">
              <p className="text-xs font-bold uppercase tracking-[0.18em] text-sky-400">
                Preço simples e transparente
              </p>
              <h2 className="font-display text-3xl font-extrabold tracking-[-0.025em] text-white sm:text-4xl lg:text-5xl">
                Um plano único. Tudo incluído.
              </h2>
              <p className="text-base text-slate-300">
                Sem cobrar por paciente, sem taxa escondida e sem fidelidade.
              </p>
            </SceneReveal>

            <SceneReveal variant="stage" delayMs={80} className="mt-12">
              <div className="relative overflow-hidden rounded-3xl border border-sky-400/30 bg-[#08142b]/95 p-6 sm:p-10 shadow-[0_32px_90px_-20px_rgba(37,99,235,0.35),inset_0_1px_0_rgba(255,255,255,0.12)]">
                <div
                  aria-hidden="true"
                  className="gp-aurora-breathe pointer-events-none absolute -top-24 right-0 h-72 w-72 rounded-full bg-blue-500/25 blur-3xl"
                />

                <div className="relative grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-center">
                  <div className="lg:col-span-5 space-y-5">
                    <div className="inline-flex items-center gap-2 rounded-full border border-emerald-400/30 bg-emerald-500/15 px-3.5 py-1 text-xs font-bold text-emerald-200">
                      <CalendarClock className="h-3.5 w-3.5 text-emerald-300" />
                      <span>
                        <OnceCounter target={SITE_CONFIG.trialDays} /> dias grátis, sem cartão
                      </span>
                    </div>

                    <div>
                      <p className="text-sm font-semibold text-slate-300">{SITE_CONFIG.planName}</p>
                      <div className="mt-1 flex items-baseline gap-2">
                        <span className="font-display text-5xl sm:text-6xl font-extrabold tracking-tight text-white">
                          {formattedPrice}
                        </span>
                        <span className="text-base font-medium text-slate-400">/mês</span>
                      </div>
                      <p className="mt-2 text-xs sm:text-sm text-slate-400">
                        Pix, cartão de crédito ou boleto. Cancele quando quiser, sem multa.
                      </p>
                    </div>

                    <div className="space-y-2.5 pt-1">
                      <Link
                        to="/cadastro"
                        className="flex h-13 w-full items-center justify-center gap-2 rounded-2xl bg-white px-6 text-sm sm:text-base font-bold text-slate-950 shadow-xl transition-all hover:bg-sky-50 hover:-translate-y-0.5"
                      >
                        <span>Começar {SITE_CONFIG.trialDays} dias grátis</span>
                        <ArrowRight className="h-4 w-4 text-blue-700" />
                      </Link>
                      <p className="text-center text-[11px] text-slate-400">
                        Acesso imediato ao criar sua conta. Seus dados são sempre seus.
                      </p>
                    </div>
                  </div>

                  <div className="lg:col-span-7 lg:border-l lg:border-white/[0.08] lg:pl-8">
                    <p className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-4">
                      Tudo o que acompanha sua conta
                    </p>
                    <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      {PLAN_BENEFITS.map((item) => (
                        <li
                          key={item}
                          className="flex items-start gap-2.5 text-xs sm:text-sm text-slate-200"
                        >
                          <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-sky-500/20 text-sky-300">
                            <Check className="h-3 w-3" />
                          </span>
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              </div>
            </SceneReveal>
          </div>
        </section>

        {/* =================================================================== */}
        {/* 9. PERGUNTAS FREQUENTES CURTAS                                      */}
        {/* =================================================================== */}
        <section
          id="faq"
          className="scroll-mt-20 border-t border-white/[0.06] py-20 sm:py-28"
        >
          <div className="mx-auto w-full max-w-4xl px-4 sm:px-6 lg:px-8 space-y-10">
            <SceneReveal className="text-center space-y-3">
              <p className="text-xs font-bold uppercase tracking-[0.18em] text-sky-400">
                Dúvidas rápidas
              </p>
              <h2 className="font-display text-3xl font-extrabold tracking-[-0.025em] text-white sm:text-4xl">
                Perguntas frequentes
              </h2>
            </SceneReveal>

            <div className="space-y-3">
              {FAQ_ITEMS.map((item, idx) => {
                const isOpen = openFaq === idx
                return (
                  <SceneReveal key={item.question} delayMs={idx * 35}>
                    <div className="overflow-hidden rounded-2xl border border-white/[0.09] bg-white/[0.03] backdrop-blur-md">
                      <button
                        type="button"
                        aria-expanded={isOpen}
                        onClick={() => setOpenFaq(isOpen ? null : idx)}
                        className="flex w-full items-center justify-between gap-4 px-5 py-4 sm:px-6 sm:py-5 text-left font-display text-sm sm:text-base font-bold text-white hover:bg-white/[0.04] transition-colors cursor-pointer"
                      >
                        <span>{item.question}</span>
                        <ChevronDown
                          className={cn(
                            'h-5 w-5 shrink-0 text-sky-300 transition-transform duration-200',
                            isOpen && 'rotate-180',
                          )}
                        />
                      </button>
                      {isOpen && (
                        <div className="border-t border-white/[0.07] px-5 pb-5 pt-3.5 sm:px-6 text-xs sm:text-sm leading-relaxed text-slate-300">
                          {item.answer}
                        </div>
                      )}
                    </div>
                  </SceneReveal>
                )
              })}
            </div>
          </div>
        </section>
      </main>

      {/* =================================================================== */}
      {/* RODAPÉ COMPLETO (COM ESPAÇO EXTRA PARA O BOTÃO FLUTUANTE)           */}
      {/* =================================================================== */}
      <footer className="relative z-10 border-t border-white/[0.08] bg-[#030712] pt-14 pb-28 sm:pb-24">
        <div className="mx-auto w-full max-w-6xl px-4 sm:px-6 lg:px-8 space-y-10">
          <div className="grid grid-cols-1 gap-8 md:grid-cols-12">
            <div className="md:col-span-5 space-y-3">
              <GimPsiqueLogo variant="light" size="md" />
              <p className="max-w-sm text-xs sm:text-sm text-slate-400 leading-relaxed">
                Gestão clínica pensada para psicólogos e psicólogas atenderem com organização,
                privacidade e autonomia.
              </p>
            </div>

            <div className="md:col-span-3 space-y-3">
              <p className="text-xs font-bold uppercase tracking-wider text-slate-300">Acesso</p>
              <div className="flex flex-col gap-2 text-sm text-slate-400">
                <Link to="/login" className="hover:text-white transition-colors">
                  Entrar
                </Link>
                <Link to="/cadastro" className="hover:text-white transition-colors">
                  Testar {SITE_CONFIG.trialDays} dias grátis
                </Link>
                <button
                  type="button"
                  onClick={() => setLegalModal('termos')}
                  className="text-left hover:text-white transition-colors cursor-pointer"
                >
                  Termos de Uso
                </button>
                <button
                  type="button"
                  onClick={() => setLegalModal('privacidade')}
                  className="text-left hover:text-white transition-colors cursor-pointer"
                >
                  Política de Privacidade
                </button>
              </div>
            </div>

            <div className="md:col-span-4 space-y-3">
              <p className="text-xs font-bold uppercase tracking-wider text-slate-300">
                Contato e suporte humano
              </p>
              <div className="flex flex-col gap-2.5 text-sm text-slate-400">
                <a
                  href={whatsAppUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 hover:text-emerald-300 transition-colors"
                >
                  <MessageCircle className="h-4 w-4 text-emerald-400 shrink-0" />
                  <span>WhatsApp: {SITE_CONFIG.supportWhatsAppDisplay}</span>
                </a>
                <a
                  href={`mailto:${SITE_CONFIG.supportEmail}`}
                  className="inline-flex items-center gap-2 hover:text-sky-300 transition-colors break-all"
                >
                  <Mail className="h-4 w-4 text-sky-400 shrink-0" />
                  <span>{SITE_CONFIG.supportEmail}</span>
                </a>
              </div>
            </div>
          </div>

          <div className="flex flex-col gap-2 border-t border-white/[0.08] pt-6 text-xs text-slate-500 sm:flex-row sm:items-center sm:justify-between">
            <p>
              © {currentYear} {SITE_CONFIG.brandName}. Todos os direitos reservados.
            </p>
            <p className="inline-flex items-center gap-1.5">
              <Lock className="h-3.5 w-3.5 text-slate-500" />
              Sigilo profissional • LGPD & Resolução CFP nº 001/2009
            </p>
          </div>
        </div>
      </footer>

      {/* =================================================================== */}
      {/* 10. BOTÃO FLUTUANTE DE WHATSAPP (SEM TAPAR CONTEÚDO)                */}
      {/* =================================================================== */}
      <a
        href={whatsAppUrl}
        target="_blank"
        rel="noopener noreferrer"
        aria-label="Falar com o suporte do GimPsique no WhatsApp"
        className="fixed bottom-4 right-4 sm:bottom-6 sm:right-6 z-40 inline-flex items-center gap-2 rounded-full bg-emerald-600 px-4 py-3 sm:px-5 text-xs sm:text-sm font-bold text-white shadow-[0_12px_32px_rgba(5,150,105,0.45)] ring-1 ring-emerald-400/40 transition-all hover:bg-emerald-500 hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-emerald-300"
      >
        <MessageCircle className="h-5 w-5 shrink-0" />
        <span className="hidden sm:inline">WhatsApp</span>
      </a>

      {/* Modal completo para Termos de Uso e Política de Privacidade */}
      <LegalDocumentModal doc={legalModal} onClose={() => setLegalModal(null)} />
    </div>
  )
}
