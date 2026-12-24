import { Link } from 'react-router-dom'
import { ArrowRight, Lock, Mail, MapPin, ShieldCheck } from 'lucide-react'
import { GimPsiqueLogo } from '@/components/brand/GimPsiqueLogo'
import {
  FacebookLogo,
  InstagramLogo,
  WhatsAppLogo,
} from '@/components/brand/SocialIcons'
import { SITE_CONFIG, getSupportWhatsAppUrl } from '@/config/siteConfig'
import { SEO_GUIDES_LIST } from '@/data/seoGuides'
import { cn } from '@/lib/utils'

export const PUBLIC_TRUST_LINKS = [
  { to: '/seguranca', label: 'Segurança' },
  { to: '/quem-faz', label: 'Quem faz' },
  { to: '/termos', label: 'Termos de Uso' },
  { to: '/privacidade', label: 'Política de Privacidade' },
] as const

export function PublicSiteHeader({ activePath }: { activePath?: string }) {
  return (
    <header className="sticky top-0 z-40 border-b border-white/10 bg-[#0F3278]">
      <div className="mx-auto flex h-16 sm:h-18 w-full max-w-6xl items-center justify-between gap-2 px-3 sm:px-6 lg:px-8">
        <Link to="/" className="shrink-0" aria-label="GimPsique — Sistema para Psicólogos">
          <GimPsiqueLogo variant="light" size="sm" showSubtitle />
        </Link>

        <nav
          aria-label="Navegação institucional"
          className="hidden md:flex items-center gap-5 text-xs font-semibold text-blue-100/90"
        >
          <Link
            to="/seguranca"
            className={cn(
              'transition-colors hover:text-white',
              activePath === '/seguranca' && 'text-white underline underline-offset-4',
            )}
          >
            Segurança
          </Link>
          <Link
            to="/quem-faz"
            className={cn(
              'transition-colors hover:text-white',
              activePath === '/quem-faz' && 'text-white underline underline-offset-4',
            )}
          >
            Quem faz
          </Link>
          <Link
            to="/privacidade"
            className={cn(
              'transition-colors hover:text-white',
              activePath === '/privacidade' && 'text-white underline underline-offset-4',
            )}
          >
            Privacidade
          </Link>
          <Link
            to="/termos"
            className={cn(
              'transition-colors hover:text-white',
              activePath === '/termos' && 'text-white underline underline-offset-4',
            )}
          >
            Termos
          </Link>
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
  )
}

export function PublicTrustCrossLinks({ currentPath }: { currentPath: string }) {
  return (
    <section
      aria-label="Outras páginas de transparência e confiança"
      className="space-y-3 border-t border-[#E6E0D6] pt-8"
    >
      <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.16em] text-[#2563EB]">
        <ShieldCheck className="h-4 w-4" />
        <span>Transparência no GimPsique</span>
      </div>
      <div className="flex flex-wrap gap-2">
        {PUBLIC_TRUST_LINKS.map((item) => {
          const isCurrent = item.to === currentPath
          return (
            <Link
              key={item.to}
              to={item.to}
              aria-current={isCurrent ? 'page' : undefined}
              className={cn(
                'inline-flex items-center rounded-xl border px-3.5 py-2 text-xs sm:text-sm font-semibold transition-colors',
                isCurrent
                  ? 'border-[#0F3278] bg-[#0F3278] text-white'
                  : 'border-[#DDD7CC] bg-white text-[#132E53] hover:border-[#2563EB] hover:text-[#2563EB]',
              )}
            >
              {item.label}
            </Link>
          )
        })}
        <Link
          to="/"
          className="inline-flex items-center rounded-xl border border-[#DDD7CC] bg-white px-3.5 py-2 text-xs sm:text-sm font-semibold text-stone-600 hover:border-[#2563EB] hover:text-[#2563EB] transition-colors"
        >
          Página inicial
        </Link>
      </div>
    </section>
  )
}

export function PublicSiteFooter({
  whatsAppMessage,
  extraBottomPadding = false,
}: {
  whatsAppMessage?: string
  extraBottomPadding?: boolean
}) {
  const whatsAppUrl = getSupportWhatsAppUrl(whatsAppMessage)
  const currentYear = new Date().getFullYear()
  const hasSocialLinks = Boolean(
    SITE_CONFIG.socialLinks.instagram.trim() || SITE_CONFIG.socialLinks.facebook.trim(),
  )

  return (
    <footer
      className={cn(
        'border-t border-[#E6E0D6] bg-white pt-12',
        extraBottomPadding ? 'pb-24 sm:pb-12' : 'pb-14 sm:pb-12',
      )}
    >
      <div className="mx-auto w-full max-w-6xl px-4 sm:px-6 lg:px-8 space-y-10">
        <div className="grid grid-cols-1 gap-8 md:grid-cols-12">
          <div className="md:col-span-4 space-y-3.5">
            <Link to="/" aria-label="GimPsique — Sistema para Psicólogos" className="inline-block">
              <GimPsiqueLogo size="md" showSubtitle />
            </Link>
            <p className="max-w-sm text-xs sm:text-sm text-stone-600 leading-relaxed">
              Organização clínica, sigilo profissional e financeiro claro para psicólogos e
              psicólogas atenderem sem planilha.
            </p>
            <p className="inline-flex items-center gap-1.5 text-xs font-medium text-[#132E53]">
              <MapPin className="h-3.5 w-3.5 shrink-0 text-[#2563EB]" />
              <span>
                Responsável: {SITE_CONFIG.responsibleName} • {SITE_CONFIG.responsibleCity}
              </span>
            </p>
            {hasSocialLinks && (
              <div className="flex items-center gap-2 pt-1">
                {SITE_CONFIG.socialLinks.instagram.trim() && (
                  <a
                    href={SITE_CONFIG.socialLinks.instagram}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label="Instagram oficial do GimPsique"
                    className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-[#DDD7CC] bg-white text-stone-600 transition-colors hover:border-blue-300 hover:text-[#2563EB]"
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
              {SEO_GUIDES_LIST.map((item) => (
                <Link
                  key={item.slug}
                  to={`/${item.slug}`}
                  className="hover:text-[#2563EB] transition-colors"
                >
                  {item.shortTitle}
                </Link>
              ))}
            </div>
          </div>

          <div className="md:col-span-2 space-y-3">
            <p className="text-xs font-bold uppercase tracking-wider text-[#132E53]">
              Confiança e acesso
            </p>
            <div className="flex flex-col gap-2 text-sm text-stone-600">
              <Link to="/seguranca" className="hover:text-[#2563EB] transition-colors">
                Segurança
              </Link>
              <Link to="/quem-faz" className="hover:text-[#2563EB] transition-colors">
                Quem faz
              </Link>
              <Link to="/termos" className="hover:text-[#2563EB] transition-colors">
                Termos de Uso
              </Link>
              <Link to="/privacidade" className="hover:text-[#2563EB] transition-colors">
                Política de Privacidade
              </Link>
              <Link to="/login" className="hover:text-[#2563EB] transition-colors">
                Entrar
              </Link>
              <Link to="/cadastro" className="hover:text-[#2563EB] transition-colors">
                Testar {SITE_CONFIG.trialDays} dias grátis
              </Link>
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
              <p className="text-xs text-stone-500">
                Horário comercial (segunda a sexta-feira)
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-col gap-2 border-t border-[#E6E0D6] pt-6 pr-12 sm:pr-0 text-xs text-stone-500 sm:flex-row sm:items-center sm:justify-between">
          <p>
            © {currentYear} {SITE_CONFIG.brandName} • {SITE_CONFIG.responsibleName} (
            {SITE_CONFIG.responsibleCity}) •{' '}
            <a
              href={SITE_CONFIG.siteUrl}
              className="font-medium text-stone-700 hover:text-[#2563EB] transition-colors"
            >
              {SITE_CONFIG.siteDomain}
            </a>
          </p>
          <p className="inline-flex items-center gap-1.5">
            <Lock className="h-3.5 w-3.5 text-stone-400" />
            Sigilo profissional • LGPD & Resolução CFP nº 001/2009
          </p>
        </div>
      </div>
    </footer>
  )
}
