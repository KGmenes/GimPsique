import { useState } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CalendarClock,
  Check,
  ChevronDown,
} from 'lucide-react'
import { WhatsAppLogo } from '@/components/brand/SocialIcons'
import { PublicSiteFooter, PublicSiteHeader } from '@/components/public/PublicSiteChrome'
import {
  SITE_CONFIG,
  formatPlanPriceBrl,
  getSupportWhatsAppUrl,
} from '@/config/siteConfig'
import { SEO_GUIDES, SEO_GUIDES_LIST, type SeoGuideSlug } from '@/data/seoGuides'
import { usePageSeo } from '@/lib/seo'
import { cn } from '@/lib/utils'

interface GuiaPublicoPageProps {
  slug: SeoGuideSlug
}

export function GuiaPublicoPage({ slug }: GuiaPublicoPageProps) {
  const guide = SEO_GUIDES[slug]
  const otherGuides = SEO_GUIDES_LIST.filter((item) => item.slug !== slug)
  const [openFaq, setOpenFaq] = useState<number | null>(0)

  const formattedPrice = formatPlanPriceBrl(SITE_CONFIG.planPriceBrl)
  const whatsAppMessage = `Olá! Estava lendo sobre "${guide.shortTitle}" no GimPsique e gostaria de tirar uma dúvida.`
  const whatsAppUrl = getSupportWhatsAppUrl(whatsAppMessage)

  usePageSeo({
    title: guide.metaTitle,
    description: guide.metaDescription,
    canonicalPath: `/${guide.slug}`,
    robots: 'index, follow',
    ogType: 'article',
    jsonLd: {
      '@context': 'https://schema.org',
      '@type': 'WebPage',
      name: guide.h1,
      description: guide.metaDescription,
      url: `${SITE_CONFIG.siteUrl}/${guide.slug}`,
      inLanguage: 'pt-BR',
      isPartOf: {
        '@type': 'WebSite',
        name: SITE_CONFIG.brandName,
        url: `${SITE_CONFIG.siteUrl}/`,
      },
      mainEntity: {
        '@type': 'SoftwareApplication',
        name: SITE_CONFIG.brandName,
        applicationCategory: 'BusinessApplication',
        operatingSystem: 'Web',
        url: `${SITE_CONFIG.siteUrl}/`,
        offers: {
          '@type': 'Offer',
          price: String(SITE_CONFIG.planPriceBrl.toFixed(2)),
          priceCurrency: 'BRL',
          description: `Plano único mensal de ${formattedPrice}/mês com ${SITE_CONFIG.trialDays} dias grátis sem cartão.`,
        },
      },
    },
  })

  return (
    <div
      style={{ colorScheme: 'light only' }}
      className="min-h-screen overflow-x-clip bg-[#FAF8F4] text-[#132E53] antialiased selection:bg-[#DBEAFE] selection:text-[#132E53]"
    >
      {/* Topo fixo com logo completa e acesso rápido */}
      <PublicSiteHeader />

      <main className="mx-auto w-full max-w-4xl px-4 sm:px-6 lg:px-8 py-10 sm:py-14 space-y-12">
        {/* Navegação de retorno */}
        <nav aria-label="Navegação estrutural" className="flex flex-wrap items-center gap-2 text-xs text-stone-500">
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 font-semibold text-[#2563EB] hover:text-[#1D4ED8] transition-colors"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Página inicial do GimPsique
          </Link>
          <span aria-hidden="true">/</span>
          <span className="text-stone-700 font-medium">{guide.shortTitle}</span>
        </nav>

        {/* Abertura editorial clara — 1 único H1 + resposta direta */}
        <article className="space-y-10">
          <header className="space-y-4">
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#2563EB]">
              {guide.eyebrow}
            </p>
            <h1 className="font-display text-3xl sm:text-4xl lg:text-[2.65rem] font-extrabold tracking-[-0.03em] text-[#132E53] leading-[1.12]">
              {guide.h1}
            </h1>
            <div className="rounded-2xl border border-[#DDD7CC] bg-white p-5 sm:p-6">
              <p className="text-xs font-bold uppercase tracking-wider text-[#2563EB] mb-2">
                Resposta direta
              </p>
              <p className="text-sm sm:text-base text-[#132E53] leading-relaxed">
                {guide.directAnswer}
              </p>
            </div>
          </header>

          {/* Problemas reais do consultório */}
          <section className="space-y-4">
            <h2 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-[#132E53]">
              {guide.painPointsTitle}
            </h2>
            <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {guide.painPoints.map((point) => (
                <li
                  key={point}
                  className="rounded-2xl border border-[#E6E0D6] bg-white p-4 text-sm text-stone-700 leading-relaxed"
                >
                  {point}
                </li>
              ))}
            </ul>
          </section>

          {/* Como o GimPsique resolve */}
          <section className="space-y-5">
            <h2 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-[#132E53]">
              {guide.howItSolvesTitle}
            </h2>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {guide.howItSolves.map((item) => (
                <div
                  key={item.title}
                  className="rounded-2xl border border-[#DDD7CC] bg-white p-5 space-y-2"
                >
                  <div className="flex items-start gap-2.5">
                    <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#EFF6FF] text-[#2563EB]">
                      <Check className="h-3.5 w-3.5" />
                    </span>
                    <h3 className="font-display text-base font-bold text-[#132E53] leading-snug">
                      {item.title}
                    </h3>
                  </div>
                  <p className="text-sm text-stone-600 leading-relaxed pl-7">{item.text}</p>
                </div>
              ))}
            </div>

            <div className="pt-1">
              <Link
                to={guide.landingSectionHref}
                className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#2563EB] hover:text-[#1D4ED8] transition-colors"
              >
                <span>{guide.landingSectionLabel}</span>
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          </section>

          {/* Passo a passo prático */}
          <section className="rounded-3xl border border-[#DDD7CC] bg-white p-6 sm:p-8 space-y-4">
            <h2 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-[#132E53]">
              {guide.practicalStepsTitle}
            </h2>
            <ol className="space-y-3">
              {guide.practicalSteps.map((step, index) => (
                <li key={step} className="flex items-start gap-3 text-sm sm:text-base text-stone-700 leading-relaxed">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#132E53] text-xs font-bold text-white mt-0.5">
                    {index + 1}
                  </span>
                  <span>{step}</span>
                </li>
              ))}
            </ol>
          </section>

          {/* Perguntas rápidas */}
          <section className="space-y-4">
            <h2 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-[#132E53]">
              Perguntas comuns
            </h2>
            <div className="divide-y divide-[#E5DFD5] rounded-2xl border border-[#DDD7CC] bg-white overflow-hidden">
              {guide.faq.map((item, idx) => {
                const isOpen = openFaq === idx
                return (
                  <div key={item.question}>
                    <button
                      type="button"
                      aria-expanded={isOpen}
                      onClick={() => setOpenFaq(isOpen ? null : idx)}
                      className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left font-display text-sm sm:text-base font-bold text-[#132E53] hover:bg-[#FAF8F4] transition-colors cursor-pointer"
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
                      <div className="px-5 pb-4 text-sm leading-relaxed text-stone-600">
                        {item.answer}
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          </section>
        </article>

        {/* Outros guias relacionados (ligação interna entre as 4 páginas e a home) */}
        <section className="space-y-4 border-t border-[#E6E0D6] pt-10">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.16em] text-[#2563EB]">
            <BookOpen className="h-4 w-4" />
            <span>Continue lendo</span>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            {otherGuides.map((item) => (
              <Link
                key={item.slug}
                to={`/${item.slug}`}
                className="group rounded-2xl border border-[#DDD7CC] bg-white p-4 space-y-2 transition-colors hover:border-[#2563EB]"
              >
                <p className="text-[11px] font-bold uppercase tracking-wider text-stone-500">
                  {item.eyebrow}
                </p>
                <p className="font-display text-sm font-bold text-[#132E53] group-hover:text-[#2563EB] transition-colors leading-snug">
                  {item.shortTitle}
                </p>
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#2563EB]">
                  Ler guia <ArrowRight className="h-3.5 w-3.5" />
                </span>
              </Link>
            ))}
          </div>
        </section>

        {/* Preço só no fim da página */}
        <section className="rounded-3xl bg-[#132E53] p-6 sm:p-9 text-white space-y-5">
          <div className="flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-2 max-w-xl">
              <div className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3.5 py-1 text-xs font-bold text-blue-100">
                <CalendarClock className="h-3.5 w-3.5 text-emerald-300" />
                <span>{SITE_CONFIG.trialDays} dias grátis, sem cartão</span>
              </div>
              <h2 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-white">
                Teste o GimPsique completo no seu consultório
              </h2>
              <p className="text-sm text-blue-100/90 leading-relaxed">
                Depois dos {SITE_CONFIG.trialDays} dias grátis, plano único de{' '}
                <strong>{formattedPrice}/mês</strong> com pacientes ilimitados, agenda, prontuário,
                cobrança gentil e Receita Saúde. Cancele quando quiser, sem multa.
              </p>
            </div>

            <div className="flex flex-col gap-2.5 sm:min-w-[230px] shrink-0">
              <Link
                to="/cadastro"
                className="flex h-12 items-center justify-center gap-2 rounded-2xl bg-white px-5 text-sm font-extrabold text-[#132E53] transition-colors hover:bg-[#EFF6FF]"
              >
                <span>Testar {SITE_CONFIG.trialDays} dias grátis</span>
                <ArrowRight className="h-4 w-4 text-[#2563EB]" />
              </Link>
              <a
                href={whatsAppUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="flex h-11 items-center justify-center gap-2 rounded-xl border border-white/20 bg-white/5 px-4 text-xs sm:text-sm font-semibold text-white transition-colors hover:bg-white/10"
              >
                <WhatsAppLogo className="h-4 w-4 text-emerald-300" />
                <span>Tirar dúvida no WhatsApp</span>
              </a>
            </div>
          </div>
        </section>
      </main>

      {/* Rodapé completo com logo completa, responsável, cidade e links diretos */}
      <PublicSiteFooter whatsAppMessage={whatsAppMessage} />
    </div>
  )
}
