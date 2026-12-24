import { useEffect } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft, Calendar, FileText, MapPin } from 'lucide-react'
import { TermosDeUsoContent } from '@/components/legal/LegalDocumentsContent'
import {
  PublicSiteFooter,
  PublicSiteHeader,
  PublicTrustCrossLinks,
} from '@/components/public/PublicSiteChrome'
import { SITE_CONFIG } from '@/config/siteConfig'
import { usePageSeo } from '@/lib/seo'

export function TermosPublicoPage() {
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [])

  usePageSeo({
    title: 'Termos de Uso | GimPsique — Sistema para Psicólogos',
    description:
      'Termos de Uso do GimPsique em português simples: responsabilidade clínica, sigilo (LGPD), teste de 14 dias grátis sem cartão, R$ 49/mês sem fidelidade e foro de São Paulo/SP.',
    canonicalPath: '/termos',
    robots: 'index, follow',
    ogType: 'article',
    jsonLd: {
      '@context': 'https://schema.org',
      '@type': 'WebPage',
      name: 'Termos de Uso — GimPsique',
      url: `${SITE_CONFIG.siteUrl}/termos`,
      dateModified: SITE_CONFIG.legalUpdatedIso,
      inLanguage: 'pt-BR',
      isPartOf: {
        '@type': 'WebSite',
        name: SITE_CONFIG.brandName,
        url: `${SITE_CONFIG.siteUrl}/`,
      },
    },
  })

  return (
    <div
      style={{ colorScheme: 'light only' }}
      className="min-h-screen overflow-x-clip bg-[#FAF8F4] text-[#132E53] antialiased selection:bg-[#DBEAFE] selection:text-[#132E53]"
    >
      <PublicSiteHeader activePath="/termos" />

      <main className="mx-auto w-full max-w-4xl px-4 sm:px-6 lg:px-8 py-10 sm:py-14 space-y-10">
        <nav
          aria-label="Navegação estrutural"
          className="flex flex-wrap items-center gap-2 text-xs text-stone-500"
        >
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 font-semibold text-[#2563EB] hover:text-[#1D4ED8] transition-colors"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Página inicial do GimPsique
          </Link>
          <span aria-hidden="true">/</span>
          <span className="text-stone-700 font-medium">Termos de Uso</span>
        </nav>

        <article className="space-y-8">
          <header className="space-y-4">
            <div className="inline-flex items-center gap-2 rounded-full border border-blue-200 bg-[#EFF6FF] px-3.5 py-1 text-xs font-bold text-[#1D4ED8]">
              <FileText className="h-3.5 w-3.5" />
              <span>Documento público</span>
            </div>
            <h1 className="font-display text-3xl sm:text-4xl font-extrabold tracking-[-0.03em] text-[#132E53] leading-[1.12]">
              Termos de Uso do {SITE_CONFIG.brandName}
            </h1>
            <p className="text-sm sm:text-base text-stone-600 leading-relaxed max-w-2xl">
              Regras claras, em português simples, sobre como o sistema funciona, responsabilidades
              do profissional e do {SITE_CONFIG.brandName}, teste grátis, assinatura e cancelamento.
            </p>
            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 rounded-2xl border border-[#DDD7CC] bg-white px-4 py-3 text-xs text-stone-600">
              <span className="inline-flex items-center gap-1.5 font-semibold text-[#132E53]">
                <Calendar className="h-3.5 w-3.5 text-[#2563EB]" />
                Atualizado em {SITE_CONFIG.legalUpdatedAt}
              </span>
              <span>Versão: {SITE_CONFIG.termsVersion}</span>
              <span className="inline-flex items-center gap-1.5">
                <MapPin className="h-3.5 w-3.5 text-[#2563EB]" />
                {SITE_CONFIG.responsibleName} • {SITE_CONFIG.responsibleCity}
              </span>
            </div>
          </header>

          <div className="rounded-3xl border border-[#DDD7CC] bg-white p-6 sm:p-9 shadow-2xs">
            <TermosDeUsoContent />
          </div>
        </article>

        <PublicTrustCrossLinks currentPath="/termos" />
      </main>

      <PublicSiteFooter />
    </div>
  )
}
