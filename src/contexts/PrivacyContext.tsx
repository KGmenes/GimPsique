import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'

interface PrivacyContextValue {
  privacyMode: boolean
  togglePrivacyMode: () => void
  setPrivacyMode: (enabled: boolean) => void
}

const STORAGE_KEY = 'gimpsique:privacy_mode'

const PrivacyContext = createContext<PrivacyContextValue | null>(null)

export function PrivacyProvider({ children }: { children: ReactNode }) {
  const [privacyMode, setPrivacyModeState] = useState<boolean>(() => {
    try {
      return sessionStorage.getItem(STORAGE_KEY) === 'true'
    } catch {
      return false
    }
  })

  const setPrivacyMode = useCallback((enabled: boolean) => {
    setPrivacyModeState(enabled)
    try {
      sessionStorage.setItem(STORAGE_KEY, String(enabled))
    } catch {
      // ignora restrições de storage
    }
  }, [])

  const togglePrivacyMode = useCallback(() => {
    setPrivacyModeState((prev) => {
      const next = !prev
      try {
        sessionStorage.setItem(STORAGE_KEY, String(next))
      } catch {
        // ignora restrições de storage
      }
      return next
    })
  }, [])

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if ((event.ctrlKey || event.metaKey) && event.shiftKey && event.key.toLowerCase() === 'p') {
        event.preventDefault()
        togglePrivacyMode()
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [togglePrivacyMode])

  const value = useMemo<PrivacyContextValue>(
    () => ({ privacyMode, togglePrivacyMode, setPrivacyMode }),
    [privacyMode, togglePrivacyMode, setPrivacyMode],
  )

  return <PrivacyContext.Provider value={value}>{children}</PrivacyContext.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export function usePrivacy(): PrivacyContextValue {
  const ctx = useContext(PrivacyContext)
  if (!ctx) {
    throw new Error('usePrivacy deve ser utilizado dentro de PrivacyProvider.')
  }
  return ctx
}
