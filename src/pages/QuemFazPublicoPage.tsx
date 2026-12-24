import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowLeft,
  ArrowRight,
  CalendarClock,
  Check,
  HeartHandshake,
  Mail,
  MapPin,
  ShieldCheck,
  UserRound,
} from 'lucide-react'
import { WhatsAppLogo } from '@/components/brand/SocialIcons'
import {
  PublicSiteFooter,
  PublicSiteHeader,
  PublicTrustCrossLinks,
} from '@/components/public/PublicSiteChrome'
import {
  SITE_CONFIG,
  formatPlanPriceBrl,
  getSupportWhatsAppUrl,
} from '@/config/siteConfig'
import { usePageSeo } from '@/lib/seo'

const PRICE_HIGHLIGHTS = [
  'R$ 49,00 por mês por acesso ativo — plano único com tudo liberado',
  '14 dias grátis para testar sem cadastrar cartão de crédito',
  'Pagamento pelo Asaas via Pix, cartão de crédito ou boleto',
  'Sem fidelidade e sem multa: cancele quando quiser',
  'Exportação completa dos seus dados (Excel e JSON) a qualquer momento',
  'Em clínicas com vários psicólogos, 1 acesso de secretária gratuito por clínica',
] as const

export function QuemFazPublicoPage() {
  const [photoFailed, setPhotoFailed] = useState(false)

  useEffect(() => {
    window.scrollTo(0, 0)
  }, [])

  const formattedPrice = formatPlanPriceBrl(SITE_CONFIG.planPriceBrl)
  const whatsAppUrl = getSupportWhatsAppUrl(
    'Olá, Kevin! Vi a página Quem faz no GimPsique e gostaria de conversar.',
  )
  const showFounderPhoto = Boolean(SITE_CONFIG.founderPhotoUrl.trim()) && !photoFailed

  usePageSeo({
    title: 'Quem faz o GimPsique | Kevin Gimenes — São Paulo, SP',
    description:
      'Conheça quem criou e mantém o GimPsique em São Paulo: Kevin Gimenes. Suporte humano direto no WhatsApp e e-mail, plano único de R$ 49/mês com 14 dias grátis sem cartão.',
    canonicalPath: '/quem-faz',
    robots: 'index, follow',
    ogType: 'article',
    jsonLd: {
      '@context': 'https://schema.org',
      '@type': 'AboutPage',
      name: 'Quem faz o GimPsique',
      url: `${SITE_CONFIG.siteUrl}/quem-faz`,
      inLanguage: 'pt-BR',
      mainEntity: {
        '@type': 'Person',
        name: SITE_CONFIG.responsibleName,
        homeLocation: {
          '@type': 'Place',
          name: SITE_CONFIG.responsibleCity,
        },
        email: `mailto:${SITE_CONFIG.supportEmail}`,
        url: `${SITE_CONFIG.siteUrl}/quem-faz`,
      },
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
      <PublicSiteHeader activePath="/quem-faz" />

      <main className="mx-auto w-full max-w-4xl px-4 sm:px-6 lg:px-8 py-10 sm:py-14 space-y-12">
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
          <span className="text-stone-700 font-medium">Quem faz</span>
        </nav>

        {/* Apresentação do criador */}
        <article className="space-y-10">
          <header className="rounded-3xl border border-[#DDD7CC] bg-white p-6 sm:p-9 shadow-2xs">
            <div className="flex flex-col gap-6 sm:flex-row sm:items-center">
              {/* Espaço da foto do fundador */}
              <div className="shrink-0 flex flex-col items-center sm:items-start gap-2">
                {showFounderPhoto ? (
                  <img
                    src={SITE_CONFIG.founderPhotoUrl}
                    alt={`${SITE_CONFIG.responsibleName}, criador do GimPsique em ${SITE_CONFIG.responsibleCity}`}
                    onError={() => setPhotoFailed(true)}
                    className="h-32 w-32 sm:h-36 sm:w-36 rounded-3xl object-cover border-2 border-[#0F3278]/15 shadow-sm"
                  />
                ) : (
                  <div
                    role="img"
                    aria-label={`${SITE_CONFIG.responsibleName}, criador do GimPsique em ${SITE_CONFIG.responsibleCity}`}
                    className="relative flex h-32 w-32 sm:h-36 sm:w-36 flex-col items-center justify-center rounded-3xl bg-[#0F3278] text-white shadow-sm ring-4 ring-[#EFF6FF]"
                  >
                    <UserRound className="h-7 w-7 text-blue-200/80 mb-1" />
                    <span className="font-display text-2xl font-extrabold tracking-tight">KG</span>
                    <span className="mt-1 text-[10px] font-semibold uppercase tracking-wider text-blue-200">
                      São Paulo, SP
                    </span>
                  </div>
                )}
              </div>

              <div className="space-y-3 min-w-0">
                <div className="inline-flex items-center gap-1.5 rounded-full border border-blue-200 bg-[#EFF6FF] px-3 py-1 text-xs font-bold text-[#1D4ED8]">
                  <MapPin className="h-3.5 w-3.5" />
                  <span>{SITE_CONFIG.responsibleCity}</span>
                </div>
                <h1 className="font-display text-3xl sm:text-4xl font-extrabold tracking-[-0.03em] text-[#132E53] leading-[1.12]">
                  Oi, eu sou o {SITE_CONFIG.responsibleName}
                </h1>
                <p className="text-sm sm:text-base text-stone-600 leading-relaxed">
                  Sou o criador e responsável pelo <strong>{SITE_CONFIG.brandName}</strong>, feito
                  em <strong>{SITE_CONFIG.responsibleCity}</strong>. Quando você manda uma dúvida ou
                  sugestão no WhatsApp ou por e-mail, é comigo mesmo que você conversa.
                </p>
              </div>
            </div>
          </header>

          {/* Por que o GimPsique nasceu */}
          <section className="space-y-4">
            <h2 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-[#132E53]">
              Por que criei o {SITE_CONFIG.brandName}
            </h2>
            <div className="rounded-3xl border border-[#DDD7CC] bg-white p-6 sm:p-8 space-y-4 text-sm sm:text-base text-stone-700 leading-relaxed">
              <p>
                Acompanhar de perto a rotina de quem atende em consultório deixa uma coisa muito
                clara: sobra tempo de menos e burocracia demais. Entre um atendimento e outro, o
                profissional acaba dividido entre planilha financeira, agenda no papel ou no
                celular, anotações soltas, lembrete digitado na mão e o peso de ter que cobrar quem
                esqueceu de pagar.
              </p>
              <p>
                Criei o <strong>{SITE_CONFIG.brandName}</strong> para juntar essa rotina inteira em
                um único lugar calmo, direto e acessível: agenda com confirmação de presença em 1
                clique, prontuário separado das anotações privadas, cobrança gentil pronta para
                enviar, arquivo em lote do Receita Saúde (sem nunca pedir senha do gov.br) e até o
                Cantinho Lúdico para quem atende crianças e adolescentes.
              </p>
              <p>
                A ideia nunca foi encher a tela de botões complicados ou fazer promessas vazias — e
                sim construir uma ferramenta séria, com sigilo de verdade, preço justo e suporte
                próximo para evoluir junto com quem usa no dia a dia.
              </p>
            </div>
          </section>

          {/* Contato direto */}
          <section className="space-y-4">
            <h2 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-[#132E53]">
              Fale direto comigo
            </h2>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <a
                href={whatsAppUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="group rounded-2xl border border-[#DDD7CC] bg-white p-5 flex items-start gap-3.5 hover:border-emerald-400 transition-colors"
              >
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-50">
                  <WhatsAppLogo variant="color" className="h-6 w-6" />
                </span>
                <div className="space-y-1 min-w-0">
                  <p className="font-display text-sm font-bold text-[#132E53] group-hover:text-emerald-700 transition-colors">
                    WhatsApp direto
                  </p>
                  <p className="text-sm font-semibold text-stone-800">
                    {SITE_CONFIG.supportWhatsAppDisplay}
                  </p>
                  <p className="text-xs text-stone-500">
                    Atendimento humano em horário comercial (segunda a sexta).
                  </p>
                </div>
              </a>

              <a
                href={`mailto:${SITE_CONFIG.supportEmail}`}
                className="group rounded-2xl border border-[#DDD7CC] bg-white p-5 flex items-start gap-3.5 hover:border-[#2563EB] transition-colors"
              >
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#EFF6FF] text-[#2563EB]">
                  <Mail className="h-5 w-5" />
                </span>
                <div className="space-y-1 min-w-0">
                  <p className="font-display text-sm font-bold text-[#132E53] group-hover:text-[#2563EB] transition-colors">
                    E-mail oficial
                  </p>
                  <p className="text-sm font-semibold text-stone-800 break-all">
                    {SITE_CONFIG.supportEmail}
                  </p>
                  <p className="text-xs text-stone-500">
                    Para dúvidas gerais, suporte, privacidade ou solicitações da LGPD.
                  </p>
                </div>
              </a>
            </div>

            <div className="rounded-2xl border border-[#E6E0D6] bg-white/80 p-4 flex items-start gap-3 text-xs sm:text-sm text-stone-600">
              <HeartHandshake className="h-5 w-5 shrink-0 text-[#2563EB] mt-0.5" />
              <p>
                <strong>Transparência:</strong> o {SITE_CONFIG.brandName} é mantido de forma
                independente por {SITE_CONFIG.responsibleName} em {SITE_CONFIG.responsibleCity}.
                Não publicamos depoimentos inventados nem números artificiais — você pode testar
                tudo na prática antes de decidir se faz sentido para o seu consultório.
              </p>
            </div>
          </section>

          {/* Preço claro e honesto */}
          <section className="rounded-3xl bg-[#132E53] p-6 sm:p-9 text-white space-y-6">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between border-b border-white/15 pb-6">
              <div className="space-y-2">
                <div className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3.5 py-1 text-xs font-bold text-blue-100">
                  <CalendarClock className="h-3.5 w-3.5 text-emerald-300" />
                  <span>{SITE_CONFIG.trialDays} dias grátis, sem cartão</span>
                </div>
                <h2 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-white">
                  Preço único, sem surpresa
                </h2>
              </div>

              <div className="sm:text-right">
                <p className="font-display text-3xl sm:text-4xl font-extrabold text-white">
                  {formattedPrice}
                  <span className="text-base font-semibold text-blue-200">/mês por acesso</span>
                </p>
                <p className="text-xs text-blue-200 mt-0.5">
                  Pix, cartão de crédito ou boleto • Sem fidelidade
                </p>
              </div>
            </div>

            <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 text-sm text-blue-50">
              {PRICE_HIGHLIGHTS.map((item) => (
                <li key={item} className="flex items-start gap-2.5">
                  <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-white/15 text-emerald-300">
                    <Check className="h-3.5 w-3.5" />
                  </span>
                  <span>{item}</span>
                </li>
              ))}
            </ul>

            <div className="flex flex-col sm:flex-row gap-3 pt-1">
              <Link
                to="/cadastro"
                className="inline-flex h-12 items-center justify-center gap-2 rounded-2xl bg-white px-6 text-sm font-extrabold text-[#132E53] hover:bg-[#EFF6FF] transition-colors"
              >
                <span>Testar {SITE_CONFIG.trialDays} dias grátis</span>
                <ArrowRight className="h-4 w-4 text-[#2563EB]" />
              </Link>
              <Link
                to="/seguranca"
                className="inline-flex h-12 items-center justify-center gap-2 rounded-2xl border border-white/25 bg-white/5 px-5 text-sm font-semibold text-white hover:bg-white/10 transition-colors"
              >
                <ShieldCheck className="h-4 w-4 text-blue-200" />
                <span>Ver como protegemos seus dados</span>
              </Link>
            </div>
          </section>
        </article>

        <PublicTrustCrossLinks currentPath="/quem-faz" />
      </main>

      <PublicSiteFooter />
    </div>
  )
}
