import { useEffect, useRef, useState } from 'react'
import { ArrowRight, CheckCircle2, Sparkles } from 'lucide-react'
import { CalmGameShell, type GameStageView } from '@/components/jogos/CalmGameShell'
import { MemoriaSimboloSvg } from '@/components/jogos/GameIllustrations'
import type { JogoCatalogoItem, JogoDificuldade } from '@/data/jogos/catalogo'
import {
  FASES_MEMORIA_FACIL,
  FASES_MEMORIA_NORMAL,
  MEMORIA_SIMBOLOS,
  type MemoriaCartaModelo,
} from '@/data/jogos/memoriaMissao'
import {
  playCalmCelebrationChime,
  playCalmSuccessChime,
  playCalmTapTone,
} from '@/lib/gameAudio'
import { cn } from '@/lib/utils'

interface MemoriaMissaoGameProps {
  jogo: JogoCatalogoItem
  initialDificuldade?: JogoDificuldade
  allowDifficultyChange?: boolean
  onExit: () => void
  exitLabel?: string
  onProgress?: (info: { fasesConcluidas: number; concluido: boolean; dificuldade: JogoDificuldade }) => void
}

interface CartaMesa {
  uid: string
  modelo: MemoriaCartaModelo
  encontrada: boolean
}

function createDeck(pares: number): CartaMesa[] {
  const selecionados = [...MEMORIA_SIMBOLOS]
    .sort(() => Math.random() - 0.5)
    .slice(0, pares)

  const duplicadas: CartaMesa[] = []
  selecionados.forEach((modelo) => {
    duplicadas.push({ uid: `${modelo.id}-a`, modelo, encontrada: false })
    duplicadas.push({ uid: `${modelo.id}-b`, modelo, encontrada: false })
  })

  for (let i = duplicadas.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1))
    const tmp = duplicadas[i]
    duplicadas[i] = duplicadas[j]
    duplicadas[j] = tmp
  }
  return duplicadas
}

export function MemoriaMissaoGame({
  jogo,
  initialDificuldade = 'facil',
  allowDifficultyChange = true,
  onExit,
  exitLabel,
  onProgress,
}: MemoriaMissaoGameProps) {
  const [stageView, setStageView] = useState<GameStageView>('intro')
  const [dificuldade, setDificuldade] = useState<JogoDificuldade>(initialDificuldade)
  const [soundEnabled, setSoundEnabled] = useState(false)

  const [phaseIdx, setPhaseIdx] = useState(0)
  const [deck, setDeck] = useState<CartaMesa[]>([])
  const [flippedUids, setFlippedUids] = useState<string[]>([])
  const [checking, setChecking] = useState(false)
  const [calmMessage, setCalmMessage] = useState<string | null>(null)
  const [phaseCompleted, setPhaseCompleted] = useState(false)

  const timeoutRef = useRef<number | null>(null)

  const fases = dificuldade === 'facil' ? FASES_MEMORIA_FACIL : FASES_MEMORIA_NORMAL
  const currentPhase = fases[phaseIdx] ?? fases[0]

  useEffect(() => {
    return () => {
      if (timeoutRef.current) {
        window.clearTimeout(timeoutRef.current)
      }
    }
  }, [])

  function setupPhase(nextIdx: number, diff: JogoDificuldade) {
    if (timeoutRef.current) {
      window.clearTimeout(timeoutRef.current)
      timeoutRef.current = null
    }
    const list = diff === 'facil' ? FASES_MEMORIA_FACIL : FASES_MEMORIA_NORMAL
    const fase = list[nextIdx] ?? list[0]
    setPhaseIdx(nextIdx)
    setDeck(createDeck(fase.pares))
    setFlippedUids([])
    setChecking(false)
    setCalmMessage(null)
    setPhaseCompleted(false)
  }

  function handleStart() {
    setupPhase(0, dificuldade)
    setStageView('playing')
  }

  function handleFlipCard(card: CartaMesa) {
    if (checking || phaseCompleted || card.encontrada) return
    if (flippedUids.includes(card.uid)) return

    playCalmTapTone(soundEnabled)
    const nextFlipped = [...flippedUids, card.uid]
    setFlippedUids(nextFlipped)
    setCalmMessage(null)

    if (nextFlipped.length < 2) return

    const first = deck.find((c) => c.uid === nextFlipped[0])
    const second = deck.find((c) => c.uid === nextFlipped[1])
    if (!first || !second) return

    setChecking(true)

    if (first.modelo.id === second.modelo.id) {
      timeoutRef.current = window.setTimeout(() => {
        playCalmSuccessChime(soundEnabled)
        const updatedDeck = deck.map((item) =>
          item.modelo.id === first.modelo.id ? { ...item, encontrada: true } : item,
        )
        setDeck(updatedDeck)
        setFlippedUids([])
        setChecking(false)

        const allFound = updatedDeck.every((item) => item.encontrada)
        if (allFound) {
          setPhaseCompleted(true)
          setCalmMessage('Você encontrou todos os pares desta fase! Muito bem!')
          onProgress?.({
            fasesConcluidas: phaseIdx + 1,
            concluido: phaseIdx + 1 >= fases.length,
            dificuldade,
          })
        } else {
          setCalmMessage(`Par encontrado: ${first.modelo.nome}! Continue no seu tempo.`)
        }
      }, 360)
      return
    }

    // Não formou par: nunca conta derrota nem pune — mensagem gentil e vira de volta devagar
    setCalmMessage('Quase! Vamos guardar onde cada desenho está e tentar de novo.')
    timeoutRef.current = window.setTimeout(() => {
      setFlippedUids([])
      setChecking(false)
    }, 1150)
  }

  function handleNextPhase() {
    if (phaseIdx + 1 >= fases.length) {
      playCalmCelebrationChime(soundEnabled)
      setStageView('finished')
      onProgress?.({
        fasesConcluidas: fases.length,
        concluido: true,
        dificuldade,
      })
      return
    }
    setupPhase(phaseIdx + 1, dificuldade)
  }

  const paresEncontrados = deck.filter((c) => c.encontrada).length / 2
  const gridColsClass =
    deck.length <= 4
      ? 'grid-cols-2 max-w-sm mx-auto'
      : deck.length <= 6
        ? 'grid-cols-2 sm:grid-cols-3 max-w-lg mx-auto'
        : 'grid-cols-2 sm:grid-cols-4 max-w-2xl mx-auto'

  return (
    <CalmGameShell
      jogo={jogo}
      stageView={stageView}
      dificuldade={dificuldade}
      onChangeDificuldade={setDificuldade}
      allowDifficultyChange={allowDifficultyChange}
      soundEnabled={soundEnabled}
      onToggleSound={() => setSoundEnabled((prev) => !prev)}
      onStart={handleStart}
      onRestart={handleStart}
      onExit={onExit}
      exitLabel={exitLabel}
      progressCurrent={phaseIdx + 1}
      progressTotal={fases.length}
      progressLabel={`Fase ${phaseIdx + 1} de ${fases.length}`}
      finishTitle="Missão concluída com calma!"
      finishMessage="Você encontrou todos os pares sem pressa e com muita atenção."
    >
      <div className="space-y-5">
        <div className="text-center space-y-1.5">
          <p className="text-xs font-bold uppercase tracking-wider text-[#2563EB]">
            {currentPhase.titulo}
          </p>
          <h2 className="font-display text-xl sm:text-2xl font-extrabold text-[#132E53]">
            {currentPhase.subtitulo}
          </h2>
          <p className="text-xs sm:text-sm text-slate-500">
            Pares encontrados: <strong>{paresEncontrados}</strong> de{' '}
            <strong>{currentPhase.pares}</strong>
          </p>
        </div>

        {/* Grade de cartas grandes e calmas */}
        <div className={cn('grid gap-3', gridColsClass)}>
          {deck.map((card) => {
            const isRevealed = card.encontrada || flippedUids.includes(card.uid)

            return (
              <button
                key={card.uid}
                type="button"
                onClick={() => handleFlipCard(card)}
                disabled={isRevealed || checking}
                aria-label={isRevealed ? `Carta ${card.modelo.nome}` : 'Virar carta'}
                className={cn(
                  'min-h-[112px] sm:min-h-[126px] w-full rounded-2xl border-2 p-3 flex flex-col items-center justify-center gap-1.5 transition-all duration-300 cursor-pointer disabled:cursor-default',
                  card.encontrada
                    ? 'border-emerald-400 bg-emerald-50/70 shadow-2xs'
                    : isRevealed
                      ? 'border-[#2563EB] bg-white shadow-sm'
                      : 'border-[#93C5FD] bg-gradient-to-br from-[#2563EB] to-[#1D4ED8] text-white hover:brightness-105 active:scale-[0.98]',
                )}
                style={
                  isRevealed && !card.encontrada
                    ? { backgroundColor: card.modelo.corFundo, borderColor: card.modelo.corBorda }
                    : undefined
                }
              >
                {isRevealed ? (
                  <>
                    <MemoriaSimboloSvg simbolo={card.modelo.id} className="h-14 w-14 sm:h-16 sm:w-16" />
                    <span className="text-xs font-bold text-[#132E53]">{card.modelo.nome}</span>
                  </>
                ) : (
                  <div className="flex flex-col items-center gap-1.5">
                    <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-white/15 border border-white/25">
                      <Sparkles className="h-6 w-6 text-blue-100" />
                    </span>
                    <span className="text-[11px] font-semibold text-blue-100">Toque para ver</span>
                  </div>
                )}
              </button>
            )
          })}
        </div>

        {/* Mensagem gentil de acompanhamento */}
        {calmMessage && !phaseCompleted && (
          <div
            role="status"
            className="rounded-2xl border border-[#BFDBFE] bg-[#EFF6FF] px-4 py-3 text-center text-sm font-semibold text-[#132E53]"
          >
            {calmMessage}
          </div>
        )}

        {/* Transição suave para a próxima fase */}
        {phaseCompleted && (
          <div
            role="status"
            className="space-y-4 rounded-2xl border-2 border-emerald-200 bg-emerald-50/85 p-4 sm:p-5 text-center"
          >
            <div className="inline-flex items-center gap-2 font-display text-base sm:text-lg font-bold text-[#132E53]">
              <CheckCircle2 className="h-6 w-6 text-emerald-600 shrink-0" />
              <span>Todos os pares encontrados!</span>
            </div>

            <button
              type="button"
              onClick={handleNextPhase}
              className="inline-flex min-h-[56px] w-full items-center justify-center gap-2 rounded-2xl bg-[#2563EB] px-6 py-3 text-base sm:text-lg font-bold text-white shadow-sm hover:bg-[#1D4ED8] cursor-pointer"
            >
              <span>{phaseIdx + 1 >= fases.length ? 'Ver parabéns' : 'Próxima fase'}</span>
              <ArrowRight className="h-5 w-5" />
            </button>
          </div>
        )}
      </div>
    </CalmGameShell>
  )
}
