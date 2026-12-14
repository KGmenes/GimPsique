import { useMemo, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  Award,
  Check,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Mail,
  Stethoscope,
  User,
} from 'lucide-react'
import { AuthLayout } from '@/components/auth/AuthLayout'
import { LegalDocumentModal, type LegalDocKind } from '@/components/legal/LegalDocumentModal'
import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Input, Label, Select } from '@/components/ui/input'
import { useAuth } from '@/contexts/AuthContext'
import { evaluatePasswordStrength } from '@/lib/passwordPolicy'
import { cn, formatCrp } from '@/lib/utils'
import { ABORDAGENS_TERAPEUTICAS } from '@/types/database'

export function CadastroPage() {
  const navigate = useNavigate()
  const { signUp } = useAuth()

  const [nome, setNome] = useState('')
  const [email, setEmail] = useState('')
  const [crp, setCrp] = useState('')
  const [abordagem, setAbordagem] = useState<string>(ABORDAGENS_TERAPEUTICAS[0])
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [showConfirm, setShowConfirm] = useState(false)
  const [acceptedTerms, setAcceptedTerms] = useState(false)
  const [legalModalDoc, setLegalModalDoc] = useState<LegalDocKind | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const strength = useMemo(() => evaluatePasswordStrength(password), [password])
  const passwordsMatch = confirmPassword.length > 0 && password === confirmPassword

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)

    if (!nome.trim()) {
      setError('Informe seu nome completo.')
      return
    }

    if (!email.trim() || !email.includes('@')) {
      setError('Informe um endereço de e-mail válido.')
      return
    }

    if (!strength.valid) {
      setError(
        strength.reason ||
          'Use no mínimo 9 caracteres, misturando letras, números e um símbolo, sem sequências óbvias.',
      )
      return
    }

    if (password !== confirmPassword) {
      setError('As senhas digitadas não coincidem.')
      return
    }

    if (!acceptedTerms) {
      setError('Você precisa ler e aceitar os Termos de Uso e a Política de Privacidade para criar sua conta.')
      return
    }

    setSubmitting(true)
    const result = await signUp({
      nome,
      email,
      crp,
      abordagem,
      password,
      acceptedTerms: true,
    })
    setSubmitting(false)

    if (result.error) {
      setError(result.error)
      return
    }

    if (result.requiresEmailConfirmation) {
      navigate('/confirmar-email', { replace: true })
    } else {
      navigate('/', { replace: true })
    }
  }

  return (
    <AuthLayout
      title="Criar conta profissional"
      subtitle="Comece seus 14 dias grátis no GimPsique — sem cartão de crédito."
    >
      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        {error && (
          <Alert tone="error" title="Verifique os dados informados">
            {error}
          </Alert>
        )}

        <div>
          <Label htmlFor="cadastro-nome">Nome completo *</Label>
          <div className="relative">
            <User className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <Input
              id="cadastro-nome"
              type="text"
              autoComplete="name"
              placeholder="Seu nome completo"
              value={nome}
              onChange={(e) => setNome(e.target.value)}
              className="pl-10"
              required
              disabled={submitting}
            />
          </div>
        </div>

        <div>
          <Label htmlFor="cadastro-email">E-mail profissional *</Label>
          <div className="relative">
            <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <Input
              id="cadastro-email"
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
          <Label htmlFor="cadastro-crp">
            CRP <span className="font-normal text-slate-400">(opcional)</span>
          </Label>
          <div className="relative">
            <Award className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <Input
              id="cadastro-crp"
              type="text"
              inputMode="numeric"
              placeholder="06/123456"
              value={crp}
              onChange={(e) => setCrp(formatCrp(e.target.value))}
              className="pl-10"
              disabled={submitting}
            />
          </div>
        </div>

        <div>
          <Label htmlFor="cadastro-abordagem">Abordagem terapêutica</Label>
          <div className="relative">
            <Stethoscope className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <Select
              id="cadastro-abordagem"
              value={abordagem}
              onChange={(e) => setAbordagem(e.target.value)}
              className="pl-10 pr-8"
              disabled={submitting}
            >
              {ABORDAGENS_TERAPEUTICAS.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </Select>
          </div>
        </div>

        <div>
          <Label htmlFor="cadastro-password">Senha * (mínimo 9 caracteres)</Label>
          <div className="relative">
            <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <Input
              id="cadastro-password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="new-password"
              placeholder="Crie uma senha segura"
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

          {password.length > 0 && (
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
                  {password.length}/9+ caracteres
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
          <Label htmlFor="cadastro-confirm">Confirmar senha *</Label>
          <div className="relative">
            <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <Input
              id="cadastro-confirm"
              type={showConfirm ? 'text' : 'password'}
              autoComplete="new-password"
              placeholder="Repita sua senha"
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
              className="absolute right-3 top-1/2 -translate-y-1/2 rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition-colors cursor-pointer"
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

        {/* Aceite obrigatório dos Termos de Uso e Política de Privacidade */}
        <div className="rounded-2xl border border-slate-200/90 bg-slate-50/70 p-3.5">
          <label className="flex items-start gap-2.5 cursor-pointer select-none">
            <input
              id="cadastro-termos"
              type="checkbox"
              checked={acceptedTerms}
              onChange={(e) => setAcceptedTerms(e.target.checked)}
              disabled={submitting}
              required
              className="mt-0.5 h-4 w-4 shrink-0 rounded border-slate-300 text-blue-700 focus:ring-blue-600"
            />
            <span className="text-xs leading-relaxed text-slate-700">
              Li e concordo com os{' '}
              <button
                type="button"
                onClick={(e) => {
                  e.preventDefault()
                  setLegalModalDoc('termos')
                }}
                className="font-semibold text-blue-700 underline underline-offset-2 hover:text-blue-900 cursor-pointer"
              >
                Termos de Uso
              </button>{' '}
              e a{' '}
              <button
                type="button"
                onClick={(e) => {
                  e.preventDefault()
                  setLegalModalDoc('privacidade')
                }}
                className="font-semibold text-blue-700 underline underline-offset-2 hover:text-blue-900 cursor-pointer"
              >
                Política de Privacidade
              </button>
              .
            </span>
          </label>
        </div>

        <Button
          type="submit"
          size="lg"
          className="w-full mt-2"
          disabled={submitting || !acceptedTerms}
        >
          {submitting ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Criando conta...
            </>
          ) : (
            'Criar conta'
          )}
        </Button>

        <div className="pt-2 text-center text-sm text-slate-600">
          Já tem conta?{' '}
          <Link
            to="/login"
            className="font-semibold text-blue-700 hover:text-blue-800 hover:underline underline-offset-4"
          >
            Faça login
          </Link>
        </div>
      </form>

      <LegalDocumentModal
        doc={legalModalDoc}
        onClose={() => setLegalModalDoc(null)}
        onSwitchDoc={(next) => setLegalModalDoc(next)}
      />
    </AuthLayout>
  )
}
