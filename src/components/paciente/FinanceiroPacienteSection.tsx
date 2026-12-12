import { useMemo } from 'react'
import { CheckCircle2, Clock, Receipt, Wallet } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge, Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { useAuth } from '@/contexts/AuthContext'
import { usePrivacy } from '@/contexts/PrivacyContext'
import { maskCurrency } from '@/lib/privacy'
import { printReciboSessao } from '@/lib/printDocuments'
import {
  canEmitirReciboSessao,
  getEffectivePaymentStatus,
  isAbsenceStatus,
  shouldCountSessionAsPending,
  shouldCountSessionAsRecebido,
  shouldIncludeSessionInFinanceiro,
} from '@/lib/sessionBilling'
import { cn, formatShortDatePtBr, formatTimePtBr } from '@/lib/utils'
import type { Paciente, Sessao } from '@/types/database'

interface FinanceiroPacienteSectionProps {
  paciente: Paciente
  sessoes: Sessao[]
  onMarcarPago: (sessao: Sessao) => Promise<void>
}

export function FinanceiroPacienteSection({
  paciente,
  sessoes,
  onMarcarPago,
}: FinanceiroPacienteSectionProps) {
  const { psicologo } = useAuth()
  const { privacyMode } = usePrivacy()

  const billableSessions = useMemo(
    () => sessoes.filter((s) => shouldIncludeSessionInFinanceiro(s)),
    [sessoes],
  )

  const summary = useMemo(() => {
    let totalPago = 0
    let totalPendente = 0
    for (const s of billableSessions) {
      const val = Number(s.valor ?? 0)
      if (shouldCountSessionAsRecebido(s)) totalPago += val
      if (shouldCountSessionAsPending(s)) totalPendente += val
    }
    return { totalPago, totalPendente, count: billableSessions.length }
  }, [billableSessions])

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Card>
          <CardContent className="p-5">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Total Pago
            </p>
            <p
              className={cn(
                'mt-2 font-display text-2xl font-bold text-emerald-700',
                privacyMode && 'text-slate-400 select-none',
              )}
            >
              {maskCurrency(privacyMode, summary.totalPago)}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-5">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Em Aberto (Pendente)
            </p>
            <p
              className={cn(
                'mt-2 font-display text-2xl font-bold text-amber-700',
                privacyMode && 'text-slate-400 select-none',
              )}
            >
              {maskCurrency(privacyMode, summary.totalPendente)}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-5">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Sessões Registradas
            </p>
            <p className="mt-2 font-display text-2xl font-bold text-blue-900">{summary.count}</p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader className="border-b border-slate-100 pb-4">
          <CardTitle className="flex items-center gap-2 text-base">
            <Wallet className="h-5 w-5 text-blue-700" />
            Histórico Financeiro das Sessões
          </CardTitle>
        </CardHeader>

        <CardContent className="pt-4">
          {billableSessions.length === 0 ? (
            <div className="py-10 text-center text-sm text-slate-500">
              Nenhuma sessão faturável registrada para este paciente ainda.
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {billableSessions.map((sessao) => {
                const effectivePayStatus = getEffectivePaymentStatus(sessao)
                return (
                <div
                  key={sessao.id}
                  className="flex flex-col gap-3 py-3.5 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div>
                    <p className="text-sm font-semibold text-slate-900">
                      Sessão em {formatShortDatePtBr(sessao.data_hora)} às{' '}
                      {formatTimePtBr(sessao.data_hora)}
                      {isAbsenceStatus(sessao.status) && sessao.cobrar_falta && (
                        <span className="ml-2 inline-flex items-center rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-800 ring-1 ring-amber-200">
                          Falta cobrada
                        </span>
                      )}
                    </p>
                    <p className="mt-0.5 flex items-center gap-2 text-xs text-slate-500">
                      <Clock className="h-3.5 w-3.5" />
                      {sessao.duracao_minutos} min •{' '}
                      {sessao.forma_pagamento ? sessao.forma_pagamento.toUpperCase() : 'Forma não informada'}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5">
                    <span
                      className={cn(
                        'font-display text-sm font-bold text-slate-900',
                        privacyMode && 'text-slate-400 select-none',
                      )}
                    >
                      {maskCurrency(privacyMode, Number(sessao.valor ?? 0))}
                    </span>

                    <Badge
                      tone={
                        effectivePayStatus === 'pago'
                          ? 'emerald'
                          : effectivePayStatus === 'pendente'
                            ? 'amber'
                            : 'slate'
                      }
                    >
                      {effectivePayStatus === 'pago'
                        ? 'Pago'
                        : effectivePayStatus === 'pendente'
                          ? 'Pendente'
                          : effectivePayStatus === 'pacote'
                            ? 'Pacote'
                            : 'Isento'}
                    </Badge>

                    {shouldCountSessionAsPending(sessao) && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => void onMarcarPago(sessao)}
                        className="border-emerald-200 text-emerald-700 hover:bg-emerald-50"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Marcar como Pago
                      </Button>
                    )}

                    {canEmitirReciboSessao(sessao) && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => printReciboSessao({ psicologo, paciente, sessao })}
                      >
                        <Receipt className="h-3.5 w-3.5" />
                        Recibo (PDF)
                      </Button>
                    )}
                  </div>
                </div>
                )
              })}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
