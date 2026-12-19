import type { Sessao, SessaoStatus, StatusPagamentoSessao } from '@/types/database'

export function isAbsenceStatus(status: SessaoStatus): boolean {
  return status === 'falta' || status === 'falta_justificada'
}

export function isNonBillableStatus(status: SessaoStatus): boolean {
  return status === 'cancelada' || status === 'remarcada' || status === 'aguardando_confirmacao'
}

/**
 * Retorna true se a data/hora da sessão ainda está no futuro em relação ao momento atual.
 * Usado para separar claramente valores realizados/ocorridos de previsões ou pagamentos antecipados.
 */
export function isFutureSession(
  sessao: Pick<Sessao, 'data_hora'>,
  nowMs = Date.now(),
): boolean {
  const ms = new Date(sessao.data_hora).getTime()
  return Number.isFinite(ms) && ms > nowMs
}

/**
 * Normaliza o status de pagamento efetivo da sessão:
 * sessões antigas com valor R$ 0,00 marcadas como "pendente" são tratadas como "isento",
 * igual às novas sessões gratuitas.
 */
export function getEffectivePaymentStatus(
  sessao: Pick<Sessao, 'status_pagamento' | 'valor' | 'valor_recebido'>,
): StatusPagamentoSessao {
  if (sessao.status_pagamento === 'isento') return 'isento'
  if (sessao.status_pagamento === 'parcial') return 'parcial'
  if (
    sessao.status_pagamento === 'pendente' &&
    sessao.valor !== null &&
    sessao.valor !== undefined &&
    Number(sessao.valor) <= 0
  ) {
    return 'isento'
  }
  return sessao.status_pagamento
}

/**
 * Valor efetivamente recebido na sessão (suporta pagamento integral e parcial).
 */
export function getSessionReceivedAmount(
  sessao: Pick<
    Sessao,
    'status' | 'status_pagamento' | 'valor' | 'valor_recebido' | 'tratamento_cancelamento'
  >,
): number {
  if (sessao.tratamento_cancelamento === 'estorno' || sessao.tratamento_cancelamento === 'credito') {
    return 0
  }
  const effective = getEffectivePaymentStatus(sessao)
  const total = Math.max(0, Number(sessao.valor ?? 0))
  if (effective === 'pago') {
    const rec = sessao.valor_recebido
    if (rec !== null && rec !== undefined && Number.isFinite(Number(rec))) {
      return Math.max(0, Number(rec))
    }
    return total
  }
  if (effective === 'parcial') {
    const rec = Number(sessao.valor_recebido ?? 0)
    return Number.isFinite(rec) ? Math.max(0, Math.min(rec, total || rec)) : 0
  }
  return 0
}

/**
 * Saldo ainda pendente (A Receber) na sessão.
 */
export function getSessionPendingAmount(
  sessao: Pick<
    Sessao,
    'status' | 'cobrar_falta' | 'status_pagamento' | 'valor' | 'valor_recebido' | 'tratamento_cancelamento'
  >,
): number {
  if (!isSessaoCobravel(sessao)) return 0
  const effective = getEffectivePaymentStatus(sessao)
  const total = Math.max(0, Number(sessao.valor ?? 0))
  if (effective === 'pendente') return total
  if (effective === 'parcial') {
    return Math.max(0, Math.round((total - getSessionReceivedAmount(sessao)) * 100) / 100)
  }
  return 0
}

/**
 * Determina se uma sessão gera cobrança financeira.
 * - Sessões canceladas ou remarcadas nunca geram nova cobrança.
 * - Sessões com falta (justificada ou não) só geram cobrança se o psicólogo
 *   marcar explicitamente `cobrar_falta = true` (desligado por padrão).
 * - Sessões agendadas ou realizadas seguem o fluxo financeiro normal.
 */
export function isSessaoCobravel(sessao: Pick<Sessao, 'status' | 'cobrar_falta'>): boolean {
  if (isNonBillableStatus(sessao.status)) return false
  if (isAbsenceStatus(sessao.status)) return Boolean(sessao.cobrar_falta)
  return true
}

/**
 * Retorna true se a sessão possui saldo pendente (integral ou restante de pagamento parcial).
 */
export function shouldCountSessionAsPending(
  sessao: Pick<
    Sessao,
    'status' | 'cobrar_falta' | 'status_pagamento' | 'valor' | 'valor_recebido' | 'tratamento_cancelamento'
  >,
): boolean {
  return getSessionPendingAmount(sessao) > 0
}

/**
 * Retorna true se o valor pago/parcial da sessão deve entrar no total "Recebido".
 * Preserva receitas mantidas explicitamente após cancelamento (`tratamento_cancelamento === 'manter_receita'`).
 */
export function shouldCountSessionAsRecebido(
  sessao: Pick<
    Sessao,
    'status' | 'cobrar_falta' | 'status_pagamento' | 'valor' | 'valor_recebido' | 'tratamento_cancelamento'
  >,
): boolean {
  if (sessao.tratamento_cancelamento === 'estorno' || sessao.tratamento_cancelamento === 'credito') {
    return false
  }
  const effective = getEffectivePaymentStatus(sessao)
  if (effective !== 'pago' && effective !== 'parcial') return false
  if (sessao.status === 'cancelada' && sessao.tratamento_cancelamento !== 'manter_receita') {
    return false
  }
  return getSessionReceivedAmount(sessao) > 0
}

/**
 * Retorna true se a sessão deve constar no extrato financeiro do consultório/paciente.
 */
export function shouldIncludeSessionInFinanceiro(
  sessao: Pick<
    Sessao,
    'status' | 'cobrar_falta' | 'status_pagamento' | 'valor' | 'valor_recebido' | 'tratamento_cancelamento'
  >,
): boolean {
  if (sessao.tratamento_cancelamento === 'manter_receita') return true
  if (sessao.tratamento_cancelamento === 'estorno' || sessao.tratamento_cancelamento === 'credito') {
    return true
  }
  if (sessao.status === 'cancelada') return false
  if (isSessaoCobravel(sessao)) return true
  return shouldCountSessionAsRecebido(sessao)
}

/**
 * Recibo de pagamento só pode ser emitido para sessões efetivamente PAGAS (ou com pagamento parcial recebido > 0),
 * nunca para pendente, isento, estornada ou R$ 0,00.
 */
export function canEmitirReciboSessao(
  sessao: Pick<
    Sessao,
    'status' | 'cobrar_falta' | 'status_pagamento' | 'valor' | 'valor_recebido' | 'tratamento_cancelamento'
  >,
): boolean {
  if (sessao.tratamento_cancelamento === 'estorno' || sessao.tratamento_cancelamento === 'credito') {
    return false
  }
  if (sessao.status === 'cancelada' && sessao.tratamento_cancelamento !== 'manter_receita') {
    return false
  }
  const effective = getEffectivePaymentStatus(sessao)
  if (effective !== 'pago' && effective !== 'parcial') return false
  return getSessionReceivedAmount(sessao) > 0
}

/**
 * Texto fiel ao fato para descrição do recibo:
 * - falta cobrada
 * - pagamento antecipado (sessão futura ainda não realizada)
 * - sessão realizada
 * - pagamento mantido após cancelamento
 */
export function getReciboMotivoSessao(
  sessao: Pick<Sessao, 'status' | 'data_hora' | 'status_pagamento' | 'tratamento_cancelamento'>,
): 'sessao_realizada' | 'falta_cobrada' | 'pagamento_antecipado' | 'cancelamento_mantido' {
  if (sessao.status === 'cancelada' && sessao.tratamento_cancelamento === 'manter_receita') {
    return 'cancelamento_mantido'
  }
  if (isAbsenceStatus(sessao.status)) {
    return 'falta_cobrada'
  }
  const sessionMs = new Date(sessao.data_hora).getTime()
  if (sessao.status !== 'realizada' && Number.isFinite(sessionMs) && sessionMs > Date.now()) {
    return 'pagamento_antecipado'
  }
  return 'sessao_realizada'
}

/**
 * Declaração de comparecimento só pode ser emitida para sessões efetivamente REALIZADAS
 * e cuja data/hora já aconteceu (nunca para sessão futura, falta, remarcada ou cancelada).
 */
export function canEmitirDeclaracaoSessao(
  sessao: Pick<Sessao, 'status' | 'data_hora'>,
  nowMs = Date.now(),
): boolean {
  if (sessao.status !== 'realizada') return false
  if (isFutureSession(sessao, nowMs)) return false
  return true
}

/**
 * Motivo simples em português quando uma sessão não pode gerar Declaração de Comparecimento.
 */
export function getDeclaracaoBloqueioMotivo(
  sessao: Pick<Sessao, 'status' | 'data_hora'>,
  nowMs = Date.now(),
): string | null {
  if (sessao.status === 'cancelada') {
    return 'Não é possível emitir declaração para uma sessão cancelada.'
  }
  if (isAbsenceStatus(sessao.status)) {
    return 'Não é possível emitir declaração para uma sessão com falta.'
  }
  if (isFutureSession(sessao, nowMs)) {
    return 'Não é possível emitir declaração para uma sessão que ainda não aconteceu.'
  }
  if (sessao.status !== 'realizada') {
    return 'A Declaração de Comparecimento só pode ser emitida depois que a sessão for marcada como Realizada.'
  }
  return null
}
