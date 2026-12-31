import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { cn } from '@/lib/utils'

export interface ActionMenuItem {
  id: string
  label: string
  icon?: ReactNode
  onClick: () => void
  tone?: 'default' | 'danger' | 'primary'
  disabled?: boolean
}

interface ActionMenuProps {
  trigger: (props: { open: boolean; toggle: () => void }) => ReactNode
  items: ActionMenuItem[]
  align?: 'left' | 'right'
  ariaLabel?: string
}

/**
 * Menu pequeno que nasce do botão de origem (transform-origin, 200ms)
 * e fecha ao clicar fora ou apertar Escape.
 */
export function ActionMenu({
  trigger,
  items,
  align = 'right',
  ariaLabel = 'Opções',
}: ActionMenuProps) {
  const [open, setOpen] = useState(false)
  const triggerWrapRef = useRef<HTMLDivElement | null>(null)
  const menuRef = useRef<HTMLDivElement | null>(null)
  const [pos, setPos] = useState<{
    top: number
    left: number
    origin: string
  } | null>(null)

  const updatePos = useCallback(() => {
    const anchor = triggerWrapRef.current
    if (!anchor) return
    const rect = anchor.getBoundingClientRect()
    const menuWidth = 224
    const estHeight = Math.min(280, items.length * 44 + 16)
    const spaceBelow = window.innerHeight - rect.bottom - 12
    const flipUp = spaceBelow < estHeight && rect.top > spaceBelow

    const rawLeft = align === 'right' ? rect.right - menuWidth : rect.left
    const left = Math.max(12, Math.min(rawLeft, window.innerWidth - menuWidth - 12))
    const top = flipUp ? rect.top - 6 : rect.bottom + 6
    const origin = `${flipUp ? 'bottom' : 'top'} ${align === 'right' ? 'right' : 'left'}`

    setPos({ top, left, origin })
  }, [align, items.length])

  useLayoutEffect(() => {
    if (!open) return
    updatePos()
  }, [open, updatePos])

  useEffect(() => {
    if (!open) return
    const onOutside = (e: MouseEvent | TouchEvent) => {
      const target = e.target as Node | null
      if (!target) return
      if (triggerWrapRef.current?.contains(target)) return
      if (menuRef.current?.contains(target)) return
      setOpen(false)
    }
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', onOutside)
    document.addEventListener('touchstart', onOutside, { passive: true })
    document.addEventListener('keydown', onKey)
    window.addEventListener('resize', updatePos, { passive: true })
    window.addEventListener('scroll', updatePos, { passive: true, capture: true })
    return () => {
      document.removeEventListener('mousedown', onOutside)
      document.removeEventListener('touchstart', onOutside)
      document.removeEventListener('keydown', onKey)
      window.removeEventListener('resize', updatePos)
      window.removeEventListener('scroll', updatePos, true)
    }
  }, [open, updatePos])

  return (
    <div ref={triggerWrapRef} className="inline-flex">
      {trigger({ open, toggle: () => setOpen((v) => !v) })}
      {open &&
        pos &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={menuRef}
            role="menu"
            aria-label={ariaLabel}
            style={{
              position: 'fixed',
              left: `${pos.left}px`,
              top: pos.origin.startsWith('top') ? `${pos.top}px` : undefined,
              bottom: pos.origin.startsWith('bottom')
                ? `${window.innerHeight - pos.top}px`
                : undefined,
              transformOrigin: pos.origin,
            }}
            className="gp-select-menu gp-pop-in z-[130] w-56 rounded-2xl border border-slate-200/90 bg-white p-1.5 shadow-xl shadow-slate-900/10"
          >
            {items.map((item) => (
              <button
                key={item.id}
                type="button"
                role="menuitem"
                disabled={item.disabled}
                onClick={() => {
                  setOpen(false)
                  item.onClick()
                }}
                className={cn(
                  'gp-select-option flex min-h-[42px] w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-sm font-medium transition-colors duration-150 cursor-pointer',
                  item.tone === 'danger'
                    ? 'text-rose-700 hover:bg-rose-50'
                    : item.tone === 'primary'
                      ? 'text-blue-700 hover:bg-blue-50'
                      : 'text-slate-700 hover:bg-slate-100/80',
                  item.disabled && 'cursor-not-allowed opacity-45',
                )}
              >
                {item.icon}
                <span className="truncate">{item.label}</span>
              </button>
            ))}
          </div>,
          document.body,
        )}
    </div>
  )
}
