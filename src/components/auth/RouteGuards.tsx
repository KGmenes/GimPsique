import { useState, type ReactNode } from 'react'
import { Navigate, Outlet } from 'react-router-dom'
import { Clock, Loader2, LogOut, RefreshCw, ShieldAlert } from 'lucide-react'
import { GimPsiqueLogo } from '@/components/brand/GimPsiqueLogo'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { useAuth } from '@/contexts/AuthContext'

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

function AccountStatusGate({
  status,
  email,
  onRefresh,
  onSignOut,
}: {
  status: 'pendente' | 'bloqueado'
  email: string
  onRefresh: () => Promise<void>
  onSignOut: () => Promise<void>
}) {
  const [checking, setChecking] = useState(false)
  const isPending = status === 'pendente'

  async function handleCheck() {
    setChecking(true)
    try {
      await onRefresh()
    } finally {
      setChecking(false)
    }
  }

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-gradient-to-b from-blue-50/80 via-slate-50 to-white px-4 py-10">
      <div className="mb-6">
        <GimPsiqueLogo size="lg" />
      </div>

      <Card className="w-full max-w-md border-slate-200/90 shadow-xl">
        <CardContent className="p-7 text-center space-y-5">
          <div
            className={`mx-auto flex h-14 w-14 items-center justify-center rounded-2xl ${
              isPending ? 'bg-amber-100 text-amber-700' : 'bg-rose-100 text-rose-700'
            }`}
          >
            {isPending ? <Clock className="h-7 w-7" /> : <ShieldAlert className="h-7 w-7" />}
          </div>

          <div className="space-y-2">
            <h1 className="font-display text-xl font-bold text-slate-900">
              {isPending ? 'Cadastro em análise' : 'Acesso temporariamente suspenso'}
            </h1>
            <p className="text-sm text-slate-600 leading-relaxed">
              {isPending ? (
                <>
                  Recebemos o seu cadastro com o e-mail <strong>{email}</strong>! Para manter a
                  segurança e qualidade clínica da plataforma, novos cadastros passam pela aprovação
                  do administrador do <strong>GimPsique</strong>.
                </>
              ) : (
                <>
                  Sua conta (<strong>{email}</strong>) está temporariamente suspensa pela
                  administração do <strong>GimPsique</strong>. Caso precise de ajuda, entre em
                  contato com o suporte administrativo.
                </>
              )}
            </p>
          </div>

          <div className="flex flex-col gap-2.5 pt-2 sm:flex-row sm:justify-center">
            {isPending && (
              <Button onClick={() => void handleCheck()} disabled={checking}>
                {checking ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <RefreshCw className="h-4 w-4" />
                )}
                Verificar liberação
              </Button>
            )}
            <Button variant="outline" onClick={() => void onSignOut()}>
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

  const normalizedEmail = (psicologo?.email || user.email || '').trim().toLowerCase()
  const isOwner = normalizedEmail === SUPER_ADMIN_EMAIL || psicologo?.role === 'super_admin'

  if (
    !isOwner &&
    psicologo &&
    (psicologo.status_conta === 'pendente' || psicologo.status_conta === 'bloqueado')
  ) {
    return (
      <AccountStatusGate
        status={psicologo.status_conta}
        email={psicologo.email || user.email}
        onRefresh={refreshProfile}
        onSignOut={signOut}
      />
    )
  }

  return <Outlet />
}

export function PrivateRoute() {
  const { user, psicologo, loading, refreshProfile, signOut } = useAuth()

  if (loading) return <FullPageLoader />
  if (!user) return <Navigate to="/login" replace />

  const normalizedEmail = (psicologo?.email || user.email || '').trim().toLowerCase()
  const isOwner = normalizedEmail === SUPER_ADMIN_EMAIL || psicologo?.role === 'super_admin'

  if (
    !isOwner &&
    psicologo &&
    (psicologo.status_conta === 'pendente' || psicologo.status_conta === 'bloqueado')
  ) {
    return (
      <AccountStatusGate
        status={psicologo.status_conta}
        email={psicologo.email || user.email}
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
  const { user, loading } = useAuth()

  if (loading) return <FullPageLoader />
  if (user) return <Navigate to="/" replace />

  return <Outlet />
}
