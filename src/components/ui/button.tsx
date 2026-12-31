import type { ButtonHTMLAttributes } from 'react'
import { cn } from '@/lib/utils'

type ButtonVariant = 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger'
type ButtonSize = 'sm' | 'md' | 'lg' | 'icon'

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant
  size?: ButtonSize
  /** Exibe barra de progresso suave dentro do botão e impede duplo clique */
  loading?: boolean
  /** Texto opcional exibido enquanto loading está ativo */
  loadingText?: string
  /** Dispara um pulso discreto único (320ms) de confirmação */
  confirmed?: boolean
}

const variantStyles: Record<ButtonVariant, string> = {
  primary:
    'bg-blue-700 text-white shadow-sm shadow-blue-700/20 hover:bg-blue-800 active:bg-blue-900 focus-visible:ring-blue-600',
  secondary:
    'bg-blue-50 text-blue-800 hover:bg-blue-100 active:bg-blue-200/70 focus-visible:ring-blue-500',
  outline:
    'border border-slate-200 bg-white text-slate-700 hover:border-blue-200 hover:bg-blue-50/60 hover:text-blue-800 focus-visible:ring-blue-500',
  ghost:
    'bg-transparent text-slate-600 hover:bg-slate-100 hover:text-slate-900 focus-visible:ring-blue-500',
  danger:
    'bg-rose-600 text-white shadow-sm hover:bg-rose-700 focus-visible:ring-rose-500',
}

const sizeStyles: Record<ButtonSize, string> = {
  sm: 'h-9 px-3.5 text-xs rounded-lg',
  md: 'h-11 px-4 text-sm rounded-xl',
  lg: 'h-12 px-6 text-sm rounded-xl',
  icon: 'h-10 w-10 rounded-xl',
}

export function Button({
  variant = 'primary',
  size = 'md',
  loading = false,
  loadingText,
  confirmed = false,
  disabled,
  children,
  className,
  type = 'button',
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={cn(
        'relative inline-flex items-center justify-center gap-2 overflow-hidden font-medium transition-all duration-150 cursor-pointer',
        'active:scale-[0.985] active:brightness-95 motion-reduce:active:scale-100',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2',
        'disabled:pointer-events-none disabled:opacity-65',
        variantStyles[variant],
        sizeStyles[size],
        confirmed && 'gp-pulse-once',
        className,
      )}
      {...props}
    >
      <span className="inline-flex items-center justify-center gap-2">
        {loading && loadingText ? loadingText : children}
      </span>
      {loading && <span aria-hidden="true" className="gp-btn-progress-bar" />}
    </button>
  )
}
