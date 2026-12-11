import { Navigate, Outlet } from 'react-router-dom'
import { Loader2 } from 'lucide-react'
import { useAuth } from '@/contexts/AuthContext'
import { GimPsiqueLogo } from '@/components/brand/GimPsiqueLogo'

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

export function PrivateRoute() {
  const { user, loading } = useAuth()

  if (loading) return <FullPageLoader />
  if (!user) return <Navigate to="/login" replace />

  return <Outlet />
}

export function PublicOnlyRoute() {
  const { user, loading } = useAuth()

  if (loading) return <FullPageLoader />
  if (user) return <Navigate to="/" replace />

  return <Outlet />
}
