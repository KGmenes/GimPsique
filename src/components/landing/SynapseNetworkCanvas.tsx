import { useEffect, useRef } from 'react'

/**
 * Rede orgânica e calma de sinapses (abertura do GimPsique).
 *
 * Direção visual e sensorial:
 * - Fundo azul profundo e sereno (#081733 na seção), sem degradê.
 * - Pontos suaves ligados por fios finos e curvos (curvas Bézier orgânicas),
 *   respirando devagar como quem dorme tranquilo.
 * - Zero raios, faíscas, relâmpagos, explosões ou brilho agressivo.
 * - Ao passar o mouse ou tocar com o dedo, nasce um estímulo suave naquele ponto:
 *   um pulso de luz macia percorre os fios vizinhos, acende os pontos ao redor com
 *   calma e se apaga devagar, como onda em água parada. Longe do toque, tudo volta
 *   ao repouso.
 * - Leve no celular: listeners 100% passivos (nunca briga com a rolagem), pausa
 *   fora da tela e em aba oculta, e respeita prefers-reduced-motion mostrando a
 *   rede parada e serena.
 */

interface CalmNode {
  id: number
  baseX: number
  baseY: number
  x: number
  y: number
  radius: number
  breathPhase: number
  breathPeriod: number
  driftPhaseX: number
  driftPhaseY: number
  driftAmp: number
  calmQuietFactor: number
  /** Brilho suave atual provocado por ondas (0 = repouso, 1 = pico calmo) */
  glow: number
  /** Alvo suave do brilho para transição sem saltos */
  glowTarget: number
  neighbors: number[]
}

interface CurvedEdge {
  id: number
  a: number
  b: number
  /** Fator perpendicular de curvatura orgânica (-0.22 a +0.22) */
  curveSign: number
  curveMag: number
  /** Brilho residual suave do fio após passagem de onda */
  glow: number
}

interface CalmWave {
  edgeId: number
  from: number
  to: number
  progress: number
  durationMs: number
  strength: number
  hop: number
  maxHops: number
  visited: Set<number>
  relayed: boolean
}

interface WaterRipple {
  x: number
  y: number
  ageMs: number
  durationMs: number
  maxRadius: number
  alpha: number
}

function createSeededRng(seed: number) {
  let state = seed >>> 0
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0
    return state / 4294967296
  }
}

function easeInOutSine(t: number): number {
  return -(Math.cos(Math.PI * t) - 1) / 2
}

function getEdgeControlPoint(
  a: CalmNode,
  b: CalmNode,
  edge: CurvedEdge,
): { cx: number; cy: number } {
  const mx = (a.x + b.x) * 0.5
  const my = (a.y + b.y) * 0.5
  const dx = b.x - a.x
  const dy = b.y - a.y
  const len = Math.hypot(dx, dy) || 1
  const nx = -dy / len
  const ny = dx / len
  const offset = len * edge.curveMag * edge.curveSign
  return {
    cx: mx + nx * offset,
    cy: my + ny * offset,
  }
}

function quadPoint(
  ax: number,
  ay: number,
  cx: number,
  cy: number,
  bx: number,
  by: number,
  t: number,
): { x: number; y: number } {
  const inv = 1 - t
  return {
    x: inv * inv * ax + 2 * inv * t * cx + t * t * bx,
    y: inv * inv * ay + 2 * inv * t * cy + t * t * by,
  }
}

function drawSoftNode(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  baseRadius: number,
  restAlpha: number,
  glow: number,
) {
  const r = baseRadius + glow * 1.45

  // Halo externo muito macio (círculos concêntricos suaves, sem degradê nem brilho duro)
  const outerAlpha = Math.min(0.14, restAlpha * 0.16 + glow * 0.11)
  if (outerAlpha > 0.004) {
    ctx.beginPath()
    ctx.arc(x, y, r * 4.4, 0, Math.PI * 2)
    ctx.fillStyle = `rgba(147, 197, 253, ${outerAlpha.toFixed(3)})`
    ctx.fill()
  }

  const midAlpha = Math.min(0.28, restAlpha * 0.32 + glow * 0.22)
  if (midAlpha > 0.004) {
    ctx.beginPath()
    ctx.arc(x, y, r * 2.25, 0, Math.PI * 2)
    ctx.fillStyle = `rgba(186, 220, 255, ${midAlpha.toFixed(3)})`
    ctx.fill()
  }

  // Núcleo sereno do ponto
  const coreAlpha = Math.min(0.92, restAlpha * 0.92 + glow * 0.62)
  ctx.beginPath()
  ctx.arc(x, y, r, 0, Math.PI * 2)
  ctx.fillStyle =
    glow > 0.25
      ? `rgba(226, 241, 255, ${coreAlpha.toFixed(3)})`
      : `rgba(180, 212, 248, ${coreAlpha.toFixed(3)})`
  ctx.fill()
}

export function SynapseNetworkCanvas({ className = '' }: { className?: string }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas || typeof window === 'undefined') return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const host = canvas.closest('section') ?? canvas.parentElement ?? canvas
    const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)')
    let reducedMotion = motionQuery.matches

    let width = 0
    let height = 0
    let isMobile = false
    let nodes: CalmNode[] = []
    let edges: CurvedEdge[] = []
    const edgeLookup = new Map<string, number>()
    let waves: CalmWave[] = []
    let ripples: WaterRipple[] = []

    let isVisible = true
    let isTabVisible = !document.hidden
    let rafId = 0
    let lastFrameAt = 0
    let lastAmbientAt = 0
    let lastStimulusAt = 0
    let lastStimulusX = -9999
    let lastStimulusY = -9999
    let lastUserInteractionAt = 0

    function edgeKey(u: number, v: number): string {
      return u < v ? `${u}:${v}` : `${v}:${u}`
    }

    function buildNetwork(w: number, h: number) {
      nodes = []
      edges = []
      edgeLookup.clear()
      waves = []
      ripples = []

      isMobile = w < 640
      const isTablet = w >= 640 && w < 960
      const cols = isMobile ? 5 : isTablet ? 7 : 9
      const rows = isMobile ? 5 : isTablet ? 5 : 6
      const rng = createSeededRng(isMobile ? 202611 : 202649)

      const padX = Math.max(22, w * 0.045)
      const padY = Math.max(24, h * 0.06)
      const cellW = (w - padX * 2) / Math.max(1, cols - 1)
      const cellH = (h - padY * 2) / Math.max(1, rows - 1)

      let idCounter = 0
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          // Deslocamento orgânico suave (sem grade geométrica dura)
          const jitterX = (rng() - 0.5) * cellW * 0.52
          const jitterY = (rng() - 0.5) * cellH * 0.48
          const bx = Math.max(16, Math.min(w - 16, padX + c * cellW + jitterX))
          const by = Math.max(18, Math.min(h - 18, padY + r * cellH + jitterY))

          // Zona central do título e botões levemente mais serena para preservar contraste
          const nx = (bx / Math.max(1, w) - 0.5) / 0.34
          const ny = (by / Math.max(1, h) - 0.44) / 0.34
          const centerDistSq = nx * nx + ny * ny
          const calmQuietFactor = centerDistSq < 1 ? 0.52 + centerDistSq * 0.48 : 1

          // Fase de respiração suave acompanhando a largura, criando respiração fluida
          const breathPhase = (bx / Math.max(1, w)) * Math.PI * 2.1 + rng() * 1.1

          nodes.push({
            id: idCounter++,
            baseX: bx,
            baseY: by,
            x: bx,
            y: by,
            radius: isMobile ? 1.85 + rng() * 1.05 : 2.1 + rng() * 1.25,
            breathPhase,
            breathPeriod: 7800 + rng() * 3200,
            driftPhaseX: rng() * Math.PI * 2,
            driftPhaseY: rng() * Math.PI * 2,
            driftAmp: isMobile ? 1.8 + rng() * 1.1 : 2.2 + rng() * 1.6,
            calmQuietFactor,
            glow: 0,
            glowTarget: 0,
            neighbors: [],
          })
        }
      }

      // Conectar cada ponto aos vizinhos mais próximos com fios curvos e espaçados
      const maxEdgeDist = Math.hypot(cellW, cellH) * 1.28
      const maxDegree = isMobile ? 3 : 4

      for (let i = 0; i < nodes.length; i++) {
        const a = nodes[i]
        const candidates: { idx: number; dist: number }[] = []

        for (let j = 0; j < nodes.length; j++) {
          if (i === j) continue
          const b = nodes[j]
          const d = Math.hypot(b.baseX - a.baseX, b.baseY - a.baseY)
          if (d <= maxEdgeDist && d >= 28) {
            candidates.push({ idx: j, dist: d })
          }
        }

        candidates.sort((u, v) => u.dist - v.dist)

        for (const cand of candidates) {
          if (a.neighbors.length >= maxDegree) break
          const b = nodes[cand.idx]
          if (b.neighbors.length >= maxDegree) continue
          const key = edgeKey(i, cand.idx)
          if (edgeLookup.has(key)) continue

          const edgeId = edges.length
          edges.push({
            id: edgeId,
            a: i,
            b: cand.idx,
            curveSign: (i + cand.idx) % 2 === 0 ? 1 : -1,
            curveMag: 0.1 + rng() * 0.12,
            glow: 0,
          })
          edgeLookup.set(key, edgeId)
          a.neighbors.push(cand.idx)
          b.neighbors.push(i)
        }
      }

      // Garante que nenhum nó fique completamente isolado
      for (let i = 0; i < nodes.length; i++) {
        if (nodes[i].neighbors.length > 0) continue
        let closest = -1
        let bestDist = Infinity
        for (let j = 0; j < nodes.length; j++) {
          if (i === j) continue
          const d = Math.hypot(nodes[j].baseX - nodes[i].baseX, nodes[j].baseY - nodes[i].baseY)
          if (d < bestDist) {
            bestDist = d
            closest = j
          }
        }
        if (closest >= 0) {
          const key = edgeKey(i, closest)
          if (!edgeLookup.has(key)) {
            const edgeId = edges.length
            edges.push({
              id: edgeId,
              a: i,
              b: closest,
              curveSign: 1,
              curveMag: 0.14,
              glow: 0,
            })
            edgeLookup.set(key, edgeId)
            nodes[i].neighbors.push(closest)
            nodes[closest].neighbors.push(i)
          }
        }
      }

      // No modo de movimento reduzido, ilumina suavemente alguns pontos periféricos
      if (reducedMotion && nodes.length > 4) {
        const calmAccentIds = [1, Math.floor(nodes.length * 0.28), Math.floor(nodes.length * 0.72)]
        for (const idx of calmAccentIds) {
          const n = nodes[idx]
          if (!n) continue
          n.glow = 0.55
          for (const nb of n.neighbors.slice(0, 2)) {
            const eid = edgeLookup.get(edgeKey(n.id, nb))
            if (eid !== undefined) edges[eid].glow = 0.36
            nodes[nb].glow = Math.max(nodes[nb].glow, 0.28)
          }
        }
      }
    }

    function spawnWaveFromNode(
      originId: number,
      strength: number,
      maxHops: number,
      maxNeighborsToSpread: number,
    ) {
      const origin = nodes[originId]
      if (!origin) return

      origin.glowTarget = Math.max(origin.glowTarget, Math.min(1, strength))

      const maxWaves = isMobile ? 16 : 28
      const visited = new Set<number>([originId])
      const neighbors = origin.neighbors.slice(0, maxNeighborsToSpread)

      for (const nbId of neighbors) {
        if (waves.length >= maxWaves) break
        const eid = edgeLookup.get(edgeKey(originId, nbId))
        if (eid === undefined) continue
        visited.add(nbId)
        waves.push({
          edgeId: eid,
          from: originId,
          to: nbId,
          progress: 0,
          durationMs: 1180 + (nbId % 4) * 110,
          strength: strength * 0.88,
          hop: 1,
          maxHops,
          visited: new Set(visited),
          relayed: false,
        })
      }
    }

    function triggerStimulusAt(x: number, y: number, isClickOrTap: boolean) {
      if (reducedMotion || nodes.length === 0) return

      const now = performance.now()
      const distFromLast = Math.hypot(x - lastStimulusX, y - lastStimulusY)
      const minInterval = isClickOrTap ? 90 : isMobile ? 260 : 210
      const minMoveDist = isClickOrTap ? 0 : 34

      if (!isClickOrTap && now - lastStimulusAt < minInterval && distFromLast < minMoveDist) {
        return
      }
      if (!isClickOrTap && now - lastStimulusAt < 140) {
        return
      }

      lastStimulusAt = now
      lastStimulusX = x
      lastStimulusY = y
      lastUserInteractionAt = now

      // Onda de superfície d'água muito sutil exatamente onde o mouse ou dedo encostou
      if (ripples.length < (isMobile ? 4 : 6)) {
        ripples.push({
          x,
          y,
          ageMs: 0,
          durationMs: isClickOrTap ? 1650 : 1400,
          maxRadius: isClickOrTap ? 56 : 42,
          alpha: isClickOrTap ? 0.24 : 0.16,
        })
      }

      // Encontra o ponto mais próximo do toque para propagar o estímulo pelos fios
      const scored = nodes
        .map((n) => ({
          id: n.id,
          dist: Math.hypot(n.x - x, n.y - y),
        }))
        .sort((a, b) => a.dist - b.dist)

      const nearest = scored[0]
      if (!nearest || nearest.dist > 290) return

      const maxHops = isMobile ? 2 : 3
      const spreadCount = isClickOrTap ? 4 : 3
      spawnWaveFromNode(nearest.id, isClickOrTap ? 0.92 : 0.76, maxHops, spreadCount)

      // Se houver um segundo ponto muito perto do toque, acorda suavemente junto
      const second = scored[1]
      if (second && second.dist < 135) {
        nodes[second.id].glowTarget = Math.max(nodes[second.id].glowTarget, 0.54)
      }
    }

    function triggerAmbientBreathWave(now: number) {
      if (nodes.length === 0 || waves.length > (isMobile ? 4 : 7)) return
      // Escolhe um nó fora da região central para iniciar uma respiração serena
      const candidates = nodes.filter((n) => n.calmQuietFactor >= 0.85 && n.neighbors.length >= 2)
      const pool = candidates.length > 0 ? candidates : nodes
      const pickIndex = Math.floor((now / 4300) % pool.length)
      const chosen = pool[pickIndex]
      if (!chosen) return
      spawnWaveFromNode(chosen.id, 0.56, 2, 2)
    }

    function renderFrame(now: number, dtMs: number) {
      if (!ctx || width <= 0 || height <= 0) return

      // Limpa deixando o fundo azul profundo e sólido da seção (#081733) aparecer
      ctx.clearRect(0, 0, width, height)

      // 1. Atualiza respiração e deriva suave de cada nó
      for (const n of nodes) {
        if (!reducedMotion) {
          const driftT = now * 0.00028
          n.x = n.baseX + Math.sin(driftT + n.driftPhaseX) * n.driftAmp
          n.y = n.baseY + Math.cos(driftT * 0.86 + n.driftPhaseY) * n.driftAmp

          // Sobe suavemente em direção ao alvo e decai bem devagar (como água voltando ao repouso)
          if (n.glow < n.glowTarget) {
            n.glow = Math.min(n.glowTarget, n.glow + dtMs * 0.0026)
          } else {
            n.glow = Math.max(0, n.glow - dtMs * 0.00038)
          }
          n.glowTarget = Math.max(0, n.glowTarget - dtMs * 0.00052)
        } else {
          n.x = n.baseX
          n.y = n.baseY
        }
      }

      // 2. Atualiza brilho residual dos fios e avança ondas suaves
      if (!reducedMotion) {
        for (const e of edges) {
          if (e.glow > 0) {
            e.glow = Math.max(0, e.glow - dtMs * 0.00034)
          }
        }

        const nextWaves: CalmWave[] = []
        const maxWaves = isMobile ? 16 : 28

        for (const wv of waves) {
          wv.progress += dtMs / wv.durationMs
          const edge = edges[wv.edgeId]
          if (edge) {
            edge.glow = Math.max(edge.glow, wv.strength * 0.42 * Math.sin(Math.min(1, wv.progress) * Math.PI))
          }

          if (wv.progress >= 1) {
            if (!wv.relayed) {
              wv.relayed = true
              const targetNode = nodes[wv.to]
              if (targetNode) {
                targetNode.glowTarget = Math.max(targetNode.glowTarget, wv.strength * 0.82)
                // Propaga suavemente para os próximos vizinhos (como onda perdendo força devagar)
                if (wv.hop < wv.maxHops && wv.strength > 0.22) {
                  let relayedCount = 0
                  for (const nextNb of targetNode.neighbors) {
                    if (wv.visited.has(nextNb)) continue
                    if (nextWaves.length + waves.length >= maxWaves) break
                    if (relayedCount >= 2) break
                    const nextEdgeId = edgeLookup.get(edgeKey(targetNode.id, nextNb))
                    if (nextEdgeId === undefined) continue
                    const nextVisited = new Set(wv.visited)
                    nextVisited.add(nextNb)
                    nextWaves.push({
                      edgeId: nextEdgeId,
                      from: targetNode.id,
                      to: nextNb,
                      progress: 0,
                      durationMs: wv.durationMs + 220,
                      strength: wv.strength * 0.62,
                      hop: wv.hop + 1,
                      maxHops: wv.maxHops,
                      visited: nextVisited,
                      relayed: false,
                    })
                    relayedCount++
                  }
                }
              }
            }
          } else {
            nextWaves.push(wv)
          }
        }
        waves = nextWaves

        // Atualiza anéis suaves do ponto de toque
        const nextRipples: WaterRipple[] = []
        for (const rp of ripples) {
          rp.ageMs += dtMs
          if (rp.ageMs < rp.durationMs) {
            nextRipples.push(rp)
          }
        }
        ripples = nextRipples

        // Onda espontânea muito calma quando não há toque recente
        const idleMs = now - lastUserInteractionAt
        const ambientInterval = isMobile ? 6400 : 5200
        if (idleMs > 2800 && now - lastAmbientAt > ambientInterval) {
          lastAmbientAt = now
          triggerAmbientBreathWave(now)
        }
      }

      // 3. Desenha todos os fios finos e curvos (estado calmo + brilho macio da onda)
      ctx.lineCap = 'round'
      ctx.lineJoin = 'round'
      for (const edge of edges) {
        const a = nodes[edge.a]
        const b = nodes[edge.b]
        if (!a || !b) continue

        const { cx, cy } = getEdgeControlPoint(a, b, edge)
        const quiet = Math.min(a.calmQuietFactor, b.calmQuietFactor)
        const breath = reducedMotion
          ? 0.5
          : 0.5 + 0.5 * Math.sin((now / a.breathPeriod) * Math.PI * 2 + a.breathPhase)

        const baseAlpha = (0.095 + breath * 0.045) * quiet
        const activeAlpha = edge.glow * 0.34
        const alpha = Math.min(0.46, baseAlpha + activeAlpha)

        ctx.beginPath()
        ctx.moveTo(a.x, a.y)
        ctx.quadraticCurveTo(cx, cy, b.x, b.y)
        ctx.strokeStyle =
          edge.glow > 0.08
            ? `rgba(165, 208, 255, ${alpha.toFixed(3)})`
            : `rgba(148, 184, 232, ${alpha.toFixed(3)})`
        ctx.lineWidth = 0.85 + edge.glow * 0.65
        ctx.stroke()
      }

      // 4. Desenha os pulsos macios viajando pelas curvas (sem raio, sem faísca)
      if (!reducedMotion) {
        for (const wv of waves) {
          const edge = edges[wv.edgeId]
          const a = nodes[wv.from]
          const b = nodes[wv.to]
          if (!edge || !a || !b) continue

          const { cx, cy } = getEdgeControlPoint(nodes[edge.a], nodes[edge.b], edge)
          const tHead = easeInOutSine(Math.min(1, Math.max(0, wv.progress)))
          const tailLen = 0.34
          const tTail = Math.max(0, tHead - tailLen)
          const envelope = Math.sin(Math.min(1, wv.progress) * Math.PI)
          const quiet = (a.calmQuietFactor + b.calmQuietFactor) * 0.5
          const pulseStrength = wv.strength * envelope * (0.65 + 0.35 * quiet)

          if (pulseStrength <= 0.015) continue

          // Cauda luminosa suave abraçando a curva Bézier
          const steps = 8
          ctx.beginPath()
          for (let s = 0; s <= steps; s++) {
            const t = tTail + ((tHead - tTail) * s) / steps
            const pt = quadPoint(a.x, a.y, cx, cy, b.x, b.y, t)
            if (s === 0) ctx.moveTo(pt.x, pt.y)
            else ctx.lineTo(pt.x, pt.y)
          }
          ctx.strokeStyle = `rgba(186, 224, 255, ${(pulseStrength * 0.52).toFixed(3)})`
          ctx.lineWidth = 1.55 + pulseStrength * 0.9
          ctx.stroke()

          // Gota macia de luz na ponta da onda
          const head = quadPoint(a.x, a.y, cx, cy, b.x, b.y, tHead)
          ctx.beginPath()
          ctx.arc(head.x, head.y, 4.8 + pulseStrength * 2.4, 0, Math.PI * 2)
          ctx.fillStyle = `rgba(165, 208, 255, ${(pulseStrength * 0.2).toFixed(3)})`
          ctx.fill()

          ctx.beginPath()
          ctx.arc(head.x, head.y, 2.0 + pulseStrength * 0.85, 0, Math.PI * 2)
          ctx.fillStyle = `rgba(232, 244, 255, ${(pulseStrength * 0.82).toFixed(3)})`
          ctx.fill()
        }

        // Anel suave no local do toque, como gota em água parada
        for (const rp of ripples) {
          const p = Math.min(1, rp.ageMs / rp.durationMs)
          const eased = 1 - (1 - p) * (1 - p)
          const radius = 7 + eased * rp.maxRadius
          const alpha = rp.alpha * (1 - p) * (1 - p)
          if (alpha <= 0.004) continue

          ctx.beginPath()
          ctx.arc(rp.x, rp.y, radius, 0, Math.PI * 2)
          ctx.strokeStyle = `rgba(176, 216, 255, ${alpha.toFixed(3)})`
          ctx.lineWidth = 1.15
          ctx.stroke()
        }
      }

      // 5. Desenha os pontos suaves da rede (respiração calma + brilho da onda)
      for (const n of nodes) {
        const breath = reducedMotion
          ? 0.55
          : 0.5 + 0.5 * Math.sin((now / n.breathPeriod) * Math.PI * 2 + n.breathPhase)
        const restAlpha = (0.24 + breath * 0.16) * n.calmQuietFactor
        drawSoftNode(ctx, n.x, n.y, n.radius, restAlpha, n.glow)
      }
    }

    function resize() {
      if (!canvas || !ctx) return
      const rect = canvas.getBoundingClientRect()
      const nextW = Math.max(1, Math.round(rect.width))
      const nextH = Math.max(1, Math.round(rect.height))
      if (nextW === width && nextH === height && nodes.length > 0) return

      width = nextW
      height = nextH
      const mobileNow = width < 640
      const dpr = Math.min(window.devicePixelRatio || 1, mobileNow ? 1.5 : 2)

      canvas.width = Math.round(width * dpr)
      canvas.height = Math.round(height * dpr)
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)

      buildNetwork(width, height)
      renderFrame(performance.now(), 16)
    }

    function tick(now: number) {
      rafId = 0
      if (!isVisible || !isTabVisible || reducedMotion) return

      const minFrameMs = isMobile ? 33 : 22
      const elapsed = lastFrameAt ? now - lastFrameAt : minFrameMs
      if (elapsed >= minFrameMs - 2) {
        lastFrameAt = now
        renderFrame(now, Math.min(elapsed, 64))
      }

      rafId = window.requestAnimationFrame(tick)
    }

    function syncLoop() {
      if (reducedMotion) {
        if (rafId) {
          window.cancelAnimationFrame(rafId)
          rafId = 0
        }
        renderFrame(performance.now(), 0)
        return
      }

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

    function toCanvasPoint(clientX: number, clientY: number) {
      const rect = canvas?.getBoundingClientRect()
      if (!rect) return null
      return {
        x: clientX - rect.left,
        y: clientY - rect.top,
      }
    }

    function onPointerMove(e: PointerEvent) {
      if (e.pointerType === 'touch') return
      const pt = toCanvasPoint(e.clientX, e.clientY)
      if (!pt) return
      triggerStimulusAt(pt.x, pt.y, false)
    }

    function onPointerDown(e: PointerEvent) {
      const pt = toCanvasPoint(e.clientX, e.clientY)
      if (!pt) return
      triggerStimulusAt(pt.x, pt.y, true)
    }

    function onTouchStart(e: TouchEvent) {
      const touch = e.touches[0]
      if (!touch) return
      const pt = toCanvasPoint(touch.clientX, touch.clientY)
      if (!pt) return
      triggerStimulusAt(pt.x, pt.y, true)
    }

    function onTouchMove(e: TouchEvent) {
      const touch = e.touches[0]
      if (!touch) return
      const pt = toCanvasPoint(touch.clientX, touch.clientY)
      if (!pt) return
      triggerStimulusAt(pt.x, pt.y, false)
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

    const onMotionPrefChange = (e: MediaQueryListEvent) => {
      reducedMotion = e.matches
      buildNetwork(width, height)
      syncLoop()
    }
    motionQuery.addEventListener?.('change', onMotionPrefChange)

    // Todos os eventos são passivos para nunca bloquear nem brigar com a rolagem no celular
    host.addEventListener('pointermove', onPointerMove, { passive: true })
    host.addEventListener('pointerdown', onPointerDown, { passive: true })
    host.addEventListener('touchstart', onTouchStart, { passive: true })
    host.addEventListener('touchmove', onTouchMove, { passive: true })

    resize()
    // Dispara uma primeira onda muito sutil após abrir a página para comunicar a calma imediatamente
    if (!reducedMotion) {
      lastAmbientAt = performance.now() - 3600
    }
    syncLoop()

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId)
      resizeObserver?.disconnect()
      intersectionObserver?.disconnect()
      document.removeEventListener('visibilitychange', onVisibility)
      motionQuery.removeEventListener?.('change', onMotionPrefChange)
      host.removeEventListener('pointermove', onPointerMove)
      host.removeEventListener('pointerdown', onPointerDown)
      host.removeEventListener('touchstart', onTouchStart)
      host.removeEventListener('touchmove', onTouchMove)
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
   Corte limpo, reto e sereno entre a abertura azul profunda (#081733) e a
   parte clara da página (#FFFFFF), sem degradê e sem raios.
   ============================================================================ */
export function SynapseEdge({ className = '' }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none relative z-20 h-[1px] w-full bg-[#1E3A6E]/35 select-none ${className}`}
    />
  )
}
