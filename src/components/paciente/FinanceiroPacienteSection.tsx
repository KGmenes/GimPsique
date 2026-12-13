import { useCallback, useEffect, useMemo, useState } from 'react'
import { CheckCircle2, Clock, Coins, History, Mail, Receipt, Wallet } from 'lucide-react'
import { WhatsAppLogo } from '@/components/brand/SocialIcons'
import { Button } from '@/components/ui/button'
import { Badge, Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { useAuth } from '@/contexts/AuthContext'
import { usePrivacy } from '@/contexts/PrivacyContext'
import { formatShortDayMonthBr } from '@/lib/cobrancaGentil'
import { neon } from '@/lib/neon'
import { maskCurrency } from '@/lib/privacy'
import { emitirReciboSessaoComRegistro } from '@/lib/recibos'
import {
  canEmitirReciboSessao,
  getEffectivePaymentStatus,
  getSessionPendingAmount,
  getSessionReceivedAmount,
  isAbsenceStatus,
  isFutureSession,
  shouldCountSessionAsPending,
  shouldCountSessionAsRecebido,
  shouldIncludeSessionInFinanceiro,
} from '@/lib/sessionBilling'
import { cn, formatShortDatePtBr, formatTimePtBr } from '@/lib/utils'
import type { CobrancaLembreteHistorico, Paciente, ReciboEmitido, Sessao } from '@/types/database'

interface FinanceiroPacienteSectionProps {
  paciente: Paciente
  sessoes: Sessao[]
  onMarcarPago: (sessao: Sessao) => void
}

export function FinanceiroPacienteSection({
  paciente,
  sessoes,
  onMarcarPago,
}: FinanceiroPacienteSectionProps) {
  const { psicologo } = useAuth()
  const { privacyMode } = usePrivacy()
  const [recibos, setRecibos] = useState<ReciboEmitido[]>([])
  const [cobrancasHist, setCobrancasHist] = useState<CobrancaLembreteHistorico[]>([])

  const loadRecibos = useCallback(async () => {
    const [recRes, cobRes] = await Promise.all([
      neon
        .from('recibos_emitidos')
        .select('*')
        .eq('paciente_id', paciente.id)
        .order('emitido_em', { ascending: false }),
      neon
        .from('cobrancas_lembretes_historico')
        .select('*')
        .eq('paciente_id', paciente.id)
        .order('enviado_em', { ascending: false }),
    ])
    if (Array.isArray(recRes.data)) {
      setRecibos(recRes.data as ReciboEmitido[])
    }
    if (Array.isArray(cobRes.data)) {
      setCobrancasHist(cobRes.data as CobrancaLembreteHistorico[])
    }
  }, [paciente.id])

  useEffect(() => {
    void loadRecibos()
  }, [loadRecibos])

  const recibosBySessao = useMemo(() => {
    const map = new Map<string, ReciboEmitido[]>()
    for (const r of recibos) {
      const list = map.get(r.sessao_id) ?? []
      list.push(r)
      map.set(r.sessao_id, list)
    }
    return map
  }, [recibos])

  const billableSessions = useMemo(
    () => sessoes.filter((s) => shouldIncludeSessionInFinanceiro(s)),
    [sessoes],
  )

  const summary = useMemo(() => {
    const nowMs = Date.now()
    let totalPago = 0
    let totalPagoAntecipado = 0
    let totalPendente = 0
    let totalPrevisaoFutura = 0
    for (const s of billableSessions) {
      const future = isFutureSession(s, nowMs)
      if (shouldCountSessionAsRecebido(s)) {
        const rec = getSessionReceivedAmount(s)
        if (future) totalPagoAntecipado += rec
        else totalPago += rec
      }
      if (shouldCountSessionAsPending(s)) {
        const pend = getSessionPendingAmount(s)
        if (future) totalPrevisaoFutura += pend
        else totalPendente += pend
      }
    }
    return {
      totalPago,
      totalPagoAntecipado,
      totalPendente,
      totalPrevisaoFutura,
      credito: Math.max(0, Number(paciente.credito_saldo ?? 0)),
      count: billableSessions.length,
    }
  }, [billableSessions, paciente.credito_saldo])

  async function handleEmitirRecibo(sessao: Sessao) {
    const res = await emitirReciboSessaoComRegistro({
      psicologo,
      paciente,
      sessao,
      privacyMode,
    })
    if (!res.cancelled) {
      void loadRecibos()
    }
  }

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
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
            {summary.totalPagoAntecipado > 0 && (
              <p className="mt-1 text-[11px] font-semibold text-emerald-700">
                + {maskCurrency(privacyMode, summary.totalPagoAntecipado)} antecipado (futuras)
              </p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-5">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Em Aberto (Ocorridas)
            </p>
            <p
              className={cn(
                'mt-2 font-display text-2xl font-bold text-amber-700',
                privacyMode && 'text-slate-400 select-none',
              )}
            >
              {maskCurrency(privacyMode, summary.totalPendente)}
            </p>
            {summary.totalPrevisaoFutura > 0 && (
              <p className="mt-1 text-[11px] font-semibold text-sky-700">
                Previsão futura: {maskCurrency(privacyMode, summary.totalPrevisaoFutura)}
              </p>
            )}
          </CardContent>
        </Card>

        <Card className={summary.credito > 0 ? 'border-blue-200 bg-blue-50/40' : ''}>
          <CardContent className="p-5">
            <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-blue-700">
              <Coins className="h-3.5 w-3.5" />
              Crédito do Paciente
            </p>
            <p
              className={cn(
                'mt-2 font-display text-2xl font-bold text-blue-900',
                privacyMode && 'text-slate-400 select-none',
              )}
            >
              {maskCurrency(privacyMode, summary.credito)}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-5">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Sessões no Extrato
            </p>
            <p className="mt-2 font-display text-2xl font-bold text-slate-900">
              {privacyMode ? '••' : summary.count}
            </p>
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
                const receivedVal = getSessionReceivedAmount(sessao)
                const pendingVal = getSessionPendingAmount(sessao)
                const sessaoRecibos = recibosBySessao.get(sessao.id) ?? []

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
                        {sessao.tratamento_cancelamento === 'manter_receita' && (
                          <span className="ml-2 inline-flex items-center rounded-full bg-blue-50 px-2 py-0.5 text-[11px] font-semibold text-blue-800 ring-1 ring-blue-200">
                            Receita mantida após cancelamento
                          </span>
                        )}
                        {sessao.tratamento_cancelamento === 'estorno' && (
                          <span className="ml-2 inline-flex items-center rounded-full bg-rose-50 px-2 py-0.5 text-[11px] font-semibold text-rose-700 ring-1 ring-rose-200">
                            Estornada
                          </span>
                        )}
                        {sessao.tratamento_cancelamento === 'credito' && (
                          <span className="ml-2 inline-flex items-center rounded-full bg-blue-50 px-2 py-0.5 text-[11px] font-semibold text-blue-800 ring-1 ring-blue-200">
                            Convertida em crédito
                          </span>
                        )}
                        {sessao.ultima_cobranca_em && (
                          <span className="ml-2 inline-flex items-center rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-800 ring-1 ring-amber-200">
                            Cobrança enviada em {formatShortDayMonthBr(sessao.ultima_cobranca_em)}
                          </span>
                        )}
                      </p>
                      <p className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                        <span className="inline-flex items-center gap-1">
                          <Clock className="h-3.5 w-3.5" />
                          {sessao.duracao_minutos} min
                        </span>
                        <span>•</span>
                        <span>
                          {sessao.forma_pagamento
                            ? sessao.forma_pagamento.toUpperCase()
                            : 'Forma não informada'}
                        </span>
                        {effectivePayStatus === 'parcial' && (
                          <span className="font-semibold text-amber-700">
                            • Recebido {maskCurrency(privacyMode, receivedVal)} • Resta{' '}
                            {maskCurrency(privacyMode, pendingVal)}
                          </span>
                        )}
                      </p>
                      {sessaoRecibos.length > 0 && (
                        <div className="mt-1.5 flex flex-wrap gap-1.5">
                          {privacyMode ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-400 ring-1 ring-slate-200 select-none">
                              <Receipt className="h-2.5 w-2.5" />
                              Recibo oculto
                            </span>
                          ) : (
                            sessaoRecibos.map((r) => (
                              <span
                                key={r.id}
                                className={cn(
                                  'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ring-1',
                                  r.eh_retificacao
                                    ? 'bg-amber-50 text-amber-800 ring-amber-200'
                                    : 'bg-slate-50 text-slate-600 ring-slate-200',
                                )}
                              >
                                <Receipt className="h-2.5 w-2.5" />
                                {r.numero_recibo}
                                {r.eh_retificacao ? ` (Retif. v${r.versao})` : ''} •{' '}
                                {formatShortDatePtBr(r.emitido_em)} •{' '}
                                {maskCurrency(privacyMode, Number(r.valor))}
                              </span>
                            ))
                          )}
                        </div>
                      )}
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
                            : effectivePayStatus === 'parcial'
                              ? 'blue'
                              : effectivePayStatus === 'pendente'
                                ? 'amber'
                                : 'slate'
                        }
                      >
                        {effectivePayStatus === 'pago'
                          ? 'Pago'
                          : effectivePayStatus === 'parcial'
                            ? 'Parcial'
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
                          onClick={() => onMarcarPago(sessao)}
                          className="border-emerald-200 text-emerald-700 hover:bg-emerald-50"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          {effectivePayStatus === 'parcial' ? 'Completar pagamento' : 'Registrar pagamento'}
                        </Button>
                      )}

                      {canEmitirReciboSessao(sessao) && (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => void handleEmitirRecibo(sessao)}
                        >
                          <Receipt className="h-3.5 w-3.5" />
                          {sessaoRecibos.length > 0 ? 'Reemitir Recibo' : 'Recibo (PDF)'}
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

      {/* Histórico de cobranças gentis enviadas para este paciente */}
      {cobrancasHist.length > 0 && (
        <Card>
          <CardHeader className="border-b border-slate-100 pb-4">
            <CardTitle className="flex items-center gap-2 text-base">
              <History className="h-4.5 w-4.5 text-amber-700" />
              Histórico de Cobranças Enviadas ({cobrancasHist.length})
            </CardTitle>
          </CardHeader>
          <CardContent className="pt-4">
            <div className="divide-y divide-slate-100">
              {cobrancasHist.map((entry) => (
                <div
                  key={entry.id}
                  className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-xs"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone={entry.canal === 'whatsapp' ? 'emerald' : 'blue'}>
                      {entry.canal === 'whatsapp' ? (
                        <>
                          <WhatsAppLogo variant="color" className="h-3 w-3" />
                          WhatsApp
                        </>
                      ) : (
                        <>
                          <Mail className="h-3 w-3" />
                          E-mail
                        </>
                      )}
                    </Badge>
                    <span className="font-medium text-slate-700">
                      Enviada em {formatShortDatePtBr(entry.enviado_em)} às{' '}
                      {formatTimePtBr(entry.enviado_em)}
                    </span>
                  </div>
                  <span
                    className={cn(
                      'font-semibold text-slate-800',
                      privacyMode && 'text-slate-400 select-none',
                    )}
                  >
                    {maskCurrency(privacyMode, Number(entry.valor))}
                  </span>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  )
}
