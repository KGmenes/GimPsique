import { useState, type ReactNode } from 'react'
import { Navigate, Outlet } from 'react-router-dom'
import {
  CheckCircle2,
  CreditCard,
  FileCheck2,
  Loader2,
  LogOut,
  MessageCircle,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
} from 'lucide-react'
import { GimPsiqueLogo } from '@/components/brand/GimPsiqueLogo'
import { LegalDocumentModal, type LegalDocKind } from '@/components/legal/LegalDocumentModal'
import { TwoFactorGate } from '@/components/security/TwoFactorGate'
import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { getSupportWhatsAppUrl, SITE_CONFIG } from '@/config/siteConfig'
import { useAuth } from '@/contexts/AuthContext'
import { getAuthBearerToken } from '@/lib/neon'
import { getInitialRouteForPsicologo } from '@/lib/personalizacao'
import {
  criarCheckoutAssinaturaAsaas,
  evaluateSubscriptionAccess,
  type SubscriptionAccessInfo,
} from '@/lib/subscriptionAccess'
import { formatCurrency } from '@/lib/utils'
import { EmailConfirmationGate } from '@/pages/ConfirmarEmailPage'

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

function TermsAcceptanceOverlay({
  email,
  previousVersion,
  isExistingWithoutRecord,
  onAccepted,
}: {
  email: string
  previousVersion: string | null
  isExistingWithoutRecord: boolean
  onAccepted: () => Promise<void>
}) {
  const [checked, setChecked] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [legalDoc, setLegalDoc] = useState<LegalDocKind | null>(null)
  const [minimized, setMinimized] = useState(false)

  async function handleAccept() {
    setError(null)
    if (!checked) {
      setError('Marque a caixa de confirmação após ler os Termos de Uso e a Política de Privacidade.')
      return
    }

    setSaving(true)
    try {
      const token = await getAuthBearerToken()
      if (!token) {
        setError('Sua sessão expirou. Recarregue a página e entre novamente.')
        return
      }

      const response = await fetch('/api/auth-security', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          acao: 'registrar_aceite_termos',
          version: SITE_CONFIG.termsVersion,
        }),
      })

      const data = (await response.json().catch(() => null)) as { ok?: boolean; error?: string } | null
      if (!response.ok || !data?.ok) {
        setError(data?.error || 'Não foi possível registrar seu aceite agora. Tente novamente.')
        return
      }

      await onAccepted()
    } catch {
      setError('Não foi possível conectar ao servidor. Verifique sua internet e tente novamente.')
    } finally {
      setSaving(false)
    }
  }

  if (minimized) {
    return (
      <div className="fixed bottom-4 left-4 right-4 z-40 mx-auto max-w-xl">
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-blue-200 bg-white/95 px-4 py-3 shadow-lg backdrop-blur-sm">
          <div className="flex items-center gap-2 text-xs sm:text-sm text-slate-700 min-w-0">
            <FileCheck2 className="h-4 w-4 shrink-0 text-blue-700" />
            <span>
              <strong>Termos de Uso (v. {SITE_CONFIG.termsVersion})</strong> aguardando seu aceite.
            </span>
          </div>
          <Button size="sm" onClick={() => setMinimized(false)}>
            Revisar e aceitar
          </Button>
        </div>
      </div>
    )
  }

  return (
    <>
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Aceite dos Termos de Uso e Política de Privacidade"
        className="fixed inset-0 z-40 flex items-center justify-center bg-slate-900/35 p-3 sm:p-4 backdrop-blur-[1.5px]"
      >
        <Card className="w-full max-w-lg max-h-[90dvh] overflow-y-auto overscroll-contain border-slate-200/90 bg-white shadow-2xl">
          <CardContent className="p-5 sm:p-7 space-y-4">
            <div className="flex justify-center">
              <GimPsiqueLogo size="sm" showSubtitle />
            </div>

            <div className="text-center space-y-1.5">
              <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-2xl bg-blue-100 text-blue-800">
                <FileCheck2 className="h-6 w-6" />
              </div>
              <h2 className="font-display text-lg sm:text-xl font-bold text-slate-900">
                {isExistingWithoutRecord
                  ? 'Confirme os Termos de Uso do GimPsique'
                  : 'Atualizamos nossos Termos de Uso'}
              </h2>
              <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                {isExistingWithoutRecord ? (
                  <>
                    Publicamos os novos Termos de Uso e Política de Privacidade (versão{' '}
                    <strong>{SITE_CONFIG.termsVersion}</strong>) em linguagem simples.
                  </>
                ) : (
                  <>
                    Os Termos de Uso e a Política de Privacidade foram atualizados para a versão{' '}
                    <strong>{SITE_CONFIG.termsVersion}</strong>
                    {previousVersion ? ` (anterior: ${previousVersion})` : ''}.
                  </>
                )}
              </p>
            </div>

            <div className="flex items-start gap-2.5 rounded-2xl border border-emerald-200 bg-emerald-50/75 px-3.5 py-2.5 text-left text-xs text-emerald-950">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
              <span>
                <strong>Todos os seus dados continuam intactos e acessíveis:</strong> pacientes,
                agenda, prontuários e financeiro da conta <strong>{email}</strong> não foram
                alterados nem escondidos.
              </span>
            </div>

            {error && (
              <Alert tone="error" title="Confirmação necessária">
                {error}
              </Alert>
            )}

            <div className="rounded-xl border border-slate-200 bg-slate-50/85 p-3.5">
              <label
                htmlFor="reaccept-terms-checkbox"
                className="flex items-start gap-3 cursor-pointer select-none"
              >
                <input
                  id="reaccept-terms-checkbox"
                  type="checkbox"
                  checked={checked}
                  onChange={(e) => setChecked(e.target.checked)}
                  disabled={saving}
                  className="mt-0.5 h-4 w-4 shrink-0 rounded border-slate-300 text-blue-700 focus:ring-2 focus:ring-blue-600/30 cursor-pointer"
                />
                <span className="text-xs sm:text-sm leading-relaxed text-slate-700">
                  Li e concordo com os{' '}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.preventDefault()
                      setLegalDoc('termos')
                    }}
                    className="font-semibold text-blue-700 hover:text-blue-800 underline underline-offset-2 cursor-pointer"
                  >
                    Termos de Uso
                  </button>{' '}
                  e a{' '}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.preventDefault()
                      setLegalDoc('privacidade')
                    }}
                    className="font-semibold text-blue-700 hover:text-blue-800 underline underline-offset-2 cursor-pointer"
                  >
                    Política de Privacidade
                  </button>{' '}
                  (versão {SITE_CONFIG.termsVersion}).
                </span>
              </label>
            </div>

            <div className="flex flex-col gap-2">
              <Button
                size="lg"
                onClick={() => void handleAccept()}
                disabled={saving || !checked}
                className="w-full"
              >
                {saving ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Registrando aceite...
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="h-4 w-4" />
                    Aceitar e continuar
                  </>
                )}
              </Button>

              {isExistingWithoutRecord && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setMinimized(true)}
                  disabled={saving}
                  className="mx-auto text-slate-500"
                >
                  Lembrar depois (continuar usando agora)
                </Button>
              )}
            </div>
          </CardContent>
        </Card>
      </div>

      <LegalDocumentModal
        doc={legalDoc}
        onClose={() => setLegalDoc(null)}
        onSwitchDoc={(doc) => setLegalDoc(doc)}
      />
    </>
  )
}

const SUPER_ADMIN_EMAIL = 'gimeneskevin@gmail.com'

function isOwnerAccount(
  email: string | null | undefined,
  role: string | null | undefined,
): boolean {
  const normalized = (email || '').trim().toLowerCase()
  return normalized === SUPER_ADMIN_EMAIL || role === 'super_admin'
}

function shouldBlockForEmailConfirmation(
  owner: boolean,
  psicologo: {
    email_confirmado?: boolean
    email_confirmacao_envio_status?: string | null
  } | null,
): boolean {
  if (owner || !psicologo) return false
  // Só exige confirmação antes de entrar quando o e-mail de confirmação foi efetivamente enviado
  return (
    psicologo.email_confirmado === false &&
    psicologo.email_confirmacao_envio_status === 'enviado'
  )
}

function needsTermsPrompt(
  owner: boolean,
  psicologo: {
    termos_aceitos_em?: string | null
    termos_versao?: string | null
  } | null,
): boolean {
  if (owner || !psicologo) return false
  return !psicologo.termos_aceitos_em || psicologo.termos_versao !== SITE_CONFIG.termsVersion
}

function needsTwoFactorGate(
  twoFactorStatus: {
    twoFactorAtivo: boolean
    sessao2faVerificada: boolean
  } | null,
): boolean {
  if (!twoFactorStatus) return false
  // Só bloqueia com tela de verificação quando o 2FA já estiver ATIVO (confirmado com código válido).
  // Enquanto a ativação estiver pendente, nunca tranca o dono fora do sistema.
  return twoFactorStatus.twoFactorAtivo && !twoFactorStatus.sessao2faVerificada
}

export function RootHomeGate({ publicElement }: { publicElement: ReactNode }) {
  const {
    user,
    psicologo,
    loading,
    twoFactorStatus,
    twoFactorLoading,
    refreshProfile,
    refreshTwoFactorStatus,
    signOut,
  } = useAuth()

  if (loading) return <FullPageLoader />
  if (!user) return <>{publicElement}</>

  const owner = isOwnerAccount(psicologo?.email || user.email, psicologo?.role)

  if (twoFactorLoading && psicologo?.two_factor_ativo) {
    return <FullPageLoader />
  }
  if (needsTwoFactorGate(twoFactorStatus) && twoFactorStatus) {
    return (
      <TwoFactorGate
        email={psicologo?.email || user.email}
        status={twoFactorStatus}
        onVerified={async () => {
          await refreshTwoFactorStatus()
          await refreshProfile()
        }}
        onSignOut={signOut}
      />
    )
  }

  if (shouldBlockForEmailConfirmation(owner, psicologo) && psicologo) {
    return (
      <EmailConfirmationGate
        email={psicologo.email || user.email}
        createdAt={psicologo.created_at}
        onConfirmed={refreshProfile}
        onSignOut={signOut}
      />
    )
  }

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

  const showTerms = needsTermsPrompt(owner, psicologo)

  return (
    <>
      <Outlet />
      {showTerms && psicologo && (
        <TermsAcceptanceOverlay
          email={psicologo.email || user.email}
          previousVersion={psicologo.termos_versao ?? null}
          isExistingWithoutRecord={!psicologo.termos_aceitos_em}
          onAccepted={refreshProfile}
        />
      )}
    </>
  )
}

export function PrivateRoute() {
  const {
    user,
    psicologo,
    loading,
    twoFactorStatus,
    twoFactorLoading,
    refreshProfile,
    refreshTwoFactorStatus,
    signOut,
  } = useAuth()

  if (loading) return <FullPageLoader />
  if (!user) return <Navigate to="/login" replace />

  const owner = isOwnerAccount(psicologo?.email || user.email, psicologo?.role)

  if (twoFactorLoading && psicologo?.two_factor_ativo) {
    return <FullPageLoader />
  }
  if (needsTwoFactorGate(twoFactorStatus) && twoFactorStatus) {
    return (
      <TwoFactorGate
        email={psicologo?.email || user.email}
        status={twoFactorStatus}
        onVerified={async () => {
          await refreshTwoFactorStatus()
          await refreshProfile()
        }}
        onSignOut={signOut}
      />
    )
  }

  if (shouldBlockForEmailConfirmation(owner, psicologo) && psicologo) {
    return (
      <EmailConfirmationGate
        email={psicologo.email || user.email}
        createdAt={psicologo.created_at}
        onConfirmed={refreshProfile}
        onSignOut={signOut}
      />
    )
  }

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

  const showTerms = needsTermsPrompt(owner, psicologo)

  return (
    <>
      <Outlet />
      {showTerms && psicologo && (
        <TermsAcceptanceOverlay
          email={psicologo.email || user.email}
          previousVersion={psicologo.termos_versao ?? null}
          isExistingWithoutRecord={!psicologo.termos_aceitos_em}
          onAccepted={refreshProfile}
        />
      )}
    </>
  )
}

export function AdminRoute() {
  const {
    user,
    psicologo,
    loading,
    twoFactorStatus,
    twoFactorLoading,
    refreshProfile,
    refreshTwoFactorStatus,
    signOut,
  } = useAuth()

  if (loading || twoFactorLoading) return <FullPageLoader />
  if (!user || !psicologo) return <Navigate to="/login" replace />

  const normalizedEmail = (psicologo.email || user.email || '').trim().toLowerCase()
  const isOwner = normalizedEmail === SUPER_ADMIN_EMAIL || psicologo.role === 'super_admin'
  const isActiveColab =
    psicologo.role === 'colaborador' && psicologo.status_conta === 'ativo'

  if (!isOwner && !isActiveColab) {
    return <Navigate to="/" replace />
  }

  // Sessão comum de psicólogo NUNCA alcança /admin (barrada acima).
  // Assim que o 2FA do dono estiver ativo (confirmado), /admin exige sessão verificada em duas etapas.
  // Antes da confirmação (2FA pendente), a sessão admin permanece aberta e exibe o card de ativação sem trancar fora.
  if (isOwner && twoFactorStatus?.twoFactorAtivo && !twoFactorStatus.sessao2faVerificada) {
    return (
      <TwoFactorGate
        email={psicologo.email || user.email}
        status={twoFactorStatus}
        onVerified={async () => {
          await refreshTwoFactorStatus()
          await refreshProfile()
        }}
        onSignOut={signOut}
      />
    )
  }

  return <Outlet />
}

export function isSecretaryProfile(
  psicologo: { tipo_acesso?: string; clinica_papel?: string | null } | null | undefined,
): boolean {
  return psicologo?.tipo_acesso === 'secretaria' || psicologo?.clinica_papel === 'secretaria'
}

export function PsychologistOnlyRoute() {
  const { psicologo, loading } = useAuth()
  if (loading) return <FullPageLoader />
  if (isSecretaryProfile(psicologo)) {
    return <Navigate to="/" replace />
  }
  return <Outlet />
}

export function PublicOnlyRoute() {
  const { user, psicologo, loading } = useAuth()

  if (loading) return <FullPageLoader />
  if (user) {
    const owner = isOwnerAccount(psicologo?.email || user.email, psicologo?.role)
    if (shouldBlockForEmailConfirmation(owner, psicologo)) {
      return <Navigate to="/confirmar-email" replace />
    }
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
