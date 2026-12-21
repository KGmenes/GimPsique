import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  MousePointerClick,
  RotateCcw,
} from 'lucide-react'
import { GimPsiqueLogo } from '@/components/brand/GimPsiqueLogo'
import { Button } from '@/components/ui/button'
import { useAuth } from '@/contexts/AuthContext'
import {
  fetchOnboardingState,
  readLocalOnboardingCache,
  saveOnboardingState,
  TUTORIAL_PASSOS,
  TUTORIAL_REOPEN_EVENT,
} from '@/lib/onboarding'
import type { Psicologo } from '@/types/database'

interface PrimeiroAcessoTutorialProps {
  psicologo: Psicologo | null | undefined
}

interface SpotlightRect {
  top: number
  left: number
  width: number
  height: number
}

const SPOTLIGHT_PAD = 8

export function PrimeiroAcessoTutorial({ psicologo }: PrimeiroAcessoTutorialProps) {
  const navigate = useNavigate()
  const location = useLocation()
  const { refreshProfile } = useAuth()

  const [open, setOpen] = useState(false)
  const [stepIndex, setStepIndex] = useState(0)
  const [targetRect, setTargetRect] = useState<SpotlightRect | null>(null)
  const [cardHeight, setCardHeight] = useState(320)
  const [viewport, setViewport] = useState(() => ({
    w: typeof window !== 'undefined' ? window.innerWidth : 1280,
    h: typeof window !== 'undefined' ? window.innerHeight : 800,
  }))

  const initializedForRef = useRef<string | null>(null)
  const cardRef = useRef<HTMLDivElement | null>(null)

  const isInsideGame =
    location.pathname.startsWith('/cantinho-ludico/') && location.pathname !== '/cantinho-ludico'

  // Carrega o estado salvo uma única vez por psicólogo logado
  useEffect(() => {
    if (!psicologo?.id) {
      setOpen(false)
      initializedForRef.current = null
      return
    }
    if (initializedForRef.current === psicologo.id) return
    initializedForRef.current = psicologo.id

    let cancelled = false
    const cached = readLocalOnboardingCache(psicologo.id)
    if (cached && (cached.tutorial_status === 'pulado' || cached.tutorial_status === 'concluido')) {
      setStepIndex(cached.tutorial_passo_atual)
      setOpen(false)
    }

    void fetchOnboardingState(psicologo.id, psicologo).then((row) => {
      if (cancelled) return
      if (!row || row.tutorial_status === 'pendente') {
        // Abre sozinho APENAS no primeiro login de quem nunca viu o tutorial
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
      // Quem pulou ou concluiu (ou já saiu) nunca vê o tutorial abrir sozinho ao recarregar!
      setOpen(false)
    })

    return () => {
      cancelled = true
    }
  }, [psicologo])

  // Reabrir pelo botão "Ver o tutorial de novo" (Configurações) ou "Continuar tutorial" (Dashboard)
  useEffect(() => {
    function onReopen(event: Event) {
      if (!psicologo?.id) return
      const custom = event as CustomEvent<{ fromStart?: boolean }>
      const fromStart = custom.detail?.fromStart === true

      void fetchOnboardingState(psicologo.id, psicologo).then((serverRow) => {
        const cached = readLocalOnboardingCache(psicologo.id)
        const savedStep =
          serverRow?.tutorial_passo_atual ??
          cached?.tutorial_passo_atual ??
          psicologo.tutorial_passo_atual ??
          stepIndex
        const wasCompleted =
          serverRow?.tutorial_status === 'concluido' || cached?.tutorial_status === 'concluido'
        const resumeStep =
          fromStart || wasCompleted
            ? 0
            : Math.max(0, Math.min(TUTORIAL_PASSOS.length - 1, savedStep))

        setStepIndex(resumeStep)
        setOpen(true)
        void saveOnboardingState(psicologo.id, {
          tutorial_status: 'em_andamento',
          tutorial_passo_atual: resumeStep,
        })
      })
    }
    window.addEventListener(TUTORIAL_REOPEN_EVENT, onReopen)
    return () => window.removeEventListener(TUTORIAL_REOPEN_EVENT, onReopen)
  }, [psicologo, stepIndex])

  const passo = TUTORIAL_PASSOS[stepIndex] ?? TUTORIAL_PASSOS[0]

  // Navega automaticamente até a tela certa do passo atual
  useEffect(() => {
    if (!open || isInsideGame) return
    const currentFull = `${location.pathname}${location.search}`
    if (currentFull !== passo.rota) {
      navigate(passo.rota)
    }
  }, [open, isInsideGame, passo.rota, location.pathname, location.search, navigate])

  // Encontra o elemento alvo real na tela, rola até ele e acompanha sua posição
  const updateTargetRect = useCallback(
    (shouldScroll = false) => {
      if (!open || isInsideGame) {
        setTargetRect(null)
        return false
      }
      const el = document.querySelector<HTMLElement>(`[data-tour="${passo.targetAttr}"]`)
      if (!el) {
        setTargetRect(null)
        return false
      }
      if (shouldScroll) {
        const r0 = el.getBoundingClientRect()
        const outOfView = r0.top < 72 || r0.bottom > window.innerHeight - 140
        if (outOfView) {
          el.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'nearest' })
        }
      }
      const r = el.getBoundingClientRect()
      if (r.width === 0 && r.height === 0) {
        setTargetRect(null)
        return false
      }
      const top = Math.max(4, r.top - SPOTLIGHT_PAD)
      const left = Math.max(4, r.left - SPOTLIGHT_PAD)
      const right = Math.min(window.innerWidth - 4, r.right + SPOTLIGHT_PAD)
      const bottom = Math.min(window.innerHeight - 4, r.bottom + SPOTLIGHT_PAD)
      setTargetRect({
        top,
        left,
        width: Math.max(24, right - left),
        height: Math.max(24, bottom - top),
      })
      return true
    },
    [open, isInsideGame, passo.targetAttr],
  )

  useEffect(() => {
    if (!open || isInsideGame) {
      setTargetRect(null)
      return
    }
    let scrolledOnce = false
    let attempts = 0
    const poll = window.setInterval(() => {
      attempts += 1
      const found = updateTargetRect(!scrolledOnce)
      if (found) scrolledOnce = true
      if (attempts >= 20) window.clearInterval(poll)
    }, 120)

    const onScrollOrResize = () => {
      setViewport({ w: window.innerWidth, h: window.innerHeight })
      updateTargetRect(false)
    }
    window.addEventListener('scroll', onScrollOrResize, true)
    window.addEventListener('resize', onScrollOrResize)
    return () => {
      window.clearInterval(poll)
      window.removeEventListener('scroll', onScrollOrResize, true)
      window.removeEventListener('resize', onScrollOrResize)
    }
  }, [open, isInsideGame, stepIndex, location.pathname, location.search, updateTargetRect])

  useLayoutEffect(() => {
    if (!open || !cardRef.current) return
    setCardHeight(cardRef.current.offsetHeight || 300)
  }, [open, stepIndex, targetRect, viewport.w])

  if (!open || !psicologo?.id || isInsideGame) return null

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

  async function handleSkip() {
    setOpen(false)
    if (!psicologo?.id) return
    await saveOnboardingState(psicologo.id, {
      tutorial_status: 'pulado',
      tutorial_passo_atual: stepIndex,
    })
    await refreshProfile()
  }

  async function handleFinish() {
    setOpen(false)
    if (!psicologo?.id) return
    await saveOnboardingState(psicologo.id, {
      tutorial_status: 'concluido',
      tutorial_passo_atual: TUTORIAL_PASSOS.length - 1,
      tutorial_concluido_em: new Date().toISOString(),
    })
    await refreshProfile()
  }

  function handleAdvanceFromSpotlight() {
    if (isLast) {
      void handleFinish()
    } else {
      goToStep(stepIndex + 1)
    }
  }

  // Posiciona o card colado ao destaque, sem jamais cobrir o elemento destacado (desktop e celular)
  const isMobile = viewport.w < 640
  const cardWidth = isMobile ? Math.min(viewport.w - 24, 400) : 390
  let cardTop = Math.max(16, (viewport.h - cardHeight) / 2)
  let cardLeft = Math.max(12, (viewport.w - cardWidth) / 2)
  let cardMaxHeight = Math.round(viewport.h * 0.62)

  if (targetRect) {
    const gap = 14
    const spaceBelow = Math.max(0, viewport.h - (targetRect.top + targetRect.height) - gap - 12)
    const spaceAbove = Math.max(0, targetRect.top - gap - 12)

    if (spaceBelow >= cardHeight) {
      cardTop = targetRect.top + targetRect.height + gap
      cardMaxHeight = Math.max(180, spaceBelow)
    } else if (spaceAbove >= cardHeight) {
      cardTop = Math.max(12, targetRect.top - cardHeight - gap)
      cardMaxHeight = Math.max(180, spaceAbove)
    } else if (spaceBelow >= spaceAbove) {
      cardTop = targetRect.top + targetRect.height + gap
      cardMaxHeight = Math.max(160, spaceBelow)
    } else {
      cardMaxHeight = Math.max(160, spaceAbove)
      cardTop = Math.max(12, targetRect.top - Math.min(cardHeight, cardMaxHeight) - gap)
    }

    const centeredLeft = targetRect.left + targetRect.width / 2 - cardWidth / 2
    cardLeft = Math.max(12, Math.min(viewport.w - cardWidth - 12, centeredLeft))
  }

  const blockClick = (e: React.MouseEvent | React.TouchEvent) => {
    e.preventDefault()
    e.stopPropagation()
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Tutorial guiado do GimPsique — Passo ${stepIndex + 1} de ${TUTORIAL_PASSOS.length}`}
      className="fixed inset-0 z-[70] pointer-events-none"
    >
      {/* Máscara escura em 4 painéis ao redor do destaque (bloqueia cliques no resto da tela sem travar rolagem) */}
      {targetRect ? (
        <>
          <div
            onClick={blockClick}
            className="fixed left-0 right-0 top-0 bg-slate-950/65 backdrop-blur-[1px] pointer-events-auto"
            style={{ height: `${targetRect.top}px` }}
          />
          <div
            onClick={blockClick}
            className="fixed left-0 right-0 bottom-0 bg-slate-950/65 backdrop-blur-[1px] pointer-events-auto"
            style={{ top: `${targetRect.top + targetRect.height}px` }}
          />
          <div
            onClick={blockClick}
            className="fixed left-0 bg-slate-950/65 backdrop-blur-[1px] pointer-events-auto"
            style={{
              top: `${targetRect.top}px`,
              height: `${targetRect.height}px`,
              width: `${targetRect.left}px`,
            }}
          />
          <div
            onClick={blockClick}
            className="fixed right-0 bg-slate-950/65 backdrop-blur-[1px] pointer-events-auto"
            style={{
              top: `${targetRect.top}px`,
              height: `${targetRect.height}px`,
              left: `${targetRect.left + targetRect.width}px`,
            }}
          />

          {/* Destaque luminoso pulsando sobre o lugar ensinado: tocar nele avança para o próximo passo */}
          <button
            type="button"
            onClick={handleAdvanceFromSpotlight}
            aria-label={
              isLast
                ? 'Toque no destaque para concluir o tutorial'
                : 'Toque no destaque para avançar para o próximo passo'
            }
            className="fixed z-[71] rounded-2xl border-2 border-blue-400 bg-blue-400/10 pointer-events-auto cursor-pointer focus:outline-none"
            style={{
              top: `${targetRect.top}px`,
              left: `${targetRect.left}px`,
              width: `${targetRect.width}px`,
              height: `${targetRect.height}px`,
              boxShadow: '0 0 0 4px rgba(59,130,246,0.45), 0 0 28px rgba(59,130,246,0.65)',
            }}
          >
            <span className="pointer-events-none absolute -inset-1 rounded-2xl border-2 border-blue-300/80 animate-ping opacity-40" />
            <span className="pointer-events-none absolute -top-3 right-2 inline-flex items-center gap-1 rounded-full bg-blue-700 px-2.5 py-0.5 text-[10px] font-bold text-white shadow-md">
              <MousePointerClick className="h-3 w-3" />
              {isLast ? 'Toque para concluir' : 'Toque para avançar'}
            </span>
          </button>
        </>
      ) : (
        <div
          onClick={blockClick}
          className="fixed inset-0 bg-slate-950/65 backdrop-blur-[1px] pointer-events-auto"
        />
      )}

      {/* Cartão explicativo colado ao elemento destacado */}
      <div
        ref={cardRef}
        className="fixed z-[72] pointer-events-auto rounded-2xl border border-blue-200 bg-white shadow-2xl shadow-slate-950/30 overflow-hidden max-h-[65vh] overflow-y-auto"
        style={{
          top: `${cardTop}px`,
          left: `${cardLeft}px`,
          width: `${cardWidth}px`,
          maxHeight: `${cardMaxHeight}px`,
        }}
      >
        <div className="flex items-center justify-between gap-2 border-b border-slate-100 bg-slate-50/90 px-4 py-2.5">
          <GimPsiqueLogo size="sm" />
          <span className="rounded-full bg-blue-50 px-2.5 py-0.5 text-[11px] font-semibold text-blue-700 ring-1 ring-blue-200/80 shrink-0">
            Passo {stepIndex + 1} de {TUTORIAL_PASSOS.length}
          </span>
        </div>

        <div className="h-1.5 w-full bg-slate-100">
          <div
            className="h-full bg-blue-700 transition-all duration-300"
            style={{ width: `${progressPct}%` }}
          />
        </div>

        <div className="p-4 space-y-2.5">
          <h2 className="text-sm sm:text-base font-bold text-slate-900 leading-snug">
            {passo.titulo}
          </h2>
          <p className="text-xs sm:text-sm text-slate-700 leading-relaxed">{passo.descricao}</p>
          <p className="text-[11px] text-slate-500 leading-relaxed">{passo.dica}</p>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t border-slate-100">
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => void handleSkip()}
                className="text-xs font-semibold text-slate-500 hover:text-rose-700 cursor-pointer"
              >
                Pular tutorial
              </button>
              {!isFirst && (
                <button
                  type="button"
                  onClick={() => goToStep(0)}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-blue-700 hover:underline cursor-pointer"
                >
                  <RotateCcw className="h-3 w-3" />
                  Do passo 1
                </button>
              )}
            </div>

            <div className="flex items-center gap-1.5">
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
                <Button type="button" size="sm" onClick={() => void handleFinish()}>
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
      </div>
    </div>
  )
}
