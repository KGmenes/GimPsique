import type { IncomingMessage, ServerResponse } from 'node:http'
import { Pool } from 'pg'
import { applyStrictApiOriginGuard } from '../scripts/security-guard.mjs'

const MAX_BODY_BYTES = 16 * 1024
const DEFAULT_BILLING_FROM = 'GimPsique <lembretes@gimpsique.com.br>'
const DEFAULT_GENTLE_BILLING_TEMPLATE =
  'Olá, {nome}! Passando para lembrar do pagamento da sessão do dia {data}, no valor de R$ {valor}. Pode ser por Pix: {chave_pix}. Qualquer dúvida, me chama por aqui. Obrigado(a)!'

interface VercelLikeRequest extends IncomingMessage {
  body?: unknown
}

interface VercelLikeResponse extends ServerResponse {
  status?: (code: number) => VercelLikeResponse
  json?: (payload: unknown) => void
}

interface PendingGentleBillingRow {
  sessao_id: string
  psicologo_id: string
  paciente_id: string
  data_hora: string | Date
  valor_pendente: number | string
  paciente_nome: string
  paciente_email: string | null
  psicologo_nome: string
  psicologo_clinica: string | null
  psicologo_crp: string | null
  chave_pix: string | null
  mensagem_cobranca_padrao: string | null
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

function isValidEmailAddress(email: string | null | undefined): boolean {
  if (!email) return false
  const trimmed = email.trim().toLowerCase()
  if (!trimmed || trimmed.length > 254) return false
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(trimmed)
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

function formatSaoPauloDateBr(dateInput: Date | string): string {
  const d = typeof dateInput === 'string' ? new Date(dateInput) : dateInput
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(d)
  const y = parts.find((p) => p.type === 'year')?.value ?? '2026'
  const m = parts.find((p) => p.type === 'month')?.value ?? '01'
  const day = parts.find((p) => p.type === 'day')?.value ?? '01'
  return `${day}/${m}/${y}`
}

function formatDecimalBr(value: number): string {
  return value.toLocaleString('pt-BR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })
}

function formatGentleBillingText(row: PendingGentleBillingRow, valorNum: number): {
  dataBr: string
  valorBr: string
  bodyText: string
} {
  const firstName = row.paciente_nome.trim().split(/\s+/)[0] || 'Paciente'
  const dataBr = formatSaoPauloDateBr(row.data_hora)
  const valorBr = formatDecimalBr(valorNum)
  const pixClean = (row.chave_pix ?? '').trim()

  let text = (row.mensagem_cobranca_padrao ?? '').trim() || DEFAULT_GENTLE_BILLING_TEMPLATE
  if (!pixClean) {
    text = text
      .replace(
        /Pode ser por Pix:\s*\{chave_pix\}\.?/gi,
        'Caso prefira pagar por Pix, responda ou fale diretamente comigo para receber a chave.',
      )
      .replace(/\{chave_pix\}/gi, '(solicite a chave Pix)')
  } else {
    text = text.replace(/\{chave_pix\}/gi, pixClean)
  }

  const bodyText = text
    .replace(/\{nome\}/gi, firstName)
    .replace(/\{data\}/gi, dataBr)
    .replace(/\{valor\}/gi, valorBr)

  return { dataBr, valorBr, bodyText }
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
    const response = await fetch(`${baseUrl}/psicologos?select=auth_user_id&limit=1`, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/json',
      },
    })
    if (!response.ok) return null
    const rows = (await response.json()) as { auth_user_id?: string }[]
    if (!Array.isArray(rows) || rows.length === 0 || !rows[0]?.auth_user_id) return null
    return rows[0].auth_user_id
  } catch {
    return null
  }
}

async function sendGentleBillingViaResend(params: {
  resendApiKey: string
  fromEmail: string
  row: PendingGentleBillingRow
  valorNum: number
}): Promise<{ ok: true; resumo: string } | { ok: false; error: string }> {
  const { resendApiKey, fromEmail, row, valorNum } = params
  const toEmail = row.paciente_email?.trim().toLowerCase() ?? ''
  if (!isValidEmailAddress(toEmail)) {
    return { ok: false, error: 'E-mail do paciente ausente ou inválido.' }
  }

  const { dataBr, valorBr, bodyText } = formatGentleBillingText(row, valorNum)
  const profName = row.psicologo_nome.trim()
  const clinicExtra =
    row.psicologo_clinica &&
    row.psicologo_clinica.trim().toLowerCase() !== profName.toLowerCase()
      ? ` (${row.psicologo_clinica.trim()})`
      : ''
  const pixClean = (row.chave_pix ?? '').trim()

  // Nenhum dado clínico — apenas lembrete gentil de pagamento da sessão
  const subject = `Lembrete de pagamento — sessão de ${dataBr}`
  const text = [
    bodyText,
    '',
    'Atenciosamente,',
    `${profName}${clinicExtra}`,
    '---',
    'Mensagem enviada via GimPsique.',
  ].join('\n')

  const html = `
    <div style="font-family: Arial, Helvetica, sans-serif; color: #0f172a; max-width: 560px; margin: 0 auto; line-height: 1.6;">
      <div style="background: #172554; color: #ffffff; padding: 18px 24px; border-radius: 12px 12px 0 0;">
        <h1 style="margin: 0; font-size: 17px; font-weight: 700;">Lembrete de Pagamento</h1>
        <p style="margin: 4px 0 0; font-size: 13px; color: #bfdbfe;">${escapeHtml(profName)}${escapeHtml(clinicExtra)}</p>
      </div>
      <div style="border: 1px solid #e2e8f0; border-top: 0; border-radius: 0 0 12px 12px; padding: 24px; background: #ffffff;">
        <p style="margin-top: 0; white-space: pre-line;">${escapeHtml(bodyText)}</p>
        <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 10px; padding: 14px 18px; margin: 18px 0; font-size: 14px;">
          <p style="margin: 0 0 6px;"><strong>Data da sessão:</strong> ${escapeHtml(dataBr)}</p>
          <p style="margin: 0 0 6px;"><strong>Valor em aberto:</strong> R$ ${escapeHtml(valorBr)}</p>
          ${pixClean ? `<p style="margin: 0;"><strong>Chave Pix:</strong> ${escapeHtml(pixClean)}</p>` : ''}
        </div>
        <p style="font-size: 13px; color: #334155;">
          Caso o pagamento já tenha sido realizado, por favor desconsidere esta mensagem.
        </p>
        <p style="font-size: 12px; color: #64748b; margin-top: 22px; margin-bottom: 0; border-top: 1px solid #f1f5f9; padding-top: 12px;">
          Lembrete enviado por ${escapeHtml(profName)}${row.psicologo_crp ? ` (CRP ${escapeHtml(row.psicologo_crp)})` : ''} via GimPsique.
        </p>
      </div>
    </div>
  `

  try {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${resendApiKey.trim()}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: fromEmail.trim() || DEFAULT_BILLING_FROM,
        to: [toEmail],
        subject,
        text,
        html,
      }),
    })

    if (!response.ok) {
      const errText = await response.text()
      console.error('[GimPsique /api/cobranca-gentil] Resend error:', response.status, errText)
      return {
        ok: false,
        error:
          'Não foi possível enviar o e-mail de cobrança pelo serviço configurado. Verifique RESEND_API_KEY e o remetente verificado na Vercel.',
      }
    }

    return { ok: true, resumo: bodyText.slice(0, 400) }
  } catch (err) {
    console.error('[GimPsique /api/cobranca-gentil] Network error:', err)
    return {
      ok: false,
      error: 'Falha de conexão com o serviço de e-mail ao enviar a cobrança.',
    }
  }
}

export async function executarCobrancaGentilPost(params: {
  authHeader: string | string[] | undefined
  body: unknown
  databaseUrl: string | undefined
  neonDataApiUrl: string | undefined
  resendApiKey: string | undefined
  reminderEmailFrom: string | undefined
}): Promise<{ status: number; payload: Record<string, unknown> }> {
  const { authHeader, body, databaseUrl, neonDataApiUrl, resendApiKey, reminderEmailFrom } = params

  if (!databaseUrl?.trim()) {
    return { status: 503, payload: { error: 'Banco de dados não configurado no servidor.' } }
  }

  const authUserId = await resolveAuthenticatedUserId(authHeader, neonDataApiUrl)
  if (!authUserId) {
    return { status: 401, payload: { error: 'Sessão não autenticada. Faça login novamente.' } }
  }

  if (!resendApiKey?.trim()) {
    return {
      status: 503,
      payload: {
        error:
          'O envio de e-mail ainda não foi ativado na Vercel (configure RESEND_API_KEY). Enquanto isso, use o botão "Cobrar no WhatsApp".',
      },
    }
  }

  const pool = getPool(databaseUrl.trim())
  const { rows: profRows } = await pool.query<{ id: string }>(
    `SELECT id FROM public.psicologos WHERE auth_user_id = $1 LIMIT 1`,
    [authUserId],
  )
  const psicologo = profRows[0]
  if (!psicologo) {
    return { status: 404, payload: { error: 'Conta profissional não encontrada.' } }
  }

  const reqBody = body && typeof body === 'object' ? (body as Record<string, unknown>) : {}
  const sessaoId =
    typeof reqBody.sessaoId === 'string' && reqBody.sessaoId.trim()
      ? reqBody.sessaoId.trim()
      : undefined

  const values: unknown[] = [psicologo.id]
  const extraWhere: string[] = []
  if (sessaoId) {
    values.push(sessaoId)
    extraWhere.push(`s.id = $2`)
  } else {
    extraWhere.push(`p.cobranca_gentil_email_ativo = true`)
  }

  const { rows } = await pool.query<PendingGentleBillingRow>(
    `SELECT
       s.id AS sessao_id,
       s.psicologo_id,
       s.paciente_id,
       s.data_hora,
       CASE
         WHEN s.status_pagamento = 'parcial' THEN GREATEST(0, COALESCE(s.valor, 0) - COALESCE(s.valor_recebido, 0))
         ELSE COALESCE(s.valor, 0)
       END AS valor_pendente,
       pac.nome AS paciente_nome,
       pac.email AS paciente_email,
       p.nome AS psicologo_nome,
       p.clinica_nome AS psicologo_clinica,
       p.crp AS psicologo_crp,
       p.chave_pix,
       p.mensagem_cobranca_padrao
     FROM public.sessoes s
     JOIN public.pacientes pac ON pac.id = s.paciente_id AND pac.psicologo_id = s.psicologo_id
     JOIN public.psicologos p ON p.id = s.psicologo_id
     WHERE s.psicologo_id = $1
       AND p.status_conta = 'ativo'
       AND COALESCE(p.cobranca_gentil_ativo, true) = true
       AND COALESCE(pac.receber_cobranca_gentil, true) = true
       AND (
         s.status = 'realizada'
         OR (s.status IN ('falta', 'falta_justificada') AND COALESCE(s.cobrar_falta, false) = true)
       )
       AND s.status_pagamento IN ('pendente', 'parcial')
       AND COALESCE(s.tratamento_cancelamento, '') NOT IN ('estorno', 'credito')
       AND (
         CASE
           WHEN s.status_pagamento = 'parcial' THEN GREATEST(0, COALESCE(s.valor, 0) - COALESCE(s.valor_recebido, 0))
           ELSE COALESCE(s.valor, 0)
         END
       ) > 0
       AND s.data_hora <= NOW() - (COALESCE(p.cobranca_gentil_dias_apos_sessao, 3) * INTERVAL '1 day')
       AND (
         s.ultima_cobranca_em IS NULL
         OR s.ultima_cobranca_em <= NOW() - (COALESCE(p.cobranca_gentil_intervalo_dias, 7) * INTERVAL '1 day')
       )
       ${extraWhere.length > 0 ? `AND ${extraWhere.join(' AND ')}` : ''}
     ORDER BY s.data_hora ASC
     LIMIT 100`,
    values,
  )

  let enviados = 0
  let ignoradosSemEmail = 0
  let falhas = 0
  let lastErr: string | undefined

  for (const row of rows) {
    const valorNum = Number(row.valor_pendente ?? 0)
    if (!Number.isFinite(valorNum) || valorNum <= 0) continue

    if (!isValidEmailAddress(row.paciente_email)) {
      ignoradosSemEmail += 1
      continue
    }

    const sendRes = await sendGentleBillingViaResend({
      resendApiKey,
      fromEmail: reminderEmailFrom ?? '',
      row,
      valorNum,
    })

    if (sendRes.ok) {
      await pool.query(
        `INSERT INTO public.cobrancas_lembretes_historico
           (psicologo_id, paciente_id, sessao_id, canal, valor, mensagem_resumo, enviado_em)
         VALUES ($1, $2, $3, 'email', $4, $5, NOW())`,
        [row.psicologo_id, row.paciente_id, row.sessao_id, valorNum, sendRes.resumo],
      )
      await pool.query(
        `UPDATE public.sessoes
         SET ultima_cobranca_em = NOW(),
             ultima_cobranca_canal = 'email',
             total_cobrancas_enviadas = COALESCE(total_cobrancas_enviadas, 0) + 1
         WHERE id = $1 AND psicologo_id = $2`,
        [row.sessao_id, row.psicologo_id],
      )
      enviados += 1
    } else {
      falhas += 1
      lastErr = sendRes.error
    }
  }

  if (falhas > 0 && enviados === 0 && lastErr) {
    return {
      status: 502,
      payload: { error: lastErr, enviados, ignoradosSemEmail, falhas },
    }
  }

  return {
    status: 200,
    payload: { ok: true, enviados, ignoradosSemEmail, falhas },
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
  if (!applyStrictApiOriginGuard(req, res)) {
    return
  }

  if (req.method === 'OPTIONS') {
    res.statusCode = 204
    res.end()
    return
  }

  if (req.method !== 'POST') {
    sendJson(res, 405, { error: 'Método não permitido. Use POST.' })
    return
  }

  let body: unknown = null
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

  const reminderFrom =
    process.env.LEMBRETE_EMAIL_FROM || process.env.BACKUP_EMAIL_FROM || DEFAULT_BILLING_FROM

  const result = await executarCobrancaGentilPost({
    authHeader: req.headers.authorization,
    body,
    databaseUrl: process.env.DATABASE_URL,
    neonDataApiUrl: process.env.VITE_NEON_DATA_API_URL,
    resendApiKey: process.env.RESEND_API_KEY,
    reminderEmailFrom: reminderFrom,
  })
  sendJson(res, result.status, result.payload)
}
