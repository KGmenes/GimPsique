import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  ChevronDown,
  ChevronUp,
  Clock,
  CreditCard,
  Loader2,
  Mail,
  Settings,
} from 'lucide-react'
import { WhatsAppLogo } from '@/components/brand/SocialIcons'
import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import {
  Badge,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import {
  buildPendingBillingList,
  dispararCobrancaGentilEmail,
  formatShortDayMonthBr,
  getGentleBillingConfig,
  registrarCobrancaEnviada,
  type PendingBillingItem,
} from '@/lib/cobrancaGentil'
import { maskCurrency, maskPatientName } from '@/lib/privacy'
import { buildWhatsAppUrl, cn, formatShortDatePtBr } from '@/lib/utils'
import type { Paciente, Psicologo, Sessao } from '@/types/database'

interface CobrancaGentilPanelProps {
  sessoes: Sessao[]
  pacientesById: Map<string, Paciente>
  psicologo: Psicologo | null
  privacyMode: boolean
  onUpdated: () => Promise<void> | void
  maxItems?: number
}

export function CobrancaGentilPanel({
  sessoes,
  pacientesById,
  psicologo,
  privacyMode,
  onUpdated,
  maxItems,
}: CobrancaGentilPanelProps) {
  const [busyId, setBusyId] = useState<string | null>(null)
  const [expandedPreviewId, setExpandedPreviewId] = useState<string | null>(null)
  const [pendingWhatsConfirm, setPendingWhatsConfirm] = useState<PendingBillingItem | null>(null)
  const [feedback, setFeedback] = useState<{ tone: 'success' | 'error'; text: string } | null>(null)

  const cfg = useMemo(() => getGentleBillingConfig(psicologo), [psicologo])
  const { items, totalPendente, prontosParaCobrar } = useMemo(
    () => buildPendingBillingList({ sessoes, pacientesById, psicologo }),
    [sessoes, pacientesById, psicologo],
  )

  if (!cfg.ativo || items.length === 0) {
    return null
  }

  const visibleItems = maxItems ? items.slice(0, maxItems) : items

  function handleCobrarWhatsApp(item: PendingBillingItem) {
    if (!psicologo || busyId) return
    const whatsUrl = buildWhatsAppUrl(
      item.paciente.whatsapp || item.paciente.telefone,
      item.mensagemPronta,
    )
    if (!whatsUrl) {
      setFeedback({
        tone: 'error',
        text: 'Este paciente não possui telefone/WhatsApp cadastrado na ficha.',
      })
      return
    }

    // Abre o WhatsApp para o psicólogo conferir e apertar enviar — só registra se ele confirmar depois
    window.open(whatsUrl, '_blank', 'noopener,noreferrer')
    setFeedback(null)
    setPendingWhatsConfirm(item)
  }

  async function handleConfirmWhatsAppSent() {
    if (!psicologo || !pendingWhatsConfirm || busyId) return
    const item = pendingWhatsConfirm
    setBusyId(item.sessao.id)
    setFeedback(null)
    try {
      const res = await registrarCobrancaEnviada({
        psicologoId: psicologo.id,
        pacienteId: item.paciente.id,
        sessao: item.sessao,
        canal: 'whatsapp',
        valor: item.valorPendente,
        mensagemResumo: item.mensagemPronta,
      })
      setPendingWhatsConfirm(null)
      if (!res.ok) {
        setFeedback({
          tone: 'error',
          text: res.error || 'Não foi possível registrar o envio no histórico.',
        })
      } else {
        setFeedback({
          tone: 'success',
          text: 'Cobrança gentil registrada na sessão e no histórico do paciente!',
        })
        await onUpdated()
      }
    } finally {
      setBusyId(null)
    }
  }

  async function handleCobrarEmail(item: PendingBillingItem) {
    if (busyId) return
    setBusyId(item.sessao.id)
    setFeedback(null)
    try {
      const res = await dispararCobrancaGentilEmail({ sessaoId: item.sessao.id })
      if (res.enviados > 0) {
        setFeedback({
          tone: 'success',
          text: 'Cobrança gentil enviada por e-mail e registrada no histórico do paciente!',
        })
        await onUpdated()
      } else {
        setFeedback({
          tone: 'error',
          text: 'Não foi possível enviar o e-mail para esta sessão (verifique o e-mail do paciente e o intervalo configurado).',
        })
      }
    } catch (err) {
      setFeedback({
        tone: 'error',
        text: err instanceof Error ? err.message : 'Erro ao enviar cobrança por e-mail.',
      })
    } finally {
      setBusyId(null)
    }
  }

  return (
    <Card className="border-amber-200/90 bg-amber-50/40 shadow-xs">
      <CardHeader className="border-b border-amber-200/70 pb-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <CardTitle className="flex flex-wrap items-center gap-2 text-base sm:text-lg text-amber-950">
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-amber-500 text-white">
                <CreditCard className="h-4 w-4" />
              </span>
              Pagamentos pendentes para cobrar ({items.length})
            </CardTitle>
            <CardDescription className="mt-1 text-amber-950/75">
              Sessões realizadas há mais de {cfg.diasAposSessao}{' '}
              {cfg.diasAposSessao === 1 ? 'dia' : 'dias'} em aberto • Intervalo mínimo de{' '}
              {cfg.intervaloDias} {cfg.intervaloDias === 1 ? 'dia' : 'dias'} entre cobranças •{' '}
              {prontosParaCobrar}{' '}
              {prontosParaCobrar === 1 ? 'pronta para cobrar' : 'prontas para cobrar'}
            </CardDescription>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <div className="rounded-xl border border-amber-200 bg-white px-3.5 py-2 text-right">
              <p className="text-[10px] font-semibold uppercase tracking-wide text-amber-800">
                Total em aberto
              </p>
              <p
                className={cn(
                  'font-display text-base font-bold text-amber-900',
                  privacyMode && 'text-slate-400 select-none',
                )}
              >
                {maskCurrency(privacyMode, totalPendente)}
              </p>
            </div>
            <Link
              to="/configuracoes"
              className="inline-flex items-center gap-1 text-xs font-semibold text-amber-900 hover:underline"
            >
              <Settings className="h-3.5 w-3.5" />
              Configurar
            </Link>
          </div>
        </div>
      </CardHeader>

      <CardContent className="pt-4 space-y-3">
        {feedback && (
          <Alert
            tone={feedback.tone === 'success' ? 'success' : 'error'}
            title={feedback.tone === 'success' ? 'Cobrança gentil' : 'Atenção'}
          >
            {feedback.text}
          </Alert>
        )}

        <div className="space-y-2.5">
          {visibleItems.map((item) => {
            const isBusy = busyId === item.sessao.id
            const previewOpen = expandedPreviewId === item.sessao.id
            const hasPhone = Boolean((item.paciente.whatsapp || item.paciente.telefone || '').trim())
            const hasEmail = Boolean((item.paciente.email || '').trim())

            return (
              <div
                key={item.sessao.id}
                className="rounded-2xl border border-amber-200/80 bg-white p-4 space-y-2.5"
              >
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <Link
                        to={`/pacientes/${item.paciente.id}`}
                        className={cn(
                          'font-display text-sm sm:text-base font-bold text-slate-900 hover:text-blue-700 truncate',
                          privacyMode && 'text-slate-500 italic select-none',
                        )}
                      >
                        {maskPatientName(privacyMode, item.paciente.nome)}
                      </Link>
                      <Badge tone={item.diasAtraso >= 10 ? 'rose' : 'amber'}>
                        <Clock className="h-3 w-3" />
                        {item.diasAtraso} {item.diasAtraso === 1 ? 'dia' : 'dias'} de atraso
                      </Badge>
                      {item.sessao.ultima_cobranca_em && (
                        <Badge tone="blue">
                          Cobrança enviada em {formatShortDayMonthBr(item.sessao.ultima_cobranca_em)}
                          {item.sessao.ultima_cobranca_canal
                            ? ` (${item.sessao.ultima_cobranca_canal === 'whatsapp' ? 'WhatsApp' : 'E-mail'})`
                            : ''}
                        </Badge>
                      )}
                      {!item.podeCobrarAgora && (
                        <Badge tone="slate">
                          Aguardando intervalo ({item.diasParaProximaCobranca}d)
                        </Badge>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600">
                      <span>Sessão em {formatShortDatePtBr(item.sessao.data_hora)}</span>
                      <span
                        className={cn(
                          'font-bold text-amber-800',
                          privacyMode && 'text-slate-400 select-none',
                        )}
                      >
                        • {maskCurrency(privacyMode, item.valorPendente)}
                      </span>
                      {!privacyMode && !cfg.chavePix && (
                        <span className="text-amber-700">
                          • Cadastre sua chave Pix nas Configurações para incluí-la automaticamente
                        </span>
                      )}
                    </div>
                  </div>

                  {!privacyMode && (
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedPreviewId(previewOpen ? null : item.sessao.id)
                        }
                        className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
                      >
                        {previewOpen ? (
                          <ChevronUp className="h-3.5 w-3.5" />
                        ) : (
                          <ChevronDown className="h-3.5 w-3.5" />
                        )}
                        Mensagem
                      </button>

                      <button
                        type="button"
                        disabled={!item.podeCobrarAgora || !hasPhone || isBusy}
                        onClick={() => handleCobrarWhatsApp(item)}
                        title={
                          !hasPhone
                            ? 'Paciente sem telefone/WhatsApp cadastrado'
                            : !item.podeCobrarAgora
                              ? `Aguarde ${item.diasParaProximaCobranca} dia(s) para cobrar novamente`
                              : 'Abre o WhatsApp com a mensagem gentil pronta para você enviar'
                        }
                        className={cn(
                          'inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors',
                          !item.podeCobrarAgora || !hasPhone || isBusy
                            ? 'border border-slate-200 bg-slate-100 text-slate-400 cursor-not-allowed'
                            : 'bg-[#25D366] text-white shadow-xs hover:bg-[#1ebe5d] cursor-pointer',
                        )}
                      >
                        {isBusy ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <WhatsAppLogo
                            variant={!item.podeCobrarAgora || !hasPhone ? 'color' : 'monochrome'}
                            className="h-3.5 w-3.5"
                          />
                        )}
                        Cobrar no WhatsApp
                      </button>

                      {cfg.emailAtivo && hasEmail && (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={!item.podeCobrarAgora || isBusy}
                          onClick={() => void handleCobrarEmail(item)}
                          title={
                            !item.podeCobrarAgora
                              ? `Aguarde ${item.diasParaProximaCobranca} dia(s) para cobrar novamente`
                              : 'Enviar lembrete gentil por e-mail'
                          }
                        >
                          <Mail className="h-3.5 w-3.5" />
                          E-mail
                        </Button>
                      )}
                    </div>
                  )}
                </div>

                {!privacyMode && previewOpen && (
                  <div className="rounded-xl border border-slate-200 bg-slate-50/80 px-3.5 py-2.5 text-xs text-slate-700 leading-relaxed">
                    <p className="text-[10px] font-bold uppercase tracking-wide text-slate-500 mb-1">
                      Texto pronto para envio:
                    </p>
                    <p className="whitespace-pre-line">{item.mensagemPronta}</p>
                  </div>
                )}
              </div>
            )
          })}
        </div>

        {maxItems && items.length > maxItems && (
          <div className="pt-1 text-right">
            <Link
              to="/financeiro"
              className="text-xs font-semibold text-amber-900 hover:underline"
            >
              Ver todas as {items.length} pendências no Financeiro →
            </Link>
          </div>
        )}
      </CardContent>

      {/* Confirmação explícita ao voltar do WhatsApp: só registra se o psicólogo confirmar */}
      {pendingWhatsConfirm && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="cobranca-whats-confirm-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[2px]"
        >
          <div className="w-full max-w-md overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl">
            <div className="border-b border-emerald-100 bg-emerald-50/80 px-6 py-4 flex items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#25D366] text-white">
                <WhatsAppLogo className="h-5 w-5" />
              </div>
              <div>
                <h3
                  id="cobranca-whats-confirm-title"
                  className="font-display text-base font-bold text-slate-900"
                >
                  Você enviou a cobrança?
                </h3>
                <p className="text-xs text-slate-600">
                  {maskPatientName(privacyMode, pendingWhatsConfirm.paciente.nome)} • Sessão de{' '}
                  {formatShortDatePtBr(pendingWhatsConfirm.sessao.data_hora)}
                </p>
              </div>
            </div>
            <div className="p-6 space-y-4">
              <p className="text-sm leading-relaxed text-slate-700">
                Só marcamos esta sessão como cobrada (no valor de{' '}
                <strong>{maskCurrency(privacyMode, pendingWhatsConfirm.valorPendente)}</strong>) se
                você realmente enviou a mensagem no WhatsApp.
              </p>
              <div className="flex flex-wrap justify-end gap-2">
                <Button
                  type="button"
                  variant="outline"
                  disabled={Boolean(busyId)}
                  onClick={() => setPendingWhatsConfirm(null)}
                >
                  Não enviei
                </Button>
                <Button
                  type="button"
                  disabled={Boolean(busyId)}
                  onClick={() => void handleConfirmWhatsAppSent()}
                  className="bg-emerald-600 text-white hover:bg-emerald-700"
                >
                  {busyId ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Registrando...
                    </>
                  ) : (
                    'Sim, enviei'
                  )}
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}
    </Card>
  )
}
