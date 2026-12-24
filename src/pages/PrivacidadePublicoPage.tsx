import { useEffect } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft, Calendar, Lock, MapPin, ShieldCheck } from 'lucide-react'
import { PoliticaPrivacidadeContent } from '@/components/legal/LegalDocumentsContent'
import {
  PublicSiteFooter,
  PublicSiteHeader,
  PublicTrustCrossLinks,
} from '@/components/public/PublicSiteChrome'
import { SITE_CONFIG } from '@/config/siteConfig'
import { usePageSeo } from '@/lib/seo'

export function PrivacidadePublicoPage() {
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [])

  usePageSeo({
    title: 'Política de Privacidade e Sigilo (LGPD) | GimPsique',
    description:
      'Política de Privacidade do GimPsique: psicólogo controlador e GimPsique operador, lista completa de fornecedores, prazos de guarda e exclusão, cookies e contato LGPD.',
    canonicalPath: '/privacidade',
    robots: 'index, follow',
    ogType: 'article',
    jsonLd: {
      '@context': 'https://schema.org',
      '@type': 'WebPage',
      name: 'Política de Privacidade e Sigilo (LGPD) — GimPsique',
      url: `${SITE_CONFIG.siteUrl}/privacidade`,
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
      <PublicSiteHeader activePath="/privacidade" />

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
          <span className="text-stone-700 font-medium">Política de Privacidade</span>
        </nav>

        <article className="space-y-8">
          <header className="space-y-4">
            <div className="inline-flex items-center gap-2 rounded-full border border-blue-200 bg-[#EFF6FF] px-3.5 py-1 text-xs font-bold text-[#1D4ED8]">
              <Lock className="h-3.5 w-3.5" />
              <span>LGPD & Sigilo Profissional</span>
            </div>
            <h1 className="font-display text-3xl sm:text-4xl font-extrabold tracking-[-0.03em] text-[#132E53] leading-[1.12]">
              Política de Privacidade do {SITE_CONFIG.brandName}
            </h1>
            <p className="text-sm sm:text-base text-stone-600 leading-relaxed max-w-2xl">
              Explicação direta sobre quais dados coletamos, quem opera a plataforma, quais
              fornecedores usamos, por quanto tempo guardamos e como pedir exclusão ou falar sobre
              seus direitos na LGPD.
            </p>
            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 rounded-2xl border border-[#DDD7CC] bg-white px-4 py-3 text-xs text-stone-600">
              <span className="inline-flex items-center gap-1.5 font-semibold text-[#132E53]">
                <Calendar className="h-3.5 w-3.5 text-[#2563EB]" />
                Atualizado em {SITE_CONFIG.legalUpdatedAt}
              </span>
              <span>Versão: {SITE_CONFIG.termsVersion}</span>
              <span className="inline-flex items-center gap-1.5">
                <MapPin className="h-3.5 w-3.5 text-[#2563EB]" />
                Responsável: {SITE_CONFIG.responsibleName} ({SITE_CONFIG.responsibleCity})
              </span>
            </div>
          </header>

          {/* Resumo rápido de papéis e prazos */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="rounded-2xl border border-[#DDD7CC] bg-white p-4 space-y-1">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#2563EB]">
                Dados de pacientes
              </p>
              <p className="text-xs sm:text-sm text-[#132E53] font-semibold">
                Psicólogo(a) é Controlador; GimPsique é Operador
              </p>
            </div>
            <div className="rounded-2xl border border-[#DDD7CC] bg-white p-4 space-y-1">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#2563EB]">
                Prazo de resposta LGPD
              </p>
              <p className="text-xs sm:text-sm text-[#132E53] font-semibold">
                Até 5 dias úteis (limite legal de 15 dias)
              </p>
            </div>
            <div className="rounded-2xl border border-[#DDD7CC] bg-white p-4 space-y-1">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#2563EB]">
                Exclusão sob pedido
              </p>
              <p className="text-xs sm:text-sm text-[#132E53] font-semibold">
                Até 15 dias no banco + ciclo de 14 dias nos backups
              </p>
            </div>
          </div>

          <div className="rounded-3xl border border-[#DDD7CC] bg-white p-6 sm:p-9 shadow-2xs">
            <PoliticaPrivacidadeContent />
          </div>

          <div className="rounded-2xl border border-blue-200/80 bg-[#EFF6FF]/70 p-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <ShieldCheck className="h-5 w-5 shrink-0 text-[#2563EB] mt-0.5" />
              <div className="space-y-0.5">
                <p className="font-display text-sm font-bold text-[#132E53]">
                  Quer ver na prática como protegemos o sistema?
                </p>
                <p className="text-xs sm:text-sm text-stone-600">
                  Leia nossa página de Segurança com explicação simples sobre senhas, 2FA, backups
                  testados e sigilo de prontuário.
                </p>
              </div>
            </div>
            <Link
              to="/seguranca"
              className="inline-flex items-center justify-center rounded-xl bg-[#0F3278] px-4 py-2 text-xs sm:text-sm font-bold text-white hover:bg-[#132E53] transition-colors shrink-0"
            >
              Ver página de Segurança
            </Link>
          </div>
        </article>

        <PublicTrustCrossLinks currentPath="/privacidade" />
      </main>

      <PublicSiteFooter />
    </div>
  )
}
