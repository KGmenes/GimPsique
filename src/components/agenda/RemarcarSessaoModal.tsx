import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { AlertTriangle, CalendarClock, Loader2, MapPin, Video, X } from 'lucide-react'
import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Input, Label } from '@/components/ui/input'
import { usePrivacy } from '@/contexts/PrivacyContext'
import { neon } from '@/lib/neon'
import { maskPatientName } from '@/lib/privacy'
import { getSessionReceivedAmount } from '@/lib/sessionBilling'
import { cn, formatCurrency, formatShortDatePtBr, formatTimePtBr } from '@/lib/utils'
import type { ModalidadeSessao, Paciente, Sessao } from '@/types/database'

interface RemarcarSessaoModalProps {
  open: boolean
  sessao: Sessao | null
  paciente: Paciente | null
  sessoesExistentes: Sessao[]
  onClose: () => void
  onRescheduled: (result: {
    originalSessaoId: string
    newSessao: Sessao
    paymentTransferred: boolean
  }) => void
}

function getSaoPauloYmd(date: Date): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date)
  const y = parts.find((p) => p.type === 'year')?.value ?? '2026'
  const m = parts.find((p) => p.type === 'month')?.value ?? '01'
  const d = parts.find((p) => p.type === 'day')?.value ?? '01'
  return `${y}-${m}-${d}`
}

function getSaoPauloHm(date: Date): string {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'America/Sao_Paulo',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date)
  const h = parts.find((p) => p.type === 'hour')?.value ?? '09'
  const m = parts.find((p) => p.type === 'minute')?.value ?? '00'
  return `${h}:${m}`
}

function buildSaoPauloIso(ymd: string, hm: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(ymd) || !/^\d{2}:\d{2}$/.test(hm)) return null
  const parsed = new Date(`${ymd}T${hm}:00-03:00`)
  if (Number.isNaN(parsed.getTime())) return null
  return parsed.toISOString()
}

export function RemarcarSessaoModal({
  open,
  sessao,
  paciente,
  sessoesExistentes,
  onClose,
  onRescheduled,
}: RemarcarSessaoModalProps) {
  const { privacyMode } = usePrivacy()

  const [novaData, setNovaData] = useState('')
  const [novaHora, setNovaHora] = useState('')
  const [modalidade, setModalidade] = useState<ModalidadeSessao>('online')
  const [allowConflict, setAllowConflict] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!open || !sessao) return
    const tomorrow = new Date()
    tomorrow.setDate(tomorrow.getDate() + 1)
    setNovaData(getSaoPauloYmd(tomorrow))
    setNovaHora(getSaoPauloHm(new Date(sessao.data_hora)))
    setModalidade(sessao.modalidade)
    setAllowConflict(false)
    setError(null)
  }, [open, sessao])

  const paidAmount = useMemo(() => {
    if (!sessao) return 0
    return getSessionReceivedAmount(sessao)
  }, [sessao])

  const hasPaymentToTransfer = Boolean(
    sessao &&
      (paidAmount > 0 ||
        sessao.status_pagamento === 'pago' ||
        sessao.status_pagamento === 'parcial'),
  )

  const conflictSession = useMemo(() => {
    if (!sessao || !novaData || !novaHora) return null
    const targetIso = buildSaoPauloIso(novaData, novaHora)
    if (!targetIso) return null
    const startMs = new Date(targetIso).getTime()
    const durMin = Math.max(15, Number(sessao.duracao_minutos || 50))
    const endMs = startMs + durMin * 60_000

    for (const existing of sessoesExistentes) {
      if (existing.id === sessao.id) continue
      if (
        existing.status === 'cancelada' ||
        existing.status === 'remarcada' ||
        existing.status === 'falta' ||
        existing.status === 'falta_justificada'
      ) {
        continue
      }
      const exStart = new Date(existing.data_hora).getTime()
      if (!Number.isFinite(exStart)) continue
      const exEnd = exStart + Math.max(15, Number(existing.duracao_minutos || 50)) * 60_000
      if (startMs < exEnd && endMs > exStart) {
        return existing
      }
    }
    return null
  }, [sessao, novaData, novaHora, sessoesExistentes])

  if (!open || !sessao) return null

  const patientName = paciente?.nome ?? 'Paciente'

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    if (!sessao || saving) return

    const targetIso = buildSaoPauloIso(novaData, novaHora)
    if (!targetIso) {
      setError('Informe uma nova data e horário válidos para remarcar.')
      return
    }

    if (conflictSession && !allowConflict) {
      setError('Há outra sessão nesse horário. Troque o horário ou confirme que deseja manter assim.')
      return
    }

    setSaving(true)
    setError(null)

    try {
      const insertPayload: Record<string, unknown> = {
        psicologo_id: sessao.psicologo_id,
        paciente_id: sessao.paciente_id,
        data_hora: targetIso,
        duracao_minutos: sessao.duracao_minutos || 50,
        modalidade,
        consultorio_endereco_id:
          modalidade === 'presencial' ? (sessao.consultorio_endereco_id ?? null) : null,
        link_teleconsulta: modalidade === 'online' ? (sessao.link_teleconsulta ?? null) : null,
        status: 'agendada',
        valor: sessao.valor,
        status_pagamento: hasPaymentToTransfer
          ? sessao.status_pagamento
          : sessao.status_pagamento === 'isento' || sessao.status_pagamento === 'pacote'
            ? sessao.status_pagamento
            : 'pendente',
        valor_recebido: hasPaymentToTransfer ? (sessao.valor_recebido ?? null) : null,
        forma_pagamento: hasPaymentToTransfer ? (sessao.forma_pagamento ?? null) : null,
        data_pagamento: hasPaymentToTransfer ? (sessao.data_pagamento ?? null) : null,
        origem_agendamento_online: false,
      }

      const { data: created, error: insertErr } = await neon
        .from('sessoes')
        .insert(insertPayload)
        .select('*')
        .single()

      if (insertErr || !created) {
        throw new Error(insertErr?.message || 'Não foi possível criar a nova sessão remarcada.')
      }

      const oldUpdatePayload: Record<string, unknown> = {
        status: 'remarcada',
        cobrar_falta: false,
        confirmacao_paciente_status: null,
      }
      if (hasPaymentToTransfer) {
        oldUpdatePayload.status_pagamento = 'isento'
        oldUpdatePayload.valor_recebido = 0
      }

      const { error: updateErr } = await neon
        .from('sessoes')
        .update(oldUpdatePayload)
        .eq('id', sessao.id)

      if (updateErr) {
        // Reverte a sessão recém-criada para não deixar duplicata se a atualização falhar
        await neon.from('sessoes').delete().eq('id', (created as Sessao).id)
        throw new Error(updateErr.message)
      }

      onRescheduled({
        originalSessaoId: sessao.id,
        newSessao: created as Sessao,
        paymentTransferred: hasPaymentToTransfer,
      })
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível remarcar a sessão agora.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="remarcar-sessao-title"
    >
      <div className="w-full max-w-md overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl">
        <div className="flex items-start justify-between gap-3 border-b border-slate-100 bg-blue-50/70 px-5 py-4">
          <div className="flex items-start gap-3 min-w-0">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-700 text-white">
              <CalendarClock className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h2
                id="remarcar-sessao-title"
                className="font-display text-base font-bold text-slate-900"
              >
                Remarcar sessão
              </h2>
              <p className="mt-0.5 text-xs text-slate-600 leading-snug break-words">
                <strong className={cn(privacyMode && 'italic select-none')}>
                  {maskPatientName(privacyMode, patientName)}
                </strong>{' '}
                (era em {formatShortDatePtBr(sessao.data_hora)} às {formatTimePtBr(sessao.data_hora)}
                )
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            aria-label="Fechar remarcação"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-white hover:text-slate-700 cursor-pointer shrink-0"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="p-5 space-y-4">
          <p className="rounded-xl border border-blue-100 bg-blue-50/50 px-3.5 py-2.5 text-xs text-slate-700 leading-relaxed">
            Escolha a nova data e horário. A sessão anterior será salva como{' '}
            <strong>Remarcada</strong> e a nova sessão entrará como <strong>Agendada</strong>.
          </p>

          {hasPaymentToTransfer && (
            <p className="rounded-xl border border-emerald-200 bg-emerald-50/60 px-3.5 py-2.5 text-xs text-emerald-900 leading-relaxed">
              O pagamento já registrado ({formatCurrency(paidAmount)}) será transferido para a nova
              sessão automaticamente, sem duplicar valores.
            </p>
          )}

          {error && <Alert tone="error">{error}</Alert>}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <Label htmlFor="remarcar-nova-data">Nova data</Label>
              <Input
                id="remarcar-nova-data"
                type="date"
                required
                value={novaData}
                onChange={(e) => {
                  setNovaData(e.target.value)
                  setAllowConflict(false)
                  setError(null)
                }}
                className="mt-1"
              />
            </div>

            <div>
              <Label htmlFor="remarcar-nova-hora">Novo horário</Label>
              <Input
                id="remarcar-nova-hora"
                type="time"
                required
                value={novaHora}
                onChange={(e) => {
                  setNovaHora(e.target.value)
                  setAllowConflict(false)
                  setError(null)
                }}
                className="mt-1"
              />
            </div>
          </div>

          <div>
            <Label>Modalidade da nova sessão</Label>
            <div className="mt-1.5 grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setModalidade('presencial')}
                className={cn(
                  'inline-flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition-colors cursor-pointer',
                  modalidade === 'presencial'
                    ? 'border-blue-600 bg-blue-50 text-blue-800'
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50',
                )}
              >
                <MapPin className="h-3.5 w-3.5" />
                Presencial
              </button>
              <button
                type="button"
                onClick={() => setModalidade('online')}
                className={cn(
                  'inline-flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition-colors cursor-pointer',
                  modalidade === 'online'
                    ? 'border-blue-600 bg-blue-50 text-blue-800'
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50',
                )}
              >
                <Video className="h-3.5 w-3.5" />
                Online
              </button>
            </div>
            <p className="mt-1.5 text-[11px] text-slate-500">
              Duração mantida em {sessao.duracao_minutos || 50} min.
            </p>
          </div>

          {conflictSession && (
            <div className="rounded-xl border border-amber-300 bg-amber-50/80 p-3 space-y-2">
              <p className="flex items-start gap-2 text-xs font-semibold text-amber-950">
                <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
                <span>
                  Já existe outra sessão marcada em {formatShortDatePtBr(conflictSession.data_hora)}{' '}
                  às {formatTimePtBr(conflictSession.data_hora)}.
                </span>
              </p>
              <label className="flex items-center gap-2 text-xs text-amber-900 cursor-pointer">
                <input
                  type="checkbox"
                  checked={allowConflict}
                  onChange={(e) => setAllowConflict(e.target.checked)}
                  className="h-4 w-4 rounded border-amber-400 text-blue-700"
                />
                <span>Quero remarcar para este horário mesmo assim</span>
              </label>
            </div>
          )}

          <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
            <Button type="button" variant="outline" onClick={onClose} disabled={saving}>
              Cancelar
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Remarcando...
                </>
              ) : (
                'Confirmar remarcação'
              )}
            </Button>
          </div>
        </form>
      </div>
    </div>
  )
}
