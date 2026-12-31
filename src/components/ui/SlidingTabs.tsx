import { useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { cn } from '@/lib/utils'

export interface SlidingTabItem<T extends string = string> {
  id: T
  label: string
  icon?: ReactNode
  badge?: number | string | null
}

interface SlidingTabsProps<T extends string> {
  tabs: SlidingTabItem<T>[]
  activeTab: T
  onChange: (nextTab: T) => void
  className?: string
  ariaLabel?: string
}

/**
 * Barra de abas com indicador deslizante suave (240ms) que acompanha a aba ativa.
 * Respeita prefers-reduced-motion e funciona no computador e no celular.
 */
export function SlidingTabs<T extends string>({
  tabs,
  activeTab,
  onChange,
  className,
  ariaLabel = 'Seções',
}: SlidingTabsProps<T>) {
  const containerRef = useRef<HTMLDivElement | null>(null)
  const btnRefs = useRef<Record<string, HTMLButtonElement | null>>({})
  const [indicator, setIndicator] = useState<{ left: number; width: number; ready: boolean }>({
    left: 0,
    width: 0,
    ready: false,
  })

  useLayoutEffect(() => {
    const measure = () => {
      const activeBtn = btnRefs.current[activeTab]
      const container = containerRef.current
      if (!activeBtn || !container) return
      setIndicator({
        left: activeBtn.offsetLeft,
        width: activeBtn.offsetWidth,
        ready: true,
      })
    }
    measure()
    window.addEventListener('resize', measure, { passive: true })
    return () => window.removeEventListener('resize', measure)
  }, [activeTab, tabs])

  return (
    <div
      ref={containerRef}
      role="tablist"
      aria-label={ariaLabel}
      className={cn(
        'relative inline-flex max-w-full flex-wrap items-center gap-1 rounded-2xl border border-slate-200/80 bg-slate-100/75 p-1',
        className,
      )}
    >
      {indicator.ready && (
        <span
          aria-hidden="true"
          style={{
            transform: `translate3d(${indicator.left}px, 0, 0)`,
            width: `${indicator.width}px`,
          }}
          className="pointer-events-none absolute top-1 bottom-1 left-0 rounded-xl bg-white shadow-xs transition-[transform,width] duration-250 ease-out motion-reduce:transition-none"
        />
      )}
      {tabs.map((tab) => {
        const isActive = tab.id === activeTab
        return (
          <button
            key={tab.id}
            ref={(el) => {
              btnRefs.current[tab.id] = el
            }}
            type="button"
            role="tab"
            aria-selected={isActive}
            onClick={() => onChange(tab.id)}
            className={cn(
              'relative z-10 inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors duration-200 cursor-pointer sm:text-sm',
              'active:scale-[0.985] motion-reduce:active:scale-100',
              isActive ? 'text-blue-700' : 'text-slate-600 hover:text-slate-900',
            )}
          >
            {tab.icon}
            <span className="whitespace-nowrap">{tab.label}</span>
            {tab.badge !== undefined && tab.badge !== null && tab.badge !== 0 && (
              <span
                className={cn(
                  'rounded-full px-1.5 py-0.5 text-[10px] font-bold leading-none',
                  isActive ? 'bg-blue-100 text-blue-700' : 'bg-slate-200/80 text-slate-600',
                )}
              >
                {tab.badge}
              </span>
            )}
          </button>
        )
      })}
    </div>
  )
}

export function SlidingTabPanel({
  direction,
  panelKey,
  children,
  className,
}: {
  direction: 'left' | 'right'
  panelKey: string
  children: ReactNode
  className?: string
}) {
  return (
    <div
      key={panelKey}
      className={cn(
        direction === 'right' ? 'gp-tab-panel-right' : 'gp-tab-panel-left',
        className,
      )}
    >
      {children}
    </div>
  )
}
