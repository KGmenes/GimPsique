import { createHash } from 'node:crypto'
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

const ALLOWED_REDIRECT_ORIGINS = [
  'https://www.gimpsique.com.br',
  'https://gimpsique.com.br',
  'https://gim-psique.vercel.app',
  'https://gim-psique-cdtychu72-nutri-gimenes.vercel.app',
  'http://127.0.0.1:5173',
  'http://localhost:5173',
]

const GENERIC_RESET_MESSAGE =
  'Se este e-mail estiver cadastrado, você receberá as instruções para redefinir sua senha em instantes.'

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

async function verifyBearerMatchesEmail(
  authHeader: string | string[] | undefined,
  neonDataApiUrl: string | undefined,
  expectedEmail: string,
): Promise<boolean> {
  const rawHeader = Array.isArray(authHeader) ? authHeader[0] : authHeader
  if (!rawHeader || !rawHeader.startsWith('Bearer ')) return false
  const token = rawHeader.slice('Bearer '.length).trim()
  if (!token || token.split('.').length !== 3) return false

  const baseUrl = neonDataApiUrl?.trim().replace(/\/+$/, '')
  if (!baseUrl) return false

  try {
    const response = await fetch(`${baseUrl}/psicologos?select=email&limit=1`, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/json',
      },
    })
    if (!response.ok) return false
    const rows = (await response.json()) as { email?: string }[]
    if (!Array.isArray(rows) || rows.length === 0) return false
    return (rows[0]?.email ?? '').trim().toLowerCase() === expectedEmail
  } catch {
    return false
  }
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
}): Promise<AuthSecurityExecResult> {
  const { req, body, databaseUrl, neonAuthUrl, neonDataApiUrl } = params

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
    // 4. SOLICITAR RECUPERAÇÃO DE SENHA (RESPOSTA SEMPRE GENÉRICA)
    // ------------------------------------------------------------------------
    if (acao === 'solicitar_recuperacao') {
      const email = normalizeEmail(reqData.email)
      if (!email || !email.includes('@')) {
        return {
          status: 400,
          payload: { error: 'Informe um endereço de e-mail válido.' },
        }
      }

      // Rate-limit silencioso para evitar abuso/enumeração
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
        for (const r of lockRows) {
          if (r.locked_until && new Date(r.locked_until).getTime() > nowMs) {
            throttled = true
          }
        }

        if (!throttled) {
          await Promise.all([
            recordFailureBucket(pool, 'reset_email', resetEmailHash, RESET_WINDOW_MS, (c) =>
              c >= 3 ? 600 : 0,
            ),
            recordFailureBucket(pool, 'reset_ip', resetIpHash, RESET_WINDOW_MS, (c) =>
              c >= 10 ? 600 : 0,
            ),
          ])
        }
      }

      const authBase = neonAuthUrl?.trim().replace(/\/+$/, '')
      if (!throttled && authBase) {
        const origin = resolveSafeOrigin(req)
        const redirectTo = `${origin}/redefinir-senha`
        try {
          await fetch(`${authBase}/request-password-reset`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Origin: origin,
            },
            body: JSON.stringify({
              email,
              redirectTo,
            }),
          })
        } catch (err) {
          console.error('[GimPsique /api/auth-security] Erro ao solicitar reset no Neon Auth:', err)
        }
      }

      // Sempre retorna 200 com mensagem genérica — nunca revela se o e-mail existe
      return {
        status: 200,
        payload: {
          ok: true,
          message: GENERIC_RESET_MESSAGE,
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
  })
  sendJson(res, result.status, result.payload)
}
