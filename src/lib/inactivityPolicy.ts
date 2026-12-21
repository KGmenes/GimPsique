export const ADMIN_LOCK_MINUTES = 5
export const ADMIN_LOGOUT_MINUTES = 10
export const DEFAULT_WARNING_LEAD_MS = 60_000
export const INATIVIDADE_PREFS_CHANGED_EVENT = 'gimpsique:inatividade-prefs-alteradas'

export type InactivityAction = 'active' | 'warn_lock' | 'warn_logout' | 'lock' | 'logout'

export interface InactivityEvaluation {
  action: InactivityAction
  secondsUntilLock: number | null
  secondsUntilLogout: number | null
}

/**
 * Avalia o estado de inatividade de forma determinística (testável também com tempos curtos).
 * - Se logoutMs > 0 e elapsedMs >= logoutMs -> 'logout' (mesmo se a tela já estava trancada)
 * - Se lockMs > 0 e elapsedMs >= lockMs -> 'lock'
 * - Se faltar <= warningLeadMs para trancar -> 'warn_lock'
 * - Se tranca estiver desligada e faltar <= warningLeadMs para deslogar -> 'warn_logout'
 */
export function evaluateInactivityState(params: {
  elapsedMs: number
  lockMs: number
  logoutMs: number
  warningLeadMs?: number
}): InactivityEvaluation {
  const { elapsedMs, lockMs, logoutMs } = params
  const warningLeadMs = params.warningLeadMs ?? DEFAULT_WARNING_LEAD_MS

  const secondsUntilLock =
    lockMs > 0 ? Math.max(0, Math.ceil((lockMs - elapsedMs) / 1000)) : null
  const secondsUntilLogout =
    logoutMs > 0 ? Math.max(0, Math.ceil((logoutMs - elapsedMs) / 1000)) : null

  if (logoutMs > 0 && elapsedMs >= logoutMs) {
    return { action: 'logout', secondsUntilLock: 0, secondsUntilLogout: 0 }
  }

  if (lockMs > 0 && elapsedMs >= lockMs) {
    return { action: 'lock', secondsUntilLock: 0, secondsUntilLogout }
  }

  if (lockMs > 0 && lockMs - elapsedMs <= warningLeadMs) {
    return { action: 'warn_lock', secondsUntilLock, secondsUntilLogout }
  }

  if (lockMs <= 0 && logoutMs > 0 && logoutMs - elapsedMs <= warningLeadMs) {
    return { action: 'warn_logout', secondsUntilLock: null, secondsUntilLogout }
  }

  return { action: 'active', secondsUntilLock, secondsUntilLogout }
}

export function getLastActivityKey(userId: string): string {
  return `gimpsique:last_activity:${userId}`
}

export function getTabSessionKey(userId: string): string {
  return `gimpsique:tab_session:${userId}`
}

export function markFreshLoginSession(userId: string): void {
  if (typeof window === 'undefined' || !userId) return
  try {
    window.localStorage.setItem(getLastActivityKey(userId), String(Date.now()))
    window.sessionStorage.setItem(getTabSessionKey(userId), '1')
  } catch {
    // ignore storage errors
  }
}

export function clearInactivitySessionKeys(userId?: string | null): void {
  if (typeof window === 'undefined') return
  try {
    if (userId) {
      window.localStorage.removeItem(getLastActivityKey(userId))
      window.sessionStorage.removeItem(getTabSessionKey(userId))
    } else {
      for (const k of Object.keys(window.localStorage)) {
        if (k.startsWith('gimpsique:last_activity:')) {
          window.localStorage.removeItem(k)
        }
      }
      for (const k of Object.keys(window.sessionStorage)) {
        if (k.startsWith('gimpsique:tab_session:')) {
          window.sessionStorage.removeItem(k)
        }
      }
    }
  } catch {
    // ignore storage errors
  }
}
