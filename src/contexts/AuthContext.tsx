import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import { SITE_CONFIG } from '@/config/siteConfig'
import {
  avaliarSenhaLoginAdmin,
  consultarStatusSeguranca2FA,
  encerrarSessao2FA,
  type TwoFactorSecurityStatus,
} from '@/lib/accountSecurity'
import {
  clearInactivitySessionKeys,
  markFreshLoginSession,
} from '@/lib/inactivityPolicy'
import { getAuthBearerToken, isNeonConfigured, neon } from '@/lib/neon'
import { validateNewPassword } from '@/lib/passwordPolicy'
import type { Psicologo } from '@/types/database'

export interface AuthUser {
  id: string
  email: string
  name: string
}

export interface SignUpInput {
  nome: string
  email: string
  crp?: string
  abordagem?: string
  password: string
  acceptedTerms?: boolean
}

interface AuthResult {
  error: string | null
  retryAfterSeconds?: number
  requiresEmailConfirmation?: boolean
}

interface AuthContextValue {
  user: AuthUser | null
  psicologo: Psicologo | null
  loading: boolean
  twoFactorStatus: TwoFactorSecurityStatus | null
  twoFactorLoading: boolean
  signIn: (email: string, password: string) => Promise<AuthResult>
  signUp: (input: SignUpInput) => Promise<AuthResult>
  signOut: (redirectTo?: string) => Promise<void>
  refreshProfile: () => Promise<void>
  refreshTwoFactorStatus: () => Promise<void>
}

const AuthContext = createContext<AuthContextValue | null>(null)
const LOGGED_OUT_FLAG_KEY = 'gimpsique:logged_out'
const DRAFT_KEY_PREFIX = 'gimpsique:draft-'

function clearDraftStorage(keepSuffix?: string) {
  const stores: Storage[] = []
  try {
    stores.push(window.sessionStorage)
  } catch {
    // ignore
  }
  try {
    stores.push(window.localStorage)
  } catch {
    // ignore
  }

  for (const store of stores) {
    try {
      const keysToRemove: string[] = []
      for (let i = 0; i < store.length; i += 1) {
        const key = store.key(i)
        if (!key) continue
        if (key.startsWith(DRAFT_KEY_PREFIX)) {
          if (!keepSuffix || !key.endsWith(`:${keepSuffix}`)) {
            keysToRemove.push(key)
          }
        }
      }
      for (const k of keysToRemove) {
        store.removeItem(k)
      }
    } catch {
      // ignore storage errors
    }
  }
}

function translateAuthError(rawMessage?: string | null): string {
  if (!rawMessage) {
    return 'Não foi possível concluir a autenticação. Tente novamente.'
  }

  const msg = rawMessage.toLowerCase()

  if (
    msg.includes('invalid email or password') ||
    msg.includes('invalid credentials') ||
    msg.includes('wrong password') ||
    msg.includes('user not found') ||
    msg.includes('unauthorized') ||
    msg.includes('401') ||
    msg.includes('credential')
  ) {
    return 'E-mail ou senha incorretos. Verifique seus dados e tente novamente.'
  }

  if (
    msg.includes('already exists') ||
    msg.includes('duplicate') ||
    msg.includes('user_already_exists')
  ) {
    return 'Já existe uma conta cadastrada com este e-mail. Tente fazer login.'
  }

  if (msg.includes('password') && (msg.includes('short') || msg.includes('length'))) {
    return 'A senha deve conter no mínimo 9 caracteres.'
  }

  if (msg.includes('invalid email')) {
    return 'Informe um endereço de e-mail válido.'
  }

  if (msg.includes('network') || msg.includes('failed to fetch')) {
    return 'Sem conexão com o servidor de autenticação. Verifique sua internet e tente novamente.'
  }

  if (msg.includes('too many requests') || msg.includes('rate limit')) {
    return 'Muitas tentativas em sequência. Aguarde alguns instantes e tente novamente.'
  }

  return rawMessage
}

function extractUserFromSession(sessionData: unknown): AuthUser | null {
  if (!sessionData || typeof sessionData !== 'object') return null
  const record = sessionData as Record<string, unknown>
  const rawUser = (record.user ?? null) as Record<string, unknown> | null

  if (!rawUser || typeof rawUser !== 'object') return null
  const id = typeof rawUser.id === 'string' ? rawUser.id : ''
  const email = typeof rawUser.email === 'string' ? rawUser.email : ''
  const name = typeof rawUser.name === 'string' ? rawUser.name : ''

  if (!id || !email) return null
  return { id, email, name }
}

async function fetchOrCreatePsicologo(
  authUser: AuthUser,
  extra?: {
    nome?: string
    crp?: string
    abordagem?: string
    isNewSignup?: boolean
    acceptedTerms?: boolean
  },
): Promise<Psicologo | null> {
  const { data: existing, error: selectError } = await neon
    .from('psicologos')
    .select('*')
    .eq('auth_user_id', authUser.id)
    .maybeSingle()

  if (!selectError && existing) {
    return existing as Psicologo
  }

  const nome = (extra?.nome || authUser.name || authUser.email.split('@')[0]).trim()
  const crp = extra?.crp?.trim() || null
  const abordagem = extra?.abordagem?.trim() || null

  const trialEnd = new Date()
  trialEnd.setDate(trialEnd.getDate() + SITE_CONFIG.trialDays)
  const trialAteIso = trialEnd.toISOString().slice(0, 10)
  const trialEndsAtIso = trialEnd.toISOString()
  const nowIso = new Date().toISOString()

  const { data: inserted, error: insertError } = await neon
    .from('psicologos')
    .insert({
      auth_user_id: authUser.id,
      nome,
      email: authUser.email,
      crp,
      abordagem,
      status_conta: 'ativo',
      status_assinatura: 'trial',
      plano_nome: SITE_CONFIG.planName,
      valor_mensalidade: SITE_CONFIG.planPriceBrl,
      trial_ate: trialAteIso,
      trial_ends_at: trialEndsAtIso,
      termos_aceitos_em: extra?.acceptedTerms ? nowIso : null,
      termos_versao: SITE_CONFIG.termsVersion,
      // Novas contas criadas pelo cadastro exigem confirmação do e-mail por código de 6 dígitos
      email_confirmado: extra?.isNewSignup ? false : true,
      email_confirmado_em: extra?.isNewSignup ? null : nowIso,
    })
    .select('*')
    .single()

  if (!insertError && inserted) {
    return inserted as Psicologo
  }

  // Fallback caso já exista registro criado concorrentemente
  const { data: retryData } = await neon
    .from('psicologos')
    .select('*')
    .eq('auth_user_id', authUser.id)
    .maybeSingle()

  return (retryData as Psicologo | null) ?? null
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null)
  const [psicologo, setPsicologo] = useState<Psicologo | null>(null)
  const [loading, setLoading] = useState(true)
  const [twoFactorStatus, setTwoFactorStatus] = useState<TwoFactorSecurityStatus | null>(null)
  const [twoFactorLoading, setTwoFactorLoading] = useState(false)

  const refreshTwoFactorStatus = useCallback(async () => {
    if (!isNeonConfigured) {
      setTwoFactorStatus(null)
      setTwoFactorLoading(false)
      return
    }
    setTwoFactorLoading(true)
    try {
      const status = await consultarStatusSeguranca2FA()
      setTwoFactorStatus(status)
    } catch {
      // Se falhar, mantém estado seguro (admin continuará bloqueado no servidor se não verificado)
      setTwoFactorStatus(null)
    } finally {
      setTwoFactorLoading(false)
    }
  }, [])

  const syncSession = useCallback(async () => {
    if (!isNeonConfigured) {
      setUser(null)
      setPsicologo(null)
      setLoading(false)
      return
    }

    try {
      const response = await neon.auth.getSession()
      const currentUser = extractUserFromSession(response?.data)

      if (!currentUser) {
        setUser(null)
        setPsicologo(null)
        setTwoFactorStatus(null)
        return
      }

      setUser(currentUser)
      const profile = await fetchOrCreatePsicologo(currentUser)
      setPsicologo(profile)
      if (profile) {
        await refreshTwoFactorStatus()
      }
    } catch {
      setUser(null)
      setPsicologo(null)
      setTwoFactorStatus(null)
    } finally {
      setLoading(false)
    }
  }, [refreshTwoFactorStatus])

  useEffect(() => {
    void syncSession()
  }, [syncSession])

  // Garante que o botão Voltar do navegador (bfcache) após logout nunca exiba telas internas em cache
  useEffect(() => {
    function handlePageShow(event: PageTransitionEvent) {
      let loggedOutFlag = false
      try {
        loggedOutFlag = window.sessionStorage.getItem(LOGGED_OUT_FLAG_KEY) === '1'
      } catch {
        // ignore
      }
      if (event.persisted || loggedOutFlag) {
        void syncSession().then(() => {
          const path = window.location.pathname
          const isPublic =
            path === '/' ||
            path === '/login' ||
            path === '/cadastro' ||
            path === '/esqueci-senha' ||
            path === '/redefinir-senha' ||
            path.startsWith('/agendar/') ||
            path.startsWith('/confirmar/') ||
            path.startsWith('/jogos/')
          if (loggedOutFlag && !isPublic) {
            window.location.replace('/login')
          }
        })
      }
    }
    window.addEventListener('pageshow', handlePageShow)
    return () => window.removeEventListener('pageshow', handlePageShow)
  }, [syncSession])

  const signIn = useCallback(async (email: string, password: string): Promise<AuthResult> => {
    if (!isNeonConfigured) {
      return {
        error:
          'Neon não configurado. Verifique VITE_NEON_AUTH_URL e VITE_NEON_DATA_API_URL no arquivo .env.',
      }
    }

    const normalizedEmail = email.trim().toLowerCase()

    // 1. Verifica limite progressivo por conta e por origem antes de tentar autenticar
    try {
      const checkRes = await fetch('/api/auth-security', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ acao: 'verificar_login', email: normalizedEmail }),
      })
      if (checkRes.status === 429) {
        const data = (await checkRes.json().catch(() => null)) as {
          error?: string
          retry_after_seconds?: number
        } | null
        return {
          error:
            data?.error ||
            'Muitas tentativas de acesso em sequência. Por segurança, aguarde alguns instantes e tente novamente.',
          retryAfterSeconds:
            typeof data?.retry_after_seconds === 'number' ? data.retry_after_seconds : 30,
        }
      }
    } catch {
      // Se o endpoint auxiliar estiver temporariamente indisponível, continua com o Neon Auth
    }

    const recordFailureAndBuildResult = async (rawMessage?: string | null): Promise<AuthResult> => {
      try {
        const failRes = await fetch('/api/auth-security', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ acao: 'registrar_falha_login', email: normalizedEmail }),
        })
        if (failRes.status === 429) {
          const failData = (await failRes.json().catch(() => null)) as {
            error?: string
            retry_after_seconds?: number
          } | null
          return {
            error:
              failData?.error ||
              'Muitas tentativas de acesso em sequência. Por segurança, aguarde alguns instantes e tente novamente.',
            retryAfterSeconds:
              typeof failData?.retry_after_seconds === 'number'
                ? failData.retry_after_seconds
                : 30,
          }
        }
      } catch {
        // fallback para mensagem genérica padrão
      }
      return { error: translateAuthError(rawMessage) }
    }

    try {
      // Garante que cada novo login comece sem sessão 2FA herdada
      await encerrarSessao2FA()
      setTwoFactorStatus(null)

      let signInErrorMessage: string | null = null
      let signInFailed = false
      try {
        const signInResult = await neon.auth.signIn.email({
          email: normalizedEmail,
          password,
        })
        if (signInResult?.error) {
          signInFailed = true
          signInErrorMessage =
            typeof signInResult.error.message === 'string'
              ? signInResult.error.message
              : 'invalid credentials'
        }
      } catch (authErr) {
        signInFailed = true
        signInErrorMessage = authErr instanceof Error ? authErr.message : 'invalid credentials'
      }

      if (signInFailed) {
        return await recordFailureAndBuildResult(signInErrorMessage)
      }

      const sessionRes = await neon.auth.getSession()
      const loggedUser = extractUserFromSession(sessionRes?.data)

      if (!loggedUser) {
        return await recordFailureAndBuildResult('invalid credentials')
      }

      const profile = await fetchOrCreatePsicologo(loggedUser)
      try {
        window.sessionStorage.removeItem(LOGGED_OUT_FLAG_KEY)
      } catch {
        // ignore
      }
      clearDraftStorage(loggedUser.id)
      markFreshLoginSession(loggedUser.id)
      setUser(loggedUser)
      setPsicologo(profile)

      // Avalia força da senha para alerta do admin (sem guardar a senha) e consulta status 2FA
      await avaliarSenhaLoginAdmin(password)
      await refreshTwoFactorStatus()

      // 3. Limpa o contador de falhas desta conta após login autenticado
      void getAuthBearerToken().then((token) => {
        if (!token) return
        void fetch('/api/auth-security', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ acao: 'limpar_falhas_login', email: normalizedEmail }),
        }).catch(() => undefined)
      })

      return { error: null }
    } catch (err) {
      const message = err instanceof Error ? err.message : null
      return { error: translateAuthError(message) }
    }
  }, [refreshTwoFactorStatus])

  const signUp = useCallback(async (input: SignUpInput): Promise<AuthResult> => {
    if (!isNeonConfigured) {
      return {
        error:
          'Neon não configurado. Verifique VITE_NEON_AUTH_URL e VITE_NEON_DATA_API_URL no arquivo .env.',
      }
    }

    const nome = input.nome.trim()
    const email = input.email.trim().toLowerCase()

    if (!nome) {
      return { error: 'Informe seu nome completo.' }
    }

    const passwordCheck = validateNewPassword(input.password)
    if (!passwordCheck.valid) {
      return {
        error:
          passwordCheck.reason ||
          'A senha deve ter no mínimo 9 caracteres, misturando letras, números e um símbolo.',
      }
    }

    if (!input.acceptedTerms) {
      return {
        error:
          'Você precisa ler e aceitar os Termos de Uso e a Política de Privacidade para criar sua conta.',
      }
    }

    const finalizeSignupSecurity = async (
      createdProfile: Psicologo | null,
    ): Promise<{ requiresEmailConfirmation: boolean; updatedProfile: Psicologo | null }> => {
      try {
        const token = await getAuthBearerToken()
        if (!token) {
          return { requiresEmailConfirmation: false, updatedProfile: createdProfile }
        }

        // 1. Registra aceite dos termos no servidor com IP e navegador resumido (auditoria admin)
        await fetch('/api/auth-security', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            acao: 'registrar_aceite_termos',
            version: SITE_CONFIG.termsVersion,
          }),
        }).catch(() => {})

        // 2. Tenta enviar código de 6 dígitos; se Resend não estiver configurado ou falhar,
        //    libera o acesso como "e-mail pendente de confirmação" sem travar o cadastro.
        const resp = await fetch('/api/auth-security', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ acao: 'enviar_codigo_confirmacao' }),
        })

        const data = (await resp.json().catch(() => null)) as {
          emailSent?: boolean
          deliveryStatus?: 'enviado' | 'nao_configurado' | 'falha_envio'
        } | null

        const deliveryStatus =
          data?.deliveryStatus ?? (data?.emailSent ? 'enviado' : 'falha_envio')
        const updatedProfile = createdProfile
          ? { ...createdProfile, email_confirmacao_envio_status: deliveryStatus }
          : null

        return {
          requiresEmailConfirmation: Boolean(data?.emailSent),
          updatedProfile,
        }
      } catch {
        return { requiresEmailConfirmation: false, updatedProfile: createdProfile }
      }
    }

    try {
      const { error } = await neon.auth.signUp.email({
        name: nome,
        email,
        password: input.password,
      })

      if (error) {
        return { error: translateAuthError(error.message) }
      }

      const sessionRes = await neon.auth.getSession()
      const createdUser = extractUserFromSession(sessionRes?.data)

      if (!createdUser) {
        // Caso o provedor não inicie sessão automaticamente, tenta login imediato
        const signInRes = await neon.auth.signIn.email({ email, password: input.password })
        if (signInRes.error) {
          return { error: translateAuthError(signInRes.error.message) }
        }
        const retrySession = await neon.auth.getSession()
        const retryUser = extractUserFromSession(retrySession?.data)
        if (!retryUser) {
          return { error: 'Conta criada, mas não foi possível iniciar a sessão. Faça login.' }
        }
        const profile = await fetchOrCreatePsicologo(retryUser, {
          nome,
          crp: input.crp,
          abordagem: input.abordagem,
          isNewSignup: true,
          acceptedTerms: true,
        })
        const sec = await finalizeSignupSecurity(profile)
        markFreshLoginSession(retryUser.id)
        setUser(retryUser)
        setPsicologo(sec.updatedProfile)
        return { error: null, requiresEmailConfirmation: sec.requiresEmailConfirmation }
      }

      const profile = await fetchOrCreatePsicologo(createdUser, {
        nome,
        crp: input.crp,
        abordagem: input.abordagem,
        isNewSignup: true,
        acceptedTerms: true,
      })
      const sec = await finalizeSignupSecurity(profile)
      markFreshLoginSession(createdUser.id)
      setUser(createdUser)
      setPsicologo(sec.updatedProfile)
      return { error: null, requiresEmailConfirmation: sec.requiresEmailConfirmation }
    } catch (err) {
      const message = err instanceof Error ? err.message : null
      return { error: translateAuthError(message) }
    }
  }, [])

  const signOut = useCallback(async (redirectTo?: string) => {
    clearDraftStorage()
    clearInactivitySessionKeys()
    try {
      window.sessionStorage.setItem(LOGGED_OUT_FLAG_KEY, '1')
    } catch {
      // ignore
    }
    try {
      await encerrarSessao2FA()
      await neon.auth.signOut()
    } finally {
      setUser(null)
      setPsicologo(null)
      setTwoFactorStatus(null)
      // Recarrega limpando completamente o estado em memória e substituindo a entrada de histórico
      window.location.replace(redirectTo || '/login')
    }
  }, [])

  const refreshProfile = useCallback(async () => {
    if (!user) return
    const profile = await fetchOrCreatePsicologo(user)
    setPsicologo(profile)
  }, [user])

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      psicologo,
      loading,
      twoFactorStatus,
      twoFactorLoading,
      signIn,
      signUp,
      signOut,
      refreshProfile,
      refreshTwoFactorStatus,
    }),
    [
      user,
      psicologo,
      loading,
      twoFactorStatus,
      twoFactorLoading,
      signIn,
      signUp,
      signOut,
      refreshProfile,
      refreshTwoFactorStatus,
    ],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext)
  if (!ctx) {
    throw new Error('useAuth deve ser utilizado dentro de AuthProvider.')
  }
  return ctx
}
