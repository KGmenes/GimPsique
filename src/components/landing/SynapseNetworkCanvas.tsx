import { useEffect, useRef, useState } from 'react'

/* ============================================================================
   Rede de neurônios com sinapses piscando (só na abertura da página de vendas)
   - Impulsos de luz correm pelas conexões como pequenos relâmpagos e acendem os neurônios.
   - Ao tocar com o dedo ou passar o mouse, as sinapses ficam mais fortes por poucos segundos
     naquele ponto e depois voltam sozinhas ao ritmo calmo.
   - A rede vai se rarefazendo (menos neurônios e conexões) conforme desce, até apagar no claro.
   - Leve: poucos neurônios no celular, pausa fora da tela/aba oculta, respeita reduced-motion.
   ============================================================================ */

interface Neuron {
  baseX: number
  baseY: number
  size: number
  /** 0..1 — define quais neurônios somem primeiro na rarefação */
  rank: number
  phase: number
  flash: number
  visible: boolean
  fade: number
}

interface Connection {
  a: number
  b: number
}

interface Impulse {
  link: number
  t: number
  dir: 1 | -1
  speed: number
  depth: number
  strength: number
  seed: number
}

const BOOST_DURATION_MS = 2800
const BOOST_RADIUS_PX = 170

function hash01(n: number): number {
  const s = Math.sin(n * 12.9898) * 43758.5453
  return s - Math.floor(s)
}

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v
}

export function SynapseNetworkCanvas({ className = '' }: { className?: string }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas || typeof window === 'undefined') return
    const ctx = canvas.getContext('2d', { alpha: true })
    if (!ctx) return

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const host: HTMLElement = canvas.closest('section') ?? canvas.parentElement ?? canvas

    let width = 0
    let height = 0
    let isMobile = false
    let neurons: Neuron[] = []
    let links: Connection[] = []
    let adjacency: number[][] = []
    let posX = new Float32Array(0)
    let posY = new Float32Array(0)
    let impulses: Impulse[] = []

    let rafId = 0
    let isVisible = true
    let isTabVisible = !document.hidden
    let lastFrameAt = 0
    let nextAmbientAt = 0
    let nextBoostAt = 0
    let seedCounter = 1

    let pointerX = 0
    let pointerY = 0
    let lastTouchAt = -100000

    function buildNetwork() {
      isMobile = width < 640
      const area = width * height
      const target = Math.round(Math.min(isMobile ? 34 : 72, Math.max(20, area / (isMobile ? 9500 : 15500))))
      const cols = Math.max(3, Math.round(Math.sqrt((target * width) / Math.max(height, 1))))
      const rows = Math.max(3, Math.ceil(target / cols))
      const cellW = width / cols
      const cellH = height / rows

      neurons = []
      let seed = 11
      const rnd = () => {
        seed = (seed * 16807) % 2147483647
        return seed / 2147483647
      }
      for (let r = 0; r < rows; r += 1) {
        for (let c = 0; c < cols; c += 1) {
          neurons.push({
            baseX: (c + 0.15 + rnd() * 0.7) * cellW,
            baseY: (r + 0.15 + rnd() * 0.7) * cellH,
            size: 1.4 + rnd() * 1.5,
            rank: rnd(),
            phase: rnd() * Math.PI * 2,
            flash: 0,
            visible: true,
            fade: 0,
          })
        }
      }

      // Rarefação: perto do fim da faixa escura sobram poucos neurônios e a rede se apaga
      const fadeStart = height * 0.5
      const fadeEnd = height * 0.97
      for (const n of neurons) {
        const f = clamp01((n.baseY - fadeStart) / Math.max(1, fadeEnd - fadeStart))
        n.fade = f
        n.visible = n.rank >= f * 0.96
      }

      posX = new Float32Array(neurons.length)
      posY = new Float32Array(neurons.length)

      // Conexões: cada neurônio liga aos vizinhos mais próximos
      const maxDist = Math.max(cellW, cellH) * 1.75
      const seen = new Set<string>()
      links = []
      adjacency = neurons.map(() => [])
      for (let i = 0; i < neurons.length; i += 1) {
        const near: { j: number; d: number }[] = []
        for (let j = 0; j < neurons.length; j += 1) {
          if (i === j) continue
          const dx = neurons[i].baseX - neurons[j].baseX
          const dy = neurons[i].baseY - neurons[j].baseY
          const d = Math.hypot(dx, dy)
          if (d <= maxDist) near.push({ j, d })
        }
        near.sort((p, q) => p.d - q.d)
        for (const { j } of near.slice(0, 3)) {
          const key = i < j ? `${i}-${j}` : `${j}-${i}`
          if (seen.has(key)) continue
          seen.add(key)
          const idx = links.length
          links.push({ a: i, b: j })
          adjacency[i].push(idx)
          adjacency[j].push(idx)
        }
      }
      impulses = []
    }

    function updatePositions(now: number) {
      const amp = isMobile ? 2 : 3.5
      for (let i = 0; i < neurons.length; i += 1) {
        const n = neurons[i]
        posX[i] = n.baseX + Math.sin(now * 0.00035 + n.phase) * amp
        posY[i] = n.baseY + Math.cos(now * 0.0003 + n.phase * 1.3) * amp
      }
    }

    function linkVisible(l: Connection): boolean {
      return neurons[l.a].visible && neurons[l.b].visible
    }

    function spawnImpulse(
      linkIdx: number,
      dir: 1 | -1,
      strength: number,
      speedMul: number,
      depth: number,
    ) {
      const maxImpulses = isMobile ? 22 : 42
      if (impulses.length >= maxImpulses) return
      const l = links[linkIdx]
      const len = Math.hypot(posX[l.a] - posX[l.b], posY[l.a] - posY[l.b]) || 1
      const pxPerMs = (isMobile ? 0.26 : 0.34) * speedMul
      seedCounter += 1
      impulses.push({
        link: linkIdx,
        t: dir === 1 ? 0 : 1,
        dir,
        speed: pxPerMs / len,
        depth,
        strength,
        seed: seedCounter * 3.17,
      })
    }

    function pickVisibleLink(): number {
      if (links.length === 0) return -1
      for (let attempt = 0; attempt < 8; attempt += 1) {
        const idx = Math.floor(Math.random() * links.length)
        if (linkVisible(links[idx])) return idx
      }
      return -1
    }

    function pickLinkNearPointer(): number {
      const candidates: number[] = []
      for (let i = 0; i < links.length; i += 1) {
        const l = links[i]
        if (!linkVisible(l)) continue
        const mx = (posX[l.a] + posX[l.b]) / 2
        const my = (posY[l.a] + posY[l.b]) / 2
        if (Math.hypot(mx - pointerX, my - pointerY) <= BOOST_RADIUS_PX) candidates.push(i)
      }
      if (candidates.length === 0) return -1
      return candidates[Math.floor(Math.random() * candidates.length)]
    }

    function drawStaticOrFrame(now: number, dt: number, animate: boolean) {
      if (!ctx || width <= 0 || height <= 0) return
      ctx.clearRect(0, 0, width, height)
      updatePositions(now)

      const boost = animate ? clamp01(1 - (now - lastTouchAt) / BOOST_DURATION_MS) : 0

      if (animate) {
        if (now >= nextAmbientAt) {
          const idx = pickVisibleLink()
          if (idx >= 0) spawnImpulse(idx, Math.random() < 0.5 ? 1 : -1, 0.9, 1, 0)
          nextAmbientAt = now + (isMobile ? 650 : 420) + Math.random() * (isMobile ? 950 : 700)
        }
        if (boost > 0 && now >= nextBoostAt) {
          const idx = pickLinkNearPointer()
          if (idx >= 0) {
            const l = links[idx]
            const da = Math.hypot(posX[l.a] - pointerX, posY[l.a] - pointerY)
            const db = Math.hypot(posX[l.b] - pointerX, posY[l.b] - pointerY)
            spawnImpulse(idx, da < db ? 1 : -1, 1.25, 1.7, 0)
          }
          nextBoostAt = now + 60 + (1 - boost) * 240
        }
      }

      // Conexões base (finas)
      ctx.lineWidth = 1
      ctx.strokeStyle = 'rgba(120, 170, 255, 0.14)'
      ctx.beginPath()
      for (const l of links) {
        if (!linkVisible(l)) continue
        ctx.moveTo(posX[l.a], posY[l.a])
        ctx.lineTo(posX[l.b], posY[l.b])
      }
      ctx.stroke()

      // Conexões mais fortes perto de onde a pessoa tocou
      if (boost > 0) {
        for (const l of links) {
          if (!linkVisible(l)) continue
          const mx = (posX[l.a] + posX[l.b]) / 2
          const my = (posY[l.a] + posY[l.b]) / 2
          const d = Math.hypot(mx - pointerX, my - pointerY)
          if (d > BOOST_RADIUS_PX) continue
          const falloff = 1 - d / BOOST_RADIUS_PX
          ctx.strokeStyle = `rgba(150, 200, 255, ${(0.42 * boost * falloff).toFixed(3)})`
          ctx.lineWidth = 1.2
          ctx.beginPath()
          ctx.moveTo(posX[l.a], posY[l.a])
          ctx.lineTo(posX[l.b], posY[l.b])
          ctx.stroke()
        }
      }

      // Impulsos (relâmpagos de luz pelas conexões)
      if (animate) {
        const next: Impulse[] = []
        const frameBucket = Math.floor(now / 70)
        for (const imp of impulses) {
          const l = links[imp.link]
          imp.t += imp.dir * imp.speed * dt
          const finished = imp.dir === 1 ? imp.t >= 1 : imp.t <= 0
          const ax = posX[l.a]
          const ay = posY[l.a]
          const bx = posX[l.b]
          const by = posY[l.b]
          const dx = bx - ax
          const dy = by - ay
          const len = Math.hypot(dx, dy) || 1
          const nx = -dy / len
          const ny = dx / len
          const headT = clamp01(imp.t)
          const tailT = clamp01(imp.t - imp.dir * 0.24)
          const fadeMul = 1 - Math.max(neurons[l.a].fade, neurons[l.b].fade) * 0.7

          const pts = 6
          ctx.beginPath()
          for (let i = 0; i <= pts; i += 1) {
            const u = tailT + ((headT - tailT) * i) / pts
            const jitter =
              i === 0 || i === pts ? 0 : (hash01(imp.seed + i * 7.3 + frameBucket) - 0.5) * 9
            const px = ax + dx * u + nx * jitter
            const py = ay + dy * u + ny * jitter
            if (i === 0) ctx.moveTo(px, py)
            else ctx.lineTo(px, py)
          }
          ctx.lineCap = 'round'
          ctx.lineJoin = 'round'
          ctx.strokeStyle = `rgba(110, 175, 255, ${(0.2 * imp.strength * fadeMul).toFixed(3)})`
          ctx.lineWidth = 4
          ctx.stroke()
          ctx.strokeStyle = `rgba(214, 235, 255, ${Math.min(1, 0.92 * imp.strength * fadeMul).toFixed(3)})`
          ctx.lineWidth = 1.3
          ctx.stroke()

          if (finished) {
            const target = imp.dir === 1 ? l.b : l.a
            neurons[target].flash = Math.min(1.2, 0.8 + imp.strength * 0.3)
            if (imp.depth < 3 && Math.random() < 0.62) {
              const options = adjacency[target].filter((idx) => idx !== imp.link && linkVisible(links[idx]))
              if (options.length > 0) {
                const nextIdx = options[Math.floor(Math.random() * options.length)]
                const nl = links[nextIdx]
                spawnImpulse(nextIdx, nl.a === target ? 1 : -1, imp.strength * 0.88, 1, imp.depth + 1)
              }
            }
          } else {
            next.push(imp)
          }
        }
        impulses = next
      }

      // Neurônios
      for (let i = 0; i < neurons.length; i += 1) {
        const n = neurons[i]
        if (!n.visible) continue
        if (animate) n.flash = Math.max(0, n.flash - dt * 0.0018)
        const fadeMul = 1 - n.fade * 0.65
        let near = 0
        if (boost > 0) {
          const d = Math.hypot(posX[i] - pointerX, posY[i] - pointerY)
          if (d < BOOST_RADIUS_PX) near = (1 - d / BOOST_RADIUS_PX) * boost
        }
        const glow = Math.min(1, n.flash + near * 0.7)
        if (glow > 0.04) {
          ctx.fillStyle = `rgba(120, 180, 255, ${(0.16 * glow * fadeMul).toFixed(3)})`
          ctx.beginPath()
          ctx.arc(posX[i], posY[i], n.size + 7 * glow, 0, Math.PI * 2)
          ctx.fill()
        }
        ctx.fillStyle = `rgba(${170 + Math.round(60 * glow)}, ${205 + Math.round(40 * glow)}, 255, ${(
          (0.5 + 0.5 * glow) *
          fadeMul
        ).toFixed(3)})`
        ctx.beginPath()
        ctx.arc(posX[i], posY[i], n.size + glow * 1.1, 0, Math.PI * 2)
        ctx.fill()
      }
    }

    function resize() {
      if (!canvas) return
      const rect = canvas.getBoundingClientRect()
      const nextW = Math.max(1, Math.floor(rect.width))
      const nextH = Math.max(1, Math.floor(rect.height))
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5)
      canvas.width = Math.floor(nextW * dpr)
      canvas.height = Math.floor(nextH * dpr)
      ctx?.setTransform(dpr, 0, 0, dpr, 0, 0)
      if (nextW !== width || nextH !== height) {
        width = nextW
        height = nextH
        buildNetwork()
      }
      drawStaticOrFrame(performance.now(), 16, false)
    }

    function tick(now: number) {
      rafId = 0
      if (!isVisible || !isTabVisible) return
      const minGap = isMobile ? 28 : 16
      if (now - lastFrameAt >= minGap) {
        const dt = Math.min(50, lastFrameAt ? now - lastFrameAt : 16)
        lastFrameAt = now
        drawStaticOrFrame(now, dt, true)
      }
      rafId = window.requestAnimationFrame(tick)
    }

    function syncLoop() {
      if (reducedMotion) return
      if (isVisible && isTabVisible) {
        if (!rafId) {
          lastFrameAt = 0
          rafId = window.requestAnimationFrame(tick)
        }
      } else if (rafId) {
        window.cancelAnimationFrame(rafId)
        rafId = 0
      }
    }

    function onPointer(e: PointerEvent) {
      const rect = canvas?.getBoundingClientRect()
      if (!rect) return
      pointerX = e.clientX - rect.left
      pointerY = e.clientY - rect.top
      lastTouchAt = performance.now()
    }

    const resizeObserver =
      typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => resize()) : null
    resizeObserver?.observe(canvas)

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

    if (!reducedMotion) {
      // Só escuta (sem bloquear): a rolagem da página continua normal no celular
      host.addEventListener('pointermove', onPointer, { passive: true })
      host.addEventListener('pointerdown', onPointer, { passive: true })
    }

    resize()
    syncLoop()

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId)
      resizeObserver?.disconnect()
      intersectionObserver?.disconnect()
      document.removeEventListener('visibilitychange', onVisibility)
      host.removeEventListener('pointermove', onPointer)
      host.removeEventListener('pointerdown', onPointer)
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

/* ============================================================================
   Borda viva entre o azul profundo e a parte clara — corte recortado (sem degradê),
   com um pulso fino de luz correndo pela borda.
   ============================================================================ */
const EDGE_Y = [20, 13, 24, 16, 27, 12, 21, 26, 15, 23, 11, 19, 25, 14, 22, 17, 28, 13, 20, 24, 15, 26, 12, 21, 18]

export function SynapseEdge({ className = '' }: { className?: string }) {
  const [reduced, setReduced] = useState(false)

  useEffect(() => {
    if (typeof window === 'undefined') return
    setReduced(window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  }, [])

  const step = 1200 / (EDGE_Y.length - 1)
  const edgePoints = EDGE_Y.map((y, i) => `${(i * step).toFixed(1)},${y}`).join(' ')

  return (
    <div aria-hidden="true" className={`pointer-events-none relative h-6 w-full sm:h-8 ${className}`}>
      <svg
        viewBox="0 0 1200 32"
        preserveAspectRatio="none"
        className="absolute inset-x-0 bottom-0 block h-full w-full"
      >
        <polygon fill="#FFFFFF" points={`${edgePoints} 1200,32 0,32`} />
        <polyline
          fill="none"
          stroke="#4F8EF7"
          strokeOpacity="0.85"
          strokeWidth="1.6"
          strokeLinejoin="round"
          points={edgePoints}
        />
        {!reduced && (
          <polyline
            fill="none"
            stroke="#D6EBFF"
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
            pathLength={1000}
            strokeDasharray="60 940"
            points={edgePoints}
          >
            <animate
              attributeName="stroke-dashoffset"
              from="0"
              to="-1000"
              dur="9s"
              repeatCount="indefinite"
            />
          </polyline>
        )}
      </svg>
    </div>
  )
}
