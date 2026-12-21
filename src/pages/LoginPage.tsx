import { useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { Clock, Eye, EyeOff, Loader2, Lock, Mail } from 'lucide-react'
import { AuthLayout } from '@/components/auth/AuthLayout'
import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Input, Label } from '@/components/ui/input'
import { useAuth } from '@/contexts/AuthContext'

export function LoginPage() {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const idleLogoutReason = searchParams.get('motivo') === 'inatividade'
  const { signIn } = useAuth()

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [lockSeconds, setLockSeconds] = useState(0)

  useEffect(() => {
    if (lockSeconds <= 0) return
    const timer = window.setInterval(() => {
      setLockSeconds((prev) => (prev > 1 ? prev - 1 : 0))
    }, 1000)
    return () => window.clearInterval(timer)
  }, [lockSeconds])

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (lockSeconds > 0) return
    setError(null)

    if (!email.trim() || !password) {
      setError('Preencha seu e-mail e sua senha para entrar.')
      return
    }

    setSubmitting(true)
    const result = await signIn(email, password)
    setSubmitting(false)

    if (result.error) {
      setError(result.error)
      if (result.retryAfterSeconds && result.retryAfterSeconds > 0) {
        setLockSeconds(result.retryAfterSeconds)
      }
      return
    }

    try {
      for (const k of Object.keys(window.sessionStorage)) {
        if (k.startsWith('gimpsique:initial_routed:')) {
          window.sessionStorage.removeItem(k)
        }
      }
    } catch {
      // ignore
    }

    navigate('/', { replace: true })
  }

  return (
    <AuthLayout
      title="Bem-vindo(a) de volta"
      subtitle="Acesse seu consultório digital com segurança e acompanhe seus pacientes."
    >
      <form onSubmit={handleSubmit} className="space-y-5" noValidate>
        {idleLogoutReason && !error && (
          <Alert tone="info" title="Sessão encerrada por inatividade">
            Para sua segurança, a sessão foi encerrada após o tempo parada. Entre novamente com seu
            e-mail, senha e verificação em duas etapas (quando ativa).
          </Alert>
        )}

        {error && (
          <Alert tone="error" title="Não foi possível entrar">
            {error}
          </Alert>
        )}

        <div>
          <Label htmlFor="login-email">E-mail profissional</Label>
          <div className="relative">
            <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <Input
              id="login-email"
              type="email"
              autoComplete="email"
              placeholder="seu.nome@consultorio.com.br"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="pl-10"
              required
              disabled={submitting}
            />
          </div>
        </div>

        <div>
          <div className="flex items-center justify-between">
            <Label htmlFor="login-password">Senha</Label>
            <Link
              to="/esqueci-senha"
              className="mb-1.5 text-xs font-semibold text-blue-700 hover:text-blue-800 hover:underline underline-offset-4"
            >
              Esqueci minha senha
            </Link>
          </div>
          <div className="relative">
            <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <Input
              id="login-password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="current-password"
              placeholder="Digite sua senha"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="pl-10 pr-11"
              required
              disabled={submitting}
            />
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              className="absolute right-3 top-1/2 -translate-y-1/2 rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition-colors cursor-pointer"
              aria-label={showPassword ? 'Ocultar senha' : 'Exibir senha'}
              tabIndex={-1}
            >
              {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
        </div>

        <Button
          type="submit"
          size="lg"
          className="w-full"
          disabled={submitting || lockSeconds > 0}
        >
          {submitting ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Entrando...
            </>
          ) : lockSeconds > 0 ? (
            <>
              <Clock className="h-4 w-4" />
              Aguarde {lockSeconds}s...
            </>
          ) : (
            'Entrar'
          )}
        </Button>

        <div className="pt-2 text-center text-sm text-slate-600">
          Não tem conta?{' '}
          <Link
            to="/cadastro"
            className="font-semibold text-blue-700 hover:text-blue-800 hover:underline underline-offset-4"
          >
            Cadastre-se
          </Link>
        </div>
      </form>
    </AuthLayout>
  )
}
