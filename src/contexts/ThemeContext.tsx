import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import { useLocation } from 'react-router-dom'
import { useAuth } from '@/contexts/AuthContext'
import {
  getAccentPalette,
  normalizeCorPrincipal,
  normalizeTamanhoFonte,
  normalizeTemaSistema,
  type AccentPalette,
} from '@/lib/personalizacao'
import type { CorPrincipal, TamanhoFonte, TemaSistema } from '@/types/database'

export interface LiveThemePreview {
  cor_principal?: CorPrincipal
  tema?: TemaSistema
  tamanho_fonte?: TamanhoFonte
}

interface ThemeContextValue {
  accent: CorPrincipal
  palette: AccentPalette
  theme: TemaSistema
  fontSize: TamanhoFonte
  isDark: boolean
  setLivePreview: (preview: LiveThemePreview | null) => void
}

const ThemeContext = createContext<ThemeContextValue | null>(null)

const PUBLIC_PATHS = new Set(['/login', '/cadastro', '/esqueci-senha', '/redefinir-senha'])

export function ThemeProvider({ children }: { children: ReactNode }) {
  const { user, psicologo } = useAuth()
  const location = useLocation()
  const [livePreview, setLivePreviewState] = useState<LiveThemePreview | null>(null)

  const setLivePreview = useCallback((preview: LiveThemePreview | null) => {
    setLivePreviewState(preview)
  }, [])

  // Limpa qualquer preview ao sair da página de Configurações ou ao fazer logout
  useEffect(() => {
    if (!location.pathname.startsWith('/configuracoes') || !user) {
      setLivePreviewState(null)
    }
  }, [location.pathname, user])

  const isAuthenticatedApp = Boolean(user && !PUBLIC_PATHS.has(location.pathname))

  const accent = useMemo(
    () => normalizeCorPrincipal(livePreview?.cor_principal ?? psicologo?.cor_principal),
    [livePreview?.cor_principal, psicologo?.cor_principal],
  )

  const theme = useMemo(
    () => normalizeTemaSistema(livePreview?.tema ?? psicologo?.tema),
    [livePreview?.tema, psicologo?.tema],
  )

  const fontSize = useMemo(
    () => normalizeTamanhoFonte(livePreview?.tamanho_fonte ?? psicologo?.tamanho_fonte),
    [livePreview?.tamanho_fonte, psicologo?.tamanho_fonte],
  )

  const palette = useMemo(() => getAccentPalette(accent), [accent])

  useEffect(() => {
    const root = document.documentElement
    if (!isAuthenticatedApp) {
      root.removeAttribute('data-gp-app')
      root.removeAttribute('data-gp-accent')
      root.removeAttribute('data-gp-theme')
      root.removeAttribute('data-gp-font')
      return
    }

    root.setAttribute('data-gp-app', 'true')
    root.setAttribute('data-gp-accent', accent)
    root.setAttribute('data-gp-theme', theme)
    root.setAttribute('data-gp-font', fontSize)

    return () => {
      // Mantém atributos estáveis durante transições dentro do app
    }
  }, [isAuthenticatedApp, accent, theme, fontSize])

  const value = useMemo<ThemeContextValue>(
    () => ({
      accent,
      palette,
      theme,
      fontSize,
      isDark: isAuthenticatedApp && theme === 'escuro',
      setLivePreview,
    }),
    [accent, palette, theme, fontSize, isAuthenticatedApp, setLivePreview],
  )

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
}

export function useThemePreferences(): ThemeContextValue {
  const ctx = useContext(ThemeContext)
  if (!ctx) {
    return {
      accent: 'azul',
      palette: getAccentPalette('azul'),
      theme: 'claro',
      fontSize: 'normal',
      isDark: false,
      setLivePreview: () => undefined,
    }
  }
  return ctx
}
