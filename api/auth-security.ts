import { createHash, randomBytes, randomInt, scryptSync, timingSafeEqual } from 'node:crypto'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { Pool } from 'pg'

interface VercelLikeRequest extends IncomingMessage {
  body?: unknown
}

interface VercelLikeResponse extends ServerResponse {
  status?: (code: number) => VercelLikeResponse
  json?: (payload: unknown) => void
}

const MAX_BODY_BYTES = 16 * 1024
const LOGIN_WINDOW_MS = 30 * 60 * 1000 // 30 minutos
const RESET_WINDOW_MS = 15 * 60 * 1000 // 15 minutos
const CODE_EXPIRY_MINUTES = 15
const CODE_MAX_ATTEMPTS = 5
const CODE_RESEND_COOLDOWN_SECONDS = 60
const CODE_MAX_SENDS_PER_HOUR_EMAIL = 5
const CODE_MAX_SENDS_PER_HOUR_IP = 15

const ALLOWED_REDIRECT_ORIGINS = [
  'https://www.gimpsique.com.br',
  'https://gimpsique.com.br',
  'https://gim-psique.vercel.app',
  'https://gim-psique-cdtychu72-nutri-gimenes.vercel.app',
  'http://127.0.0.1:5173',
  'http://localhost:5173',
]

const GENERIC_RESET_MESSAGE =
  'Se este e-mail estiver cadastrado, enviamos um código de 6 dígitos para redefinir sua senha. Verifique sua caixa de entrada e a pasta de spam.'

const COMMON_WEAK_TOKENS = [
  '123456789',
  '1234567890',
  '987654321',
  '0123456789',
  '0987654321',
  '12345678',
  '87654321',
  'senha123',
  'senha1234',
  'minhasenha',
  'password',
  'password1',
  'qwerty',
  'qwertyui',
  'qwertyuiop',
  'asdfgh',
  'asdfghjk',
  'zxcvbn',
  'zxcvbnm',
  'admin123',
  'administrador',
  'gimpsique',
  'psicologo',
  'psicologa',
  'psicologia',
  'consultorio',
  'mudar123',
  'teste123',
  'abc12345',
  'abcdefghi',
  'iloveyou',
  'letmein',
  'welcome',
]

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

function sha256(value: string): string {
  return createHash('sha256').update(value).digest('hex')
}

function hashVerificationCode(
  email: string,
  finalidade: 'confirmacao_email' | 'recuperacao_senha',
  code: string,
): string {
  return sha256(`gimpsique-verify-code:v1:${finalidade}:${email}:${code}`)
}

function safeHexEqual(hexA: string, hexB: string): boolean {
  try {
    const bufA = Buffer.from(hexA, 'hex')
    const bufB = Buffer.from(hexB, 'hex')
    if (bufA.length === 0 || bufA.length !== bufB.length) return false
    return timingSafeEqual(bufA, bufB)
  } catch {
    return false
  }
}

function hashBetterAuthPassword(password: string): string {
  const salt = randomBytes(16).toString('hex')
  const key = scryptSync(password.normalize('NFKC'), salt, 64, {
    N: 16384,
    r: 16,
    p: 1,
    maxmem: 128 * 16384 * 16 * 2,
  })
  return `${salt}:${key.toString('hex')}`
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

function resolveEmailFrom(emailFrom?: string): string {
  const candidate =
    emailFrom?.trim() ||
    process.env.EMAIL_FROM?.trim() ||
    process.env.LEMBRETE_EMAIL_FROM?.trim() ||
    process.env.BACKUP_EMAIL_FROM?.trim() ||
    ''
  return candidate || 'GimPsique <contato@gimpsique.com.br>'
}

async function sendCodeEmailViaResend(params: {
  resendApiKey: string
  emailFrom: string
  toEmail: string
  nome: string
  code: string
  finalidade: 'confirmacao_email' | 'recuperacao_senha'
}): Promise<{ ok: boolean; error?: string }> {
  const { resendApiKey, emailFrom, toEmail, nome, code, finalidade } = params
  const firstName = nome.trim().split(/\s+/)[0] || 'Psicólogo(a)'
  const isConfirm = finalidade === 'confirmacao_email'

  const subject = isConfirm
    ? 'Código de confirmação de e-mail — GimPsique'
    : 'Código para redefinir sua senha — GimPsique'

  const headline = isConfirm
    ? 'Confirme seu e-mail no GimPsique'
    : 'Recuperação de senha — GimPsique'

  const intro = isConfirm
    ? `Olá, ${firstName}! Para concluir seu cadastro e acessar o GimPsique com segurança, digite o código de 6 dígitos abaixo na tela de confirmação:`
    : `Olá, ${firstName}! Recebemos um pedido para redefinir a senha da sua conta no GimPsique. Use o código de 6 dígitos abaixo para criar uma nova senha:`

  const footnote = isConfirm
    ? 'Se você não criou uma conta no GimPsique, pode ignorar este e-mail com tranquilidade.'
    : 'Se você não solicitou a troca de senha, ignore este e-mail — sua senha atual continua intacta.'

  const html = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 540px; margin: 0 auto; padding: 28px 20px; color: #0f172a; background: #ffffff;">
      <div style="border-bottom: 1px solid #e2e8f0; padding-bottom: 16px; margin-bottom: 24px;">
        <div style="font-size: 20px; font-weight: 700; color: #0b2447; letter-spacing: -0.02em;">GimPsique</div>
        <div style="font-size: 11px; font-weight: 600; color: #64748b; letter-spacing: 0.14em; text-transform: uppercase;">Sistema para Psicólogos</div>
      </div>
      <h1 style="font-size: 18px; font-weight: 700; color: #0f172a; margin: 0 0 12px;">${escapeHtml(headline)}</h1>
      <p style="font-size: 14px; line-height: 1.6; color: #334155; margin: 0 0 22px;">${escapeHtml(intro)}</p>
      <div style="background: #f1f5f9; border: 1px solid #cbd5e1; border-radius: 14px; padding: 20px; text-align: center; margin: 0 0 22px;">
        <div style="font-size: 11px; font-weight: 600; color: #64748b; text-transform: uppercase; letter-spacing: 0.12em; margin-bottom: 8px;">Seu código de verificação</div>
        <div style="font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace; font-size: 34px; font-weight: 800; letter-spacing: 0.28em; color: #0b2447; padding-left: 0.28em;">${escapeHtml(code)}</div>
      </div>
      <p style="font-size: 13px; line-height: 1.55; color: #475569; margin: 0 0 10px;">
        <strong>Validade:</strong> este código expira em <strong>${CODE_EXPIRY_MINUTES} minutos</strong> e pode ser tentado até ${CODE_MAX_ATTEMPTS} vezes. Nunca compartilhe este código com terceiros.
      </p>
      <p style="font-size: 12px; line-height: 1.55; color: #64748b; margin: 16px 0 0; border-top: 1px solid #e2e8f0; padding-top: 14px;">
        ${escapeHtml(footnote)}<br/>
        GimPsique · <a href="https://www.gimpsique.com.br" style="color: #2563eb; text-decoration: none;">www.gimpsique.com.br</a>
      </p>
    </div>
  `.trim()

  const text = [
    headline,
    '',
    intro,
    '',
    `Código: ${code}`,
    '',
    `Validade: ${CODE_EXPIRY_MINUTES} minutos (máximo de ${CODE_MAX_ATTEMPTS} tentativas). Nunca compartilhe este código.`,
    '',
    footnote,
    'GimPsique — https://www.gimpsique.com.br',
  ].join('\n')

  try {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${resendApiKey.trim()}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: emailFrom,
        to: [toEmail],
        subject,
        html,
        text,
      }),
    })

    if (!response.ok) {
      // Nunca registrar o corpo do e-mail nem o código de verificação em logs
      console.error('[GimPsique /api/auth-security] Resend retornou erro HTTP:', response.status)
      return { ok: false, error: `Resend HTTP ${response.status}` }
    }
    return { ok: true }
  } catch (err) {
    console.error('[GimPsique /api/auth-security] Erro de rede no Resend:', err)
    return { ok: false, error: 'Erro de conexão com o serviço de e-mail.' }
  }
}

function normalizeEmail(raw: unknown): string {
  if (typeof raw !== 'string') return ''
  return raw.trim().toLowerCase().slice(0, 200)
}

function extractClientIp(req: VercelLikeRequest): string {
  const xff = req.headers['x-forwarded-for']
  const firstXff = Array.isArray(xff) ? xff[0] : xff
  if (firstXff && typeof firstXff === 'string') {
    const firstHop = firstXff.split(',')[0]?.trim()
    if (firstHop) return firstHop
  }
  const realIp = req.headers['x-real-ip']
  if (typeof realIp === 'string' && realIp.trim()) return realIp.trim()
  return req.socket?.remoteAddress || 'unknown'
}

function summarizeUserAgent(raw: unknown): string {
  const ua = typeof raw === 'string' ? raw.trim() : ''
  if (!ua) return 'Navegador não identificado'

  let browser = 'Navegador'
  if (/Edg\//i.test(ua)) browser = 'Edge'
  else if (/OPR\/|Opera/i.test(ua)) browser = 'Opera'
  else if (/SamsungBrowser/i.test(ua)) browser = 'Samsung Internet'
  else if (/CriOS|Chrome\//i.test(ua)) browser = 'Chrome'
  else if (/FxiOS|Firefox\//i.test(ua)) browser = 'Firefox'
  else if (/Safari\//i.test(ua)) browser = 'Safari'

  let os = 'Desktop'
  if (/iPhone/i.test(ua)) os = 'iPhone'
  else if (/iPad/i.test(ua)) os = 'iPad'
  else if (/Android/i.test(ua)) os = 'Android'
  else if (/Windows/i.test(ua)) os = 'Windows'
  else if (/Mac OS X|Macintosh/i.test(ua)) os = 'macOS'
  else if (/Linux/i.test(ua)) os = 'Linux'

  return `${browser} / ${os}`
}

function formatWaitDuration(seconds: number): string {
  if (seconds < 60) {
    return `${seconds} ${seconds === 1 ? 'segundo' : 'segundos'}`
  }
  const minutes = Math.ceil(seconds / 60)
  return `${minutes} ${minutes === 1 ? 'minuto' : 'minutos'}`
}

function buildGenericThrottleMessage(retryAfterSeconds: number): string {
  return `Muitas tentativas de acesso em sequência. Por segurança, aguarde ${formatWaitDuration(
    retryAfterSeconds,
  )} e tente novamente.`
}

function calculateEmailLockSeconds(failedCount: number): number {
  if (failedCount < 5) return 0
  if (failedCount === 5) return 30
  if (failedCount <= 7) return 120
  if (failedCount <= 9) return 300
  return 900
}

function calculateIpLockSeconds(failedCount: number): number {
  if (failedCount < 8) return 0
  if (failedCount <= 11) return 60
  if (failedCount <= 15) return 300
  return 900
}

function validateStrongPasswordServer(password: string): string | null {
  if (password.length < 9) {
    return 'A senha deve ter no mínimo 9 caracteres, misturando letras, números e um símbolo.'
  }
  if (/^\d+$/.test(password) || /^[a-zA-Z]+$/.test(password) || /^(.)\1+$/.test(password)) {
    return 'Esta senha usa uma sequência óbvia ou combinação comum. Misture letras, números e pelo menos um símbolo.'
  }
  const lower = password.toLowerCase()
  const compact = lower.replace(/[^a-z0-9]/g, '')
  if (new Set(lower).size < 4 || /^(.{1,3})\1{2,}$/.test(compact)) {
    return 'Esta senha é muito previsível. Escolha uma combinação mais forte com letras, números e símbolo.'
  }
  for (const token of COMMON_WEAK_TOKENS) {
    if (lower === token || compact === token || compact.includes(token)) {
      return 'Esta senha usa uma sequência óbvia ou combinação comum. Misture letras, números e pelo menos um símbolo.'
    }
  }
  const keyboardRows = [
    '0123456789',
    '9876543210',
    'abcdefghijklmnopqrstuvwxyz',
    'zyxwvutsrqponmlkjihgfedcba',
    'qwertyuiop',
    'poiuytrewq',
    'asdfghjkl',
    'lkjhgfdsa',
    'zxcvbnm',
    'mnbvcxz',
  ]
  for (const row of keyboardRows) {
    for (let i = 0; i <= row.length - 5; i += 1) {
      if (lower.includes(row.slice(i, i + 5))) {
        return 'Esta senha contém uma sequência óbvia de teclas ou números. Misture letras, números e pelo menos um símbolo.'
      }
    }
  }
  if (
    !/[A-Za-zÀ-ÿ]/.test(password) ||
    !/\d/.test(password) ||
    !/[^A-Za-zÀ-ÿ0-9\s]/.test(password)
  ) {
    return 'Para sua segurança, sua senha deve misturar letras, números e pelo menos um símbolo (ex.: @, #, !).'
  }
  return null
}

function resolveSafeOrigin(req: VercelLikeRequest): string {
  const rawOrigin = typeof req.headers.origin === 'string' ? req.headers.origin.trim() : ''
  if (ALLOWED_REDIRECT_ORIGINS.includes(rawOrigin)) {
    return rawOrigin
  }
  const hostRaw = req.headers['x-forwarded-host'] ?? req.headers.host
  const host = (Array.isArray(hostRaw) ? hostRaw[0] : hostRaw)?.split(',')[0]?.trim() || ''
  if (host === '127.0.0.1:5173' || host === 'localhost:5173') {
    return `http://${host}`
  }
  const candidateHttps = host ? `https://${host}` : ''
  if (ALLOWED_REDIRECT_ORIGINS.includes(candidateHttps)) {
    return candidateHttps
  }
  const envUrl = process.env.APP_URL?.trim().replace(/\/+$/, '') || ''
  if (ALLOWED_REDIRECT_ORIGINS.includes(envUrl)) {
    return envUrl
  }
  return 'https://www.gimpsique.com.br'
}

interface AttemptRow {
  scope: string
  failed_count: number
  last_failed_at: string
  locked_until: string | null
}

async function getActiveLockSeconds(
  pool: Pool,
  emailHash: string,
  ipHash: string,
): Promise<number> {
  const { rows } = await pool.query<AttemptRow>(
    `SELECT scope, failed_count, last_failed_at, locked_until
     FROM public.auth_login_attempts
     WHERE (scope = 'email' AND identifier_hash = $1)
        OR (scope = 'ip' AND identifier_hash = $2)`,
    [emailHash, ipHash],
  )

  const nowMs = Date.now()
  let maxRetrySeconds = 0

  for (const row of rows) {
    if (!row.locked_until) continue
    const lockMs = new Date(row.locked_until).getTime()
    if (lockMs > nowMs) {
      const remaining = Math.ceil((lockMs - nowMs) / 1000)
      if (remaining > maxRetrySeconds) maxRetrySeconds = remaining
    }
  }

  return maxRetrySeconds
}

async function recordFailureBucket(
  pool: Pool,
  scope: 'email' | 'ip' | 'reset_email' | 'reset_ip',
  identifierHash: string,
  windowMs: number,
  computeLockSeconds: (count: number) => number,
): Promise<{ failedCount: number; lockSeconds: number }> {
  const now = new Date()
  const { rows } = await pool.query<AttemptRow>(
    `SELECT scope, failed_count, last_failed_at, locked_until
     FROM public.auth_login_attempts
     WHERE scope = $1 AND identifier_hash = $2`,
    [scope, identifierHash],
  )

  const existing = rows[0]
  let nextCount = 1
  if (existing) {
    const lastMs = new Date(existing.last_failed_at).getTime()
    if (now.getTime() - lastMs <= windowMs) {
      nextCount = existing.failed_count + 1
    }
  }

  const lockSeconds = computeLockSeconds(nextCount)
  const lockedUntil = lockSeconds > 0 ? new Date(now.getTime() + lockSeconds * 1000) : null

  await pool.query(
    `INSERT INTO public.auth_login_attempts
       (scope, identifier_hash, failed_count, first_failed_at, last_failed_at, locked_until)
     VALUES ($1, $2, $3, $4, $4, $5)
     ON CONFLICT (scope, identifier_hash)
     DO UPDATE SET
       failed_count = EXCLUDED.failed_count,
       first_failed_at = CASE
         WHEN EXCLUDED.failed_count = 1 THEN EXCLUDED.first_failed_at
         ELSE public.auth_login_attempts.first_failed_at
       END,
       last_failed_at = EXCLUDED.last_failed_at,
       locked_until = EXCLUDED.locked_until`,
    [scope, identifierHash, nextCount, now.toISOString(), lockedUntil ? lockedUntil.toISOString() : null],
  )

  return { failedCount: nextCount, lockSeconds }
}

interface AuthenticatedProfile {
  id: string
  auth_user_id: string
  nome: string
  email: string
  email_confirmado: boolean
}

async function resolveAuthenticatedProfile(
  authHeader: string | string[] | undefined,
  neonDataApiUrl: string | undefined,
): Promise<AuthenticatedProfile | null> {
  const rawHeader = Array.isArray(authHeader) ? authHeader[0] : authHeader
  if (!rawHeader || !rawHeader.startsWith('Bearer ')) return null
  const token = rawHeader.slice('Bearer '.length).trim()
  if (!token || token.split('.').length !== 3) return null

  const baseUrl = neonDataApiUrl?.trim().replace(/\/+$/, '')
  if (!baseUrl) return null

  try {
    const response = await fetch(
      `${baseUrl}/psicologos?select=id,auth_user_id,nome,email,email_confirmado&limit=1`,
      {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: 'application/json',
        },
      },
    )
    if (!response.ok) return null
    const rows = (await response.json()) as Partial<AuthenticatedProfile>[]
    if (!Array.isArray(rows) || rows.length === 0) return null
    const row = rows[0]
    if (!row?.id || !row?.auth_user_id || !row?.email) return null
    return {
      id: row.id,
      auth_user_id: row.auth_user_id,
      nome: row.nome ?? 'Psicólogo(a)',
      email: row.email.trim().toLowerCase(),
      email_confirmado: row.email_confirmado !== false,
    }
  } catch {
    return null
  }
}

async function verifyBearerMatchesEmail(
  authHeader: string | string[] | undefined,
  neonDataApiUrl: string | undefined,
  expectedEmail: string,
): Promise<boolean> {
  const profile = await resolveAuthenticatedProfile(authHeader, neonDataApiUrl)
  if (!profile) return false
  return profile.email === expectedEmail
}

interface VerificationCodeRow {
  id: string
  codigo_hash: string
  tentativas: number
  max_tentativas: number
  expires_at: string
  usado_em: string | null
  created_at: string
}

export interface AuthSecurityExecResult {
  status: number
  payload: Record<string, unknown>
}

export async function executarAuthSecurityAction(params: {
  req: VercelLikeRequest
  body: unknown
  databaseUrl: string | undefined
  neonAuthUrl: string | undefined
  neonDataApiUrl: string | undefined
  resendApiKey?: string | undefined
  emailFrom?: string | undefined
}): Promise<AuthSecurityExecResult> {
  const { req, body, databaseUrl, neonAuthUrl, neonDataApiUrl, resendApiKey, emailFrom } = params
  const resolvedResendKey = (resendApiKey ?? process.env.RESEND_API_KEY ?? '').trim()
  const resolvedFrom = resolveEmailFrom(emailFrom)

  if (!body || typeof body !== 'object') {
    return { status: 400, payload: { error: 'Requisição inválida.' } }
  }

  const reqData = body as Record<string, unknown>
  const acao = typeof reqData.acao === 'string' ? reqData.acao : ''
  const clientIp = extractClientIp(req)
  const ipHash = sha256(`ip:${clientIp}`)

  const pool = databaseUrl?.trim() ? getPool(databaseUrl.trim()) : null

  try {
    // ------------------------------------------------------------------------
    // 1. VERIFICAR LIMITE ANTES DO LOGIN
    // ------------------------------------------------------------------------
    if (acao === 'verificar_login') {
      const email = normalizeEmail(reqData.email)
      if (!email || !pool) {
        return { status: 200, payload: { allowed: true } }
      }

      const emailHash = sha256(`email:${email}`)
      const retryAfterSeconds = await getActiveLockSeconds(pool, emailHash, ipHash)

      if (retryAfterSeconds > 0) {
        return {
          status: 429,
          payload: {
            allowed: false,
            retry_after_seconds: retryAfterSeconds,
            error: buildGenericThrottleMessage(retryAfterSeconds),
          },
        }
      }

      return { status: 200, payload: { allowed: true } }
    }

    // ------------------------------------------------------------------------
    // 2. REGISTRAR FALHA DE LOGIN (PROGRESSIVO POR CONTA E POR IP)
    // ------------------------------------------------------------------------
    if (acao === 'registrar_falha_login') {
      const email = normalizeEmail(reqData.email)
      if (!email || !pool) {
        return { status: 200, payload: { locked: false, retry_after_seconds: 0 } }
      }

      const emailHash = sha256(`email:${email}`)
      const [emailRes, ipRes] = await Promise.all([
        recordFailureBucket(pool, 'email', emailHash, LOGIN_WINDOW_MS, calculateEmailLockSeconds),
        recordFailureBucket(pool, 'ip', ipHash, LOGIN_WINDOW_MS, calculateIpLockSeconds),
      ])

      const retryAfterSeconds = Math.max(emailRes.lockSeconds, ipRes.lockSeconds)
      if (retryAfterSeconds > 0) {
        return {
          status: 429,
          payload: {
            locked: true,
            retry_after_seconds: retryAfterSeconds,
            error: buildGenericThrottleMessage(retryAfterSeconds),
          },
        }
      }

      return {
        status: 200,
        payload: {
          locked: false,
          retry_after_seconds: 0,
        },
      }
    }

    // ------------------------------------------------------------------------
    // 3. LIMPAR CONTADOR APÓS LOGIN BEM-SUCEDIDO (EXIGE JWT VÁLIDO DA CONTA)
    // ------------------------------------------------------------------------
    if (acao === 'limpar_falhas_login') {
      const email = normalizeEmail(reqData.email)
      if (!email || !pool) {
        return { status: 200, payload: { ok: true } }
      }

      const verified = await verifyBearerMatchesEmail(
        req.headers.authorization,
        neonDataApiUrl,
        email,
      )
      if (!verified) {
        return { status: 200, payload: { ok: false } }
      }

      const emailHash = sha256(`email:${email}`)
      await pool.query(
        `DELETE FROM public.auth_login_attempts
         WHERE scope = 'email' AND identifier_hash = $1`,
        [emailHash],
      )

      return { status: 200, payload: { ok: true } }
    }

    // ------------------------------------------------------------------------
    // 3A. REGISTRAR ACEITE DOS TERMOS COM DATA/HORA, VERSÃO, IP E NAVEGADOR RESUMIDO
    // ------------------------------------------------------------------------
    if (acao === 'registrar_aceite_termos') {
      const profile = await resolveAuthenticatedProfile(req.headers.authorization, neonDataApiUrl)
      if (!profile) {
        return {
          status: 401,
          payload: { error: 'Sessão expirada. Faça login novamente para registrar o aceite.' },
        }
      }

      if (!pool) {
        return {
          status: 503,
          payload: { error: 'Serviço de banco de dados indisponível no momento.' },
        }
      }

      const rawVersion = typeof reqData.version === 'string' ? reqData.version.trim() : ''
      const version = rawVersion.slice(0, 40) || '2026-12-14'
      const safeIp = clientIp.slice(0, 64)
      const browserSummary = summarizeUserAgent(req.headers['user-agent'])

      await pool.query(
        `UPDATE public.psicologos
         SET termos_aceitos_em = NOW(),
             termos_versao = $1,
             termos_aceitos_ip = $2,
             termos_aceitos_navegador = $3,
             updated_at = NOW()
         WHERE id = $4`,
        [version, safeIp, browserSummary, profile.id],
      )

      return {
        status: 200,
        payload: {
          ok: true,
          termos_versao: version,
        },
      }
    }

    // ------------------------------------------------------------------------
    // 3B. ENVIAR CÓDIGO DE 6 DÍGITOS PARA CONFIRMAÇÃO DE E-MAIL (AUTENTICADO)
    // ------------------------------------------------------------------------
    if (acao === 'enviar_codigo_confirmacao') {
      const profile = await resolveAuthenticatedProfile(req.headers.authorization, neonDataApiUrl)
      if (!profile) {
        return {
          status: 401,
          payload: { error: 'Sessão expirada. Faça login novamente para confirmar seu e-mail.' },
        }
      }

      if (profile.email_confirmado) {
        return {
          status: 200,
          payload: { ok: true, alreadyConfirmed: true, emailSent: false },
        }
      }

      if (!pool) {
        return {
          status: 503,
          payload: { error: 'Serviço de banco de dados indisponível no momento.' },
        }
      }

      if (!resolvedResendKey) {
        await pool.query(
          `UPDATE public.psicologos
           SET email_confirmacao_envio_status = 'nao_configurado',
               updated_at = NOW()
           WHERE id = $1 AND email_confirmado = false`,
          [profile.id],
        )
        return {
          status: 200,
          payload: {
            ok: true,
            emailSent: false,
            fallbackPending: true,
            deliveryStatus: 'nao_configurado',
            message:
              'Seu acesso foi liberado com e-mail pendente de confirmação. Você poderá confirmar depois nas Configurações.',
          },
        }
      }

      const { rows: lastRows } = await pool.query<{ created_at: string }>(
        `SELECT created_at
         FROM public.codigos_verificacao_email
         WHERE email = $1 AND finalidade = 'confirmacao_email'
         ORDER BY created_at DESC
         LIMIT 1`,
        [profile.email],
      )

      if (lastRows[0]) {
        const elapsedSec = Math.floor((Date.now() - new Date(lastRows[0].created_at).getTime()) / 1000)
        if (elapsedSec < CODE_RESEND_COOLDOWN_SECONDS) {
          const remaining = CODE_RESEND_COOLDOWN_SECONDS - elapsedSec
          return {
            status: 429,
            payload: {
              error: `Aguarde ${remaining} ${remaining === 1 ? 'segundo' : 'segundos'} para solicitar um novo código.`,
              retry_after_seconds: remaining,
            },
          }
        }
      }

      // Limite de reenvios por janela de 1 hora (por conta e por IP)
      const [{ rows: emailHourRows }, { rows: ipHourRows }] = await Promise.all([
        pool.query<{ cnt: number }>(
          `SELECT COUNT(*)::int AS cnt
           FROM public.codigos_verificacao_email
           WHERE email = $1
             AND finalidade = 'confirmacao_email'
             AND created_at > NOW() - INTERVAL '1 hour'`,
          [profile.email],
        ),
        pool.query<{ cnt: number }>(
          `SELECT COUNT(*)::int AS cnt
           FROM public.codigos_verificacao_email
           WHERE solicitado_ip_hash = $1
             AND finalidade = 'confirmacao_email'
             AND created_at > NOW() - INTERVAL '1 hour'`,
          [ipHash],
        ),
      ])

      if (
        (emailHourRows[0]?.cnt ?? 0) >= CODE_MAX_SENDS_PER_HOUR_EMAIL ||
        (ipHourRows[0]?.cnt ?? 0) >= CODE_MAX_SENDS_PER_HOUR_IP
      ) {
        return {
          status: 429,
          payload: {
            error:
              'Você atingiu o limite de envios de código nesta hora. Aguarde alguns minutos ou fale com o suporte.',
            retry_after_seconds: 300,
          },
        }
      }

      const code = String(randomInt(100000, 1000000))
      const codeHash = hashVerificationCode(profile.email, 'confirmacao_email', code)

      // Invalida qualquer código anterior ainda aberto antes de gravar o novo hash
      await pool.query(
        `UPDATE public.codigos_verificacao_email
         SET usado_em = NOW()
         WHERE email = $1 AND finalidade = 'confirmacao_email' AND usado_em IS NULL`,
        [profile.email],
      )

      const { rows: inserted } = await pool.query<{ id: string }>(
        `INSERT INTO public.codigos_verificacao_email
           (email, finalidade, codigo_hash, tentativas, max_tentativas, expires_at, solicitado_ip_hash)
         VALUES
           ($1, 'confirmacao_email', $2, 0, $3, NOW() + ($4 || ' minutes')::interval, $5)
         RETURNING id`,
        [profile.email, codeHash, CODE_MAX_ATTEMPTS, String(CODE_EXPIRY_MINUTES), ipHash],
      )

      const sendResult = await sendCodeEmailViaResend({
        resendApiKey: resolvedResendKey,
        emailFrom: resolvedFrom,
        toEmail: profile.email,
        nome: profile.nome,
        code,
        finalidade: 'confirmacao_email',
      })

      if (!sendResult.ok) {
        if (inserted[0]?.id) {
          await pool
            .query(`DELETE FROM public.codigos_verificacao_email WHERE id = $1`, [inserted[0].id])
            .catch(() => {})
        }
        await pool.query(
          `UPDATE public.psicologos
           SET email_confirmacao_envio_status = 'falha_envio',
               updated_at = NOW()
           WHERE id = $1 AND email_confirmado = false`,
          [profile.id],
        )
        return {
          status: 200,
          payload: {
            ok: true,
            emailSent: false,
            fallbackPending: true,
            deliveryStatus: 'falha_envio',
            message:
              'Não foi possível enviar o e-mail de confirmação agora. Seu acesso foi liberado como pendente e você poderá confirmar depois.',
          },
        }
      }

      await pool.query(
        `UPDATE public.psicologos
         SET email_confirmacao_envio_status = 'enviado',
             updated_at = NOW()
         WHERE id = $1 AND email_confirmado = false`,
        [profile.id],
      )

      return {
        status: 200,
        payload: {
          ok: true,
          emailSent: true,
          fallbackPending: false,
          deliveryStatus: 'enviado',
          cooldownSeconds: CODE_RESEND_COOLDOWN_SECONDS,
          expiresMinutes: CODE_EXPIRY_MINUTES,
          message: 'Enviamos um código de 6 dígitos para o seu e-mail.',
        },
      }
    }

    // ------------------------------------------------------------------------
    // 3C. VERIFICAR CÓDIGO DE 6 DÍGITOS DE CONFIRMAÇÃO DE E-MAIL (AUTENTICADO)
    // ------------------------------------------------------------------------
    if (acao === 'verificar_codigo_confirmacao') {
      const profile = await resolveAuthenticatedProfile(req.headers.authorization, neonDataApiUrl)
      if (!profile) {
        return {
          status: 401,
          payload: { error: 'Sessão expirada. Faça login novamente para confirmar seu e-mail.' },
        }
      }

      if (profile.email_confirmado) {
        return {
          status: 200,
          payload: { ok: true, alreadyConfirmed: true, message: 'Seu e-mail já está confirmado.' },
        }
      }

      const rawCode = typeof reqData.code === 'string' ? reqData.code : ''
      const code = rawCode.replace(/\D/g, '')
      if (code.length !== 6) {
        return {
          status: 400,
          payload: { error: 'Digite os 6 números do código enviado para o seu e-mail.' },
        }
      }

      if (!pool) {
        return {
          status: 503,
          payload: { error: 'Serviço de banco de dados indisponível no momento.' },
        }
      }

      const { rows } = await pool.query<VerificationCodeRow>(
        `SELECT id, codigo_hash, tentativas, max_tentativas, expires_at, usado_em, created_at
         FROM public.codigos_verificacao_email
         WHERE email = $1 AND finalidade = 'confirmacao_email' AND usado_em IS NULL
         ORDER BY created_at DESC
         LIMIT 1`,
        [profile.email],
      )

      const record = rows[0]
      if (!record) {
        return {
          status: 400,
          payload: {
            error: 'Nenhum código ativo encontrado. Clique em "Reenviar código" para receber um novo.',
          },
        }
      }

      if (new Date(record.expires_at).getTime() <= Date.now()) {
        return {
          status: 400,
          payload: {
            error: `Este código expirou (validade de ${CODE_EXPIRY_MINUTES} minutos). Solicite um novo código.`,
          },
        }
      }

      if (record.tentativas >= record.max_tentativas) {
        return {
          status: 429,
          payload: {
            error: `Você atingiu o limite de ${record.max_tentativas} tentativas para este código. Solicite um novo código.`,
            remainingAttempts: 0,
          },
        }
      }

      const expectedHash = hashVerificationCode(profile.email, 'confirmacao_email', code)
      if (!safeHexEqual(expectedHash, record.codigo_hash)) {
        const nextAttempts = record.tentativas + 1
        await pool.query(
          `UPDATE public.codigos_verificacao_email
           SET tentativas = $1
           WHERE id = $2`,
          [nextAttempts, record.id],
        )
        const remaining = Math.max(0, record.max_tentativas - nextAttempts)
        if (remaining === 0) {
          return {
            status: 429,
            payload: {
              error: `Código incorreto. Limite de ${record.max_tentativas} tentativas atingido — clique em "Reenviar código".`,
              remainingAttempts: 0,
            },
          }
        }
        return {
          status: 400,
          payload: {
            error: `Código incorreto. Você ainda tem ${remaining} ${remaining === 1 ? 'tentativa' : 'tentativas'}.`,
            remainingAttempts: remaining,
          },
        }
      }

      const client = await pool.connect()
      try {
        await client.query('BEGIN')
        await client.query(
          `UPDATE public.codigos_verificacao_email
           SET usado_em = NOW()
           WHERE email = $1 AND finalidade = 'confirmacao_email' AND usado_em IS NULL`,
          [profile.email],
        )
        await client.query(
          `UPDATE public.psicologos
           SET email_confirmado = true,
               email_confirmado_em = COALESCE(email_confirmado_em, NOW()),
               updated_at = NOW()
           WHERE id = $1`,
          [profile.id],
        )
        await client.query(
          `UPDATE neon_auth."user"
           SET "emailVerified" = true,
               "updatedAt" = NOW()
           WHERE id = $1::uuid`,
          [profile.auth_user_id],
        )
        await client.query('COMMIT')
      } catch (txErr) {
        await client.query('ROLLBACK').catch(() => {})
        throw txErr
      } finally {
        client.release()
      }

      return {
        status: 200,
        payload: {
          ok: true,
          message: 'E-mail confirmado com sucesso! Liberando seu acesso...',
        },
      }
    }

    // ------------------------------------------------------------------------
    // 4. SOLICITAR RECUPERAÇÃO DE SENHA COM CÓDIGO DE 6 DÍGITOS (GENÉRICA)
    // ------------------------------------------------------------------------
    if (acao === 'solicitar_recuperacao') {
      const email = normalizeEmail(reqData.email)
      if (!email || !email.includes('@')) {
        return {
          status: 400,
          payload: { error: 'Informe um endereço de e-mail válido.' },
        }
      }

      let throttled = false
      if (pool) {
        const resetEmailHash = sha256(`reset_email:${email}`)
        const resetIpHash = sha256(`reset_ip:${clientIp}`)

        const { rows: lockRows } = await pool.query<AttemptRow>(
          `SELECT scope, failed_count, last_failed_at, locked_until
           FROM public.auth_login_attempts
           WHERE (scope = 'reset_email' AND identifier_hash = $1)
              OR (scope = 'reset_ip' AND identifier_hash = $2)`,
          [resetEmailHash, resetIpHash],
        )

        const nowMs = Date.now()
        const emailRow = lockRows.find((r) => r.scope === 'reset_email')
        if (emailRow) {
          const elapsedSec = Math.floor((nowMs - new Date(emailRow.last_failed_at).getTime()) / 1000)
          if (elapsedSec < CODE_RESEND_COOLDOWN_SECONDS) {
            const remaining = CODE_RESEND_COOLDOWN_SECONDS - elapsedSec
            return {
              status: 429,
              payload: {
                error: `Aguarde ${remaining} ${remaining === 1 ? 'segundo' : 'segundos'} para solicitar um novo código.`,
                retry_after_seconds: remaining,
              },
            }
          }
        }

        for (const r of lockRows) {
          if (r.locked_until && new Date(r.locked_until).getTime() > nowMs) {
            throttled = true
          }
        }

        if (!throttled) {
          await Promise.all([
            recordFailureBucket(pool, 'reset_email', resetEmailHash, RESET_WINDOW_MS, (c) =>
              c >= 6 ? 600 : 0,
            ),
            recordFailureBucket(pool, 'reset_ip', resetIpHash, RESET_WINDOW_MS, (c) =>
              c >= 15 ? 600 : 0,
            ),
          ])
        }
      }

      if (!throttled && pool && resolvedResendKey) {
        try {
          const { rows: userRows } = await pool.query<{ id: string; nome: string; email: string }>(
            `SELECT id, nome, email
             FROM public.psicologos
             WHERE lower(email) = $1
             LIMIT 1`,
            [email],
          )

          const targetUser = userRows[0]
          if (targetUser) {
            const code = String(randomInt(100000, 1000000))
            const codeHash = hashVerificationCode(email, 'recuperacao_senha', code)

            await pool.query(
              `UPDATE public.codigos_verificacao_email
               SET usado_em = NOW()
               WHERE email = $1 AND finalidade = 'recuperacao_senha' AND usado_em IS NULL`,
              [email],
            )

            await pool.query(
              `INSERT INTO public.codigos_verificacao_email
                 (email, finalidade, codigo_hash, tentativas, max_tentativas, expires_at, solicitado_ip_hash)
               VALUES
                 ($1, 'recuperacao_senha', $2, 0, $3, NOW() + ($4 || ' minutes')::interval, $5)`,
              [email, codeHash, CODE_MAX_ATTEMPTS, String(CODE_EXPIRY_MINUTES), ipHash],
            )

            await sendCodeEmailViaResend({
              resendApiKey: resolvedResendKey,
              emailFrom: resolvedFrom,
              toEmail: targetUser.email,
              nome: targetUser.nome,
              code,
              finalidade: 'recuperacao_senha',
            })
          }
        } catch (err) {
          console.error('[GimPsique /api/auth-security] Erro ao gerar código de recuperação:', err)
        }
      }

      // Sempre retorna 200 com a mesma mensagem genérica — nunca revela se o e-mail existe
      return {
        status: 200,
        payload: {
          ok: true,
          cooldownSeconds: CODE_RESEND_COOLDOWN_SECONDS,
          expiresMinutes: CODE_EXPIRY_MINUTES,
          message: GENERIC_RESET_MESSAGE,
        },
      }
    }

    // ------------------------------------------------------------------------
    // 4B. REDEFINIR SENHA COM CÓDIGO DE 6 DÍGITOS (ENCERRA OUTRAS SESSÕES)
    // ------------------------------------------------------------------------
    if (acao === 'redefinir_senha_com_codigo') {
      const email = normalizeEmail(reqData.email)
      const rawCode = typeof reqData.code === 'string' ? reqData.code : ''
      const code = rawCode.replace(/\D/g, '')
      const newPassword = typeof reqData.newPassword === 'string' ? reqData.newPassword : ''

      if (!email || !email.includes('@')) {
        return {
          status: 400,
          payload: { error: 'Informe o e-mail da sua conta.' },
        }
      }

      if (code.length !== 6) {
        return {
          status: 400,
          payload: { error: 'Digite os 6 números do código recebido por e-mail.' },
        }
      }

      const weakReason = validateStrongPasswordServer(newPassword)
      if (weakReason) {
        return { status: 400, payload: { error: weakReason } }
      }

      if (!pool) {
        return {
          status: 503,
          payload: { error: 'Serviço de banco de dados indisponível no momento.' },
        }
      }

      const genericCodeError =
        'Código inválido, expirado ou limite de 5 tentativas atingido. Confira os 6 números ou solicite um novo código.'

      const { rows } = await pool.query<VerificationCodeRow>(
        `SELECT id, codigo_hash, tentativas, max_tentativas, expires_at, usado_em, created_at
         FROM public.codigos_verificacao_email
         WHERE email = $1 AND finalidade = 'recuperacao_senha' AND usado_em IS NULL
         ORDER BY created_at DESC
         LIMIT 1`,
        [email],
      )

      const record = rows[0]
      if (
        !record ||
        new Date(record.expires_at).getTime() <= Date.now() ||
        record.tentativas >= record.max_tentativas
      ) {
        return { status: 400, payload: { error: genericCodeError } }
      }

      const expectedHash = hashVerificationCode(email, 'recuperacao_senha', code)
      if (!safeHexEqual(expectedHash, record.codigo_hash)) {
        await pool.query(
          `UPDATE public.codigos_verificacao_email
           SET tentativas = tentativas + 1
           WHERE id = $1`,
          [record.id],
        )
        return { status: 400, payload: { error: genericCodeError } }
      }

      const { rows: userRows } = await pool.query<{ id: string; auth_user_id: string }>(
        `SELECT id, auth_user_id
         FROM public.psicologos
         WHERE lower(email) = $1
         LIMIT 1`,
        [email],
      )

      const target = userRows[0]
      if (!target) {
        return { status: 400, payload: { error: genericCodeError } }
      }

      const passwordHash = hashBetterAuthPassword(newPassword)
      const emailHash = sha256(`email:${email}`)

      const client = await pool.connect()
      try {
        await client.query('BEGIN')

        const updateAcc = await client.query(
          `UPDATE neon_auth.account
           SET password = $1, "updatedAt" = NOW()
           WHERE "userId" = $2::uuid AND "providerId" = 'credential'`,
          [passwordHash, target.auth_user_id],
        )

        if ((updateAcc.rowCount ?? 0) === 0) {
          await client.query(
            `UPDATE neon_auth.account
             SET password = $1, "updatedAt" = NOW()
             WHERE "userId" = $2::uuid`,
            [passwordHash, target.auth_user_id],
          )
        }

        // Encerra todas as sessões abertas em outros dispositivos
        await client.query(`DELETE FROM neon_auth.session WHERE "userId" = $1::uuid`, [
          target.auth_user_id,
        ])

        await client.query(
          `UPDATE public.codigos_verificacao_email
           SET usado_em = NOW()
           WHERE email = $1 AND finalidade = 'recuperacao_senha' AND usado_em IS NULL`,
          [email],
        )

        await client.query(
          `DELETE FROM public.auth_login_attempts
           WHERE scope = 'email' AND identifier_hash = $1`,
          [emailHash],
        )

        await client.query(
          `UPDATE public.psicologos
           SET email_confirmado = true,
               email_confirmado_em = COALESCE(email_confirmado_em, NOW()),
               updated_at = NOW()
           WHERE id = $1`,
          [target.id],
        )

        await client.query(
          `UPDATE neon_auth."user"
           SET "emailVerified" = true,
               "updatedAt" = NOW()
           WHERE id = $1::uuid`,
          [target.auth_user_id],
        )

        await client.query('COMMIT')
      } catch (txErr) {
        await client.query('ROLLBACK').catch(() => {})
        throw txErr
      } finally {
        client.release()
      }

      return {
        status: 200,
        payload: {
          ok: true,
          message:
            'Senha redefinida com sucesso! Por segurança, outras sessões abertas foram encerradas. Faça login com sua nova senha.',
        },
      }
    }

    // ------------------------------------------------------------------------
    // 5. REDEFINIR SENHA COM TOKEN TEMPORÁRIO DE USO ÚNICO
    // ------------------------------------------------------------------------
    if (acao === 'redefinir_senha') {
      const token = typeof reqData.token === 'string' ? reqData.token.trim() : ''
      const newPassword = typeof reqData.newPassword === 'string' ? reqData.newPassword : ''

      if (!token || token.length < 8) {
        return {
          status: 400,
          payload: {
            error:
              'Este link de recuperação é inválido, expirou ou já foi utilizado. Solicite um novo link.',
          },
        }
      }

      const weakReason = validateStrongPasswordServer(newPassword)
      if (weakReason) {
        return { status: 400, payload: { error: weakReason } }
      }

      const authBase = neonAuthUrl?.trim().replace(/\/+$/, '')
      if (!authBase) {
        return {
          status: 503,
          payload: { error: 'Serviço de autenticação indisponível no momento.' },
        }
      }

      const origin = resolveSafeOrigin(req)
      const response = await fetch(`${authBase}/reset-password`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Origin: origin,
        },
        body: JSON.stringify({
          newPassword,
          token,
        }),
      })

      if (!response.ok) {
        return {
          status: 400,
          payload: {
            error:
              'Este link de recuperação é inválido, expirou ou já foi utilizado. Solicite um novo link.',
          },
        }
      }

      return {
        status: 200,
        payload: {
          ok: true,
          message: 'Senha redefinida com sucesso! Você já pode entrar com sua nova senha.',
        },
      }
    }

    return { status: 400, payload: { error: 'Ação de segurança não reconhecida.' } }
  } catch (err) {
    console.error('[GimPsique /api/auth-security] Erro inesperado:', err)
    return {
      status: 500,
      payload: { error: 'Não foi possível processar a solicitação de segurança no momento.' },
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
      sendJson(res, 413, { error: 'Conteúdo enviado excede o limite permitido.' })
      return
    }
    sendJson(res, 400, { error: 'JSON inválido.' })
    return
  }

  const result = await executarAuthSecurityAction({
    req,
    body,
    databaseUrl: process.env.DATABASE_URL,
    neonAuthUrl: process.env.VITE_NEON_AUTH_URL,
    neonDataApiUrl: process.env.VITE_NEON_DATA_API_URL,
    resendApiKey: process.env.RESEND_API_KEY,
    emailFrom: process.env.EMAIL_FROM || process.env.LEMBRETE_EMAIL_FROM || process.env.BACKUP_EMAIL_FROM,
  })
  sendJson(res, result.status, result.payload)
}
