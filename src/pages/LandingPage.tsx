import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowRight,
  CalendarClock,
  Check,
  ChevronDown,
  FileSpreadsheet,
  Lock,
  Mail,
  Receipt,
  Send,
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
  PersonalizacaoSceneFrame,
} from '@/components/landing/CinematicProductFrames'
import {
  AntesDepoisComparison,
  CantinhoLudicoSpotlight,
  HeroRotatingHeadline,
  ScrollLinkedClinicalShowcase,
} from '@/components/landing/EditorialFeatureVisuals'
import { SynapseEdge, SynapseNetworkCanvas } from '@/components/landing/SynapseNetworkCanvas'
import { LegalDocumentModal, type LegalDocKind } from '@/components/legal/LegalDocumentModal'
import {
  SITE_CONFIG,
  formatPlanPriceBrl,
  getSupportWhatsAppUrl,
} from '@/config/siteConfig'
import { usePageSeo } from '@/lib/seo'
import { cn } from '@/lib/utils'

const PLAN_ITEMS = [
  'Pacientes ilimitados na sua conta',
  'Agenda clínica + link de agendamento online',
  'Lembrete por e-mail 24h com confirmação em 1 clique',
  'Mensagens prontas de WhatsApp pra você revisar e enviar',
  'Prontuário CFP + anotações privadas separadas',
  'Modo Privacidade real com um clique',
  'Financeiro completo, cobrança gentil e comprovante em PDF',
  'Arquivo CSV em lote do Receita Saúde (sem senha gov.br)',
  'Documentos com IA sempre revisados por você',
  'Cantinho Lúdico (jogos calmos + link pra casa)',
  'Personalização de cores, logo, tema, assinatura e Pix',
  'Importação de pacientes (CSV/Excel) + backup semanal',
] as const

const BIG_METRICS = [
  {
    value: '1 clique',
    label: 'Confirmação de presença',
    detail: 'O paciente confirma presença ou pede remarcação direto pelo link do lembrete.',
  },
  {
    value: '24h',
    label: 'Lembrete por e-mail',
    detail: 'Sai automaticamente um dia antes da sessão; no WhatsApp, o texto já fica pronto pra você enviar.',
  },
  {
    value: '1.000',
    label: 'Recibos por lote CSV',
    detail: 'Arquivo no padrão do Receita Saúde para importar no Carnê-Leão Web sem pedir sua senha gov.br.',
  },
  {
    value: '0',
    label: 'Planilhas perdidas',
    detail: 'Importe sua lista de pacientes (.csv, .xlsx ou .xls) com conferência antes de salvar.',
  },
] as const

const FINANCE_STRIP_ITEMS = [
  {
    icon: Send,
    title: 'Cobrança gentil sem constrangimento',
    text: 'Escolha entre lembrete por e-mail opcional ou mensagem educada já pronta com sua Chave Pix para você conferir e enviar no WhatsApp.',
  },
  {
    icon: Receipt,
    title: 'Receita Saúde em lote, sem senha gov.br',
    text: 'O sistema gera o arquivo CSV oficial dos pagamentos recebidos no mês para você importar direto no Carnê-Leão Web com seu próprio acesso.',
  },
  {
    icon: FileSpreadsheet,
    title: 'Importação fácil e backup semanal',
    text: 'Traga seus pacientes de qualquer planilha com detecção automática de colunas e conferência. Exporte tudo em Excel ou ative o backup por e-mail.',
  },
] as const

const FAQ_ITEMS = [
  {
    question: 'Preciso cadastrar cartão de crédito para testar?',
    answer: `Não. Você cria sua conta e testa o GimPsique completo por ${SITE_CONFIG.trialDays} dias grátis, sem cadastrar cartão.`,
  },
  {
    question: 'Os lembretes são enviados pelo WhatsApp automaticamente?',
    answer:
      'O lembrete automático 24h antes da sessão é enviado por e-mail (com link de confirmação em 1 clique). Para o WhatsApp, o sistema prepara a mensagem pronta e abre o seu WhatsApp com tudo escrito para você apenas conferir e apertar enviar.',
  },
  {
    question: 'O GimPsique pede minha senha do gov.br para o Receita Saúde?',
    answer:
      'Nunca. Geramos o arquivo CSV oficial do mês com os pagamentos recebidos para você importar no Carnê-Leão Web (e-CAC) logado no seu próprio gov.br.',
  },
  {
    question: 'Como funciona a IA nos documentos do paciente?',
    answer:
      'A IA ajuda a escrever documentos do paciente. Você lê, ajusta e só salva se aprovar. Nada é enviado sem a sua revisão.',
  },
  {
    question: 'Os jogos do Cantinho Lúdico expõem dados do paciente no link pra casa?',
    answer:
      'Nunca. O link público do jogo abre sem login, mostra apenas o jogo calmo com logo discreta do GimPsique e nunca exibe nome do paciente, prontuário ou qualquer dado clínico.',
  },
  {
    question: 'Posso cancelar quando quiser e levar meus dados?',
    answer: `Sim, sem multa e sem fidelidade. Após o teste, o plano único custa ${formatPlanPriceBrl(SITE_CONFIG.planPriceBrl)}/mês (Pix, cartão ou boleto) e você pode exportar toda a sua base quando quiser.`,
  },
] as const

export function LandingPage() {
  const [openFaq, setOpenFaq] = useState<number | null>(0)
  const [legalModal, setLegalModal] = useState<LegalDocKind | null>(null)
  const [compactFab, setCompactFab] = useState(false)

  usePageSeo({
    title: 'Sistema para Psicólogos: Agenda, Prontuário e Receita Saúde | GimPsique',
    description:
      'Sistema para psicólogos organizarem agenda clínica, prontuário com sigilo, cobrança gentil e Receita Saúde em lote. R$ 49/mês com 14 dias grátis sem cartão.',
    canonicalPath: '/',
    robots: 'index, follow',
    ogType: 'website',
  })

  const whatsAppUrl = getSupportWhatsAppUrl()
  const formattedPrice = formatPlanPriceBrl(SITE_CONFIG.planPriceBrl)
  const currentYear = new Date().getFullYear()
  const hasSocialLinks = Boolean(
    SITE_CONFIG.socialLinks.instagram.trim() || SITE_CONFIG.socialLinks.facebook.trim(),
  )

  useEffect(() => {
    if (typeof window === 'undefined') return
    let rafId = 0
    const onScroll = () => {
      if (rafId) return
      rafId = window.requestAnimationFrame(() => {
        rafId = 0
        setCompactFab((window.scrollY || 0) > 220)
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
      style={{ colorScheme: 'light only' }}
      className="relative min-h-screen overflow-x-clip bg-[#FAF8F4] text-[#132E53] antialiased selection:bg-[#DBEAFE] selection:text-[#132E53]"
    >
      {/* =================================================================== */}
      {/* TOPO FIXO — LOGO COMPLETA NA POSIÇÃO DE SEMPRE + ENTRAR / TESTAR    */}
      {/* =================================================================== */}
      <header className="sticky top-0 z-40 border-b border-white/10 bg-[#0F3278]">
        <div className="mx-auto flex h-16 sm:h-18 w-full max-w-7xl items-center justify-between gap-2 px-3 sm:px-6 lg:px-8">
          <a href="#inicio" className="shrink-0" aria-label="GimPsique — Sistema para Psicólogos">
            <GimPsiqueLogo variant="light" size="sm" showSubtitle />
          </a>

          <nav
            aria-label="Seções da página"
            className="hidden lg:flex items-center gap-6 text-xs font-semibold text-blue-100"
          >
            <a href="#agenda" className="hover:text-white transition-colors">
              Agenda
            </a>
            <a href="#prontuario" className="hover:text-white transition-colors">
              Prontuário & IA
            </a>
            <a href="#financeiro" className="hover:text-white transition-colors">
              Financeiro
            </a>
            <a href="#cantinho-ludico" className="hover:text-white transition-colors">
              Cantinho Lúdico
            </a>
            <a href="#personalizacao" className="hover:text-white transition-colors">
              Cores
            </a>
            <a href="#preco" className="hover:text-white transition-colors">
              Preço
            </a>
          </nav>

          <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
            <Link
              to="/login"
              className="rounded-xl border border-white/35 bg-transparent px-2.5 py-2 sm:px-4 text-xs sm:text-sm font-semibold text-white transition-colors hover:bg-white/10 whitespace-nowrap"
            >
              Entrar
            </Link>
            <Link
              to="/cadastro"
              className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3 py-2 sm:px-4.5 text-xs sm:text-sm font-bold text-[#0F3278] transition-colors hover:bg-blue-50 whitespace-nowrap"
            >
              <span>Testar grátis</span>
              <ArrowRight className="hidden sm:inline h-3.5 w-3.5" />
            </Link>
          </div>
        </div>
      </header>

      <main className="relative">
        {/* =================================================================== */}
        {/* 1. ABERTURA — AZUL PROFUNDO COM SINAPSES (SÓ NESTA FAIXA DE CIMA)    */}
        {/* =================================================================== */}
        <section id="inicio" className="relative bg-[#040A1C]">
          {/* Rede orgânica de sinapses (pausa fora da tela e respeita reduced-motion) */}
          <div className="pointer-events-none absolute inset-0 z-0 overflow-hidden">
            <SynapseNetworkCanvas />
          </div>

          <div className="relative z-10 mx-auto w-full max-w-6xl px-4 sm:px-6 lg:px-8 pt-14 pb-10 sm:pt-20 sm:pb-12 lg:pt-24 lg:pb-14">
            <div className="mx-auto max-w-4xl text-center space-y-6 sm:space-y-7">
              <div className="inline-flex flex-wrap items-center justify-center gap-2 rounded-full border border-white/15 bg-white/10 px-4 py-1.5 text-xs font-semibold text-blue-100">
                <CalendarClock className="h-3.5 w-3.5 text-[#7DB2FF]" />
                <span>
                  Feito para psicólogos e psicólogas • {SITE_CONFIG.trialDays} dias grátis sem cartão
                </span>
              </div>

              <HeroRotatingHeadline />

              <p className="mx-auto max-w-2xl text-sm sm:text-lg text-slate-300 leading-relaxed">
                Agenda com agendamento online, prontuário seguro, financeiro com Receita Saúde,
                documentos revisados por você e jogos calmos pro paciente — num só lugar, claro e
                sem complicação.
              </p>

              {/* Botões bem distribuídos e limpos sem competir com o movimento */}
              <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-1">
                <Link
                  to="/cadastro"
                  className="inline-flex h-13 w-full sm:w-auto min-w-[230px] items-center justify-center gap-2 rounded-2xl bg-[#2563EB] px-7 text-sm sm:text-base font-bold text-white shadow-sm transition-colors hover:bg-[#1D4ED8]"
                >
                  <span>Testar {SITE_CONFIG.trialDays} dias grátis</span>
                  <ArrowRight className="h-4 w-4" />
                </Link>

                <a
                  href={whatsAppUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex h-13 w-full sm:w-auto min-w-[210px] items-center justify-center gap-2.5 rounded-2xl border border-white/25 bg-white/10 px-6 text-sm sm:text-base font-bold text-white transition-colors hover:border-emerald-300 hover:bg-white/15"
                >
                  <WhatsAppLogo variant="color" className="h-5 w-5 shrink-0" />
                  <span>Falar no WhatsApp</span>
                </a>
              </div>

              <p className="text-xs text-slate-400">
                Sem fidelidade • Plano único de {formattedPrice}/mês depois do teste • Seus dados
                sempre exportáveis
              </p>
            </div>

            {/* Faixa arquitetônica de âncoras — aproveita o espaço sem área morta */}
            <div className="mt-12 sm:mt-14 border-t border-white/10 pt-6">
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6 text-center">
                {[
                  { href: '#agenda', label: 'Agenda & Online' },
                  { href: '#prontuario', label: 'Prontuário & IA' },
                  { href: '#financeiro', label: 'Financeiro & Pix' },
                  { href: '#financeiro', label: 'Receita Saúde' },
                  { href: '#cantinho-ludico', label: 'Cantinho Lúdico' },
                  { href: '#personalizacao', label: 'Sua Identidade' },
                ].map((item) => (
                  <a
                    key={item.label}
                    href={item.href}
                    className="rounded-xl border border-white/12 bg-white/5 px-3 py-2.5 text-xs font-semibold text-blue-100 transition-colors hover:border-[#7DB2FF] hover:text-white"
                  >
                    {item.label}
                  </a>
                ))}
              </div>
            </div>
          </div>

          {/* Borda viva: corte recortado com pulso de luz entre o azul profundo e o claro */}
          <SynapseEdge className="relative z-10" />
        </section>

        {/* =================================================================== */}
        {/* 2A. FORMATO 1: TELA GRANDE DO SISTEMA + TEXTO AO LADO (AGENDA)      */}
        {/* =================================================================== */}
        <section id="agenda" className="scroll-mt-20 bg-white py-16 sm:py-22 border-b border-[#E6E0D6]">
          <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="grid grid-cols-1 gap-10 lg:grid-cols-12 lg:items-center">
              <div className="lg:col-span-5 space-y-5">
                <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#2563EB]">
                  Agenda & Agendamento Online
                </p>
                <h2 className="font-display text-3xl sm:text-4xl font-extrabold tracking-[-0.03em] text-[#132E53] leading-[1.1]">
                  Agenda para psicólogos com agendamento online e confirmação em 1 clique.
                </h2>
                <p className="text-base text-stone-600 leading-relaxed">
                  Agende sessões avulsas ou recorrentes com aviso de conflito e de fora do seu
                  expediente. Compartilhe seu link próprio de agendamento online para pacientes
                  escolherem horários livres — sem nunca expor quem já está agendado.
                </p>

                <ul className="space-y-3 pt-1 text-sm text-[#132E53]">
                  {[
                    'Lembrete automático por e-mail 24h antes da sessão, com link de confirmação em 1 clique.',
                    'Botão de WhatsApp com a mensagem já escrita para você revisar e enviar quando preferir.',
                    'Lista de espera inteligente: abriu uma vaga, o sistema avisa quem combina com o horário.',
                  ].map((line) => (
                    <li key={line} className="flex items-start gap-2.5 leading-relaxed">
                      <span className="mt-1 flex h-4.5 w-4.5 shrink-0 items-center justify-center rounded-full bg-[#EFF6FF] text-[#2563EB]">
                        <Check className="h-3 w-3" />
                      </span>
                      <span>{line}</span>
                    </li>
                  ))}
                </ul>

                <div className="pt-1">
                  <Link
                    to="/agenda-para-psicologos"
                    className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#2563EB] hover:text-[#1D4ED8] transition-colors"
                  >
                    <span>Como organizar a agenda do consultório sem planilha</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
              </div>

              <figure className="lg:col-span-7">
                <AgendaSceneFrame />
                <figcaption className="sr-only">
                  Tela da agenda clínica do GimPsique com sessões da semana, confirmação de presença
                  em 1 clique, agendamento online e lembretes para pacientes.
                </figcaption>
              </figure>
            </div>
          </div>
        </section>

        {/* =================================================================== */}
        {/* 2B. FORMATO 2: NÚMEROS GRANDES EM FAIXA EDITORIAL                   */}
        {/* =================================================================== */}
        <section className="bg-[#F3EFE7] py-14 sm:py-18 border-b border-[#E6E0D6]">
          <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="grid grid-cols-1 gap-8 sm:grid-cols-2 lg:grid-cols-4 lg:divide-x lg:divide-[#DDD6C9]">
              {BIG_METRICS.map((m, idx) => (
                <div key={m.label} className={cn('space-y-2', idx > 0 && 'lg:pl-8')}>
                  <p className="font-display text-4xl sm:text-5xl font-extrabold tracking-[-0.04em] text-[#132E53]">
                    {m.value}
                  </p>
                  <p className="text-sm font-bold text-[#2563EB]">{m.label}</p>
                  <p className="text-xs sm:text-sm text-stone-600 leading-relaxed">{m.detail}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* =================================================================== */}
        {/* 2C. FORMATO 3: LISTA VIVA LIGADA AO ROLAR (PRONTUÁRIO, SIGILO E IA) */}
        {/* =================================================================== */}
        <section
          id="prontuario"
          className="scroll-mt-20 bg-[#FAF8F4] py-16 sm:py-22 border-b border-[#E6E0D6]"
        >
          <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8 space-y-10">
            <div className="max-w-2xl space-y-3">
              <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#2563EB]">
                Prontuário, Privacidade & Documentos com IA
              </p>
              <h2 className="font-display text-3xl sm:text-4xl font-extrabold tracking-[-0.03em] text-[#132E53] leading-[1.1]">
                Prontuário psicológico online com sigilo e Modo Privacidade real.
              </h2>
              <Link
                to="/prontuario-psicologico-online"
                className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#2563EB] hover:text-[#1D4ED8] transition-colors"
              >
                <span>Saiba como funciona o prontuário psicológico online com sigilo</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>

            <figure>
              <ScrollLinkedClinicalShowcase />
              <figcaption className="sr-only">
                Tela do prontuário psicológico do GimPsique mostrando registro de sessão CFP
                separado das anotações privadas, Modo Privacidade real e revisão de documentos com
                apoio de IA.
              </figcaption>
            </figure>
          </div>
        </section>

        {/* =================================================================== */}
        {/* 2D. FORMATO 4: FINANCEIRO + RECEITA SAÚDE + FAIXA HORIZONTAL        */}
        {/* =================================================================== */}
        <section
          id="financeiro"
          className="scroll-mt-20 bg-white py-16 sm:py-22 border-b border-[#E6E0D6]"
        >
          <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8 space-y-10">
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-end">
              <div className="lg:col-span-7 space-y-3">
                <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#2563EB]">
                  Financeiro, Receita Saúde & Importação
                </p>
                <h2 className="font-display text-3xl sm:text-4xl font-extrabold tracking-[-0.03em] text-[#132E53] leading-[1.1]">
                  Controle financeiro do consultório, cobrança gentil e Receita Saúde em lote.
                </h2>
              </div>
              <div className="lg:col-span-5 space-y-2.5">
                <p className="text-sm sm:text-base text-stone-600 leading-relaxed">
                  Veja separado o que já entrou, o que está pendente de sessões realizadas e a
                  previsão do mês — sem misturar faltas não cobradas nem sessões futuras.
                </p>
                <div className="flex flex-wrap gap-x-4 gap-y-1.5 text-xs sm:text-sm font-semibold">
                  <Link
                    to="/receita-saude-psicologos"
                    className="inline-flex items-center gap-1 text-[#2563EB] hover:text-[#1D4ED8] transition-colors"
                  >
                    <span>Guia Receita Saúde CSV</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                  <Link
                    to="/cobranca-pacientes-psicologia"
                    className="inline-flex items-center gap-1 text-[#2563EB] hover:text-[#1D4ED8] transition-colors"
                  >
                    <span>Cobrança gentil sem constrangimento</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
              </div>
            </div>

            <figure>
              <FinanceiroReceitaSceneFrame />
              <figcaption className="sr-only">
                Tela do financeiro e Receita Saúde do GimPsique com recebido no mês, pendente de
                sessões realizadas, previsão futura e exportação em lote CSV para o Carnê-Leão Web.
              </figcaption>
            </figure>

            {/* Faixa horizontal limpa de recursos complementares */}
            <div className="grid grid-cols-1 gap-px overflow-hidden rounded-2xl border border-[#DDD7CC] bg-[#DDD7CC] md:grid-cols-3">
              {FINANCE_STRIP_ITEMS.map(({ icon: Icon, title, text }) => (
                <div key={title} className="bg-[#FAF8F4] p-5 sm:p-6 space-y-2.5">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#DDD7CC] bg-white text-[#2563EB]">
                    <Icon className="h-5 w-5" />
                  </div>
                  <h3 className="font-display text-base font-bold text-[#132E53]">{title}</h3>
                  <p className="text-xs sm:text-sm text-stone-600 leading-relaxed">{text}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* =================================================================== */}
        {/* 2E. FORMATO 5: VITRINE CANTINHO LÚDICO (JOGOS CALMOS + FOCO TEA)    */}
        {/* =================================================================== */}
        <section
          id="cantinho-ludico"
          className="scroll-mt-20 bg-[#F3EFE7] py-16 sm:py-22 border-b border-[#E6E0D6]"
        >
          <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8">
            <CantinhoLudicoSpotlight />
          </div>
        </section>

        {/* =================================================================== */}
        {/* 2F. FORMATO 6: DEMONSTRAÇÃO AO VIVO DE CORES E PERSONALIZAÇÃO       */}
        {/* =================================================================== */}
        <section
          id="personalizacao"
          className="scroll-mt-20 bg-[#FAF8F4] py-16 sm:py-22 border-b border-[#E6E0D6]"
        >
          <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8 space-y-10">
            <div className="max-w-2xl space-y-3">
              <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#2563EB]">
                Personalização ao vivo
              </p>
              <h2 className="font-display text-3xl sm:text-4xl font-extrabold tracking-[-0.03em] text-[#132E53] leading-[1.1]">
                Consultório digital com a sua cara — teste as cores agora.
              </h2>
              <p className="text-sm sm:text-base text-stone-600 leading-relaxed">
                Troque a cor principal, alterne entre tema claro e escuro dentro do sistema, adicione
                seu logo, assinatura digitalizada e Chave Pix nos comprovantes em PDF.
              </p>
            </div>

            <figure>
              <PersonalizacaoSceneFrame />
              <figcaption className="sr-only">
                Demonstração interativa de personalização do GimPsique com troca de cor principal,
                nome da clínica, logo do profissional e prévia de comprovante em PDF.
              </figcaption>
            </figure>
          </div>
        </section>

        {/* =================================================================== */}
        {/* 2G. FORMATO 7: COMPARAÇÃO ANTES × DEPOIS (PLANILHA × GIMPSIQUE)     */}
        {/* =================================================================== */}
        <section className="bg-white py-16 sm:py-22 border-b border-[#E6E0D6]">
          <div className="mx-auto w-full max-w-6xl px-4 sm:px-6 lg:px-8 space-y-8">
            <div className="max-w-2xl space-y-2.5">
              <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#2563EB]">
                Antes e depois
              </p>
              <h2 className="font-display text-3xl sm:text-4xl font-extrabold tracking-[-0.03em] text-[#132E53] leading-[1.1]">
                Da planilha solta ao consultório organizado, sem trabalho repetitivo.
              </h2>
            </div>

            <AntesDepoisComparison />
          </div>
        </section>

        {/* =================================================================== */}
        {/* 2H. FORMATO 8: PERGUNTAS E RESPOSTAS                                */}
        {/* =================================================================== */}
        <section id="faq" className="scroll-mt-20 bg-[#FAF8F4] py-16 sm:py-22 border-b border-[#E6E0D6]">
          <div className="mx-auto w-full max-w-4xl px-4 sm:px-6 lg:px-8 space-y-8">
            <div className="space-y-2">
              <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#2563EB]">
                Perguntas frequentes
              </p>
              <h2 className="font-display text-3xl sm:text-4xl font-extrabold tracking-[-0.03em] text-[#132E53]">
                Dúvidas frequentes sobre o sistema para psicólogos.
              </h2>
            </div>

            <div className="divide-y divide-[#E5DFD5] rounded-3xl border border-[#DDD7CC] bg-white overflow-hidden">
              {FAQ_ITEMS.map((item, idx) => {
                const isOpen = openFaq === idx
                return (
                  <div key={item.question}>
                    <button
                      type="button"
                      aria-expanded={isOpen}
                      onClick={() => setOpenFaq(isOpen ? null : idx)}
                      className="flex w-full items-center justify-between gap-4 px-5 py-4 sm:px-7 sm:py-5 text-left font-display text-sm sm:text-base font-bold text-[#132E53] hover:bg-[#FAF8F4] transition-colors cursor-pointer"
                    >
                      <span>{item.question}</span>
                      <ChevronDown
                        className={cn(
                          'h-5 w-5 shrink-0 text-[#2563EB] transition-transform duration-200',
                          isOpen && 'rotate-180',
                        )}
                      />
                    </button>
                    {isOpen && (
                      <div className="px-5 pb-5 sm:px-7 text-xs sm:text-sm leading-relaxed text-stone-600">
                        {item.answer}
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          </div>
        </section>

        {/* =================================================================== */}
        {/* 4. PREÇO POR ÚLTIMO — BLOCO SÓLIDO ARQUITETÔNICO (SEM DEGRADÊ)      */}
        {/* =================================================================== */}
        <section
          id="preco"
          className="scroll-mt-24 bg-white py-18 pb-24 sm:py-24 border-b border-[#E6E0D6]"
        >
          <div className="mx-auto w-full max-w-5xl px-4 sm:px-6 lg:px-8">
            <div className="rounded-3xl bg-[#132E53] p-6 sm:p-10 lg:p-12 text-white">
              <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-center">
                <div className="lg:col-span-5 space-y-5">
                  <div className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3.5 py-1.5 text-xs font-bold text-blue-100">
                    <CalendarClock className="h-3.5 w-3.5 text-emerald-300" />
                    <span>{SITE_CONFIG.trialDays} dias grátis, sem cartão</span>
                  </div>

                  <div>
                    <p className="text-sm font-semibold text-blue-200">{SITE_CONFIG.planName}</p>
                    <div className="mt-1 flex items-baseline gap-2">
                      <span className="font-display text-5xl sm:text-6xl font-extrabold tracking-tight text-white">
                        {formattedPrice}
                      </span>
                      <span className="text-base font-medium text-blue-200">/mês</span>
                    </div>
                    <p className="mt-2 text-xs sm:text-sm text-blue-100/85 leading-relaxed">
                      Pix, cartão de crédito ou boleto. Cancele quando quiser, sem multa e sem
                      cobrar por paciente extra.
                    </p>
                  </div>

                  <div className="space-y-2.5 pt-1">
                    <Link
                      to="/cadastro"
                      className="flex h-13 w-full items-center justify-center gap-2 rounded-2xl bg-white px-6 text-sm sm:text-base font-extrabold text-[#132E53] transition-colors hover:bg-[#EFF6FF]"
                    >
                      <span>Testar {SITE_CONFIG.trialDays} dias grátis</span>
                      <ArrowRight className="h-4 w-4 text-[#2563EB]" />
                    </Link>

                    <a
                      href={whatsAppUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-white/20 bg-white/5 px-5 text-xs sm:text-sm font-semibold text-white transition-colors hover:bg-white/10"
                    >
                      <WhatsAppLogo className="h-4 w-4 text-emerald-300" />
                      <span>Tirar dúvida no WhatsApp</span>
                    </a>

                    <p className="text-center text-[11px] text-blue-200/75 pt-0.5">
                      Telas acima usam dados ilustrativos. Acesso imediato ao criar sua conta.
                    </p>
                  </div>
                </div>

                <div className="lg:col-span-7 lg:border-l lg:border-white/15 lg:pl-8">
                  <p className="text-xs font-bold uppercase tracking-[0.16em] text-blue-200 mb-4">
                    Tudo incluído desde o primeiro dia
                  </p>
                  <ul className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    {PLAN_ITEMS.map((item) => (
                      <li
                        key={item}
                        className="flex items-start gap-2.5 text-xs sm:text-sm text-blue-50 leading-snug"
                      >
                        <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-white/15 text-emerald-300">
                          <Check className="h-3 w-3" />
                        </span>
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* =================================================================== */}
      {/* 5. RODAPÉ COMPLETO (LOGO, CONTATO@GIMPSIQUE.COM.BR, WHATSAPP, LEGAL)*/}
      {/* =================================================================== */}
      <footer className="bg-[#FAF8F4] pt-14 pb-32 sm:pb-24">
        <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8 space-y-10">
          <div className="grid grid-cols-1 gap-8 md:grid-cols-12">
            <div className="md:col-span-4 space-y-3">
              <GimPsiqueLogo size="md" showSubtitle />
              <p className="max-w-sm text-xs sm:text-sm text-stone-600 leading-relaxed">
                Gestão clínica pensada para psicólogos e psicólogas atenderem com organização,
                sigilo e autonomia.
              </p>

              {hasSocialLinks && (
                <div className="flex items-center gap-2.5 pt-1">
                  {SITE_CONFIG.socialLinks.instagram.trim() && (
                    <a
                      href={SITE_CONFIG.socialLinks.instagram}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label="Instagram oficial do GimPsique"
                      className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-[#DDD7CC] bg-white text-stone-600 transition-colors hover:border-pink-300 hover:text-pink-600"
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
                      className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-[#DDD7CC] bg-white text-stone-600 transition-colors hover:border-blue-300 hover:text-[#2563EB]"
                    >
                      <FacebookLogo className="h-4 w-4" />
                    </a>
                  )}
                </div>
              )}
            </div>

            <div className="md:col-span-3 space-y-3">
              <p className="text-xs font-bold uppercase tracking-wider text-[#132E53]">
                Guias práticos
              </p>
              <div className="flex flex-col gap-2 text-sm text-stone-600">
                <Link
                  to="/agenda-para-psicologos"
                  className="hover:text-[#2563EB] transition-colors"
                >
                  Agenda sem planilha
                </Link>
                <Link
                  to="/receita-saude-psicologos"
                  className="hover:text-[#2563EB] transition-colors"
                >
                  Receita Saúde em lote
                </Link>
                <Link
                  to="/prontuario-psicologico-online"
                  className="hover:text-[#2563EB] transition-colors"
                >
                  Prontuário com sigilo
                </Link>
                <Link
                  to="/cobranca-pacientes-psicologia"
                  className="hover:text-[#2563EB] transition-colors"
                >
                  Cobrança sem constrangimento
                </Link>
              </div>
            </div>

            <div className="md:col-span-2 space-y-3">
              <p className="text-xs font-bold uppercase tracking-wider text-[#132E53]">Acesso</p>
              <div className="flex flex-col gap-2 text-sm text-stone-600">
                <Link to="/login" className="hover:text-[#2563EB] transition-colors">
                  Entrar
                </Link>
                <Link to="/cadastro" className="hover:text-[#2563EB] transition-colors">
                  Testar {SITE_CONFIG.trialDays} dias grátis
                </Link>
                <button
                  type="button"
                  onClick={() => setLegalModal('termos')}
                  className="text-left hover:text-[#2563EB] transition-colors cursor-pointer"
                >
                  Termos de Uso
                </button>
                <button
                  type="button"
                  onClick={() => setLegalModal('privacidade')}
                  className="text-left hover:text-[#2563EB] transition-colors cursor-pointer"
                >
                  Política de Privacidade
                </button>
              </div>
            </div>

            <div className="md:col-span-3 space-y-3">
              <p className="text-xs font-bold uppercase tracking-wider text-[#132E53]">
                Contato e suporte humano
              </p>
              <div className="flex flex-col gap-2.5 text-sm text-stone-600">
                <a
                  href={whatsAppUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2.5 font-medium text-[#132E53] hover:text-emerald-700 transition-colors"
                >
                  <WhatsAppLogo variant="color" className="h-5 w-5 shrink-0" />
                  <span>{SITE_CONFIG.supportWhatsAppDisplay} (WhatsApp)</span>
                </a>
                <a
                  href={`mailto:${SITE_CONFIG.supportEmail}`}
                  className="inline-flex items-center gap-2.5 font-medium text-[#132E53] hover:text-[#2563EB] transition-colors break-all"
                >
                  <Mail className="h-4.5 w-4.5 text-[#2563EB] shrink-0" />
                  <span>{SITE_CONFIG.supportEmail}</span>
                </a>
              </div>
            </div>
          </div>

          <div className="flex flex-col gap-2 border-t border-[#E6E0D6] pt-6 pr-12 sm:pr-0 text-xs text-stone-500 sm:flex-row sm:items-center sm:justify-between">
            <p>
              © {currentYear} {SITE_CONFIG.brandName} •{' '}
              <a
                href={SITE_CONFIG.siteUrl}
                className="font-medium text-stone-700 hover:text-[#2563EB] transition-colors"
              >
                {SITE_CONFIG.siteDomain}
              </a>
              . Todos os direitos reservados.
            </p>
            <p className="inline-flex items-center gap-1.5">
              <Lock className="h-3.5 w-3.5 text-stone-400" />
              Sigilo profissional • LGPD & Resolução CFP nº 001/2009
            </p>
          </div>
        </div>
      </footer>

      {/* =================================================================== */}
      {/* WHATSAPP FLUTUANTE COM LOGO OFICIAL (COMPACTO, SEM COBRIR CONTEÚDO) */}
      {/* =================================================================== */}
      {!legalModal && (
        <a
          href={whatsAppUrl}
          target="_blank"
          rel="noopener noreferrer"
          aria-label="Falar com o suporte do GimPsique no WhatsApp"
          className={cn(
            'fixed bottom-[max(0.75rem,env(safe-area-inset-bottom))] right-2 sm:bottom-5 sm:right-5 z-20 inline-flex items-center justify-center gap-2 rounded-full bg-[#25D366] text-white shadow-md shadow-[#25D366]/20 ring-2 ring-white/95 transition-all duration-200 hover:bg-[#1ebe5d] hover:opacity-100 hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-emerald-300',
            compactFab
              ? 'h-8 w-8 p-0 opacity-75 sm:h-11 sm:w-11 sm:opacity-95'
              : 'h-9 w-9 p-0 opacity-90 sm:h-11 sm:w-auto sm:px-4 sm:opacity-100',
          )}
        >
          <WhatsAppLogo className="h-4 w-4 sm:h-5 sm:w-5 text-white" />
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
      <LegalDocumentModal
        doc={legalModal}
        onClose={() => setLegalModal(null)}
        onSwitchDoc={(doc) => setLegalModal(doc)}
      />
    </div>
  )
}
