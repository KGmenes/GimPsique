import { useState, type FormEvent } from 'react'
import { CheckCircle2, Loader2, MessageSquarePlus, Send, X } from 'lucide-react'
import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Input, Label, Textarea } from '@/components/ui/input'
import { useAuth } from '@/contexts/AuthContext'
import { getAuthBearerToken, neon } from '@/lib/neon'
import { cn } from '@/lib/utils'
import type { TipoFeedbackUsuario } from '@/types/database'

interface FeedbackModalProps {
  open: boolean
  onClose: () => void
}

const TIPO_OPTIONS: { id: TipoFeedbackUsuario; label: string }[] = [
  { id: 'sugestao', label: 'Sugestão' },
  { id: 'reclamacao', label: 'Reclamação' },
  { id: 'elogio', label: 'Elogio' },
  { id: 'outro', label: 'Outro' },
]

export function FeedbackModal({ open, onClose }: FeedbackModalProps) {
  const { psicologo } = useAuth()
  const [tipo, setTipo] = useState<TipoFeedbackUsuario>('sugestao')
  const [titulo, setTitulo] = useState('')
  const [mensagem, setMensagem] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [sentSuccess, setSentSuccess] = useState(false)

  if (!open) return null

  function handleClose() {
    if (submitting) return
    setError(null)
    setSentSuccess(false)
    onClose()
  }

  function handleResetForNew() {
    setTipo('sugestao')
    setTitulo('')
    setMensagem('')
    setError(null)
    setSentSuccess(false)
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (submitting) return
    setError(null)

    if (!psicologo?.id) {
      setError('Não foi possível identificar sua conta. Recarregue a página e tente novamente.')
      return
    }

    const cleanTitulo = titulo.trim()
    const cleanMensagem = mensagem.trim()

    if (cleanTitulo.length < 3) {
      setError('Informe um título curto com pelo menos 3 caracteres.')
      return
    }
    if (cleanMensagem.length < 5) {
      setError('Escreva sua mensagem com pelo menos 5 caracteres para podermos ajudar.')
      return
    }

    setSubmitting(true)
    try {
      await getAuthBearerToken()
      const { error: insErr } = await neon.from('feedbacks_usuarios').insert({
        psicologo_id: psicologo.id,
        tipo,
        titulo: cleanTitulo.slice(0, 140),
        mensagem: cleanMensagem.slice(0, 2000),
      })

      if (insErr) {
        console.error('[GimPsique Feedback] Falha ao enviar:', insErr.message)
        throw new Error(
          'Não foi possível enviar sua mensagem agora. Verifique sua conexão e tente novamente.',
        )
      }

      setTitulo('')
      setMensagem('')
      setSentSuccess(true)
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Não foi possível enviar sua mensagem agora. Tente novamente.',
      )
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="feedback-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[2px]"
      onClick={handleClose}
    >
      <div
        className="w-full max-w-lg overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3 border-b border-slate-100 bg-slate-50/80 px-6 py-4">
          <div className="flex items-center gap-3 min-w-0">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-700 ring-1 ring-blue-100">
              <MessageSquarePlus className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <h2
                id="feedback-modal-title"
                className="font-display text-base sm:text-lg font-bold text-slate-900"
              >
                Sugestões e reclamações
              </h2>
              <p className="text-xs text-slate-500">
                Sua mensagem vai direto para o responsável pelo GimPsique.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleClose}
            disabled={submitting}
            aria-label="Fechar janela"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-200/60 hover:text-slate-700 cursor-pointer"
          >
            <X className="h-4.5 w-4.5" />
          </button>
        </div>

        <div className="p-6">
          {sentSuccess ? (
            <div className="py-4 text-center space-y-4">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
                <CheckCircle2 className="h-7 w-7" />
              </div>
              <div className="space-y-1.5">
                <p className="font-display text-base sm:text-lg font-bold text-slate-900">
                  Recebido! Obrigado por ajudar a melhorar o GimPsique.
                </p>
                <p className="text-xs sm:text-sm text-slate-600 max-w-sm mx-auto">
                  Nossa equipe lê cada mensagem com carinho para evoluir o sistema.
                </p>
              </div>
              <div className="flex flex-wrap justify-center gap-2 pt-2">
                <Button type="button" variant="outline" size="sm" onClick={handleResetForNew}>
                  Enviar outra mensagem
                </Button>
                <Button type="button" size="sm" onClick={handleClose}>
                  Fechar
                </Button>
              </div>
            </div>
          ) : (
            <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
              <div>
                <Label>Tipo de mensagem *</Label>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {TIPO_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      disabled={submitting}
                      onClick={() => setTipo(opt.id)}
                      className={cn(
                        'rounded-xl border px-3 py-2 text-xs font-semibold transition-all cursor-pointer',
                        tipo === opt.id
                          ? 'border-blue-600 bg-blue-700 text-white shadow-xs'
                          : 'border-slate-200 bg-white text-slate-600 hover:border-blue-200 hover:bg-blue-50/50',
                      )}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <Label htmlFor="fb-titulo">Título *</Label>
                <Input
                  id="fb-titulo"
                  placeholder="Ex.: Ideia para a Agenda, dúvida ou algo que não funcionou bem"
                  maxLength={140}
                  value={titulo}
                  onChange={(e) => setTitulo(e.target.value)}
                  disabled={submitting}
                  required
                />
              </div>

              <div>
                <Label htmlFor="fb-mensagem">Mensagem *</Label>
                <Textarea
                  id="fb-mensagem"
                  rows={4}
                  maxLength={2000}
                  placeholder="Conte com suas palavras o que podemos melhorar ou o que você achou..."
                  value={mensagem}
                  onChange={(e) => setMensagem(e.target.value)}
                  disabled={submitting}
                  required
                />
              </div>

              {error && (
                <Alert tone="error" title="Não foi possível enviar">
                  {error}
                </Alert>
              )}

              <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                <Button
                  type="button"
                  variant="outline"
                  disabled={submitting}
                  onClick={handleClose}
                >
                  Cancelar
                </Button>
                <Button type="submit" disabled={submitting}>
                  {submitting ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Enviando...
                    </>
                  ) : (
                    <>
                      <Send className="h-4 w-4" />
                      Enviar
                    </>
                  )}
                </Button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  )
}
