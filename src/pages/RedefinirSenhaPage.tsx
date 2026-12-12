import { useMemo, useState, type FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { ArrowLeft, Check, CheckCircle2, Eye, EyeOff, Loader2, Lock } from 'lucide-react'
import { AuthLayout } from '@/components/auth/AuthLayout'
import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Input, Label } from '@/components/ui/input'
import { evaluatePasswordStrength } from '@/lib/passwordPolicy'
import { cn } from '@/lib/utils'

export function RedefinirSenhaPage() {
  const [searchParams] = useSearchParams()
  const token = (searchParams.get('token') ?? '').trim()
  const urlError = searchParams.get('error')

  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [showConfirm, setShowConfirm] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(
    urlError
      ? 'Este link de recuperação é inválido, expirou ou já foi utilizado. Solicite um novo link.'
      : null,
  )
  const [success, setSuccess] = useState(false)

  const strength = useMemo(() => evaluatePasswordStrength(newPassword), [newPassword])
  const passwordsMatch = confirmPassword.length > 0 && newPassword === confirmPassword

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)

    if (!token) {
      setError(
        'Link de recuperação incompleto ou expirado. Solicite um novo link na tela "Esqueci minha senha".',
      )
      return
    }

    if (!strength.valid) {
      setError(
        strength.reason ||
          'Use no mínimo 9 caracteres, misturando letras, números e um símbolo, sem sequências óbvias.',
      )
      return
    }

    if (newPassword !== confirmPassword) {
      setError('As senhas digitadas não coincidem.')
      return
    }

    setSubmitting(true)
    try {
      const response = await fetch('/api/auth-security', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          acao: 'redefinir_senha',
          token,
          newPassword,
        }),
      })
      const data = (await response.json().catch(() => null)) as {
        ok?: boolean
        error?: string
      } | null

      if (!response.ok || !data?.ok) {
        setError(
          data?.error ||
            'Este link de recuperação é inválido, expirou ou já foi utilizado. Solicite um novo link.',
        )
        return
      }

      setSuccess(true)
    } catch {
      setError('Não foi possível conectar ao servidor. Tente novamente.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <AuthLayout
      title="Definir nova senha"
      subtitle="Escolha uma senha forte com letras, números e pelo menos um símbolo."
    >
      {success ? (
        <div className="space-y-5">
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-5 text-emerald-950 space-y-2">
            <div className="flex items-center gap-2 font-semibold text-sm">
              <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0" />
              <span>Senha redefinida com sucesso!</span>
            </div>
            <p className="text-sm text-emerald-900">
              Sua nova senha já está ativa e este link de recuperação foi invalidado por segurança.
            </p>
          </div>

          <Link to="/login" className="block">
            <Button size="lg" className="w-full">
              Ir para o login
            </Button>
          </Link>
        </div>
      ) : !token || urlError ? (
        <div className="space-y-5">
          <Alert tone="error" title="Link inválido ou expirado">
            {error ||
              'Este link de recuperação é inválido, expirou ou já foi utilizado. Solicite um novo link.'}
          </Alert>

          <div className="flex flex-col gap-2.5">
            <Link to="/esqueci-senha" className="block">
              <Button size="lg" className="w-full">
                Solicitar novo link
              </Button>
            </Link>
            <Link to="/login" className="block">
              <Button variant="outline" size="lg" className="w-full">
                <ArrowLeft className="h-4 w-4" />
                Voltar para o login
              </Button>
            </Link>
          </div>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          {error && (
            <Alert tone="error" title="Não foi possível redefinir a senha">
              <div className="space-y-2">
                <p>{error}</p>
                {error.toLowerCase().includes('novo link') && (
                  <Link
                    to="/esqueci-senha"
                    className="inline-block text-xs font-semibold underline underline-offset-2"
                  >
                    Solicitar um novo link de recuperação
                  </Link>
                )}
              </div>
            </Alert>
          )}

          <div>
            <Label htmlFor="redef-password">Nova senha * (mínimo 9 caracteres)</Label>
            <div className="relative">
              <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <Input
                id="redef-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
                placeholder="Crie uma senha forte"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="pl-10 pr-11"
                required
                disabled={submitting}
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                className="absolute right-3 top-1/2 -translate-y-1/2 rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
                aria-label={showPassword ? 'Ocultar senha' : 'Exibir senha'}
                tabIndex={-1}
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>

            {newPassword.length > 0 && (
              <div className="mt-2 space-y-2">
                <div className="grid grid-cols-4 gap-1.5">
                  {[1, 2, 3, 4].map((step) => (
                    <div
                      key={step}
                      className={cn(
                        'h-1.5 rounded-full transition-colors duration-200',
                        strength.score >= step ? strength.barClass : 'bg-slate-200',
                      )}
                    />
                  ))}
                </div>
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span
                    className={cn(
                      'font-medium',
                      strength.valid ? 'text-slate-600' : 'text-rose-600',
                    )}
                  >
                    {strength.label}
                  </span>
                  <span
                    className={cn(
                      'inline-flex items-center gap-1 font-medium shrink-0',
                      strength.checks.minLength ? 'text-emerald-600' : 'text-slate-400',
                    )}
                  >
                    <Check className="h-3.5 w-3.5" />
                    {newPassword.length}/9+ caracteres
                  </span>
                </div>
                <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px]">
                  {[
                    { ok: strength.checks.hasLetter, label: 'Letras' },
                    { ok: strength.checks.hasNumber, label: 'Números' },
                    { ok: strength.checks.hasSymbol, label: 'Símbolo (@, #, !)' },
                    { ok: strength.checks.notWeakPattern, label: 'Sem sequências óbvias' },
                  ].map((item) => (
                    <span
                      key={item.label}
                      className={cn(
                        'inline-flex items-center gap-1',
                        item.ok ? 'text-emerald-700 font-medium' : 'text-slate-500',
                      )}
                    >
                      <Check className={cn('h-3 w-3', item.ok ? 'opacity-100' : 'opacity-30')} />
                      {item.label}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div>
            <Label htmlFor="redef-confirm">Confirmar nova senha *</Label>
            <div className="relative">
              <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <Input
                id="redef-confirm"
                type={showConfirm ? 'text' : 'password'}
                autoComplete="new-password"
                placeholder="Repita a nova senha"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className={cn(
                  'pl-10 pr-11',
                  confirmPassword.length > 0 &&
                    !passwordsMatch &&
                    'border-rose-300 focus:border-rose-500 focus:ring-rose-100',
                )}
                required
                disabled={submitting}
              />
              <button
                type="button"
                onClick={() => setShowConfirm((prev) => !prev)}
                className="absolute right-3 top-1/2 -translate-y-1/2 rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
                aria-label={showConfirm ? 'Ocultar confirmação' : 'Exibir confirmação'}
                tabIndex={-1}
              >
                {showConfirm ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
            {confirmPassword.length > 0 && (
              <p
                className={cn(
                  'mt-1 text-xs font-medium',
                  passwordsMatch ? 'text-emerald-600' : 'text-rose-600',
                )}
              >
                {passwordsMatch ? 'Senhas conferem.' : 'As senhas não coincidem.'}
              </p>
            )}
          </div>

          <Button type="submit" size="lg" className="w-full mt-2" disabled={submitting}>
            {submitting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Salvando nova senha...
              </>
            ) : (
              'Salvar nova senha'
            )}
          </Button>
        </form>
      )}
    </AuthLayout>
  )
}
