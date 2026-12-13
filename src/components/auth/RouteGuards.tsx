import { useState, type ReactNode } from 'react'
import { Navigate, Outlet } from 'react-router-dom'
import {
  CreditCard,
  Loader2,
  LogOut,
  MessageCircle,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
} from 'lucide-react'
import { GimPsiqueLogo } from '@/components/brand/GimPsiqueLogo'
import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { getSupportWhatsAppUrl, SITE_CONFIG } from '@/config/siteConfig'
import { useAuth } from '@/contexts/AuthContext'
import { getInitialRouteForPsicologo } from '@/lib/personalizacao'
import {
  criarCheckoutAssinaturaAsaas,
  evaluateSubscriptionAccess,
  type SubscriptionAccessInfo,
} from '@/lib/subscriptionAccess'
import { formatCurrency } from '@/lib/utils'

function FullPageLoader() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-5 bg-gradient-to-b from-blue-50/70 to-white px-6">
      <GimPsiqueLogo size="lg" />
      <div className="flex items-center gap-2.5 text-sm font-medium text-slate-500">
        <Loader2 className="h-4 w-4 animate-spin text-blue-700" />
        <span>Verificando sessão segura...</span>
      </div>
    </div>
  )
}

function SubscriptionPaywallGate({
  access,
  email,
  onRefresh,
  onSignOut,
}: {
  access: SubscriptionAccessInfo
  email: string
  onRefresh: () => Promise<void>
  onSignOut: () => Promise<void>
}) {
  const [checking, setChecking] = useState(false)
  const [startingCheckout, setStartingCheckout] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const isManualBlock = access.state === 'blocked_manual'
  const whatsUrl = getSupportWhatsAppUrl(
    `Olá! Preciso de ajuda com o acesso da minha conta GimPsique (${email}).`,
  )

  async function handleCheck() {
    setChecking(true)
    setError(null)
    try {
      await onRefresh()
    } finally {
      setChecking(false)
    }
  }

  async function handleAssinarAgora() {
    setStartingCheckout(true)
    setError(null)
    try {
      const res = await criarCheckoutAssinaturaAsaas()
      window.location.href = res.checkoutUrl
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Não foi possível abrir o pagamento no Asaas. Tente novamente.',
      )
      setStartingCheckout(false)
    }
  }

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-gradient-to-b from-blue-50/80 via-slate-50 to-white px-4 py-10">
      <div className="mb-6">
        <GimPsiqueLogo size="lg" />
      </div>

      <Card className="w-full max-w-lg border-slate-200/90 shadow-xl">
        <CardContent className="p-7 text-center space-y-5">
          <div
            className={`mx-auto flex h-14 w-14 items-center justify-center rounded-2xl ${
              isManualBlock ? 'bg-rose-100 text-rose-700' : 'bg-blue-100 text-blue-800'
            }`}
          >
            {isManualBlock ? <ShieldAlert className="h-7 w-7" /> : <CreditCard className="h-7 w-7" />}
          </div>

          <div className="space-y-2">
            <h1 className="font-display text-2xl font-bold text-slate-900">
              {isManualBlock
                ? 'Acesso temporariamente suspenso'
                : access.wasEverPaid
                  ? 'Sua assinatura do GimPsique venceu'
                  : 'Seu período de teste acabou'}
            </h1>
            <p className="text-sm text-slate-600 leading-relaxed">
              {isManualBlock ? (
                <>
                  O acesso da conta <strong>{email}</strong> foi bloqueado pela administração do{' '}
                  <strong>{SITE_CONFIG.brandName}</strong>. Caso queira regularizar ou tirar
                  dúvidas, fale com o suporte.
                </>
              ) : (
                <>
                  Para continuar usando agenda, prontuário, financeiro e recibos na conta{' '}
                  <strong>{email}</strong>, ative sua assinatura mensal pelo checkout seguro do
                  Asaas (Pix, cartão de crédito ou boleto).
                </>
              )}
            </p>
          </div>

          <div className="flex items-start gap-2.5 rounded-2xl border border-emerald-200 bg-emerald-50/70 px-4 py-3 text-left text-xs text-emerald-950">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
            <span>
              <strong>Seus dados estão intactos:</strong> nenhum paciente, prontuário, anotação ou
              registro financeiro foi apagado. Assim que o pagamento for confirmado, tudo volta
              imediatamente como você deixou.
            </span>
          </div>

          {!isManualBlock && (
            <div className="rounded-2xl border border-blue-100 bg-blue-50/60 p-4 space-y-1">
              {access.discountPercent > 0 ? (
                <>
                  <div className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-bold text-emerald-800">
                    <Sparkles className="h-3.5 w-3.5" />
                    Desconto exclusivo de {access.discountPercent}% ativo nesta fatura
                  </div>
                  <p className="font-display text-2xl font-extrabold text-blue-950">
                    <span className="mr-2 text-sm font-medium text-slate-400 line-through">
                      {formatCurrency(access.basePrice)}
                    </span>
                    {formatCurrency(access.finalPrice)}
                    <span className="text-xs font-medium text-slate-500"> nesta fatura</span>
                  </p>
                  <p className="text-[11px] text-slate-500">
                    Após esta fatura, a mensalidade volta ao valor normal de{' '}
                    {formatCurrency(access.basePrice)}/mês.
                  </p>
                </>
              ) : (
                <>
                  <p className="font-display text-2xl font-extrabold text-blue-950">
                    {formatCurrency(access.basePrice)}
                    <span className="text-xs font-medium text-slate-500">/mês</span>
                  </p>
                  <p className="text-[11px] text-slate-500">
                    Pagamento seguro no ambiente hospedado do Asaas • Sem fidelidade
                  </p>
                </>
              )}
            </div>
          )}

          {error && (
            <Alert tone="error" title="Não foi possível iniciar o pagamento">
              {error}
            </Alert>
          )}

          <div className="flex flex-col gap-2.5 pt-1">
            {!isManualBlock && (
              <Button
                size="lg"
                onClick={() => void handleAssinarAgora()}
                disabled={startingCheckout}
                className="w-full"
              >
                {startingCheckout ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Preparando checkout seguro no Asaas...
                  </>
                ) : (
                  <>
                    <CreditCard className="h-4 w-4" />
                    Assinar agora ({formatCurrency(access.finalPrice)})
                  </>
                )}
              </Button>
            )}

            <div className="flex flex-col gap-2 sm:flex-row sm:justify-center">
              <Button
                variant="outline"
                onClick={() => void handleCheck()}
                disabled={checking || startingCheckout}
              >
                {checking ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <RefreshCw className="h-4 w-4" />
                )}
                Já paguei — verificar acesso
              </Button>

              <a
                href={whatsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 text-sm font-medium text-emerald-800 hover:bg-emerald-100 transition-colors"
              >
                <MessageCircle className="h-4 w-4" />
                Falar no WhatsApp
              </a>
            </div>

            <Button
              variant="ghost"
              size="sm"
              onClick={() => void onSignOut()}
              className="mx-auto text-slate-500"
            >
              <LogOut className="h-4 w-4" />
              Sair da conta
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}

const SUPER_ADMIN_EMAIL = 'gimeneskevin@gmail.com'

export function RootHomeGate({ publicElement }: { publicElement: ReactNode }) {
  const { user, psicologo, loading, refreshProfile, signOut } = useAuth()

  if (loading) return <FullPageLoader />
  if (!user) return <>{publicElement}</>

  const access = evaluateSubscriptionAccess(psicologo, user.email)
  if (access.state === 'expired_blocked' || access.state === 'blocked_manual') {
    return (
      <SubscriptionPaywallGate
        access={access}
        email={psicologo?.email || user.email}
        onRefresh={refreshProfile}
        onSignOut={signOut}
      />
    )
  }

  // Na primeira entrada da sessão, direciona para a tela inicial configurada (Dashboard, Agenda ou Pacientes)
  const initialRoute = getInitialRouteForPsicologo(psicologo)
  const routeKey = `gimpsique:initial_routed:${user.id}`
  let alreadyRouted = false
  try {
    alreadyRouted = window.sessionStorage.getItem(routeKey) === '1'
  } catch {
    alreadyRouted = false
  }
  if (!alreadyRouted && psicologo) {
    try {
      window.sessionStorage.setItem(routeKey, '1')
    } catch {
      // ignore storage errors
    }
    if (initialRoute !== '/') {
      return <Navigate to={initialRoute} replace />
    }
  }

  return <Outlet />
}

export function PrivateRoute() {
  const { user, psicologo, loading, refreshProfile, signOut } = useAuth()

  if (loading) return <FullPageLoader />
  if (!user) return <Navigate to="/login" replace />

  const access = evaluateSubscriptionAccess(psicologo, user.email)
  if (access.state === 'expired_blocked' || access.state === 'blocked_manual') {
    return (
      <SubscriptionPaywallGate
        access={access}
        email={psicologo?.email || user.email}
        onRefresh={refreshProfile}
        onSignOut={signOut}
      />
    )
  }

  return <Outlet />
}

export function AdminRoute() {
  const { user, psicologo, loading } = useAuth()

  if (loading) return <FullPageLoader />
  if (!user || !psicologo) return <Navigate to="/login" replace />

  const normalizedEmail = (psicologo.email || user.email || '').trim().toLowerCase()
  const isOwner = normalizedEmail === SUPER_ADMIN_EMAIL || psicologo.role === 'super_admin'
  const isActiveColab =
    psicologo.role === 'colaborador' && psicologo.status_conta === 'ativo'

  if (!isOwner && !isActiveColab) {
    return <Navigate to="/" replace />
  }

  return <Outlet />
}

export function PublicOnlyRoute() {
  const { user, psicologo, loading } = useAuth()

  if (loading) return <FullPageLoader />
  if (user) {
    const initialRoute = getInitialRouteForPsicologo(psicologo)
    try {
      window.sessionStorage.setItem(`gimpsique:initial_routed:${user.id}`, '1')
    } catch {
      // ignore
    }
    return <Navigate to={initialRoute} replace />
  }

  return <Outlet />
}
