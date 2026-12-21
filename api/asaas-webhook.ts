import { randomBytes, timingSafeEqual } from 'node:crypto'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { Pool } from 'pg'

const MAX_BODY_BYTES = 128 * 1024
const CONFIRMED_EVENTS = new Set(['PAYMENT_CONFIRMED', 'PAYMENT_RECEIVED'])
const OVERDUE_EVENTS = new Set(['PAYMENT_OVERDUE', 'PAYMENT_REPROVED_BY_RISK_ANALYSIS'])
const UUID_REF_REGEX = /^gimpsique:([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i

interface VercelLikeRequest extends IncomingMessage {
  body?: unknown
}

interface VercelLikeResponse extends ServerResponse {
  status?: (code: number) => VercelLikeResponse
  json?: (payload: unknown) => void
}

interface AsaasPaymentPayload {
  id?: string
  customer?: string | null
  subscription?: string | null
  paymentLink?: string | null
  value?: number | string | null
  billingType?: string | null
  status?: string | null
  externalReference?: string | null
  paymentDate?: string | null
  confirmedDate?: string | null
}

interface AsaasWebhookBody {
  id?: string
  event?: string
  payment?: AsaasPaymentPayload
}

let cachedPool: Pool | null = null
let cachedConnectionString = ''

function getPool(databaseUrl: string): Pool {
  if (cachedPool && cachedConnectionString === databaseUrl) {
    return cachedPool
  }
  cachedConnectionString = databaseUrl
  cachedPool = new Pool({
    connectionString: databaseUrl,
    max: 5,
    idleTimeoutMillis: 15000,
    connectionTimeoutMillis: 10000,
  })
  return cachedPool
}

function safeTokenEquals(provided: string, expected: string): boolean {
  const a = Buffer.from(provided, 'utf8')
  const b = Buffer.from(expected, 'utf8')
  if (a.length !== b.length) return false
  return timingSafeEqual(a, b)
}

function mapAsaasBillingType(raw: string | null | undefined): string {
  const normalized = (raw || '').trim().toUpperCase()
  if (normalized === 'PIX') return 'pix'
  if (normalized === 'CREDIT_CARD') return 'cartao_credito'
  if (normalized === 'DEBIT_CARD') return 'cartao_debito'
  if (normalized === 'BOLETO') return 'boleto'
  return 'pix'
}

function labelBillingType(forma: string): string {
  if (forma === 'pix') return 'Pix'
  if (forma === 'cartao_credito') return 'Cartão de Crédito'
  if (forma === 'cartao_debito') return 'Cartão de Débito'
  if (forma === 'boleto') return 'Boleto'
  return forma
}

export async function executarAsaasWebhook(params: {
  body: unknown
  headers: IncomingMessage['headers']
  databaseUrl: string | undefined
  webhookToken: string | undefined
}): Promise<{ status: number; payload: Record<string, unknown> }> {
  const { body, headers, databaseUrl, webhookToken } = params

  if (!databaseUrl?.trim()) {
    return { status: 503, payload: { error: 'DATABASE_URL não configurada.' } }
  }

  if (!webhookToken?.trim()) {
    return { status: 503, payload: { error: 'ASAAS_WEBHOOK_TOKEN não configurado.' } }
  }

  const rawHeaderToken = headers['asaas-access-token']
  const providedToken = Array.isArray(rawHeaderToken)
    ? (rawHeaderToken[0] ?? '')
    : (rawHeaderToken ?? '')

  if (!providedToken || !safeTokenEquals(providedToken.trim(), webhookToken.trim())) {
    return { status: 401, payload: { error: 'Token de webhook Asaas inválido.' } }
  }

  if (!body || typeof body !== 'object') {
    return { status: 400, payload: { error: 'Corpo JSON inválido.' } }
  }

  const payload = body as AsaasWebhookBody
  const eventName = typeof payload.event === 'string' ? payload.event.trim().toUpperCase() : ''

  if (!CONFIRMED_EVENTS.has(eventName) && !OVERDUE_EVENTS.has(eventName)) {
    return { status: 200, payload: { ok: true, ignored: true, event: eventName } }
  }

  const payment = payload.payment
  const paymentId = typeof payment?.id === 'string' ? payment.id.trim() : ''
  if (!payment || !paymentId) {
    return { status: 400, payload: { error: 'Payload sem identificador de pagamento.' } }
  }

  const paymentValue = Number(payment.value ?? 0)
  if (!Number.isFinite(paymentValue) || paymentValue <= 0) {
    return { status: 200, payload: { ok: true, ignored: true, reason: 'invalid_value' } }
  }

  const pool = getPool(databaseUrl.trim())
  const client = await pool.connect()

  try {
    await client.query('BEGIN')

    // 1. Resolve qual conta GimPsique realizou o pagamento (link solto sem identificação NUNCA libera acesso)
    let psicologoId: string | null = null
    let matchedCheckoutLink: {
      id: string
      desconto_percent_aplicado: string | number
      consumido: boolean
    } | null = null

    const extRef = typeof payment.externalReference === 'string' ? payment.externalReference.trim() : ''
    const extMatch = extRef.match(UUID_REF_REGEX)
    if (extMatch) {
      psicologoId = extMatch[1]
    }

    const paymentLinkId =
      typeof payment.paymentLink === 'string' && payment.paymentLink.trim()
        ? payment.paymentLink.trim()
        : null

    if (paymentLinkId) {
      const linkRes = await client.query<{
        id: string
        psicologo_id: string
        desconto_percent_aplicado: string | number
        consumido: boolean
      }>(
        `SELECT id, psicologo_id, desconto_percent_aplicado, consumido
         FROM public.asaas_checkout_links
         WHERE payment_link_id = $1
         LIMIT 1`,
        [paymentLinkId],
      )
      if (linkRes.rows[0]) {
        matchedCheckoutLink = linkRes.rows[0]
        if (!psicologoId) {
          psicologoId = linkRes.rows[0].psicologo_id
        }
      }
    }

    // Fallback para renovações automáticas de assinatura já vinculada a esta conta
    if (!psicologoId && typeof payment.subscription === 'string' && payment.subscription.trim()) {
      const subRes = await client.query<{ id: string }>(
        `SELECT id FROM public.psicologos WHERE asaas_subscription_id = $1 LIMIT 1`,
        [payment.subscription.trim()],
      )
      if (subRes.rows[0]) psicologoId = subRes.rows[0].id
    }

    if (!psicologoId && typeof payment.customer === 'string' && payment.customer.trim()) {
      const cusRes = await client.query<{ id: string }>(
        `SELECT id FROM public.psicologos WHERE asaas_customer_id = $1 LIMIT 1`,
        [payment.customer.trim()],
      )
      if (cusRes.rows[0]) psicologoId = cusRes.rows[0].id
    }

    if (!psicologoId) {
      await client.query('ROLLBACK')
      console.warn('[GimPsique /api/asaas-webhook] Pagamento sem identificação ignorado:', paymentId)
      return { status: 200, payload: { ok: true, matched: false } }
    }

    // Confirma que a conta existe e bloqueia a linha para evitar condição de corrida
    const profRes = await client.query<{
      id: string
      email: string
      paid_until: string | null
      desconto_proxima_fatura_percent: string | number
      asaas_customer_id: string | null
      asaas_subscription_id: string | null
    }>(
      `SELECT id, email, paid_until, desconto_proxima_fatura_percent,
              asaas_customer_id, asaas_subscription_id
       FROM public.psicologos
       WHERE id = $1 AND role = 'psicologo'
       FOR UPDATE`,
      [psicologoId],
    )

    const prof = profRes.rows[0]
    if (!prof) {
      await client.query('ROLLBACK')
      return { status: 200, payload: { ok: true, matched: false } }
    }

    // 1B. Se for aviso de pagamento atrasado/falho em clínica centralizada, avisa a conta principal
    //     antes de pausar qualquer acesso da equipe!
    if (OVERDUE_EVENTS.has(eventName)) {
      await client.query(
        `UPDATE public.clinicas
         SET aviso_pagamento_falho_em = NOW(), updated_at = NOW()
         WHERE dono_psicologo_id = $1 AND modo_cobranca = 'centralizada'`,
        [prof.id],
      )
      await client.query(
        `INSERT INTO public.assinatura_eventos
           (psicologo_id, tipo, descricao, valor, external_event_id, metadata)
         VALUES ($1, 'pagamento_pendente', $2, $3, $4, $5::jsonb)
         ON CONFLICT (external_event_id) DO NOTHING`,
        [
          prof.id,
          'Pagamento pendente/falho no Asaas. A conta principal foi avisada antes de pausar qualquer acesso.',
          paymentValue,
          `asaas:overdue:${paymentId}`,
          JSON.stringify({ asaas_event: eventName, asaas_payment_id: paymentId }),
        ],
      )
      await client.query('COMMIT')
      return { status: 200, payload: { ok: true, overdue_notified: true, psicologoId: prof.id } }
    }

    // 2. Idempotência garantida por UNIQUE(external_event_id) baseado no payment.id do Asaas:
    //    mesmo que o Asaas envie PAYMENT_CONFIRMED e depois PAYMENT_RECEIVED (ou reenvie o webhook),
    //    o acesso só é estendido UMA única vez por pagamento!
    const idempotencyKey = `asaas:payment:${paymentId}`
    const formaPagamento = mapAsaasBillingType(payment.billingType)
    const formaLabel = labelBillingType(formaPagamento)

    const insertEventRes = await client.query<{ id: string }>(
      `INSERT INTO public.assinatura_eventos
         (psicologo_id, tipo, descricao, valor, forma_pagamento, dias_adicionados, external_event_id, metadata)
       VALUES ($1, 'pagamento_confirmado', $2, $3, $4, 30, $5, $6::jsonb)
       ON CONFLICT (external_event_id) DO NOTHING
       RETURNING id`,
      [
        prof.id,
        `Pagamento confirmado via Asaas (${formaLabel}) — R$ ${paymentValue
          .toFixed(2)
          .replace('.', ',')} (+30 dias de acesso)`,
        paymentValue,
        formaPagamento,
        idempotencyKey,
        JSON.stringify({
          asaas_event_id: payload.id ?? null,
          asaas_event: eventName,
          asaas_payment_id: paymentId,
          asaas_customer_id: payment.customer ?? null,
          asaas_subscription_id: payment.subscription ?? null,
          asaas_payment_link: paymentLinkId,
        }),
      ],
    )

    if (insertEventRes.rows.length === 0) {
      await client.query('ROLLBACK')
      return { status: 200, payload: { ok: true, duplicate: true, paymentId } }
    }

    // 3. Estende paid_until em +30 dias a partir de hoje ou do paid_until atual (o que for maior)
    const updateRes = await client.query<{ paid_until: string }>(
      `UPDATE public.psicologos
       SET
         paid_until = GREATEST(COALESCE(paid_until, NOW()), NOW()) + INTERVAL '30 days',
         status_assinatura = 'ativa',
         status_conta = 'ativo',
         desconto_proxima_fatura_percent = 0,
         asaas_customer_id = COALESCE(NULLIF($2, ''), asaas_customer_id),
         asaas_subscription_id = COALESCE(NULLIF($3, ''), asaas_subscription_id),
         updated_at = NOW()
       WHERE id = $1
       RETURNING paid_until`,
      [prof.id, payment.customer ?? '', payment.subscription ?? ''],
    )

    const newPaidUntil = updateRes.rows[0]?.paid_until ?? null

    // 3B. Se o pagador é conta principal de clínica em modo centralizado, estende paid_until de todos
    //     os psicólogos afiliados ativos e aplica eventual troca agendada de modo na virada de ciclo!
    const clinicOwned = await client.query<{
      id: string
      modo_cobranca: string
      proximo_modo_cobranca: string | null
    }>(
      `SELECT id, modo_cobranca, proximo_modo_cobranca
       FROM public.clinicas
       WHERE dono_psicologo_id = $1
       FOR UPDATE`,
      [prof.id],
    )
    if (clinicOwned.rows[0]) {
      const cl = clinicOwned.rows[0]
      if (cl.modo_cobranca === 'centralizada' && newPaidUntil) {
        await client.query(
          `UPDATE public.psicologos p
           SET paid_until = GREATEST(COALESCE(p.paid_until, $1::timestamptz), $1::timestamptz),
               status_assinatura = 'ativa',
               status_conta = 'ativo',
               updated_at = NOW()
           FROM public.clinica_membros m
           WHERE m.clinica_id = $2
             AND m.psicologo_id = p.id
             AND m.status = 'ativo'
             AND m.papel = 'psicologo_afiliado'`,
          [newPaidUntil, cl.id],
        )
      }
      await client.query(
        `UPDATE public.clinicas
         SET aviso_pagamento_falho_em = NULL,
             modo_cobranca = COALESCE(proximo_modo_cobranca, modo_cobranca),
             proximo_modo_cobranca = NULL,
             proximo_modo_vigencia_em = NULL,
             updated_at = NOW()
         WHERE id = $1`,
        [cl.id],
      )
    }

    // 4. Consome desconto de uso único, se havia desconto ativo/aplicado nesta fatura
    const linkDiscount = Number(matchedCheckoutLink?.desconto_percent_aplicado ?? 0)
    const profileDiscount = Number(prof.desconto_proxima_fatura_percent ?? 0)
    const appliedDiscount = linkDiscount > 0 ? linkDiscount : profileDiscount

    if (matchedCheckoutLink && !matchedCheckoutLink.consumido) {
      await client.query(
        `UPDATE public.asaas_checkout_links SET consumido = TRUE WHERE id = $1`,
        [matchedCheckoutLink.id],
      )
    }

    if (appliedDiscount > 0) {
      await client.query(
        `INSERT INTO public.assinatura_eventos
           (psicologo_id, tipo, descricao, desconto_percent, valor, external_event_id, metadata)
         VALUES ($1, 'desconto_usado', $2, $3, $4, $5, $6::jsonb)
         ON CONFLICT (external_event_id) DO NOTHING`,
        [
          prof.id,
          `Desconto de ${appliedDiscount}% utilizado na fatura Asaas (próximas faturas voltam ao preço cheio de R$ 49,00)`,
          appliedDiscount,
          paymentValue,
          `asaas:discount:${paymentId}`,
          JSON.stringify({ asaas_payment_id: paymentId }),
        ],
      )
    }

    // 5. Espelha pagamento na tabela cobrancas_assinatura (Financeiro SaaS do dono)
    const payDateIso =
      typeof payment.paymentDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(payment.paymentDate)
        ? payment.paymentDate
        : new Date().toISOString().slice(0, 10)
    const competencia = payDateIso.slice(0, 7)
    const receiptSuffix = randomBytes(2).toString('hex').toUpperCase()
    const numeroRecibo = `GIMP-${competencia.replace('-', '')}-AS-${receiptSuffix}`

    await client.query(
      `INSERT INTO public.cobrancas_assinatura
         (psicologo_id, competencia, descricao, valor, data_vencimento, data_pagamento, status, forma_pagamento, numero_recibo, observacoes)
       VALUES ($1, $2, $3, $4, $5, $5, 'pago', $6, $7, $8)`,
      [
        prof.id,
        competencia,
        appliedDiscount > 0
          ? `Assinatura Mensal GimPsique — Asaas (${appliedDiscount}% OFF)`
          : 'Assinatura Mensal GimPsique — Asaas',
        paymentValue,
        payDateIso,
        formaPagamento,
        numeroRecibo,
        `Confirmado automaticamente via webhook Asaas (${paymentId})`,
      ],
    )

    await client.query('COMMIT')
    return {
      status: 200,
      payload: {
        ok: true,
        processed: true,
        paymentId,
        psicologoId: prof.id,
        paidUntil: newPaidUntil,
      },
    }
  } catch (err) {
    await client.query('ROLLBACK').catch(() => undefined)
    console.error('[GimPsique /api/asaas-webhook] Erro ao processar webhook:', err)
    return { status: 500, payload: { error: 'Erro interno ao processar webhook Asaas.' } }
  } finally {
    client.release()
  }
}

function sendJson(res: VercelLikeResponse, statusCode: number, payload: Record<string, unknown>) {
  res.setHeader('Cache-Control', 'no-store, max-age=0')
  res.setHeader('Pragma', 'no-cache')
  res.setHeader('X-Content-Type-Options', 'nosniff')
  if (typeof res.status === 'function' && typeof res.json === 'function') {
    const withStatus = res.status(statusCode)
    if (typeof withStatus.json === 'function') {
      withStatus.json(payload)
      return
    }
  }
  res.statusCode = statusCode
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  res.end(JSON.stringify(payload))
}

async function readJsonBody(req: VercelLikeRequest): Promise<unknown> {
  if (req.body !== undefined) {
    if (typeof req.body === 'string') {
      if (Buffer.byteLength(req.body, 'utf8') > MAX_BODY_BYTES) {
        throw new Error('PAYLOAD_TOO_LARGE')
      }
      return JSON.parse(req.body) as unknown
    }
    return req.body
  }

  const chunks: Buffer[] = []
  let totalBytes = 0
  for await (const chunk of req) {
    const buf = typeof chunk === 'string' ? Buffer.from(chunk) : (chunk as Buffer)
    totalBytes += buf.length
    if (totalBytes > MAX_BODY_BYTES) {
      throw new Error('PAYLOAD_TOO_LARGE')
    }
    chunks.push(buf)
  }
  const raw = Buffer.concat(chunks).toString('utf8').trim()
  if (!raw) return null
  return JSON.parse(raw) as unknown
}

export default async function handler(req: VercelLikeRequest, res: VercelLikeResponse) {
  if (req.method === 'OPTIONS') {
    res.statusCode = 204
    res.end()
    return
  }

  if (req.method !== 'POST') {
    sendJson(res, 405, { error: 'Método não permitido. Use POST.' })
    return
  }

  let body: unknown
  try {
    body = await readJsonBody(req)
  } catch (err) {
    if (err instanceof Error && err.message === 'PAYLOAD_TOO_LARGE') {
      sendJson(res, 413, { error: 'Payload excede o limite permitido.' })
      return
    }
    sendJson(res, 400, { error: 'JSON inválido no corpo da requisição.' })
    return
  }

  const result = await executarAsaasWebhook({
    body,
    headers: req.headers,
    databaseUrl: process.env.DATABASE_URL,
    webhookToken: process.env.ASAAS_WEBHOOK_TOKEN,
  })
  sendJson(res, result.status, result.payload)
}
