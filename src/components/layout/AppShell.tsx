import { useEffect, useRef, useState, type TouchEvent } from 'react'
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom'
import {
  AlertTriangle,
  BarChart3,
  Building2,
  CalendarDays,
  CreditCard,
  Crown,
  Database,
  Eye,
  EyeOff,
  Globe,
  LayoutDashboard,
  Loader2,
  LogOut,
  Menu,
  MessageSquarePlus,
  Newspaper,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Puzzle,
  Settings,
  Shield,
  Sparkles,
  Sprout,
  UserCheck,
  UserPlus,
  Users,
  Wallet,
  X,
} from 'lucide-react'
import { GimPsiqueLogo } from '@/components/brand/GimPsiqueLogo'
import { isSecretaryProfile } from '@/components/auth/RouteGuards'
import { ColaboradorAlertBar } from '@/components/colaboradores/ColaboradorAlertBar'
import { DocumentacaoUpdateBanner } from '@/components/configuracoes/DocumentacaoUpdateBanner'
import { PrimeiroAcessoTutorial } from '@/components/onboarding/PrimeiroAcessoTutorial'
import { FeedbackModal } from '@/components/suporte/FeedbackModal'
import { ThamiSupportChat } from '@/components/suporte/ThamiSupportChat'
import { Button } from '@/components/ui/button'
import { useAuth } from '@/contexts/AuthContext'
import { usePrivacy } from '@/contexts/PrivacyContext'
import {
  computeBackupScheduleStatus,
  getBackupIntervalLabel,
} from '@/lib/accountSecurity'
import {
  fetchMundoBadge,
  MUNDO_VISTO_EVENT,
} from '@/lib/mundoPsicologiaApi'
import {
  checkHasUnreadClosedMonthlyReport,
  RELATORIO_MENSAL_VISTO_EVENT,
} from '@/lib/relatorioMensal'
import {
  getClinicDisplayName,
  hasCustomWorkspaceBrand,
  normalizeLogoFormato,
} from '@/lib/personalizacao'
import { usePageSeo } from '@/lib/seo'
import { useElasticScroll } from '@/lib/useElasticScroll'
import {
  criarCheckoutAssinaturaAsaas,
  evaluateSubscriptionAccess,
} from '@/lib/subscriptionAccess'
import { cn, formatCurrency, getInitials } from '@/lib/utils'

const SIDEBAR_COLLAPSED_STORAGE_KEY = 'gimpsique:sidebar_collapsed'
const BACKUP_REMINDER_DISMISSED_KEY = 'gimpsique:backup_reminder_dismissed'

const navItems = [
  { label: 'Dashboard', to: '/', icon: LayoutDashboard, end: true },
  { label: 'Agenda', to: '/agenda', icon: CalendarDays, end: false },
  { label: 'Pacientes', to: '/pacientes', icon: Users, end: false },
  { label: 'Financeiro', to: '/financeiro', icon: Wallet, end: false },
  { label: 'Relatório do Mês', to: '/relatorio-mensal', icon: BarChart3, end: false },
  { label: 'Colaboradores', to: '/colaboradores', icon: UserCheck, end: false },
  { label: 'Clínica / Equipe', to: '/clinica', icon: Building2, end: false },
  { label: 'Configurações', to: '/configuracoes', icon: Settings, end: false },
]

const secretaryNavItems = [
  { label: 'Agenda da Clínica', to: '/', icon: CalendarDays, end: true },
  { label: 'Pagamentos', to: '/financeiro', icon: Wallet, end: false },
  { label: 'Segurança', to: '/configuracoes', icon: Shield, end: false },
]

function getPageMeta(pathname: string): { title: string; subtitle: string } {
  if (pathname === '/') {
    return {
      title: 'Dashboard',
      subtitle: 'Visão geral do seu consultório com calma e clareza',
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
      subtitle: 'Receitas de sessões, pendências, cobrança gentil e Receita Saúde',
    }
  }
  if (pathname.startsWith('/relatorio-mensal')) {
    return {
      title: 'Relatório do Mês',
      subtitle: 'Resumo calmo do mês fechado com números reais e valores sempre separados',
    }
  }
  if (pathname.startsWith('/colaboradores/workspace')) {
    return {
      title: 'Modo Colaborador',
      subtitle: 'Acesso restrito às funções liberadas, sem acesso ao prontuário',
    }
  }
  if (pathname.startsWith('/colaboradores')) {
    return {
      title: 'Colaboradores',
      subtitle: 'Convites por ID ou e-mail, controle de entrada e histórico completo',
    }
  }
  if (pathname.startsWith('/clinica')) {
    return {
      title: 'Clínica e Equipe',
      subtitle: 'Acessos individuais, secretária grátis, agenda compartilhada e cobrança',
    }
  }
  if (pathname.startsWith('/configuracoes')) {
    return {
      title: 'Configurações',
      subtitle: 'Perfil, endereços, agenda, financeiro, notificações e segurança',
    }
  }
  if (pathname.startsWith('/cantinho-ludico')) {
    return {
      title: 'Cantinho Lúdico',
      subtitle: 'Jogos calmos para sessão e para enviar para casa',
    }
  }
  if (pathname.startsWith('/mundo-da-psicologia')) {
    return {
      title: 'Mundo da Psicologia',
      subtitle: 'Notícias oficiais, conselhos, universidades e ciência',
    }
  }
  if (pathname.startsWith('/seedmkt')) {
    return {
      title: 'SeedMKT: Anúncios',
      subtitle: 'Gestão de anúncios no Google e Instagram para psicólogos',
    }
  }
  if (pathname.startsWith('/vitrine-digital')) {
    return {
      title: 'Vitrine Digital',
      subtitle: 'Site próprio, landing page e aplicativo sob medida',
    }
  }
  if (pathname.startsWith('/admin')) {
    return {
      title: 'Administração',
      subtitle: 'Contas, financeiro SaaS, novidades e suporte',
    }
  }
  return { title: 'GimPsique', subtitle: 'Gestão Clínica Psicológica' }
}

function readInitialSidebarCollapsed(): boolean {
  if (typeof window === 'undefined') return false
  try {
    return window.localStorage.getItem(SIDEBAR_COLLAPSED_STORAGE_KEY) === '1'
  } catch {
    return false
  }
}

export function AppShell() {
  const location = useLocation()
  const { user, psicologo, signOut } = useAuth()
  const { privacyMode, togglePrivacyMode } = usePrivacy()
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(readInitialSidebarCollapsed)
  const [feedbackModalOpen, setFeedbackModalOpen] = useState(false)
  const [mundoTemNovidade, setMundoTemNovidade] = useState(false)
  const [relatorioMensalNovo, setRelatorioMensalNovo] = useState(false)
  const [startingCheckout, setStartingCheckout] = useState(false)
  const [checkoutBannerError, setCheckoutBannerError] = useState<string | null>(null)
  const [backupReminderDismissed, setBackupReminderDismissed] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false
    try {
      return window.sessionStorage.getItem(BACKUP_REMINDER_DISMISSED_KEY) === '1'
    } catch {
      return false
    }
  })

  const touchOriginRef = useRef<{
    x: number
    y: number
    ignore: boolean
    axis: 'none' | 'h' | 'v'
  } | null>(null)
  const sidebarNavRef = useRef<HTMLElement | null>(null)
  useElasticScroll(sidebarNavRef)

  // No celular, ao focar um campo de texto, rola suavemente para o teclado não tampar o campo nem o botão de salvar
  useEffect(() => {
    const onFocusIn = (e: FocusEvent) => {
      if (window.innerWidth >= 768) return
      const target = e.target as HTMLElement | null
      if (!target) return
      const tag = target.tagName
      if (tag !== 'INPUT' && tag !== 'TEXTAREA') return
      const inputType = (target as HTMLInputElement).type
      if (inputType === 'checkbox' || inputType === 'radio' || inputType === 'file') return
      window.setTimeout(() => {
        target.scrollIntoView({ behavior: 'smooth', block: 'center' })
      }, 240)
    }
    document.addEventListener('focusin', onFocusIn)
    return () => document.removeEventListener('focusin', onFocusIn)
  }, [])

  const displayName = psicologo?.nome || user?.name || 'Psicólogo(a)'
  const initials = getInitials(displayName)
  const customBrand = hasCustomWorkspaceBrand(psicologo)
  const clinicBrandName = getClinicDisplayName(psicologo)
  const logoFormato = normalizeLogoFormato(psicologo?.logo_formato)
  const customLogoUrl = psicologo?.logo_url || null
  const customFotoUrl = psicologo?.foto_url || null
  const pageMeta = getPageMeta(location.pathname)

  // Área logada, admin, prontuário e dados de pacientes nunca são indexados por buscadores
  usePageSeo({
    title: `${pageMeta.title} | GimPsique`,
    description: 'Área restrita de gestão clínica do GimPsique.',
    canonicalPath: location.pathname || '/',
    robots: 'noindex, nofollow',
  })
  const isSecretaria = isSecretaryProfile(psicologo)
  const effectiveNavItems = isSecretaria ? secretaryNavItems : navItems
  const normalizedEmail = (psicologo?.email || user?.email || '').trim().toLowerCase()
  const isSuperAdmin =
    psicologo?.role === 'super_admin' || normalizedEmail === 'gimeneskevin@gmail.com'
  const canAccessAdmin =
    isSuperAdmin ||
    (psicologo?.role === 'colaborador' && psicologo?.status_conta === 'ativo')
  const subscriptionAccess = evaluateSubscriptionAccess(psicologo, user?.email)
  const backupSchedule = computeBackupScheduleStatus(psicologo)
  const isInsideGameRoute =
    location.pathname.startsWith('/cantinho-ludico/') && location.pathname !== '/cantinho-ludico'
  const showCalmBackupReminder =
    Boolean(psicologo) &&
    backupSchedule.isOverdue &&
    !backupReminderDismissed &&
    !isInsideGameRoute

  function handleDismissBackupReminder() {
    setBackupReminderDismissed(true)
    try {
      window.sessionStorage.setItem(BACKUP_REMINDER_DISMISSED_KEY, '1')
    } catch {
      // ignore storage errors
    }
  }

  // Persiste preferência de menu recolhido no computador
  function handleToggleDesktopSidebar() {
    setSidebarCollapsed((prev) => {
      const next = !prev
      try {
        window.localStorage.setItem(SIDEBAR_COLLAPSED_STORAGE_KEY, next ? '1' : '0')
      } catch {
        // ignore storage errors
      }
      return next
    })
  }

  // Fecha menu mobile ao trocar de rota
  useEffect(() => {
    setMobileMenuOpen(false)
  }, [location.pathname])

  // Consulta discreta do pontinho vermelho do Mundo da Psicologia (persistido por psicólogo)
  useEffect(() => {
    if (!psicologo?.id) {
      setMundoTemNovidade(false)
      return
    }
    let cancelled = false
    const checkBadge = () => {
      if (location.pathname.startsWith('/mundo-da-psicologia')) {
        setMundoTemNovidade(false)
        return
      }
      void fetchMundoBadge()
        .then((res) => {
          if (!cancelled) setMundoTemNovidade(Boolean(res.temNovidade))
        })
        .catch(() => {
          // Mantém silencioso em caso de queda momentânea
        })
    }
    checkBadge()
    const onVisto = () => setMundoTemNovidade(false)
    window.addEventListener(MUNDO_VISTO_EVENT, onVisto)
    const interval = window.setInterval(checkBadge, 15 * 60 * 1000)
    return () => {
      cancelled = true
      window.removeEventListener(MUNDO_VISTO_EVENT, onVisto)
      window.clearInterval(interval)
    }
  }, [psicologo?.id, location.pathname])

  // Consulta discreta se o relatório do último mês fechado ainda não foi visto (somente psicóloga/o)
  useEffect(() => {
    if (!psicologo?.id || isSecretaria) {
      setRelatorioMensalNovo(false)
      return
    }
    let cancelled = false
    if (location.pathname.startsWith('/relatorio-mensal')) {
      setRelatorioMensalNovo(false)
    } else {
      void checkHasUnreadClosedMonthlyReport(psicologo.id, psicologo.created_at)
        .then((res) => {
          if (!cancelled) setRelatorioMensalNovo(Boolean(res.hasUnread))
        })
        .catch(() => {
          // silencioso
        })
    }
    const onRelatorioVisto = () => setRelatorioMensalNovo(false)
    window.addEventListener(RELATORIO_MENSAL_VISTO_EVENT, onRelatorioVisto)
    return () => {
      cancelled = true
      window.removeEventListener(RELATORIO_MENSAL_VISTO_EVENT, onRelatorioVisto)
    }
  }, [psicologo?.id, psicologo?.created_at, isSecretaria, location.pathname])

  // Trava rolagem do fundo apenas enquanto o drawer mobile estiver aberto — sempre destrava ao fechar
  useEffect(() => {
    if (!mobileMenuOpen) {
      document.body.style.overflow = ''
      return
    }
    document.body.style.overflow = 'hidden'
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileMenuOpen(false)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => {
      document.body.style.overflow = ''
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [mobileMenuOpen])

  // Gesto no celular (secundário ao botão do topo):
  // - abrir: só começando na faixa de 20px da borda esquerda, com arraste claramente horizontal
  // - fechar: só com o menu aberto e arraste horizontal claro para a esquerda
  // - rolagem vertical, seleção de texto e arraste de cartões dos jogos nunca abrem/fecham o menu
  const EDGE_SWIPE_ZONE_PX = 20

  function handleTouchStart(event: TouchEvent<HTMLDivElement>) {
    touchOriginRef.current = null
    if (typeof window === 'undefined' || window.innerWidth >= 1024) return
    if (event.touches.length !== 1) return
    const touch = event.touches[0]
    if (!touch) return

    // Menu fechado: só aceita gesto iniciado na beirinha esquerda
    if (!mobileMenuOpen && touch.clientX > EDGE_SWIPE_ZONE_PX) return

    const target = event.target as HTMLElement | null
    const isInteractiveDrag = Boolean(
      target?.closest(
        'input, textarea, select, [contenteditable="true"], [draggable="true"], [data-no-drawer-swipe="true"], [data-game-root], canvas',
      ),
    )
    if (isInteractiveDrag) return

    touchOriginRef.current = {
      x: touch.clientX,
      y: touch.clientY,
      ignore: false,
      axis: 'none',
    }
  }

  function handleTouchMove(event: TouchEvent<HTMLDivElement>) {
    const origin = touchOriginRef.current
    if (!origin || origin.ignore || origin.axis !== 'none') return
    const touch = event.touches[0]
    if (!touch) return
    const dx = Math.abs(touch.clientX - origin.x)
    const dy = Math.abs(touch.clientY - origin.y)
    if (dx < 10 && dy < 10) return
    // Decide o eixo uma única vez: qualquer tendência vertical vira rolagem e o gesto é descartado
    if (dx > dy * 2) {
      origin.axis = 'h'
    } else {
      origin.axis = 'v'
      origin.ignore = true
    }
  }

  function handleTouchEnd(event: TouchEvent<HTMLDivElement>) {
    const origin = touchOriginRef.current
    touchOriginRef.current = null
    if (!origin || origin.ignore || origin.axis !== 'h') return
    if (typeof window === 'undefined' || window.innerWidth >= 1024) return

    // Se a pessoa estava selecionando texto, não mexe no menu
    const selection = window.getSelection?.()
    if (selection && selection.toString().trim().length > 0) return

    const touch = event.changedTouches[0]
    if (!touch) return

    const deltaX = touch.clientX - origin.x
    const deltaY = touch.clientY - origin.y
    if (Math.abs(deltaX) < 60 || Math.abs(deltaX) < Math.abs(deltaY) * 2) return

    if (!mobileMenuOpen && origin.x <= EDGE_SWIPE_ZONE_PX && deltaX >= 60) {
      setMobileMenuOpen(true)
    } else if (mobileMenuOpen && deltaX <= -60) {
      setMobileMenuOpen(false)
    }
  }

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

  function renderSidebarContent(isCollapsedDesktop: boolean) {
    return (
      <div className="flex h-full flex-col bg-white border-r border-slate-200/80">
        {/* Brand header */}
        <div
          className={cn(
            'flex min-h-20 py-3 items-center border-b border-slate-100',
            isCollapsedDesktop ? 'justify-center px-2' : 'justify-between gap-2 px-3.5',
          )}
        >
          {!isCollapsedDesktop ? (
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
                    <p className="font-display text-sm font-bold text-slate-900 break-words leading-tight">
                      {clinicBrandName}
                    </p>
                    <p className="text-[11px] font-medium text-slate-500 mt-0.5 leading-tight">
                      por <span className="font-semibold text-blue-700">GimPsique</span>
                    </p>
                  </div>
                </>
              ) : (
                <GimPsiqueLogo size="sm" showSubtitle className="shrink-0" />
              )}
            </Link>
          ) : (
            <Link
              to="/"
              title="GimPsique: Ir para o início"
              className="flex items-center justify-center"
            >
              {customLogoUrl ? (
                <img
                  src={customLogoUrl}
                  alt={clinicBrandName}
                  className={cn(
                    'h-9 w-9 object-cover border border-slate-200 bg-white',
                    logoFormato === 'redondo' ? 'rounded-full' : 'rounded-xl',
                  )}
                />
              ) : (
                <GimPsiqueLogo variant="icon" size="sm" />
              )}
            </Link>
          )}

          {/* Botão fechar no celular */}
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 lg:hidden cursor-pointer shrink-0"
            aria-label="Fechar menu"
          >
            <X className="h-5 w-5" />
          </button>

          {/* Botão recolher no computador (quando expandido) */}
          {!isCollapsedDesktop && (
            <button
              type="button"
              onClick={handleToggleDesktopSidebar}
              title="Recolher menu lateral"
              aria-label="Recolher menu lateral"
              className="hidden lg:inline-flex rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition-colors cursor-pointer shrink-0"
            >
              <PanelLeftClose className="h-4.5 w-4.5" />
            </button>
          )}
        </div>

        {/* Botão expandir quando recolhido no computador */}
        {isCollapsedDesktop && (
          <div className="hidden lg:flex justify-center pt-3">
            <button
              type="button"
              onClick={handleToggleDesktopSidebar}
              title="Expandir menu lateral"
              aria-label="Expandir menu lateral"
              className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200/80 bg-slate-50 text-slate-500 hover:border-blue-200 hover:bg-blue-50 hover:text-blue-700 transition-colors cursor-pointer"
            >
              <PanelLeftOpen className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* Navigation */}
        <nav
          ref={sidebarNavRef}
          className={cn(
            'flex-1 overflow-y-auto py-5 space-y-1',
            isCollapsedDesktop ? 'px-2' : 'px-3',
          )}
          aria-label="Menu principal"
        >
          {!isCollapsedDesktop && (
            <p className="px-3 pb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Consultório
            </p>
          )}

          {effectiveNavItems.map(({ label, to, icon: Icon, end }) => {
            const showReportDot = to === '/relatorio-mensal' && relatorioMensalNovo
            return (
              <NavLink
                key={to}
                to={to}
                end={end}
                title={
                  isCollapsedDesktop
                    ? showReportDot
                      ? `${label} (novo relatório pronto)`
                      : label
                    : undefined
                }
                onClick={() => setMobileMenuOpen(false)}
                className={({ isActive }) =>
                  cn(
                    'group relative flex items-center rounded-xl text-sm font-medium transition-all duration-150',
                    isCollapsedDesktop ? 'justify-center p-2.5' : 'gap-3 px-3.5 py-2.5',
                    isActive
                      ? 'bg-blue-700 text-white shadow-sm shadow-blue-700/20'
                      : 'text-slate-600 hover:bg-blue-50/80 hover:text-blue-800',
                  )
                }
              >
                {({ isActive }) => (
                  <>
                    <span className="relative inline-flex shrink-0">
                      <Icon
                        className={cn(
                          'h-4.5 w-4.5 shrink-0 transition-colors',
                          isActive ? 'text-blue-100' : 'text-slate-400 group-hover:text-blue-700',
                        )}
                      />
                      {showReportDot && isCollapsedDesktop && (
                        <span
                          aria-label="Novo relatório mensal pronto"
                          className="absolute -right-1 -top-1 h-2 w-2 rounded-full bg-blue-600 ring-2 ring-white"
                        />
                      )}
                    </span>
                    {!isCollapsedDesktop && (
                      <span className="flex flex-1 items-center justify-between gap-2 min-w-0">
                        <span className="leading-snug whitespace-normal break-words">{label}</span>
                        {showReportDot && (
                          <span
                            aria-label="Novo relatório mensal pronto"
                            className={cn(
                              'h-2 w-2 shrink-0 rounded-full',
                              isActive ? 'bg-white' : 'bg-blue-600',
                            )}
                          />
                        )}
                      </span>
                    )}
                  </>
                )}
              </NavLink>
            )
          })}

          {!isSecretaria && (
          <>
          {/* Item Cantinho Lúdico com selo discreto "Novo" */}
          <NavLink
            to="/cantinho-ludico"
            title={isCollapsedDesktop ? 'Cantinho Lúdico (Novo)' : undefined}
            onClick={() => setMobileMenuOpen(false)}
            className={({ isActive }) =>
              cn(
                'group flex rounded-xl text-sm font-medium transition-all duration-150',
                isCollapsedDesktop
                  ? 'items-center justify-center p-2.5'
                  : 'items-start gap-2.5 px-3.5 py-2.5',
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
                    'h-4.5 w-4.5 shrink-0 transition-colors',
                    !isCollapsedDesktop && 'mt-0.5',
                    isActive ? 'text-blue-100' : 'text-blue-600 group-hover:text-blue-700',
                  )}
                />
                {!isCollapsedDesktop && (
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
                )}
              </>
            )}
          </NavLink>

          {/* Item Mundo da Psicologia logo abaixo do Cantinho Lúdico (com pontinho vermelho discreto quando houver novidade) */}
          <NavLink
            to="/mundo-da-psicologia"
            title={
              isCollapsedDesktop
                ? mundoTemNovidade
                  ? 'Mundo da Psicologia (novas notícias)'
                  : 'Mundo da Psicologia'
                : undefined
            }
            onClick={() => {
              setMobileMenuOpen(false)
              setMundoTemNovidade(false)
            }}
            className={({ isActive }) =>
              cn(
                'group relative flex items-center rounded-xl text-sm font-medium transition-all duration-150',
                isCollapsedDesktop ? 'justify-center p-2.5' : 'gap-3 px-3.5 py-2.5',
                isActive
                  ? 'bg-blue-700 text-white shadow-sm shadow-blue-700/20'
                  : 'text-slate-600 hover:bg-blue-50/80 hover:text-blue-800',
              )
            }
          >
            {({ isActive }) => (
              <>
                <Newspaper
                  className={cn(
                    'h-4.5 w-4.5 shrink-0 transition-colors',
                    isActive ? 'text-blue-100' : 'text-slate-400 group-hover:text-blue-700',
                  )}
                />
                {!isCollapsedDesktop && (
                  <span className="flex-1 leading-snug whitespace-normal">Mundo da Psicologia</span>
                )}
                {mundoTemNovidade && !isActive && (
                  <span
                    aria-label="Há novas notícias não lidas"
                    className={cn(
                      'h-2 w-2 rounded-full bg-rose-500 ring-2 ring-white shrink-0',
                      isCollapsedDesktop && 'absolute right-2 top-2',
                    )}
                  />
                )}
              </>
            )}
          </NavLink>

          {/* Item discreto SeedMKT: Anúncios */}
          <div className="pt-3 mt-2 border-t border-slate-100">
            <NavLink
              to="/seedmkt"
              title={isCollapsedDesktop ? 'SeedMKT: Anúncios (Em breve)' : undefined}
              onClick={() => setMobileMenuOpen(false)}
              className={({ isActive }) =>
                cn(
                  'group flex rounded-xl text-sm font-medium transition-all duration-150',
                  isCollapsedDesktop
                    ? 'items-center justify-center p-2.5'
                    : 'items-start gap-2.5 px-3.5 py-2.5',
                  isActive
                    ? 'bg-emerald-700 text-white shadow-sm'
                    : 'text-slate-600 hover:bg-emerald-50/70 hover:text-emerald-900',
                )
              }
            >
              {({ isActive }) => (
                <>
                  <Sprout
                    className={cn(
                      'h-4.5 w-4.5 shrink-0 transition-colors',
                      !isCollapsedDesktop && 'mt-0.5',
                      isActive ? 'text-emerald-200' : 'text-emerald-600',
                    )}
                  />
                  {!isCollapsedDesktop && (
                    <div className="min-w-0 flex-1 space-y-1">
                      <span className="block leading-snug whitespace-normal">
                        SeedMKT: Anúncios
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
                  )}
                </>
              )}
            </NavLink>
          </div>

          {/* Item clicável Vitrine Digital (mesmo estilo dos outros itens, selo Em breve) */}
          <div className="pt-1">
            <NavLink
              to="/vitrine-digital"
              title={isCollapsedDesktop ? 'Vitrine Digital (Em breve)' : undefined}
              onClick={() => setMobileMenuOpen(false)}
              className={({ isActive }) =>
                cn(
                  'group flex rounded-xl text-sm font-medium transition-all duration-150',
                  isCollapsedDesktop
                    ? 'items-center justify-center p-2.5'
                    : 'items-start gap-2.5 px-3.5 py-2.5',
                  isActive
                    ? 'bg-blue-700 text-white shadow-sm shadow-blue-700/20'
                    : 'text-slate-600 hover:bg-blue-50/80 hover:text-blue-800',
                )
              }
            >
              {({ isActive }) => (
                <>
                  <Globe
                    className={cn(
                      'h-4.5 w-4.5 shrink-0 transition-colors',
                      !isCollapsedDesktop && 'mt-0.5',
                      isActive ? 'text-blue-100' : 'text-blue-600 group-hover:text-blue-700',
                    )}
                  />
                  {!isCollapsedDesktop && (
                    <div className="min-w-0 flex-1 space-y-1">
                      <span className="block leading-snug whitespace-normal">
                        Vitrine Digital
                      </span>
                      <span
                        className={cn(
                          'inline-block rounded-full px-2 py-0.5 text-[10px] font-semibold leading-none',
                          isActive
                            ? 'bg-white/20 text-white'
                            : 'bg-blue-50 text-blue-700 ring-1 ring-blue-200/80',
                        )}
                      >
                        Em breve
                      </span>
                    </div>
                  )}
                </>
              )}
            </NavLink>
          </div>
          </>
          )}

          {canAccessAdmin && (
            <div className="pt-4 mt-3 border-t border-slate-100">
              {!isCollapsedDesktop && (
                <p className="px-3 pb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  {isSuperAdmin ? 'Gestão Master' : 'Suporte Admin'}
                </p>
              )}
              <NavLink
                to="/admin"
                title={isCollapsedDesktop ? 'Administração' : undefined}
                onClick={() => setMobileMenuOpen(false)}
                className={({ isActive }) =>
                  cn(
                    'group flex items-center rounded-xl text-sm font-medium transition-all duration-150',
                    isCollapsedDesktop ? 'justify-center p-2.5' : 'gap-3 px-3.5 py-2.5',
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
                    {!isCollapsedDesktop && <span>Administração</span>}
                  </>
                )}
              </NavLink>
            </div>
          )}
        </nav>

        {/* Privacy hint card */}
        <div className={cn('pb-3', isCollapsedDesktop ? 'px-2' : 'px-3')}>
          <button
            type="button"
            onClick={togglePrivacyMode}
            title={
              privacyMode
                ? 'Modo Privacidade ativo (Ctrl + Shift + P)'
                : 'Ativar Modo Privacidade (Ctrl + Shift + P)'
            }
            className={cn(
              'w-full flex items-center rounded-xl border transition-all cursor-pointer',
              isCollapsedDesktop ? 'justify-center p-2.5' : 'justify-between px-3.5 py-2.5 text-left',
              privacyMode
                ? 'border-blue-300 bg-blue-50 text-blue-900'
                : 'border-slate-200/80 bg-slate-50/70 text-slate-600 hover:border-blue-200 hover:bg-blue-50/40',
            )}
          >
            <div className={cn('flex items-center min-w-0', !isCollapsedDesktop && 'gap-2.5')}>
              {privacyMode ? (
                <EyeOff className="h-4 w-4 shrink-0 text-blue-700" />
              ) : (
                <Eye className="h-4 w-4 shrink-0 text-slate-400" />
              )}
              {!isCollapsedDesktop && (
                <div className="min-w-0">
                  <p className="text-xs font-semibold truncate">
                    {privacyMode ? 'Privacidade ativa' : 'Modo Privacidade'}
                  </p>
                  <p className="text-[11px] text-slate-500">Atalho: Ctrl + Shift + P</p>
                </div>
              )}
            </div>
            {!isCollapsedDesktop && (
              <span
                className={cn(
                  'h-2 w-2 shrink-0 rounded-full',
                  privacyMode ? 'bg-blue-600 ring-4 ring-blue-100' : 'bg-slate-300',
                )}
              />
            )}
          </button>
        </div>

        {/* Psychologist profile footer */}
        <div
          className={cn(
            'border-t border-slate-100 space-y-2.5',
            isCollapsedDesktop ? 'p-2' : 'p-3.5',
          )}
        >
          {isCollapsedDesktop ? (
            <div className="flex flex-col items-center gap-2">
              <button
                type="button"
                onClick={() => setFeedbackModalOpen(true)}
                title="Sugestões e reclamações"
                aria-label="Sugestões e reclamações"
                className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200/80 bg-white text-blue-600 hover:bg-blue-50 cursor-pointer"
              >
                <MessageSquarePlus className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => void signOut()}
                title="Sair da conta"
                aria-label="Sair da conta"
                className="flex h-9 w-9 items-center justify-center rounded-xl text-slate-400 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </div>
          ) : (
            <>
              <div className="flex items-center gap-3 rounded-xl bg-slate-50/90 p-2.5">
                {customFotoUrl ? (
                  <img
                    src={customFotoUrl}
                    alt={displayName}
                    className="h-10 w-10 shrink-0 rounded-full object-cover border border-slate-200 shadow-xs"
                  />
                ) : (
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-blue-700 text-xs font-bold text-white shadow-xs">
                    {initials}
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-slate-900 leading-tight break-words">
                    {displayName}
                  </p>
                  <p className="text-xs text-slate-500 mt-0.5 leading-snug break-words">
                    {isSuperAdmin
                      ? 'Administrador Principal'
                      : psicologo?.role === 'colaborador'
                        ? 'Colaborador de Suporte'
                        : psicologo?.crp
                          ? `CRP ${psicologo.crp}`
                          : psicologo?.abordagem || user?.email}
                  </p>
                  {psicologo?.codigo_id && (
                    <p className="mt-1 inline-block rounded bg-blue-50 px-1.5 py-0.5 font-mono text-[10px] font-bold text-blue-800">
                      ID: {psicologo.codigo_id}
                    </p>
                  )}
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
            </>
          )}
        </div>
      </div>
    )
  }

  return (
    <div
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      onTouchCancel={() => {
        touchOriginRef.current = null
      }}
      className="min-h-screen bg-slate-50/90 text-slate-900"
    >
      {/* Desktop fixed collapsible sidebar */}
      <aside
        className={cn(
          'fixed inset-y-0 left-0 z-30 hidden lg:block transition-[width] duration-200 ease-out',
          sidebarCollapsed ? 'w-[76px]' : 'w-[280px]',
        )}
      >
        {renderSidebarContent(sidebarCollapsed)}
      </aside>

      {/* Mobile drawer com fundo escurecido leve e fechamento ao tocar fora */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div
            aria-hidden="true"
            className="fixed inset-0 bg-slate-900/35 backdrop-blur-[1.5px] transition-opacity"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="fixed inset-y-0 left-0 z-50 w-[288px] max-w-[88vw] shadow-2xl">
            {renderSidebarContent(false)}
          </aside>
        </div>
      )}

      {/* Main content area com mais respiro visual */}
      <div
        className={cn(
          'flex min-h-screen flex-col transition-[padding] duration-200 ease-out',
          sidebarCollapsed ? 'lg:pl-[76px]' : 'lg:pl-[280px]',
        )}
      >
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-2 sm:gap-4 border-b border-slate-200/80 bg-white/95 px-3.5 sm:px-7 lg:px-10 backdrop-blur-md">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0 flex-1">
            <button
              type="button"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              className="rounded-xl border border-slate-200 bg-white p-2 text-slate-700 hover:bg-slate-50 lg:hidden cursor-pointer shrink-0"
              aria-label={mobileMenuOpen ? 'Fechar menu' : 'Abrir menu'}
              aria-expanded={mobileMenuOpen}
            >
              {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
            <Link to="/" className="lg:hidden shrink-0" aria-label="GimPsique, Início">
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
                <GimPsiqueLogo size="sm" showSubtitle />
              )}
            </Link>
            <div className={cn('min-w-0', !customLogoUrl && 'hidden sm:block')}>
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

            {!isSecretaria && (
              <>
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
              </>
            )}
          </div>
        </header>

        {/* Barra global de solicitações de entrada e avisos de colaboradores */}
        {!isSecretaria && <ColaboradorAlertBar />}

        {/* Aviso discreto de período de teste ou janela de tolerância de 3 dias */}
        {!isSecretaria &&
          (subscriptionAccess.state === 'active_trial' ||
            subscriptionAccess.state === 'grace_period') && (
          <div
            className={cn(
              'border-b px-4 py-2.5 sm:px-7 lg:px-10',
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
                      </strong>
                      : você tem{' '}
                      <strong>
                        {subscriptionAccess.graceDaysRemaining}{' '}
                        {subscriptionAccess.graceDaysRemaining === 1 ? 'dia' : 'dias'}
                      </strong>{' '}
                      de tolerância antes do bloqueio. Seus dados continuam salvos.
                    </>
                  ) : (
                    <>
                      Você está no período de teste:{' '}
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

        {/* Lembrete calmo de backup atrasado — nunca bloqueia o uso */}
        {showCalmBackupReminder && (
          <div className="border-b border-slate-200/90 bg-slate-100/80 px-4 py-2 sm:px-7 lg:px-10 text-slate-800">
            <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 text-xs sm:text-sm">
              <div className="flex items-center gap-2 min-w-0">
                <Database className="h-4 w-4 shrink-0 text-blue-700" />
                <p className="leading-snug">
                  <strong>Lembrete de backup:</strong> já passou o intervalo escolhido (
                  {getBackupIntervalLabel(backupSchedule.intervaloDias).toLowerCase()}) desde seu
                  último backup.
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <Link to="/configuracoes?secao=seguranca">
                  <Button type="button" size="sm" variant="outline" className="h-7 px-2.5 text-xs bg-white">
                    Fazer backup agora
                  </Button>
                </Link>
                <button
                  type="button"
                  onClick={handleDismissBackupReminder}
                  aria-label="Lembrar depois"
                  title="Lembrar depois"
                  className="rounded-lg p-1 text-slate-500 hover:bg-slate-200/70 hover:text-slate-700 cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
          </div>
        )}

        <main className="flex-1 px-4 py-6 pb-32 sm:px-7 sm:py-8 sm:pb-28 lg:px-10 lg:py-9 lg:pb-28">
          <div className="mx-auto max-w-7xl">
            <DocumentacaoUpdateBanner psicologo={psicologo} userEmail={user?.email} />
            <Outlet />
          </div>
        </main>
      </div>

      {/* Modal discreto de Sugestões e reclamações */}
      <FeedbackModal open={feedbackModalOpen} onClose={() => setFeedbackModalOpen(false)} />

      {/* Tutorial guiado do primeiro acesso (ancorado à esquerda, sem brigar com a Thami) */}
      {!isSecretaria && <PrimeiroAcessoTutorial psicologo={psicologo} />}

      {/* Assistente de Suporte Thami — acessível em todas as telas */}
      {!isSecretaria && <ThamiSupportChat pageTitle={pageMeta.title} />}
    </div>
  )
}
