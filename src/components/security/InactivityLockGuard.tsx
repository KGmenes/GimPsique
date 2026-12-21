import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { useLocation } from 'react-router-dom'
import { Clock, Eye, EyeOff, Loader2, Lock, LogOut, ShieldCheck } from 'lucide-react'
import { GimPsiqueLogo } from '@/components/brand/GimPsiqueLogo'
import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Input, Label } from '@/components/ui/input'
import { useAuth } from '@/contexts/AuthContext'
import {
  obterSegurancaInatividade,
  verificarSenhaDesbloqueio,
  type InatividadeSecurityPrefs,
} from '@/lib/accountSecurity'
import {
  ADMIN_LOCK_MINUTES,
  ADMIN_LOGOUT_MINUTES,
  DEFAULT_WARNING_LEAD_MS,
  evaluateInactivityState,
  getLastActivityKey,
  getTabSessionKey,
  INATIVIDADE_PREFS_CHANGED_EVENT,
} from '@/lib/inactivityPolicy'

const SUPER_ADMIN_EMAIL = 'gimeneskevin@gmail.com'
const PUBLIC_PREFIXES = [
  '/login',
  '/cadastro',
  '/esqueci-senha',
  '/redefinir-senha',
  '/agendar/',
  '/confirmar/',
  '/convite-clinica/',
  '/jogos',
]

function isPublicPath(pathname: string): boolean {
  return PUBLIC_PREFIXES.some((prefix) =>
    prefix.endsWith('/')
      ? pathname.startsWith(prefix)
      : pathname === prefix || pathname.startsWith(`${prefix}/`),
  )
}

function isInsideCantinhoGame(pathname: string): boolean {
  if (/^\/cantinho-ludico\/[^/]+/.test(pathname)) return true
  if (typeof document !== 'undefined' && document.querySelector('[data-game-root="true"]')) {
    return true
  }
  return false
}

function formatRemainingPtBr(seconds: number): string {
  if (seconds >= 60) {
    const mins = Math.ceil(seconds / 60)
    return mins === 1 ? '1 minuto' : `${mins} minutos`
  }
  return `${Math.max(1, seconds)}s`
}

export function InactivityLockGuard({ children }: { children: ReactNode }) {
  const location = useLocation()
  const { user, psicologo, signOut } = useAuth()

  const [locked, setLocked] = useState(false)
  const [loggingOutForIdle, setLoggingOutForIdle] = useState(false)
  const [warningInfo, setWarningInfo] = useState<{
    kind: 'lock' | 'logout'
    secondsLeft: number
  } | null>(null)
  const [secondsUntilLogoutWhileLocked, setSecondsUntilLogoutWhileLocked] = useState<number | null>(
    null,
  )
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [unlocking, setUnlocking] = useState(false)
  const [unlockError, setUnlockError] = useState<string | null>(null)
  const [serverPrefs, setServerPrefs] = useState<InatividadeSecurityPrefs | null>(null)

  const lastActivityRef = useRef<number>(Date.now())
  const pendingActionAfterGameRef = useRef<'lock' | 'logout' | null>(null)
  const lockedRef = useRef<boolean>(false)
  const logoutTriggeredRef = useRef<boolean>(false)

  useEffect(() => {
    lockedRef.current = locked
  }, [locked])

  const isAuthenticatedApp = Boolean(user && psicologo && !isPublicPath(location.pathname))
  const normalizedEmail = (psicologo?.email || user?.email || '').trim().toLowerCase()
  const isOwnerAdmin =
    psicologo?.role === 'super_admin' || normalizedEmail === SUPER_ADMIN_EMAIL
  const isAdminArea = location.pathname.startsWith('/admin')

  // Carrega preferências salvas direto do servidor (sem depender de cache do Data API)
  useEffect(() => {
    if (!isAuthenticatedApp || !user?.id) {
      setServerPrefs(null)
      return
    }
    let cancelled = false
    void obterSegurancaInatividade()
      .then((prefs) => {
        if (!cancelled) setServerPrefs(prefs)
      })
      .catch(() => {})

    const onPrefsChanged = (event: Event) => {
      const next = (event as CustomEvent<InatividadeSecurityPrefs>).detail
      if (next) setServerPrefs(next)
    }
    window.addEventListener(INATIVIDADE_PREFS_CHANGED_EVENT, onPrefsChanged)
    return () => {
      cancelled = true
      window.removeEventListener(INATIVIDADE_PREFS_CHANGED_EVENT, onPrefsChanged)
    }
  }, [isAuthenticatedApp, user?.id])

  // Tempos efetivos (Bug25):
  // - Admin: SEMPRE 5 min tranca e 10 min desloga de vez, obrigatório e sem desligar.
  // - Psicólogo comum: escolha salva na conta (tranca + deslogar opcional).
  const { effectiveLockMinutes, effectiveLogoutMinutes } = useMemo(() => {
    if (!isAuthenticatedApp) {
      return { effectiveLockMinutes: 0, effectiveLogoutMinutes: 0 }
    }
    if (isOwnerAdmin || isAdminArea) {
      return {
        effectiveLockMinutes: ADMIN_LOCK_MINUTES,
        effectiveLogoutMinutes: ADMIN_LOGOUT_MINUTES,
      }
    }
    const rawLock = Number(
      serverPrefs?.tranca_inatividade_minutos ?? psicologo?.tranca_inatividade_minutos ?? 15,
    )
    const rawLogout = Number(
      serverPrefs?.deslogar_inatividade_minutos ?? psicologo?.deslogar_inatividade_minutos ?? 0,
    )
    return {
      effectiveLockMinutes: [0, 5, 10, 15, 30].includes(rawLock) ? rawLock : 15,
      effectiveLogoutMinutes: [0, 15, 30, 60, 120].includes(rawLogout) ? rawLogout : 0,
    }
  }, [
    isAuthenticatedApp,
    isOwnerAdmin,
    isAdminArea,
    serverPrefs,
    psicologo?.tranca_inatividade_minutos,
    psicologo?.deslogar_inatividade_minutos,
  ])

  const lastActivityKey = user?.id ? getLastActivityKey(user.id) : null
  const tabSessionKey = user?.id ? getTabSessionKey(user.id) : null

  const readStoredActivity = useCallback((): number | null => {
    if (!lastActivityKey) return null
    try {
      const raw = window.localStorage.getItem(lastActivityKey)
      if (!raw) return null
      const ts = Number(raw)
      return Number.isFinite(ts) && ts > 0 ? ts : null
    } catch {
      return null
    }
  }, [lastActivityKey])

  const persistActivity = useCallback(
    (ts: number) => {
      lastActivityRef.current = ts
      if (!lastActivityKey) return
      try {
        window.localStorage.setItem(lastActivityKey, String(ts))
        if (tabSessionKey) {
          window.sessionStorage.setItem(tabSessionKey, '1')
        }
      } catch {
        // ignore storage errors
      }
    },
    [lastActivityKey, tabSessionKey],
  )

  const executeForcedIdleLogout = useCallback(() => {
    if (logoutTriggeredRef.current) return
    logoutTriggeredRef.current = true
    setLoggingOutForIdle(true)
    setLocked(false)
    setWarningInfo(null)
    void signOut('/login?motivo=inatividade')
  }, [signOut])

  // Checagem imediata ao entrar/reabrir o navegador (nunca sobrescreve timestamp antigo antes de checar!)
  useEffect(() => {
    if (!isAuthenticatedApp || !user?.id) {
      setLocked(false)
      setLoggingOutForIdle(false)
      setWarningInfo(null)
      setSecondsUntilLogoutWhileLocked(null)
      setPassword('')
      setUnlockError(null)
      pendingActionAfterGameRef.current = null
      logoutTriggeredRef.current = false
      return
    }

    const now = Date.now()
    const storedTs = readStoredActivity()
    let hasTabSession = false
    try {
      hasTabSession = Boolean(tabSessionKey && window.sessionStorage.getItem(tabSessionKey))
    } catch {
      hasTabSession = false
    }

    // Regra crítica Bug25 (admin):
    // Fechar e abrir o navegador (sem tab_session na aba) ou voltar após 10+ min NUNCA pode deixar o admin aberto.
    if (isOwnerAdmin) {
      const logoutMs = ADMIN_LOGOUT_MINUTES * 60_000
      const lockMs = ADMIN_LOCK_MINUTES * 60_000
      if (!hasTabSession) {
        executeForcedIdleLogout()
        return
      }
      if (storedTs !== null) {
        const elapsed = now - storedTs
        if (elapsed >= logoutMs) {
          executeForcedIdleLogout()
          return
        }
        if (elapsed >= lockMs) {
          lastActivityRef.current = storedTs
          setLocked(true)
          return
        }
        lastActivityRef.current = storedTs
        return
      }
      persistActivity(now)
      return
    }

    // Psicólogo comum: respeita o tempo salvo mesmo se voltou após hibernação/fechar aba
    if (storedTs !== null) {
      const elapsed = now - storedTs
      const logoutMs = effectiveLogoutMinutes * 60_000
      const lockMs = effectiveLockMinutes * 60_000
      if (logoutMs > 0 && elapsed >= logoutMs) {
        executeForcedIdleLogout()
        return
      }
      if (lockMs > 0 && elapsed >= lockMs) {
        lastActivityRef.current = storedTs
        setLocked(true)
        return
      }
      lastActivityRef.current = storedTs
      return
    }

    persistActivity(now)
  }, [
    isAuthenticatedApp,
    user?.id,
    isOwnerAdmin,
    effectiveLockMinutes,
    effectiveLogoutMinutes,
    readStoredActivity,
    tabSessionKey,
    persistActivity,
    executeForcedIdleLogout,
  ])

  // Se venceu durante um jogo do Cantinho Lúdico (psicólogo comum), executa assim que sair do jogo
  useEffect(() => {
    if (!isAuthenticatedApp) return
    if (pendingActionAfterGameRef.current && !isInsideCantinhoGame(location.pathname)) {
      const pending = pendingActionAfterGameRef.current
      pendingActionAfterGameRef.current = null
      if (pending === 'logout') {
        executeForcedIdleLogout()
      } else {
        setWarningInfo(null)
        setLocked(true)
      }
    }
  }, [location.pathname, isAuthenticatedApp, executeForcedIdleLogout])

  // Loop contínuo de inatividade (continua rodando MESMO com a tela trancada, para escalar para logout!)
  useEffect(() => {
    if (!isAuthenticatedApp || (effectiveLockMinutes <= 0 && effectiveLogoutMinutes <= 0)) {
      setWarningInfo(null)
      setSecondsUntilLogoutWhileLocked(null)
      return
    }

    const lockMs = effectiveLockMinutes * 60_000
    const logoutMs = effectiveLogoutMinutes * 60_000

    let lastMoveTrack = 0
    const recordUserActivity = () => {
      // Enquanto a tela está trancada, mexer o mouse NÃO reseta o tempo de logout!
      if (lockedRef.current || logoutTriggeredRef.current) return
      const now = Date.now()
      persistActivity(now)
      pendingActionAfterGameRef.current = null
      setWarningInfo(null)
    }

    const onPointerMove = () => {
      const now = Date.now()
      if (now - lastMoveTrack < 1500) return
      lastMoveTrack = now
      recordUserActivity()
    }

    const evaluateTimer = () => {
      if (logoutTriggeredRef.current) return
      // Sincroniza com a última atividade mais recente entre abas (localStorage)
      const stored = readStoredActivity()
      if (stored !== null && stored > lastActivityRef.current) {
        lastActivityRef.current = stored
      }

      const elapsedMs = Date.now() - lastActivityRef.current
      const res = evaluateInactivityState({
        elapsedMs,
        lockMs,
        logoutMs,
        warningLeadMs: DEFAULT_WARNING_LEAD_MS,
      })

      const inGame = !isOwnerAdmin && isInsideCantinhoGame(window.location.pathname)

      if (res.action === 'logout') {
        if (inGame) {
          pendingActionAfterGameRef.current = 'logout'
          setWarningInfo(null)
          return
        }
        executeForcedIdleLogout()
        return
      }

      if (lockedRef.current) {
        setSecondsUntilLogoutWhileLocked(res.secondsUntilLogout)
        return
      }

      if (res.action === 'lock') {
        if (inGame) {
          pendingActionAfterGameRef.current = 'lock'
          setWarningInfo(null)
          return
        }
        setWarningInfo(null)
        setUnlockError(null)
        setPassword('')
        setSecondsUntilLogoutWhileLocked(res.secondsUntilLogout)
        setLocked(true)
        return
      }

      if (res.action === 'warn_lock' && !inGame && res.secondsUntilLock !== null) {
        setWarningInfo({ kind: 'lock', secondsLeft: res.secondsUntilLock })
        return
      }

      if (res.action === 'warn_logout' && !inGame && res.secondsUntilLogout !== null) {
        setWarningInfo({ kind: 'logout', secondsLeft: res.secondsUntilLogout })
        return
      }

      setWarningInfo(null)
    }

    const onVisibilityOrFocus = () => {
      if (!document.hidden) {
        evaluateTimer()
      }
    }

    window.addEventListener('pointerdown', recordUserActivity, { passive: true })
    window.addEventListener('keydown', recordUserActivity, { passive: true })
    window.addEventListener('touchstart', recordUserActivity, { passive: true })
    window.addEventListener('scroll', onPointerMove, { passive: true, capture: true })
    window.addEventListener('mousemove', onPointerMove, { passive: true })
    window.addEventListener('focus', onVisibilityOrFocus)
    document.addEventListener('visibilitychange', onVisibilityOrFocus)

    evaluateTimer()
    const intervalId = window.setInterval(evaluateTimer, 1000)

    return () => {
      window.clearInterval(intervalId)
      window.removeEventListener('pointerdown', recordUserActivity)
      window.removeEventListener('keydown', recordUserActivity)
      window.removeEventListener('touchstart', recordUserActivity)
      window.removeEventListener('scroll', onPointerMove, true)
      window.removeEventListener('mousemove', onPointerMove)
      window.removeEventListener('focus', onVisibilityOrFocus)
      document.removeEventListener('visibilitychange', onVisibilityOrFocus)
    }
  }, [
    isAuthenticatedApp,
    isOwnerAdmin,
    effectiveLockMinutes,
    effectiveLogoutMinutes,
    persistActivity,
    readStoredActivity,
    executeForcedIdleLogout,
  ])

  async function handleUnlock(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (unlocking) return

    // Se já estourou o tempo de logout enquanto tentava desbloquear, desloga de vez!
    if (effectiveLogoutMinutes > 0) {
      const elapsed = Date.now() - lastActivityRef.current
      if (elapsed >= effectiveLogoutMinutes * 60_000) {
        executeForcedIdleLogout()
        return
      }
    }

    if (!password) {
      setUnlockError('Digite a senha da sua conta para continuar.')
      return
    }
    setUnlocking(true)
    setUnlockError(null)
    try {
      await verificarSenhaDesbloqueio(password)
      setPassword('')
      setShowPassword(false)
      setUnlockError(null)
      setSecondsUntilLogoutWhileLocked(null)
      persistActivity(Date.now())
      setLocked(false)
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Senha incorreta. Confira com calma e tente novamente.'
      if (/sess[aã]o (encerrada|expirada)/i.test(msg)) {
        executeForcedIdleLogout()
        return
      }
      setUnlockError(msg)
    } finally {
      setUnlocking(false)
    }
  }

  // Checagem síncrona no render: nunca exibe um único frame do admin se o navegador foi reaberto ou expirou
  let adminSessionInvalidNow = false
  if (isAuthenticatedApp && isOwnerAdmin && tabSessionKey) {
    try {
      const hasTabNow = Boolean(window.sessionStorage.getItem(tabSessionKey))
      const rawTsNow = lastActivityKey ? Number(window.localStorage.getItem(lastActivityKey)) : NaN
      const expiredNow =
        Number.isFinite(rawTsNow) &&
        rawTsNow > 0 &&
        Date.now() - rawTsNow >= ADMIN_LOGOUT_MINUTES * 60_000
      if (!hasTabNow || expiredNow) {
        adminSessionInvalidNow = true
      }
    } catch {
      adminSessionInvalidNow = true
    }
  }

  // Enquanto desloga por inatividade, nunca exibe o conteúdo da conta
  if (loggingOutForIdle || adminSessionInvalidNow) {
    return (
      <div className="fixed inset-0 z-[110] flex min-h-screen flex-col items-center justify-center bg-slate-50 px-4 text-center">
        <GimPsiqueLogo size="md" showSubtitle className="mb-5" />
        <div className="flex items-center gap-2 text-sm font-medium text-slate-700">
          <Loader2 className="h-4 w-4 animate-spin text-blue-700" />
          Encerrando sessão por inatividade...
        </div>
      </div>
    )
  }

  return (
    <>
      {/* Quando trancado, todo o conteúdo some da tela mas permanece montado em memória para não perder nada digitado */}
      <div className={locked ? 'hidden' : undefined} aria-hidden={locked || undefined}>
        {children}
      </div>

      {/* Aviso curto 1 minuto antes de trancar (ou antes de deslogar se tranca desligada) */}
      {!locked && warningInfo !== null && (
        <div
          role="status"
          aria-live="polite"
          className="fixed top-3 left-1/2 z-[70] w-[min(480px,calc(100vw-1.5rem))] -translate-x-1/2 rounded-2xl border border-amber-300 bg-amber-50/95 px-4 py-3 text-xs sm:text-sm text-amber-950 shadow-lg backdrop-blur-xs"
        >
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <Clock className="h-4 w-4 shrink-0 text-amber-700" />
              <p className="leading-snug">
                {warningInfo.kind === 'lock'
                  ? 'A tela será trancada por inatividade em '
                  : 'Sua sessão será encerrada por inatividade em '}
                <strong>{formatRemainingPtBr(warningInfo.secondsLeft)}</strong>. Toque em qualquer
                lugar para continuar.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                persistActivity(Date.now())
                setWarningInfo(null)
              }}
              className="shrink-0 rounded-lg bg-amber-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-amber-700 cursor-pointer"
            >
              Continuar
            </button>
          </div>
        </div>
      )}

      {/* Tela cheia de desbloqueio — logo completa e campo de senha */}
      {locked && isAuthenticatedApp && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Tela trancada por inatividade"
          className="fixed inset-0 z-[100] flex min-h-screen flex-col items-center justify-center bg-gradient-to-b from-slate-100 via-white to-blue-50/60 px-4 py-8"
        >
          <div className="mb-6">
            <GimPsiqueLogo size="lg" showSubtitle />
          </div>

          <Card className="w-full max-w-md border-slate-200/90 bg-white shadow-xl">
            <CardContent className="p-6 sm:p-7 space-y-5">
              <div className="text-center space-y-2">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-50 text-blue-700 ring-1 ring-blue-100">
                  <Lock className="h-6 w-6" />
                </div>
                <h1 className="font-display text-xl font-bold text-slate-900">
                  Tela trancada por inatividade
                </h1>
                <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                  Para proteger a conta{' '}
                  <strong className="text-slate-800 break-all">
                    {psicologo?.email || user?.email}
                  </strong>
                  , digite sua senha para voltar exatamente de onde parou.
                </p>
                {secondsUntilLogoutWhileLocked !== null && secondsUntilLogoutWhileLocked > 0 && (
                  <p className="text-[11px] font-medium text-amber-800 bg-amber-50 border border-amber-200/80 rounded-xl px-3 py-1.5">
                    Por segurança, a sessão será encerrada de vez em{' '}
                    <strong>{formatRemainingPtBr(secondsUntilLogoutWhileLocked)}</strong> se
                    continuar parada.
                  </p>
                )}
              </div>

              {unlockError && (
                <Alert tone="error" title="Não foi possível desbloquear">
                  {unlockError}
                </Alert>
              )}

              <form onSubmit={(e) => void handleUnlock(e)} className="space-y-4">
                <div>
                  <Label htmlFor="unlock-password">Senha da conta</Label>
                  <div className="relative">
                    <Input
                      id="unlock-password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="current-password"
                      autoFocus
                      placeholder="Digite sua senha"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      disabled={unlocking}
                      className="pr-10"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                <Button type="submit" disabled={unlocking} className="w-full justify-center">
                  {unlocking ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Verificando senha...
                    </>
                  ) : (
                    <>
                      <ShieldCheck className="h-4 w-4" />
                      Desbloquear tela
                    </>
                  )}
                </Button>
              </form>

              <div className="flex items-center justify-between gap-2 border-t border-slate-100 pt-3 text-xs text-slate-500">
                <span>Nada do que você digitou foi perdido.</span>
                <button
                  type="button"
                  onClick={() => {
                    setLocked(false)
                    void signOut()
                  }}
                  className="inline-flex items-center gap-1 font-semibold text-rose-600 hover:text-rose-700 cursor-pointer shrink-0"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  Sair
                </button>
              </div>
            </CardContent>
          </Card>
        </div>
      )}
    </>
  )
}
