import { useEffect, useState, type FormEvent } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import {
  ArrowRight,
  CheckCircle2,
  Loader2,
  LogOut,
  MailCheck,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react'
import { GimPsiqueLogo } from '@/components/brand/GimPsiqueLogo'
import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Input, Label } from '@/components/ui/input'
import { useAuth } from '@/contexts/AuthContext'
import { getAuthBearerToken } from '@/lib/neon'

interface EmailConfirmationGateProps {
  email: string
  createdAt?: string | null
  allowContinuePending?: boolean
  onContinuePending?: () => void
  onConfirmed: () => Promise<void>
  onSignOut: () => Promise<void>
}

function computeInitialCooldown(createdAt?: string | null): number {
  if (!createdAt) return 0
  const createdMs = new Date(createdAt).getTime()
  if (!Number.isFinite(createdMs)) return 0
  const elapsedSec = Math.floor((Date.now() - createdMs) / 1000)
  if (elapsedSec >= 0 && elapsedSec < 60) {
    return 60 - elapsedSec
  }
  return 0
}

export function EmailConfirmationGate({
  email,
  createdAt,
  allowContinuePending = false,
  onContinuePending,
  onConfirmed,
  onSignOut,
}: EmailConfirmationGateProps) {
  const [code, setCode] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [resending, setResending] = useState(false)
  const [cooldown, setCooldown] = useState<number>(() => computeInitialCooldown(createdAt))
  const [canSkipNow, setCanSkipNow] = useState<boolean>(allowContinuePending)
  const [error, setError] = useState<string | null>(null)
  const [infoMessage, setInfoMessage] = useState<string | null>(null)

  useEffect(() => {
    if (allowContinuePending) {
      setCanSkipNow(true)
    }
  }, [allowContinuePending])

  useEffect(() => {
    if (cooldown <= 0) return
    const timer = window.setInterval(() => {
      setCooldown((prev) => (prev <= 1 ? 0 : prev - 1))
    }, 1000)
    return () => window.clearInterval(timer)
  }, [cooldown])

  async function handleVerify(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)
    setInfoMessage(null)

    const cleanCode = code.replace(/\D/g, '')
    if (cleanCode.length !== 6) {
      setError('Digite os 6 números do código enviado para o seu e-mail.')
      return
    }

    setSubmitting(true)
    try {
      const token = await getAuthBearerToken()
      if (!token) {
        setError('Sua sessão expirou. Saia e entre novamente para confirmar seu e-mail.')
        return
      }

      const response = await fetch('/api/auth-security', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          acao: 'verificar_codigo_confirmacao',
          code: cleanCode,
        }),
      })

      const data = (await response.json().catch(() => null)) as {
        ok?: boolean
        error?: string
        message?: string
      } | null

      if (!response.ok || !data?.ok) {
        setError(
          data?.error ||
            'Não foi possível validar este código. Confira os 6 números ou solicite um novo código.',
        )
        return
      }

      await onConfirmed()
    } catch {
      setError('Não foi possível conectar ao servidor. Verifique sua internet e tente novamente.')
    } finally {
      setSubmitting(false)
    }
  }

  async function handleResend() {
    if (cooldown > 0 || resending) return
    setError(null)
    setInfoMessage(null)
    setResending(true)

    try {
      const token = await getAuthBearerToken()
      if (!token) {
        setError('Sua sessão expirou. Saia e entre novamente para solicitar um novo código.')
        return
      }

      const response = await fetch('/api/auth-security', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          acao: 'enviar_codigo_confirmacao',
        }),
      })

      const data = (await response.json().catch(() => null)) as {
        ok?: boolean
        alreadyConfirmed?: boolean
        emailSent?: boolean
        fallbackPending?: boolean
        cooldownSeconds?: number
        retry_after_seconds?: number
        message?: string
        error?: string
      } | null

      if (data?.alreadyConfirmed) {
        await onConfirmed()
        return
      }

      if (data?.fallbackPending || data?.emailSent === false) {
        setCanSkipNow(true)
        setInfoMessage(
          data?.message ||
            'Não conseguimos enviar o e-mail de confirmação agora. Você pode entrar no sistema normalmente e confirmar depois nas Configurações.',
        )
        return
      }

      if (response.status === 429 && data?.retry_after_seconds) {
        setCooldown(data.retry_after_seconds)
        setInfoMessage(data.error || `Aguarde ${data.retry_after_seconds}s para reenviar o código.`)
        return
      }

      if (!response.ok || !data?.ok) {
        setError(data?.error || 'Não foi possível reenviar o código agora. Tente em instantes.')
        return
      }

      setCooldown(data.cooldownSeconds ?? 60)
      setCode('')
      setInfoMessage('Novo código enviado! Confira sua caixa de entrada e a pasta de spam.')
    } catch {
      setError('Não foi possível conectar ao servidor. Verifique sua internet e tente novamente.')
    } finally {
      setResending(false)
    }
  }

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-gradient-to-b from-blue-50/80 via-slate-50 to-white px-4 py-10">
      <div className="mb-6">
        <GimPsiqueLogo size="lg" showSubtitle />
      </div>

      <Card className="w-full max-w-md border-slate-200/90 shadow-xl">
        <CardContent className="p-6 sm:p-7 space-y-5">
          <div className="text-center space-y-2">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-blue-100 text-blue-800">
              <MailCheck className="h-7 w-7" />
            </div>

            <h1 className="font-display text-xl sm:text-2xl font-bold text-slate-900">
              Confirme seu e-mail
            </h1>
            <p className="text-sm text-slate-600 leading-relaxed">
              Enviamos um código para seu e-mail. Digite aqui para confirmar.
            </p>
            <p className="inline-block max-w-full break-all rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700">
              {email}
            </p>
          </div>

          {error && (
            <Alert tone="error" title="Não foi possível confirmar">
              {error}
            </Alert>
          )}

          {infoMessage && (
            <Alert tone="success" title="Aviso">
              {infoMessage}
            </Alert>
          )}

          <form onSubmit={handleVerify} className="space-y-4" noValidate>
            <div>
              <Label htmlFor="confirm-code" className="text-center block">
                Código de 6 dígitos
              </Label>
              <Input
                id="confirm-code"
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                placeholder="000000"
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                disabled={submitting}
                className="h-14 text-center font-mono text-2xl font-bold tracking-[0.35em] pl-[0.35em]"
                autoFocus
              />
              <p className="mt-1.5 text-center text-xs text-slate-500">
                Válido por 15 minutos • Máximo de 5 tentativas • Confira também o spam
              </p>
            </div>

            <Button
              type="submit"
              size="lg"
              className="w-full"
              disabled={submitting || code.length !== 6}
            >
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Confirmando código...
                </>
              ) : (
                <>
                  <CheckCircle2 className="h-4 w-4" />
                  Confirmar e entrar
                </>
              )}
            </Button>
          </form>

          <div className="space-y-2.5 border-t border-slate-100 pt-4 text-center">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void handleResend()}
              disabled={cooldown > 0 || resending || submitting}
              className="w-full"
            >
              {resending ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Enviando código...
                </>
              ) : cooldown > 0 ? (
                <>
                  <RefreshCw className="h-4 w-4" />
                  Reenviar código em {cooldown}s
                </>
              ) : (
                <>
                  <RefreshCw className="h-4 w-4" />
                  Reenviar código
                </>
              )}
            </Button>

            {canSkipNow && onContinuePending && (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={onContinuePending}
                className="w-full"
              >
                Continuar para o sistema e confirmar depois
                <ArrowRight className="h-4 w-4" />
              </Button>
            )}

            <div className="flex items-start gap-2 rounded-xl bg-slate-50 px-3 py-2 text-left text-[11px] text-slate-600">
              <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-blue-700" />
              <span>
                Esta confirmação protege sua conta clínica e garante que o e-mail informado é
                realmente seu.
              </span>
            </div>

            <Button
              type="button"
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

export function ConfirmarEmailPage() {
  const navigate = useNavigate()
  const { user, psicologo, loading, refreshProfile, signOut } = useAuth()

  if (loading) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-5 bg-gradient-to-b from-blue-50/70 to-white px-6">
        <GimPsiqueLogo size="lg" showSubtitle />
        <div className="flex items-center gap-2.5 text-sm font-medium text-slate-500">
          <Loader2 className="h-4 w-4 animate-spin text-blue-700" />
          <span>Carregando confirmação de e-mail...</span>
        </div>
      </div>
    )
  }

  if (!user) {
    return <Navigate to="/login" replace />
  }

  if (psicologo && (psicologo.email_confirmado !== false || psicologo.role === 'super_admin')) {
    return <Navigate to="/" replace />
  }

  const allowContinuePending = psicologo?.email_confirmacao_envio_status !== 'enviado'

  async function handleConfirmed() {
    await refreshProfile()
    navigate('/', { replace: true })
  }

  function handleContinuePending() {
    navigate('/', { replace: true })
  }

  return (
    <EmailConfirmationGate
      email={psicologo?.email || user.email}
      createdAt={psicologo?.created_at}
      allowContinuePending={allowContinuePending}
      onContinuePending={handleContinuePending}
      onConfirmed={handleConfirmed}
      onSignOut={signOut}
    />
  )
}
