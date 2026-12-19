import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { useLocation } from 'react-router-dom'
import { Clock, Eye, EyeOff, Loader2, Lock, LogOut, ShieldCheck } from 'lucide-react'
import { GimPsiqueLogo } from '@/components/brand/GimPsiqueLogo'
import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Input, Label } from '@/components/ui/input'
import { useAuth } from '@/contexts/AuthContext'
import { verificarSenhaDesbloqueio } from '@/lib/accountSecurity'

const SUPER_ADMIN_EMAIL = 'gimeneskevin@gmail.com'
const WARNING_LEAD_MS = 60_000
const PUBLIC_PREFIXES = ['/login', '/cadastro', '/esqueci-senha', '/redefinir-senha', '/agendar/', '/confirmar/', '/jogos']

function isPublicPath(pathname: string): boolean {
  return PUBLIC_PREFIXES.some((prefix) =>
    prefix.endsWith('/') ? pathname.startsWith(prefix) : pathname === prefix || pathname.startsWith(`${prefix}/`),
  )
}

function isInsideCantinhoGame(pathname: string): boolean {
  // Jogo aberto em tela cheia durante a sessão: /cantinho-ludico/<slug>
  if (/^\/cantinho-ludico\/[^/]+/.test(pathname)) return true
  if (typeof document !== 'undefined' && document.querySelector('[data-game-root="true"]')) {
    return true
  }
  return false
}

export function InactivityLockGuard({ children }: { children: ReactNode }) {
  const location = useLocation()
  const { user, psicologo, signOut } = useAuth()

  const [locked, setLocked] = useState(false)
  const [warningSecondsLeft, setWarningSecondsLeft] = useState<number | null>(null)
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [unlocking, setUnlocking] = useState(false)
  const [unlockError, setUnlockError] = useState<string | null>(null)

  const lastActivityRef = useRef<number>(Date.now())
  const pendingLockAfterGameRef = useRef<boolean>(false)
  const lockedRef = useRef<boolean>(false)

  useEffect(() => {
    lockedRef.current = locked
  }, [locked])

  const isAuthenticatedApp = Boolean(user && psicologo && !isPublicPath(location.pathname))
  const normalizedEmail = (psicologo?.email || user?.email || '').trim().toLowerCase()
  const isOwnerAdmin =
    psicologo?.role === 'super_admin' || normalizedEmail === SUPER_ADMIN_EMAIL
  const isAdminArea = location.pathname.startsWith('/admin')

  // Regra Prompt 25:
  // - Admin: sempre 5 minutos, sem desligar na área de administração.
  // - Psicólogo: escolha salva na conta (5, 10, 15, 30 ou 0 = desligado), padrão 15.
  const effectiveTimeoutMinutes = useMemo(() => {
    if (!isAuthenticatedApp) return 0
    if (isAdminArea || isOwnerAdmin) return 5
    const saved = psicologo?.tranca_inatividade_minutos
    if (saved === 0 || saved === 5 || saved === 10 || saved === 15 || saved === 30) {
      return saved
    }
    return 15
  }, [isAuthenticatedApp, isAdminArea, isOwnerAdmin, psicologo?.tranca_inatividade_minutos])

  const storageKey = user?.id ? `gimpsique:last_activity:${user.id}` : null

  const persistActivity = useCallback(
    (ts: number) => {
      lastActivityRef.current = ts
      if (!storageKey) return
      try {
        window.sessionStorage.setItem(storageKey, String(ts))
      } catch {
        // ignore storage errors
      }
    },
    [storageKey],
  )

  // Ao deslogar ou mudar para rota pública, garante que não fica trancado
  useEffect(() => {
    if (!isAuthenticatedApp) {
      setLocked(false)
      setWarningSecondsLeft(null)
      setPassword('')
      setUnlockError(null)
      pendingLockAfterGameRef.current = false
      return
    }
    persistActivity(Date.now())
  }, [isAuthenticatedApp, persistActivity])

  // Se o tempo venceu durante um jogo do Cantinho Lúdico, tranca assim que sair do jogo
  useEffect(() => {
    if (!isAuthenticatedApp || effectiveTimeoutMinutes <= 0) return
    if (pendingLockAfterGameRef.current && !isInsideCantinhoGame(location.pathname)) {
      pendingLockAfterGameRef.current = false
      setWarningSecondsLeft(null)
      setLocked(true)
    }
  }, [location.pathname, isAuthenticatedApp, effectiveTimeoutMinutes])

  useEffect(() => {
    if (!isAuthenticatedApp || effectiveTimeoutMinutes <= 0) {
      setWarningSecondsLeft(null)
      return
    }

    const timeoutMs = effectiveTimeoutMinutes * 60_000

    // Recupera última atividade salva na sessão (ex.: ao voltar de outra aba)
    if (storageKey) {
      try {
        const stored = Number(window.sessionStorage.getItem(storageKey))
        if (Number.isFinite(stored) && stored > 0) {
          lastActivityRef.current = Math.min(Date.now(), Math.max(stored, lastActivityRef.current))
        }
      } catch {
        // ignore
      }
    }

    let lastMoveTrack = 0
    const recordUserActivity = () => {
      if (lockedRef.current) return
      const now = Date.now()
      persistActivity(now)
      pendingLockAfterGameRef.current = false
      setWarningSecondsLeft(null)
    }

    const onPointerMove = () => {
      const now = Date.now()
      if (now - lastMoveTrack < 1500) return
      lastMoveTrack = now
      recordUserActivity()
    }

    const evaluateTimer = () => {
      if (lockedRef.current) return
      const elapsed = Date.now() - lastActivityRef.current
      const remaining = timeoutMs - elapsed

      if (remaining <= 0) {
        if (isInsideCantinhoGame(window.location.pathname)) {
          // Adia até sair do jogo do Cantinho Lúdico
          pendingLockAfterGameRef.current = true
          setWarningSecondsLeft(null)
          return
        }
        setWarningSecondsLeft(null)
        setUnlockError(null)
        setPassword('')
        setLocked(true)
        return
      }

      if (remaining <= WARNING_LEAD_MS && !isInsideCantinhoGame(window.location.pathname)) {
        setWarningSecondsLeft(Math.max(1, Math.ceil(remaining / 1000)))
      } else {
        setWarningSecondsLeft(null)
      }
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

    const intervalId = window.setInterval(evaluateTimer, 2000)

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
  }, [isAuthenticatedApp, effectiveTimeoutMinutes, persistActivity, storageKey])

  async function handleUnlock(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (unlocking) return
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
      persistActivity(Date.now())
      setLocked(false)
    } catch (err) {
      setUnlockError(
        err instanceof Error
          ? err.message
          : 'Senha incorreta. Confira com calma e tente novamente.',
      )
    } finally {
      setUnlocking(false)
    }
  }

  return (
    <>
      {/* Quando trancado, todo o conteúdo some da tela mas permanece montado em memória para não perder nada digitado */}
      <div className={locked ? 'hidden' : undefined} aria-hidden={locked || undefined}>
        {children}
      </div>

      {/* Aviso discreto 1 minuto antes de trancar (qualquer toque cancela) */}
      {!locked && warningSecondsLeft !== null && (
        <div
          role="status"
          aria-live="polite"
          className="fixed top-3 left-1/2 z-[70] w-[min(460px,calc(100vw-1.5rem))] -translate-x-1/2 rounded-2xl border border-amber-300 bg-amber-50/95 px-4 py-3 text-xs sm:text-sm text-amber-950 shadow-lg backdrop-blur-xs"
        >
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <Clock className="h-4 w-4 shrink-0 text-amber-700" />
              <p className="leading-snug">
                A tela será trancada por inatividade em{' '}
                <strong>
                  {warningSecondsLeft >= 60 ? '1 minuto' : `${warningSecondsLeft}s`}
                </strong>
                . Toque em qualquer lugar para continuar.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                persistActivity(Date.now())
                setWarningSecondsLeft(null)
              }}
              className="shrink-0 rounded-lg bg-amber-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-amber-700 cursor-pointer"
            >
              Continuar
            </button>
          </div>
        </div>
      )}

      {/* Tela cheia de desbloqueio — aparece somente a logo completa e o campo de senha */}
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
                  Para proteger os dados do consultório na conta{' '}
                  <strong className="text-slate-800 break-all">{psicologo?.email || user?.email}</strong>,
                  digite sua senha para voltar exatamente de onde parou.
                </p>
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
