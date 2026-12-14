import { useMemo, useState, type DragEvent } from 'react'
import { ArrowRight, CheckCircle2, HeartHandshake, RotateCcw } from 'lucide-react'
import { CalmGameShell, type GameStageView } from '@/components/jogos/CalmGameShell'
import { RotinaIconSvg } from '@/components/jogos/GameIllustrations'
import type { JogoCatalogoItem, JogoDificuldade } from '@/data/jogos/catalogo'
import { FASES_MINHA_ROTINA, type EtapaRotina } from '@/data/jogos/minhaRotina'
import {
  playCalmCelebrationChime,
  playCalmSuccessChime,
  playCalmTapTone,
} from '@/lib/gameAudio'
import { cn } from '@/lib/utils'

interface MinhaRotinaGameProps {
  jogo: JogoCatalogoItem
  initialDificuldade?: JogoDificuldade
  allowDifficultyChange?: boolean
  onExit: () => void
  exitLabel?: string
  onProgress?: (info: { fasesConcluidas: number; concluido: boolean; dificuldade: JogoDificuldade }) => void
}

function shuffleDifferentOrder(items: EtapaRotina[]): EtapaRotina[] {
  if (items.length <= 1) return [...items]
  const copy = [...items]
  // Embaralhamento determinístico-amigável para nunca começar já resolvido
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1))
    const tmp = copy[i]
    copy[i] = copy[j]
    copy[j] = tmp
  }
  const sameOrder = copy.every((item, idx) => item.id === items[idx]?.id)
  if (sameOrder) {
    const first = copy.shift()
    if (first) copy.push(first)
  }
  return copy
}

export function MinhaRotinaGame({
  jogo,
  initialDificuldade = 'facil',
  allowDifficultyChange = true,
  onExit,
  exitLabel,
  onProgress,
}: MinhaRotinaGameProps) {
  const [stageView, setStageView] = useState<GameStageView>('intro')
  const [dificuldade, setDificuldade] = useState<JogoDificuldade>(initialDificuldade)
  const [soundEnabled, setSoundEnabled] = useState(false)

  const [phaseIdx, setPhaseIdx] = useState(0)
  const [completedPhaseIds, setCompletedPhaseIds] = useState<string[]>([])
  const [availableCards, setAvailableCards] = useState<EtapaRotina[]>([])
  const [slots, setSlots] = useState<(EtapaRotina | null)[]>([])
  const [selectedCardId, setSelectedCardId] = useState<string | null>(null)
  const [draggedCardId, setDraggedCardId] = useState<string | null>(null)
  const [phaseSolved, setPhaseSolved] = useState(false)
  const [gentleHint, setGentleHint] = useState<string | null>(null)

  const fases = useMemo(() => FASES_MINHA_ROTINA, [])
  const currentPhase = fases[phaseIdx] ?? fases[0]
  const expectedSteps =
    dificuldade === 'facil' ? currentPhase.etapasFacil : currentPhase.etapasNormal

  function setupPhase(nextIdx: number, diff: JogoDificuldade) {
    const fase = fases[nextIdx] ?? fases[0]
    const steps = diff === 'facil' ? fase.etapasFacil : fase.etapasNormal
    setPhaseIdx(nextIdx)
    setAvailableCards(shuffleDifferentOrder(steps))
    setSlots(steps.map(() => null))
    setSelectedCardId(null)
    setDraggedCardId(null)
    setPhaseSolved(false)
    setGentleHint(null)
  }

  function handleStart() {
    setCompletedPhaseIds([])
    setupPhase(0, dificuldade)
    setStageView('playing')
  }

  function placeCardInSlot(cardId: string, targetSlotIndex: number) {
    if (phaseSolved) return
    const cardFromPool = availableCards.find((c) => c.id === cardId)
    const fromSlotIndex = slots.findIndex((s) => s?.id === cardId)
    const movingCard = cardFromPool ?? (fromSlotIndex >= 0 ? slots[fromSlotIndex] : null)
    if (!movingCard) return

    playCalmTapTone(soundEnabled)
    setGentleHint(null)

    const nextSlots = [...slots]
    const displaced = nextSlots[targetSlotIndex]
    nextSlots[targetSlotIndex] = movingCard

    let nextPool = [...availableCards]
    if (cardFromPool) {
      nextPool = nextPool.filter((c) => c.id !== cardId)
      if (displaced) {
        nextPool.push(displaced)
      }
    } else if (fromSlotIndex >= 0) {
      nextSlots[fromSlotIndex] = displaced ?? null
    }

    setSlots(nextSlots)
    setAvailableCards(nextPool)
    setSelectedCardId(null)
    setDraggedCardId(null)
  }

  function handleTapAvailableCard(card: EtapaRotina) {
    if (phaseSolved) return
    playCalmTapTone(soundEnabled)
    setGentleHint(null)

    // Se já está selecionado, coloca automaticamente no próximo espaço livre (super fácil no celular!)
    if (selectedCardId === card.id) {
      const firstEmpty = slots.findIndex((s) => s === null)
      if (firstEmpty >= 0) {
        placeCardInSlot(card.id, firstEmpty)
      } else {
        setSelectedCardId(null)
      }
      return
    }

    // Se há apenas 1 espaço livre, coloca direto sem precisar de dois toques
    const emptyIndices = slots
      .map((s, i) => (s === null ? i : -1))
      .filter((i) => i >= 0)
    if (emptyIndices.length === 1) {
      placeCardInSlot(card.id, emptyIndices[0])
      return
    }

    setSelectedCardId(card.id)
  }

  function handleTapSlot(slotIndex: number) {
    if (phaseSolved) return
    if (selectedCardId) {
      placeCardInSlot(selectedCardId, slotIndex)
      return
    }

    // Tocar em um cartão já colocado devolve para a bandeja com calma
    const existing = slots[slotIndex]
    if (!existing) return
    playCalmTapTone(soundEnabled)
    setGentleHint(null)
    const nextSlots = [...slots]
    nextSlots[slotIndex] = null
    setSlots(nextSlots)
    setAvailableCards((prev) => [...prev, existing])
  }

  function handleDragStart(event: DragEvent, cardId: string) {
    if (phaseSolved) return
    event.dataTransfer.setData('text/plain', cardId)
    setDraggedCardId(cardId)
    setSelectedCardId(cardId)
  }

  function handleDropOnSlot(event: DragEvent, slotIndex: number) {
    event.preventDefault()
    const cardId = event.dataTransfer.getData('text/plain') || draggedCardId
    if (cardId) {
      placeCardInSlot(cardId, slotIndex)
    }
  }

  function handleCheckOrder() {
    if (phaseSolved) return
    if (slots.some((s) => s === null)) {
      setGentleHint('Coloque todos os cartões nos espaços numerados antes de conferir.')
      return
    }

    const firstMismatchIdx = slots.findIndex(
      (slot, idx) => slot?.id !== expectedSteps[idx]?.id,
    )

    if (firstMismatchIdx === -1) {
      playCalmSuccessChime(soundEnabled)
      setPhaseSolved(true)
      setGentleHint(null)
      const nextCompleted = completedPhaseIds.includes(currentPhase.id)
        ? completedPhaseIds
        : [...completedPhaseIds, currentPhase.id]
      setCompletedPhaseIds(nextCompleted)
      onProgress?.({
        fasesConcluidas: nextCompleted.length,
        concluido: nextCompleted.length >= fases.length,
        dificuldade,
      })
      return
    }

    // Nunca pune: mantém os cartões que já estão na posição certa e devolve só os outros com dica gentil
    playCalmTapTone(soundEnabled)
    const keptSlots: (EtapaRotina | null)[] = []
    const returnedToPool: EtapaRotina[] = []

    slots.forEach((slot, idx) => {
      if (slot && slot.id === expectedSteps[idx]?.id) {
        keptSlots.push(slot)
      } else {
        keptSlots.push(null)
        if (slot) returnedToPool.push(slot)
      }
    })

    setSlots(keptSlots)
    setAvailableCards((prev) => [...prev, ...returnedToPool])
    setSelectedCardId(null)

    const expectedNext = expectedSteps[firstMismatchIdx]
    setGentleHint(
      `Quase lá! Deixamos no lugar o que já combinou. Para o passo ${firstMismatchIdx + 1}, pense assim: ${expectedNext.dicaOrdem}`,
    )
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

  const allSlotsFilled = slots.length > 0 && slots.every((s) => s !== null)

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
      progressLabel={`Rotina ${phaseIdx + 1} de ${fases.length}`}
      finishTitle="Muito bem! Caminho completo!"
      finishMessage="Você organizou todas as rotinas passo a passo, com calma e atenção."
    >
      <div className="space-y-5">
        {/* Resumo do que já foi concluído */}
        {completedPhaseIds.length > 0 && (
          <div className="flex flex-wrap items-center justify-center gap-2">
            {fases.map((f) => {
              const done = completedPhaseIds.includes(f.id)
              return (
                <span
                  key={f.id}
                  className={cn(
                    'inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-semibold',
                    done
                      ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                      : 'bg-slate-100 text-slate-500',
                  )}
                >
                  {done && <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />}
                  {f.titulo}
                </span>
              )
            })}
          </div>
        )}

        <div className="text-center space-y-1.5">
          <p className="text-xs font-bold uppercase tracking-wider text-[#2563EB]">
            {currentPhase.titulo}
          </p>
          <h2 className="font-display text-xl sm:text-2xl font-extrabold text-[#132E53]">
            {currentPhase.historia}
          </h2>
          <p className="text-xs sm:text-sm text-slate-600">
            Toque em um cartão e depois no número onde ele vai (ou arraste até lá).
          </p>
        </div>

        {/* Espaços numerados do caminho */}
        <div className="space-y-2.5">
          <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
            Seu caminho em ordem:
          </p>
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {slots.map((slot, idx) => {
              const isHighlightedTarget = Boolean(selectedCardId) && !phaseSolved
              return (
                <button
                  key={idx}
                  type="button"
                  onClick={() => handleTapSlot(idx)}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => handleDropOnSlot(e, idx)}
                  draggable={Boolean(slot) && !phaseSolved}
                  onDragStart={(e) => slot && handleDragStart(e, slot.id)}
                  className={cn(
                    'min-h-[76px] w-full flex items-center gap-3 rounded-2xl border-2 px-3.5 py-2.5 text-left transition-all cursor-pointer',
                    phaseSolved
                      ? 'border-emerald-400 bg-emerald-50/80'
                      : slot
                        ? 'border-[#2563EB] bg-[#EFF6FF]/80 hover:bg-[#DBEAFE]/60'
                        : isHighlightedTarget
                          ? 'border-dashed border-[#2563EB] bg-[#EFF6FF] shadow-xs'
                          : 'border-dashed border-[#93C5FD] bg-slate-50/70 hover:border-[#2563EB]',
                  )}
                >
                  <span
                    className={cn(
                      'flex h-10 w-10 shrink-0 items-center justify-center rounded-xl font-display text-base font-extrabold',
                      phaseSolved
                        ? 'bg-emerald-600 text-white'
                        : slot
                          ? 'bg-[#2563EB] text-white'
                          : 'bg-[#DBEAFE] text-[#132E53]',
                    )}
                  >
                    {idx + 1}
                  </span>

                  {slot ? (
                    <>
                      <RotinaIconSvg icone={slot.icone} className="h-12 w-12 shrink-0" />
                      <div className="min-w-0 flex-1">
                        <p className="font-display text-sm sm:text-base font-bold text-[#132E53] leading-snug">
                          {slot.titulo}
                        </p>
                        {!phaseSolved && (
                          <p className="text-[11px] text-slate-500">Toque para tirar daqui</p>
                        )}
                      </div>
                    </>
                  ) : (
                    <span className="text-sm font-semibold text-slate-500">
                      {isHighlightedTarget
                        ? `Toque para colocar no passo ${idx + 1}`
                        : `Passo ${idx + 1} — vazio`}
                    </span>
                  )}
                </button>
              )
            })}
          </div>
        </div>

        {/* Bandeja de cartões para escolher */}
        {!phaseSolved && availableCards.length > 0 && (
          <div className="space-y-2.5 pt-1">
            <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Cartões para organizar:
            </p>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {availableCards.map((card) => {
                const isSelected = selectedCardId === card.id
                return (
                  <button
                    key={card.id}
                    type="button"
                    draggable
                    onDragStart={(e) => handleDragStart(e, card.id)}
                    onClick={() => handleTapAvailableCard(card)}
                    className={cn(
                      'min-h-[76px] w-full flex items-center gap-3 rounded-2xl border-2 px-3.5 py-2.5 text-left transition-all cursor-pointer',
                      isSelected
                        ? 'border-[#2563EB] bg-[#DBEAFE]/75 ring-2 ring-[#93C5FD]'
                        : 'border-[#DBEAFE] bg-white hover:border-[#2563EB] hover:bg-[#EFF6FF]/60',
                    )}
                  >
                    <RotinaIconSvg icone={card.icone} className="h-12 w-12 shrink-0" />
                    <div className="min-w-0 flex-1">
                      <p className="font-display text-sm sm:text-base font-bold text-[#132E53] leading-snug">
                        {card.titulo}
                      </p>
                      <p className="text-[11px] text-[#2563EB] font-medium">
                        {isSelected ? 'Toque em um passo acima (ou toque de novo)' : 'Toque para escolher'}
                      </p>
                    </div>
                  </button>
                )
              })}
            </div>
          </div>
        )}

        {/* Dica gentil */}
        {gentleHint && !phaseSolved && (
          <div
            role="status"
            className="flex items-start gap-3 rounded-2xl border-2 border-[#BFDBFE] bg-[#EFF6FF] p-4 text-sm sm:text-base text-[#132E53]"
          >
            <HeartHandshake className="mt-0.5 h-6 w-6 shrink-0 text-[#2563EB]" />
            <p className="leading-relaxed">{gentleHint}</p>
          </div>
        )}

        {/* Botões de ação (mínimo 56px) */}
        {!phaseSolved ? (
          <div className="flex flex-col sm:flex-row gap-3 pt-1">
            <button
              type="button"
              onClick={handleCheckOrder}
              disabled={!allSlotsFilled}
              className="inline-flex min-h-[56px] flex-1 items-center justify-center gap-2 rounded-2xl bg-[#2563EB] px-6 py-3 text-base sm:text-lg font-bold text-white shadow-sm hover:bg-[#1D4ED8] disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
            >
              <CheckCircle2 className="h-5 w-5" />
              <span>Conferir ordem</span>
            </button>
            <button
              type="button"
              onClick={() => setupPhase(phaseIdx, dificuldade)}
              className="inline-flex min-h-[56px] items-center justify-center gap-2 rounded-2xl border-2 border-[#BFDBFE] bg-white px-5 py-3 text-sm sm:text-base font-bold text-[#132E53] hover:bg-[#EFF6FF] cursor-pointer"
            >
              <RotateCcw className="h-4 w-4" />
              <span>Recomeçar fase</span>
            </button>
          </div>
        ) : (
          <div
            role="status"
            className="space-y-4 rounded-2xl border-2 border-emerald-200 bg-emerald-50/85 p-4 sm:p-5 text-[#132E53]"
          >
            <div className="flex items-start gap-3">
              <CheckCircle2 className="mt-0.5 h-6 w-6 shrink-0 text-emerald-600" />
              <div>
                <p className="font-display text-base sm:text-lg font-bold">
                  Ficou certinho! Você montou toda a rotina “{currentPhase.titulo}”.
                </p>
                <p className="text-xs sm:text-sm text-slate-700 mt-0.5">
                  Organizar os passos ajuda a saber o que vem depois com mais tranquilidade.
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={handleNextPhase}
              className="inline-flex min-h-[56px] w-full items-center justify-center gap-2 rounded-2xl bg-[#2563EB] px-6 py-3 text-base sm:text-lg font-bold text-white shadow-sm hover:bg-[#1D4ED8] cursor-pointer"
            >
              <span>{phaseIdx + 1 >= fases.length ? 'Ver parabéns' : 'Próxima rotina'}</span>
              <ArrowRight className="h-5 w-5" />
            </button>
          </div>
        )}
      </div>
    </CalmGameShell>
  )
}
