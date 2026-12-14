import { DetetivesEmocoesGame } from '@/components/jogos/DetetivesEmocoesGame'
import { MemoriaMissaoGame } from '@/components/jogos/MemoriaMissaoGame'
import { MinhaRotinaGame } from '@/components/jogos/MinhaRotinaGame'
import { getJogoBySlug, type JogoDificuldade, type JogoSlug } from '@/data/jogos/catalogo'

interface GamePlayerBySlugProps {
  slug: JogoSlug
  initialDificuldade?: JogoDificuldade
  allowDifficultyChange?: boolean
  onExit: () => void
  exitLabel?: string
  onProgress?: (info: { fasesConcluidas: number; concluido: boolean; dificuldade: JogoDificuldade }) => void
}

export function GamePlayerBySlug({
  slug,
  initialDificuldade = 'facil',
  allowDifficultyChange = true,
  onExit,
  exitLabel,
  onProgress,
}: GamePlayerBySlugProps) {
  const jogo = getJogoBySlug(slug)
  if (!jogo) return null

  if (slug === 'detetives-das-emocoes') {
    return (
      <DetetivesEmocoesGame
        jogo={jogo}
        initialDificuldade={initialDificuldade}
        allowDifficultyChange={allowDifficultyChange}
        onExit={onExit}
        exitLabel={exitLabel}
        onProgress={onProgress}
      />
    )
  }

  if (slug === 'minha-rotina-meu-caminho') {
    return (
      <MinhaRotinaGame
        jogo={jogo}
        initialDificuldade={initialDificuldade}
        allowDifficultyChange={allowDifficultyChange}
        onExit={onExit}
        exitLabel={exitLabel}
        onProgress={onProgress}
      />
    )
  }

  return (
    <MemoriaMissaoGame
      jogo={jogo}
      initialDificuldade={initialDificuldade}
      allowDifficultyChange={allowDifficultyChange}
      onExit={onExit}
      exitLabel={exitLabel}
      onProgress={onProgress}
    />
  )
}
