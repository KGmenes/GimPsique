import { useMemo, useState } from 'react'
import { ArrowRight, CheckCircle2, HeartHandshake } from 'lucide-react'
import { CalmGameShell, type GameStageView } from '@/components/jogos/CalmGameShell'
import { CenaEmocaoSvg, EmocaoFaceSvg } from '@/components/jogos/GameIllustrations'
import type { JogoCatalogoItem, JogoDificuldade } from '@/data/jogos/catalogo'
import {
  EMOCOES_CATALOGO,
  SITUACOES_DETETIVES,
  type EmocaoId,
} from '@/data/jogos/detetivesEmocoes'
import {
  playCalmCelebrationChime,
  playCalmSuccessChime,
  playCalmTapTone,
} from '@/lib/gameAudio'
import { cn } from '@/lib/utils'

interface DetetivesEmocoesGameProps {
  jogo: JogoCatalogoItem
  initialDificuldade?: JogoDificuldade
  allowDifficultyChange?: boolean
  onExit: () => void
  exitLabel?: string
  onProgress?: (info: { fasesConcluidas: number; concluido: boolean; dificuldade: JogoDificuldade }) => void
}

export function DetetivesEmocoesGame({
  jogo,
  initialDificuldade = 'facil',
  allowDifficultyChange = true,
  onExit,
  exitLabel,
  onProgress,
}: DetetivesEmocoesGameProps) {
  const [stageView, setStageView] = useState<GameStageView>('intro')
  const [dificuldade, setDificuldade] = useState<JogoDificuldade>(initialDificuldade)
  const [soundEnabled, setSoundEnabled] = useState(false)

  const [currentIndex, setCurrentIndex] = useState(0)
  const [selectedAccepted, setSelectedAccepted] = useState<EmocaoId | null>(null)
  const [gentleHint, setGentleHint] = useState<string | null>(null)
  const [lastTriedOption, setLastTriedOption] = useState<EmocaoId | null>(null)

  const situacoes = useMemo(() => SITUACOES_DETETIVES, [])
  const current = situacoes[currentIndex] ?? situacoes[0]
  const opcoes = dificuldade === 'facil' ? current.opcoesFacil : current.opcoesNormal

  function handleStart() {
    setCurrentIndex(0)
    setSelectedAccepted(null)
    setGentleHint(null)
    setLastTriedOption(null)
    setStageView('playing')
  }

  function handleSelectOption(emocao: EmocaoId) {
    if (selectedAccepted) return

    if (current.emocoesAceitas.includes(emocao)) {
      playCalmSuccessChime(soundEnabled)
      setSelectedAccepted(emocao)
      setGentleHint(null)
      setLastTriedOption(null)
      const concluidas = currentIndex + 1
      onProgress?.({
        fasesConcluidas: concluidas,
        concluido: concluidas >= situacoes.length,
        dificuldade,
      })
      return
    }

    // Errar nunca pune: oferece dica gentil em português simples e deixa tentar de novo
    playCalmTapTone(soundEnabled)
    setLastTriedOption(emocao)
    setGentleHint(current.dicaGentil)
  }

  function handleNext() {
    if (currentIndex + 1 >= situacoes.length) {
      playCalmCelebrationChime(soundEnabled)
      setStageView('finished')
      onProgress?.({
        fasesConcluidas: situacoes.length,
        concluido: true,
        dificuldade,
      })
      return
    }

    setCurrentIndex((prev) => prev + 1)
    setSelectedAccepted(null)
    setGentleHint(null)
    setLastTriedOption(null)
  }

  const acceptedFeedback = selectedAccepted
    ? current.feedbackPorEmocao[selectedAccepted] ||
      'Muito bem! Essa é uma forma bem possível de se sentir nessa situação.'
    : null

  const outrasAceitas = selectedAccepted
    ? current.emocoesAceitas
        .filter((e) => e !== selectedAccepted && opcoes.includes(e))
        .map((e) => EMOCOES_CATALOGO[e].nome.toLowerCase())
    : []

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
      progressCurrent={currentIndex + 1}
      progressTotal={situacoes.length}
      progressLabel={`História ${currentIndex + 1} de ${situacoes.length}`}
      finishTitle="Parabéns, Detetive das Emoções!"
      finishMessage="Você observou cada história com atenção e calma. Cada pessoa pode sentir coisas diferentes em uma mesma situação, e tudo bem conversar sobre isso."
    >
      <div className="space-y-6">
        {/* Cena ilustrada + história curta */}
        <div className="flex flex-col items-center text-center space-y-4">
          <CenaEmocaoSvg cena={current.cena} className="h-40 sm:h-44 w-full max-w-[300px]" />

          <div className="space-y-2 max-w-xl">
            <p className="text-xs font-bold uppercase tracking-wider text-[#2563EB]">
              {current.titulo}
            </p>
            <p className="font-display text-lg sm:text-2xl font-bold text-[#132E53] leading-snug">
              {current.historia}
            </p>
            <p className="text-sm sm:text-base font-semibold text-slate-600">
              {current.pergunta}
            </p>
          </div>
        </div>

        {/* Opções de emoções com carinhas grandes (botão mínimo 56px) */}
        <div
          className={cn(
            'grid gap-3',
            opcoes.length === 2 ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-1 sm:grid-cols-2',
          )}
        >
          {opcoes.map((emocaoId) => {
            const meta = EMOCOES_CATALOGO[emocaoId]
            const isChosenAccepted = selectedAccepted === emocaoId
            const isLastHinted = lastTriedOption === emocaoId && !selectedAccepted

            return (
              <button
                key={emocaoId}
                type="button"
                onClick={() => handleSelectOption(emocaoId)}
                disabled={Boolean(selectedAccepted)}
                className={cn(
                  'min-h-[76px] w-full flex items-center gap-4 rounded-2xl border-2 px-4 py-3 text-left transition-all cursor-pointer disabled:cursor-default',
                  isChosenAccepted
                    ? 'border-emerald-500 bg-emerald-50 shadow-sm'
                    : isLastHinted
                      ? 'border-[#93C5FD] bg-[#EFF6FF]'
                      : 'border-[#DBEAFE] bg-white hover:border-[#2563EB] hover:bg-[#EFF6FF]/60 active:scale-[0.99]',
                )}
              >
                <div
                  className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border"
                  style={{ backgroundColor: meta.corFundo, borderColor: meta.corBorda }}
                >
                  <EmocaoFaceSvg emocao={emocaoId} className="h-12 w-12" />
                </div>
                <div className="min-w-0 flex-1">
                  <span className="block font-display text-lg font-extrabold text-[#132E53]">
                    {meta.nome}
                  </span>
                  {isChosenAccepted && (
                    <span className="mt-0.5 inline-flex items-center gap-1 text-xs font-bold text-emerald-700">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Boa escolha!
                    </span>
                  )}
                </div>
              </button>
            )
          })}
        </div>

        {/* Dica gentil (nunca vermelho, nunca punitivo) */}
        {gentleHint && !selectedAccepted && (
          <div
            role="status"
            className="flex items-start gap-3 rounded-2xl border-2 border-[#BFDBFE] bg-[#EFF6FF] p-4 text-sm sm:text-base text-[#132E53]"
          >
            <HeartHandshake className="mt-0.5 h-6 w-6 shrink-0 text-[#2563EB]" />
            <div className="space-y-1">
              <p className="font-bold">Vamos pensar juntos com calma:</p>
              <p className="text-slate-700 leading-relaxed">{gentleHint}</p>
            </div>
          </div>
        )}

        {/* Feedback acolhedor após acertar + botão grande para próxima história */}
        {selectedAccepted && acceptedFeedback && (
          <div
            role="status"
            className="space-y-4 rounded-2xl border-2 border-emerald-200 bg-emerald-50/85 p-4 sm:p-5 text-[#132E53]"
          >
            <div className="flex items-start gap-3">
              <CheckCircle2 className="mt-0.5 h-6 w-6 shrink-0 text-emerald-600" />
              <div className="space-y-1.5">
                <p className="font-display text-base sm:text-lg font-bold leading-snug">
                  {acceptedFeedback}
                </p>
                {outrasAceitas.length > 0 && (
                  <p className="text-xs sm:text-sm text-slate-700">
                    Dica legal: nessa mesma situação, outra pessoa também poderia se sentir{' '}
                    <strong>{outrasAceitas.join(' ou ')}</strong>, pois cada pessoa sente do seu jeito.
                  </p>
                )}
              </div>
            </div>

            <button
              type="button"
              onClick={handleNext}
              className="inline-flex min-h-[56px] w-full items-center justify-center gap-2 rounded-2xl bg-[#2563EB] px-6 py-3 text-base sm:text-lg font-bold text-white shadow-sm hover:bg-[#1D4ED8] active:scale-[0.99] cursor-pointer"
            >
              <span>
                {currentIndex + 1 >= situacoes.length ? 'Ver parabéns' : 'Próxima história'}
              </span>
              <ArrowRight className="h-5 w-5" />
            </button>
          </div>
        )}
      </div>
    </CalmGameShell>
  )
}
