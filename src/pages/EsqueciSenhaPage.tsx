import { useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  Mail,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react'
import { AuthLayout } from '@/components/auth/AuthLayout'
import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Input, Label } from '@/components/ui/input'
import { evaluatePasswordStrength } from '@/lib/passwordPolicy'

const GENERIC_SUCCESS_MESSAGE =
  'Se este e-mail estiver cadastrado, enviamos um código de 6 dígitos para redefinir sua senha. Verifique sua caixa de entrada e a pasta de spam.'

type ResetStep = 'request' | 'verify' | 'done'

export function EsqueciSenhaPage() {
  const [step, setStep] = useState<ResetStep>('request')
  const [email, setEmail] = useState('')
  const [code, setCode] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)

  const [submitting, setSubmitting] = useState(false)
  const [resending, setResending] = useState(false)
  const [cooldown, setCooldown] = useState(0)
  const [error, setError] = useState<string | null>(null)
  const [infoMessage, setInfoMessage] = useState<string | null>(null)
  const [doneMessage, setDoneMessage] = useState<string | null>(null)

  const strength = evaluatePasswordStrength(newPassword)

  useEffect(() => {
    if (cooldown <= 0) return
    const timer = window.setInterval(() => {
      setCooldown((prev) => (prev <= 1 ? 0 : prev - 1))
    }, 1000)
    return () => window.clearInterval(timer)
  }, [cooldown])

  async function requestCode(isResend: boolean) {
    setError(null)
    const trimmed = email.trim().toLowerCase()
    if (!trimmed || !trimmed.includes('@')) {
      setError('Informe um endereço de e-mail válido.')
      return
    }

    if (isResend) {
      setResending(true)
    } else {
      setSubmitting(true)
    }

    try {
      const response = await fetch('/api/auth-security', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          acao: 'solicitar_recuperacao',
          email: trimmed,
        }),
      })
      const data = (await response.json().catch(() => null)) as {
        message?: string
        error?: string
        cooldownSeconds?: number
        retry_after_seconds?: number
      } | null

      if (response.status === 400 && data?.error) {
        setError(data.error)
        return
      }

      if (response.status === 429 && data?.retry_after_seconds) {
        setCooldown(data.retry_after_seconds)
        setError(data.error || `Aguarde ${data.retry_after_seconds}s para solicitar um novo código.`)
        return
      }

      // Sempre exibe a mesma mensagem genérica, exista ou não a conta
      setInfoMessage(data?.message || GENERIC_SUCCESS_MESSAGE)
      setCooldown(data?.cooldownSeconds ?? 60)
      setStep('verify')
    } catch {
      setError('Não foi possível conectar ao servidor. Verifique sua internet e tente novamente.')
    } finally {
      setSubmitting(false)
      setResending(false)
    }
  }

  async function handleRequestSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    await requestCode(false)
  }

  async function handleResetSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)

    const trimmedEmail = email.trim().toLowerCase()
    const cleanCode = code.replace(/\D/g, '')

    if (cleanCode.length !== 6) {
      setError('Digite os 6 números do código enviado para o seu e-mail.')
      return
    }

    if (!strength.valid) {
      setError(
        strength.reason ||
          'A nova senha deve ter no mínimo 9 caracteres, misturando letras, números e um símbolo.',
      )
      return
    }

    if (newPassword !== confirmPassword) {
      setError('As duas senhas digitadas não coincidem.')
      return
    }

    setSubmitting(true)
    try {
      const response = await fetch('/api/auth-security', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          acao: 'redefinir_senha_com_codigo',
          email: trimmedEmail,
          code: cleanCode,
          newPassword,
        }),
      })

      const data = (await response.json().catch(() => null)) as {
        ok?: boolean
        message?: string
        error?: string
      } | null

      if (!response.ok || !data?.ok) {
        setError(
          data?.error ||
            'Código inválido, expirado ou limite de 5 tentativas atingido. Confira os números ou solicite um novo código.',
        )
        return
      }

      setDoneMessage(
        data.message ||
          'Senha redefinida com sucesso! Por segurança, outras sessões abertas foram encerradas. Faça login com sua nova senha.',
      )
      setStep('done')
    } catch {
      setError('Não foi possível conectar ao servidor. Verifique sua internet e tente novamente.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <AuthLayout
      title={
        step === 'done'
          ? 'Senha atualizada'
          : step === 'verify'
            ? 'Digite o código e crie sua nova senha'
            : 'Recuperar senha'
      }
      subtitle={
        step === 'done'
          ? 'Sua nova senha já está ativa para entrar no GimPsique.'
          : step === 'verify'
            ? 'Informe o código de 6 dígitos recebido no e-mail e defina uma nova senha segura.'
            : 'Informe o e-mail da sua conta para receber um código de 6 dígitos.'
      }
    >
      {step === 'done' ? (
        <div className="space-y-5">
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-5 text-emerald-950 space-y-2.5">
            <div className="flex items-center gap-2 font-semibold text-sm">
              <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0" />
              <span>Tudo certo!</span>
            </div>
            <p className="text-sm leading-relaxed text-emerald-900">{doneMessage}</p>
          </div>

          <Link to="/login" className="block">
            <Button size="lg" className="w-full">
              Ir para o login
            </Button>
          </Link>
        </div>
      ) : step === 'verify' ? (
        <form onSubmit={handleResetSubmit} className="space-y-4" noValidate>
          <div className="rounded-2xl border border-blue-200 bg-blue-50/70 p-4 text-blue-950 space-y-1.5">
            <p className="text-xs sm:text-sm leading-relaxed">
              {infoMessage || GENERIC_SUCCESS_MESSAGE}
            </p>
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs">
              <span className="font-semibold text-blue-900 break-all">{email.trim().toLowerCase()}</span>
              <button
                type="button"
                onClick={() => {
                  setStep('request')
                  setError(null)
                  setCode('')
                }}
                className="font-semibold text-blue-700 hover:underline cursor-pointer"
              >
                Trocar e-mail
              </button>
            </div>
          </div>

          {error && (
            <Alert tone="error" title="Não foi possível redefinir a senha">
              {error}
            </Alert>
          )}

          <div>
            <div className="flex items-center justify-between gap-2 mb-1">
              <Label htmlFor="reset-code" className="mb-0">
                Código de 6 dígitos
              </Label>
              <button
                type="button"
                onClick={() => void requestCode(true)}
                disabled={cooldown > 0 || resending || submitting}
                className="inline-flex items-center gap-1 text-xs font-semibold text-blue-700 hover:text-blue-800 disabled:text-slate-400 cursor-pointer disabled:cursor-not-allowed"
              >
                {resending ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <RefreshCw className="h-3.5 w-3.5" />
                )}
                {cooldown > 0 ? `Reenviar em ${cooldown}s` : 'Reenviar código'}
              </button>
            </div>
            <div className="relative">
              <KeyRound className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <Input
                id="reset-code"
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                placeholder="000000"
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                disabled={submitting}
                className="pl-10 font-mono text-lg font-bold tracking-[0.25em]"
                required
              />
            </div>
            <p className="mt-1 text-[11px] text-slate-500">
              Válido por 15 minutos • Máximo de 5 tentativas
            </p>
          </div>

          <div>
            <Label htmlFor="new-password">Nova senha (mínimo 9 caracteres)</Label>
            <div className="relative">
              <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <Input
                id="new-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
                placeholder="Misture letras, números e símbolo"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                disabled={submitting}
                className="pl-10 pr-11"
                required
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                className="absolute right-3 top-1/2 -translate-y-1/2 rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600 cursor-pointer"
                aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>

            {newPassword.length > 0 && (
              <div className="mt-2 space-y-1.5">
                <div className="grid grid-cols-4 gap-1.5">
                  {[1, 2, 3, 4].map((level) => (
                    <div
                      key={level}
                      className={`h-1.5 rounded-full transition-colors ${
                        strength.score >= level ? strength.barClass : 'bg-slate-200'
                      }`}
                    />
                  ))}
                </div>
                <p
                  className={`text-xs font-medium ${
                    strength.valid ? 'text-slate-700' : 'text-rose-700'
                  }`}
                >
                  {strength.label}
                </p>
                <div className="grid grid-cols-2 gap-x-3 gap-y-1 text-[11px]">
                  {[
                    { ok: strength.checks.minLength, text: 'Mínimo 9 caracteres' },
                    { ok: strength.checks.hasLetter, text: 'Letras' },
                    { ok: strength.checks.hasNumber, text: 'Números' },
                    { ok: strength.checks.hasSymbol, text: 'Símbolo (@, #, !)' },
                  ].map((item) => (
                    <span
                      key={item.text}
                      className={`inline-flex items-center gap-1 ${
                        item.ok ? 'text-emerald-700 font-medium' : 'text-slate-500'
                      }`}
                    >
                      <Check className={`h-3 w-3 ${item.ok ? 'opacity-100' : 'opacity-30'}`} />
                      {item.text}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div>
            <Label htmlFor="confirm-new-password">Confirmar nova senha</Label>
            <div className="relative">
              <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <Input
                id="confirm-new-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
                placeholder="Digite a nova senha novamente"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                disabled={submitting}
                className="pl-10"
                required
              />
            </div>
          </div>

          <div className="flex items-start gap-2 rounded-xl bg-slate-50 px-3 py-2 text-[11px] text-slate-600">
            <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-blue-700" />
            <span>
              Ao salvar a nova senha, qualquer sessão aberta em outros dispositivos será encerrada
              automaticamente.
            </span>
          </div>

          <Button type="submit" size="lg" className="w-full" disabled={submitting}>
            {submitting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Salvando nova senha...
              </>
            ) : (
              'Redefinir senha'
            )}
          </Button>

          <div className="pt-1 text-center text-sm text-slate-600">
            <Link
              to="/login"
              className="inline-flex items-center gap-1 font-semibold text-blue-700 hover:text-blue-800 hover:underline underline-offset-4"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Voltar para o login
            </Link>
          </div>
        </form>
      ) : (
        <form onSubmit={handleRequestSubmit} className="space-y-5" noValidate>
          {error && (
            <Alert tone="error" title="Verifique o e-mail informado">
              {error}
            </Alert>
          )}

          <div>
            <Label htmlFor="reset-email">E-mail profissional</Label>
            <div className="relative">
              <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <Input
                id="reset-email"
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

          <Button type="submit" size="lg" className="w-full" disabled={submitting}>
            {submitting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Enviando código...
              </>
            ) : (
              'Enviar código de 6 dígitos'
            )}
          </Button>

          {email.trim().includes('@') && (
            <div className="text-center">
              <button
                type="button"
                onClick={() => {
                  setError(null)
                  setInfoMessage(GENERIC_SUCCESS_MESSAGE)
                  setStep('verify')
                }}
                className="text-xs font-semibold text-slate-500 hover:text-blue-700 hover:underline cursor-pointer"
              >
                Já recebi o código de 6 dígitos
              </button>
            </div>
          )}

          <div className="pt-2 text-center text-sm text-slate-600">
            Lembrou sua senha?{' '}
            <Link
              to="/login"
              className="font-semibold text-blue-700 hover:text-blue-800 hover:underline underline-offset-4"
            >
              Voltar para o login
            </Link>
          </div>
        </form>
      )}
    </AuthLayout>
  )
}
