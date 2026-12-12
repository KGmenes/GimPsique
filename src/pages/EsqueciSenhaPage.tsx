import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft, CheckCircle2, Loader2, Mail } from 'lucide-react'
import { AuthLayout } from '@/components/auth/AuthLayout'
import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Input, Label } from '@/components/ui/input'

const GENERIC_SUCCESS_MESSAGE =
  'Se este e-mail estiver cadastrado, você receberá as instruções para redefinir sua senha em instantes.'

export function EsqueciSenhaPage() {
  const [email, setEmail] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [submittedMessage, setSubmittedMessage] = useState<string | null>(null)

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)

    const trimmed = email.trim().toLowerCase()
    if (!trimmed || !trimmed.includes('@')) {
      setError('Informe um endereço de e-mail válido.')
      return
    }

    setSubmitting(true)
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
      } | null

      if (!response.ok && response.status === 400 && data?.error) {
        setError(data.error)
        return
      }

      // Sempre exibe mensagem genérica sem revelar se a conta existe
      setSubmittedMessage(data?.message || GENERIC_SUCCESS_MESSAGE)
    } catch {
      setError('Não foi possível conectar ao servidor. Verifique sua internet e tente novamente.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <AuthLayout
      title="Recuperar senha"
      subtitle="Informe o e-mail da sua conta para receber um link temporário de uso único."
    >
      {submittedMessage ? (
        <div className="space-y-5">
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-5 text-emerald-950 space-y-2.5">
            <div className="flex items-center gap-2 font-semibold text-sm">
              <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0" />
              <span>Solicitação recebida</span>
            </div>
            <p className="text-sm leading-relaxed text-emerald-900">{submittedMessage}</p>
            <p className="text-xs text-emerald-800/85">
              Verifique também sua caixa de spam ou lixo eletrônico. O link tem validade curta (1
              hora) e pode ser utilizado apenas uma vez.
            </p>
          </div>

          <Link to="/login" className="block">
            <Button variant="outline" size="lg" className="w-full">
              <ArrowLeft className="h-4 w-4" />
              Voltar para o login
            </Button>
          </Link>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-5" noValidate>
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
                Enviando instruções...
              </>
            ) : (
              'Enviar link de recuperação'
            )}
          </Button>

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
