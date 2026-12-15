import { useEffect, useRef } from 'react'

interface WaveRibbon {
  /** Posição vertical relativa (0..1) */
  yRatio: number
  /** Amplitude em px (desktop; escalada suavemente no celular) */
  amplitude: number
  /** Frequência principal */
  frequency: number
  /** Frequência harmônica secundária para curva orgânica não repetitiva */
  harmonicFreq: number
  /** Velocidade de deslocamento de fase */
  speed: number
  /** Fase inicial */
  phase: number
  /** Cor RGBA da linha */
  strokeStyle: string
  /** Espessura em px */
  lineWidth: number
}

const WAVE_RIBBONS: WaveRibbon[] = [
  {
    yRatio: 0.2,
    amplitude: 28,
    frequency: 0.0022,
    harmonicFreq: 0.0049,
    speed: 0.00042,
    phase: 0.3,
    strokeStyle: 'rgba(19, 46, 83, 0.08)',
    lineWidth: 1.1,
  },
  {
    yRatio: 0.29,
    amplitude: 36,
    frequency: 0.0019,
    harmonicFreq: 0.0041,
    speed: 0.00052,
    phase: 1.15,
    strokeStyle: 'rgba(37, 99, 235, 0.16)',
    lineWidth: 1.35,
  },
  {
    yRatio: 0.38,
    amplitude: 42,
    frequency: 0.0025,
    harmonicFreq: 0.0053,
    speed: 0.00038,
    phase: 2.05,
    strokeStyle: 'rgba(19, 46, 83, 0.11)',
    lineWidth: 1.15,
  },
  {
    yRatio: 0.48,
    amplitude: 48,
    frequency: 0.0017,
    harmonicFreq: 0.0038,
    speed: 0.00058,
    phase: 2.95,
    strokeStyle: 'rgba(37, 99, 235, 0.24)',
    lineWidth: 1.6,
  },
  {
    yRatio: 0.56,
    amplitude: 38,
    frequency: 0.0023,
    harmonicFreq: 0.0047,
    speed: 0.00046,
    phase: 3.7,
    strokeStyle: 'rgba(19, 46, 83, 0.14)',
    lineWidth: 1.2,
  },
  {
    yRatio: 0.65,
    amplitude: 44,
    frequency: 0.002,
    harmonicFreq: 0.0044,
    speed: 0.0005,
    phase: 4.5,
    strokeStyle: 'rgba(120, 113, 108, 0.14)',
    lineWidth: 1.1,
  },
  {
    yRatio: 0.74,
    amplitude: 34,
    frequency: 0.0026,
    harmonicFreq: 0.0055,
    speed: 0.00036,
    phase: 5.3,
    strokeStyle: 'rgba(37, 99, 235, 0.18)',
    lineWidth: 1.3,
  },
  {
    yRatio: 0.83,
    amplitude: 26,
    frequency: 0.0021,
    harmonicFreq: 0.0042,
    speed: 0.00044,
    phase: 6.0,
    strokeStyle: 'rgba(19, 46, 83, 0.09)',
    lineWidth: 1.05,
  },
]

/**
 * Linhas-onda abstratas em <canvas> 2D ultra leve para a abertura da página de vendas.
 * - Pausa automaticamente quando sai da tela (IntersectionObserver) ou quando a aba perde foco.
 * - Respeita prefers-reduced-motion desenhando uma composição estática elegante.
 */
export function AbstractWaveLinesCanvas({ className = '' }: { className?: string }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas || typeof window === 'undefined') return

    const ctx = canvas.getContext('2d', { alpha: true })
    if (!ctx) return

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches

    let width = 0
    let height = 0
    let rafId = 0
    let isVisible = true
    let isTabVisible = !document.hidden
    let startTime = performance.now()
    let lastDrawnElapsed = 0

    function resize() {
      if (!canvas) return
      const rect = canvas.getBoundingClientRect()
      width = Math.max(1, Math.floor(rect.width))
      height = Math.max(1, Math.floor(rect.height))
      // Limita DPR em 1.5 para ficar nítido e leve em celulares intermediários
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5)
      canvas.width = Math.floor(width * dpr)
      canvas.height = Math.floor(height * dpr)
      ctx?.setTransform(dpr, 0, 0, dpr, 0, 0)
      drawFrame(lastDrawnElapsed)
    }

    function drawFrame(elapsedMs: number) {
      if (!ctx || width <= 0 || height <= 0) return
      ctx.clearRect(0, 0, width, height)

      // Passo horizontal adaptativo: mais leve no celular, super suave no desktop
      const stepX = width < 640 ? 14 : 18
      const ampScale = width < 640 ? 0.62 : 1

      for (let r = 0; r < WAVE_RIBBONS.length; r += 1) {
        const ribbon = WAVE_RIBBONS[r]
        const baseY = height * ribbon.yRatio
        const amp = ribbon.amplitude * ampScale
        const t = elapsedMs * ribbon.speed + ribbon.phase

        ctx.beginPath()
        ctx.strokeStyle = ribbon.strokeStyle
        ctx.lineWidth = ribbon.lineWidth
        ctx.lineCap = 'round'

        for (let x = -stepX; x <= width + stepX; x += stepX) {
          // Envelope sutil nas bordas para o movimento respirar sem cortar brusco
          const normX = x / width
          const edgeWeight = 0.58 + 0.42 * Math.sin(normX * Math.PI)
          const y =
            baseY +
            Math.sin(x * ribbon.frequency + t) * amp * edgeWeight +
            Math.cos(x * ribbon.harmonicFreq - t * 0.72) * (amp * 0.34) * edgeWeight

          if (x === -stepX) {
            ctx.moveTo(x, y)
          } else {
            ctx.lineTo(x, y)
          }
        }
        ctx.stroke()
      }
    }

    function tick(now: number) {
      rafId = 0
      if (!isVisible || !isTabVisible || reducedMotion) return
      lastDrawnElapsed = now - startTime
      drawFrame(lastDrawnElapsed)
      rafId = window.requestAnimationFrame(tick)
    }

    function syncLoop() {
      if (reducedMotion) {
        drawFrame(1800)
        return
      }
      if (isVisible && isTabVisible) {
        if (!rafId) {
          startTime = performance.now() - lastDrawnElapsed
          rafId = window.requestAnimationFrame(tick)
        }
      } else if (rafId) {
        window.cancelAnimationFrame(rafId)
        rafId = 0
      }
    }

    const resizeObserver =
      typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => resize()) : null
    resizeObserver?.observe(canvas)
    window.addEventListener('resize', resize, { passive: true })

    const intersectionObserver =
      typeof IntersectionObserver !== 'undefined'
        ? new IntersectionObserver(
            (entries) => {
              isVisible = Boolean(entries[0]?.isIntersecting)
              syncLoop()
            },
            { threshold: 0.01 },
          )
        : null
    intersectionObserver?.observe(canvas)

    const onVisibility = () => {
      isTabVisible = !document.hidden
      syncLoop()
    }
    document.addEventListener('visibilitychange', onVisibility)

    resize()
    syncLoop()

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId)
      resizeObserver?.disconnect()
      intersectionObserver?.disconnect()
      window.removeEventListener('resize', resize)
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [])

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className={`pointer-events-none block h-full w-full ${className}`}
    />
  )
}
