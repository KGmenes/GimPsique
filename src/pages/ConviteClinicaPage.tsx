import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import {
  Building2,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  ShieldCheck,
  UserPlus,
} from 'lucide-react'
import { AuthLayout } from '@/components/auth/AuthLayout'
import { LegalDocumentModal, type LegalDocKind } from '@/components/legal/LegalDocumentModal'
import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Input, Label } from '@/components/ui/input'
import { useAuth } from '@/contexts/AuthContext'
import { aceitarConviteClinica, consultarConvitePublico } from '@/lib/clinicaApi'
import { evaluatePasswordStrength } from '@/lib/passwordPolicy'
import { cn } from '@/lib/utils'

interface ConvitePublicInfo {
  clinica_nome: string
  convidado_por_nome: string
  email: string
  email_mascarado: string
  nome_sugerido: string
  papel: 'psicologo_afiliado' | 'secretaria'
  expires_at: string
  ja_tem_conta: boolean
}

export function ConviteClinicaPage() {
  const { token = '' } = useParams<{ token: string }>()
  const navigate = useNavigate()
  const { user, signIn, signUp, signOut, refreshProfile } = useAuth()

  const [loading, setLoading] = useState(true)
  const [convite, setConvite] = useState<ConvitePublicInfo | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)

  const [authTab, setAuthTab] = useState<'criar' | 'entrar'>('criar')
  const [nome, setNome] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [acceptedTerms, setAcceptedTerms] = useState(false)
  const [legalDoc, setLegalDoc] = useState<LegalDocKind | null>(null)

  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [successMessage, setSuccessMessage] = useState<string | null>(null)

  const strength = useMemo(() => evaluatePasswordStrength(password), [password])

  useEffect(() => {
    if (!token.trim()) {
      setLoadError('Link de convite inválido ou incompleto.')
      setLoading(false)
      return
    }
    let cancelled = false
    setLoading(true)
    setLoadError(null)
    void consultarConvitePublico(token.trim())
      .then((res) => {
        if (cancelled) return
        setConvite(res.convite)
        setNome(res.convite.nome_sugerido || '')
        setAuthTab(res.convite.ja_tem_conta ? 'entrar' : 'criar')
      })
      .catch((err) => {
        if (cancelled) return
        setLoadError(
          err instanceof Error ? err.message : 'Não foi possível validar este convite agora.',
        )
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [token])

  const loggedMatchesInvite = Boolean(
    user && convite && user.email.trim().toLowerCase() === convite.email.trim().toLowerCase(),
  )

  async function finalizeAccept() {
    const res = await aceitarConviteClinica(token.trim())
    await refreshProfile()
    setSuccessMessage(res.mensagem)
    window.setTimeout(() => {
      navigate(res.papel === 'secretaria' ? '/' : '/clinica', { replace: true })
    }, 1500)
  }

  async function handleAcceptWhenLogged() {
    setError(null)
    setSubmitting(true)
    try {
      await finalizeAccept()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível aceitar o convite agora.')
    } finally {
      setSubmitting(false)
    }
  }

  async function handleFormSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!convite) return
    setError(null)

    if (authTab === 'criar') {
      if (!nome.trim() || nome.trim().length < 2) {
        setError('Informe seu nome completo.')
        return
      }
      if (!strength.valid) {
        setError(
          strength.reason ||
            'Escolha uma senha forte (mínimo 9 caracteres com letras, números e símbolo).',
        )
        return
      }
      if (password !== confirmPassword) {
        setError('As senhas digitadas não coincidem.')
        return
      }
      if (!acceptedTerms) {
        setError('Marque que leu e concorda com os Termos de Uso e a Política de Privacidade.')
        return
      }
    } else if (!password) {
      setError('Digite a senha da sua conta GimPsique.')
      return
    }

    setSubmitting(true)
    try {
      if (authTab === 'criar') {
        const res = await signUp({
          nome: nome.trim(),
          email: convite.email,
          password,
          acceptedTerms: true,
        })
        if (res.error) {
          setError(res.error)
          return
        }
      } else {
        const res = await signIn(convite.email, password)
        if (res.error) {
          setError(res.error)
          return
        }
      }
      await finalizeAccept()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível concluir o acesso agora.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <AuthLayout
      title={convite ? `Convite da clínica ${convite.clinica_nome}` : 'Convite de clínica'}
      subtitle="Acesso individual com login e senha próprios — nunca senha compartilhada."
    >
      {loading ? (
        <div className="flex items-center justify-center gap-2 py-8 text-sm text-slate-600">
          <Loader2 className="h-4 w-4 animate-spin text-blue-700" />
          Conferindo convite...
        </div>
      ) : loadError || !convite ? (
        <div className="space-y-4">
          <Alert tone="error" title="Convite indisponível">
            {loadError || 'Este convite não está mais válido.'}
          </Alert>
          <Link to="/login" className="block">
            <Button variant="outline" className="w-full justify-center">
              Ir para a tela de login
            </Button>
          </Link>
        </div>
      ) : successMessage ? (
        <div className="space-y-4 text-center py-4">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-700">
            <CheckCircle2 className="h-6 w-6" />
          </div>
          <p className="text-sm font-semibold text-slate-900">{successMessage}</p>
          <p className="text-xs text-slate-500">Abrindo o GimPsique...</p>
        </div>
      ) : (
        <div className="space-y-5">
          <div className="rounded-2xl border border-blue-100 bg-blue-50/70 p-4 space-y-2 text-xs sm:text-sm text-blue-950">
            <div className="flex items-center gap-2 font-semibold text-blue-900">
              <Building2 className="h-4 w-4 shrink-0 text-blue-700" />
              <span>Clínica {convite.clinica_nome}</span>
            </div>
            <p className="text-xs text-slate-700 leading-relaxed">
              <strong>{convite.convidado_por_nome}</strong> convidou você como{' '}
              <strong>
                {convite.papel === 'secretaria'
                  ? 'Secretária / Recepção (acesso gratuito)'
                  : 'Psicólogo(a) afiliado(a)'}
              </strong>{' '}
              para o e-mail <strong>{convite.email}</strong>.
            </p>
            <div className="flex items-start gap-2 rounded-xl bg-white/80 p-2.5 text-[11px] text-slate-600">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
              <span>
                {convite.papel === 'secretaria'
                  ? 'Você verá apenas agenda para marcar, remarcar e confirmar presença, nome/telefone dos pacientes e pagamentos — nunca prontuários ou anotações clínicas.'
                  : 'Sigilo absoluto: só você vê seus pacientes, prontuários, evoluções e financeiro. A clínica e colegas nunca veem seus prontuários. Os 14 dias grátis valem uma vez para a clínica na entrada da conta principal (sem teste grátis separado por convidado).'}
              </span>
            </div>
          </div>

          {error && (
            <Alert tone="error" title="Não foi possível continuar">
              {error}
            </Alert>
          )}

          {user && !loggedMatchesInvite ? (
            <div className="space-y-3 rounded-2xl border border-amber-200 bg-amber-50/70 p-4 text-xs text-amber-950">
              <p>
                Você está logado(a) com <strong>{user.email}</strong>, mas este convite é para{' '}
                <strong>{convite.email}</strong>. Saia da conta atual para entrar ou criar o acesso
                com o e-mail convidado.
              </p>
              <Button
                variant="outline"
                className="w-full justify-center"
                onClick={() => void signOut(`/convite-clinica/${token}`)}
              >
                Sair desta conta e usar {convite.email}
              </Button>
            </div>
          ) : loggedMatchesInvite ? (
            <Button
              size="lg"
              className="w-full justify-center"
              disabled={submitting}
              onClick={() => void handleAcceptWhenLogged()}
            >
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Conectando à clínica...
                </>
              ) : (
                <>
                  <UserPlus className="h-4 w-4" />
                  Aceitar convite e entrar na clínica
                </>
              )}
            </Button>
          ) : (
            <form onSubmit={(e) => void handleFormSubmit(e)} className="space-y-4">
              <div className="grid grid-cols-2 gap-2 rounded-xl bg-slate-100 p-1 text-xs font-semibold">
                <button
                  type="button"
                  onClick={() => {
                    setAuthTab('criar')
                    setError(null)
                  }}
                  className={cn(
                    'rounded-lg py-2 transition-colors cursor-pointer',
                    authTab === 'criar' ? 'bg-white text-blue-800 shadow-xs' : 'text-slate-600',
                  )}
                >
                  Criar meu login e senha
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAuthTab('entrar')
                    setError(null)
                  }}
                  className={cn(
                    'rounded-lg py-2 transition-colors cursor-pointer',
                    authTab === 'entrar' ? 'bg-white text-blue-800 shadow-xs' : 'text-slate-600',
                  )}
                >
                  Já tenho conta
                </button>
              </div>

              <div>
                <Label htmlFor="convite-email">E-mail do convite</Label>
                <Input id="convite-email" value={convite.email} disabled className="bg-slate-50" />
              </div>

              {authTab === 'criar' && (
                <div>
                  <Label htmlFor="convite-nome">Seu nome completo</Label>
                  <Input
                    id="convite-nome"
                    value={nome}
                    onChange={(e) => setNome(e.target.value)}
                    placeholder="Como você prefere aparecer no sistema"
                    required
                  />
                </div>
              )}

              <div>
                <Label htmlFor="convite-senha">
                  {authTab === 'criar' ? 'Escolha sua senha pessoal' : 'Sua senha do GimPsique'}
                </Label>
                <div className="relative">
                  <Input
                    id="convite-senha"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete={authTab === 'criar' ? 'new-password' : 'current-password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={authTab === 'criar' ? 'Mínimo 9 caracteres com símbolo' : 'Digite sua senha'}
                    className="pr-10"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                    aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
                {authTab === 'criar' && password.length > 0 && (
                  <p
                    className={cn(
                      'mt-1 text-[11px] font-medium',
                      strength.valid ? 'text-emerald-700' : 'text-amber-700',
                    )}
                  >
                    {strength.valid
                      ? 'Senha forte pronta para uso.'
                      : strength.reason || 'Use letras, números e símbolo (mínimo 9 caracteres).'}
                  </p>
                )}
              </div>

              {authTab === 'criar' && (
                <>
                  <div>
                    <Label htmlFor="convite-senha-conf">Repita sua senha</Label>
                    <Input
                      id="convite-senha-conf"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Digite a mesma senha novamente"
                      required
                    />
                  </div>

                  <label className="flex items-start gap-2.5 text-xs text-slate-600 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={acceptedTerms}
                      onChange={(e) => setAcceptedTerms(e.target.checked)}
                      className="mt-0.5 h-4 w-4 rounded border-slate-300 text-blue-700"
                    />
                    <span className="leading-relaxed">
                      Li e concordo com os{' '}
                      <button
                        type="button"
                        onClick={() => setLegalDoc('termos')}
                        className="font-semibold text-blue-700 underline cursor-pointer"
                      >
                        Termos de Uso
                      </button>{' '}
                      e a{' '}
                      <button
                        type="button"
                        onClick={() => setLegalDoc('privacidade')}
                        className="font-semibold text-blue-700 underline cursor-pointer"
                      >
                        Política de Privacidade
                      </button>
                      .
                    </span>
                  </label>
                </>
              )}

              <Button type="submit" size="lg" disabled={submitting} className="w-full justify-center">
                {submitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Ativando seu acesso...
                  </>
                ) : (
                  <>
                    <Lock className="h-4 w-4" />
                    {authTab === 'criar' ? 'Criar meu acesso e entrar na clínica' : 'Entrar e aceitar convite'}
                  </>
                )}
              </Button>
            </form>
          )}
        </div>
      )}

      <LegalDocumentModal
        doc={legalDoc}
        onClose={() => setLegalDoc(null)}
        onSwitchDoc={(next) => setLegalDoc(next)}
      />
    </AuthLayout>
  )
}
