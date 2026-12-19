import { useEffect, useRef } from 'react'

/* ============================================================================
   Abertura de sinapses orgânicas (cérebro + relâmpago + bobina de Tesla)
   - Filamentos tortos e ramificados que afinam até a ponta (nada de linha reta
     nem constelação).
   - Flashes curtos e brilhantes percorrem os ramos e se intensificam por alguns
     segundos perto de onde o dedo ou o mouse encosta.
   - Leve no celular: menos ramos, FPS controlado, pausa fora da tela e respeita
     prefers-reduced-motion.
   ============================================================================ */

interface BranchSegment {
  /** Pontos quebrados/orgânicos ao longo do ramo */
  pts: { x: number; y: number }[]
  /** Espessura inicial e final (afina até a ponta) */
  widthStart: number
  widthEnd: number
  /** Profundidade da ramificação (0 = tronco, 1 = ramo, 2 = ponta fina) */
  depth: number
  /** Índices dos filhos que nascem da ponta deste ramo */
  children: number[]
  /** Ponto médio para detectar proximidade do toque/mouse */
  midX: number
  midY: number
  /** Brilho residual do flash (0..1.2) */
  energy: number
}

interface ElectricFlash {
  branchIdx: number
  /** Progresso 0..1 ao longo do ramo */
  progress: number
  speed: number
  strength: number
}

const BOOST_DURATION_MS = 2600
const BOOST_RADIUS_PX = 185

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v
}

function makeRng(seedStart: number) {
  let s = seedStart % 2147483647
  if (s <= 0) s += 2147483646
  return () => {
    s = (s * 16807) % 2147483647
    return (s - 1) / 2147483646
  }
}

/**
 * Gera uma polilinha torta e orgânica (estilo dendrito / descarga de bobina de Tesla)
 * usando deslocamento perpendicular aleatório sem nunca parecer linha reta.
 */
function buildCrookedPolyline(
  x0: number,
  y0: number,
  angle: number,
  length: number,
  steps: number,
  jitterAmp: number,
  rng: () => number,
): { x: number; y: number }[] {
  const pts: { x: number; y: number }[] = [{ x: x0, y: y0 }]
  let cx = x0
  let cy = y0
  let curAngle = angle
  const segLen = length / steps

  for (let i = 1; i <= steps; i += 1) {
    // Desvio angular orgânico + pequena quebra de relâmpago
    curAngle += (rng() - 0.5) * jitterAmp
    cx += Math.cos(curAngle) * segLen
    cy += Math.sin(curAngle) * segLen
    pts.push({ x: cx, y: cy })
  }
  return pts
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
    let branches: BranchSegment[] = []
    let rootIndices: number[] = []
    let flashes: ElectricFlash[] = []

    let rafId = 0
    let isVisible = true
    let isTabVisible = !document.hidden
    let lastFrameAt = 0
    let nextAmbientAt = 0
    let nextBoostAt = 0

    let pointerX = 0
    let pointerY = 0
    let lastTouchAt = -100000

    function buildOrganicTrees() {
      isMobile = width < 640
      branches = []
      rootIndices = []
      flashes = []

      const rng = makeRng(37 + Math.round(width * 0.1))

      // Origens distribuídas ao redor da faixa escura, envolvendo a frase central de forma sutil
      const origins: { x: number; y: number; baseAngle: number }[] = isMobile
        ? [
            { x: width * 0.04, y: height * 0.16, baseAngle: 0.25 },
            { x: width * 0.96, y: height * 0.2, baseAngle: Math.PI - 0.3 },
            { x: width * 0.08, y: height * 0.54, baseAngle: -0.15 },
            { x: width * 0.92, y: height * 0.58, baseAngle: Math.PI + 0.18 },
            { x: width * 0.28, y: height * 0.06, baseAngle: Math.PI * 0.52 },
            { x: width * 0.74, y: height * 0.07, baseAngle: Math.PI * 0.48 },
            { x: width * 0.18, y: height * 0.88, baseAngle: -Math.PI * 0.35 },
            { x: width * 0.82, y: height * 0.9, baseAngle: -Math.PI * 0.65 },
          ]
        : [
            { x: width * 0.02, y: height * 0.18, baseAngle: 0.22 },
            { x: width * 0.04, y: height * 0.52, baseAngle: -0.08 },
            { x: width * 0.08, y: height * 0.84, baseAngle: -0.32 },
            { x: width * 0.98, y: height * 0.2, baseAngle: Math.PI - 0.22 },
            { x: width * 0.96, y: height * 0.54, baseAngle: Math.PI + 0.1 },
            { x: width * 0.92, y: height * 0.84, baseAngle: Math.PI + 0.34 },
            { x: width * 0.24, y: height * 0.04, baseAngle: Math.PI * 0.48 },
            { x: width * 0.5, y: height * 0.03, baseAngle: Math.PI * 0.5 },
            { x: width * 0.76, y: height * 0.05, baseAngle: Math.PI * 0.52 },
            { x: width * 0.32, y: height * 0.95, baseAngle: -Math.PI * 0.45 },
            { x: width * 0.68, y: height * 0.95, baseAngle: -Math.PI * 0.55 },
          ]

      const baseLen = isMobile ? Math.min(width, height) * 0.27 : Math.min(width * 0.17, 210)

      function growBranch(
        x: number,
        y: number,
        angle: number,
        length: number,
        depth: number,
        maxDepth: number,
      ): number {
        const steps = depth === 0 ? 7 : depth === 1 ? 6 : 5
        const jitter = depth === 0 ? 0.58 : depth === 1 ? 0.72 : 0.88
        const pts = buildCrookedPolyline(x, y, angle, length, steps, jitter, rng)
        const mid = pts[Math.floor(pts.length / 2)]
        const widthStart = depth === 0 ? 1.55 : depth === 1 ? 0.95 : 0.55
        const widthEnd = depth === 0 ? 0.9 : depth === 1 ? 0.5 : 0.22

        const idx = branches.length
        branches.push({
          pts,
          widthStart,
          widthEnd,
          depth,
          children: [],
          midX: mid.x,
          midY: mid.y,
          energy: 0,
        })

        if (depth < maxDepth) {
          const endPt = pts[pts.length - 1]
          const prevPt = pts[pts.length - 2]
          const tipAngle = Math.atan2(endPt.y - prevPt.y, endPt.x - prevPt.x)
          const childCount = depth === 0 ? (isMobile ? 2 : 3) : 2

          for (let c = 0; c < childCount; c += 1) {
            const spread =
              childCount === 3
                ? (c - 1) * 0.55 + (rng() - 0.5) * 0.25
                : (c === 0 ? -1 : 1) * (0.34 + rng() * 0.38)
            const childLen = length * (0.58 + rng() * 0.2)
            // Um ramo nasce às vezes no meio do caminho para parecer dendrito/relâmpago real
            const spawnPt =
              depth === 0 && c === 2 && pts.length > 4
                ? pts[Math.floor(pts.length * 0.6)]
                : endPt
            const childIdx = growBranch(
              spawnPt.x,
              spawnPt.y,
              tipAngle + spread,
              childLen,
              depth + 1,
              maxDepth,
            )
            branches[idx].children.push(childIdx)
          }
        }

        return idx
      }

      const maxDepth = isMobile ? 2 : 2
      for (const orig of origins) {
        const trunkCount = isMobile ? 1 : 2
        for (let t = 0; t < trunkCount; t += 1) {
          const angOffset = trunkCount === 2 ? (t === 0 ? -0.35 : 0.35) + (rng() - 0.5) * 0.2 : 0
          const rootIdx = growBranch(
            orig.x,
            orig.y,
            orig.baseAngle + angOffset,
            baseLen * (0.85 + rng() * 0.35),
            0,
            maxDepth,
          )
          rootIndices.push(rootIdx)
        }
      }
    }

    function spawnFlash(branchIdx: number, strength: number, speedMul = 1) {
      const maxFlashes = isMobile ? 16 : 32
      if (flashes.length >= maxFlashes) return
      flashes.push({
        branchIdx,
        progress: 0,
        speed: (0.0022 + Math.random() * 0.0014) * speedMul,
        strength,
      })
    }

    function pickNearestBranch(px: number, py: number): number {
      const near: number[] = []
      for (let i = 0; i < branches.length; i += 1) {
        const b = branches[i]
        if (Math.hypot(b.midX - px, b.midY - py) <= BOOST_RADIUS_PX) {
          near.push(i)
        }
      }
      if (near.length === 0) return -1
      return near[Math.floor(Math.random() * near.length)]
    }

    function drawTaperedBranch(
      c: CanvasRenderingContext2D,
      b: BranchSegment,
      color: string,
      widthMul = 1,
      maxProgress = 1,
    ) {
      const pts = b.pts
      const totalSegs = pts.length - 1
      if (totalSegs <= 0) return
      const limitSeg = Math.max(1, Math.ceil(totalSegs * clamp01(maxProgress)))

      c.strokeStyle = color
      c.lineCap = 'round'
      c.lineJoin = 'round'

      for (let s = 0; s < limitSeg; s += 1) {
        const u = s / totalSegs
        const w = (b.widthStart + (b.widthEnd - b.widthStart) * u) * widthMul
        c.lineWidth = Math.max(0.25, w)
        c.beginPath()
        c.moveTo(pts[s].x, pts[s].y)
        c.lineTo(pts[s + 1].x, pts[s + 1].y)
        c.stroke()
      }
    }

    function drawFrame(now: number, dt: number, animate: boolean) {
      if (!ctx || width <= 0 || height <= 0) return
      ctx.clearRect(0, 0, width, height)

      const boost = animate ? clamp01(1 - (now - lastTouchAt) / BOOST_DURATION_MS) : 0

      if (animate) {
        // Flashes ambientais curtos percorrendo troncos até as pontas
        if (now >= nextAmbientAt && rootIndices.length > 0) {
          const rootIdx = rootIndices[Math.floor(Math.random() * rootIndices.length)]
          spawnFlash(rootIdx, 0.92, 1)
          nextAmbientAt = now + (isMobile ? 540 : 340) + Math.random() * (isMobile ? 760 : 520)
        }

        // Resposta ao toque/mouse: dispara descargas mais fortes nos ramos próximos
        if (boost > 0 && now >= nextBoostAt) {
          const idx = pickNearestBranch(pointerX, pointerY)
          if (idx >= 0) {
            spawnFlash(idx, 1.25, 1.5)
          }
          nextBoostAt = now + 55 + (1 - boost) * 190
        }

        // Atualiza flashes e propaga para os ramos filhos
        const nextFlashes: ElectricFlash[] = []
        for (const fl of flashes) {
          fl.progress += fl.speed * dt
          const b = branches[fl.branchIdx]
          b.energy = Math.max(b.energy, fl.strength * (1 - fl.progress * 0.25))

          if (fl.progress >= 1) {
            for (const childIdx of b.children) {
              if (Math.random() < 0.78) {
                spawnFlash(childIdx, fl.strength * 0.88, 1.08)
              }
            }
          } else {
            nextFlashes.push(fl)
          }
        }
        flashes = nextFlashes
      }

      // 1. Filamentos base (sutis, orgânicos, afinando até a ponta)
      for (let i = 0; i < branches.length; i += 1) {
        const b = branches[i]
        if (animate) {
          b.energy = Math.max(0, b.energy - dt * 0.0024)
        }

        let nearBoost = 0
        if (boost > 0) {
          const d = Math.hypot(b.midX - pointerX, b.midY - pointerY)
          if (d < BOOST_RADIUS_PX) {
            nearBoost = (1 - d / BOOST_RADIUS_PX) * boost
          }
        }

        // Diminui levemente a opacidade bem no centro onde fica a frase grande para leitura limpa
        const centerDistX = Math.abs(b.midX - width * 0.5) / (width * 0.5)
        const centerDistY = Math.abs(b.midY - height * 0.42) / (height * 0.5)
        const centerClear = clamp01((centerDistX * 0.8 + centerDistY * 0.65 - 0.18) / 0.55)
        const baseAlpha = (0.09 + centerClear * 0.13) * (b.depth === 0 ? 1 : b.depth === 1 ? 0.85 : 0.68)

        drawTaperedBranch(
          ctx,
          b,
          `rgba(120, 175, 255, ${(baseAlpha + nearBoost * 0.24).toFixed(3)})`,
          1,
        )

        // Brilho de flash curto (halo azul elétrico + núcleo branco-azulado)
        const activeEnergy = Math.min(1.2, b.energy + nearBoost * 0.55)
        if (activeEnergy > 0.05) {
          drawTaperedBranch(
            ctx,
            b,
            `rgba(96, 165, 250, ${(0.28 * activeEnergy).toFixed(3)})`,
            2.9,
          )
          drawTaperedBranch(
            ctx,
            b,
            `rgba(224, 242, 254, ${Math.min(0.95, 0.78 * activeEnergy).toFixed(3)})`,
            1.15,
          )
        }
      }

      // 2. Cabeça brilhante dos flashes correndo pelos ramos
      if (animate) {
        for (const fl of flashes) {
          const b = branches[fl.branchIdx]
          const segFloat = clamp01(fl.progress) * (b.pts.length - 1)
          const idx0 = Math.min(b.pts.length - 2, Math.floor(segFloat))
          const frac = segFloat - idx0
          const hx = b.pts[idx0].x + (b.pts[idx0 + 1].x - b.pts[idx0].x) * frac
          const hy = b.pts[idx0].y + (b.pts[idx0 + 1].y - b.pts[idx0].y) * frac

          ctx.fillStyle = `rgba(147, 197, 253, ${(0.26 * fl.strength).toFixed(3)})`
          ctx.beginPath()
          ctx.arc(hx, hy, b.depth === 0 ? 6.5 : 4.2, 0, Math.PI * 2)
          ctx.fill()

          ctx.fillStyle = `rgba(240, 249, 255, ${Math.min(1, 0.92 * fl.strength).toFixed(3)})`
          ctx.beginPath()
          ctx.arc(hx, hy, b.depth === 0 ? 2.1 : 1.35, 0, Math.PI * 2)
          ctx.fill()
        }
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
        buildOrganicTrees()
      }
      drawFrame(performance.now(), 16, false)
    }

    function tick(now: number) {
      rafId = 0
      if (!isVisible || !isTabVisible) return
      const minGap = isMobile ? 30 : 16
      if (now - lastFrameAt >= minGap) {
        const dt = Math.min(50, lastFrameAt ? now - lastFrameAt : 16)
        lastFrameAt = now
        drawFrame(now, dt, true)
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
   Divisão limpa e reta entre a abertura escura (#040A1C) e a parte clara (#FFFFFF),
   sem serrilhado e sem degradê — apenas filamentos finos e tortos atravessando
   suavemente para o fundo claro.
   ============================================================================ */
export function SynapseEdge({ className = '' }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none relative z-20 h-0 w-full select-none ${className}`}
    >
      {/* Linha reta limpa separando os dois mundos */}
      <div className="h-[1px] w-full bg-[#2563EB]/45" />

      {/* Filamentos finos e ramificados que nascem na borda reta e atravessam para o claro */}
      <svg
        viewBox="0 0 1200 54"
        preserveAspectRatio="none"
        className="absolute inset-x-0 -top-2 h-11 sm:h-13 w-full overflow-visible"
      >
        <g fill="none" strokeLinecap="round" strokeLinejoin="round">
          {/* Filamento esquerdo */}
          <path
            d="M 118 0 L 122 10 L 114 21 L 120 33 L 112 45"
            stroke="#2563EB"
            strokeOpacity="0.42"
            strokeWidth="1.25"
          />
          <path
            d="M 114 21 L 103 29 L 97 38"
            stroke="#3B82F6"
            strokeOpacity="0.32"
            strokeWidth="0.75"
          />
          <path
            d="M 120 33 L 129 41 L 134 48"
            stroke="#3B82F6"
            strokeOpacity="0.25"
            strokeWidth="0.6"
          />

          {/* Filamento centro-esquerda */}
          <path
            d="M 356 0 L 352 12 L 361 23 L 355 36 L 362 47"
            stroke="#1D4ED8"
            strokeOpacity="0.38"
            strokeWidth="1.15"
          />
          <path
            d="M 361 23 L 374 31 L 382 39"
            stroke="#2563EB"
            strokeOpacity="0.26"
            strokeWidth="0.7"
          />

          {/* Filamento central delicado */}
          <path
            d="M 608 0 L 613 11 L 605 22 L 611 32 L 606 42"
            stroke="#2563EB"
            strokeOpacity="0.34"
            strokeWidth="1.05"
          />
          <path
            d="M 605 22 L 594 31 L 589 39"
            stroke="#60A5FA"
            strokeOpacity="0.3"
            strokeWidth="0.65"
          />

          {/* Filamento centro-direita */}
          <path
            d="M 852 0 L 847 13 L 857 25 L 851 39 L 858 50"
            stroke="#1D4ED8"
            strokeOpacity="0.4"
            strokeWidth="1.2"
          />
          <path
            d="M 857 25 L 870 33 L 877 42"
            stroke="#3B82F6"
            strokeOpacity="0.28"
            strokeWidth="0.7"
          />
          <path
            d="M 847 13 L 836 22 L 831 30"
            stroke="#60A5FA"
            strokeOpacity="0.25"
            strokeWidth="0.6"
          />

          {/* Filamento direito */}
          <path
            d="M 1086 0 L 1091 11 L 1082 23 L 1089 35 L 1083 46"
            stroke="#2563EB"
            strokeOpacity="0.42"
            strokeWidth="1.2"
          />
          <path
            d="M 1082 23 L 1070 32 L 1064 41"
            stroke="#3B82F6"
            strokeOpacity="0.28"
            strokeWidth="0.7"
          />
        </g>
      </svg>
    </div>
  )
}
