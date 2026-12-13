import { getAuthBearerToken, neon } from '@/lib/neon'
import {
  getEffectivePaymentStatus,
  getSessionPendingAmount,
  isAbsenceStatus,
} from '@/lib/sessionBilling'
import { formatShortDatePtBr } from '@/lib/utils'
import type { CanalCobrancaGentil, Paciente, Psicologo, Sessao } from '@/types/database'

export const DEFAULT_GENTLE_BILLING_TEMPLATE =
  'Olá, {nome}! Passando para lembrar do pagamento da sessão do dia {data}, no valor de R$ {valor}. Pode ser por Pix: {chave_pix}. Qualquer dúvida, me chama por aqui. Obrigado(a)!'

export const DEFAULT_GENTLE_BILLING_DAYS_AFTER = 3
export const DEFAULT_GENTLE_BILLING_INTERVAL_DAYS = 7

export interface PendingBillingItem {
  sessao: Sessao
  paciente: Paciente
  valorPendente: number
  diasAtraso: number
  podeCobrarAgora: boolean
  diasParaProximaCobranca: number
  mensagemPronta: string
}

export function getGentleBillingConfig(psicologo: Psicologo | null | undefined) {
  const ativo = psicologo?.cobranca_gentil_ativo !== false
  const emailAtivo = Boolean(psicologo?.cobranca_gentil_email_ativo)
  const diasAposSessao =
    typeof psicologo?.cobranca_gentil_dias_apos_sessao === 'number' &&
    psicologo.cobranca_gentil_dias_apos_sessao >= 1
      ? Math.floor(psicologo.cobranca_gentil_dias_apos_sessao)
      : DEFAULT_GENTLE_BILLING_DAYS_AFTER
  const intervaloDias =
    typeof psicologo?.cobranca_gentil_intervalo_dias === 'number' &&
    psicologo.cobranca_gentil_intervalo_dias >= 1
      ? Math.floor(psicologo.cobranca_gentil_intervalo_dias)
      : DEFAULT_GENTLE_BILLING_INTERVAL_DAYS
  const template =
    (psicologo?.mensagem_cobranca_padrao ?? '').trim() || DEFAULT_GENTLE_BILLING_TEMPLATE

  return {
    ativo,
    emailAtivo,
    diasAposSessao,
    intervaloDias,
    template,
    chavePix: (psicologo?.chave_pix ?? '').trim(),
  }
}

export function formatValueDecimalBr(value: number): string {
  return value.toLocaleString('pt-BR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })
}

export function formatGentleBillingMessage(params: {
  template?: string | null
  patientName: string
  dataHoraIso: string
  valorPendente: number
  chavePix?: string | null
}): string {
  const firstName = params.patientName.trim().split(/\s+/)[0] || 'Paciente'
  const dataStr = formatShortDatePtBr(params.dataHoraIso)
  const valorDecimal = formatValueDecimalBr(params.valorPendente)
  const pixClean = (params.chavePix ?? '').trim()

  let text = (params.template ?? '').trim() || DEFAULT_GENTLE_BILLING_TEMPLATE
  if (!pixClean) {
    // Evita deixar placeholder vazio caso o psicólogo ainda não tenha cadastrado a chave Pix
    text = text
      .replace(/Pode ser por Pix:\s*\{chave_pix\}\.?/gi, 'Caso prefira pagar por Pix, me avise que envio a chave por aqui.')
      .replace(/\{chave_pix\}/gi, '(solicite a chave Pix por aqui)')
  } else {
    text = text.replace(/\{chave_pix\}/gi, pixClean)
  }

  return text
    .replace(/\{nome\}/gi, firstName)
    .replace(/\{data\}/gi, dataStr)
    .replace(/\{valor\}/gi, valorDecimal)
}

/**
 * Avalia uma sessão específica frente às regras exatas da cobrança gentil
 * (cobrança gentil ativa, opt-out do paciente, status elegível, intervalo mínimo e mensagem configurada).
 */
export function evaluateSessionGentleBilling(params: {
  sessao: Sessao
  paciente: Paciente
  psicologo: Psicologo | null | undefined
  nowMs?: number
}): {
  eligible: boolean
  canBillNow: boolean
  daysUntilNext: number
  pendingAmount: number
  message: string
} {
  const { sessao, paciente, psicologo, nowMs = Date.now() } = params
  const cfg = getGentleBillingConfig(psicologo)
  const empty = { eligible: false, canBillNow: false, daysUntilNext: 0, pendingAmount: 0, message: '' }

  if (!cfg.ativo) return empty
  if (paciente.receber_cobranca_gentil === false) return empty

  const isRealizada = sessao.status === 'realizada'
  const isChargedAbsence = isAbsenceStatus(sessao.status) && Boolean(sessao.cobrar_falta)
  if (!isRealizada && !isChargedAbsence) return empty

  const effectivePayStatus = getEffectivePaymentStatus(sessao)
  if (effectivePayStatus !== 'pendente' && effectivePayStatus !== 'parcial') return empty

  const pendingAmount = getSessionPendingAmount(sessao)
  if (pendingAmount <= 0) return empty

  const sessionMs = new Date(sessao.data_hora).getTime()
  if (!Number.isFinite(sessionMs) || sessionMs > nowMs) return empty

  const msPerDay = 24 * 60 * 60 * 1000
  const diasAtraso = Math.floor((nowMs - sessionMs) / msPerDay)
  if (diasAtraso < cfg.diasAposSessao) return empty

  let canBillNow = true
  let daysUntilNext = 0
  if (sessao.ultima_cobranca_em) {
    const lastMs = new Date(sessao.ultima_cobranca_em).getTime()
    if (Number.isFinite(lastMs)) {
      const diffDays = (nowMs - lastMs) / msPerDay
      if (diffDays < cfg.intervaloDias) {
        canBillNow = false
        daysUntilNext = Math.max(1, Math.ceil(cfg.intervaloDias - diffDays))
      }
    }
  }

  const message = formatGentleBillingMessage({
    template: cfg.template,
    patientName: paciente.nome,
    dataHoraIso: sessao.data_hora,
    valorPendente: pendingAmount,
    chavePix: cfg.chavePix,
  })

  return {
    eligible: true,
    canBillNow,
    daysUntilNext,
    pendingAmount,
    message,
  }
}

/**
 * Regra estrita de elegibilidade para cobrança gentil:
 * - Apenas sessões realizadas (ou faltas marcadas explicitamente com cobrar_falta = true).
 * - Nunca cobra sessão cancelada, falta sem cobrança, isenta/social, pacote ou já paga.
 * - Respeita opt-out individual do paciente (receber_cobranca_gentil = false).
 * - Exige pelo menos X dias após a data da sessão (padrão: 3 dias).
 */
export function buildPendingBillingList(params: {
  sessoes: Sessao[]
  pacientesById: Map<string, Paciente>
  psicologo: Psicologo | null | undefined
  nowMs?: number
}): {
  items: PendingBillingItem[]
  totalPendente: number
  prontosParaCobrar: number
} {
  const { sessoes, pacientesById, psicologo, nowMs = Date.now() } = params
  const cfg = getGentleBillingConfig(psicologo)
  if (!cfg.ativo) {
    return { items: [], totalPendente: 0, prontosParaCobrar: 0 }
  }

  const msPerDay = 24 * 60 * 60 * 1000
  const items: PendingBillingItem[] = []

  for (const sessao of sessoes) {
    const isRealizada = sessao.status === 'realizada'
    const isChargedAbsence = isAbsenceStatus(sessao.status) && Boolean(sessao.cobrar_falta)
    if (!isRealizada && !isChargedAbsence) continue

    const effectivePayStatus = getEffectivePaymentStatus(sessao)
    if (effectivePayStatus !== 'pendente' && effectivePayStatus !== 'parcial') continue

    const valorPendente = getSessionPendingAmount(sessao)
    if (valorPendente <= 0) continue

    const paciente = pacientesById.get(sessao.paciente_id)
    if (!paciente) continue
    if (paciente.receber_cobranca_gentil === false) continue

    const sessionMs = new Date(sessao.data_hora).getTime()
    if (!Number.isFinite(sessionMs) || sessionMs > nowMs) continue

    const diasAtraso = Math.floor((nowMs - sessionMs) / msPerDay)
    if (diasAtraso < cfg.diasAposSessao) continue

    let podeCobrarAgora = true
    let diasParaProximaCobranca = 0
    if (sessao.ultima_cobranca_em) {
      const lastMs = new Date(sessao.ultima_cobranca_em).getTime()
      if (Number.isFinite(lastMs)) {
        const diffDays = (nowMs - lastMs) / msPerDay
        if (diffDays < cfg.intervaloDias) {
          podeCobrarAgora = false
          diasParaProximaCobranca = Math.max(1, Math.ceil(cfg.intervaloDias - diffDays))
        }
      }
    }

    const mensagemPronta = formatGentleBillingMessage({
      template: cfg.template,
      patientName: paciente.nome,
      dataHoraIso: sessao.data_hora,
      valorPendente,
      chavePix: cfg.chavePix,
    })

    items.push({
      sessao,
      paciente,
      valorPendente,
      diasAtraso,
      podeCobrarAgora,
      diasParaProximaCobranca,
      mensagemPronta,
    })
  }

  // Ordena estritamente por dias de atraso (maior para menor), sem exceção
  items.sort((a, b) => {
    if (b.diasAtraso !== a.diasAtraso) return b.diasAtraso - a.diasAtraso
    return new Date(a.sessao.data_hora).getTime() - new Date(b.sessao.data_hora).getTime()
  })

  const totalPendente = items.reduce((acc, item) => acc + item.valorPendente, 0)
  const prontosParaCobrar = items.filter((item) => item.podeCobrarAgora).length

  return { items, totalPendente, prontosParaCobrar }
}

/**
 * Registra uma cobrança enviada (WhatsApp manual assistido) na sessão e no histórico do paciente (via RLS).
 */
export async function registrarCobrancaEnviada(params: {
  psicologoId: string
  pacienteId: string
  sessao: Sessao
  canal: CanalCobrancaGentil
  valor: number
  mensagemResumo?: string
}): Promise<{ ok: boolean; error?: string; sentAtIso?: string }> {
  const sentAtIso = new Date().toISOString()
  const nextCount = Number(params.sessao.total_cobrancas_enviadas ?? 0) + 1

  const { error: histErr } = await neon.from('cobrancas_lembretes_historico').insert({
    psicologo_id: params.psicologoId,
    paciente_id: params.pacienteId,
    sessao_id: params.sessao.id,
    canal: params.canal,
    valor: Math.round(params.valor * 100) / 100,
    mensagem_resumo: params.mensagemResumo?.slice(0, 400) ?? null,
    enviado_em: sentAtIso,
  })
  if (histErr) {
    return { ok: false, error: histErr.message }
  }

  const { error: sessErr } = await neon
    .from('sessoes')
    .update({
      ultima_cobranca_em: sentAtIso,
      ultima_cobranca_canal: params.canal,
      total_cobrancas_enviadas: nextCount,
    })
    .eq('id', params.sessao.id)
    .eq('psicologo_id', params.psicologoId)

  if (sessErr) {
    return { ok: false, error: sessErr.message }
  }

  return { ok: true, sentAtIso }
}

/**
 * Dispara envio de cobrança gentil por e-mail pelo backend (para uma sessão ou todas as pendentes do psicólogo logado).
 */
export async function dispararCobrancaGentilEmail(params?: { sessaoId?: string }): Promise<{
  ok: true
  enviados: number
  ignoradosSemEmail: number
  falhas: number
}> {
  const token = await getAuthBearerToken()
  if (!token) {
    throw new Error('Sessão expirada. Faça login novamente.')
  }

  const res = await fetch('/api/cobranca-gentil', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(params?.sessaoId ? { sessaoId: params.sessaoId } : { acao: 'processar_pendentes' }),
  })

  const data = (await res.json().catch(() => null)) as {
    ok?: boolean
    enviados?: number
    ignoradosSemEmail?: number
    falhas?: number
    error?: string
  } | null

  if (!res.ok || !data?.ok) {
    throw new Error(data?.error || 'Não foi possível enviar a cobrança por e-mail agora.')
  }

  return {
    ok: true,
    enviados: Number(data.enviados ?? 0),
    ignoradosSemEmail: Number(data.ignoradosSemEmail ?? 0),
    falhas: Number(data.falhas ?? 0),
  }
}

export function formatShortDayMonthBr(iso: string): string {
  const full = formatShortDatePtBr(iso)
  return full.length >= 5 ? full.slice(0, 5) : full
}
