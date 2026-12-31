import { cn } from '@/lib/utils'

interface SkeletonBlockProps {
  className?: string
}

export function SkeletonBlock({ className }: SkeletonBlockProps) {
  return <div aria-hidden="true" className={cn('gp-skeleton', className)} />
}

export function SkeletonList({ rows = 4, className }: { rows?: number; className?: string }) {
  return (
    <div className={cn('space-y-3', className)} aria-busy="true" aria-label="Carregando conteúdo">
      {Array.from({ length: rows }).map((_, i) => (
        <div
          key={i}
          className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs"
        >
          <div className="flex items-center gap-3.5">
            <SkeletonBlock className="h-11 w-11 shrink-0 rounded-full" />
            <div className="min-w-0 flex-1 space-y-2">
              <SkeletonBlock className="h-4 w-44 max-w-[65%]" />
              <SkeletonBlock className="h-3 w-64 max-w-[85%]" />
            </div>
            <SkeletonBlock className="hidden h-8 w-20 rounded-xl sm:block" />
          </div>
        </div>
      ))}
    </div>
  )
}
