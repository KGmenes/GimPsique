import {
  Children,
  Fragment,
  isValidElement,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type InputHTMLAttributes,
  type KeyboardEvent,
  type LabelHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from 'react'
import { createPortal } from 'react-dom'
import { Check, ChevronDown } from 'lucide-react'
import { cn } from '@/lib/utils'

export function Label({ className, ...props }: LabelHTMLAttributes<HTMLLabelElement>) {
  return (
    <label
      className={cn('block text-sm font-medium text-slate-700 mb-1.5', className)}
      {...props}
    />
  )
}

export function Input({ className, ...props }: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      className={cn(
        'flex h-11 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-900',
        'placeholder:text-slate-400 shadow-xs transition-all duration-150',
        'hover:border-slate-300 focus:border-blue-600 focus:outline-none focus:ring-4 focus:ring-blue-100',
        'disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-500',
        className,
      )}
      {...props}
    />
  )
}

interface ParsedOption {
  value: string
  label: string
  disabled?: boolean
  group?: string
}

function extractText(node: ReactNode): string {
  if (node === null || node === undefined || typeof node === 'boolean') return ''
  if (typeof node === 'string' || typeof node === 'number') return String(node)
  if (Array.isArray(node)) return node.map(extractText).join('')
  if (isValidElement<{ children?: ReactNode }>(node)) {
    return extractText(node.props.children)
  }
  return ''
}

function parseOptions(children: ReactNode, groupLabel?: string): ParsedOption[] {
  const result: ParsedOption[] = []
  Children.forEach(children, (child) => {
    if (!isValidElement(child)) return
    if (child.type === Fragment) {
      const fragProps = child.props as { children?: ReactNode }
      result.push(...parseOptions(fragProps.children, groupLabel))
      return
    }
    if (child.type === 'optgroup') {
      const groupProps = child.props as { label?: string; children?: ReactNode }
      result.push(...parseOptions(groupProps.children, groupProps.label))
      return
    }
    if (child.type === 'option') {
      const optProps = child.props as {
        value?: string | number
        disabled?: boolean
        children?: ReactNode
      }
      const label = extractText(optProps.children).trim()
      const value =
        optProps.value !== undefined && optProps.value !== null ? String(optProps.value) : label
      result.push({
        value,
        label: label || value,
        disabled: Boolean(optProps.disabled),
        group: groupLabel,
      })
    }
  })
  return result
}

export function Select({
  className,
  children,
  value,
  defaultValue,
  onChange,
  disabled,
  id,
  name,
  required,
  title,
  'aria-label': ariaLabel,
  'aria-labelledby': ariaLabelledBy,
}: SelectHTMLAttributes<HTMLSelectElement>) {
  const options = useMemo(() => parseOptions(children), [children])
  const isControlled = value !== undefined
  const [internalValue, setInternalValue] = useState<string>(() => {
    if (defaultValue !== undefined && defaultValue !== null) return String(defaultValue)
    return options[0]?.value ?? ''
  })

  const currentValue = isControlled ? String(value ?? '') : internalValue
  const selectedOption = useMemo(
    () => options.find((opt) => opt.value === currentValue) ?? options[0],
    [options, currentValue],
  )

  const [open, setOpen] = useState(false)
  const [highlightedIdx, setHighlightedIdx] = useState<number>(-1)
  const [menuPos, setMenuPos] = useState<{
    top: number
    left: number
    width: number
    placement: 'bottom' | 'top'
  } | null>(null)

  const triggerRef = useRef<HTMLButtonElement | null>(null)
  const menuRef = useRef<HTMLDivElement | null>(null)
  const listboxId = useId()

  const updateMenuPosition = useCallback(() => {
    const trigger = triggerRef.current
    if (!trigger) return
    const rect = trigger.getBoundingClientRect()
    const viewportHeight = window.innerHeight
    const viewportWidth = window.innerWidth
    const estimatedMenuHeight = Math.min(272, Math.max(56, options.length * 44 + 16))
    const spaceBelow = viewportHeight - rect.bottom - 12
    const spaceAbove = rect.top - 12
    const placement: 'bottom' | 'top' =
      spaceBelow < estimatedMenuHeight && spaceAbove > spaceBelow ? 'top' : 'bottom'

    const width = Math.min(Math.max(rect.width, 160), viewportWidth - 24)
    const left = Math.max(12, Math.min(rect.left, viewportWidth - width - 12))
    const top = placement === 'bottom' ? rect.bottom + 6 : rect.top - 6

    setMenuPos({ top, left, width, placement })
  }, [options.length])

  useLayoutEffect(() => {
    if (!open) return
    updateMenuPosition()
  }, [open, updateMenuPosition])

  useEffect(() => {
    if (!open) return
    const onResizeOrScroll = () => updateMenuPosition()
    window.addEventListener('resize', onResizeOrScroll, { passive: true })
    window.addEventListener('scroll', onResizeOrScroll, { passive: true, capture: true })
    return () => {
      window.removeEventListener('resize', onResizeOrScroll)
      window.removeEventListener('scroll', onResizeOrScroll, true)
    }
  }, [open, updateMenuPosition])

  useEffect(() => {
    if (!open) return
    const onPointerDown = (e: MouseEvent | TouchEvent) => {
      const target = e.target as Node | null
      if (!target) return
      if (triggerRef.current?.contains(target)) return
      if (menuRef.current?.contains(target)) return
      setOpen(false)
    }
    document.addEventListener('mousedown', onPointerDown)
    document.addEventListener('touchstart', onPointerDown, { passive: true })
    return () => {
      document.removeEventListener('mousedown', onPointerDown)
      document.removeEventListener('touchstart', onPointerDown)
    }
  }, [open])

  useEffect(() => {
    if (!open) return
    const selectedIdx = options.findIndex((opt) => opt.value === currentValue && !opt.disabled)
    setHighlightedIdx(selectedIdx >= 0 ? selectedIdx : options.findIndex((opt) => !opt.disabled))
  }, [open, options, currentValue])

  useEffect(() => {
    if (!open || highlightedIdx < 0 || !menuRef.current) return
    const activeEl = menuRef.current.querySelector<HTMLElement>(
      `[data-option-index="${highlightedIdx}"]`,
    )
    activeEl?.scrollIntoView({ block: 'nearest' })
  }, [open, highlightedIdx])

  const commitValue = useCallback(
    (nextValue: string) => {
      if (!isControlled) {
        setInternalValue(nextValue)
      }
      setOpen(false)
      triggerRef.current?.focus()
      if (onChange && nextValue !== currentValue) {
        const syntheticTarget = {
          value: nextValue,
          name: name ?? '',
          id: id ?? '',
        } as HTMLSelectElement
        const syntheticEvent = {
          target: syntheticTarget,
          currentTarget: syntheticTarget,
          preventDefault: () => {},
          stopPropagation: () => {},
        } as ChangeEvent<HTMLSelectElement>
        onChange(syntheticEvent)
      }
    },
    [currentValue, id, isControlled, name, onChange],
  )

  const moveHighlight = useCallback(
    (direction: 1 | -1) => {
      if (options.length === 0) return
      let next = highlightedIdx
      for (let i = 0; i < options.length; i += 1) {
        next = (next + direction + options.length) % options.length
        if (!options[next]?.disabled) {
          setHighlightedIdx(next)
          return
        }
      }
    },
    [highlightedIdx, options],
  )

  const handleKeyDown = (e: KeyboardEvent<HTMLButtonElement>) => {
    if (disabled) return
    if (e.key === 'Escape') {
      if (open) {
        e.preventDefault()
        setOpen(false)
      }
      return
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      if (!open) {
        setOpen(true)
      } else {
        moveHighlight(1)
      }
      return
    }
    if (e.key === 'ArrowUp') {
      e.preventDefault()
      if (!open) {
        setOpen(true)
      } else {
        moveHighlight(-1)
      }
      return
    }
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      if (!open) {
        setOpen(true)
      } else if (highlightedIdx >= 0 && options[highlightedIdx] && !options[highlightedIdx].disabled) {
        commitValue(options[highlightedIdx].value)
      }
    }
  }

  let lastRenderedGroup: string | undefined

  return (
    <div className="relative w-full">
      <button
        ref={triggerRef}
        id={id}
        type="button"
        role="combobox"
        aria-expanded={open}
        aria-haspopup="listbox"
        aria-controls={open ? listboxId : undefined}
        aria-label={ariaLabel}
        aria-labelledby={ariaLabelledBy}
        title={title ?? selectedOption?.label}
        disabled={disabled}
        onClick={() => {
          if (disabled) return
          setOpen((prev) => !prev)
        }}
        onKeyDown={handleKeyDown}
        className={cn(
          'gp-select-trigger flex h-11 w-full items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-left text-sm text-slate-900',
          'shadow-xs transition-all duration-150 cursor-pointer',
          'hover:border-slate-300 focus:border-blue-600 focus:outline-none focus:ring-4 focus:ring-blue-100',
          'active:scale-[0.995] motion-reduce:active:scale-100',
          'disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-500',
          open && 'border-blue-600 ring-4 ring-blue-100',
          className,
        )}
      >
        <span className={cn('min-w-0 flex-1 truncate', !selectedOption?.label && 'text-slate-400')}>
          {selectedOption?.label ?? 'Selecione...'}
        </span>
        <ChevronDown
          className={cn(
            'h-4 w-4 shrink-0 text-slate-400 transition-transform duration-200 motion-reduce:transition-none',
            open && 'rotate-180 text-blue-600',
          )}
          aria-hidden="true"
        />
      </button>

      {(name || required) && (
        <input
          type="text"
          tabIndex={-1}
          aria-hidden="true"
          name={name}
          required={required}
          value={currentValue}
          onChange={() => {}}
          className="pointer-events-none absolute bottom-0 left-1/2 h-0 w-0 opacity-0"
        />
      )}

      {open &&
        menuPos &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={menuRef}
            id={listboxId}
            role="listbox"
            style={{
              position: 'fixed',
              left: `${menuPos.left}px`,
              width: `${menuPos.width}px`,
              top: menuPos.placement === 'bottom' ? `${menuPos.top}px` : undefined,
              bottom:
                menuPos.placement === 'top'
                  ? `${window.innerHeight - menuPos.top}px`
                  : undefined,
              transformOrigin: menuPos.placement === 'bottom' ? 'top center' : 'bottom center',
            }}
            className={cn(
              'gp-select-menu gp-pop-in z-[130] max-h-64 overflow-y-auto rounded-2xl border border-slate-200/90 bg-white p-1.5 shadow-xl shadow-slate-900/10',
            )}
          >
            {options.length === 0 ? (
              <div className="px-3 py-2.5 text-sm text-slate-400">Nenhuma opção disponível</div>
            ) : (
              options.map((opt, idx) => {
                const isSelected = opt.value === currentValue
                const isHighlighted = idx === highlightedIdx
                const showGroupHeader = opt.group && opt.group !== lastRenderedGroup
                if (opt.group) lastRenderedGroup = opt.group

                return (
                  <Fragment key={`${opt.value}-${idx}`}>
                    {showGroupHeader && (
                      <div className="px-3 pt-2 pb-1 text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                        {opt.group}
                      </div>
                    )}
                    <button
                      type="button"
                      role="option"
                      aria-selected={isSelected}
                      data-option-index={idx}
                      data-selected={isSelected ? 'true' : 'false'}
                      data-highlighted={isHighlighted ? 'true' : 'false'}
                      disabled={opt.disabled}
                      onMouseEnter={() => {
                        if (!opt.disabled) setHighlightedIdx(idx)
                      }}
                      onClick={() => {
                        if (!opt.disabled) commitValue(opt.value)
                      }}
                      className={cn(
                        'gp-select-option flex min-h-[40px] w-full items-center justify-between gap-2.5 rounded-xl px-3 py-2 text-left text-sm transition-colors duration-150 cursor-pointer',
                        isSelected
                          ? 'bg-blue-50 font-semibold text-blue-800'
                          : isHighlighted
                            ? 'bg-slate-100/90 text-slate-900'
                            : 'text-slate-700 hover:bg-slate-50',
                        opt.disabled && 'cursor-not-allowed opacity-45 hover:bg-transparent',
                      )}
                    >
                      <span className="min-w-0 flex-1 leading-snug break-words">{opt.label}</span>
                      {isSelected && (
                        <Check className="h-4 w-4 shrink-0 text-blue-600" aria-hidden="true" />
                      )}
                    </button>
                  </Fragment>
                )
              })
            )}
          </div>,
          document.body,
        )}
    </div>
  )
}

export function Textarea({ className, ...props }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <textarea
      className={cn(
        'flex min-h-[96px] w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 leading-relaxed',
        'placeholder:text-slate-400 shadow-xs transition-all duration-150',
        'hover:border-slate-300 focus:border-blue-600 focus:outline-none focus:ring-4 focus:ring-blue-100',
        'disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-500',
        className,
      )}
      {...props}
    />
  )
}
