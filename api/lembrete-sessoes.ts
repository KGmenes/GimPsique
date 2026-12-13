import crypto from 'node:crypto'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { Pool } from 'pg'

const MAX_BODY_BYTES = 16 * 1024
const DEFAULT_REMINDER_FROM = 'GimPsique <lembretes@gimpsique.com.br>'

interface VercelLikeRequest extends IncomingMessage {
  body?: unknown
}

interface VercelLikeResponse extends ServerResponse {
  status?: (code: number) => VercelLikeResponse
  json?: (payload: unknown) => void
}

interface PendingReminderRow {
  sessao_id: string
  psicologo_id: string
  data_hora: string | Date
  modalidade: string
  duracao_minutos: number | null
  paciente_nome: string
  paciente_email: string | null
  psicologo_nome: string
  psicologo_clinica: string | null
  psicologo_crp: string | null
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

function timingSafeCompare(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8')
  const bufB = Buffer.from(b, 'utf8')
  if (bufA.length !== bufB.length) return false
  return crypto.timingSafeEqual(bufA, bufB)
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

function getSaoPauloParts(dateInput: Date | string): {
  ymd: string
  dateBr: string
  timeBr: string
  weekday: string
} {
  const d = typeof dateInput === 'string' ? new Date(dateInput) : dateInput
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(d)
  const y = parts.find((p) => p.type === 'year')?.value ?? '2026'
  const m = parts.find((p) => p.type === 'month')?.value ?? '01'
  const day = parts.find((p) => p.type === 'day')?.value ?? '01'
  const hour = parts.find((p) => p.type === 'hour')?.value ?? '00'
  const minute = parts.find((p) => p.type === 'minute')?.value ?? '00'
  const weekdayRaw = new Intl.DateTimeFormat('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    weekday: 'long',
  }).format(d)

  return {
    ymd: `${y}-${m}-${day}`,
    dateBr: `${day}/${m}/${y}`,
    timeBr: `${hour}:${minute}`,
    weekday: weekdayRaw.charAt(0).toUpperCase() + weekdayRaw.slice(1),
  }
}

/**
 * Calcula o limite superior da janela de lembrete (fim do dia de amanhã em America/Sao_Paulo).
 * Assim, com o cron diário às 09h BRT, toda sessão do dia seguinte (~24h antes) recebe o lembrete
 * exatamente uma vez, sem enviar antes da hora nem perder sessões noturnas do dia seguinte.
 */
function getEndOfTomorrowSaoPauloIso(now = new Date()): string {
  const today = getSaoPauloParts(now).ymd
  const [y, m, d] = today.split('-').map((n) => Number.parseInt(n, 10))
  const tomorrowUtc = new Date(Date.UTC(y, m - 1, d + 1, 12, 0, 0))
  const ty = tomorrowUtc.getUTCFullYear()
  const tm = String(tomorrowUtc.getUTCMonth() + 1).padStart(2, '0')
  const td = String(tomorrowUtc.getUTCDate()).padStart(2, '0')
  return new Date(`${ty}-${tm}-${td}T23:59:59-03:00`).toISOString()
}

function getRelativeDayWord(sessionYmd: string, now = new Date()): string {
  const todayYmd = getSaoPauloParts(now).ymd
  if (sessionYmd === todayYmd) return 'hoje'
  const [y, m, d] = todayYmd.split('-').map((n) => Number.parseInt(n, 10))
  const tom = new Date(Date.UTC(y, m - 1, d + 1, 12, 0, 0))
  const tomYmd = `${tom.getUTCFullYear()}-${String(tom.getUTCMonth() + 1).padStart(2, '0')}-${String(tom.getUTCDate()).padStart(2, '0')}`
  if (sessionYmd === tomYmd) return 'amanhã'
  return 'no dia'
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

async function sendReminderViaResend(params: {
  resendApiKey: string
  fromEmail: string
  row: PendingReminderRow
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const { resendApiKey, fromEmail, row } = params
  const toEmail = row.paciente_email?.trim().toLowerCase() ?? ''
  if (!isValidEmailAddress(toEmail)) {
    return { ok: false, error: 'E-mail do paciente ausente ou inválido.' }
  }

  const firstName = row.paciente_nome.trim().split(/\s+/)[0] || 'Paciente'
  const sp = getSaoPauloParts(row.data_hora)
  const relWord = getRelativeDayWord(sp.ymd)
  const profName = row.psicologo_nome.trim()
  const clinicExtra =
    row.psicologo_clinica &&
    row.psicologo_clinica.trim().toLowerCase() !== profName.toLowerCase()
      ? ` (${row.psicologo_clinica.trim()})`
      : ''
  const modalidadeLabel = row.modalidade === 'presencial' ? 'Presencial' : 'Online'
  const whenPhrase =
    relWord === 'hoje'
      ? `hoje, ${sp.dateBr}, às ${sp.timeBr}`
      : relWord === 'amanhã'
        ? `amanhã, ${sp.dateBr}, às ${sp.timeBr}`
        : `no dia ${sp.dateBr}, às ${sp.timeBr}`

  // E-mail curto, objetivo e profissional — sem nenhum dado clínico (LGPD/CFP)
  const subject = `Lembrete da sua sessão — ${sp.dateBr} às ${sp.timeBr}`

  const text = [
    `Olá, ${firstName}!`,
    '',
    `Passando para lembrar da sua sessão ${whenPhrase} (${sp.weekday}), com ${profName}${clinicExtra}.`,
    `Modalidade: ${modalidadeLabel}.`,
    '',
    `Caso aconteça algum imprevisto ou precise remarcar, entre em contato diretamente com ${profName}.`,
    '',
    'Atenciosamente,',
    `${profName}${clinicExtra}`,
    '---',
    'Lembrete automático enviado via GimPsique.',
  ].join('\n')

  const html = `
    <div style="font-family: Arial, Helvetica, sans-serif; color: #0f172a; max-width: 560px; margin: 0 auto; line-height: 1.6;">
      <div style="background: #172554; color: #ffffff; padding: 18px 24px; border-radius: 12px 12px 0 0;">
        <h1 style="margin: 0; font-size: 17px; font-weight: 700;">Lembrete de Sessão</h1>
        <p style="margin: 4px 0 0; font-size: 13px; color: #bfdbfe;">${escapeHtml(profName)}${escapeHtml(clinicExtra)}</p>
      </div>
      <div style="border: 1px solid #e2e8f0; border-top: 0; border-radius: 0 0 12px 12px; padding: 24px; background: #ffffff;">
        <p style="margin-top: 0;">Olá, <strong>${escapeHtml(firstName)}</strong>!</p>
        <p>Passando para lembrar da sua sessão agendada para <strong>${escapeHtml(whenPhrase)}</strong> (${escapeHtml(sp.weekday)}).</p>
        <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 10px; padding: 14px 18px; margin: 18px 0; font-size: 14px;">
          <p style="margin: 0 0 6px;"><strong>Profissional:</strong> ${escapeHtml(profName)}${row.psicologo_crp ? ` (CRP ${escapeHtml(row.psicologo_crp)})` : ''}</p>
          <p style="margin: 0 0 6px;"><strong>Data e horário:</strong> ${escapeHtml(sp.dateBr)} às ${escapeHtml(sp.timeBr)} (horário de Brasília)</p>
          <p style="margin: 0;"><strong>Modalidade:</strong> ${escapeHtml(modalidadeLabel)}</p>
        </div>
        <p style="font-size: 14px; color: #334155;">
          Caso aconteça algum imprevisto ou precise remarcar, entre em contato diretamente com ${escapeHtml(profName)}.
        </p>
        <p style="font-size: 12px; color: #64748b; margin-top: 22px; margin-bottom: 0; border-top: 1px solid #f1f5f9; padding-top: 12px;">
          Lembrete automático enviado pelo GimPsique. Este e-mail não contém informações clínicas.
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
        from: fromEmail.trim() || DEFAULT_REMINDER_FROM,
        to: [toEmail],
        subject,
        text,
        html,
      }),
    })

    if (!response.ok) {
      const errText = await response.text()
      console.error('[GimPsique /api/lembrete-sessoes] Resend error:', response.status, errText)
      return {
        ok: false,
        error:
          'Não foi possível enviar o lembrete pelo serviço de e-mail configurado. Verifique RESEND_API_KEY e o remetente verificado na Vercel.',
      }
    }

    return { ok: true }
  } catch (err) {
    console.error('[GimPsique /api/lembrete-sessoes] Network error:', err)
    return {
      ok: false,
      error: 'Falha de conexão com o serviço de e-mail ao enviar o lembrete.',
    }
  }
}

async function processPendingReminders(params: {
  pool: Pool
  resendApiKey: string
  fromEmail: string
  psicologoIdFilter?: string
  sessaoIdFilter?: string
}): Promise<{
  enviados: number
  ignoradosSemEmail: number
  falhas: number
  detalhesErro?: string
}> {
  const { pool, resendApiKey, fromEmail, psicologoIdFilter, sessaoIdFilter } = params
  const endWindowIso = getEndOfTomorrowSaoPauloIso()

  const values: unknown[] = [endWindowIso]
  const extraWhere: string[] = []

  if (psicologoIdFilter) {
    values.push(psicologoIdFilter)
    extraWhere.push(`s.psicologo_id = $${values.length}`)
  }

  if (sessaoIdFilter) {
    values.push(sessaoIdFilter)
    extraWhere.push(`s.id = $${values.length}`)
  } else {
    // Em lote (cron ou "enviar pendentes"): exige lembrete ligado nas Configurações + janela de 24h/amanhã
    extraWhere.push(`p.lembrete_email_ativo = true`)
    extraWhere.push(`s.data_hora <= $1::timestamptz`)
  }

  const { rows } = await pool.query<PendingReminderRow>(
    `SELECT
       s.id AS sessao_id,
       s.psicologo_id,
       s.data_hora,
       s.modalidade,
       s.duracao_minutos,
       pac.nome AS paciente_nome,
       pac.email AS paciente_email,
       p.nome AS psicologo_nome,
       p.clinica_nome AS psicologo_clinica,
       p.crp AS psicologo_crp
     FROM public.sessoes s
     JOIN public.pacientes pac ON pac.id = s.paciente_id AND pac.psicologo_id = s.psicologo_id
     JOIN public.psicologos p ON p.id = s.psicologo_id
     WHERE p.status_conta = 'ativo'
       AND pac.status <> 'inativo'
       AND COALESCE(pac.receber_lembrete_email, true) = true
       AND s.status IN ('agendada', 'confirmada')
       AND s.data_hora >= NOW() + INTERVAL '30 minutes'
       AND (
         s.lembrete_email_enviado_em IS NULL
         OR s.lembrete_email_para_data_hora IS DISTINCT FROM s.data_hora
       )
       ${extraWhere.length > 0 ? `AND ${extraWhere.join(' AND ')}` : ''}
     ORDER BY s.data_hora ASC
     LIMIT 200`,
    values,
  )

  let enviados = 0
  let ignoradosSemEmail = 0
  let falhas = 0
  let lastErr: string | undefined

  for (const row of rows) {
    if (!isValidEmailAddress(row.paciente_email)) {
      ignoradosSemEmail += 1
      continue
    }

    const sendRes = await sendReminderViaResend({
      resendApiKey,
      fromEmail,
      row,
    })

    if (sendRes.ok) {
      await pool.query(
        `UPDATE public.sessoes
         SET lembrete_email_enviado_em = NOW(),
             lembrete_email_para_data_hora = data_hora
         WHERE id = $1 AND psicologo_id = $2`,
        [row.sessao_id, row.psicologo_id],
      )
      enviados += 1
    } else {
      falhas += 1
      lastErr = sendRes.error
    }
  }

  return {
    enviados,
    ignoradosSemEmail,
    falhas,
    ...(lastErr ? { detalhesErro: lastErr } : {}),
  }
}

export async function executarLembreteSessoesCron(params: {
  authHeader: string | string[] | undefined
  cronSecret: string | undefined
  databaseUrl: string | undefined
  resendApiKey: string | undefined
  reminderEmailFrom: string | undefined
}): Promise<{ status: number; payload: Record<string, unknown> }> {
  const { authHeader, cronSecret, databaseUrl, resendApiKey, reminderEmailFrom } = params

  if (!cronSecret?.trim()) {
    return {
      status: 503,
      payload: { error: 'CRON_SECRET não configurado no servidor.' },
    }
  }

  const rawHeader = Array.isArray(authHeader) ? authHeader[0] : authHeader
  const expected = `Bearer ${cronSecret.trim()}`
  if (!rawHeader || !timingSafeCompare(rawHeader, expected)) {
    return { status: 401, payload: { error: 'Não autorizado.' } }
  }

  if (!databaseUrl?.trim()) {
    return { status: 503, payload: { error: 'DATABASE_URL não configurada.' } }
  }

  if (!resendApiKey?.trim()) {
    return {
      status: 503,
      payload: { error: 'RESEND_API_KEY não configurada para envio de lembretes.' },
    }
  }

  const pool = getPool(databaseUrl.trim())
  const summary = await processPendingReminders({
    pool,
    resendApiKey,
    fromEmail: reminderEmailFrom ?? '',
  })

  return {
    status: 200,
    payload: {
      ok: true,
      ...summary,
    },
  }
}

export async function executarLembreteSessoesPost(params: {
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
          'O serviço de e-mail ainda não foi ativado na Vercel (configure RESEND_API_KEY e LEMBRETE_EMAIL_FROM). Enquanto isso, você pode usar o botão "Lembrar no WhatsApp" na Agenda ou no perfil do paciente.',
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

  // Sempre filtra estritamente por psicologo.id (isolamento entre profissionais)
  const summary = await processPendingReminders({
    pool,
    resendApiKey,
    fromEmail: reminderEmailFrom ?? '',
    psicologoIdFilter: psicologo.id,
    sessaoIdFilter: sessaoId,
  })

  if (summary.falhas > 0 && summary.enviados === 0 && summary.detalhesErro) {
    return {
      status: 502,
      payload: { error: summary.detalhesErro, ...summary },
    }
  }

  return {
    status: 200,
    payload: {
      ok: true,
      ...summary,
    },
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

  const reminderFrom =
    process.env.LEMBRETE_EMAIL_FROM || process.env.BACKUP_EMAIL_FROM || DEFAULT_REMINDER_FROM

  if (req.method === 'GET') {
    const result = await executarLembreteSessoesCron({
      authHeader: req.headers.authorization,
      cronSecret: process.env.CRON_SECRET,
      databaseUrl: process.env.DATABASE_URL,
      resendApiKey: process.env.RESEND_API_KEY,
      reminderEmailFrom: reminderFrom,
    })
    sendJson(res, result.status, result.payload)
    return
  }

  if (req.method === 'POST') {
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

    const result = await executarLembreteSessoesPost({
      authHeader: req.headers.authorization,
      body,
      databaseUrl: process.env.DATABASE_URL,
      neonDataApiUrl: process.env.VITE_NEON_DATA_API_URL,
      resendApiKey: process.env.RESEND_API_KEY,
      reminderEmailFrom: reminderFrom,
    })
    sendJson(res, result.status, result.payload)
    return
  }

  sendJson(res, 405, { error: 'Método não permitido. Use GET ou POST.' })
}
