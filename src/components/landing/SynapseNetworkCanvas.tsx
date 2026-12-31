import { useEffect, useRef } from 'react'

/**
 * Abertura com neurônios anatômicos calmos (estilo sala de aula de psicologia).
 *
 * - 5 a 7 neurônios posicionados nas bordas da abertura azul profunda (#081733),
 *   deixando o centro totalmente livre e legível para o título e os botões.
 * - Cada neurônio tem corpo celular redondo com núcleo suave, galhinhos (dendritos)
 *   ramificados, um fio comprido curvo (axônio) e bolinhas terminais voltadas para
 *   o próximo neurônio, com espacinho visível (fenda sináptica) entre eles.
 * - Cores apenas da identidade GimPsique (azul claro suave, azul névoa e azul mais
 *   luminoso no fio), com luz quente discreta apenas no sinal que atravessa.
 * - Sem toque: respiração bem lenta e um sinal espontâneo ocasional e sereno.
 * - Com mouse ou dedo: resposta imediata e mais nítida: o neurônio mais próximo
 *   acende com calma, o sinal percorre o fio comprido, atravessa a fenda em
 *   pontinhos de luz até o próximo neurônio, que responde acendendo e apaga devagar.
 * - Listeners 100% passivos (nunca briga com a rolagem no celular), pausa fora da
 *   tela e modo estático bonito em aparelhos fracos ou com redução de movimento.
 */

interface Point {
  x: number
  y: number
}

interface DendriteBranch {
  /** Pontos da curva quadrática principal (do corpo até a ponta) */
  start: Point
  ctrl: Point
  end: Point
  width: number
  /** Sub-galhinhos saindo da ramificação principal */
  twigs: {
    originT: number
    ctrl: Point
    end: Point
    width: number
  }[]
  /** Se este galhinho está voltado para receber a sinapse do neurônio anterior */
  receptive?: boolean
}

interface TerminalBranch {
  start: Point
  ctrl: Point
  bouton: Point
  boutonRadius: number
  /** Ponto de destino nos galhinhos do próximo neurônio (após a fenda visível) */
  receptorTip: Point | null
}

interface ClassroomNeuron {
  id: number
  soma: Point
  somaRadius: number
  nucleusOffset: Point
  depthAlpha: number
  scale: number
  breathPhase: number
  breathPeriod: number
  dendrites: DendriteBranch[]
  /** Curva cúbica do axônio comprido (p0 = início no corpo, p3 = base dos terminais) */
  axon: {
    p0: Point
    p1: Point
    p2: Point
    p3: Point
  }
  /** Ângulo geral de saída do axônio para desenhar o cone de implantação suave */
  axonExitAngle: number
  terminals: TerminalBranch[]
  /** Índice do neurônio seguinte ligado pela fenda sináptica (null se terminal livre) */
  targetNeuronId: number | null
  /** Estados dinâmicos de iluminação (0 = repouso, 1 = pico calmo) */
  dendriteGlow: number
  somaGlow: number
  somaTarget: number
  terminalGlow: number
}

interface AxonImpulse {
  neuronId: number
  progress: number
  durationMs: number
  strength: number
  isUserTriggered: boolean
  synapseReleased: boolean
}

interface SynapticCleftDot {
  from: Point
  to: Point
  ctrl: Point
  targetNeuronId: number
  ageMs: number
  delayMs: number
  durationMs: number
  strength: number
  radius: number
  isUserTriggered: boolean
  delivered: boolean
  isPrimaryRelay: boolean
}

interface TouchRing {
  x: number
  y: number
  ageMs: number
  durationMs: number
  maxRadius: number
  alpha: number
}

function cubicPoint(p0: Point, p1: Point, p2: Point, p3: Point, t: number): Point {
  const u = 1 - t
  const tt = t * t
  const uu = u * u
  const uuu = uu * u
  const ttt = tt * t
  return {
    x: uuu * p0.x + 3 * uu * t * p1.x + 3 * u * tt * p2.x + ttt * p3.x,
    y: uuu * p0.y + 3 * uu * t * p1.y + 3 * u * tt * p2.y + ttt * p3.y,
  }
}

function cubicTangentAngle(p0: Point, p1: Point, p2: Point, p3: Point, t: number): number {
  const u = 1 - t
  const dx =
    3 * u * u * (p1.x - p0.x) +
    6 * u * t * (p2.x - p1.x) +
    3 * t * t * (p3.x - p2.x)
  const dy =
    3 * u * u * (p1.y - p0.y) +
    6 * u * t * (p2.y - p1.y) +
    3 * t * t * (p3.y - p2.y)
  return Math.atan2(dy, dx)
}

function quadPoint(p0: Point, ctrl: Point, p2: Point, t: number): Point {
  const u = 1 - t
  return {
    x: u * u * p0.x + 2 * u * t * ctrl.x + t * t * p2.x,
    y: u * u * p0.y + 2 * u * t * ctrl.y + t * t * p2.y,
  }
}

function easeInOutSine(t: number): number {
  return -(Math.cos(Math.PI * t) - 1) / 2
}

function isLowPowerDevice(): boolean {
  if (typeof navigator === 'undefined') return false
  const nav = navigator as Navigator & {
    deviceMemory?: number
    connection?: { saveData?: boolean }
  }
  if (nav.connection?.saveData) return true
  if (typeof nav.hardwareConcurrency === 'number' && nav.hardwareConcurrency > 0 && nav.hardwareConcurrency <= 1) {
    return true
  }
  if (typeof nav.deviceMemory === 'number' && nav.deviceMemory > 0 && nav.deviceMemory <= 1) {
    return true
  }
  return false
}

function createDendritesForNeuron(
  soma: Point,
  somaRadius: number,
  axonExitAngle: number,
  scale: number,
  incomingAngle: number | null,
  seedOffset: number,
): DendriteBranch[] {
  const branches: DendriteBranch[] = []
  const count = scale >= 0.85 ? 7 : 6

  // Distribui os galhinhos ao redor do corpo celular, deixando a saída do axônio limpa
  const startArc = axonExitAngle + 0.68
  const totalArc = Math.PI * 2 - 1.36

  for (let i = 0; i < count; i++) {
    const frac = i / (count - 1)
    const wobble = Math.sin((i + 1) * 2.1 + seedOffset) * 0.14
    const angle = startArc + frac * totalArc + wobble

    // Verifica se este galhinho aponta para a fenda sináptica de entrada
    let isReceptive = false
    if (incomingAngle !== null) {
      const diff = Math.abs(Math.atan2(Math.sin(angle - incomingAngle), Math.cos(angle - incomingAngle)))
      if (diff < 0.72) {
        isReceptive = true
      }
    }

    const len = (isReceptive ? 34 : 26 + ((i * 7 + seedOffset * 5) % 15)) * scale
    const rootDist = somaRadius * 0.86
    const start: Point = {
      x: soma.x + Math.cos(angle) * rootDist,
      y: soma.y + Math.sin(angle) * rootDist,
    }
    const bendDir = i % 2 === 0 ? 1 : -1
    const perp = angle + bendDir * (Math.PI / 2)
    const curveAmt = (5 + ((i + seedOffset) % 4) * 2.4) * scale
    const end: Point = {
      x: soma.x + Math.cos(angle) * (rootDist + len),
      y: soma.y + Math.sin(angle) * (rootDist + len),
    }
    const ctrl: Point = {
      x: (start.x + end.x) * 0.5 + Math.cos(perp) * curveAmt,
      y: (start.y + end.y) * 0.5 + Math.sin(perp) * curveAmt,
    }

    // 2 sub-galhinhos delicados saindo do galho principal
    const twigs: DendriteBranch['twigs'] = []
    const twigSpecs = [
      { originT: 0.48, deltaAngle: 0.46 * bendDir, lenFactor: 0.48 },
      { originT: 0.72, deltaAngle: -0.44 * bendDir, lenFactor: 0.36 },
    ]
    for (const ts of twigSpecs) {
      const origin = quadPoint(start, ctrl, end, ts.originT)
      const twigAngle = angle + ts.deltaAngle
      const twigLen = len * ts.lenFactor
      const twigEnd: Point = {
        x: origin.x + Math.cos(twigAngle) * twigLen,
        y: origin.y + Math.sin(twigAngle) * twigLen,
      }
      const twigCtrl: Point = {
        x: (origin.x + twigEnd.x) * 0.5 + Math.cos(twigAngle + 1.2) * 3.2 * scale,
        y: (origin.y + twigEnd.y) * 0.5 + Math.sin(twigAngle + 1.2) * 3.2 * scale,
      }
      twigs.push({
        originT: ts.originT,
        ctrl: twigCtrl,
        end: twigEnd,
        width: Math.max(0.75, 1.05 * scale),
      })
    }

    branches.push({
      start,
      ctrl,
      end,
      width: Math.max(1.05, 1.65 * scale),
      twigs,
      receptive: isReceptive,
    })
  }

  return branches
}

interface NeuronBlueprint {
  id: number
  somaX: number
  somaY: number
  scale: number
  depthAlpha: number
  axonEndX: number
  axonEndY: number
  ctrl1X: number
  ctrl1Y: number
  ctrl2X: number
  ctrl2Y: number
  targetNeuronId: number | null
  incomingFromX?: number
  incomingFromY?: number
}

function buildNeurons(width: number, height: number): ClassroomNeuron[] {
  const isMobile = width < 640
  const isTablet = width >= 640 && width < 1024
  const sizeUnit = isMobile ? Math.min(width / 430, 0.92) : isTablet ? 0.9 : Math.min(1.12, width / 1280)

  const px = (fx: number) => fx * width
  const py = (fy: number) => fy * height

  // Composições sob medida para deixar o centro 100% livre para título, subtítulo e botões
  const blueprints: NeuronBlueprint[] = isMobile
    ? [
        // Faixa superior aberta (bem acima do selo e título): par sináptico horizontal limpo
        {
          id: 0,
          somaX: 0.14,
          somaY: 0.052,
          scale: 0.68 * sizeUnit,
          depthAlpha: 0.96,
          ctrl1X: 0.27,
          ctrl1Y: 0.022,
          ctrl2X: 0.42,
          ctrl2Y: 0.062,
          axonEndX: 0.56,
          axonEndY: 0.048,
          targetNeuronId: 1,
        },
        {
          id: 1,
          somaX: 0.82,
          somaY: 0.056,
          scale: 0.64 * sizeUnit,
          depthAlpha: 0.92,
          ctrl1X: 0.91,
          ctrl1Y: 0.11,
          ctrl2X: 0.96,
          ctrl2Y: 0.18,
          axonEndX: 0.955,
          axonEndY: 0.25,
          targetNeuronId: 4,
          incomingFromX: 0.56,
          incomingFromY: 0.048,
        },
        // Faixa inferior aberta (abaixo dos botões de atalho, sem sobrepor texto): segundo par sináptico
        {
          id: 2,
          somaX: 0.15,
          somaY: 0.946,
          scale: 0.66 * sizeUnit,
          depthAlpha: 0.94,
          ctrl1X: 0.29,
          ctrl1Y: 0.972,
          ctrl2X: 0.45,
          ctrl2Y: 0.928,
          axonEndX: 0.58,
          axonEndY: 0.946,
          targetNeuronId: 3,
        },
        {
          id: 3,
          somaX: 0.83,
          somaY: 0.946,
          scale: 0.62 * sizeUnit,
          depthAlpha: 0.88,
          ctrl1X: 0.91,
          ctrl1Y: 0.9,
          ctrl2X: 0.955,
          ctrl2Y: 0.84,
          axonEndX: 0.955,
          axonEndY: 0.77,
          targetNeuronId: null,
          incomingFromX: 0.58,
          incomingFromY: 0.946,
        },
        // Neurônio menor e mais apagado ao fundo na borda direita
        {
          id: 4,
          somaX: 0.955,
          somaY: 0.39,
          scale: 0.44 * sizeUnit,
          depthAlpha: 0.34,
          ctrl1X: 0.965,
          ctrl1Y: 0.49,
          ctrl2X: 0.94,
          ctrl2Y: 0.58,
          axonEndX: 0.93,
          axonEndY: 0.66,
          targetNeuronId: null,
          incomingFromX: 0.955,
          incomingFromY: 0.25,
        },
      ]
    : [
        // 6 neurônios no computador/tablet:
        // 2 maiores e bem nítidos nas laterais (0 e 2), 2 parceiros claros embaixo (1 e 3)
        // e 2 menores e mais apagados ao fundo superior (4 e 5), sem nada atrás do título central.

        // N0: Grande e nítido na lateral esquerda superior -> envia axônio comprido até N1
        {
          id: 0,
          somaX: 0.088,
          somaY: 0.25,
          scale: 1.05 * sizeUnit,
          depthAlpha: 1.0,
          ctrl1X: 0.135,
          ctrl1Y: 0.36,
          ctrl2X: 0.085,
          ctrl2Y: 0.47,
          axonEndX: 0.125,
          axonEndY: 0.575,
          targetNeuronId: 1,
          incomingFromX: 0.18,
          incomingFromY: 0.15,
        },
        // N1: Parceiro claro na lateral esquerda inferior (recebe sinapse de N0 com fenda visível)
        {
          id: 1,
          somaX: 0.105,
          somaY: 0.745,
          scale: 0.88 * sizeUnit,
          depthAlpha: 0.84,
          ctrl1X: 0.07,
          ctrl1Y: 0.83,
          ctrl2X: 0.045,
          ctrl2Y: 0.89,
          axonEndX: 0.025,
          axonEndY: 0.94,
          targetNeuronId: null,
          incomingFromX: 0.125,
          incomingFromY: 0.575,
        },
        // N2: Grande e nítido na lateral direita superior -> envia axônio comprido até N3
        {
          id: 2,
          somaX: 0.912,
          somaY: 0.27,
          scale: 1.05 * sizeUnit,
          depthAlpha: 1.0,
          ctrl1X: 0.865,
          ctrl1Y: 0.38,
          ctrl2X: 0.915,
          ctrl2Y: 0.49,
          axonEndX: 0.875,
          axonEndY: 0.595,
          targetNeuronId: 3,
          incomingFromX: 0.82,
          incomingFromY: 0.16,
        },
        // N3: Parceiro claro na lateral direita inferior (recebe sinapse de N2 com fenda visível)
        {
          id: 3,
          somaX: 0.895,
          somaY: 0.765,
          scale: 0.88 * sizeUnit,
          depthAlpha: 0.84,
          ctrl1X: 0.93,
          ctrl1Y: 0.84,
          ctrl2X: 0.955,
          ctrl2Y: 0.9,
          axonEndX: 0.975,
          axonEndY: 0.945,
          targetNeuronId: null,
          incomingFromX: 0.875,
          incomingFromY: 0.595,
        },
        // N4: Menor e mais apagado ao fundo (canto superior esquerdo, mais distante -> conecta em N0)
        {
          id: 4,
          somaX: 0.215,
          somaY: 0.105,
          scale: 0.62 * sizeUnit,
          depthAlpha: 0.42,
          ctrl1X: 0.185,
          ctrl1Y: 0.135,
          ctrl2X: 0.165,
          ctrl2Y: 0.16,
          axonEndX: 0.145,
          axonEndY: 0.185,
          targetNeuronId: 0,
        },
        // N5: Menor e mais apagado ao fundo (canto superior direito, mais distante -> conecta em N2)
        {
          id: 5,
          somaX: 0.785,
          somaY: 0.115,
          scale: 0.62 * sizeUnit,
          depthAlpha: 0.42,
          ctrl1X: 0.815,
          ctrl1Y: 0.145,
          ctrl2X: 0.835,
          ctrl2Y: 0.175,
          axonEndX: 0.855,
          axonEndY: 0.2,
          targetNeuronId: 2,
        },
      ]

  // Primeiro passo: cria corpo celular, galhinhos e curva do axônio
  const neurons: ClassroomNeuron[] = blueprints.map((bp, idx) => {
    const soma: Point = { x: px(bp.somaX), y: py(bp.somaY) }
    const somaRadius = 11.5 * bp.scale
    const ctrl1: Point = { x: px(bp.ctrl1X), y: py(bp.ctrl1Y) }
    const ctrl2: Point = { x: px(bp.ctrl2X), y: py(bp.ctrl2Y) }
    const axonEnd: Point = { x: px(bp.axonEndX), y: py(bp.axonEndY) }

    const axonExitAngle = Math.atan2(ctrl1.y - soma.y, ctrl1.x - soma.x)
    const p0: Point = {
      x: soma.x + Math.cos(axonExitAngle) * (somaRadius * 0.88),
      y: soma.y + Math.sin(axonExitAngle) * (somaRadius * 0.88),
    }

    const incomingAngle =
      bp.incomingFromX !== undefined && bp.incomingFromY !== undefined
        ? Math.atan2(py(bp.incomingFromY) - soma.y, px(bp.incomingFromX) - soma.x)
        : null

    const dendrites = createDendritesForNeuron(
      soma,
      somaRadius,
      axonExitAngle,
      bp.scale,
      incomingAngle,
      idx + 1,
    )

    return {
      id: bp.id,
      soma,
      somaRadius,
      nucleusOffset: {
        x: Math.cos(axonExitAngle + Math.PI) * (somaRadius * 0.16),
        y: Math.sin(axonExitAngle + Math.PI) * (somaRadius * 0.16),
      },
      depthAlpha: bp.depthAlpha,
      scale: bp.scale,
      breathPhase: idx * 1.35,
      breathPeriod: 8800 + (idx % 3) * 1400,
      dendrites,
      axon: { p0, p1: ctrl1, p2: ctrl2, p3: axonEnd },
      axonExitAngle,
      terminals: [],
      targetNeuronId: bp.targetNeuronId,
      dendriteGlow: 0,
      somaGlow: 0,
      somaTarget: 0,
      terminalGlow: 0,
    }
  })

  // Segundo passo: desenha os terminais com bolinhas na ponta do axônio mantendo um espacinho visível (fenda sináptica)
  for (const n of neurons) {
    const target = n.targetNeuronId !== null ? neurons.find((c) => c.id === n.targetNeuronId) ?? null : null
    const endAngle = cubicTangentAngle(n.axon.p0, n.axon.p1, n.axon.p2, n.axon.p3, 0.98)

    if (target) {
      // Calcula o vetor real da ponta do axônio até o corpo do próximo neurônio
      const dx = target.soma.x - n.axon.p3.x
      const dy = target.soma.y - n.axon.p3.y
      const distToTargetSoma = Math.hypot(dx, dy) || 1
      const dirAngle = Math.atan2(dy, dx)

      // Pontos receptivos nos galhinhos do neurônio alvo, garantindo fenda sináptica limpa de ~15-20px
      const cleftGap = Math.max(13, 18 * n.scale)
      const receptorDistFromTargetSoma = target.somaRadius + 24 * target.scale
      const availableForTerminal = Math.max(12, distToTargetSoma - receptorDistFromTargetSoma - cleftGap)
      const branchLen = Math.min(28 * n.scale, Math.max(14 * n.scale, availableForTerminal))

      // Cria 3 bolinhas terminais em leque suave e 3 galhinhos receptivos alinhados do outro lado do espacinho
      const spreadAngles = [-0.46, 0, 0.46]
      const terminals: TerminalBranch[] = []

      for (let k = 0; k < spreadAngles.length; k++) {
        const a = dirAngle + spreadAngles[k]
        const bouton: Point = {
          x: n.axon.p3.x + Math.cos(a) * branchLen,
          y: n.axon.p3.y + Math.sin(a) * branchLen,
        }
        const ctrl: Point = {
          x: n.axon.p3.x + Math.cos(dirAngle + spreadAngles[k] * 0.45) * (branchLen * 0.55),
          y: n.axon.p3.y + Math.sin(dirAngle + spreadAngles[k] * 0.45) * (branchLen * 0.55),
        }

        // Ponta do galho receptor do próximo neurônio do outro lado da fenda visível
        const receptorTip: Point = {
          x: bouton.x + Math.cos(dirAngle) * cleftGap,
          y: bouton.y + Math.sin(dirAngle) * cleftGap,
        }

        // Adiciona um galhinho receptor dedicado no neurônio alvo que termina exatamente na borda da fenda
        const receptorRootAngle = Math.atan2(receptorTip.y - target.soma.y, receptorTip.x - target.soma.x)
        const receptorStart: Point = {
          x: target.soma.x + Math.cos(receptorRootAngle) * (target.somaRadius * 0.85),
          y: target.soma.y + Math.sin(receptorRootAngle) * (target.somaRadius * 0.85),
        }
        const receptorCtrl: Point = {
          x: (receptorStart.x + receptorTip.x) * 0.5 + Math.cos(receptorRootAngle + (k - 1) * 1.15) * 9 * target.scale,
          y: (receptorStart.y + receptorTip.y) * 0.5 + Math.sin(receptorRootAngle + (k - 1) * 1.15) * 9 * target.scale,
        }
        target.dendrites.push({
          start: receptorStart,
          ctrl: receptorCtrl,
          end: receptorTip,
          width: Math.max(1.0, 1.45 * target.scale),
          twigs: [],
          receptive: true,
        })

        terminals.push({
          start: n.axon.p3,
          ctrl,
          bouton,
          boutonRadius: Math.max(2.1, 3.0 * n.scale),
          receptorTip,
        })
      }

      n.terminals = terminals
    } else {
      // Terminação suave livre na borda da tela (também com 3 bolinhas discretas)
      const spreadAngles = [-0.42, 0, 0.42]
      const branchLen = 18 * n.scale
      n.terminals = spreadAngles.map((da) => {
        const a = endAngle + da
        const bouton: Point = {
          x: n.axon.p3.x + Math.cos(a) * branchLen,
          y: n.axon.p3.y + Math.sin(a) * branchLen,
        }
        const ctrl: Point = {
          x: n.axon.p3.x + Math.cos(endAngle + da * 0.45) * (branchLen * 0.55),
          y: n.axon.p3.y + Math.sin(endAngle + da * 0.45) * (branchLen * 0.55),
        }
        return {
          start: n.axon.p3,
          ctrl,
          bouton,
          boutonRadius: Math.max(1.8, 2.5 * n.scale),
          receptorTip: null,
        }
      })
    }
  }

  return neurons
}

function drawNeuronBody(
  ctx: CanvasRenderingContext2D,
  n: ClassroomNeuron,
  breath: number,
  staticMode: boolean,
) {
  const depth = n.depthAlpha
  const g = n.somaGlow
  const dg = n.dendriteGlow
  const tg = n.terminalGlow
  const breathScale = staticMode ? 1 : 1 + (breath - 0.5) * 0.045
  const r = n.somaRadius * breathScale

  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'

  // 1. Galhinhos (dendritos) em azul névoa suave
  for (const br of n.dendrites) {
    const localGlow = br.receptive ? Math.max(dg, g * 0.65) : Math.max(dg * 0.45, g * 0.55)
    const restAlpha = (0.34 + breath * 0.08) * depth
    const alpha = Math.min(0.86, restAlpha + localGlow * 0.44)

    ctx.beginPath()
    ctx.moveTo(br.start.x, br.start.y)
    ctx.quadraticCurveTo(br.ctrl.x, br.ctrl.y, br.end.x, br.end.y)
    ctx.strokeStyle =
      localGlow > 0.25
        ? `rgba(218, 232, 246, ${alpha.toFixed(3)})`
        : `rgba(148, 184, 224, ${alpha.toFixed(3)})`
    ctx.lineWidth = br.width
    ctx.stroke()

    // Pequeno ponto receptivo discreto na ponta dos galhos que encaram a fenda sináptica
    if (br.receptive) {
      const tipAlpha = Math.min(0.85, (0.28 + breath * 0.08) * depth + localGlow * 0.5)
      ctx.beginPath()
      ctx.arc(br.end.x, br.end.y, Math.max(1.3, 1.8 * n.scale), 0, Math.PI * 2)
      ctx.fillStyle =
        localGlow > 0.25
          ? `rgba(255, 236, 198, ${tipAlpha.toFixed(3)})`
          : `rgba(164, 200, 238, ${tipAlpha.toFixed(3)})`
      ctx.fill()
    }

    for (const twig of br.twigs) {
      const origin = quadPoint(br.start, br.ctrl, br.end, twig.originT)
      ctx.beginPath()
      ctx.moveTo(origin.x, origin.y)
      ctx.quadraticCurveTo(twig.ctrl.x, twig.ctrl.y, twig.end.x, twig.end.y)
      ctx.strokeStyle = `rgba(148, 184, 224, ${(alpha * 0.78).toFixed(3)})`
      ctx.lineWidth = twig.width
      ctx.stroke()
    }
  }

  // 2. Fio comprido (axônio) em azul um pouco mais brilhante da identidade GimPsique
  const axonBaseAlpha = (0.5 + breath * 0.1) * depth
  ctx.beginPath()
  ctx.moveTo(n.axon.p0.x, n.axon.p0.y)
  ctx.bezierCurveTo(
    n.axon.p1.x,
    n.axon.p1.y,
    n.axon.p2.x,
    n.axon.p2.y,
    n.axon.p3.x,
    n.axon.p3.y,
  )
  ctx.strokeStyle = `rgba(182, 218, 255, ${Math.min(0.82, axonBaseAlpha + g * 0.18).toFixed(3)})`
  ctx.lineWidth = Math.max(1.25, 2.05 * n.scale)
  ctx.stroke()

  // Segmentos discretíssimos ao longo do axônio (referência sutil às bainhas da aula de psicologia)
  const sheathStops = [0.22, 0.44, 0.66, 0.84]
  for (const st of sheathStops) {
    const aPt = cubicPoint(n.axon.p0, n.axon.p1, n.axon.p2, n.axon.p3, Math.max(0.05, st - 0.055))
    const bPt = cubicPoint(n.axon.p0, n.axon.p1, n.axon.p2, n.axon.p3, Math.min(0.95, st + 0.055))
    ctx.beginPath()
    ctx.moveTo(aPt.x, aPt.y)
    ctx.lineTo(bPt.x, bPt.y)
    ctx.strokeStyle = `rgba(165, 208, 252, ${((0.15 + breath * 0.03) * depth).toFixed(3)})`
    ctx.lineWidth = Math.max(3.2, 5.2 * n.scale)
    ctx.stroke()
  }

  // 3. Terminação do axônio + bolinhas sinápticas antes do espacinho visível
  for (const term of n.terminals) {
    const tAlpha = Math.min(0.9, (0.46 + breath * 0.09) * depth + tg * 0.4)
    ctx.beginPath()
    ctx.moveTo(term.start.x, term.start.y)
    ctx.quadraticCurveTo(term.ctrl.x, term.ctrl.y, term.bouton.x, term.bouton.y)
    ctx.strokeStyle =
      tg > 0.25
        ? `rgba(255, 236, 198, ${tAlpha.toFixed(3)})`
        : `rgba(176, 214, 252, ${tAlpha.toFixed(3)})`
    ctx.lineWidth = Math.max(1.0, 1.35 * n.scale)
    ctx.stroke()

    // Aura suave da bolinha quando o sinal chega na sinapse
    if (tg > 0.06) {
      ctx.beginPath()
      ctx.arc(term.bouton.x, term.bouton.y, term.boutonRadius * 2.5, 0, Math.PI * 2)
      ctx.fillStyle = `rgba(255, 232, 186, ${(tg * 0.24 * depth).toFixed(3)})`
      ctx.fill()
    }

    // Bolinha terminal (botão sináptico)
    ctx.beginPath()
    ctx.arc(term.bouton.x, term.bouton.y, term.boutonRadius + tg * 0.65, 0, Math.PI * 2)
    ctx.fillStyle =
      tg > 0.2
        ? `rgba(255, 238, 204, ${Math.min(0.95, 0.56 * depth + tg * 0.45).toFixed(3)})`
        : `rgba(186, 222, 255, ${Math.min(0.86, (0.58 + breath * 0.1) * depth).toFixed(3)})`
    ctx.fill()
  }

  // 4. Corpo celular redondo (soma) em azul claro suave + núcleo delicado
  // Halo macio sem degradê (círculos concêntricos suaves)
  const auraAlpha = (0.06 + breath * 0.03) * depth + g * 0.15 * depth
  ctx.beginPath()
  ctx.arc(n.soma.x, n.soma.y, r * (2.25 + g * 0.55), 0, Math.PI * 2)
  ctx.fillStyle =
    g > 0.22
      ? `rgba(255, 236, 198, ${(auraAlpha * 0.78).toFixed(3)})`
      : `rgba(147, 197, 253, ${auraAlpha.toFixed(3)})`
  ctx.fill()

  ctx.beginPath()
  ctx.arc(n.soma.x, n.soma.y, r * (1.48 + g * 0.28), 0, Math.PI * 2)
  ctx.fillStyle =
    g > 0.22
      ? `rgba(255, 238, 206, ${(Math.min(0.26, g * 0.24) * depth).toFixed(3)})`
      : `rgba(165, 208, 252, ${((0.09 + breath * 0.04) * depth).toFixed(3)})`
  ctx.fill()

  // Corpo celular preenchido + contorno limpo
  ctx.beginPath()
  ctx.arc(n.soma.x, n.soma.y, r, 0, Math.PI * 2)
  ctx.fillStyle =
    g > 0.35
      ? `rgba(222, 236, 252, ${(Math.min(0.55, 0.24 + g * 0.3) * depth).toFixed(3)})`
      : `rgba(154, 198, 248, ${((0.2 + breath * 0.05 + g * 0.22) * depth).toFixed(3)})`
  ctx.fill()
  ctx.strokeStyle =
    g > 0.28
      ? `rgba(255, 240, 212, ${(Math.min(0.92, 0.56 + g * 0.36) * depth).toFixed(3)})`
      : `rgba(186, 222, 255, ${((0.52 + breath * 0.1) * depth).toFixed(3)})`
  ctx.lineWidth = Math.max(1.15, 1.65 * n.scale)
  ctx.stroke()

  // Núcleo celular suave (identidade imediata de neurônio de aula de psicologia)
  ctx.beginPath()
  ctx.arc(
    n.soma.x + n.nucleusOffset.x,
    n.soma.y + n.nucleusOffset.y,
    r * 0.42,
    0,
    Math.PI * 2,
  )
  ctx.fillStyle =
    g > 0.25
      ? `rgba(255, 241, 212, ${(Math.min(0.88, 0.42 + g * 0.46) * depth).toFixed(3)})`
      : `rgba(206, 232, 255, ${((0.36 + breath * 0.08) * depth).toFixed(3)})`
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
    const lowPower = isLowPowerDevice()
    let staticMode = motionQuery.matches || lowPower

    let width = 0
    let height = 0
    let isMobile = false
    let neurons: ClassroomNeuron[] = []
    let impulses: AxonImpulse[] = []
    let cleftDots: SynapticCleftDot[] = []
    let touchRings: TouchRing[] = []

    let isVisible = true
    let isTabVisible = !document.hidden
    let rafId = 0
    let lastFrameAt = 0
    let lastAmbientAt = 0
    let lastUserStimulusAt = 0
    let lastUserPointerX = -9999
    let lastUserPointerY = -9999
    let lastUserInteractionAt = 0
    let ambientCursor = 0

    function fireNeuron(neuronId: number, strength: number, isUserTriggered: boolean) {
      const n = neurons.find((item) => item.id === neuronId)
      if (!n) return

      n.somaTarget = Math.max(n.somaTarget, Math.min(1, strength))
      if (isUserTriggered) {
        // Resposta imediata perceptível no toque ou passagem do mouse
        n.somaGlow = Math.max(n.somaGlow, Math.min(0.68, strength * 0.68))
      }
      n.dendriteGlow = Math.max(n.dendriteGlow, strength * 0.85)

      // Se já houver um sinal espontâneo rodando nesse neurônio e o usuário tocou, promove imediatamente
      const existing = impulses.find((imp) => imp.neuronId === neuronId && imp.progress < 0.45)
      if (existing) {
        if (isUserTriggered && !existing.isUserTriggered) {
          existing.isUserTriggered = true
          existing.strength = Math.max(existing.strength, strength)
          existing.durationMs = 780
        }
        return
      }

      const maxImpulses = isMobile ? 6 : 8
      if (impulses.length >= maxImpulses) return

      impulses.push({
        neuronId,
        progress: 0,
        durationMs: isUserTriggered ? 780 : 1240,
        strength,
        isUserTriggered,
        synapseReleased: false,
      })
    }

    function releaseSynapticDots(fromNeuron: ClassroomNeuron, strength: number, isUserTriggered: boolean) {
      if (fromNeuron.targetNeuronId === null) return
      const targetId = fromNeuron.targetNeuronId
      fromNeuron.terminalGlow = Math.max(fromNeuron.terminalGlow, strength)

      const maxDots = isMobile ? 28 : 48
      const dotsPerTerminal = isUserTriggered ? 3 : 2
      let primaryAssigned = false

      for (let tIdx = 0; tIdx < fromNeuron.terminals.length; tIdx++) {
        const term = fromNeuron.terminals[tIdx]
        if (!term.receptorTip) continue

        for (let k = 0; k < dotsPerTerminal; k++) {
          if (cleftDots.length >= maxDots) break
          const mx = (term.bouton.x + term.receptorTip.x) * 0.5
          const my = (term.bouton.y + term.receptorTip.y) * 0.5
          const dx = term.receptorTip.x - term.bouton.x
          const dy = term.receptorTip.y - term.bouton.y
          const perpSign = (tIdx + k) % 2 === 0 ? 1 : -1
          const arch = 2.8 + k * 1.6

          cleftDots.push({
            from: term.bouton,
            to: term.receptorTip,
            ctrl: {
              x: mx - (dy / (Math.hypot(dx, dy) || 1)) * arch * perpSign,
              y: my + (dx / (Math.hypot(dx, dy) || 1)) * arch * perpSign,
            },
            targetNeuronId: targetId,
            ageMs: 0,
            delayMs: k * (isUserTriggered ? 85 : 130) + tIdx * 30,
            durationMs: isUserTriggered ? 520 : 720,
            strength,
            radius: isUserTriggered ? Math.max(1.85, 1.7 * fromNeuron.scale) + (k === 0 ? 0.35 : 0) : 1.2,
            isUserTriggered,
            delivered: false,
            isPrimaryRelay: !primaryAssigned,
          })
          primaryAssigned = true
        }
      }
    }

    function triggerUserStimulus(x: number, y: number, isClickOrTap: boolean) {
      if (staticMode || neurons.length === 0) return

      const now = performance.now()
      const moved = Math.hypot(x - lastUserPointerX, y - lastUserPointerY)
      if (!isClickOrTap && now - lastUserStimulusAt < 260 && moved < 55) return
      if (!isClickOrTap && now - lastUserStimulusAt < 160) return

      lastUserStimulusAt = now
      lastUserPointerX = x
      lastUserPointerY = y
      lastUserInteractionAt = now

      // Anel de estímulo imediato e discreto exatamente onde a pessoa tocou ou passou
      if (touchRings.length < (isMobile ? 4 : 6)) {
        touchRings.push({
          x,
          y,
          ageMs: 0,
          durationMs: isClickOrTap ? 1250 : 980,
          maxRadius: isClickOrTap ? 44 : 30,
          alpha: isClickOrTap ? 0.34 : 0.2,
        })
      }

      // Escolhe o neurônio mais próximo do toque (preferindo os que disparam sinapse para outro neurônio)
      const ranked = neurons
        .map((n) => {
          const midAxon = cubicPoint(n.axon.p0, n.axon.p1, n.axon.p2, n.axon.p3, 0.45)
          const dSoma = Math.hypot(n.soma.x - x, n.soma.y - y)
          const dMid = Math.hypot(midAxon.x - x, midAxon.y - y)
          const dist = Math.min(dSoma, dMid * 1.1)
          // Dá leve prioridade aos neurônios principais que transmitem sinapse visível
          const weight = n.targetNeuronId !== null ? 0.82 : 1.0
          return { n, score: dist * weight }
        })
        .sort((a, b) => a.score - b.score)

      const chosen = ranked[0]?.n
      if (!chosen) return

      // Se o mais próximo for um receptor final sem alvo, acende ele e também aciona quem alimenta ele
      if (chosen.targetNeuronId === null) {
        chosen.somaTarget = Math.max(chosen.somaTarget, 0.92)
        chosen.dendriteGlow = Math.max(chosen.dendriteGlow, 0.88)
        const feeder = neurons.find((c) => c.targetNeuronId === chosen.id)
        if (feeder) {
          fireNeuron(feeder.id, 0.92, true)
        } else {
          fireNeuron(chosen.id, 0.92, true)
        }
      } else {
        fireNeuron(chosen.id, isClickOrTap ? 1.0 : 0.92, true)
      }
    }

    function triggerSpontaneousImpulse() {
      if (neurons.length === 0 || impulses.length > 1) return
      const senders = neurons.filter((n) => n.targetNeuronId !== null)
      if (senders.length === 0) return
      const chosen = senders[ambientCursor % senders.length]
      ambientCursor++
      fireNeuron(chosen.id, 0.56, false)
    }

    function drawStaticShowcaseMoment() {
      if (!ctx) return
      // No modo estático (redução de movimento ou aparelho fraco), destaca com suavidade 1 sinapse serena
      const sampleSender = neurons.find((n) => n.targetNeuronId !== null)
      if (!sampleSender) return
      sampleSender.somaGlow = 0.45
      sampleSender.terminalGlow = 0.48
      const sampleTarget = neurons.find((n) => n.id === sampleSender.targetNeuronId)
      if (sampleTarget) {
        sampleTarget.dendriteGlow = 0.4
        sampleTarget.somaGlow = 0.34
      }
    }

    function renderFrame(now: number, dtMs: number) {
      if (!ctx || width <= 0 || height <= 0) return
      ctx.clearRect(0, 0, width, height)

      // 1. Atualiza estados suaves de cada neurônio
      if (!staticMode) {
        for (const n of neurons) {
          if (n.somaGlow < n.somaTarget) {
            n.somaGlow = Math.min(n.somaTarget, n.somaGlow + dtMs * 0.0036)
          } else {
            n.somaGlow = Math.max(0, n.somaGlow - dtMs * 0.00042)
          }
          n.somaTarget = Math.max(0, n.somaTarget - dtMs * 0.00072)
          n.dendriteGlow = Math.max(0, n.dendriteGlow - dtMs * 0.00055)
          n.terminalGlow = Math.max(0, n.terminalGlow - dtMs * 0.00058)
        }

        // Avança impulsos ao longo dos axônios
        const nextImpulses: AxonImpulse[] = []
        for (const imp of impulses) {
          imp.progress += dtMs / imp.durationMs
          if (imp.progress >= 1) {
            if (!imp.synapseReleased) {
              imp.synapseReleased = true
              const sender = neurons.find((n) => n.id === imp.neuronId)
              if (sender) {
                releaseSynapticDots(sender, imp.strength, imp.isUserTriggered)
              }
            }
          } else {
            nextImpulses.push(imp)
          }
        }
        impulses = nextImpulses

        // Avança pontinhos de luz atravessando o espacinho (fenda sináptica)
        const nextDots: SynapticCleftDot[] = []
        for (const dot of cleftDots) {
          dot.ageMs += dtMs
          const effectiveAge = dot.ageMs - dot.delayMs
          if (effectiveAge >= dot.durationMs) {
            if (!dot.delivered) {
              dot.delivered = true
              const receiver = neurons.find((n) => n.id === dot.targetNeuronId)
              if (receiver) {
                receiver.dendriteGlow = Math.max(receiver.dendriteGlow, dot.strength * 0.92)
                receiver.somaTarget = Math.max(receiver.somaTarget, dot.strength * 0.88)
                // Se o neurônio receptor também se conecta a outro (ex: N4 -> N0 -> N1), repassa o estímulo
                if (dot.isPrimaryRelay && receiver.targetNeuronId !== null && dot.strength > 0.4) {
                  fireNeuron(receiver.id, dot.strength * 0.82, dot.isUserTriggered)
                }
              }
            }
          } else {
            nextDots.push(dot)
          }
        }
        cleftDots = nextDots

        // Atualiza anéis suaves do ponto de toque
        const nextRings: TouchRing[] = []
        for (const ring of touchRings) {
          ring.ageMs += dtMs
          if (ring.ageMs < ring.durationMs) {
            nextRings.push(ring)
          }
        }
        touchRings = nextRings

        // Disparo espontâneo calmo quando ninguém tocou recentemente
        const idleMs = now - lastUserInteractionAt
        const ambientInterval = isMobile ? 6200 : 5200
        if (idleMs > 3000 && now - lastAmbientAt > ambientInterval) {
          lastAmbientAt = now
          triggerSpontaneousImpulse()
        }
      }

      // 2. Desenha todos os neurônios (primeiro os do fundo, depois os maiores das laterais)
      const sortedNeurons = [...neurons].sort((a, b) => a.depthAlpha - b.depthAlpha)
      for (const n of sortedNeurons) {
        const breath = staticMode
          ? 0.55
          : 0.5 + 0.5 * Math.sin((now / n.breathPeriod) * Math.PI * 2 + n.breathPhase)
        drawNeuronBody(ctx, n, breath, staticMode)
      }

      // 3. Desenha o sinal de luz quente discreta correndo pelo axônio comprido
      if (!staticMode) {
        ctx.lineCap = 'round'
        for (const imp of impulses) {
          const n = neurons.find((item) => item.id === imp.neuronId)
          if (!n) continue

          const tHead = easeInOutSine(Math.min(1, Math.max(0, imp.progress)))
          const tTail = Math.max(0, tHead - 0.24)
          const envelope = Math.sin(Math.min(1, imp.progress) * Math.PI)
          const power = imp.strength * (0.45 + 0.55 * envelope) * n.depthAlpha

          if (power <= 0.02) continue

          // Cauda luminosa quente abraçando a curva do axônio
          const steps = 10
          ctx.beginPath()
          for (let s = 0; s <= steps; s++) {
            const t = tTail + ((tHead - tTail) * s) / steps
            const pt = cubicPoint(n.axon.p0, n.axon.p1, n.axon.p2, n.axon.p3, t)
            if (s === 0) ctx.moveTo(pt.x, pt.y)
            else ctx.lineTo(pt.x, pt.y)
          }
          ctx.strokeStyle = `rgba(255, 232, 186, ${(power * 0.65).toFixed(3)})`
          ctx.lineWidth = Math.max(2.0, (2.7 + (imp.isUserTriggered ? 0.9 : 0.2)) * n.scale)
          ctx.stroke()

          // Pulso quente macio na ponta do sinal (nítido também em telas de celular)
          const head = cubicPoint(n.axon.p0, n.axon.p1, n.axon.p2, n.axon.p3, tHead)
          const haloR = Math.max(imp.isUserTriggered ? 6.2 : 4.2, (5.8 + (imp.isUserTriggered ? 2.4 : 0.6)) * n.scale)
          const coreR = Math.max(imp.isUserTriggered ? 2.6 : 1.8, (2.4 + (imp.isUserTriggered ? 0.8 : 0.2)) * n.scale)
          ctx.beginPath()
          ctx.arc(head.x, head.y, haloR, 0, Math.PI * 2)
          ctx.fillStyle = `rgba(255, 228, 174, ${(power * (imp.isUserTriggered ? 0.3 : 0.2)).toFixed(3)})`
          ctx.fill()

          ctx.beginPath()
          ctx.arc(head.x, head.y, coreR, 0, Math.PI * 2)
          ctx.fillStyle = `rgba(255, 245, 222, ${(Math.min(0.98, power * 0.96)).toFixed(3)})`
          ctx.fill()
        }

        // 4. Desenha os pontinhos de luz atravessando o espacinho (fenda sináptica)
        for (const dot of cleftDots) {
          const effectiveAge = dot.ageMs - dot.delayMs
          if (effectiveAge < 0) continue
          const p = Math.min(1, effectiveAge / dot.durationMs)
          const eased = easeInOutSine(p)
          const pos = quadPoint(dot.from, dot.ctrl, dot.to, eased)
          const fade = Math.sin(p * Math.PI)
          const alpha = Math.min(0.95, dot.strength * fade * 0.95)
          if (alpha <= 0.02) continue

          ctx.beginPath()
          ctx.arc(pos.x, pos.y, dot.radius * 2.4, 0, Math.PI * 2)
          ctx.fillStyle = `rgba(255, 228, 174, ${(alpha * 0.26).toFixed(3)})`
          ctx.fill()

          ctx.beginPath()
          ctx.arc(pos.x, pos.y, dot.radius, 0, Math.PI * 2)
          ctx.fillStyle = `rgba(255, 245, 222, ${alpha.toFixed(3)})`
          ctx.fill()
        }

        // 5. Anel discreto no local do toque/passagem
        for (const ring of touchRings) {
          const p = Math.min(1, ring.ageMs / ring.durationMs)
          const eased = 1 - (1 - p) * (1 - p)
          const radius = 6 + eased * ring.maxRadius
          const alpha = ring.alpha * (1 - p) * (1 - p)
          if (alpha <= 0.005) continue

          ctx.beginPath()
          ctx.arc(ring.x, ring.y, radius, 0, Math.PI * 2)
          ctx.strokeStyle = `rgba(255, 236, 198, ${alpha.toFixed(3)})`
          ctx.lineWidth = 1.15
          ctx.stroke()
        }
      } else {
        // No modo estático, pinta alguns pontinhos suaves suspensos no espacinho de uma sinapse
        const sampleSender = neurons.find((n) => n.targetNeuronId !== null)
        if (sampleSender) {
          for (const term of sampleSender.terminals) {
            if (!term.receptorTip) continue
            const mid = {
              x: (term.bouton.x + term.receptorTip.x) * 0.5,
              y: (term.bouton.y + term.receptorTip.y) * 0.5,
            }
            ctx.beginPath()
            ctx.arc(mid.x, mid.y, 1.5, 0, Math.PI * 2)
            ctx.fillStyle = 'rgba(255, 238, 204, 0.55)'
            ctx.fill()
          }
        }
      }
    }

    function resize() {
      if (!canvas || !ctx) return
      const rect = canvas.getBoundingClientRect()
      const nextW = Math.max(1, Math.round(rect.width))
      const nextH = Math.max(1, Math.round(rect.height))
      if (nextW === width && nextH === height && neurons.length > 0) return

      width = nextW
      height = nextH
      isMobile = width < 640
      const dpr = Math.min(window.devicePixelRatio || 1, isMobile ? 1.5 : 2)

      canvas.width = Math.round(width * dpr)
      canvas.height = Math.round(height * dpr)
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)

      neurons = buildNeurons(width, height)
      impulses = []
      cleftDots = []
      touchRings = []
      if (staticMode) drawStaticShowcaseMoment()
      renderFrame(performance.now(), 16)
    }

    function tick(now: number) {
      rafId = 0
      if (!isVisible || !isTabVisible || staticMode) return

      const minFrameMs = isMobile ? 33 : 20
      const elapsed = lastFrameAt ? now - lastFrameAt : minFrameMs
      if (elapsed >= minFrameMs - 2) {
        lastFrameAt = now
        renderFrame(now, Math.min(elapsed, 64))
      }

      rafId = window.requestAnimationFrame(tick)
    }

    function syncLoop() {
      if (staticMode) {
        if (rafId) {
          window.cancelAnimationFrame(rafId)
          rafId = 0
        }
        drawStaticShowcaseMoment()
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

    function toCanvasPoint(clientX: number, clientY: number): Point | null {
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
      triggerUserStimulus(pt.x, pt.y, false)
    }

    function onPointerDown(e: PointerEvent) {
      if (e.pointerType === 'touch') return
      const pt = toCanvasPoint(e.clientX, e.clientY)
      if (!pt) return
      triggerUserStimulus(pt.x, pt.y, true)
    }

    function onTouchStart(e: TouchEvent) {
      const touch = e.touches[0]
      if (!touch) return
      const pt = toCanvasPoint(touch.clientX, touch.clientY)
      if (!pt) return
      triggerUserStimulus(pt.x, pt.y, true)
    }

    function onTouchMove(e: TouchEvent) {
      const touch = e.touches[0]
      if (!touch) return
      const pt = toCanvasPoint(touch.clientX, touch.clientY)
      if (!pt) return
      triggerUserStimulus(pt.x, pt.y, false)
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
      staticMode = e.matches || lowPower
      neurons = buildNeurons(width, height)
      impulses = []
      cleftDots = []
      syncLoop()
    }
    motionQuery.addEventListener?.('change', onMotionPrefChange)

    // Eventos 100% passivos para responder ao dedo imediatamente sem brigar com a rolagem
    host.addEventListener('pointermove', onPointerMove, { passive: true })
    host.addEventListener('pointerdown', onPointerDown, { passive: true })
    host.addEventListener('touchstart', onTouchStart, { passive: true })
    host.addEventListener('touchmove', onTouchMove, { passive: true })

    resize()
    if (!staticMode) {
      // Dispara um primeiro estímulo sereno ~1,4s após abrir para mostrar a resposta sináptica de cara
      lastAmbientAt = performance.now() - (isMobile ? 4800 : 3800)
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
   parte clara da página (#FFFFFF), sem degradê.
   ============================================================================ */
export function SynapseEdge({ className = '' }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none relative z-20 h-[1px] w-full bg-[#1E3A6E]/35 select-none ${className}`}
    />
  )
}
