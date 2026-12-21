import { useEffect, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Compass,
  ExternalLink,
  X,
} from 'lucide-react'
import { GimPsiqueLogo } from '@/components/brand/GimPsiqueLogo'
import { Button } from '@/components/ui/button'
import {
  fetchOnboardingState,
  saveOnboardingState,
  TUTORIAL_PASSOS,
  TUTORIAL_REOPEN_EVENT,
} from '@/lib/onboarding'
import type { Psicologo } from '@/types/database'

interface PrimeiroAcessoTutorialProps {
  psicologo: Psicologo | null | undefined
}

export function PrimeiroAcessoTutorial({ psicologo }: PrimeiroAcessoTutorialProps) {
  const navigate = useNavigate()
  const location = useLocation()
  const [open, setOpen] = useState(false)
  const [stepIndex, setStepIndex] = useState(0)
  const [loadedForId, setLoadedForId] = useState<string | null>(null)

  const isInsideGame =
    location.pathname.startsWith('/cantinho-ludico/') && location.pathname !== '/cantinho-ludico'

  useEffect(() => {
    if (!psicologo?.id) {
      setOpen(false)
      setLoadedForId(null)
      return
    }
    if (loadedForId === psicologo.id) return
    let cancelled = false

    void fetchOnboardingState(psicologo.id).then((row) => {
      if (cancelled) return
      setLoadedForId(psicologo.id)
      if (!row) {
        // Primeiro login desta conta: abre automaticamente no passo 1
        setStepIndex(0)
        setOpen(true)
        void saveOnboardingState(psicologo.id, {
          tutorial_status: 'em_andamento',
          tutorial_passo_atual: 0,
        })
        return
      }
      const clamped = Math.max(0, Math.min(TUTORIAL_PASSOS.length - 1, row.tutorial_passo_atual ?? 0))
      setStepIndex(clamped)
      if (row.tutorial_status === 'pendente' || row.tutorial_status === 'em_andamento') {
        setOpen(true)
      } else {
        setOpen(false)
      }
    })

    return () => {
      cancelled = true
    }
  }, [psicologo?.id, loadedForId])

  // Permite reabrir pelo botão "Ver o tutorial de novo" nas Configurações ou pelo Dashboard
  useEffect(() => {
    function onReopen(event: Event) {
      const custom = event as CustomEvent<{ fromStart?: boolean }>
      const fromStart = custom.detail?.fromStart !== false
      const nextIdx = fromStart ? 0 : stepIndex
      setStepIndex(nextIdx)
      setOpen(true)
      if (psicologo?.id) {
        void saveOnboardingState(psicologo.id, {
          tutorial_status: 'em_andamento',
          tutorial_passo_atual: nextIdx,
        })
      }
    }
    window.addEventListener(TUTORIAL_REOPEN_EVENT, onReopen)
    return () => window.removeEventListener(TUTORIAL_REOPEN_EVENT, onReopen)
  }, [psicologo?.id, stepIndex])

  if (!open || !psicologo?.id || isInsideGame) return null

  const passo = TUTORIAL_PASSOS[stepIndex] ?? TUTORIAL_PASSOS[0]
  const isFirst = stepIndex === 0
  const isLast = stepIndex === TUTORIAL_PASSOS.length - 1
  const progressPct = Math.round(((stepIndex + 1) / TUTORIAL_PASSOS.length) * 100)

  function goToStep(next: number) {
    const clamped = Math.max(0, Math.min(TUTORIAL_PASSOS.length - 1, next))
    setStepIndex(clamped)
    if (psicologo?.id) {
      void saveOnboardingState(psicologo.id, {
        tutorial_status: 'em_andamento',
        tutorial_passo_atual: clamped,
      })
    }
  }

  function handleSkip() {
    setOpen(false)
    if (psicologo?.id) {
      void saveOnboardingState(psicologo.id, {
        tutorial_status: 'pulado',
        tutorial_passo_atual: stepIndex,
      })
    }
  }

  function handleFinish() {
    setOpen(false)
    if (psicologo?.id) {
      void saveOnboardingState(psicologo.id, {
        tutorial_status: 'concluido',
        tutorial_passo_atual: TUTORIAL_PASSOS.length - 1,
        tutorial_concluido_em: new Date().toISOString(),
      })
    }
  }

  function handleOpenTargetScreen() {
    navigate(passo.rota)
  }

  return (
    <aside
      aria-label="Tutorial rápido do GimPsique"
      className="fixed bottom-20 left-3 right-3 z-40 sm:bottom-5 sm:left-6 sm:right-auto sm:w-[420px] max-h-[72vh] overflow-y-auto rounded-2xl border border-blue-200 bg-white shadow-2xl shadow-slate-900/15"
    >
      {/* Topo com logo completa e fechar/pular */}
      <div className="flex items-center justify-between gap-2 border-b border-slate-100 bg-slate-50/90 px-4 py-3">
        <GimPsiqueLogo size="sm" />
        <div className="flex items-center gap-2">
          <span className="rounded-full bg-blue-50 px-2.5 py-0.5 text-[11px] font-semibold text-blue-700 ring-1 ring-blue-200/80">
            Passo {stepIndex + 1} de {TUTORIAL_PASSOS.length}
          </span>
          <button
            type="button"
            onClick={handleSkip}
            aria-label="Pular tutorial por agora"
            title="Pular e voltar depois"
            className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-200/70 hover:text-slate-700 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Barra de progresso simples */}
      <div className="h-1.5 w-full bg-slate-100">
        <div
          className="h-full bg-blue-700 transition-all duration-300"
          style={{ width: `${progressPct}%` }}
        />
      </div>

      {/* Conteúdo do passo atual */}
      <div className="p-4 sm:p-5 space-y-3">
        <h2 className="text-base font-bold text-slate-900 leading-snug">{passo.titulo}</h2>

        <div className="flex items-start gap-2 rounded-xl border border-blue-100 bg-blue-50/70 px-3 py-2 text-xs text-blue-900">
          <Compass className="h-4 w-4 shrink-0 text-blue-700 mt-0.5" />
          <span>
            <strong>Onde clicar:</strong> {passo.ondeClicar}
          </span>
        </div>

        <p className="text-sm text-slate-700 leading-relaxed">{passo.descricao}</p>

        <p className="text-xs text-slate-500 leading-relaxed">{passo.dica}</p>

        <div className="pt-1">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={handleOpenTargetScreen}
            className="w-full justify-center"
          >
            Ir para esta tela agora
            <ExternalLink className="h-3.5 w-3.5" />
          </Button>
        </div>

        {/* Navegação */}
        <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100">
          <button
            type="button"
            onClick={handleSkip}
            className="text-xs font-medium text-slate-500 hover:text-slate-800 cursor-pointer"
          >
            Pular por agora
          </button>

          <div className="flex items-center gap-2">
            {!isFirst && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => goToStep(stepIndex - 1)}
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Voltar
              </Button>
            )}
            {isLast ? (
              <Button type="button" size="sm" onClick={handleFinish}>
                <CheckCircle2 className="h-3.5 w-3.5" />
                Concluir
              </Button>
            ) : (
              <Button type="button" size="sm" onClick={() => goToStep(stepIndex + 1)}>
                Próximo
                <ArrowRight className="h-3.5 w-3.5" />
              </Button>
            )}
          </div>
        </div>
      </div>
    </aside>
  )
}
