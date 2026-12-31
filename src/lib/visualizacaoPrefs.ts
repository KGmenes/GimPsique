import { useCallback, useEffect, useRef, useState } from 'react'
import { useAuth } from '@/contexts/AuthContext'
import { neon } from '@/lib/neon'
import type { PreferenciasVisualizacao } from '@/types/database'

const STORAGE_PREFIX = 'gimpsique:visualizacao_prefs:'

function readCachedPrefs(psicologoId?: string | null): PreferenciasVisualizacao {
  if (!psicologoId || typeof window === 'undefined') return {}
  try {
    const raw = window.localStorage.getItem(`${STORAGE_PREFIX}${psicologoId}`)
    if (!raw) return {}
    const parsed = JSON.parse(raw)
    return sanitizePrefs(parsed)
  } catch {
    return {}
  }
}

function writeCachedPrefs(psicologoId: string, prefs: PreferenciasVisualizacao) {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(`${STORAGE_PREFIX}${psicologoId}`, JSON.stringify(prefs))
  } catch {
    // ignora restrições de storage
  }
}

function sanitizePrefs(raw: unknown): PreferenciasVisualizacao {
  if (!raw || typeof raw !== 'object') return {}
  const src = raw as Record<string, unknown>
  const out: PreferenciasVisualizacao = {}
  const keys: (keyof PreferenciasVisualizacao)[] = [
    'agenda_expandir_todos',
    'financeiro_detalhes_abertos',
    'financeiro_grafico_aberto',
    'dashboard_detalhes_abertos',
    'dashboard_grafico_aberto',
    'relatorio_detalhes_abertos',
  ]
  for (const key of keys) {
    if (typeof src[key] === 'boolean') {
      out[key] = src[key] as boolean
    }
  }
  return out
}

/**
 * Persiste preferências de expandir/encolher por psicólogo no banco (psicologos.preferencias_visualizacao)
 * com cache local por conta, garantindo que a escolha continue após recarregar, sair e entrar novamente.
 */
export function useVisualizacaoPrefs() {
  const { psicologo, refreshProfile } = useAuth()
  const psicologoId = psicologo?.id ?? null

  const [prefs, setPrefs] = useState<PreferenciasVisualizacao>(() => {
    const fromServer = sanitizePrefs(psicologo?.preferencias_visualizacao)
    if (Object.keys(fromServer).length > 0) return fromServer
    return readCachedPrefs(psicologoId)
  })

  const prefsRef = useRef<PreferenciasVisualizacao>(prefs)
  const pendingUpdatesRef = useRef<PreferenciasVisualizacao>({})
  const inFlightCountRef = useRef(0)

  // Mantém a ref sempre alinhada ao estado atual
  prefsRef.current = prefs

  // Sincroniza quando o perfil do servidor carrega ou quando troca de conta
  useEffect(() => {
    if (!psicologoId) {
      pendingUpdatesRef.current = {}
      prefsRef.current = {}
      setPrefs({})
      return
    }
    const fromServer = sanitizePrefs(psicologo?.preferencias_visualizacao)
    const cached = readCachedPrefs(psicologoId)
    const serverHasAny = Object.keys(fromServer).length > 0

    // Se houver gravação em andamento, preserva os campos pendentes até o servidor confirmar
    const base = serverHasAny ? fromServer : inFlightCountRef.current > 0 ? cached : fromServer
    const next: PreferenciasVisualizacao = {
      ...base,
      ...pendingUpdatesRef.current,
    }
    prefsRef.current = next
    setPrefs(next)
    writeCachedPrefs(psicologoId, next)
  }, [psicologoId, psicologo?.preferencias_visualizacao])

  const setPref = useCallback(
    async <K extends keyof PreferenciasVisualizacao>(key: K, value: boolean) => {
      if (!psicologoId) return

      // Calcula o objeto completo de forma síncrona (nunca dentro de updater do setState)
      const merged: PreferenciasVisualizacao = {
        ...prefsRef.current,
        [key]: value,
      }
      prefsRef.current = merged
      pendingUpdatesRef.current = {
        ...pendingUpdatesRef.current,
        [key]: value,
      }
      setPrefs(merged)
      writeCachedPrefs(psicologoId, merged)

      inFlightCountRef.current += 1
      try {
        const { error } = await neon
          .from('psicologos')
          .update({ preferencias_visualizacao: merged })
          .eq('id', psicologoId)

        if (!error) {
          await refreshProfile()
          if (pendingUpdatesRef.current[key] === value) {
            delete pendingUpdatesRef.current[key]
          }
        }
      } catch {
        // mantém cache local e estado otimista se houver oscilação momentânea de rede
      } finally {
        inFlightCountRef.current = Math.max(0, inFlightCountRef.current - 1)
      }
    },
    [psicologoId, refreshProfile],
  )

  return { prefs, setPref }
}
