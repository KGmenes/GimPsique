import type { IncomingMessage, ServerResponse } from 'node:http'
import { Pool } from 'pg'

const MAX_BODY_BYTES = 16 * 1024
const DEFAULT_PLAN_PRICE = 49.0

interface VercelLikeRequest extends IncomingMessage {
  body?: unknown
}

interface VercelLikeResponse extends ServerResponse {
  status?: (code: number) => VercelLikeResponse
  json?: (payload: unknown) => void
}

interface PsicologoCheckoutRow {
  id: string
  auth_user_id: string
  nome: string
  email: string
  valor_mensalidade: string | number | null
  desconto_proxima_fatura_percent: string | number | null
  status_conta: string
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

function getAsaasBaseUrl(asaasEnv: string | undefined): string {
  const normalized = (asaasEnv || 'production').trim().toLowerCase()
  if (normalized === 'sandbox') {
    return 'https://api-sandbox.asaas.com/v3'
  }
  return 'https://api.asaas.com/v3'
}

async function resolveAuthenticatedUserId(
  authHeader: string | string[] | undefined,
  neonDataApiUrl: string | undefined,
): Promise<string | null> {
  const rawHeader = Array.isArray(authHeader) ? authHeader[0] : authHeader
  if (!rawHeader || !rawHeader.startsWith('Bearer ')) return null
  const token = rawHeader.slice('Bearer '.length).trim()
  if (!token || token.split('.').length !== 3) return null

  const baseUrl = neonDataApiUrl?.trim().replace(/\/+$/, '')
  if (!baseUrl) return null

  try {
    const response = await fetch(`${baseUrl}/psicologos?select=id,auth_user_id&limit=1`, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/json',
      },
    })
    if (!response.ok) return null
    const rows = (await response.json()) as { auth_user_id?: string }[]
    if (!Array.isArray(rows) || rows.length === 0 || !rows[0]?.auth_user_id) {
      return null
    }
    return rows[0].auth_user_id
  } catch {
    return null
  }
}

export async function executarCriarCheckoutAsaas(params: {
  authHeader: string | string[] | undefined
  originHeader?: string | string[] | undefined
  databaseUrl: string | undefined
  neonDataApiUrl: string | undefined
  asaasApiKey: string | undefined
  asaasEnv: string | undefined
  appUrl: string | undefined
}): Promise<{ status: number; payload: Record<string, unknown> }> {
  const {
    authHeader,
    originHeader,
    databaseUrl,
    neonDataApiUrl,
    asaasApiKey,
    asaasEnv,
    appUrl,
  } = params

  if (!databaseUrl?.trim()) {
    return {
      status: 503,
      payload: { error: 'Banco de dados não configurado no servidor.' },
    }
  }

  if (!asaasApiKey?.trim()) {
    return {
      status: 503,
      payload: {
        error:
          'O pagamento online via Asaas ainda está sendo ativado. Fale com o suporte no WhatsApp para liberar seu acesso.',
      },
    }
  }

  const authUserId = await resolveAuthenticatedUserId(authHeader, neonDataApiUrl)
  if (!authUserId) {
    return {
      status: 401,
      payload: { error: 'Sessão não autenticada. Faça login novamente.' },
    }
  }

  const pool = getPool(databaseUrl.trim())
  const { rows } = await pool.query<PsicologoCheckoutRow>(
    `SELECT id, auth_user_id, nome, email, valor_mensalidade,
            desconto_proxima_fatura_percent, status_conta
     FROM public.psicologos
     WHERE auth_user_id = $1
     LIMIT 1`,
    [authUserId],
  )

  const psicologo = rows[0]
  if (!psicologo) {
    return {
      status: 404,
      payload: { error: 'Conta profissional não encontrada.' },
    }
  }

  const rawBase = Number(psicologo.valor_mensalidade ?? DEFAULT_PLAN_PRICE)
  const valorBase = Number.isFinite(rawBase) && rawBase > 0 ? rawBase : DEFAULT_PLAN_PRICE
  const rawDesconto = Number(psicologo.desconto_proxima_fatura_percent ?? 0)
  const descontoPercent = Number.isFinite(rawDesconto)
    ? Math.min(100, Math.max(0, Math.round(rawDesconto * 100) / 100))
    : 0

  if (descontoPercent >= 100) {
    return {
      status: 400,
      payload: {
        error:
          'Sua conta possui 100% de desconto cadastrado. Solicite a liberação gratuita pelo suporte no WhatsApp.',
      },
    }
  }

  const valorCalculado = Math.round(valorBase * (1 - descontoPercent / 100) * 100) / 100
  const valorFinal = Math.max(5.0, valorCalculado)
  const hasOneTimeDiscount = descontoPercent > 0
  const chargeType: 'DETACHED' | 'RECURRENT' = hasOneTimeDiscount ? 'DETACHED' : 'RECURRENT'

  const resolvedOrigin =
    appUrl?.trim().replace(/\/+$/, '') ||
    (typeof originHeader === 'string' && /^https?:\/\//i.test(originHeader)
      ? originHeader.replace(/\/+$/, '')
      : 'https://gim-psique.vercel.app')

  const externalReference = `gimpsique:${psicologo.id}`
  const asaasBaseUrl = getAsaasBaseUrl(asaasEnv)

  const asaasBody: Record<string, unknown> = {
    name: hasOneTimeDiscount
      ? `GimPsique - Sistema Para Psicólogos (${descontoPercent}% OFF)`
      : 'GimPsique - Sistema Para Psicólogos',
    description: hasOneTimeDiscount
      ? `GimPsique - Sistema Para Psicólogos — Mensalidade com ${descontoPercent}% de desconto aplicado nesta fatura`
      : 'GimPsique - Sistema Para Psicólogos',
    value: valorFinal,
    billingType: 'UNDEFINED',
    chargeType,
    dueDateLimitDays: 5,
    maxInstallmentCount: 1,
    externalReference,
    notificationEnabled: true,
    callback: {
      successUrl: `${resolvedOrigin}/configuracoes?checkout=enviado`,
      autoRedirect: true,
    },
  }

  if (chargeType === 'RECURRENT') {
    asaasBody.subscriptionCycle = 'MONTHLY'
  }

  try {
    const asaasResponse = await fetch(`${asaasBaseUrl}/paymentLinks`, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        access_token: asaasApiKey.trim(),
        'User-Agent': 'GimPsique/1.0',
      },
      body: JSON.stringify(asaasBody),
    })

    const rawText = await asaasResponse.text()
    let parsed: Record<string, unknown> | null = null
    try {
      parsed = rawText ? (JSON.parse(rawText) as Record<string, unknown>) : null
    } catch {
      parsed = null
    }

    if (!asaasResponse.ok || !parsed || typeof parsed.url !== 'string' || typeof parsed.id !== 'string') {
      const apiErrors = Array.isArray(parsed?.errors)
        ? (parsed.errors as { description?: string }[])
            .map((e) => e.description)
            .filter(Boolean)
            .join(' ')
        : ''
      console.error('[GimPsique /api/assinatura-checkout] Asaas error:', asaasResponse.status, rawText)
      return {
        status: 502,
        payload: {
          error:
            apiErrors ||
            'Não foi possível gerar o link de pagamento no Asaas agora. Tente novamente em instantes.',
        },
      }
    }

    const paymentLinkId = parsed.id
    const checkoutUrl = parsed.url

    await pool.query(
      `INSERT INTO public.asaas_checkout_links
         (psicologo_id, payment_link_id, checkout_url, charge_type, valor_base, desconto_percent_aplicado, valor_final)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       ON CONFLICT (payment_link_id) DO NOTHING`,
      [psicologo.id, paymentLinkId, checkoutUrl, chargeType, valorBase, descontoPercent, valorFinal],
    )

    await pool.query(
      `INSERT INTO public.assinatura_eventos
         (psicologo_id, tipo, descricao, valor, desconto_percent, metadata)
       VALUES ($1, 'checkout_criado', $2, $3, $4, $5::jsonb)`,
      [
        psicologo.id,
        hasOneTimeDiscount
          ? `Link de pagamento gerado no Asaas com ${descontoPercent}% de desconto (R$ ${valorFinal.toFixed(2).replace('.', ',')})`
          : `Link de assinatura mensal gerado no Asaas (R$ ${valorFinal.toFixed(2).replace('.', ',')})`,
        valorFinal,
        hasOneTimeDiscount ? descontoPercent : null,
        JSON.stringify({ payment_link_id: paymentLinkId, charge_type: chargeType }),
      ],
    )

    return {
      status: 200,
      payload: {
        ok: true,
        checkoutUrl,
        valorBase,
        descontoPercent,
        valorFinal,
        chargeType,
      },
    }
  } catch (err) {
    console.error('[GimPsique /api/assinatura-checkout] Exception:', err)
    return {
      status: 500,
      payload: { error: 'Erro interno ao preparar o checkout de assinatura.' },
    }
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

  // Consome eventuais bytes do corpo respeitando limite
  if (req.body === undefined) {
    let totalBytes = 0
    for await (const chunk of req) {
      const buf = typeof chunk === 'string' ? Buffer.from(chunk) : (chunk as Buffer)
      totalBytes += buf.length
      if (totalBytes > MAX_BODY_BYTES) {
        sendJson(res, 413, { error: 'Payload excede o limite permitido.' })
        return
      }
    }
  }

  const result = await executarCriarCheckoutAsaas({
    authHeader: req.headers.authorization,
    originHeader: req.headers.origin,
    databaseUrl: process.env.DATABASE_URL,
    neonDataApiUrl: process.env.VITE_NEON_DATA_API_URL,
    asaasApiKey: process.env.ASAAS_API_KEY,
    asaasEnv: process.env.ASAAS_ENV,
    appUrl: process.env.APP_URL,
  })
  sendJson(res, result.status, result.payload)
}
