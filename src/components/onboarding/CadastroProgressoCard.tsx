import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  Compass,
  Sparkles,
  X,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  avaliarProgressoCadastro,
  fetchOnboardingState,
  saveOnboardingState,
  triggerReopenTutorial,
  TUTORIAL_PASSOS,
  TUTORIAL_STATE_CHANGED_EVENT,
  type PsicologoOnboardingRow,
} from '@/lib/onboarding'
import { cn } from '@/lib/utils'
import type { Psicologo } from '@/types/database'

interface CadastroProgressoCardProps {
  psicologo: Psicologo | null | undefined
  totalEnderecos: number
  totalPacientes: number
  totalSessoes: number
}

export function CadastroProgressoCard({
  psicologo,
  totalEnderecos,
  totalPacientes,
  totalSessoes,
}: CadastroProgressoCardProps) {
  const [onboarding, setOnboarding] = useState<PsicologoOnboardingRow | null>(null)
  const [loaded, setLoaded] = useState(false)
  const [expanded, setExpanded] = useState(false)
  const [dismissedComplete, setDismissedComplete] = useState(false)

  useEffect(() => {
    if (!psicologo?.id) return
    let cancelled = false
    void fetchOnboardingState(psicologo.id, psicologo).then((row) => {
      if (cancelled) return
      setOnboarding(row)
      setLoaded(true)
    })
    const onChanged = (e: Event) => {
      const next = (e as CustomEvent<PsicologoOnboardingRow>).detail
      if (next && next.psicologo_id === psicologo.id) {
        setOnboarding(next)
      }
    }
    window.addEventListener(TUTORIAL_STATE_CHANGED_EVENT, onChanged)
    return () => {
      cancelled = true
      window.removeEventListener(TUTORIAL_STATE_CHANGED_EVENT, onChanged)
    }
  }, [psicologo])

  if (!psicologo?.id || !loaded) return null

  const progresso = avaliarProgressoCadastro({
    psicologo,
    totalEnderecos,
    totalPacientes,
    totalSessoes,
  })

  // Quando completar 100%: mostra confirmação curta uma única vez e depois some
  if (progresso.completo) {
    if (dismissedComplete || onboarding?.aviso_completo_visto_em) {
      return null
    }
    return (
      <div className="rounded-2xl border border-emerald-200 bg-emerald-50/80 px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600 mt-0.5" />
          <div>
            <p className="text-sm font-semibold text-emerald-900">
              Tudo pronto! Seu cadastro está 100% completo.
            </p>
            <p className="text-xs text-emerald-800/90">
              Perfil, horários, Chave Pix, pacientes e agenda já estão configurados no seu consultório.
            </p>
          </div>
        </div>
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() => {
            setDismissedComplete(true)
            void saveOnboardingState(psicologo.id, {
              aviso_completo_visto_em: new Date().toISOString(),
            })
          }}
          className="shrink-0 bg-white self-start sm:self-center"
        >
          <X className="h-3.5 w-3.5" />
          Fechar
        </Button>
      </div>
    )
  }

  const tutorialPulado = onboarding?.tutorial_status === 'pulado'
  const passoRetomar = Math.min(TUTORIAL_PASSOS.length, (onboarding?.tutorial_passo_atual ?? 0) + 1)

  return (
    <section
      aria-label="Progresso do cadastro"
      className="rounded-2xl border border-slate-200/90 bg-white shadow-xs overflow-hidden"
    >
      <div className="px-4 py-3.5 sm:px-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1.5 flex-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <Sparkles className="h-4 w-4 text-blue-700 shrink-0" />
            <h2 className="text-sm font-bold text-slate-900">
              Seu cadastro está {progresso.percentual}% pronto
            </h2>
            <span className="text-xs text-slate-500">
              ({progresso.concluidos} de {progresso.total} itens)
            </span>
          </div>
          <div className="h-2 w-full max-w-md rounded-full bg-slate-100 overflow-hidden">
            <div
              className="h-full rounded-full bg-blue-700 transition-all duration-500"
              style={{ width: `${progresso.percentual}%` }}
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {tutorialPulado && (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => triggerReopenTutorial(false)}
            >
              <Compass className="h-3.5 w-3.5" />
              Continuar tutorial ({passoRetomar}/{TUTORIAL_PASSOS.length})
            </Button>
          )}
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => setExpanded((v) => !v)}
          >
            {expanded
              ? 'Ocultar lista'
              : `Ver o que falta (${progresso.faltantes.length})`}
            <ChevronDown
              className={cn('h-3.5 w-3.5 transition-transform', expanded && 'rotate-180')}
            />
          </Button>
        </div>
      </div>

      {expanded && (
        <div className="border-t border-slate-100 bg-slate-50/70 px-4 py-3.5 sm:px-5 space-y-2.5">
          {progresso.faltantes.map((item) => (
            <div
              key={item.id}
              className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 rounded-xl border border-slate-200/80 bg-white px-3.5 py-2.5"
            >
              <div className="min-w-0">
                <p className="text-sm font-semibold text-slate-900">{item.titulo}</p>
                <p className="text-xs text-slate-600">{item.porQueImporta}</p>
              </div>
              <Link to={item.rota} className="shrink-0 self-start sm:self-center">
                <Button type="button" size="sm" variant="secondary">
                  {item.botaoLabel}
                  <ArrowRight className="h-3.5 w-3.5" />
                </Button>
              </Link>
            </div>
          ))}
        </div>
      )}
    </section>
  )
}
