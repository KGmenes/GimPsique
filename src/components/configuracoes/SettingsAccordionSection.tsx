import type { ReactNode } from 'react'
import { ChevronDown } from 'lucide-react'
import { cn } from '@/lib/utils'

interface SettingsAccordionSectionProps {
  id: string
  title: string
  summary: string
  icon: ReactNode
  badge?: ReactNode
  open: boolean
  onToggle: () => void
  children: ReactNode
}

export function SettingsAccordionSection({
  id,
  title,
  summary,
  icon,
  badge,
  open,
  onToggle,
  children,
}: SettingsAccordionSectionProps) {
  return (
    <section
      id={`config-sec-${id}`}
      className={cn(
        'overflow-hidden rounded-2xl border bg-white transition-colors',
        open ? 'border-blue-200/90 shadow-xs' : 'border-slate-200/90 hover:border-slate-300',
      )}
    >
      <button
        type="button"
        aria-expanded={open}
        aria-controls={`config-panel-${id}`}
        onClick={onToggle}
        className="flex w-full items-center justify-between gap-3 px-4 py-4 sm:px-6 sm:py-5 text-left transition-colors hover:bg-slate-50/80 cursor-pointer"
      >
        <div className="flex items-start sm:items-center gap-3.5 min-w-0 flex-1">
          <div
            className={cn(
              'mt-0.5 sm:mt-0 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl transition-colors',
              open ? 'bg-blue-700 text-white' : 'bg-blue-50 text-blue-700',
            )}
          >
            {icon}
          </div>
          <div className="min-w-0 flex-1 space-y-0.5">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-display text-base sm:text-lg font-bold text-slate-900 leading-snug">
                {title}
              </h2>
              {badge}
            </div>
            <p className="text-xs sm:text-sm text-slate-500 leading-snug line-clamp-2 sm:truncate">
              {summary}
            </p>
          </div>
        </div>

        <ChevronDown
          className={cn(
            'h-5 w-5 shrink-0 text-slate-400 transition-transform duration-200',
            open && 'rotate-180 text-blue-700',
          )}
        />
      </button>

      {open && (
        <div
          id={`config-panel-${id}`}
          className="border-t border-slate-100 bg-slate-50/40 p-4 sm:p-6 space-y-5"
        >
          {children}
        </div>
      )}
    </section>
  )
}
