import { useEffect, useState, type FormEvent } from 'react'
import { CheckCircle2, Coins, Loader2, X } from 'lucide-react'
import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Input, Label, Select } from '@/components/ui/input'
import { useAuth } from '@/contexts/AuthContext'
import { usePrivacy } from '@/contexts/PrivacyContext'
import { registrarAuditoriaFinanceira } from '@/lib/auditoriaFinanceira'
import { neon } from '@/lib/neon'
import { maskCurrency, maskPatientName } from '@/lib/privacy'
import { getSessionReceivedAmount } from '@/lib/sessionBilling'
import {
  formatCurrency,
  formatDateBrInput,
  formatMonetaryInputBr,
  getTodaySaoPauloIso,
  isoDateToBr,
  MAX_SESSION_VALUE,
  parseDateBrToIso,
  validateMonetaryValue,
} from '@/lib/utils'
import type { FormaPagamentoSessao, Paciente, Sessao } from '@/types/database'

interface ConfirmPaymentModalProps {
  open: boolean
  sessao: Sessao | null
  paciente?: Paciente | null
  onClose: () => void
  onSaved: (message: string) => void
}

export function ConfirmPaymentModal({
  open,
  sessao,
  paciente,
  onClose,
  onSaved,
}: ConfirmPaymentModalProps) {
  const { psicologo } = useAuth()
  const { privacyMode } = usePrivacy()

  const [valorRecebidoText, setValorRecebidoText] = useState('')
  const [formaPagamento, setFormaPagamento] = useState<FormaPagamentoSessao>('pix')
  const [dataPagamentoText, setDataPagamentoText] = useState(() =>
    isoDateToBr(getTodaySaoPauloIso()),
  )
  const [roundingNotice, setRoundingNotice] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  const totalSessao = Math.max(0, Number(sessao?.valor ?? 0))
  const jaRecebido = sessao ? getSessionReceivedAmount(sessao) : 0
  const saldoRestante = Math.max(0, Math.round((totalSessao - jaRecebido) * 100) / 100)
  const creditoAtual = Math.max(0, Number(paciente?.credito_saldo ?? 0))

  useEffect(() => {
    if (!open || !sessao) return
    const total = Math.max(0, Number(sessao.valor ?? 0))
    const already = getSessionReceivedAmount(sessao)
    const remaining = Math.max(0, Math.round((total - already) * 100) / 100)
    setValorRecebidoText(formatMonetaryInputBr(remaining > 0 ? remaining : total))
    setFormaPagamento(sessao.forma_pagamento ?? 'pix')
    setDataPagamentoText(isoDateToBr(getTodaySaoPauloIso()))
    setRoundingNotice(null)
    setError(null)
  }, [open, sessao])

  if (!open || !sessao) return null

  const parsedCheck = validateMonetaryValue(valorRecebidoText, MAX_SESSION_VALUE, {
    disallowZero: true,
  })
  const valorAgora = parsedCheck.error ? null : parsedCheck.value
  const novoTotalRecebido =
    valorAgora !== null ? Math.round((jaRecebido + valorAgora) * 100) / 100 : null
  const isParcial =
    novoTotalRecebido !== null && totalSessao > 0 && novoTotalRecebido < totalSessao
  const excedenteCredito =
    novoTotalRecebido !== null && totalSessao > 0 && novoTotalRecebido > totalSessao
      ? Math.round((novoTotalRecebido - totalSessao) * 100) / 100
      : 0
  const restanteApos =
    novoTotalRecebido !== null && totalSessao > 0
      ? Math.max(0, Math.round((totalSessao - novoTotalRecebido) * 100) / 100)
      : 0

  function handleBlurValor() {
    const check = validateMonetaryValue(valorRecebidoText, MAX_SESSION_VALUE, {
      disallowZero: true,
    })
    if (!check.error && check.value !== null) {
      setValorRecebidoText(formatMonetaryInputBr(check.value))
      if (check.wasRounded) {
        setRoundingNotice(
          `Valor arredondado para 2 casas decimais: ${formatCurrency(check.value)}.`,
        )
      } else {
        setRoundingNotice(null)
      }
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!sessao || saving) return
    setError(null)

    const check = validateMonetaryValue(valorRecebidoText, MAX_SESSION_VALUE, {
      disallowZero: true,
    })
    if (check.error || check.value === null) {
      setError(check.error || 'Informe o valor recebido (mínimo R$ 0,01).')
      return
    }

    const parsedDateIso = parseDateBrToIso(dataPagamentoText)
    if (!parsedDateIso) {
      setError('Data do pagamento inválida. Use o formato dd/mm/aaaa.')
      return
    }

    const receivedNow = check.value
    const accumulated = Math.round((jaRecebido + receivedNow) * 100) / 100
    const nextStatus = totalSessao > 0 && accumulated < totalSessao ? 'parcial' : 'pago'
    const storedReceived = totalSessao > 0 ? Math.min(accumulated, totalSessao) : accumulated
    const excessCredit =
      totalSessao > 0 && accumulated > totalSessao
        ? Math.round((accumulated - totalSessao) * 100) / 100
        : 0

    setSaving(true)
    try {
      const { error: updateErr } = await neon
        .from('sessoes')
        .update({
          status_pagamento: nextStatus,
          valor_recebido: storedReceived,
          forma_pagamento: formaPagamento,
          data_pagamento: parsedDateIso,
        })
        .eq('id', sessao.id)

      if (updateErr) throw new Error(updateErr.message)

      if (excessCredit > 0 && paciente?.id) {
        const novoCredito = Math.round((creditoAtual + excessCredit) * 100) / 100
        const { error: credErr } = await neon
          .from('pacientes')
          .update({ credito_saldo: novoCredito })
          .eq('id', paciente.id)
        if (credErr) throw new Error(credErr.message)
      }

      if (psicologo?.id && (nextStatus === 'parcial' || excessCredit > 0 || jaRecebido > 0)) {
        await registrarAuditoriaFinanceira({
          psicologoId: psicologo.id,
          entidade: 'sessao',
          entidadeId: sessao.id,
          acao: excessCredit > 0 ? 'credito' : 'pagamento_parcial',
          descricaoItem: `Pagamento de sessão (${paciente?.nome ?? 'Paciente'})`,
          usuarioNome: psicologo.nome,
          valorAnterior: jaRecebido,
          valorNovo: storedReceived,
          statusAnterior: sessao.status_pagamento,
          statusNovo: nextStatus,
          detalhes:
            excessCredit > 0
              ? `Recebido ${formatCurrency(receivedNow)}; excedente de ${formatCurrency(
                  excessCredit,
                )} adicionado ao crédito do paciente.`
              : nextStatus === 'parcial'
                ? `Pagamento parcial de ${formatCurrency(receivedNow)}; saldo restante ${formatCurrency(
                    Math.max(0, totalSessao - storedReceived),
                  )}.`
                : `Complemento de ${formatCurrency(receivedNow)} quitando a sessão.`,
        })
      }

      const msg =
        excessCredit > 0
          ? `Pagamento confirmado! Excedente de ${formatCurrency(excessCredit)} registrado como crédito do paciente.`
          : nextStatus === 'parcial'
            ? `Pagamento parcial registrado (${formatCurrency(storedReceived)} de ${formatCurrency(
                totalSessao,
              )}). Restam ${formatCurrency(Math.max(0, totalSessao - storedReceived))}.`
            : 'Pagamento integral confirmado com sucesso!'

      onSaved(msg)
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao registrar pagamento.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[2px]">
      <div className="w-full max-w-md overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl">
        <div className="flex items-center justify-between bg-gradient-to-r from-blue-950 to-blue-700 px-6 py-4 text-white">
          <div>
            <h3 className="font-display text-base font-bold">Registrar Pagamento da Sessão</h3>
            <p className="text-xs text-blue-100">
              {maskPatientName(privacyMode, paciente?.nome)} • Valor integral ou parcial
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-blue-100 hover:bg-white/15 cursor-pointer"
            aria-label="Fechar"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4" noValidate>
          {error && (
            <Alert tone="error" title="Confira os dados">
              {error}
            </Alert>
          )}

          <div className="grid grid-cols-3 gap-2 rounded-2xl border border-slate-200 bg-slate-50/80 p-3 text-center">
            <div>
              <p className="text-[10px] font-semibold uppercase text-slate-500">Valor total</p>
              <p className="mt-0.5 text-sm font-bold text-slate-900">
                {maskCurrency(privacyMode, totalSessao)}
              </p>
            </div>
            <div>
              <p className="text-[10px] font-semibold uppercase text-slate-500">Já recebido</p>
              <p className="mt-0.5 text-sm font-bold text-emerald-700">
                {maskCurrency(privacyMode, jaRecebido)}
              </p>
            </div>
            <div>
              <p className="text-[10px] font-semibold uppercase text-slate-500">Restante</p>
              <p className="mt-0.5 text-sm font-bold text-amber-700">
                {maskCurrency(privacyMode, saldoRestante)}
              </p>
            </div>
          </div>

          {creditoAtual > 0 && (
            <div className="flex items-center gap-2 rounded-xl border border-blue-200 bg-blue-50/70 px-3.5 py-2 text-xs text-blue-900">
              <Coins className="h-4 w-4 shrink-0 text-blue-700" />
              <span>
                Crédito atual deste paciente:{' '}
                <strong>{maskCurrency(privacyMode, creditoAtual)}</strong>
              </span>
            </div>
          )}

          <div>
            <Label htmlFor="pay-val">Valor recebido agora (R$) *</Label>
            <Input
              id="pay-val"
              type="text"
              inputMode="decimal"
              placeholder="Ex.: 180,00 ou 1.234,56"
              value={valorRecebidoText}
              onChange={(e) => {
                setValorRecebidoText(e.target.value)
                setRoundingNotice(null)
              }}
              onBlur={handleBlurValor}
              disabled={saving}
              required
            />
            {roundingNotice && (
              <p className="mt-1 text-[11px] font-medium text-blue-700">{roundingNotice}</p>
            )}
          </div>

          {!privacyMode && valorAgora !== null && totalSessao > 0 && (
            <div
              className={
                isParcial
                  ? 'rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-950'
                  : excedenteCredito > 0
                    ? 'rounded-xl border border-blue-200 bg-blue-50 px-3.5 py-2.5 text-xs text-blue-950'
                    : 'rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-950'
              }
            >
              {isParcial ? (
                <>
                  <strong>Pagamento parcial:</strong> o status ficará como <strong>Parcial</strong>{' '}
                  e restará <strong>{formatCurrency(restanteApos)}</strong> em aberto.
                </>
              ) : excedenteCredito > 0 ? (
                <>
                  <strong>Pagamento com crédito:</strong> quita a sessão e registra{' '}
                  <strong>{formatCurrency(excedenteCredito)}</strong> como crédito do paciente.
                </>
              ) : (
                <>
                  <strong>Pagamento integral:</strong> quita totalmente o saldo desta sessão.
                </>
              )}
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <Label htmlFor="pay-forma">Forma de pagamento</Label>
              <Select
                id="pay-forma"
                value={formaPagamento}
                onChange={(e) => setFormaPagamento(e.target.value as FormaPagamentoSessao)}
                disabled={saving}
              >
                <option value="pix">PIX</option>
                <option value="cartao_credito">Cartão de Crédito</option>
                <option value="cartao_debito">Cartão de Débito</option>
                <option value="dinheiro">Dinheiro</option>
                <option value="transferencia">Transferência</option>
                <option value="convenio">Convênio</option>
              </Select>
            </div>
            <div>
              <Label htmlFor="pay-data">Data do pagamento *</Label>
              <Input
                id="pay-data"
                type="text"
                inputMode="numeric"
                maxLength={10}
                placeholder="dd/mm/aaaa"
                value={dataPagamentoText}
                onChange={(e) => setDataPagamentoText(formatDateBrInput(e.target.value))}
                onPaste={(e) => {
                  e.preventDefault()
                  setDataPagamentoText(formatDateBrInput(e.clipboardData.getData('text')))
                }}
                disabled={saving}
                required
              />
            </div>
          </div>

          <div className="flex justify-end gap-2.5 pt-2">
            <Button type="button" variant="outline" onClick={onClose} disabled={saving}>
              Cancelar
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Salvando...
                </>
              ) : (
                <>
                  <CheckCircle2 className="h-4 w-4" />
                  Confirmar pagamento
                </>
              )}
            </Button>
          </div>
        </form>
      </div>
    </div>
  )
}
