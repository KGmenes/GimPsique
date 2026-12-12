import type { Sessao, SessaoStatus } from '@/types/database'

export function isAbsenceStatus(status: SessaoStatus): boolean {
  return status === 'falta' || status === 'falta_justificada'
}

export function isNonBillableStatus(status: SessaoStatus): boolean {
  return status === 'cancelada' || status === 'remarcada'
}

/**
 * Determina se uma sessão gera cobrança financeira.
 * - Sessões canceladas ou remarcadas nunca geram cobrança.
 * - Sessões com falta (justificada ou não) só geram cobrança se o psicólogo
 *   marcar explicitamente `cobrar_falta = true` (desligado por padrão).
 * - Sessões agendadas ou realizadas seguem o fluxo financeiro normal.
 */
export function isSessaoCobravel(
  sessao: Pick<Sessao, 'status' | 'cobrar_falta'>,
): boolean {
  if (isNonBillableStatus(sessao.status)) return false
  if (isAbsenceStatus(sessao.status)) return Boolean(sessao.cobrar_falta)
  return true
}

/**
 * Retorna true apenas se o valor pendente da sessão deve entrar no total "A receber".
 */
export function shouldCountSessionAsPending(
  sessao: Pick<Sessao, 'status' | 'cobrar_falta' | 'status_pagamento'>,
): boolean {
  return sessao.status_pagamento === 'pendente' && isSessaoCobravel(sessao)
}

/**
 * Retorna true se o valor pago da sessão deve entrar no total "Recebido".
 */
export function shouldCountSessionAsRecebido(
  sessao: Pick<Sessao, 'status' | 'cobrar_falta' | 'status_pagamento'>,
): boolean {
  if (sessao.status_pagamento !== 'pago') return false
  if (sessao.status === 'cancelada') return false
  return true
}

/**
 * Retorna true se a sessão deve constar no extrato financeiro do consultório/paciente.
 */
export function shouldIncludeSessionInFinanceiro(
  sessao: Pick<Sessao, 'status' | 'cobrar_falta' | 'status_pagamento'>,
): boolean {
  if (sessao.status === 'cancelada') return false
  if (isSessaoCobravel(sessao)) return true
  // Preserva no histórico apenas se já foi efetivamente paga anteriormente
  return sessao.status_pagamento === 'pago'
}

/**
 * Sessões isentas/sociais ou com valor R$ 0,00 (ou não cobráveis) não geram recibo de pagamento.
 */
export function canEmitirReciboSessao(
  sessao: Pick<Sessao, 'status' | 'cobrar_falta' | 'status_pagamento' | 'valor'>,
): boolean {
  if (sessao.status_pagamento === 'isento') return false
  const valor = Number(sessao.valor ?? 0)
  if (!Number.isFinite(valor) || valor <= 0) return false
  if (!isSessaoCobravel(sessao) && sessao.status_pagamento !== 'pago') return false
  return true
}
