import { useCallback, useEffect, useState } from 'react'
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
    return parsed && typeof parsed === 'object' ? (parsed as PreferenciasVisualizacao) : {}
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
 * com cache local por conta, garantindo que a escolha continue após sair e entrar novamente.
 */
export function useVisualizacaoPrefs() {
  const { psicologo, refreshProfile } = useAuth()
  const psicologoId = psicologo?.id ?? null

  const [prefs, setPrefs] = useState<PreferenciasVisualizacao>(() => {
    const fromServer = sanitizePrefs(psicologo?.preferencias_visualizacao)
    if (Object.keys(fromServer).length > 0) return fromServer
    return readCachedPrefs(psicologoId)
  })

  // Sincroniza quando o perfil do servidor carrega ou quando troca de conta
  useEffect(() => {
    if (!psicologoId) {
      setPrefs({})
      return
    }
    const fromServer = sanitizePrefs(psicologo?.preferencias_visualizacao)
    setPrefs(fromServer)
    writeCachedPrefs(psicologoId, fromServer)
  }, [psicologoId, psicologo?.preferencias_visualizacao])

  const setPref = useCallback(
    async <K extends keyof PreferenciasVisualizacao>(key: K, value: boolean) => {
      if (!psicologoId) return
      let merged: PreferenciasVisualizacao = {}
      setPrefs((prev) => {
        merged = { ...prev, [key]: value }
        writeCachedPrefs(psicologoId, merged)
        return merged
      })

      try {
        const { error } = await neon
          .from('psicologos')
          .update({ preferencias_visualizacao: merged })
          .eq('id', psicologoId)
        if (!error) {
          void refreshProfile()
        }
      } catch {
        // mantém estado local otimista se offline momentaneamente
      }
    },
    [psicologoId, refreshProfile],
  )

  return { prefs, setPref }
}
