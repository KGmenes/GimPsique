import { useEffect, type RefObject } from 'react'

/**
 * Efeito elástico sutil ao chegar no fim de uma lista ou menu rolável.
 * Respeita prefers-reduced-motion: com redução ligada, não aplica esticamento.
 */
export function useElasticScroll(ref: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const el = ref.current
    if (!el || typeof window === 'undefined') return

    const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    if (reducedMotion) return

    let startY = 0
    let pulling = false
    let currentOffset = 0
    let resetTimer: number | null = null

    const applyOffset = (offset: number, animate: boolean) => {
      currentOffset = offset
      el.style.transition = animate ? 'transform 260ms cubic-bezier(0.22, 1, 0.36, 1)' : 'none'
      el.style.transform = offset === 0 ? '' : `translate3d(0, ${offset}px, 0)`
    }

    const onTouchStart = (e: TouchEvent) => {
      if (e.touches.length !== 1) return
      startY = e.touches[0].clientY
      pulling = false
    }

    const onTouchMove = (e: TouchEvent) => {
      if (e.touches.length !== 1) return
      const delta = e.touches[0].clientY - startY
      const atTop = el.scrollTop <= 0
      const atBottom = el.scrollTop + el.clientHeight >= el.scrollHeight - 1

      if ((atTop && delta > 0) || (atBottom && delta < 0)) {
        pulling = true
        const damped = Math.max(-16, Math.min(16, delta * 0.18))
        applyOffset(damped, false)
      } else if (pulling) {
        pulling = false
        applyOffset(0, true)
      }
    }

    const onTouchEnd = () => {
      if (currentOffset !== 0) {
        pulling = false
        applyOffset(0, true)
      }
    }

    const onWheel = (e: WheelEvent) => {
      if (Math.abs(e.deltaY) < 4) return
      const atTop = el.scrollTop <= 0
      const atBottom = el.scrollTop + el.clientHeight >= el.scrollHeight - 1
      if ((atTop && e.deltaY < 0) || (atBottom && e.deltaY > 0)) {
        const direction = e.deltaY < 0 ? 1 : -1
        applyOffset(direction * 8, true)
        if (resetTimer) window.clearTimeout(resetTimer)
        resetTimer = window.setTimeout(() => applyOffset(0, true), 160)
      }
    }

    el.addEventListener('touchstart', onTouchStart, { passive: true })
    el.addEventListener('touchmove', onTouchMove, { passive: true })
    el.addEventListener('touchend', onTouchEnd, { passive: true })
    el.addEventListener('touchcancel', onTouchEnd, { passive: true })
    el.addEventListener('wheel', onWheel, { passive: true })

    return () => {
      if (resetTimer) window.clearTimeout(resetTimer)
      el.style.transform = ''
      el.style.transition = ''
      el.removeEventListener('touchstart', onTouchStart)
      el.removeEventListener('touchmove', onTouchMove)
      el.removeEventListener('touchend', onTouchEnd)
      el.removeEventListener('touchcancel', onTouchEnd)
      el.removeEventListener('wheel', onWheel)
    }
  }, [ref])
}
