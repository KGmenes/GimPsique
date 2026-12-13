import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowRight,
  CalendarCheck2,
  Clock,
  Loader2,
  Sparkles,
  Users,
  X,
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
  findFreedSlotsWithWaitlistMatches,
  formatWaitingTimeLabel,
  formatWaitlistOfferMessage,
  formatWaitlistPreferencesSummary,
  type FreedSlotWaitlistMatch,
} from '@/lib/listaEspera'
import { neon } from '@/lib/neon'
import { maskClinicalText, maskPatientName } from '@/lib/privacy'
import { buildWhatsAppUrl, cn, formatShortDatePtBr } from '@/lib/utils'
import type { ListaEsperaItem, Paciente, Psicologo, Sessao } from '@/types/database'

interface ListaEsperaAlertsPanelProps {
  sessoes: Sessao[]
  waitlist: ListaEsperaItem[]
  pacientes: Paciente[]
  psicologo: Psicologo | null
  privacyMode: boolean
  onUpdated: () => Promise<void> | void
  showManageLink?: boolean
}

export function ListaEsperaAlertsPanel({
  sessoes,
  waitlist,
  pacientes,
  psicologo,
  privacyMode,
  onUpdated,
  showManageLink = false,
}: ListaEsperaAlertsPanelProps) {
  const [bookingModal, setBookingModal] = useState<{
    slot: FreedSlotWaitlistMatch
    person: ListaEsperaItem
  } | null>(null)
  const [postBookingAction, setPostBookingAction] = useState<'remover' | 'fim_da_lista'>('remover')
  const [submitting, setSubmitting] = useState(false)
  const [feedback, setFeedback] = useState<{ tone: 'success' | 'error'; text: string } | null>(null)

  const freedSlots = useMemo(
    () => findFreedSlotsWithWaitlistMatches({ sessoes, waitlist }),
    [sessoes, waitlist],
  )

  if (freedSlots.length === 0) return null

  async function handleOfferWhatsApp(slot: FreedSlotWaitlistMatch, person: ListaEsperaItem) {
    const msg = formatWaitlistOfferMessage({
      template: psicologo?.mensagem_lista_espera_padrao,
      personName: person.nome,
      dia: slot.diaMensagem,
      hora: slot.horaMensagem,
    })
    const url = buildWhatsAppUrl(person.telefone, msg)
    if (!url) {
      setFeedback({
        tone: 'error',
        text: 'Esta pessoa não possui um telefone/WhatsApp válido cadastrado.',
      })
      return
    }

    // Abre o WhatsApp para o psicólogo conferir e apertar enviar (nunca envia automaticamente)
    window.open(url, '_blank', 'noopener,noreferrer')

    try {
      await neon
        .from('lista_espera')
        .update({ ultima_oferta_em: new Date().toISOString() })
        .eq('id', person.id)
      await onUpdated()
    } catch {
      // ignora erro silencioso de carimbo de oferta
    }
  }

  async function handleConfirmAssignSlot() {
    if (!bookingModal || !psicologo || submitting) return
    const { slot, person } = bookingModal
    setSubmitting(true)
    setFeedback(null)

    try {
      let targetPacienteId = person.paciente_id

      // Se for interessado ainda sem cadastro de paciente, cria paciente apenas com nome e telefone
      if (!targetPacienteId) {
        const cleanDigits = person.telefone.replace(/\D/g, '')
        const existingMatch = pacientes.find((p) => {
          const d1 = (p.whatsapp ?? '').replace(/\D/g, '')
          const d2 = (p.telefone ?? '').replace(/\D/g, '')
          return Boolean(cleanDigits) && (d1.endsWith(cleanDigits) || d2.endsWith(cleanDigits))
        })

        if (existingMatch) {
          targetPacienteId = existingMatch.id
        } else {
          const { data: createdPac, error: pacErr } = await neon
            .from('pacientes')
            .insert({
              psicologo_id: psicologo.id,
              nome: person.nome.trim(),
              telefone: person.telefone.trim(),
              whatsapp: person.telefone.trim(),
              status: 'ativo',
            })
            .select('id')
            .single()

          if (pacErr || !createdPac) {
            throw new Error(pacErr?.message || 'Não foi possível cadastrar o paciente.')
          }
          targetPacienteId = (createdPac as { id: string }).id
        }
      }

      const defaultValor =
        psicologo.valor_sessao_padrao !== null && psicologo.valor_sessao_padrao !== undefined
          ? Number(psicologo.valor_sessao_padrao)
          : null

      const { error: sessErr } = await neon.from('sessoes').insert({
        psicologo_id: psicologo.id,
        paciente_id: targetPacienteId,
        data_hora: slot.dataHoraIso,
        duracao_minutos: slot.duracaoMinutos,
        modalidade: slot.modalidade,
        status: 'confirmada',
        valor: defaultValor,
        status_pagamento: defaultValor !== null && defaultValor <= 0 ? 'isento' : 'pendente',
      })

      if (sessErr) throw new Error(sessErr.message)

      if (postBookingAction === 'remover') {
        await neon
          .from('lista_espera')
          .update({
            status: 'atendido',
            paciente_id: targetPacienteId,
            updated_at: new Date().toISOString(),
          })
          .eq('id', person.id)
      } else {
        const maxOrdem = waitlist.reduce((acc, item) => Math.max(acc, Number(item.ordem ?? 0)), 0)
        await neon
          .from('lista_espera')
          .update({
            ordem: maxOrdem + 1,
            paciente_id: targetPacienteId,
            updated_at: new Date().toISOString(),
          })
          .eq('id', person.id)
      }

      setBookingModal(null)
      setFeedback({
        tone: 'success',
        text:
          postBookingAction === 'remover'
            ? `Sessão agendada em ${slot.tituloCurto} e ${person.nome} saiu da lista de espera!`
            : `Sessão agendada em ${slot.tituloCurto} e ${person.nome} foi movido(a) para o fim da lista de espera.`,
      })
      await onUpdated()
    } catch (err) {
      setFeedback({
        tone: 'error',
        text: err instanceof Error ? err.message : 'Não foi possível agendar o horário.',
      })
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <>
      <Card className="border-emerald-200/90 bg-emerald-50/40 shadow-xs">
        <CardHeader className="border-b border-emerald-200/70 pb-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <CardTitle className="flex items-center gap-2 text-base sm:text-lg text-emerald-950">
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-600 text-white">
                <Sparkles className="h-4 w-4" />
              </span>
              Horários livres com pessoas na Lista de Espera ({freedSlots.length})
            </CardTitle>
            {showManageLink && (
              <Link
                to="/agenda?aba=espera"
                className="text-xs font-semibold text-emerald-900 hover:underline inline-flex items-center gap-1"
              >
                Gerenciar lista de espera
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            )}
          </div>
          <CardDescription className="text-emerald-950/75">
            Vagas liberadas por cancelamento ou remarcação que combinam com a preferência de quem
            está aguardando.
          </CardDescription>
        </CardHeader>

        <CardContent className="pt-4 space-y-4">
          {feedback && (
            <Alert
              tone={feedback.tone === 'success' ? 'success' : 'error'}
              title={feedback.tone === 'success' ? 'Lista de espera atualizada' : 'Atenção'}
            >
              {feedback.text}
            </Alert>
          )}

          {freedSlots.map((slot) => (
            <div
              key={slot.slotKey}
              className="rounded-2xl border border-emerald-200/80 bg-white p-4 space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
                <p className="font-display text-sm sm:text-base font-bold text-slate-900 flex flex-wrap items-center gap-2">
                  <Clock className="h-4 w-4 text-emerald-600 shrink-0" />
                  <span>
                    Horário livre {slot.tituloCurto} — {slot.matches.length}{' '}
                    {slot.matches.length === 1
                      ? 'pessoa na lista de espera combina'
                      : 'pessoas na lista de espera combinam'}
                  </span>
                </p>
                <Badge tone="emerald">
                  {slot.modalidade === 'online' ? 'Online' : 'Presencial'} • {slot.duracaoMinutos}m
                </Badge>
              </div>

              <div className="space-y-2">
                {slot.matches.map((person, idx) => (
                  <div
                    key={person.id}
                    className="flex flex-col gap-2.5 rounded-xl border border-slate-200/80 bg-slate-50/60 px-3.5 py-2.5 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="space-y-0.5 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-emerald-100 text-[11px] font-bold text-emerald-800">
                          {idx + 1}
                        </span>
                        <span
                          className={cn(
                            'font-semibold text-sm text-slate-900',
                            privacyMode && 'text-slate-500 italic select-none',
                          )}
                        >
                          {maskPatientName(privacyMode, person.nome)}
                        </span>
                        <Badge tone="slate">{formatWaitingTimeLabel(person.created_at)}</Badge>
                        {person.ultima_oferta_em && (
                          <Badge tone="blue">
                            Ofertado em {formatShortDatePtBr(person.ultima_oferta_em).slice(0, 5)}
                          </Badge>
                        )}
                      </div>
                      <p className="text-xs text-slate-600">
                        {formatWaitlistPreferencesSummary(person)}
                        {person.preferencia_texto && (
                          <span>
                            {' '}
                            •{' '}
                            {maskClinicalText(
                              privacyMode,
                              person.preferencia_texto,
                              'Preferência oculta',
                            )}
                          </span>
                        )}
                      </p>
                    </div>

                    {!privacyMode && (
                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => void handleOfferWhatsApp(slot, person)}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-[#25D366] px-3 py-1.5 text-xs font-semibold text-white shadow-xs hover:bg-[#1ebe5d] transition-colors cursor-pointer"
                        >
                          <WhatsAppLogo className="h-3.5 w-3.5" />
                          Oferecer no WhatsApp
                        </button>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            setPostBookingAction('remover')
                            setBookingModal({ slot, person })
                          }}
                        >
                          <CalendarCheck2 className="h-3.5 w-3.5" />
                          Agendar vaga
                        </Button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          ))}
        </CardContent>
      </Card>

      {/* Modal de confirmação ao agendar a vaga para alguém da lista */}
      {bookingModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[2px]">
          <div className="w-full max-w-md overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-emerald-100 bg-emerald-50/70 px-5 py-4">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-600 text-white">
                  <Users className="h-4.5 w-4.5" />
                </div>
                <div>
                  <h3 className="font-display text-base font-bold text-slate-900">
                    Confirmar vaga na agenda
                  </h3>
                  <p className="text-xs text-slate-600">{bookingModal.slot.tituloCurto}</p>
                </div>
              </div>
              <button
                type="button"
                disabled={submitting}
                onClick={() => setBookingModal(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-white hover:text-slate-600 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <p className="text-sm text-slate-700 leading-relaxed">
                Agendar <strong>{bookingModal.person.nome}</strong> para{' '}
                <strong>{bookingModal.slot.tituloCurto}</strong> (
                {bookingModal.slot.modalidade === 'online' ? 'Online' : 'Presencial'},{' '}
                {bookingModal.slot.duracaoMinutos} min).
                {!bookingModal.person.paciente_id && (
                  <span className="block mt-1 text-xs text-blue-800">
                    Como ainda não está cadastrado(a) em Pacientes, o cadastro será criado
                    automaticamente com nome e telefone.
                  </span>
                )}
              </p>

              <div className="space-y-2">
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  O que fazer com a posição na lista de espera?
                </p>
                <label className="flex items-start gap-2.5 rounded-xl border border-slate-200 p-3 cursor-pointer hover:bg-slate-50">
                  <input
                    type="radio"
                    name="waitlist-post-action"
                    checked={postBookingAction === 'remover'}
                    onChange={() => setPostBookingAction('remover')}
                    disabled={submitting}
                    className="mt-0.5 h-4 w-4 text-blue-700"
                  />
                  <span className="text-xs text-slate-700">
                    <strong className="block text-slate-900">Retirar da lista de espera</strong>
                    A pessoa ficou com o horário e não precisa mais aguardar.
                  </span>
                </label>

                <label className="flex items-start gap-2.5 rounded-xl border border-slate-200 p-3 cursor-pointer hover:bg-slate-50">
                  <input
                    type="radio"
                    name="waitlist-post-action"
                    checked={postBookingAction === 'fim_da_lista'}
                    onChange={() => setPostBookingAction('fim_da_lista')}
                    disabled={submitting}
                    className="mt-0.5 h-4 w-4 text-blue-700"
                  />
                  <span className="text-xs text-slate-700">
                    <strong className="block text-slate-900">Voltar para o fim da lista</strong>
                    Fica com esta vaga pontual, mas continua aguardando um horário fixo melhor.
                  </span>
                </label>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <Button
                  type="button"
                  variant="ghost"
                  disabled={submitting}
                  onClick={() => setBookingModal(null)}
                >
                  Cancelar
                </Button>
                <Button
                  type="button"
                  disabled={submitting}
                  onClick={() => void handleConfirmAssignSlot()}
                  className="bg-emerald-600 hover:bg-emerald-700 text-white"
                >
                  {submitting ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Agendando...
                    </>
                  ) : (
                    <>
                      <CalendarCheck2 className="h-4 w-4" />
                      Confirmar e agendar
                    </>
                  )}
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
