import { useEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent, type ReactNode } from 'react'
import { Link, useLocation } from 'react-router-dom'
import {
  Loader2,
  RotateCcw,
  SendHorizontal,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react'
import { useAuth } from '@/contexts/AuthContext'
import { usePrivacy } from '@/contexts/PrivacyContext'
import { enviarMensagemThami, type ThamiMessage } from '@/lib/suporteThami'
import { cn } from '@/lib/utils'

const STORAGE_KEY = 'gimpsique:thami-chat-v1'
const THAMI_AVATAR_URL = '/brand/thami-avatar.png'

interface ThamiSupportChatProps {
  pageTitle: string
}

function getContextualSuggestions(pathname: string): string[] {
  if (pathname.startsWith('/agenda')) {
    return [
      'Como agendar sessões recorrentes?',
      'Como adicionar link de teleconsulta?',
      'O que significam os status das sessões?',
    ]
  }
  if (pathname.startsWith('/pacientes/novo')) {
    return [
      'Quais campos são mais importantes na anamnese?',
      'Para que serve o Nível de Risco?',
      'Como funciona o Modo Privacidade?',
    ]
  }
  if (pathname.startsWith('/pacientes/')) {
    return [
      'Como gerar um Plano Terapêutico com IA?',
      'Qual a diferença entre Evolução CFP e Anotações Privadas?',
      'Como emitir Declaração ou Recibo em PDF?',
    ]
  }
  if (pathname.startsWith('/pacientes')) {
    return [
      'Como cadastrar um novo paciente?',
      'Como filtrar pacientes por status?',
      'Como funciona o Modo Privacidade?',
    ]
  }
  if (pathname.startsWith('/financeiro')) {
    return [
      'Como lançar despesas do consultório?',
      'Como emitir recibo de pagamento em PDF?',
      'Como marcar uma sessão como paga?',
    ]
  }
  if (pathname.startsWith('/configuracoes')) {
    return [
      'Onde meu CRP e assinatura aparecem?',
      'A abordagem escolhida influencia a IA?',
      'Como definir o valor padrão da sessão?',
    ]
  }
  return [
    'Por onde devo começar no GimPsique?',
    'Como ativar o Modo Privacidade?',
    'Como funciona o Assistente Clínico com IA?',
  ]
}

function createWelcomeMessage(firstName: string | null): ThamiMessage {
  const saudacao = firstName ? `Olá, ${firstName}!` : 'Olá!'
  return {
    id: 'thami-welcome',
    role: 'assistant',
    timestamp: new Date().toISOString(),
    text: `${saudacao} Eu sou a **Thami**, sua assistente de suporte aqui no **GimPsique**.\n\nSe ficar com qualquer dúvida sobre agenda, prontuário CFP, PDFs, financeiro ou Assistente IA, pode falar comigo — vou te guiar com calma passo a passo!`,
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
  const [avatarZoomOpen, setAvatarZoomOpen] = useState(false)
  const [input, setInput] = useState('')
  const [sending, setSending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [messages, setMessages] = useState<ThamiMessage[]>(() => {
    try {
      const saved = window.sessionStorage.getItem(STORAGE_KEY)
      if (saved) {
        const parsed = JSON.parse(saved) as unknown
        if (Array.isArray(parsed) && parsed.length > 0) {
          return parsed as ThamiMessage[]
        }
      }
    } catch {
      // ignore storage errors
    }
    return [createWelcomeMessage(firstName)]
  })

  const scrollEndRef = useRef<HTMLDivElement | null>(null)
  const inputRef = useRef<HTMLTextAreaElement | null>(null)

  // Atualiza saudação inicial se o perfil carregar depois do mount e o usuário ainda não enviou nada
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
    try {
      window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(messages.slice(-24)))
    } catch {
      // ignore storage errors
    }
  }, [messages])

  useEffect(() => {
    if (!avatarZoomOpen) return
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key === 'Escape') setAvatarZoomOpen(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [avatarZoomOpen])

  useEffect(() => {
    if (!isOpen) return
    scrollEndRef.current?.scrollIntoView({ behavior: 'smooth' })
    const timer = window.setTimeout(() => {
      inputRef.current?.focus()
    }, 80)
    return () => window.clearTimeout(timer)
  }, [isOpen, messages, sending])

  const suggestions = useMemo(
    () => getContextualSuggestions(location.pathname),
    [location.pathname],
  )

  async function sendQuestion(rawText: string) {
    const text = rawText.trim()
    if (!text || sending) return

    setError(null)
    const userMessage: ThamiMessage = {
      id: `user-${Date.now()}`,
      role: 'user',
      text,
      timestamp: new Date().toISOString(),
    }

    const historyForApi = messages
      .filter((m) => m.id !== 'thami-welcome')
      .map(({ role, text: msgText }) => ({ role, text: msgText }))

    setMessages((prev) => [...prev, userMessage])
    setInput('')
    setSending(true)

    try {
      const reply = await enviarMensagemThami({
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

      const assistantMessage: ThamiMessage = {
        id: `thami-${Date.now()}`,
        role: 'assistant',
        text: reply,
        timestamp: new Date().toISOString(),
      }
      setMessages((prev) => [...prev, assistantMessage])
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Ops! Não consegui responder agora. Tente novamente em instantes.',
      )
    } finally {
      setSending(false)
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
    setError(null)
    const fresh = [createWelcomeMessage(firstName)]
    setMessages(fresh)
    try {
      window.sessionStorage.removeItem(STORAGE_KEY)
    } catch {
      // ignore
    }
  }

  return (
    <>
      <div className="fixed bottom-[max(0.75rem,env(safe-area-inset-bottom))] right-3 sm:bottom-4 sm:right-5 z-30 flex flex-col items-end">
        {/* Janela do Chat da Thami */}
        {isOpen && (
          <section
            aria-label="Chat de suporte com a Thami"
            className="mb-2.5 flex h-[min(540px,calc(100dvh-6rem))] w-[min(390px,calc(100vw-1.5rem))] flex-col overflow-hidden rounded-3xl border border-blue-200/80 bg-white shadow-2xl shadow-blue-950/20"
          >
            {/* Cabeçalho */}
            <div className="flex items-center justify-between gap-3 bg-gradient-to-r from-blue-950 via-blue-800 to-blue-700 px-4 py-3.5 text-white">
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
                    Suporte IA
                  </span>
                </div>
                <p className="truncate text-[11px] text-blue-100/90">
                  Guia do GimPsique • Sempre por aqui
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1 shrink-0">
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

          {/* Lembrete gentil se CRP não estiver preenchido */}
          {psicologo && !psicologo.crp?.trim() && (
            <div className="flex items-center justify-between gap-2 border-b border-blue-100 bg-blue-50/80 px-4 py-2 text-[11px] text-blue-900">
              <span>
                <strong>Lembrete da Thami:</strong> cadastre seu CRP para sair nos PDFs.
              </span>
              <Link
                to="/configuracoes"
                onClick={() => setIsOpen(false)}
                className="shrink-0 font-semibold text-blue-700 underline hover:text-blue-900"
              >
                Configurar
              </Link>
            </div>
          )}

          {/* Lista de mensagens */}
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
                      'max-w-[82%] rounded-2xl px-3.5 py-2.5 text-xs shadow-2xs',
                      isUser
                        ? 'rounded-br-md bg-blue-700 text-white'
                        : 'rounded-bl-md border border-slate-200/80 bg-white text-slate-700',
                    )}
                  >
                    <FormattedMessageText text={msg.text} isUser={isUser} />
                  </div>
                </div>
              )
            })}

            {sending && (
              <div className="flex items-end gap-2">
                <ThamiAvatar size="sm" className="mb-0.5 ring-blue-100" />
                <div className="inline-flex items-center gap-2 rounded-2xl rounded-bl-md border border-slate-200/80 bg-white px-3.5 py-2.5 text-xs text-slate-500">
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-blue-600" />
                  <span>Thami está escrevendo...</span>
                </div>
              </div>
            )}

            {error && (
              <div className="rounded-2xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800">
                {error}
              </div>
            )}

            {/* Sugestões contextuais da tela atual */}
            {!sending && messages.length <= 3 && (
              <div className="pt-1 space-y-1.5">
                <p className="text-[11px] font-semibold text-slate-400">
                  Dúvidas rápidas sobre {pageTitle}:
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {suggestions.map((suggestion) => (
                    <button
                      key={suggestion}
                      type="button"
                      onClick={() => void sendQuestion(suggestion)}
                      className="rounded-full border border-blue-200/90 bg-white px-3 py-1.5 text-left text-[11px] font-medium text-blue-800 transition-colors hover:border-blue-400 hover:bg-blue-50 cursor-pointer"
                    >
                      {suggestion}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div ref={scrollEndRef} />
          </div>

          {/* Rodapé de entrada */}
          <form onSubmit={handleSubmit} className="border-t border-slate-200/80 bg-white p-3">
            <div className="flex items-end gap-2 rounded-2xl border border-slate-200 bg-slate-50/70 px-3 py-2 focus-within:border-blue-500 focus-within:bg-white focus-within:ring-2 focus-within:ring-blue-100 transition-all">
              <textarea
                ref={inputRef}
                rows={1}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={handleKeyDown}
                disabled={sending}
                placeholder="Pergunte qualquer coisa para a Thami..."
                className="max-h-24 flex-1 resize-none bg-transparent text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none"
              />
              <button
                type="submit"
                disabled={sending || !input.trim()}
                aria-label="Enviar mensagem para a Thami"
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-blue-700 text-white transition-all hover:bg-blue-800 disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
              >
                <SendHorizontal className="h-4 w-4" />
              </button>
            </div>
            <p className="mt-1.5 flex items-center gap-1 px-1 text-[10px] text-slate-400">
              <ShieldCheck className="h-3 w-3 shrink-0 text-blue-500" />
              <span>Não informe CPF, nome completo ou dados sensíveis de pacientes no suporte.</span>
            </p>
          </form>
        </section>
      )}

        {/* Botão flutuante compacto no canto inferior direito — foto amplia ao tocar sem atrapalhar o chat */}
        <div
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
              {isOpen ? 'Fechar Thami' : (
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
              {isOpen ? 'Suporte GimPsique' : 'Dúvidas e dicas do sistema'}
            </p>
          </button>
        </div>
      </div>

      {/* Lightbox da foto original da Thami em alta qualidade */}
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
