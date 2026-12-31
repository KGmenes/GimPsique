import type { HTMLAttributes, ReactNode } from 'react'
import { AlertCircle, AlertTriangle, CheckCircle2, Info } from 'lucide-react'
import { humanizeErrorMessage } from '@/lib/errorMessages'
import { cn } from '@/lib/utils'

type AlertTone = 'error' | 'success' | 'info' | 'warning'

interface AlertProps extends HTMLAttributes<HTMLDivElement> {
  tone?: AlertTone
  title?: string
  children: ReactNode
}

const toneClasses: Record<AlertTone, string> = {
  error: 'border-rose-200 bg-rose-50/90 text-rose-900',
  success: 'border-emerald-200 bg-emerald-50/90 text-emerald-900',
  info: 'border-blue-200 bg-blue-50/90 text-blue-950',
  warning: 'border-amber-200 bg-amber-50/90 text-amber-950',
}

const iconClasses: Record<AlertTone, string> = {
  error: 'text-rose-600',
  success: 'text-emerald-600',
  info: 'text-blue-600',
  warning: 'text-amber-600',
}

export function Alert({ tone = 'info', title, children, className, ...props }: AlertProps) {
  const Icon =
    tone === 'error'
      ? AlertCircle
      : tone === 'success'
        ? CheckCircle2
        : tone === 'warning'
          ? AlertTriangle
          : Info

  const safeChildren =
    tone === 'error' && typeof children === 'string'
      ? humanizeErrorMessage(children)
      : children

  return (
    <div
      role="alert"
      className={cn(
        'flex items-start gap-3 rounded-xl border px-4 py-3 text-sm leading-relaxed',
        toneClasses[tone],
        className,
      )}
      {...props}
    >
      <Icon className={cn('mt-0.5 h-4 w-4 shrink-0', iconClasses[tone])} />
      <div className="min-w-0 flex-1">
        {title && <p className="font-semibold mb-0.5">{title}</p>}
        <div>{safeChildren}</div>
      </div>
    </div>
  )
}
