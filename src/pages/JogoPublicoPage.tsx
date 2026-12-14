import { useState } from 'react'
import { useParams, useSearchParams } from 'react-router-dom'
import { HeartHandshake, Play } from 'lucide-react'
import { GimPsiqueLogo } from '@/components/brand/GimPsiqueLogo'
import { GamePlayerBySlug } from '@/components/jogos/GamePlayerBySlug'
import {
  isValidJogoSlug,
  type JogoDificuldade,
  type JogoSlug,
} from '@/data/jogos/catalogo'

interface JogoPublicoPageProps {
  fixedSlug?: JogoSlug
}

function parseStrictPublicDificuldade(raw: string | null): {
  valid: boolean
  value: JogoDificuldade
} {
  if (raw === null || raw.trim() === '') {
    return { valid: true, value: 'facil' }
  }
  if (raw === 'facil' || raw === 'normal') {
    return { valid: true, value: raw }
  }
  return { valid: false, value: 'facil' }
}

export function JogoPublicoPage({ fixedSlug }: JogoPublicoPageProps) {
  const { slug: paramSlug } = useParams<{ slug: string }>()
  const [searchParams] = useSearchParams()
  const [exited, setExited] = useState(false)

  const resolvedSlug = fixedSlug ?? paramSlug
  const dificuldadeCheck = parseStrictPublicDificuldade(searchParams.get('dificuldade'))

  if (!isValidJogoSlug(resolvedSlug) || !dificuldadeCheck.valid) {
    return (
      <div
        style={{ colorScheme: 'light only' }}
        className="min-h-screen bg-[#EFF6FF] text-[#132E53] flex flex-col items-center justify-between px-4 py-10"
      >
        <div />
        <div className="w-full max-w-md rounded-3xl border-2 border-[#BFDBFE] bg-white p-7 text-center space-y-4 shadow-sm">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#EFF6FF] text-[#2563EB]">
            <HeartHandshake className="h-7 w-7" />
          </div>
          <h1 className="font-display text-2xl font-extrabold text-[#132E53]">
            Jogo não encontrado
          </h1>
          <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
            Este link está incompleto ou não corresponde a um jogo disponível. Peça um novo link ao
            profissional de psicologia que acompanha você.
          </p>
        </div>
        <footer className="pt-6">
          <GimPsiqueLogo size="sm" showSubtitle className="opacity-85" />
        </footer>
      </div>
    )
  }

  if (exited) {
    return (
      <div
        style={{ colorScheme: 'light only' }}
        className="min-h-screen bg-[#EFF6FF] text-[#132E53] flex flex-col items-center justify-between px-4 py-10"
      >
        <div />
        <div className="w-full max-w-md rounded-3xl border-2 border-[#BFDBFE] bg-white p-7 text-center space-y-5 shadow-sm">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-3xl bg-[#EFF6FF] text-[#2563EB]">
            <HeartHandshake className="h-8 w-8" />
          </div>
          <div className="space-y-2">
            <h1 className="font-display text-2xl font-extrabold text-[#132E53]">
              Até a próxima!
            </h1>
            <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
              Você pode fechar esta tela com tranquilidade ou voltar a brincar quando quiser.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setExited(false)}
            className="inline-flex min-h-[56px] w-full items-center justify-center gap-2 rounded-2xl bg-[#2563EB] px-6 py-3 text-base font-bold text-white shadow-sm hover:bg-[#1D4ED8] cursor-pointer"
          >
            <Play className="h-5 w-5 fill-current" />
            <span>Voltar para o jogo</span>
          </button>
        </div>
        <footer className="pt-6">
          <GimPsiqueLogo size="sm" showSubtitle className="opacity-85" />
        </footer>
      </div>
    )
  }

  return (
    <GamePlayerBySlug
      slug={resolvedSlug}
      initialDificuldade={dificuldadeCheck.value}
      allowDifficultyChange
      exitLabel="Sair"
      onExit={() => setExited(true)}
    />
  )
}
