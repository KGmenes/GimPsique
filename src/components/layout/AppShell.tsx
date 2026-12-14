import { useState } from 'react'
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom'
import {
  AlertTriangle,
  CalendarDays,
  CreditCard,
  Crown,
  Eye,
  EyeOff,
  LayoutDashboard,
  Loader2,
  LogOut,
  Menu,
  MessageSquarePlus,
  Plus,
  Puzzle,
  Settings,
  Shield,
  Sparkles,
  Sprout,
  UserPlus,
  Users,
  Wallet,
  X,
} from 'lucide-react'
import { GimPsiqueLogo } from '@/components/brand/GimPsiqueLogo'
import { FeedbackModal } from '@/components/suporte/FeedbackModal'
import { ThamiSupportChat } from '@/components/suporte/ThamiSupportChat'
import { Button } from '@/components/ui/button'
import { useAuth } from '@/contexts/AuthContext'
import { usePrivacy } from '@/contexts/PrivacyContext'
import {
  getClinicDisplayName,
  hasCustomWorkspaceBrand,
  normalizeLogoFormato,
} from '@/lib/personalizacao'
import {
  criarCheckoutAssinaturaAsaas,
  evaluateSubscriptionAccess,
} from '@/lib/subscriptionAccess'
import { cn, formatCurrency, getInitials } from '@/lib/utils'

const navItems = [
  { label: 'Dashboard', to: '/', icon: LayoutDashboard, end: true },
  { label: 'Agenda', to: '/agenda', icon: CalendarDays, end: false },
  { label: 'Pacientes', to: '/pacientes', icon: Users, end: false },
  { label: 'Financeiro', to: '/financeiro', icon: Wallet, end: false },
  { label: 'Configurações', to: '/configuracoes', icon: Settings, end: false },
]

function getPageMeta(pathname: string): { title: string; subtitle: string } {
  if (pathname === '/') {
    return {
      title: 'Dashboard Executivo',
      subtitle: 'Visão geral do seu consultório em tempo real',
    }
  }
  if (pathname.startsWith('/agenda')) {
    return {
      title: 'Agenda Clínica',
      subtitle: 'Sessões presenciais, teleconsultas e confirmações',
    }
  }
  if (pathname === '/pacientes/novo') {
    return {
      title: 'Novo Paciente',
      subtitle: 'Cadastro completo e anamnese psicológica',
    }
  }
  if (pathname.startsWith('/pacientes/')) {
    return {
      title: 'Perfil do Paciente',
      subtitle: 'Prontuário CFP, evolução emocional e documentos',
    }
  }
  if (pathname.startsWith('/pacientes')) {
    return {
      title: 'Pacientes',
      subtitle: 'Gestão de prontuários, status e anamnese',
    }
  }
  if (pathname.startsWith('/financeiro')) {
    return {
      title: 'Financeiro',
      subtitle: 'Receitas de sessões, pendências e despesas do consultório',
    }
  }
  if (pathname.startsWith('/configuracoes')) {
    return {
      title: 'Configurações',
      subtitle: 'Perfil profissional, CRP, abordagem e valores padrão',
    }
  }
  if (pathname.startsWith('/cantinho-ludico')) {
    return {
      title: 'Cantinho Lúdico',
      subtitle: 'Jogos calmos para sessão e para enviar para casa',
    }
  }
  if (pathname.startsWith('/seedmkt')) {
    return {
      title: 'SeedMKT — Anúncios',
      subtitle: 'Gestão de anúncios no Google e Instagram para psicólogos',
    }
  }
  if (pathname.startsWith('/admin')) {
    return {
      title: 'Administração',
      subtitle: 'Aprovações de psicólogos, suporte de contas e equipe',
    }
  }
  return { title: 'GimPsique', subtitle: 'Gestão Clínica Psicológica' }
}

export function AppShell() {
  const location = useLocation()
  const { user, psicologo, signOut } = useAuth()
  const { privacyMode, togglePrivacyMode } = usePrivacy()
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const [feedbackModalOpen, setFeedbackModalOpen] = useState(false)
  const [startingCheckout, setStartingCheckout] = useState(false)
  const [checkoutBannerError, setCheckoutBannerError] = useState<string | null>(null)

  const displayName = psicologo?.nome || user?.name || 'Psicólogo(a)'
  const initials = getInitials(displayName)
  const customBrand = hasCustomWorkspaceBrand(psicologo)
  const clinicBrandName = getClinicDisplayName(psicologo)
  const logoFormato = normalizeLogoFormato(psicologo?.logo_formato)
  const customLogoUrl = psicologo?.logo_url || null
  const customFotoUrl = psicologo?.foto_url || null
  const pageMeta = getPageMeta(location.pathname)
  const normalizedEmail = (psicologo?.email || user?.email || '').trim().toLowerCase()
  const isSuperAdmin =
    psicologo?.role === 'super_admin' || normalizedEmail === 'gimeneskevin@gmail.com'
  const canAccessAdmin =
    isSuperAdmin ||
    (psicologo?.role === 'colaborador' && psicologo?.status_conta === 'ativo')
  const subscriptionAccess = evaluateSubscriptionAccess(psicologo, user?.email)

  async function handleQuickSubscribe() {
    if (startingCheckout) return
    setStartingCheckout(true)
    setCheckoutBannerError(null)
    try {
      const res = await criarCheckoutAssinaturaAsaas()
      window.location.href = res.checkoutUrl
    } catch (err) {
      setCheckoutBannerError(
        err instanceof Error ? err.message : 'Não foi possível abrir o checkout agora.',
      )
      setStartingCheckout(false)
    }
  }

  const sidebarContent = (
    <div className="flex h-full flex-col bg-white border-r border-slate-200/80">
      {/* Brand header */}
      <div className="flex h-20 items-center justify-between gap-2 px-5 border-b border-slate-100">
        <Link
          to="/"
          onClick={() => setMobileMenuOpen(false)}
          className="flex items-center gap-2.5 min-w-0 flex-1"
        >
          {customBrand ? (
            <>
              {customLogoUrl ? (
                <img
                  src={customLogoUrl}
                  alt={clinicBrandName}
                  className={cn(
                    'h-10 w-10 shrink-0 object-cover border border-slate-200 bg-white shadow-xs',
                    logoFormato === 'redondo' ? 'rounded-full' : 'rounded-xl',
                  )}
                />
              ) : (
                <div
                  className={cn(
                    'flex h-10 w-10 shrink-0 items-center justify-center bg-blue-700 text-xs font-bold text-white shadow-xs',
                    logoFormato === 'redondo' ? 'rounded-full' : 'rounded-xl',
                  )}
                >
                  {getInitials(clinicBrandName)}
                </div>
              )}
              <div className="min-w-0">
                <p className="font-display text-sm font-bold text-slate-900 truncate leading-tight">
                  {clinicBrandName}
                </p>
                <p className="text-[11px] font-medium text-slate-500 truncate mt-0.5">
                  por <span className="font-semibold text-blue-700">GimPsique</span>
                </p>
              </div>
            </>
          ) : (
            <GimPsiqueLogo size="md" />
          )}
        </Link>
        <button
          type="button"
          onClick={() => setMobileMenuOpen(false)}
          className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 lg:hidden cursor-pointer shrink-0"
          aria-label="Fechar menu"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* Navigation */}
      <nav className="flex-1 overflow-y-auto px-3 py-5 space-y-1" aria-label="Menu principal">
        <p className="px-3 pb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
          Consultório
        </p>
        {navItems.map(({ label, to, icon: Icon, end }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            onClick={() => setMobileMenuOpen(false)}
            className={({ isActive }) =>
              cn(
                'group flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-all duration-150',
                isActive
                  ? 'bg-blue-700 text-white shadow-sm shadow-blue-700/20'
                  : 'text-slate-600 hover:bg-blue-50/80 hover:text-blue-800',
              )
            }
          >
            {({ isActive }) => (
              <>
                <Icon
                  className={cn(
                    'h-4.5 w-4.5 shrink-0 transition-colors',
                    isActive ? 'text-blue-100' : 'text-slate-400 group-hover:text-blue-700',
                  )}
                />
                <span>{label}</span>
              </>
            )}
          </NavLink>
        ))}

        {/* Item Cantinho Lúdico com selo discreto "Novo" (sem cortar em tela estreita) */}
        <NavLink
          to="/cantinho-ludico"
          onClick={() => setMobileMenuOpen(false)}
          className={({ isActive }) =>
            cn(
              'group flex items-start gap-2.5 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-all duration-150',
              isActive
                ? 'bg-blue-700 text-white shadow-sm shadow-blue-700/20'
                : 'text-slate-600 hover:bg-blue-50/80 hover:text-blue-800',
            )
          }
        >
          {({ isActive }) => (
            <>
              <Puzzle
                className={cn(
                  'mt-0.5 h-4.5 w-4.5 shrink-0 transition-colors',
                  isActive ? 'text-blue-100' : 'text-blue-600 group-hover:text-blue-700',
                )}
              />
              <div className="min-w-0 flex-1 space-y-1">
                <span className="block leading-snug whitespace-normal">Cantinho Lúdico</span>
                <span
                  className={cn(
                    'inline-block rounded-full px-2 py-0.5 text-[10px] font-semibold leading-none',
                    isActive
                      ? 'bg-white/20 text-white'
                      : 'bg-blue-50 text-blue-700 ring-1 ring-blue-200/80',
                  )}
                >
                  Novo
                </span>
              </div>
            </>
          )}
        </NavLink>

        {/* Item discreto SeedMKT — Anúncios com selo "Em breve" (sem cortar em tela estreita) */}
        <div className="pt-3 mt-2 border-t border-slate-100">
          <NavLink
            to="/seedmkt"
            onClick={() => setMobileMenuOpen(false)}
            className={({ isActive }) =>
              cn(
                'group flex items-start gap-2.5 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-all duration-150',
                isActive
                  ? 'bg-gradient-to-r from-blue-800 to-emerald-700 text-white shadow-sm'
                  : 'text-slate-600 hover:bg-emerald-50/70 hover:text-emerald-900',
              )
            }
          >
            {({ isActive }) => (
              <>
                <Sprout
                  className={cn(
                    'mt-0.5 h-4.5 w-4.5 shrink-0 transition-colors',
                    isActive ? 'text-emerald-200' : 'text-emerald-600',
                  )}
                />
                <div className="min-w-0 flex-1 space-y-1">
                  <span className="block leading-snug whitespace-normal">
                    SeedMKT — Anúncios
                  </span>
                  <span
                    className={cn(
                      'inline-block rounded-full px-2 py-0.5 text-[10px] font-semibold leading-none',
                      isActive
                        ? 'bg-white/20 text-white'
                        : 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200/80',
                    )}
                  >
                    Em breve
                  </span>
                </div>
              </>
            )}
          </NavLink>
        </div>

        {canAccessAdmin && (
          <div className="pt-4 mt-3 border-t border-slate-100">
            <p className="px-3 pb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              {isSuperAdmin ? 'Gestão Master' : 'Suporte Admin'}
            </p>
            <NavLink
              to="/admin"
              onClick={() => setMobileMenuOpen(false)}
              className={({ isActive }) =>
                cn(
                  'group flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-all duration-150',
                  isActive
                    ? 'bg-blue-900 text-white shadow-sm shadow-blue-900/25'
                    : 'text-slate-700 hover:bg-blue-50/80 hover:text-blue-900',
                )
              }
            >
              {({ isActive }) => (
                <>
                  {isSuperAdmin ? (
                    <Crown
                      className={cn(
                        'h-4.5 w-4.5 shrink-0',
                        isActive ? 'text-amber-300' : 'text-amber-500',
                      )}
                    />
                  ) : (
                    <Shield
                      className={cn(
                        'h-4.5 w-4.5 shrink-0',
                        isActive ? 'text-blue-100' : 'text-blue-600',
                      )}
                    />
                  )}
                  <span>Administração</span>
                </>
              )}
            </NavLink>
          </div>
        )}
      </nav>

      {/* Privacy hint card */}
      <div className="px-3 pb-3">
        <button
          type="button"
          onClick={togglePrivacyMode}
          className={cn(
            'w-full flex items-center justify-between rounded-xl border px-3.5 py-2.5 text-left transition-all cursor-pointer',
            privacyMode
              ? 'border-blue-300 bg-blue-50 text-blue-900'
              : 'border-slate-200/80 bg-slate-50/70 text-slate-600 hover:border-blue-200 hover:bg-blue-50/40',
          )}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            {privacyMode ? (
              <EyeOff className="h-4 w-4 shrink-0 text-blue-700" />
            ) : (
              <Eye className="h-4 w-4 shrink-0 text-slate-400" />
            )}
            <div className="min-w-0">
              <p className="text-xs font-semibold truncate">
                {privacyMode ? 'Privacidade ativa' : 'Modo Privacidade'}
              </p>
              <p className="text-[11px] text-slate-500">Atalho: Ctrl + Shift + P</p>
            </div>
          </div>
          <span
            className={cn(
              'h-2 w-2 shrink-0 rounded-full',
              privacyMode ? 'bg-blue-600 ring-4 ring-blue-100' : 'bg-slate-300',
            )}
          />
        </button>
      </div>

      {/* Psychologist profile footer */}
      <div className="border-t border-slate-100 p-3.5 space-y-2.5">
        <div className="flex items-center gap-3 rounded-xl bg-slate-50/90 p-2.5">
          {customFotoUrl ? (
            <img
              src={customFotoUrl}
              alt={displayName}
              className="h-10 w-10 shrink-0 rounded-full object-cover border border-slate-200 shadow-xs"
            />
          ) : (
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-blue-800 to-blue-600 text-xs font-bold text-white shadow-xs">
              {initials}
            </div>
          )}
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-slate-900 leading-tight">
              {displayName}
            </p>
            <p className="truncate text-xs text-slate-500 mt-0.5">
              {isSuperAdmin
                ? 'Administrador Principal'
                : psicologo?.role === 'colaborador'
                  ? 'Colaborador de Suporte'
                  : psicologo?.crp
                    ? `CRP ${psicologo.crp}`
                    : psicologo?.abordagem || user?.email}
            </p>
          </div>
          <button
            type="button"
            onClick={() => void signOut()}
            title="Sair da conta"
            aria-label="Sair da conta"
            className="rounded-lg p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-600 transition-colors cursor-pointer"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>

        {/* Botão discreto de Sugestões e reclamações */}
        <button
          type="button"
          onClick={() => {
            setMobileMenuOpen(false)
            setFeedbackModalOpen(true)
          }}
          className="w-full flex items-center justify-center gap-1.5 rounded-xl border border-slate-200/70 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 hover:border-blue-200 hover:bg-blue-50/60 hover:text-blue-800 transition-colors cursor-pointer"
        >
          <MessageSquarePlus className="h-3.5 w-3.5 text-blue-600" />
          Sugestões e reclamações
        </button>

        {/* Marca GimPsique sempre presente e discreta no rodapé do menu */}
        <div className="flex items-center justify-center gap-1.5 text-[11px] text-slate-400 select-none">
          <img
            src="/brand/logo-icon.png"
            alt=""
            aria-hidden="true"
            className="h-3.5 w-3.5 object-contain opacity-80"
          />
          <span>
            <strong className="font-semibold text-slate-500">GimPsique</strong> • Gestão Clínica
          </span>
        </div>
      </div>
    </div>
  )

  return (
    <div className="min-h-screen bg-slate-50/90 text-slate-900">
      {/* Desktop fixed sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 lg:block">{sidebarContent}</aside>

      {/* Mobile drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div
            className="fixed inset-0 bg-slate-900/40 backdrop-blur-[2px]"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="fixed inset-y-0 left-0 z-50 w-72 max-w-[85vw] shadow-2xl">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main content area */}
      <div className="lg:pl-64 flex min-h-screen flex-col">
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-2 sm:gap-4 border-b border-slate-200/80 bg-white/90 px-3 sm:px-6 lg:px-8 backdrop-blur-md">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0 flex-1">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="rounded-xl border border-slate-200 bg-white p-2 text-slate-600 hover:bg-slate-50 lg:hidden cursor-pointer shrink-0"
              aria-label="Abrir menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <Link to="/" className="lg:hidden shrink-0">
              {customLogoUrl ? (
                <img
                  src={customLogoUrl}
                  alt={clinicBrandName}
                  className={cn(
                    'h-8 w-8 object-cover border border-slate-200 bg-white',
                    logoFormato === 'redondo' ? 'rounded-full' : 'rounded-lg',
                  )}
                />
              ) : (
                <GimPsiqueLogo variant="icon" size="sm" />
              )}
            </Link>
            <div className="min-w-0">
              <h1 className="font-display text-sm sm:text-lg font-bold tracking-tight text-slate-900 truncate">
                {pageMeta.title}
              </h1>
              <p className="hidden sm:block text-xs text-slate-500 truncate">{pageMeta.subtitle}</p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
            <Button
              variant={privacyMode ? 'secondary' : 'outline'}
              size="sm"
              onClick={togglePrivacyMode}
              title="Ofuscar nomes e valores sensíveis (Ctrl + Shift + P)"
              className={cn(
                privacyMode && 'border border-blue-300 bg-blue-50 text-blue-800 hover:bg-blue-100',
              )}
            >
              {privacyMode ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              <span className="hidden md:inline">
                {privacyMode ? 'Privacidade Ativa' : 'Privacidade'}
              </span>
            </Button>

            <Link to="/pacientes/novo" className="hidden sm:inline-flex">
              <Button variant="outline" size="sm">
                <UserPlus className="h-4 w-4" />
                <span className="hidden xl:inline">Novo Paciente</span>
              </Button>
            </Link>

            <Link to="/agenda?nova=1">
              <Button size="sm">
                <Plus className="h-4 w-4" />
                <span className="hidden sm:inline">Nova Sessão</span>
              </Button>
            </Link>
          </div>
        </header>

        {/* Aviso discreto de período de teste ou janela de tolerância de 3 dias */}
        {(subscriptionAccess.state === 'active_trial' ||
          subscriptionAccess.state === 'grace_period') && (
          <div
            className={cn(
              'border-b px-3 py-2.5 sm:px-6 lg:px-8',
              subscriptionAccess.state === 'grace_period'
                ? 'border-amber-200 bg-amber-50 text-amber-950'
                : 'border-blue-100 bg-blue-50/75 text-blue-950',
            )}
          >
            <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 text-xs sm:text-sm">
              <div className="flex items-center gap-2 min-w-0">
                {subscriptionAccess.state === 'grace_period' ? (
                  <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" />
                ) : (
                  <Sparkles className="h-4 w-4 shrink-0 text-blue-700" />
                )}
                <p className="leading-snug">
                  {subscriptionAccess.state === 'grace_period' ? (
                    <>
                      <strong>
                        {subscriptionAccess.wasEverPaid
                          ? 'Sua assinatura venceu'
                          : 'Seu período de teste terminou'}
                      </strong>{' '}
                      — você tem{' '}
                      <strong>
                        {subscriptionAccess.graceDaysRemaining}{' '}
                        {subscriptionAccess.graceDaysRemaining === 1 ? 'dia' : 'dias'}
                      </strong>{' '}
                      de tolerância antes do bloqueio. Seus dados continuam salvos.
                    </>
                  ) : (
                    <>
                      Você está no período de teste —{' '}
                      <strong>
                        {subscriptionAccess.daysRemaining === 1
                          ? 'falta 1 dia'
                          : `faltam ${subscriptionAccess.daysRemaining} dias`}
                      </strong>
                      {subscriptionAccess.discountPercent > 0 && (
                        <span className="ml-1.5 inline-flex items-center rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-bold text-emerald-800">
                          {subscriptionAccess.discountPercent}% OFF na próxima fatura (
                          {formatCurrency(subscriptionAccess.finalPrice)})
                        </span>
                      )}
                    </>
                  )}
                </p>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <Button
                  type="button"
                  size="sm"
                  onClick={() => void handleQuickSubscribe()}
                  disabled={startingCheckout}
                  className={cn(
                    'h-8 px-3 text-xs',
                    subscriptionAccess.state === 'grace_period'
                      ? 'bg-amber-600 text-white hover:bg-amber-700'
                      : '',
                  )}
                >
                  {startingCheckout ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      Abrindo Asaas...
                    </>
                  ) : (
                    <>
                      <CreditCard className="h-3.5 w-3.5" />
                      Assinar agora
                    </>
                  )}
                </Button>
              </div>
            </div>
            {checkoutBannerError && (
              <p className="mx-auto mt-1.5 max-w-7xl text-xs font-medium text-rose-700">
                {checkoutBannerError}
              </p>
            )}
          </div>
        )}

        <main className="flex-1 px-3 py-5 pb-28 sm:px-6 sm:py-6 sm:pb-24 lg:px-8">
          <div className="mx-auto max-w-7xl">
            <Outlet />
          </div>
        </main>
      </div>

      {/* Modal discreto de Sugestões e reclamações */}
      <FeedbackModal open={feedbackModalOpen} onClose={() => setFeedbackModalOpen(false)} />

      {/* Assistente de Suporte Thami — acessível em todas as telas */}
      <ThamiSupportChat pageTitle={pageMeta.title} />
    </div>
  )
}
