import { useEffect, useRef } from 'react'

/**
 * Salva a posição de rolagem de uma tela (ex.: Pacientes, Agenda, Financeiro)
 * e restaura automaticamente quando o psicólogo volta para ela, sem pular pro topo.
 */
export function useScrollRestoration(key: string, ready = true) {
  const restoredRef = useRef(false)
  const storageKey = `gimpsique_scroll_${key}`

  useEffect(() => {
    if (!ready || restoredRef.current) return
    restoredRef.current = true
    try {
      const saved = sessionStorage.getItem(storageKey)
      if (!saved) return
      const y = Number(saved)
      if (Number.isFinite(y) && y > 0) {
        window.requestAnimationFrame(() => {
          window.scrollTo({ top: y, behavior: 'auto' })
        })
      }
    } catch {
      // sessionStorage indisponível
    }
  }, [ready, storageKey])

  useEffect(() => {
    let rafId = 0
    const savePosition = () => {
      if (rafId) return
      rafId = window.requestAnimationFrame(() => {
        rafId = 0
        try {
          sessionStorage.setItem(storageKey, String(Math.round(window.scrollY)))
        } catch {
          // ignora
        }
      })
    }

    window.addEventListener('scroll', savePosition, { passive: true })
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId)
      window.removeEventListener('scroll', savePosition)
      try {
        sessionStorage.setItem(storageKey, String(Math.round(window.scrollY)))
      } catch {
        // ignora
      }
    }
  }, [storageKey])
}
