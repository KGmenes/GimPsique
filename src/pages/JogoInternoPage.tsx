import { useCallback } from 'react'
import { Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { GamePlayerBySlug } from '@/components/jogos/GamePlayerBySlug'
import { useAuth } from '@/contexts/AuthContext'
import {
  isValidJogoSlug,
  normalizeDificuldade,
  type JogoDificuldade,
} from '@/data/jogos/catalogo'
import { neon } from '@/lib/neon'

export function JogoInternoPage() {
  const { slug } = useParams<{ slug: string }>()
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()
  const { psicologo } = useAuth()

  const initialDificuldade = normalizeDificuldade(searchParams.get('dificuldade'))
  const pacienteId = searchParams.get('pacienteId')

  const handleProgress = useCallback(
    (info: { fasesConcluidas: number; concluido: boolean; dificuldade: JogoDificuldade }) => {
      // Salva progresso simples silenciosamente quando o jogo foi aberto a partir da ficha de um paciente
      if (!psicologo?.id || !pacienteId || !slug) return
      void neon
        .from('jogos_progresso')
        .upsert(
          {
            psicologo_id: psicologo.id,
            paciente_id: pacienteId,
            jogo_slug: slug,
            dificuldade: info.dificuldade,
            fases_concluidas: info.fasesConcluidas,
            concluido: info.concluido,
            ultimo_acesso_em: new Date().toISOString(),
            updated_at: new Date().toISOString(),
          },
          { onConflict: 'psicologo_id,paciente_id,jogo_slug' },
        )
        .then(() => {})
    },
    [psicologo?.id, pacienteId, slug],
  )

  if (!isValidJogoSlug(slug)) {
    return <Navigate to="/cantinho-ludico" replace />
  }

  return (
    <GamePlayerBySlug
      slug={slug}
      initialDificuldade={initialDificuldade}
      allowDifficultyChange
      exitLabel="Voltar aos jogos"
      onExit={() => {
        if (pacienteId) {
          navigate(`/pacientes/${pacienteId}`)
        } else {
          navigate('/cantinho-ludico')
        }
      }}
      onProgress={handleProgress}
    />
  )
}
