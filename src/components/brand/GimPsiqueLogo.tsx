import { cn } from '@/lib/utils'

interface GimPsiqueLogoProps {
  variant?: 'default' | 'light' | 'icon'
  size?: 'sm' | 'md' | 'lg' | 'xl'
  showSubtitle?: boolean
  className?: string
}

const iconSizes: Record<'sm' | 'md' | 'lg' | 'xl', string> = {
  sm: 'h-8 w-8 rounded-lg',
  md: 'h-10 w-10 rounded-xl',
  lg: 'h-12 w-12 rounded-2xl',
  xl: 'h-16 w-16 rounded-2xl',
}

const lockupConfig: Record<
  'sm' | 'md' | 'lg' | 'xl',
  { gap: string; mark: string; wordmark: string; slogan: string }
> = {
  sm: {
    gap: 'gap-2 sm:gap-2.5',
    mark: 'h-8 sm:h-9.5',
    wordmark: 'h-[17px] sm:h-[21px]',
    slogan: 'text-[8px] sm:text-[9.5px] tracking-[0.06em] sm:tracking-[0.08em]',
  },
  md: {
    gap: 'gap-3',
    mark: 'h-11',
    wordmark: 'h-[25px]',
    slogan: 'text-[10.5px] tracking-[0.09em]',
  },
  lg: {
    gap: 'gap-3.5',
    mark: 'h-13',
    wordmark: 'h-[30px]',
    slogan: 'text-[11.5px] tracking-[0.11em]',
  },
  xl: {
    gap: 'gap-4',
    mark: 'h-16',
    wordmark: 'h-[36px]',
    slogan: 'text-[13px] tracking-[0.13em]',
  },
}

export function GimPsiqueLogo({
  variant = 'default',
  size = 'md',
  showSubtitle = true,
  className,
}: GimPsiqueLogoProps) {
  if (variant === 'icon') {
    return (
      <img
        src="/brand/logo-icon.png"
        alt="GimPsique"
        className={cn(
          'inline-block object-contain select-none shadow-xs',
          iconSizes[size],
          className,
        )}
      />
    )
  }

  const isLight = variant === 'light'
  const markSrc = isLight ? '/brand/logo-mark-white.png' : '/brand/logo-mark.png'
  const wordmarkSrc = isLight ? '/brand/logo-wordmark-white.png' : '/brand/logo-wordmark.png'
  const cfg = lockupConfig[size]

  return (
    <div
      className={cn('inline-flex items-center select-none', cfg.gap, className)}
      aria-label="GimPsique — Sistema para Psicólogos"
    >
      <img
        src={markSrc}
        alt=""
        aria-hidden="true"
        className={cn('w-auto shrink-0 object-contain', cfg.mark)}
      />
      <div className="flex flex-col items-start justify-center">
        <img
          src={wordmarkSrc}
          alt="GimPsique"
          className={cn('w-auto object-contain', cfg.wordmark)}
        />
        {showSubtitle && (
          <span
            className={cn(
              'mt-0.5 sm:mt-1 whitespace-nowrap font-sans font-semibold uppercase leading-none antialiased',
              cfg.slogan,
              isLight ? 'text-blue-100/95' : 'text-[#1E3A5F]',
            )}
          >
            SISTEMA PARA PSICÓLOGOS
          </span>
        )}
      </div>
    </div>
  )
}
