import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import { CheckCircle2, Info, AlertCircle, X } from 'lucide-react'
import { humanizeErrorMessage } from '@/lib/errorMessages'
import { cn } from '@/lib/utils'

export type ToastTone = 'success' | 'info' | 'error'

export interface ToastItem {
  id: number
  message: string
  tone: ToastTone
}

interface ToastContextValue {
  showToast: (message: string, tone?: ToastTone, durationMs?: number) => void
}

const ToastContext = createContext<ToastContextValue>({
  showToast: () => {},
})

const TOAST_EVENT_NAME = 'gimpsique:toast'

/**
 * Permite disparar uma confirmação discreta de qualquer lugar do sistema
 * sem precisar passar callbacks por vários níveis.
 */
export function emitToast(message: string, tone: ToastTone = 'success', durationMs = 3400) {
  if (typeof window === 'undefined') return
  window.dispatchEvent(
    new CustomEvent(TOAST_EVENT_NAME, {
      detail: { message, tone, durationMs },
    }),
  )
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([])

  const dismiss = useCallback((id: number) => {
    setToasts((prev) => prev.filter((item) => item.id !== id))
  }, [])

  const showToast = useCallback(
    (message: string, tone: ToastTone = 'success', durationMs = 3400) => {
      const clean = (tone === 'error' ? humanizeErrorMessage(message) : message).trim()
      if (!clean) return
      const id = Date.now() + Math.floor(Math.random() * 10000)
      setToasts((prev) => [...prev.slice(-2), { id, message: clean, tone }])
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((item) => item.id !== id))
      }, durationMs)
    },
    [],
  )

  useEffect(() => {
    const onCustomToast = (event: Event) => {
      const detail = (event as CustomEvent<{ message?: string; tone?: ToastTone; durationMs?: number }>).detail
      if (!detail?.message) return
      showToast(detail.message, detail.tone ?? 'success', detail.durationMs ?? 3400)
    }
    window.addEventListener(TOAST_EVENT_NAME, onCustomToast)
    return () => window.removeEventListener(TOAST_EVENT_NAME, onCustomToast)
  }, [showToast])

  return (
    <ToastContext.Provider value={{ showToast }}>
      {children}
      {toasts.length > 0 && (
        <div
          aria-live="polite"
          aria-atomic="true"
          className="pointer-events-none fixed inset-x-0 bottom-5 z-[95] flex flex-col items-center gap-2 px-4 sm:items-end sm:right-6 sm:left-auto"
        >
          {toasts.map((item) => (
            <div
              key={item.id}
              role="status"
              className={cn(
                'gp-toast-in pointer-events-auto flex max-w-sm items-center gap-2.5 rounded-2xl border px-4 py-3 text-sm font-medium shadow-lg backdrop-blur-sm',
                item.tone === 'success' &&
                  'border-emerald-200 bg-white/95 text-slate-900 shadow-emerald-900/10',
                item.tone === 'info' &&
                  'border-blue-200 bg-white/95 text-slate-900 shadow-blue-900/10',
                item.tone === 'error' &&
                  'border-rose-200 bg-white/95 text-rose-800 shadow-rose-900/10',
              )}
            >
              {item.tone === 'success' && (
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
              )}
              {item.tone === 'info' && (
                <Info className="h-4 w-4 shrink-0 text-blue-600" aria-hidden="true" />
              )}
              {item.tone === 'error' && (
                <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" aria-hidden="true" />
              )}
              <span className="leading-snug">{item.message}</span>
              <button
                type="button"
                onClick={() => dismiss(item.id)}
                aria-label="Fechar aviso"
                className="ml-1 rounded-lg p-1 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}
    </ToastContext.Provider>
  )
}

export function useToast() {
  return useContext(ToastContext)
}
