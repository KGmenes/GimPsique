import { useEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent, type ReactNode } from 'react'
import { Link, useLocation } from 'react-router-dom'
import {
  Check,
  History,
  Loader2,
  RotateCcw,
  SendHorizontal,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react'
import { WhatsAppLogo } from '@/components/brand/SocialIcons'
import { useAuth } from '@/contexts/AuthContext'
import { usePrivacy } from '@/contexts/PrivacyContext'
import {
  buildKevinWhatsAppUrl,
  getThamiContextualSuggestions,
  getThamiWelcomeMessage,
  THAMI_MANUAL_DATE,
  THAMI_MANUAL_VERSION,
} from '@/data/thamiManual.mjs'
import {
  cancelarAcaoThami,
  confirmarAcaoThami,
  consultarStatusThami,
  enviarMensagemThami,
  limparConversaThami,
  type ThamiActionLink,
  type ThamiActionLog,
  type ThamiMessage,
  type ThamiPendingAction,
  type ThamiUsoDiario,
} from '@/lib/suporteThami'
import { cn, formatShortDatePtBr, formatTimePtBr } from '@/lib/utils'

const STORAGE_KEY_PREFIX = 'gimpsique:thami-chat-v3:'
const THAMI_AVATAR_URL = '/brand/thami-avatar.png'

function getChatStorageKey(psicologoId: string | null | undefined): string | null {
  return psicologoId ? `${STORAGE_KEY_PREFIX}${psicologoId}` : null
}

interface ThamiSupportChatProps {
  pageTitle: string
}

function createWelcomeMessage(firstName: string | null): ThamiMessage {
  return {
    id: 'thami-welcome',
    role: 'assistant',
    timestamp: new Date().toISOString(),
    text: getThamiWelcomeMessage(firstName),
  }
}

function renderInlineFormatting(line: string): ReactNode[] {
  const tokens = line.split(/(\*\*[^*]+\*\*|`[^`]+`)/g)
  return tokens.map((token, idx) => {
    if (token.startsWith('**') && token.endsWith('**') && token.length > 4) {
      return (
        <strong key={idx} className="font-semibold text-slate-900">
          {token.slice(2, -2)}
        </strong>
      )
    }
    if (token.startsWith('`') && token.endsWith('`') && token.length > 2) {
      return (
        <code
          key={idx}
          className="rounded bg-blue-100/80 px-1.5 py-0.5 font-mono text-[11px] font-medium text-blue-900"
        >
          {token.slice(1, -1)}
        </code>
      )
    }
    return token
  })
}

function FormattedMessageText({ text, isUser }: { text: string; isUser: boolean }) {
  if (isUser) {
    return <p className="whitespace-pre-wrap break-words leading-relaxed">{text}</p>
  }

  const lines = text.split('\n')
  return (
    <div className="space-y-1.5 break-words leading-relaxed">
      {lines.map((rawLine, idx) => {
        const line = rawLine.trim()
        if (!line) return <div key={idx} className="h-1" />
        if (/^-{3,}$/.test(line)) {
          return <hr key={idx} className="my-1.5 border-slate-200/80" />
        }
        if (line.startsWith('> ')) {
          return (
            <blockquote
              key={idx}
              className="rounded-lg border-l-2 border-emerald-400 bg-emerald-50/70 px-2.5 py-1.5 text-[11px] text-slate-800 whitespace-pre-wrap"
            >
              {renderInlineFormatting(line.slice(2))}
            </blockquote>
          )
        }
        if (line.startsWith('### ') || line.startsWith('## ')) {
          const titleText = line.replace(/^#{2,3}\s+/, '')
          return (
            <p key={idx} className="pt-1 font-display text-xs font-bold text-blue-950">
              {renderInlineFormatting(titleText)}
            </p>
          )
        }
        if (line.startsWith('- ') || line.startsWith('* ')) {
          return (
            <div key={idx} className="flex items-start gap-2 pl-0.5">
              <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-blue-600" />
              <span>{renderInlineFormatting(line.replace(/^[-*]\s+/, ''))}</span>
            </div>
          )
        }
        return <p key={idx}>{renderInlineFormatting(line)}</p>
      })}
    </div>
  )
}

function ThamiAvatar({
  size = 'md',
  className,
}: {
  size?: 'sm' | 'md' | 'lg' | 'xl'
  className?: string
}) {
  const sizeClass =
    size === 'sm'
      ? 'h-9 w-9'
      : size === 'lg'
        ? 'h-12 w-12'
        : size === 'xl'
          ? 'h-14 w-14'
          : 'h-10 w-10'

  return (
    <div
      className={cn(
        'relative shrink-0 overflow-hidden rounded-full bg-sky-100 ring-2 ring-white shadow-sm',
        sizeClass,
        className,
      )}
    >
      <img
        src={THAMI_AVATAR_URL}
        alt="Thami — Suporte GimPsique"
        width={512}
        height={512}
        decoding="async"
        className="h-full w-full object-cover object-center"
      />
    </div>
  )
}

export function ThamiSupportChat({ pageTitle }: ThamiSupportChatProps) {
  const location = useLocation()
  const { psicologo, user } = useAuth()
  const { privacyMode } = usePrivacy()

  const firstName = useMemo(() => {
    const raw = (psicologo?.nome || user?.name || '').trim()
    return raw ? raw.split(/\s+/)[0] : null
  }, [psicologo?.nome, user?.name])

  const [isOpen, setIsOpen] = useState(false)
  const [showLogPanel, setShowLogPanel] = useState(false)
  const [avatarZoomOpen, setAvatarZoomOpen] = useState(false)
  const [input, setInput] = useState('')
  const [sending, setSending] = useState(false)
  const [actionBusy, setActionBusy] = useState(false)
  const [usoDiario, setUsoDiario] = useState<ThamiUsoDiario | null>(null)
  const [pendingAction, setPendingAction] = useState<ThamiPendingAction | null>(null)
  const [recentActions, setRecentActions] = useState<ThamiActionLog[]>([])
  const [manualVersion, setManualVersion] = useState<string>(THAMI_MANUAL_VERSION)
  const [manualDate, setManualDate] = useState<string>(THAMI_MANUAL_DATE)
  const storageKey = useMemo(() => getChatStorageKey(psicologo?.id), [psicologo?.id])
  const [messages, setMessages] = useState<ThamiMessage[]>(() => [createWelcomeMessage(firstName)])

  const scrollEndRef = useRef<HTMLDivElement | null>(null)
  const inputRef = useRef<HTMLTextAreaElement | null>(null)
  const sendingRef = useRef(false)

  useEffect(() => {
    sendingRef.current = sending || actionBusy
  }, [sending, actionBusy])

  // Carrega cache local específico da conta logada (nunca mistura contas!)
  useEffect(() => {
    if (!storageKey) {
      setMessages([createWelcomeMessage(firstName)])
      return
    }
    try {
      const saved = window.sessionStorage.getItem(storageKey)
      if (saved) {
        const parsed = JSON.parse(saved) as unknown
        if (Array.isArray(parsed) && parsed.length > 0) {
          setMessages(parsed as ThamiMessage[])
          return
        }
      }
    } catch {
      // ignore storage errors
    }
    setMessages([createWelcomeMessage(firstName)])
  }, [storageKey, firstName])

  useEffect(() => {
    if (!firstName) return
    setMessages((prev) => {
      if (prev.length === 1 && prev[0]?.id === 'thami-welcome') {
        return [createWelcomeMessage(firstName)]
      }
      return prev
    })
  }, [firstName])

  useEffect(() => {
    if (!storageKey) return
    try {
      window.sessionStorage.setItem(storageKey, JSON.stringify(messages.slice(-30)))
    } catch {
      // ignore storage errors
    }
  }, [messages, storageKey])

  // Hidrata do banco (por psicólogo) ao montar e ao reabrir o chat para garantir respostas idênticas
  useEffect(() => {
    if (!psicologo?.id) return
    let active = true
    void consultarStatusThami()
      .then((res) => {
        if (!active || !res.ok) return
        if (res.usoDiario) setUsoDiario(res.usoDiario)
        setPendingAction(res.pendingAction ?? null)
        if (res.recentActions) setRecentActions(res.recentActions)
        if (res.manualVersion) setManualVersion(res.manualVersion)
        if (res.manualDate) setManualDate(res.manualDate)
        if (!sendingRef.current && Array.isArray(res.recentMessages)) {
          if (res.recentMessages.length > 0) {
            setMessages([createWelcomeMessage(firstName), ...res.recentMessages])
          } else {
            setMessages([createWelcomeMessage(firstName)])
          }
        }
      })
      .catch(() => {
        // não bloqueia abertura do chat
      })
    return () => {
      active = false
    }
  }, [isOpen, psicologo?.id, firstName])

  useEffect(() => {
    if (!avatarZoomOpen) return
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key === 'Escape') setAvatarZoomOpen(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [avatarZoomOpen])

  useEffect(() => {
    if (!isOpen || showLogPanel) return
    scrollEndRef.current?.scrollIntoView({ behavior: 'smooth' })
    const timer = window.setTimeout(() => {
      inputRef.current?.focus()
    }, 80)
    return () => window.clearTimeout(timer)
  }, [isOpen, messages, sending, pendingAction, showLogPanel])

  const suggestions = useMemo(
    () => getThamiContextualSuggestions(location.pathname),
    [location.pathname],
  )

  async function sendQuestion(rawText: string) {
    const text = rawText.trim()
    if (!text || sending || actionBusy) return

    setShowLogPanel(false)
    const userMessage: ThamiMessage = {
      id: `user-${Date.now()}`,
      role: 'user',
      text,
      timestamp: new Date().toISOString(),
    }

    const historyForApi = messages
      .filter((m) => m.id !== 'thami-welcome' && !m.isOfflineError)
      .map(({ role, text: msgText }) => ({ role, text: msgText }))

    setMessages((prev) => [...prev, userMessage])
    setInput('')
    setSending(true)

    try {
      const res = await enviarMensagemThami({
        mensagem: text,
        historico: historyForApi,
        contextoTela: {
          rota_atual: location.pathname,
          pagina_titulo: pageTitle,
          primeiro_nome: firstName,
          abordagem: psicologo?.abordagem ?? null,
          tem_crp: Boolean(psicologo?.crp?.trim()),
          modo_privacidade_ativo: privacyMode,
        },
      })

      if (res.usoDiario) setUsoDiario(res.usoDiario)
      if (res.recentActions) setRecentActions(res.recentActions)
      if (res.manualVersion) setManualVersion(res.manualVersion)
      if (res.manualDate) setManualDate(res.manualDate)
      if ('pendingAction' in res) setPendingAction(res.pendingAction ?? null)

      if (!res.ok) {
        setMessages((prev) => [
          ...prev,
          {
            id: `thami-err-${Date.now()}`,
            role: 'assistant',
            text:
              res.error ||
              'Estou fora do ar um pouquinho agora. Tente novamente em instantes ou chame o Kevin no WhatsApp.',
            timestamp: new Date().toISOString(),
            isOfflineError: true,
            whatsappSupportUrl: res.whatsappUrl || buildKevinWhatsAppUrl(),
          },
        ])
        return
      }

      if (res.reply) {
        setMessages((prev) => [
          ...prev,
          {
            id: `thami-${Date.now()}`,
            role: 'assistant',
            text: res.reply!,
            timestamp: new Date().toISOString(),
            links: res.links,
          },
        ])
      }
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          id: `thami-err-${Date.now()}`,
          role: 'assistant',
          text:
            err instanceof Error
              ? err.message
              : 'Estou fora do ar um pouquinho agora. Tente novamente em instantes ou chame o Kevin no WhatsApp.',
          timestamp: new Date().toISOString(),
          isOfflineError: true,
          whatsappSupportUrl: buildKevinWhatsAppUrl(),
        },
      ])
    } finally {
      setSending(false)
    }
  }

  async function handleConfirmPending() {
    if (!pendingAction || actionBusy) return
    setActionBusy(true)
    try {
      const res = await confirmarAcaoThami(pendingAction.id)
      if (res.usoDiario) setUsoDiario(res.usoDiario)
      if (res.recentActions) setRecentActions(res.recentActions)
      setPendingAction(null)
      setMessages((prev) => [
        ...prev,
        {
          id: `thami-act-${Date.now()}`,
          role: 'assistant',
          text: res.reply || (res.ok ? 'Ação confirmada!' : 'Não consegui concluir essa ação.'),
          timestamp: new Date().toISOString(),
          isOfflineError: !res.ok,
        },
      ])
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          id: `thami-act-err-${Date.now()}`,
          role: 'assistant',
          text:
            err instanceof Error
              ? err.message
              : 'Não consegui concluir essa ação agora. Nada foi alterado.',
          timestamp: new Date().toISOString(),
          isOfflineError: true,
        },
      ])
    } finally {
      setActionBusy(false)
    }
  }

  async function handleCancelPending() {
    if (!pendingAction || actionBusy) return
    setActionBusy(true)
    try {
      const res = await cancelarAcaoThami(pendingAction.id)
      if (res.usoDiario) setUsoDiario(res.usoDiario)
      if (res.recentActions) setRecentActions(res.recentActions)
      setPendingAction(null)
      setMessages((prev) => [
        ...prev,
        {
          id: `thami-cancel-${Date.now()}`,
          role: 'assistant',
          text: res.reply || 'Cancelei essa ação e nada foi gravado.',
          timestamp: new Date().toISOString(),
        },
      ])
    } finally {
      setActionBusy(false)
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    void sendQuestion(input)
  }

  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault()
      void sendQuestion(input)
    }
  }

  function handleResetConversation() {
    setShowLogPanel(false)
    const fresh = [createWelcomeMessage(firstName)]
    setMessages(fresh)
    try {
      if (storageKey) window.sessionStorage.removeItem(storageKey)
    } catch {
      // ignore
    }
    void limparConversaThami().catch(() => {
      // ignora erro de rede ao limpar conversa
    })
  }

  const limitReached = Boolean(usoDiario && usoDiario.limite > 0 && usoDiario.usadas >= usoDiario.limite)

  return (
    <>
      <div className="fixed bottom-[max(0.75rem,env(safe-area-inset-bottom))] right-3 sm:bottom-4 sm:right-5 z-30 flex flex-col items-end">
        {isOpen && (
          <section
            aria-label="Chat de suporte com a Thami"
            className="mb-2.5 flex h-[min(560px,calc(100dvh-6rem))] w-[min(400px,calc(100vw-1.5rem))] flex-col overflow-hidden rounded-3xl border border-blue-200/80 bg-white shadow-2xl shadow-blue-950/20"
          >
            {/* Cabeçalho */}
            <div className="flex items-center justify-between gap-2 bg-gradient-to-r from-blue-950 via-blue-800 to-blue-700 px-4 py-3 text-white">
              <div className="flex items-center gap-3 min-w-0">
                <button
                  type="button"
                  onClick={() => setAvatarZoomOpen(true)}
                  title="Ver foto da Thami ampliada"
                  aria-label="Ver foto da Thami ampliada"
                  className="relative rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white cursor-zoom-in shrink-0"
                >
                  <ThamiAvatar size="lg" className="ring-2 ring-white/80" />
                  <span
                    className="absolute bottom-0 right-0 h-3 w-3 rounded-full border-2 border-blue-900 bg-emerald-400"
                    title="Online"
                  />
                </button>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <h2 className="font-display text-sm font-bold leading-tight">Thami</h2>
                    <span className="inline-flex items-center gap-1 rounded-full bg-white/15 px-2 py-0.5 text-[10px] font-semibold text-blue-50">
                      <Sparkles className="h-2.5 w-2.5" />
                      Suporte
                    </span>
                  </div>
                  <p className="truncate text-[10.5px] text-blue-100/90">
                    Manual v{manualVersion} • {manualDate}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-0.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setShowLogPanel((prev) => !prev)}
                  title="Ver registro de ações da Thami"
                  aria-label="Ver registro de ações da Thami"
                  className={cn(
                    'rounded-xl p-1.5 transition-colors cursor-pointer',
                    showLogPanel
                      ? 'bg-white/25 text-white'
                      : 'text-blue-100 hover:bg-white/15 hover:text-white',
                  )}
                >
                  <History className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={handleResetConversation}
                  title="Iniciar nova conversa"
                  aria-label="Iniciar nova conversa"
                  className="rounded-xl p-1.5 text-blue-100 hover:bg-white/15 hover:text-white transition-colors cursor-pointer"
                >
                  <RotateCcw className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setIsOpen(false)}
                  title="Minimizar chat"
                  aria-label="Minimizar chat"
                  className="rounded-xl p-1.5 text-blue-100 hover:bg-white/15 hover:text-white transition-colors cursor-pointer"
                >
                  <X className="h-4.5 w-4.5" />
                </button>
              </div>
            </div>

            {/* Barra de uso diário + aviso gentil perto do limite */}
            {usoDiario && (
              <div
                className={cn(
                  'flex items-center justify-between gap-2 border-b px-4 py-1.5 text-[11px]',
                  limitReached
                    ? 'border-rose-200 bg-rose-50 text-rose-800'
                    : usoDiario.avisoPertoDoLimite
                      ? 'border-amber-200 bg-amber-50 text-amber-900'
                      : 'border-slate-100 bg-slate-50/90 text-slate-600',
                )}
              >
                <span>
                  {limitReached
                    ? `Limite de hoje atingido (${usoDiario.usadas}/${usoDiario.limite}). Zera amanhã!`
                    : usoDiario.avisoPertoDoLimite
                      ? `Perto do limite de hoje: restam ${usoDiario.restantes} de ${usoDiario.limite} mensagens.`
                      : `Uso de hoje: ${usoDiario.usadas} de ${usoDiario.limite} mensagens`}
                </span>
                {usoDiario.restantes <= 3 && (
                  <a
                    href={buildKevinWhatsAppUrl()}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="shrink-0 font-semibold text-emerald-700 hover:underline"
                  >
                    Suporte
                  </a>
                )}
              </div>
            )}

            {showLogPanel ? (
              <div className="flex-1 overflow-y-auto bg-slate-50/70 p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <p className="font-display text-xs font-bold text-slate-900">
                    Registro de ações da Thami
                  </p>
                  <button
                    type="button"
                    onClick={() => setShowLogPanel(false)}
                    className="text-xs font-semibold text-blue-700 hover:underline cursor-pointer"
                  >
                    Voltar ao chat
                  </button>
                </div>
                {recentActions.length === 0 ? (
                  <p className="rounded-2xl border border-dashed border-slate-200 bg-white p-4 text-center text-xs text-slate-500">
                    Nenhuma gravação feita pela Thami ainda. Tudo que você confirmar aqui aparece
                    com data e hora.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {recentActions.map((item) => (
                      <div
                        key={item.id}
                        className="rounded-xl border border-slate-200 bg-white p-3 text-xs space-y-0.5"
                      >
                        <p className="text-slate-800 leading-snug">{item.resumo}</p>
                        <p className="text-[10.5px] text-slate-500">
                          {formatShortDatePtBr(item.createdAt)} às {formatTimePtBr(item.createdAt)}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <div className="flex-1 overflow-y-auto bg-slate-50/70 px-4 py-4 space-y-3.5">
                {messages.map((msg) => {
                  const isUser = msg.role === 'user'
                  return (
                    <div
                      key={msg.id}
                      className={cn(
                        'flex items-end gap-2',
                        isUser ? 'justify-end' : 'justify-start',
                      )}
                    >
                      {!isUser && <ThamiAvatar size="sm" className="mb-0.5 ring-blue-100" />}
                      <div
                        className={cn(
                          'max-w-[84%] rounded-2xl px-3.5 py-2.5 text-xs shadow-2xs space-y-2',
                          isUser
                            ? 'rounded-br-md bg-blue-700 text-white'
                            : msg.isOfflineError
                              ? 'rounded-bl-md border border-amber-200 bg-amber-50 text-amber-950'
                              : 'rounded-bl-md border border-slate-200/80 bg-white text-slate-700',
                        )}
                      >
                        <FormattedMessageText text={msg.text} isUser={isUser} />

                        {msg.links && msg.links.length > 0 && (
                          <div className="flex flex-wrap gap-1.5 pt-1">
                            {msg.links.map((lk: ThamiActionLink) =>
                              lk.kind === 'whatsapp' ? (
                                <a
                                  key={lk.href}
                                  href={lk.href}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#25D366] px-3 py-1.5 text-[11px] font-bold text-white hover:bg-[#1ebe5d] transition-colors"
                                >
                                  <WhatsAppLogo className="h-3.5 w-3.5 text-white" />
                                  <span>{lk.label}</span>
                                </a>
                              ) : (
                                <Link
                                  key={lk.href}
                                  to={lk.href}
                                  onClick={() => setIsOpen(false)}
                                  className="inline-flex items-center gap-1 rounded-xl border border-blue-200 bg-blue-50 px-3 py-1.5 text-[11px] font-semibold text-blue-800 hover:bg-blue-100 transition-colors"
                                >
                                  {lk.label}
                                </Link>
                              ),
                            )}
                          </div>
                        )}

                        {msg.isOfflineError && msg.whatsappSupportUrl && (
                          <a
                            href={msg.whatsappSupportUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 rounded-xl bg-[#25D366] px-3 py-1.5 text-[11px] font-bold text-white hover:bg-[#1ebe5d] transition-colors"
                          >
                            <WhatsAppLogo className="h-3.5 w-3.5 text-white" />
                            <span>Chamar Kevin no WhatsApp</span>
                          </a>
                        )}
                      </div>
                    </div>
                  )
                })}

                {/* Card de confirmação obrigatória antes de gravar qualquer ação */}
                {pendingAction && (
                  <div className="rounded-2xl border border-blue-300 bg-blue-50/90 p-3.5 space-y-2.5 text-xs">
                    <p className="font-bold text-blue-950">Confirmar antes de gravar:</p>
                    <p className="text-slate-700 leading-snug">{pendingAction.resumoConfirmacao}</p>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={actionBusy}
                        onClick={() => void handleConfirmPending()}
                        className="inline-flex items-center gap-1 rounded-xl bg-blue-700 px-3 py-1.5 font-bold text-white hover:bg-blue-800 disabled:opacity-50 cursor-pointer"
                      >
                        {actionBusy ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Check className="h-3.5 w-3.5" />
                        )}
                        Sim, confirmar
                      </button>
                      <button
                        type="button"
                        disabled={actionBusy}
                        onClick={() => void handleCancelPending()}
                        className="inline-flex items-center gap-1 rounded-xl border border-slate-300 bg-white px-3 py-1.5 font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50 cursor-pointer"
                      >
                        Cancelar
                      </button>
                    </div>
                  </div>
                )}

                {sending && (
                  <div className="flex items-end gap-2">
                    <ThamiAvatar size="sm" className="mb-0.5 ring-blue-100" />
                    <div className="inline-flex items-center gap-2 rounded-2xl rounded-bl-md border border-slate-200/80 bg-white px-3.5 py-2.5 text-xs text-slate-500">
                      <Loader2 className="h-3.5 w-3.5 animate-spin text-blue-600" />
                      <span>Thami está verificando...</span>
                    </div>
                  </div>
                )}

                {!sending && messages.length <= 3 && !pendingAction && (
                  <div className="pt-1 space-y-1.5">
                    <p className="text-[11px] font-semibold text-slate-400">
                      Atalhos rápidos em {pageTitle}:
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {suggestions.map((suggestion) => (
                        <button
                          key={suggestion}
                          type="button"
                          disabled={limitReached}
                          onClick={() => void sendQuestion(suggestion)}
                          className="rounded-full border border-blue-200/90 bg-white px-3 py-1.5 text-left text-[11px] font-medium text-blue-800 transition-colors hover:border-blue-400 hover:bg-blue-50 disabled:opacity-50 cursor-pointer"
                        >
                          {suggestion}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <div ref={scrollEndRef} />
              </div>
            )}

            {/* Rodapé de entrada */}
            <form onSubmit={handleSubmit} className="border-t border-slate-200/80 bg-white p-3">
              <div className="flex items-end gap-2 rounded-2xl border border-slate-200 bg-slate-50/70 px-3 py-2 focus-within:border-blue-500 focus-within:bg-white focus-within:ring-2 focus-within:ring-blue-100 transition-all">
                <textarea
                  ref={inputRef}
                  rows={1}
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={handleKeyDown}
                  disabled={sending || actionBusy || limitReached}
                  placeholder={
                    limitReached
                      ? 'Limite diário atingido — volta amanhã!'
                      : 'Pergunte ou peça um resumo para a Thami...'
                  }
                  className="max-h-24 flex-1 resize-none bg-transparent text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none disabled:opacity-60"
                />
                <button
                  type="submit"
                  disabled={sending || actionBusy || limitReached || !input.trim()}
                  aria-label="Enviar mensagem para a Thami"
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-blue-700 text-white transition-all hover:bg-blue-800 disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
                >
                  <SendHorizontal className="h-4 w-4" />
                </button>
              </div>
              <p className="mt-1.5 flex items-center gap-1 px-1 text-[10px] text-slate-400">
                <ShieldCheck className="h-3 w-3 shrink-0 text-blue-500" />
                <span>Nunca informe senha, cartão, código 2FA ou gov.br aqui.</span>
              </p>
            </form>
          </section>
        )}

        {/* Botão flutuante compacto no canto inferior direito */}
        <div
          data-tour="thami-launcher"
          className={cn(
            'flex items-center gap-1.5 sm:gap-2 rounded-full border p-1 pr-3 sm:p-1.5 sm:pr-4 shadow-md transition-all duration-200',
            isOpen
              ? 'border-blue-300 bg-blue-900 text-white shadow-blue-900/25'
              : 'border-blue-200/90 bg-white/95 backdrop-blur-xs text-slate-800 shadow-blue-900/12 hover:border-blue-400 hover:shadow-lg',
          )}
        >
          <button
            type="button"
            onClick={() => setAvatarZoomOpen(true)}
            title="Ampliar foto da Thami"
            aria-label="Ampliar foto da Thami"
            className="relative shrink-0 rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 cursor-zoom-in"
          >
            <ThamiAvatar
              size="md"
              className={cn(
                'h-9 w-9 sm:h-11 sm:w-11 transition-transform hover:scale-105',
                isOpen ? 'ring-white/90' : 'ring-blue-100',
              )}
            />
            <span className="absolute bottom-0 right-0 flex h-2.5 w-2.5 sm:h-3 sm:w-3">
              <span className="relative inline-flex h-2.5 w-2.5 sm:h-3 sm:w-3 rounded-full border-2 border-white bg-emerald-500" />
            </span>
          </button>

          <button
            type="button"
            onClick={() => setIsOpen((prev) => !prev)}
            aria-expanded={isOpen}
            aria-label={isOpen ? 'Fechar suporte com a Thami' : 'Falar com a Thami'}
            className="text-left cursor-pointer focus-visible:outline-none focus-visible:underline py-0.5"
          >
            <p
              className={cn(
                'font-display text-xs font-bold leading-tight whitespace-nowrap',
                isOpen ? 'text-white' : 'text-blue-950',
              )}
            >
              {isOpen ? (
                'Fechar Thami'
              ) : (
                <>
                  <span className="sm:hidden">Thami</span>
                  <span className="hidden sm:inline">Falar com a Thami</span>
                </>
              )}
            </p>
            <p
              className={cn(
                'hidden sm:block text-[10px] leading-tight mt-0.5',
                isOpen ? 'text-blue-100' : 'text-slate-500',
              )}
            >
              {isOpen ? 'Suporte GimPsique' : 'Dúvidas, resumos e ações'}
            </p>
          </button>
        </div>
      </div>

      {/* Lightbox da foto original da Thami */}
      {avatarZoomOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Foto ampliada da Thami"
          onClick={() => setAvatarZoomOpen(false)}
          className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-xs"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative flex max-w-md flex-col items-center gap-3 rounded-3xl bg-white p-4 sm:p-5 shadow-2xl"
          >
            <button
              type="button"
              onClick={() => setAvatarZoomOpen(false)}
              aria-label="Fechar foto ampliada"
              className="absolute right-3 top-3 flex h-9 w-9 items-center justify-center rounded-full bg-slate-900/75 text-white hover:bg-slate-900 transition-colors cursor-pointer"
            >
              <X className="h-5 w-5" />
            </button>
            <img
              src={THAMI_AVATAR_URL}
              alt="Thami — Assistente de Suporte do GimPsique"
              className="max-h-[70dvh] w-full max-w-[380px] rounded-2xl object-contain bg-sky-50"
            />
            <div className="text-center">
              <p className="font-display text-sm font-bold text-slate-900">Thami</p>
              <p className="text-xs text-slate-500">Assistente de suporte do GimPsique</p>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
