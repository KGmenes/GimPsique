import { useState, type ReactNode } from 'react'
import { ArrowLeft, Pause, Play, RotateCcw, Sparkles, Volume2, VolumeX } from 'lucide-react'
import { GimPsiqueLogo } from '@/components/brand/GimPsiqueLogo'
import { JogoCapaSvg } from '@/components/jogos/GameIllustrations'
import type { JogoCatalogoItem, JogoDificuldade } from '@/data/jogos/catalogo'
import { cn } from '@/lib/utils'

export type GameStageView = 'intro' | 'playing' | 'finished'

interface CalmGameShellProps {
  jogo: JogoCatalogoItem
  stageView: GameStageView
  dificuldade: JogoDificuldade
  onChangeDificuldade?: (next: JogoDificuldade) => void
  allowDifficultyChange?: boolean
  soundEnabled: boolean
  onToggleSound: () => void
  onStart: () => void
  onRestart: () => void
  onExit: () => void
  exitLabel?: string
  progressCurrent?: number
  progressTotal?: number
  progressLabel?: string
  finishTitle?: string
  finishMessage?: string
  children: ReactNode
}

export function CalmGameShell({
  jogo,
  stageView,
  dificuldade,
  onChangeDificuldade,
  allowDifficultyChange = true,
  soundEnabled,
  onToggleSound,
  onStart,
  onRestart,
  onExit,
  exitLabel = 'Sair',
  progressCurrent = 0,
  progressTotal = 0,
  progressLabel,
  finishTitle = 'Parabéns! Você foi muito bem!',
  finishMessage = 'Você completou toda a atividade no seu ritmo e com muita calma.',
  children,
}: CalmGameShellProps) {
  const [paused, setPaused] = useState(false)

  return (
    <div
      data-game-root="true"
      style={{ colorScheme: 'light only' }}
      className="min-h-screen w-full bg-[#EFF6FF] text-[#132E53] flex flex-col justify-between px-3 py-4 sm:px-6 sm:py-6"
    >
      {/* Cabeçalho calmo e limpo — botão de sair/pausar e som (desligado por padrão) sempre visíveis */}
      <header className="mx-auto w-full max-w-3xl flex flex-wrap items-center justify-between gap-2 pb-4">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              if (stageView === 'playing' && !paused) {
                setPaused(true)
              } else {
                onExit()
              }
            }}
            className="inline-flex min-h-[56px] items-center gap-2 rounded-2xl border-2 border-[#BFDBFE] bg-white px-4 py-2 text-sm sm:text-base font-bold text-[#132E53] shadow-2xs transition-colors hover:bg-[#EFF6FF] active:scale-[0.99] cursor-pointer"
          >
            {stageView === 'playing' && !paused ? (
              <>
                <Pause className="h-5 w-5 text-[#2563EB]" />
                <span>Pausar / Sair</span>
              </>
            ) : (
              <>
                <ArrowLeft className="h-5 w-5 text-[#2563EB]" />
                <span>{exitLabel}</span>
              </>
            )}
          </button>
        </div>

        <div className="flex items-center gap-2">
          {stageView === 'playing' && progressTotal > 0 && (
            <div
              aria-label={`Progresso: ${progressCurrent} de ${progressTotal}`}
              className="rounded-2xl border border-[#BFDBFE] bg-white px-3.5 py-2 text-xs sm:text-sm font-bold text-[#132E53]"
            >
              {progressLabel || `${progressCurrent} de ${progressTotal}`}
            </div>
          )}

          <button
            type="button"
            onClick={onToggleSound}
            aria-pressed={soundEnabled}
            aria-label={soundEnabled ? 'Desligar som do jogo' : 'Ligar som suave do jogo'}
            className={cn(
              'inline-flex min-h-[56px] items-center gap-2 rounded-2xl border-2 px-3.5 py-2 text-xs sm:text-sm font-semibold transition-colors cursor-pointer',
              soundEnabled
                ? 'border-[#2563EB] bg-[#DBEAFE] text-[#132E53]'
                : 'border-[#BFDBFE] bg-white text-slate-600 hover:bg-[#EFF6FF]',
            )}
          >
            {soundEnabled ? (
              <>
                <Volume2 className="h-5 w-5 text-[#2563EB]" />
                <span className="hidden sm:inline">Som ligado</span>
              </>
            ) : (
              <>
                <VolumeX className="h-5 w-5 text-slate-500" />
                <span className="hidden sm:inline">Som desligado</span>
              </>
            )}
          </button>
        </div>
      </header>

      {/* Área principal da brincadeira */}
      <main className="mx-auto w-full max-w-3xl flex-1 flex flex-col justify-center py-2">
        {stageView === 'intro' && (
          <div className="rounded-3xl border-2 border-[#BFDBFE] bg-white p-6 sm:p-8 shadow-sm text-center space-y-6">
            <div className="mx-auto max-w-[260px]">
              <JogoCapaSvg slug={jogo.slug} className="h-32 w-full" />
            </div>

            <div className="space-y-2.5 max-w-xl mx-auto">
              <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-[#132E53] tracking-tight">
                {jogo.nome}
              </h1>
              <p className="text-base sm:text-lg text-slate-700 leading-relaxed">
                {jogo.subtituloCrianca}
              </p>
              <p className="text-xs sm:text-sm text-slate-500">
                Sem pressa, sem cronômetro e você pode parar quando quiser.
              </p>
            </div>

            {allowDifficultyChange && onChangeDificuldade && (
              <div className="mx-auto max-w-md rounded-2xl border border-[#DBEAFE] bg-[#EFF6FF]/70 p-4 space-y-2.5 text-left">
                <p className="text-xs font-bold uppercase tracking-wider text-[#132E53]/75 text-center">
                  Nível (escolha do adulto)
                </p>
                <div className="grid grid-cols-2 gap-2.5">
                  {(
                    [
                      { id: 'facil', label: 'Fácil', desc: jogo.descricaoFacil },
                      { id: 'normal', label: 'Normal', desc: jogo.descricaoNormal },
                    ] as const
                  ).map((opt) => {
                    const active = dificuldade === opt.id
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => onChangeDificuldade(opt.id)}
                        className={cn(
                          'min-h-[56px] rounded-2xl border-2 p-3 text-left transition-all cursor-pointer',
                          active
                            ? 'border-[#2563EB] bg-white shadow-xs'
                            : 'border-transparent bg-white/65 hover:border-[#93C5FD]',
                        )}
                      >
                        <p className="text-sm font-bold text-[#132E53]">{opt.label}</p>
                        <p className="mt-0.5 text-[11px] leading-snug text-slate-600">{opt.desc}</p>
                      </button>
                    )
                  })}
                </div>
              </div>
            )}

            <div className="pt-1 flex flex-col items-center gap-3">
              <button
                type="button"
                onClick={onStart}
                className="inline-flex min-h-[60px] w-full max-w-sm items-center justify-center gap-2.5 rounded-2xl bg-[#2563EB] px-8 py-3.5 text-lg font-extrabold text-white shadow-md shadow-blue-600/20 transition-all hover:bg-[#1D4ED8] active:scale-[0.99] cursor-pointer"
              >
                <Play className="h-5 w-5 fill-current" />
                <span>Começar</span>
              </button>
            </div>
          </div>
        )}

        {stageView === 'playing' && !paused && (
          <div className="rounded-3xl border-2 border-[#BFDBFE] bg-white p-5 sm:p-7 shadow-sm space-y-6">
            {progressTotal > 0 && (
              <div className="flex items-center justify-center gap-2" aria-hidden="true">
                {Array.from({ length: progressTotal }).map((_, idx) => {
                  const done = idx < progressCurrent - 1
                  const active = idx === progressCurrent - 1
                  return (
                    <span
                      key={idx}
                      className={cn(
                        'h-2.5 rounded-full transition-all duration-300',
                        active
                          ? 'w-8 bg-[#2563EB]'
                          : done
                            ? 'w-3 bg-emerald-400'
                            : 'w-2.5 bg-[#DBEAFE]',
                      )}
                    />
                  )
                })}
              </div>
            )}

            {children}
          </div>
        )}

        {stageView === 'playing' && paused && (
          <div className="rounded-3xl border-2 border-[#BFDBFE] bg-white p-6 sm:p-8 shadow-sm text-center space-y-6">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-3xl bg-[#EFF6FF] text-[#2563EB]">
              <Pause className="h-8 w-8" />
            </div>
            <div className="space-y-2 max-w-md mx-auto">
              <h2 className="font-display text-2xl font-extrabold text-[#132E53]">
                Pausa tranquila
              </h2>
              <p className="text-base text-slate-600 leading-relaxed">
                Tudo bem descansar um pouquinho ou parar por aqui. Você não perde nada se sair agora.
              </p>
            </div>
            <div className="flex flex-col sm:flex-row items-center justify-center gap-3 max-w-md mx-auto">
              <button
                type="button"
                onClick={() => setPaused(false)}
                className="inline-flex min-h-[56px] w-full items-center justify-center gap-2 rounded-2xl bg-[#2563EB] px-6 py-3 text-base font-bold text-white shadow-sm hover:bg-[#1D4ED8] cursor-pointer"
              >
                <Play className="h-5 w-5 fill-current" />
                <span>Continuar brincando</span>
              </button>
              <button
                type="button"
                onClick={onExit}
                className="inline-flex min-h-[56px] w-full items-center justify-center gap-2 rounded-2xl border-2 border-[#BFDBFE] bg-white px-6 py-3 text-base font-bold text-[#132E53] hover:bg-[#EFF6FF] cursor-pointer"
              >
                <ArrowLeft className="h-5 w-5" />
                <span>{exitLabel}</span>
              </button>
            </div>
          </div>
        )}

        {stageView === 'finished' && (
          <div className="rounded-3xl border-2 border-emerald-200 bg-white p-6 sm:p-9 shadow-sm text-center space-y-6">
            <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-3xl bg-emerald-50 border-2 border-emerald-200 text-emerald-600">
              <Sparkles className="h-10 w-10" />
            </div>

            <div className="space-y-2 max-w-lg mx-auto">
              <h2 className="font-display text-2xl sm:text-3xl font-extrabold text-[#132E53]">
                {finishTitle}
              </h2>
              <p className="text-base sm:text-lg text-slate-600 leading-relaxed">
                {finishMessage}
              </p>
            </div>

            <div className="flex flex-col sm:flex-row items-center justify-center gap-3 max-w-md mx-auto pt-1">
              <button
                type="button"
                onClick={onRestart}
                className="inline-flex min-h-[56px] w-full items-center justify-center gap-2 rounded-2xl bg-[#2563EB] px-6 py-3 text-base font-bold text-white shadow-sm hover:bg-[#1D4ED8] cursor-pointer"
              >
                <RotateCcw className="h-5 w-5" />
                <span>Jogar de novo</span>
              </button>
              <button
                type="button"
                onClick={onExit}
                className="inline-flex min-h-[56px] w-full items-center justify-center gap-2 rounded-2xl border-2 border-[#BFDBFE] bg-white px-6 py-3 text-base font-bold text-[#132E53] hover:bg-[#EFF6FF] cursor-pointer"
              >
                <ArrowLeft className="h-5 w-5" />
                <span>{exitLabel}</span>
              </button>
            </div>
          </div>
        )}
      </main>

      {/* Rodapé discreto com a logo completa do GimPsique (nunca atrapalhando a brincadeira) */}
      <footer className="mx-auto w-full max-w-3xl pt-5 pb-2 flex flex-col items-center justify-center gap-1.5 text-center">
        <GimPsiqueLogo size="sm" showSubtitle className="opacity-85" />
      </footer>
    </div>
  )
}
