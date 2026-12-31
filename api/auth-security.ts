import {
  createCipheriv,
  createDecipheriv,
  createHash,
  createHmac,
  randomBytes,
  randomInt,
  scryptSync,
  timingSafeEqual,
} from 'node:crypto'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { Pool } from 'pg'
import {
  applyStrictApiOriginGuard,
  sanitizePublicErrorMessage,
  validateUploadedFileBytes,
} from '../scripts/security-guard.mjs'

interface VercelLikeRequest extends IncomingMessage {
  body?: unknown
}

interface VercelLikeResponse extends ServerResponse {
  status?: (code: number) => VercelLikeResponse
  json?: (payload: unknown) => void
}

const MAX_BODY_BYTES = 16 * 1024
const SUPER_ADMIN_EMAIL = 'gimeneskevin@gmail.com'
const TWO_FACTOR_COOKIE_NAME = 'gp_2fa_session'
const TWO_FACTOR_SESSION_HOURS = 12
const ADMIN_2FA_IDLE_MINUTES = 10
const ADMIN_PASSWORD_MAX_AGE_DAYS = 90
const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'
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

function verifyBetterAuthPassword(password: string, storedHash: string | null | undefined): boolean {
  if (!storedHash || !storedHash.includes(':')) return false
  const [salt, expectedHex] = storedHash.split(':')
  if (!salt || !expectedHex) return false
  try {
    const derived = scryptSync(password.normalize('NFKC'), salt, 64, {
      N: 16384,
      r: 16,
      p: 1,
      maxmem: 128 * 16384 * 16 * 2,
    })
    const expectedBuf = Buffer.from(expectedHex, 'hex')
    if (derived.length !== expectedBuf.length) return false
    return timingSafeEqual(derived, expectedBuf)
  } catch {
    return false
  }
}

function getTwoFactorEncryptionKey(databaseUrl: string): Buffer {
  const seed = process.env.TWO_FACTOR_ENCRYPTION_KEY?.trim() || databaseUrl.trim()
  return createHash('sha256').update(`gimpsique-totp-key:v1:${seed}`).digest()
}

function encryptTotpSecret(plainSecret: string, databaseUrl: string): string {
  const key = getTwoFactorEncryptionKey(databaseUrl)
  const iv = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', key, iv)
  const encrypted = Buffer.concat([cipher.update(plainSecret, 'utf8'), cipher.final()])
  const tag = cipher.getAuthTag()
  return `v1:${iv.toString('hex')}:${tag.toString('hex')}:${encrypted.toString('hex')}`
}

function decryptTotpSecret(payload: string, databaseUrl: string): string | null {
  try {
    const parts = payload.split(':')
    if (parts.length !== 4 || parts[0] !== 'v1') return null
    const key = getTwoFactorEncryptionKey(databaseUrl)
    const iv = Buffer.from(parts[1], 'hex')
    const tag = Buffer.from(parts[2], 'hex')
    const data = Buffer.from(parts[3], 'hex')
    const decipher = createDecipheriv('aes-256-gcm', key, iv)
    decipher.setAuthTag(tag)
    return Buffer.concat([decipher.update(data), decipher.final()]).toString('utf8')
  } catch {
    return null
  }
}

export function encodeBase32(bytes: Buffer): string {
  let bits = 0
  let value = 0
  let output = ''
  for (const byte of bytes) {
    value = (value << 8) | byte
    bits += 8
    while (bits >= 5) {
      output += BASE32_ALPHABET[(value >>> (bits - 5)) & 31]
      bits -= 5
    }
  }
  if (bits > 0) {
    output += BASE32_ALPHABET[(value << (5 - bits)) & 31]
  }
  return output
}

function decodeBase32(input: string): Buffer {
  const clean = input.toUpperCase().replace(/[^A-Z2-7]/g, '')
  let bits = 0
  let value = 0
  const out: number[] = []
  for (const ch of clean) {
    const idx = BASE32_ALPHABET.indexOf(ch)
    if (idx === -1) continue
    value = (value << 5) | idx
    bits += 5
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 255)
      bits -= 8
    }
  }
  return Buffer.from(out)
}

export function computeTotpAtCounter(secretBase32: string, counter: number): string {
  const key = decodeBase32(secretBase32)
  const buf = Buffer.alloc(8)
  const high = Math.floor(counter / 0x100000000)
  const low = counter >>> 0
  buf.writeUInt32BE(high, 0)
  buf.writeUInt32BE(low, 4)
  const hmac = createHmac('sha1', key).update(buf).digest()
  const offset = hmac[hmac.length - 1] & 0x0f
  const binCode =
    ((hmac[offset] & 0x7f) << 24) |
    ((hmac[offset + 1] & 0xff) << 16) |
    ((hmac[offset + 2] & 0xff) << 8) |
    (hmac[offset + 3] & 0xff)
  return String(binCode % 1_000_000).padStart(6, '0')
}

export function isValidBase32Secret(value: string | null | undefined): value is string {
  return (
    typeof value === 'string' &&
    /^[A-Z2-7]{16,64}$/.test(value) &&
    value.length % 8 === 0
  )
}

export function buildOtpAuthUri(params: {
  secretBase32: string
  email: string
  isOwner: boolean
}): string {
  const cleanSecret = params.secretBase32.trim().toUpperCase().replace(/=+$/g, '')
  if (!isValidBase32Secret(cleanSecret)) {
    throw new Error('INVALID_BASE32_SECRET')
  }
  const issuer = 'GimPsique'
  const cleanEmail = params.email
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '')
    .replace(/[^a-z0-9@._+-]/g, '')
  const safeAccount = params.isOwner
    ? `admin-${cleanEmail || 'gimpsique'}`
    : cleanEmail || 'conta'
  // Padrão oficial Google Authenticator Key URI Format:
  // - otpauth://totp/ (TOTP: 6 dígitos, SHA1, 30 segundos por padrão)
  // - emissor e conta separados por ":" literal, com conta URL-encoded (@ -> %40)
  // - segredo Base32 puro (A-Z e 2-7, múltiplo de 8, sem espaços nem "=")
  // - emissor GimPsique idêntico no prefixo do label e no parâmetro issuer
  // - sem parâmetros repetidos, inventados ou redundantes (QR mais limpo e menos denso)
  const encodedIssuer = encodeURIComponent(issuer)
  const encodedAccount = encodeURIComponent(safeAccount)
  return `otpauth://totp/${encodedIssuer}:${encodedAccount}?secret=${cleanSecret}&issuer=${encodedIssuer}`
}

export function verifyTotpCode(secretBase32: string, rawCode: string, nowMs = Date.now()): boolean {
  const digits = rawCode.replace(/\D/g, '')
  if (digits.length !== 6) return false
  const step = Math.floor(nowMs / 30_000)
  const inputBuf = Buffer.from(digits, 'utf8')
  for (const delta of [-2, -1, 0, 1, 2]) {
    const expected = computeTotpAtCounter(secretBase32, step + delta)
    if (timingSafeEqual(inputBuf, Buffer.from(expected, 'utf8'))) {
      return true
    }
  }
  return false
}

function generateRecoveryCodes(count = 8): string[] {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  const codes: string[] = []
  for (let i = 0; i < count; i += 1) {
    let part1 = ''
    let part2 = ''
    for (let j = 0; j < 4; j += 1) {
      part1 += chars[randomInt(0, chars.length)]
      part2 += chars[randomInt(0, chars.length)]
    }
    codes.push(`${part1}-${part2}`)
  }
  return codes
}

function normalizeRecoveryCode(raw: string): string {
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, '')
}

function hashRecoveryCode(psicologoId: string, normalizedCode: string): string {
  return sha256(`gimpsique-2fa-rec:v1:${psicologoId}:${normalizedCode}`)
}

function parseCookieValue(req: VercelLikeRequest, cookieName: string): string | null {
  const rawCookie = req.headers.cookie
  if (!rawCookie || typeof rawCookie !== 'string') return null
  const parts = rawCookie.split(';')
  for (const part of parts) {
    const idx = part.indexOf('=')
    if (idx === -1) continue
    const k = part.slice(0, idx).trim()
    if (k === cookieName) {
      const val = part.slice(idx + 1).trim()
      return val || null
    }
  }
  return null
}

function isSecureRequest(req: VercelLikeRequest): boolean {
  const proto = req.headers['x-forwarded-proto']
  const host = (req.headers['x-forwarded-host'] || req.headers.host || '').toString()
  if (host.startsWith('localhost') || host.startsWith('127.0.0.1')) return false
  if (typeof proto === 'string' && proto.includes('http') && !proto.includes('https')) return false
  return true
}

function buildTwoFactorSetCookie(
  req: VercelLikeRequest,
  value: string,
  maxAgeSeconds: number | null,
): string {
  const securePart = isSecureRequest(req) ? '; Secure' : ''
  // maxAgeSeconds === null gera cookie de sessão (apaga automaticamente ao fechar o navegador)
  const agePart = maxAgeSeconds === null ? '' : `; Max-Age=${maxAgeSeconds}`
  return `${TWO_FACTOR_COOKIE_NAME}=${value}; Path=/; HttpOnly; SameSite=Lax${agePart}${securePart}`
}

function validateStrongAdminPasswordServer(password: string): string | null {
  if (password.length < 12) {
    return 'A senha de administrador precisa ter no mínimo 12 caracteres, com letra maiúscula, minúscula, número e símbolo.'
  }
  const baseErr = validateStrongPasswordServer(password)
  if (baseErr) return baseErr
  const hasUpper = /[A-Z]/.test(password)
  const hasLower = /[a-z]/.test(password)
  const hasDigit = /\d/.test(password)
  const hasSymbol = /[^a-zA-Z0-9\s]/.test(password)
  if (!hasUpper || !hasLower || !hasDigit || !hasSymbol) {
    return 'A senha de administrador deve combinar letra maiúscula, minúscula, número e símbolo.'
  }
  return null
}

function formatSaoPauloDateTime(date = new Date()): string {
  return new Intl.DateTimeFormat('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date)
}

async function sendAdminSecurityAlertEmail(params: {
  resendApiKey: string | undefined
  emailFrom: string
  toEmail: string
  titulo: string
  mensagem: string
  ip: string
  aparelho: string
  urgente?: boolean
}): Promise<void> {
  if (!params.resendApiKey?.trim()) return
  const whenBr = formatSaoPauloDateTime(new Date())
  const accent = params.urgente ? '#b91c1c' : '#1d4ed8'
  const html = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 540px; margin: 0 auto; padding: 28px 20px; color: #0f172a; background: #ffffff;">
      <div style="border-bottom: 1px solid #e2e8f0; padding-bottom: 14px; margin-bottom: 20px;">
        <div style="font-size: 20px; font-weight: 700; color: #0b2447;">GimPsique</div>
        <div style="font-size: 11px; font-weight: 600; color: #64748b; letter-spacing: 0.14em; text-transform: uppercase;">Sistema para Psicólogos</div>
      </div>
      <h1 style="font-size: 18px; font-weight: 700; color: ${accent}; margin: 0 0 12px;">${escapeHtml(params.titulo)}</h1>
      <p style="font-size: 14px; line-height: 1.6; color: #334155; margin: 0 0 18px;">${escapeHtml(params.mensagem)}</p>
      <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 12px; padding: 14px 16px; font-size: 13px; color: #334155;">
        <p style="margin: 0 0 6px;"><strong>Data e hora (Brasília):</strong> ${escapeHtml(whenBr)}</p>
        <p style="margin: 0 0 6px;"><strong>Aparelho / navegador:</strong> ${escapeHtml(params.aparelho)}</p>
        <p style="margin: 0;"><strong>Endereço IP:</strong> ${escapeHtml(params.ip)}</p>
      </div>
      <p style="font-size: 12px; color: #64748b; margin-top: 18px;">
        Se você não reconhece este acesso, troque a senha imediatamente e revise os acessos na área de Administração.
      </p>
    </div>
  `.trim()

  const text = `${params.titulo}\n\n${params.mensagem}\n\nData e hora: ${whenBr}\nAparelho: ${params.aparelho}\nIP: ${params.ip}\n\nGimPsique — https://www.gimpsique.com.br`

  try {
    await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${params.resendApiKey.trim()}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: params.emailFrom,
        to: [params.toEmail],
        subject: `${params.titulo} — GimPsique`,
        html,
        text,
      }),
    })
  } catch (err) {
    console.error('[GimPsique /api/auth-security] Falha ao enviar alerta admin:', err)
  }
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

async function sendFailedLoginAlertEmail(params: {
  resendApiKey: string
  emailFrom: string
  toEmail: string
  nome: string
  failedCount: number
  lockSeconds: number
  ip: string
  aparelho: string
}): Promise<void> {
  if (!params.resendApiKey?.trim()) return
  const whenBr = formatSaoPauloDateTime(new Date())
  const waitLabel = formatWaitDuration(params.lockSeconds)
  const html = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 540px; margin: 0 auto; padding: 28px 20px; color: #0f172a; background: #ffffff;">
      <div style="border-bottom: 1px solid #e2e8f0; padding-bottom: 14px; margin-bottom: 20px;">
        <div style="font-size: 20px; font-weight: 700; color: #0b2447;">GimPsique</div>
        <div style="font-size: 11px; font-weight: 600; color: #64748b; letter-spacing: 0.14em; text-transform: uppercase;">Sistema para Psicólogos</div>
      </div>
      <h1 style="font-size: 18px; font-weight: 700; color: #b91c1c; margin: 0 0 12px;">Alerta de tentativas de senha incorreta</h1>
      <p style="font-size: 14px; line-height: 1.6; color: #334155; margin: 0 0 14px;">
        Olá, ${escapeHtml(params.nome)}. Identificamos ${params.failedCount} tentativas seguidas de senha incorreta na sua conta GimPsique. Por proteção, novas tentativas foram temporariamente pausadas por ${escapeHtml(waitLabel)}.
      </p>
      <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 12px; padding: 14px 16px; font-size: 13px; color: #334155; margin-bottom: 16px;">
        <p style="margin: 0 0 6px;"><strong>Data e hora (Brasília):</strong> ${escapeHtml(whenBr)}</p>
        <p style="margin: 0 0 6px;"><strong>Aparelho / navegador:</strong> ${escapeHtml(params.aparelho)}</p>
        <p style="margin: 0;"><strong>Endereço IP:</strong> ${escapeHtml(params.ip)}</p>
      </div>
      <p style="font-size: 13px; line-height: 1.6; color: #334155; margin: 0;">
        <strong>Se não foi você:</strong> recomendamos trocar sua senha imediatamente em "Esqueci minha senha" na tela de login ou nas Configurações de Segurança. Você nunca fica travado para sempre: sempre pode recuperar o acesso pelo seu e-mail.
      </p>
    </div>
  `.trim()

  const text = `Alerta de segurança GimPsique\n\nOlá, ${params.nome}. Identificamos ${params.failedCount} tentativas seguidas de senha incorreta na sua conta.\nData e hora (Brasília): ${whenBr}\nAparelho: ${params.aparelho}\nIP: ${params.ip}\n\nSe não foi você, troque sua senha assim que possível usando "Esqueci minha senha" em https://www.gimpsique.com.br/esqueci-senha`

  try {
    await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${params.resendApiKey.trim()}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: params.emailFrom,
        to: [params.toEmail],
        subject: 'Alerta: tentativas seguidas de senha incorreta no GimPsique',
        html,
        text,
      }),
    })
  } catch (err) {
    console.error('[GimPsique /api/auth-security] Falha ao enviar alerta de senha errada:', err)
  }
}

async function getSingleBucketLockSeconds(
  pool: Pool,
  scope: 'tfa_user' | 'email_confirm' | 'colab_code',
  identifierHash: string,
): Promise<number> {
  const { rows } = await pool.query<AttemptRow>(
    `SELECT scope, failed_count, last_failed_at, locked_until
     FROM public.auth_login_attempts
     WHERE scope = $1 AND identifier_hash = $2
     LIMIT 1`,
    [scope, identifierHash],
  )
  const row = rows[0]
  if (!row?.locked_until) return 0
  const lockMs = new Date(row.locked_until).getTime()
  const nowMs = Date.now()
  return lockMs > nowMs ? Math.ceil((lockMs - nowMs) / 1000) : 0
}

async function recordFailureBucket(
  pool: Pool,
  scope:
    | 'email'
    | 'ip'
    | 'reset_email'
    | 'reset_ip'
    | 'tfa_user'
    | 'email_confirm'
    | 'colab_code',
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
  setCookies?: string[]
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

      // Avisa o dono da conta por e-mail quando houver muitas tentativas seguidas (sem jamais revelar na resposta se o e-mail existe)
      if (
        resolvedResendKey &&
        (emailRes.failedCount === 5 || emailRes.failedCount === 8 || emailRes.failedCount === 12)
      ) {
        try {
          const { rows: targetRows } = await pool.query<{ nome: string; email: string }>(
            `SELECT nome, email FROM public.psicologos WHERE lower(email) = $1 LIMIT 1`,
            [email],
          )
          if (targetRows[0]) {
            await sendFailedLoginAlertEmail({
              resendApiKey: resolvedResendKey,
              emailFrom: resolvedFrom,
              toEmail: targetRows[0].email,
              nome: targetRows[0].nome,
              failedCount: emailRes.failedCount,
              lockSeconds: Math.max(emailRes.lockSeconds, 30),
              ip: clientIp,
              aparelho: summarizeUserAgent(req.headers['user-agent']),
            })
          }
        } catch {
          // nunca altera a resposta genérica de login
        }
      }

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

      const emailConfirmHash = sha256(`email_confirm:${profile.id}`)
      const confirmLockSeconds = await getSingleBucketLockSeconds(
        pool,
        'email_confirm',
        emailConfirmHash,
      )
      if (confirmLockSeconds > 0) {
        return {
          status: 429,
          payload: {
            error: buildGenericThrottleMessage(confirmLockSeconds),
            retry_after_seconds: confirmLockSeconds,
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
        const throttleRes = await recordFailureBucket(
          pool,
          'email_confirm',
          emailConfirmHash,
          LOGIN_WINDOW_MS,
          calculateEmailLockSeconds,
        )
        if (throttleRes.lockSeconds > 0) {
          return {
            status: 429,
            payload: {
              error: buildGenericThrottleMessage(throttleRes.lockSeconds),
              retry_after_seconds: throttleRes.lockSeconds,
              remainingAttempts: 0,
            },
          }
        }
        const remaining = Math.max(0, record.max_tentativas - nextAttempts)
        if (remaining === 0) {
          return {
            status: 429,
            payload: {
              error: `Código incorreto. Limite de ${record.max_tentativas} tentativas atingido. Clique em "Reenviar código".`,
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

      await pool
        .query(
          `DELETE FROM public.auth_login_attempts
           WHERE scope = 'email_confirm' AND identifier_hash = $1`,
          [emailConfirmHash],
        )
        .catch(() => {})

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
           WHERE (scope = 'email' AND identifier_hash = $1)
              OR (scope = 'ip' AND identifier_hash = $2)`,
          [emailHash, ipHash],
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

      // 1. Verifica link temporário de uso único enviado pelo Admin (public.password_reset_links)
      if (pool) {
        const tokenHash = sha256(token)
        const linkClient = await pool.connect()
        try {
          await linkClient.query('BEGIN')
          const linkRes = await linkClient.query<{
            id: string
            psicologo_id: string
            auth_user_id: string
          }>(
            `SELECT id, psicologo_id, auth_user_id
             FROM public.password_reset_links
             WHERE token_hash = $1
               AND usado_em IS NULL
               AND expires_at > NOW()
             FOR UPDATE`,
            [tokenHash],
          )
          if (linkRes.rows[0]) {
            const resetLink = linkRes.rows[0]
            const hashedPassword = hashBetterAuthPassword(newPassword)
            const upd = await linkClient.query(
              `UPDATE neon_auth.account
               SET password = $1, "updatedAt" = NOW()
               WHERE "userId" = $2::uuid AND "providerId" = 'credential'`,
              [hashedPassword, resetLink.auth_user_id],
            )
            if (upd.rowCount === 0) {
              await linkClient.query(
                `INSERT INTO neon_auth.account (id, "accountId", "providerId", "userId", password, "createdAt", "updatedAt")
                 VALUES (gen_random_uuid(), $1, 'credential', $1::uuid, $2, NOW(), NOW())`,
                [resetLink.auth_user_id, hashedPassword],
              )
            }
            await linkClient.query(`DELETE FROM neon_auth.session WHERE "userId" = $1::uuid`, [
              resetLink.auth_user_id,
            ])
            await linkClient.query(
              `UPDATE public.password_reset_links SET usado_em = NOW() WHERE id = $1`,
              [resetLink.id],
            )
            await linkClient.query('COMMIT')
            return { status: 200, payload: { ok: true } }
          }
          await linkClient.query('ROLLBACK')
        } catch (err) {
          await linkClient.query('ROLLBACK').catch(() => {})
          console.error('[GimPsique redefinir_senha link]', err)
          return {
            status: 500,
            payload: { error: 'Não foi possível redefinir sua senha agora. Tente novamente.' },
          }
        } finally {
          linkClient.release()
        }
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

    // ------------------------------------------------------------------------
    // 7. ENCERRAR SESSÃO 2FA (LOGOUT OU INÍCIO DE NOVO LOGIN)
    // ------------------------------------------------------------------------
    if (acao === 'encerrar_sessao_2fa') {
      const cookieVal = parseCookieValue(req, TWO_FACTOR_COOKIE_NAME)
      if (cookieVal && pool) {
        await pool
          .query(`DELETE FROM public.sessoes_2fa_verificadas WHERE session_fingerprint = $1`, [
            sha256(cookieVal),
          ])
          .catch(() => {})
      }
      return {
        status: 200,
        payload: { ok: true },
        setCookies: [buildTwoFactorSetCookie(req, '', 0)],
      }
    }

    if (!pool || !databaseUrl) {
      return {
        status: 503,
        payload: { error: 'Serviço de banco de dados indisponível no momento.' },
      }
    }

    // ------------------------------------------------------------------------
    // 6. DESBLOQUEIO DA TRANCA POR INATIVIDADE (VALIDA SENHA SEM PERDER ESTADO)
    // ------------------------------------------------------------------------
    if (acao === 'verificar_senha_desbloqueio') {
      const profile = await resolveAuthenticatedProfile(req.headers.authorization, neonDataApiUrl)
      if (!profile) {
        return { status: 401, payload: { error: 'Sessão expirada. Entre novamente na sua conta.' } }
      }
      const password = typeof reqData.password === 'string' ? reqData.password : ''
      if (!password) {
        return { status: 400, payload: { error: 'Digite a senha da sua conta para desbloquear.' } }
      }

      const { rows: accRows } = await pool.query<{ password: string | null }>(
        `SELECT password
         FROM neon_auth.account
         WHERE "userId" = $1::uuid AND "providerId" = 'credential'
         LIMIT 1`,
        [profile.auth_user_id],
      )
      const valid = verifyBetterAuthPassword(password, accRows[0]?.password)
      if (!valid) {
        return {
          status: 401,
          payload: { error: 'Senha incorreta. Confira com calma e tente novamente.' },
        }
      }
      // Atualiza o timestamp da sessão 2FA ao desbloquear a tela (mantém vivo dentro dos 10 min no servidor)
      const { rows: ownerRows } = await pool.query<{
        role: string | null
        email: string | null
        two_factor_ativo: boolean
      }>(
        `SELECT role, email, COALESCE(two_factor_ativo, FALSE) AS two_factor_ativo
         FROM public.psicologos
         WHERE id = $1
         LIMIT 1`,
        [profile.id],
      )
      const ownerRow = ownerRows[0]
      const isOwner =
        ownerRow?.role === 'super_admin' ||
        ownerRow?.email?.trim().toLowerCase() === SUPER_ADMIN_EMAIL ||
        profile.email === SUPER_ADMIN_EMAIL
      const unlockCookie = parseCookieValue(req, TWO_FACTOR_COOKIE_NAME)
      if (unlockCookie) {
        const { rows: refreshedRows } = await pool.query<{ id: string }>(
          `UPDATE public.sessoes_2fa_verificadas
           SET ultima_atividade_em = NOW()
           WHERE psicologo_id = $1
             AND session_fingerprint = $2
             AND expires_at > NOW()
             AND ultima_atividade_em > NOW() - make_interval(mins => $3)
           RETURNING id`,
          [profile.id, sha256(unlockCookie), ADMIN_2FA_IDLE_MINUTES],
        )
        if (isOwner && refreshedRows.length === 0) {
          await pool
            .query(
              `DELETE FROM public.sessoes_2fa_verificadas
               WHERE psicologo_id = $1 AND session_fingerprint = $2`,
              [profile.id, sha256(unlockCookie)],
            )
            .catch(() => {})
          return {
            status: 401,
            setCookies: [buildTwoFactorSetCookie(req, '', 0)],
            payload: {
              code: 'SESSION_IDLE_EXPIRED',
              error:
                'Sessão encerrada por inatividade. Entre novamente com e-mail, senha e código em duas etapas.',
            },
          }
        }
      } else if (isOwner && ownerRow?.two_factor_ativo) {
        return {
          status: 401,
          setCookies: [buildTwoFactorSetCookie(req, '', 0)],
          payload: {
            code: 'SESSION_IDLE_EXPIRED',
            error:
              'Sessão encerrada por inatividade. Entre novamente com e-mail, senha e código em duas etapas.',
          },
        }
      }

      return { status: 200, payload: { ok: true } }
    }

    // ------------------------------------------------------------------------
    // 8. AVALIAR FORÇA DA SENHA DO ADMIN NO LOGIN (SEM GUARDAR SENHA)
    // ------------------------------------------------------------------------
    if (acao === 'avaliar_senha_login') {
      const profile = await resolveAuthenticatedProfile(req.headers.authorization, neonDataApiUrl)
      if (!profile) {
        return { status: 401, payload: { error: 'Sessão não autenticada.' } }
      }
      const { rows: pRows } = await pool.query<{ role: string; email: string }>(
        `SELECT role, email FROM public.psicologos WHERE id = $1 LIMIT 1`,
        [profile.id],
      )
      const pRow = pRows[0]
      const isOwner =
        pRow?.role === 'super_admin' || pRow?.email?.trim().toLowerCase() === SUPER_ADMIN_EMAIL
      if (!isOwner) {
        return { status: 200, payload: { ok: true } }
      }
      const password = typeof reqData.password === 'string' ? reqData.password : ''
      const isStrong = password ? validateStrongAdminPasswordServer(password) === null : false
      await pool.query(
        `UPDATE public.psicologos SET senha_forte_admin = $2 WHERE id = $1`,
        [profile.id, isStrong],
      )
      return { status: 200, payload: { ok: true, senha_forte_admin: isStrong } }
    }

    // ------------------------------------------------------------------------
    // 9. STATUS 2FA + DETECÇÃO AUTOMÁTICA DE RESET DE EMERGÊNCIA DO DONO
    // ------------------------------------------------------------------------
    if (acao === 'status_seguranca_2fa') {
      const profile = await resolveAuthenticatedProfile(req.headers.authorization, neonDataApiUrl)
      if (!profile) {
        return { status: 401, payload: { error: 'Sessão não autenticada.' } }
      }

      const { rows: psiRows } = await pool.query<{
        id: string
        nome: string
        email: string
        role: string
        two_factor_ativo: boolean
        two_factor_ja_configurado: boolean
        senha_atualizada_em: string | null
        senha_forte_admin: boolean | null
      }>(
        `SELECT id, nome, email, role,
                COALESCE(two_factor_ativo, false) AS two_factor_ativo,
                COALESCE(two_factor_ja_configurado, false) AS two_factor_ja_configurado,
                senha_atualizada_em,
                senha_forte_admin
         FROM public.psicologos
         WHERE id = $1
         LIMIT 1`,
        [profile.id],
      )
      const psi = psiRows[0]
      if (!psi) {
        return { status: 404, payload: { error: 'Perfil profissional não encontrado.' } }
      }

      const isOwner =
        psi.role === 'super_admin' || psi.email.trim().toLowerCase() === SUPER_ADMIN_EMAIL

      const { rows: tfaRows } = await pool.query<{ ativo: boolean }>(
        `SELECT ativo FROM public.usuario_2fa WHERE psicologo_id = $1 LIMIT 1`,
        [psi.id],
      )
      const hasActive2fa = Boolean(tfaRows[0]?.ativo)

      let resetEmergenciaDetectado = false
      // Se o dono apagou o registro do 2FA direto no banco (saída de emergência),
      // detectamos automaticamente, registramos no log, avisamos por e-mail e obrigamos reativar.
      if (isOwner && psi.two_factor_ja_configurado && !hasActive2fa) {
        resetEmergenciaDetectado = true
        if (psi.two_factor_ativo) {
          await pool.query(
            `UPDATE public.psicologos SET two_factor_ativo = false WHERE id = $1`,
            [psi.id],
          )
        }
        await pool.query(`DELETE FROM public.sessoes_2fa_verificadas WHERE psicologo_id = $1`, [
          psi.id,
        ])

        const recentReset = await pool.query<{ total: number }>(
          `SELECT count(*)::int AS total
           FROM public.admin_login_logs
           WHERE psicologo_id = $1
             AND evento = 'reset_emergencia_detectado'
             AND created_at >= NOW() - INTERVAL '10 minutes'`,
          [psi.id],
        )
        if ((recentReset.rows[0]?.total ?? 0) === 0) {
          const clientIp = extractClientIp(req)
          const deviceSummary = summarizeUserAgent(req.headers['user-agent'])
          await pool.query(
            `INSERT INTO public.admin_login_logs (psicologo_id, evento, ip, aparelho, detalhes)
             VALUES ($1, 'reset_emergencia_detectado', $2, $3, $4)`,
            [
              psi.id,
              clientIp,
              deviceSummary,
              'Registro 2FA removido diretamente no banco (saída de emergência). Reativação obrigatória solicitada.',
            ],
          )
          await pool
            .query(
              `INSERT INTO public.admin_audit_logs
                 (actor_psicologo_id, actor_email, actor_role, acao, alvo_psicologo_id, alvo_email, detalhes)
               VALUES ($1, $2, 'super_admin', 'reset_emergencia_2fa', $1, $2, $3::jsonb)`,
              [
                psi.id,
                psi.email,
                JSON.stringify({ ip: clientIp, aparelho: deviceSummary }),
              ],
            )
            .catch(() => {})
          await sendAdminSecurityAlertEmail({
            resendApiKey,
            emailFrom: resolveEmailFrom(emailFrom),
            toEmail: psi.email,
            titulo: 'Alerta: Reset de emergência do 2FA detectado',
            mensagem:
              'Detectamos que o registro da verificação em duas etapas (2FA) da sua conta de administrador foi removido no banco de dados. O sistema está exigindo a reativação do 2FA antes de liberar a área administrativa.',
            ip: clientIp,
            aparelho: deviceSummary,
            urgente: true,
          })
        }
      }

      const cookieVal = parseCookieValue(req, TWO_FACTOR_COOKIE_NAME)
      let sessao2faVerificada = false
      if (hasActive2fa && cookieVal) {
        const fp = sha256(cookieVal)
        const verRes = await pool.query<{ id: string }>(
          isOwner
            ? `SELECT id
               FROM public.sessoes_2fa_verificadas
               WHERE psicologo_id = $1
                 AND session_fingerprint = $2
                 AND expires_at > NOW()
                 AND ultima_atividade_em > NOW() - make_interval(mins => $3)
               LIMIT 1`
            : `SELECT id
               FROM public.sessoes_2fa_verificadas
               WHERE psicologo_id = $1
                 AND session_fingerprint = $2
                 AND expires_at > NOW()
               LIMIT 1`,
          isOwner ? [psi.id, fp, ADMIN_2FA_IDLE_MINUTES] : [psi.id, fp],
        )
        if (verRes.rows.length > 0) {
          sessao2faVerificada = true
        } else if (isOwner) {
          // Limpa sessão 2FA vencida por inatividade no banco
          void pool
            .query(`DELETE FROM public.sessoes_2fa_verificadas WHERE session_fingerprint = $1`, [fp])
            .catch(() => {})
        }
      }

      const recRes = await pool.query<{ total: number }>(
        `SELECT count(*)::int AS total
         FROM public.usuario_2fa_codigos_recuperacao
         WHERE psicologo_id = $1 AND usado_em IS NULL`,
        [psi.id],
      )

      // Avalia idade e força da senha para o administrador
      let senhaFracaOuAntiga = false
      let senhaAvisoMotivo: string | null = null
      if (isOwner) {
        if (psi.senha_forte_admin === false) {
          senhaFracaOuAntiga = true
          senhaAvisoMotivo =
            'Sua senha de administrador não atende ao padrão forte recomendado (mínimo de 12 caracteres com maiúscula, minúscula, número e símbolo).'
        } else if (!psi.senha_atualizada_em) {
          senhaFracaOuAntiga = true
          senhaAvisoMotivo =
            'Ainda não há registro recente de troca da senha de administrador. Recomendamos definir uma senha forte de 12+ caracteres.'
        } else {
          const ageDays = Math.floor(
            (Date.now() - new Date(psi.senha_atualizada_em).getTime()) / 86_400_000,
          )
          if (ageDays >= ADMIN_PASSWORD_MAX_AGE_DAYS) {
            senhaFracaOuAntiga = true
            senhaAvisoMotivo = `Sua senha de administrador tem ${ageDays} dias. Recomendamos renovar a senha a cada ${ADMIN_PASSWORD_MAX_AGE_DAYS} dias.`
          }
        }
      }

      return {
        status: 200,
        payload: {
          ok: true,
          twoFactorAtivo: hasActive2fa,
          twoFactorObrigatorio: isOwner,
          precisaConfigurar2fa: isOwner && !hasActive2fa,
          sessao2faVerificada,
          resetEmergenciaDetectado,
          codigosRecuperacaoRestantes: recRes.rows[0]?.total ?? 0,
          senhaFracaOuAntiga,
          senhaAvisoMotivo,
        },
      }
    }

    // ------------------------------------------------------------------------
    // 10. INICIAR ATIVAÇÃO 2FA (GERA SEGREDO NO SERVIDOR — NUNCA EXIBIDO APÓS ATIVO)
    // ------------------------------------------------------------------------
    if (acao === 'iniciar_ativacao_2fa') {
      const profile = await resolveAuthenticatedProfile(req.headers.authorization, neonDataApiUrl)
      if (!profile) {
        return { status: 401, payload: { error: 'Sessão não autenticada.' } }
      }

      const forcarNovo = reqData.forcarNovo === true

      const existing = await pool.query<{ ativo: boolean; secret_encrypted: string }>(
        `SELECT ativo, secret_encrypted FROM public.usuario_2fa WHERE psicologo_id = $1 LIMIT 1`,
        [profile.id],
      )
      if (existing.rows[0]?.ativo) {
        return {
          status: 409,
          payload: {
            error:
              'A verificação em duas etapas já está ativa nesta conta. Por segurança, o segredo não é exibido novamente depois de configurado.',
          },
        }
      }

      const { rows: psiRoleRows } = await pool.query<{ role: string; email: string }>(
        `SELECT role, email FROM public.psicologos WHERE id = $1 LIMIT 1`,
        [profile.id],
      )
      const isOwner =
        psiRoleRows[0]?.role === 'super_admin' ||
        psiRoleRows[0]?.email?.trim().toLowerCase() === SUPER_ADMIN_EMAIL ||
        profile.email === SUPER_ADMIN_EMAIL

      // Reaproveita o segredo pendente se já existir (evita trocar a chave ao recarregar/trocar de app no celular),
      // gerando um novo somente na primeira vez ou quando o usuário clicar em "Gerar novo QR Code".
      let secretBase32: string | null = null
      if (!forcarNovo && existing.rows[0]?.secret_encrypted) {
        const decrypted = decryptTotpSecret(existing.rows[0].secret_encrypted, databaseUrl.trim())
        if (isValidBase32Secret(decrypted)) {
          secretBase32 = decrypted
        }
      }

      if (!secretBase32) {
        secretBase32 = encodeBase32(randomBytes(20))
        if (!isValidBase32Secret(secretBase32)) {
          return {
            status: 500,
            payload: { error: 'Não foi possível gerar uma chave válida. Tente novamente.' },
          }
        }
        const encrypted = encryptTotpSecret(secretBase32, databaseUrl.trim())
        await pool.query(
          `INSERT INTO public.usuario_2fa (psicologo_id, secret_encrypted, ativo, updated_at)
           VALUES ($1, $2, false, NOW())
           ON CONFLICT (psicologo_id)
           DO UPDATE SET secret_encrypted = EXCLUDED.secret_encrypted, ativo = false, updated_at = NOW()`,
          [profile.id, encrypted],
        )
      }

      const otpauthUrl = buildOtpAuthUri({
        secretBase32,
        email: profile.email,
        isOwner,
      })

      return {
        status: 200,
        payload: {
          ok: true,
          otpauthUrl,
          manualSecret: secretBase32,
        },
      }
    }

    // ------------------------------------------------------------------------
    // 11. CONFIRMAR ATIVAÇÃO 2FA (VALIDA 1º CÓDIGO + GERA CÓDIGOS DE RECUPERAÇÃO)
    // ------------------------------------------------------------------------
    if (acao === 'confirmar_ativacao_2fa') {
      const profile = await resolveAuthenticatedProfile(req.headers.authorization, neonDataApiUrl)
      if (!profile) {
        return { status: 401, payload: { error: 'Sessão não autenticada.' } }
      }

      const codigo = typeof reqData.codigo === 'string' ? reqData.codigo.trim() : ''
      const { rows: tfaRows } = await pool.query<{ secret_encrypted: string; ativo: boolean }>(
        `SELECT secret_encrypted, ativo FROM public.usuario_2fa WHERE psicologo_id = $1 LIMIT 1`,
        [profile.id],
      )
      const row = tfaRows[0]
      if (!row) {
        return {
          status: 400,
          payload: { error: 'Inicie a configuração do aplicativo autenticador primeiro.' },
        }
      }
      if (row.ativo) {
        return {
          status: 409,
          payload: { error: 'A verificação em duas etapas já está ativa.' },
        }
      }

      const secret = decryptTotpSecret(row.secret_encrypted, databaseUrl.trim())
      if (!secret || !verifyTotpCode(secret, codigo)) {
        return {
          status: 400,
          payload: {
            error:
              'Código incorreto. Confira os 6 números atuais no aplicativo autenticador (eles mudam a cada 30 segundos) e tente novamente.',
          },
        }
      }

      const recoveryCodes = generateRecoveryCodes(8)
      const rawSessionToken = randomBytes(32).toString('hex')
      const sessionFingerprint = sha256(rawSessionToken)
      const deviceSummary = summarizeUserAgent(req.headers['user-agent'])

      const { rows: psiRows } = await pool.query<{ role: string; email: string }>(
        `SELECT role, email FROM public.psicologos WHERE id = $1 LIMIT 1`,
        [profile.id],
      )
      const isOwner =
        psiRows[0]?.role === 'super_admin' ||
        psiRows[0]?.email?.trim().toLowerCase() === SUPER_ADMIN_EMAIL

      const client = await pool.connect()
      try {
        await client.query('BEGIN')
        await client.query(
          `UPDATE public.usuario_2fa
           SET ativo = true, ativado_em = NOW(), updated_at = NOW()
           WHERE psicologo_id = $1`,
          [profile.id],
        )
        await client.query(
          `UPDATE public.psicologos
           SET two_factor_ativo = true, two_factor_ja_configurado = true
           WHERE id = $1`,
          [profile.id],
        )
        await client.query(
          `DELETE FROM public.usuario_2fa_codigos_recuperacao WHERE psicologo_id = $1`,
          [profile.id],
        )
        for (const code of recoveryCodes) {
          await client.query(
            `INSERT INTO public.usuario_2fa_codigos_recuperacao (psicologo_id, code_hash)
             VALUES ($1, $2)`,
            [profile.id, hashRecoveryCode(profile.id, normalizeRecoveryCode(code))],
          )
        }
        await client.query(
          `INSERT INTO public.sessoes_2fa_verificadas
             (psicologo_id, session_fingerprint, ip, aparelho, expires_at, ultima_atividade_em)
           VALUES ($1, $2, $3, $4, NOW() + make_interval(hours => $5), NOW())`,
          [profile.id, sessionFingerprint, clientIp, deviceSummary, TWO_FACTOR_SESSION_HOURS],
        )
        if (isOwner) {
          await client.query(
            `INSERT INTO public.admin_login_logs (psicologo_id, evento, ip, aparelho, detalhes)
             VALUES ($1, '2fa_ativado', $2, $3, 'Verificação em duas etapas ativada com sucesso.')`,
            [profile.id, clientIp, deviceSummary],
          )
        }
        await client.query('COMMIT')
      } catch (txErr) {
        await client.query('ROLLBACK').catch(() => {})
        throw txErr
      } finally {
        client.release()
      }

      if (isOwner) {
        await sendAdminSecurityAlertEmail({
          resendApiKey,
          emailFrom: resolveEmailFrom(emailFrom),
          toEmail: profile.email,
          titulo: 'Verificação em duas etapas ativada no Admin',
          mensagem:
            'A verificação em duas etapas (2FA) foi ativada na sua conta de administrador do GimPsique. Guarde seus códigos de recuperação em local seguro.',
          ip: clientIp,
          aparelho: deviceSummary,
        })
      }

      return {
        status: 200,
        payload: {
          ok: true,
          recoveryCodes,
        },
        setCookies: [
          buildTwoFactorSetCookie(
            req,
            rawSessionToken,
            isOwner ? null : TWO_FACTOR_SESSION_HOURS * 3600,
          ),
        ],
      }
    }

    // ------------------------------------------------------------------------
    // 12. VERIFICAR CÓDIGO 2FA (6 DÍGITOS DO APP OU CÓDIGO DE RECUPERAÇÃO)
    // ------------------------------------------------------------------------
    if (acao === 'verificar_codigo_2fa') {
      const profile = await resolveAuthenticatedProfile(req.headers.authorization, neonDataApiUrl)
      if (!profile) {
        return { status: 401, payload: { error: 'Sessão expirada. Faça login novamente.' } }
      }

      const rawCode = typeof reqData.codigo === 'string' ? reqData.codigo.trim() : ''
      if (!rawCode) {
        return {
          status: 400,
          payload: { error: 'Digite o código de 6 dígitos ou um código de recuperação.' },
        }
      }

      const { rows: tfaRows } = await pool.query<{ secret_encrypted: string; ativo: boolean }>(
        `SELECT secret_encrypted, ativo FROM public.usuario_2fa WHERE psicologo_id = $1 LIMIT 1`,
        [profile.id],
      )
      const tfa = tfaRows[0]
      if (!tfa || !tfa.ativo) {
        return {
          status: 400,
          payload: { error: 'A verificação em duas etapas não está ativa nesta conta.' },
        }
      }

      const tfaBucketHash = sha256(`tfa:${profile.id}`)
      const tfaLockSeconds = await getSingleBucketLockSeconds(pool, 'tfa_user', tfaBucketHash)
      if (tfaLockSeconds > 0) {
        return {
          status: 429,
          payload: {
            error: buildGenericThrottleMessage(tfaLockSeconds),
            retry_after_seconds: tfaLockSeconds,
          },
        }
      }

      const secret = decryptTotpSecret(tfa.secret_encrypted, databaseUrl.trim())
      let matched = Boolean(secret && verifyTotpCode(secret, rawCode))
      let usedRecoveryCode = false

      if (!matched) {
        const normalizedRec = normalizeRecoveryCode(rawCode)
        if (normalizedRec.length === 8) {
          const recHash = hashRecoveryCode(profile.id, normalizedRec)
          const recUpd = await pool.query<{ id: string }>(
            `UPDATE public.usuario_2fa_codigos_recuperacao
             SET usado_em = NOW()
             WHERE psicologo_id = $1 AND code_hash = $2 AND usado_em IS NULL
             RETURNING id`,
            [profile.id, recHash],
          )
          if (recUpd.rows.length > 0) {
            matched = true
            usedRecoveryCode = true
          }
        }
      }

      if (!matched) {
        const failRes = await recordFailureBucket(
          pool,
          'tfa_user',
          tfaBucketHash,
          LOGIN_WINDOW_MS,
          calculateEmailLockSeconds,
        )
        if (resolvedResendKey && (failRes.failedCount === 5 || failRes.failedCount === 8)) {
          await sendAdminSecurityAlertEmail({
            resendApiKey: resolvedResendKey,
            emailFrom: resolvedFrom,
            toEmail: profile.email,
            titulo: 'Tentativas incorretas de verificação em duas etapas (2FA)',
            mensagem:
              'Foram registradas várias tentativas seguidas de código incorreto na verificação em duas etapas da sua conta. Se não foi você, troque sua senha imediatamente.',
            ip: clientIp,
            aparelho: summarizeUserAgent(req.headers['user-agent']),
            urgente: true,
          })
        }
        if (failRes.lockSeconds > 0) {
          return {
            status: 429,
            payload: {
              error: buildGenericThrottleMessage(failRes.lockSeconds),
              retry_after_seconds: failRes.lockSeconds,
            },
          }
        }
        return {
          status: 401,
          payload: {
            error:
              'Código inválido ou expirado. Confira os 6 dígitos do aplicativo autenticador ou use um código de recuperação ainda não utilizado.',
          },
        }
      }

      await pool
        .query(
          `DELETE FROM public.auth_login_attempts
           WHERE scope = 'tfa_user' AND identifier_hash = $1`,
          [tfaBucketHash],
        )
        .catch(() => {})

      const rawSessionToken = randomBytes(32).toString('hex')
      const sessionFingerprint = sha256(rawSessionToken)
      const deviceSummary = summarizeUserAgent(req.headers['user-agent'])

      await pool.query(
        `INSERT INTO public.sessoes_2fa_verificadas
           (psicologo_id, session_fingerprint, ip, aparelho, expires_at, ultima_atividade_em)
         VALUES ($1, $2, $3, $4, NOW() + make_interval(hours => $5), NOW())`,
        [profile.id, sessionFingerprint, clientIp, deviceSummary, TWO_FACTOR_SESSION_HOURS],
      )
      void pool
        .query(`DELETE FROM public.sessoes_2fa_verificadas WHERE expires_at < NOW()`)
        .catch(() => {})

      const { rows: psiRows } = await pool.query<{ role: string; email: string }>(
        `SELECT role, email FROM public.psicologos WHERE id = $1 LIMIT 1`,
        [profile.id],
      )
      const isOwner =
        psiRows[0]?.role === 'super_admin' ||
        psiRows[0]?.email?.trim().toLowerCase() === SUPER_ADMIN_EMAIL

      if (isOwner) {
        await pool.query(
          `INSERT INTO public.admin_login_logs (psicologo_id, evento, ip, aparelho, detalhes)
           VALUES ($1, $2, $3, $4, $5)`,
          [
            profile.id,
            usedRecoveryCode ? 'login_2fa_recuperacao' : 'login_2fa_ok',
            clientIp,
            deviceSummary,
            usedRecoveryCode
              ? 'Login de administrador confirmado com código de recuperação de uso único.'
              : 'Login de administrador confirmado com aplicativo autenticador (2FA).',
          ],
        )
        await sendAdminSecurityAlertEmail({
          resendApiKey,
          emailFrom: resolveEmailFrom(emailFrom),
          toEmail: profile.email,
          titulo: usedRecoveryCode
            ? 'Novo login no Admin com código de recuperação'
            : 'Novo login confirmado na sua conta Admin',
          mensagem: usedRecoveryCode
            ? 'Um login na sua conta de administrador foi concluído utilizando um código de recuperação de uso único.'
            : 'Um novo acesso na sua conta de administrador do GimPsique foi confirmado com verificação em duas etapas.',
          ip: clientIp,
          aparelho: deviceSummary,
          urgente: usedRecoveryCode,
        })
      }

      const recRem = await pool.query<{ total: number }>(
        `SELECT count(*)::int AS total
         FROM public.usuario_2fa_codigos_recuperacao
         WHERE psicologo_id = $1 AND usado_em IS NULL`,
        [profile.id],
      )

      return {
        status: 200,
        payload: {
          ok: true,
          usedRecoveryCode,
          remainingRecoveryCodes: recRem.rows[0]?.total ?? 0,
        },
        setCookies: [
          buildTwoFactorSetCookie(
            req,
            rawSessionToken,
            isOwner ? null : TWO_FACTOR_SESSION_HOURS * 3600,
          ),
        ],
      }
    }

    // ------------------------------------------------------------------------
    // 13. DESATIVAR 2FA (SOMENTE PARA PSICÓLOGO COMUM — NUNCA PARA ADMIN)
    // ------------------------------------------------------------------------
    if (acao === 'desativar_2fa') {
      const profile = await resolveAuthenticatedProfile(req.headers.authorization, neonDataApiUrl)
      if (!profile) {
        return { status: 401, payload: { error: 'Sessão não autenticada.' } }
      }
      const { rows: psiRows } = await pool.query<{ role: string; email: string }>(
        `SELECT role, email FROM public.psicologos WHERE id = $1 LIMIT 1`,
        [profile.id],
      )
      const isOwner =
        psiRows[0]?.role === 'super_admin' ||
        psiRows[0]?.email?.trim().toLowerCase() === SUPER_ADMIN_EMAIL
      if (isOwner) {
        return {
          status: 403,
          payload: {
            error:
              'A verificação em duas etapas é obrigatória na conta de administrador e não pode ser desativada pelo sistema.',
          },
        }
      }

      const password = typeof reqData.password === 'string' ? reqData.password : ''
      const { rows: accRows } = await pool.query<{ password: string | null }>(
        `SELECT password
         FROM neon_auth.account
         WHERE "userId" = $1::uuid AND "providerId" = 'credential'
         LIMIT 1`,
        [profile.auth_user_id],
      )
      if (!verifyBetterAuthPassword(password, accRows[0]?.password)) {
        return { status: 401, payload: { error: 'Senha atual incorreta.' } }
      }

      await pool.query(`DELETE FROM public.usuario_2fa WHERE psicologo_id = $1`, [profile.id])
      await pool.query(`DELETE FROM public.usuario_2fa_codigos_recuperacao WHERE psicologo_id = $1`, [
        profile.id,
      ])
      await pool.query(`DELETE FROM public.sessoes_2fa_verificadas WHERE psicologo_id = $1`, [
        profile.id,
      ])
      await pool.query(`UPDATE public.psicologos SET two_factor_ativo = false WHERE id = $1`, [
        profile.id,
      ])

      return {
        status: 200,
        payload: { ok: true },
        setCookies: [buildTwoFactorSetCookie(req, '', 0)],
      }
    }

    // ------------------------------------------------------------------------
    // 14. ALTERAR SENHA AUTENTICADO (COM EXIGÊNCIA DE SENHA FORTE NO ADMIN)
    // ------------------------------------------------------------------------
    if (acao === 'alterar_senha_autenticado') {
      const profile = await resolveAuthenticatedProfile(req.headers.authorization, neonDataApiUrl)
      if (!profile) {
        return { status: 401, payload: { error: 'Sessão não autenticada.' } }
      }

      const currentPassword = typeof reqData.currentPassword === 'string' ? reqData.currentPassword : ''
      const newPassword = typeof reqData.newPassword === 'string' ? reqData.newPassword : ''

      const { rows: psiRows } = await pool.query<{ role: string; email: string }>(
        `SELECT role, email FROM public.psicologos WHERE id = $1 LIMIT 1`,
        [profile.id],
      )
      const isOwner =
        psiRows[0]?.role === 'super_admin' ||
        psiRows[0]?.email?.trim().toLowerCase() === SUPER_ADMIN_EMAIL

      const { rows: accRows } = await pool.query<{ password: string | null }>(
        `SELECT password
         FROM neon_auth.account
         WHERE "userId" = $1::uuid AND "providerId" = 'credential'
         LIMIT 1`,
        [profile.auth_user_id],
      )
      if (!verifyBetterAuthPassword(currentPassword, accRows[0]?.password)) {
        return { status: 401, payload: { error: 'A senha atual informada está incorreta.' } }
      }

      const passErr = isOwner
        ? validateStrongAdminPasswordServer(newPassword)
        : validateStrongPasswordServer(newPassword)
      if (passErr) {
        return { status: 400, payload: { error: passErr } }
      }

      const newHash = hashBetterAuthPassword(newPassword)
      await pool.query(
        `UPDATE neon_auth.account
         SET password = $1, "updatedAt" = NOW()
         WHERE "userId" = $2::uuid AND "providerId" = 'credential'`,
        [newHash, profile.auth_user_id],
      )
      await pool.query(
        `UPDATE public.psicologos
         SET senha_atualizada_em = NOW(),
             senha_forte_admin = CASE WHEN $2 THEN true ELSE senha_forte_admin END
         WHERE id = $1`,
        [profile.id, isOwner],
      )

      return {
        status: 200,
        payload: {
          ok: true,
          message: 'Senha atualizada com sucesso!',
        },
      }
    }

    // ------------------------------------------------------------------------
    // 15. ONBOARDING / TUTORIAL DO PRIMEIRO ACESSO (PERSISTÊNCIA DIRETA NO SERVIDOR)
    // ------------------------------------------------------------------------
    if (acao === 'obter_onboarding') {
      const profile = await resolveAuthenticatedProfile(req.headers.authorization, neonDataApiUrl)
      if (!profile) {
        return { status: 401, payload: { error: 'Sessão não autenticada.' } }
      }
      const { rows } = await pool.query<{
        tutorial_status: string | null
        tutorial_passo_atual: number | null
        tutorial_concluido_em: string | null
        aviso_completo_visto_em: string | null
      }>(
        `SELECT tutorial_status, tutorial_passo_atual, tutorial_concluido_em, aviso_completo_visto_em
         FROM public.psicologos
         WHERE id = $1
         LIMIT 1`,
        [profile.id],
      )
      const row = rows[0]
      return {
        status: 200,
        payload: {
          ok: true,
          onboarding: {
            psicologo_id: profile.id,
            tutorial_status: row?.tutorial_status || 'pendente',
            tutorial_passo_atual: Number(row?.tutorial_passo_atual ?? 0),
            tutorial_concluido_em: row?.tutorial_concluido_em ?? null,
            aviso_completo_visto_em: row?.aviso_completo_visto_em ?? null,
          },
        },
      }
    }

    if (acao === 'salvar_onboarding') {
      const profile = await resolveAuthenticatedProfile(req.headers.authorization, neonDataApiUrl)
      if (!profile) {
        return { status: 401, payload: { error: 'Sessão não autenticada.' } }
      }
      const allowedStatuses = new Set(['pendente', 'em_andamento', 'pulado', 'concluido'])
      const rawStatus = typeof reqData.tutorial_status === 'string' ? reqData.tutorial_status : null
      const rawStep =
        typeof reqData.tutorial_passo_atual === 'number' && Number.isFinite(reqData.tutorial_passo_atual)
          ? Math.max(0, Math.min(20, Math.floor(reqData.tutorial_passo_atual)))
          : null
      const rawConcluido =
        reqData.tutorial_concluido_em === null || typeof reqData.tutorial_concluido_em === 'string'
          ? reqData.tutorial_concluido_em
          : undefined
      const rawAvisoVisto =
        reqData.aviso_completo_visto_em === null || typeof reqData.aviso_completo_visto_em === 'string'
          ? reqData.aviso_completo_visto_em
          : undefined

      const currentRes = await pool.query<{
        tutorial_status: string | null
        tutorial_passo_atual: number | null
        tutorial_concluido_em: string | null
        aviso_completo_visto_em: string | null
      }>(
        `SELECT tutorial_status, tutorial_passo_atual, tutorial_concluido_em, aviso_completo_visto_em
         FROM public.psicologos
         WHERE id = $1
         LIMIT 1`,
        [profile.id],
      )
      const cur = currentRes.rows[0]
      const nextStatus =
        rawStatus && allowedStatuses.has(rawStatus)
          ? rawStatus
          : cur?.tutorial_status || 'em_andamento'
      const nextStep = rawStep !== null ? rawStep : Number(cur?.tutorial_passo_atual ?? 0)
      const nextConcluido =
        rawConcluido !== undefined ? rawConcluido : cur?.tutorial_concluido_em ?? null
      const nextAvisoVisto =
        rawAvisoVisto !== undefined ? rawAvisoVisto : cur?.aviso_completo_visto_em ?? null

      await pool.query(
        `UPDATE public.psicologos
         SET tutorial_status = $2,
             tutorial_passo_atual = $3,
             tutorial_concluido_em = $4::timestamptz,
             aviso_completo_visto_em = $5::timestamptz,
             updated_at = NOW()
         WHERE id = $1`,
        [profile.id, nextStatus, nextStep, nextConcluido, nextAvisoVisto],
      )
      await pool.query(
        `INSERT INTO public.psicologo_onboarding
           (psicologo_id, tutorial_status, tutorial_passo_atual, tutorial_concluido_em, aviso_completo_visto_em, updated_at)
         VALUES ($1, $2, $3, $4::timestamptz, $5::timestamptz, NOW())
         ON CONFLICT (psicologo_id) DO UPDATE SET
           tutorial_status = EXCLUDED.tutorial_status,
           tutorial_passo_atual = EXCLUDED.tutorial_passo_atual,
           tutorial_concluido_em = EXCLUDED.tutorial_concluido_em,
           aviso_completo_visto_em = EXCLUDED.aviso_completo_visto_em,
           updated_at = NOW()`,
        [profile.id, nextStatus, nextStep, nextConcluido, nextAvisoVisto],
      )

      return {
        status: 200,
        payload: {
          ok: true,
          onboarding: {
            psicologo_id: profile.id,
            tutorial_status: nextStatus,
            tutorial_passo_atual: nextStep,
            tutorial_concluido_em: nextConcluido,
            aviso_completo_visto_em: nextAvisoVisto,
          },
        },
      }
    }

    // ------------------------------------------------------------------------
    // 16. PREFERÊNCIAS DE INATIVIDADE (TRANCA E DESLOGAR AUTOMÁTICO)
    // ------------------------------------------------------------------------
    if (acao === 'obter_seguranca_inatividade') {
      const profile = await resolveAuthenticatedProfile(req.headers.authorization, neonDataApiUrl)
      if (!profile) {
        return { status: 401, payload: { error: 'Sessão não autenticada.' } }
      }
      const { rows } = await pool.query<{
        role: string
        email: string
        tranca_inatividade_minutos: number | null
        deslogar_inatividade_minutos: number | null
      }>(
        `SELECT role, email, tranca_inatividade_minutos, deslogar_inatividade_minutos
         FROM public.psicologos
         WHERE id = $1
         LIMIT 1`,
        [profile.id],
      )
      const row = rows[0]
      const isOwner =
        row?.role === 'super_admin' ||
        row?.email?.trim().toLowerCase() === SUPER_ADMIN_EMAIL
      if (isOwner) {
        return {
          status: 200,
          payload: {
            ok: true,
            obrigatorio_admin: true,
            tranca_inatividade_minutos: 5,
            deslogar_inatividade_minutos: 10,
          },
        }
      }
      const trancaRaw = Number(row?.tranca_inatividade_minutos ?? 15)
      const deslogarRaw = Number(row?.deslogar_inatividade_minutos ?? 0)
      return {
        status: 200,
        payload: {
          ok: true,
          obrigatorio_admin: false,
          tranca_inatividade_minutos: [0, 5, 10, 15, 30].includes(trancaRaw) ? trancaRaw : 15,
          deslogar_inatividade_minutos: [0, 15, 30, 60, 120].includes(deslogarRaw) ? deslogarRaw : 0,
        },
      }
    }

    if (acao === 'salvar_seguranca_inatividade') {
      const profile = await resolveAuthenticatedProfile(req.headers.authorization, neonDataApiUrl)
      if (!profile) {
        return { status: 401, payload: { error: 'Sessão não autenticada.' } }
      }
      const { rows } = await pool.query<{ role: string; email: string }>(
        `SELECT role, email FROM public.psicologos WHERE id = $1 LIMIT 1`,
        [profile.id],
      )
      const isOwner =
        rows[0]?.role === 'super_admin' ||
        rows[0]?.email?.trim().toLowerCase() === SUPER_ADMIN_EMAIL
      if (isOwner) {
        return {
          status: 403,
          payload: {
            error:
              'Na conta de administrador, a proteção de inatividade (5 min tranca / 10 min deslogar) é obrigatória e não pode ser desligada.',
          },
        }
      }

      const allowedLock = new Set([0, 5, 10, 15, 30])
      const allowedLogout = new Set([0, 15, 30, 60, 120])
      const hasLock = typeof reqData.tranca_inatividade_minutos === 'number'
      const hasLogout = typeof reqData.deslogar_inatividade_minutos === 'number'

      const curRes = await pool.query<{
        tranca_inatividade_minutos: number | null
        deslogar_inatividade_minutos: number | null
      }>(
        `SELECT tranca_inatividade_minutos, deslogar_inatividade_minutos
         FROM public.psicologos
         WHERE id = $1
         LIMIT 1`,
        [profile.id],
      )
      const nextLock = hasLock
        ? Number(reqData.tranca_inatividade_minutos)
        : Number(curRes.rows[0]?.tranca_inatividade_minutos ?? 15)
      const nextLogout = hasLogout
        ? Number(reqData.deslogar_inatividade_minutos)
        : Number(curRes.rows[0]?.deslogar_inatividade_minutos ?? 0)

      if (!allowedLock.has(nextLock)) {
        return { status: 400, payload: { error: 'Tempo de tranca inválido.' } }
      }
      if (!allowedLogout.has(nextLogout)) {
        return { status: 400, payload: { error: 'Tempo para deslogar automaticamente inválido.' } }
      }
      if (nextLock > 0 && nextLogout > 0 && nextLogout <= nextLock) {
        return {
          status: 400,
          payload: {
            error:
              'O tempo para deslogar de vez precisa ser maior que o tempo da tranca de tela.',
          },
        }
      }

      await pool.query(
        `UPDATE public.psicologos
         SET tranca_inatividade_minutos = $2,
             deslogar_inatividade_minutos = $3,
             updated_at = NOW()
         WHERE id = $1`,
        [profile.id, nextLock, nextLogout],
      )

      return {
        status: 200,
        payload: {
          ok: true,
          obrigatorio_admin: false,
          tranca_inatividade_minutos: nextLock,
          deslogar_inatividade_minutos: nextLogout,
        },
      }
    }

    // ------------------------------------------------------------------------
    // 18. VALIDAÇÃO DE TIPO REAL (MAGIC BYTES) E TAMANHO DE ARQUIVO NO SERVIDOR
    // ------------------------------------------------------------------------
    if (acao === 'validar_arquivo_upload') {
      const profile = await resolveAuthenticatedProfile(req.headers.authorization, neonDataApiUrl)
      if (!profile) {
        return { status: 401, payload: { error: 'Sessão expirada. Faça login novamente.' } }
      }

      const kind = typeof reqData.kind === 'string' ? reqData.kind.trim() : ''
      if (!['logo', 'foto', 'assinatura', 'importacao_pacientes'].includes(kind)) {
        return { status: 400, payload: { error: 'Tipo de envio inválido.' } }
      }

      const validation = validateUploadedFileBytes({
        kind: kind as 'logo' | 'foto' | 'assinatura' | 'importacao_pacientes',
        fileName: typeof reqData.fileName === 'string' ? reqData.fileName : '',
        mimeType: typeof reqData.mimeType === 'string' ? reqData.mimeType : '',
        base64Sample: typeof reqData.base64Sample === 'string' ? reqData.base64Sample.slice(0, 4096) : '',
        totalBytes: Number(reqData.totalBytes ?? 0),
      })

      if (!validation.ok) {
        return { status: 400, payload: { ok: false, error: validation.error || 'Arquivo recusado por segurança.' } }
      }

      return {
        status: 200,
        payload: { ok: true, detectedType: validation.detectedType },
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
  const safePayload =
    typeof payload.error === 'string'
      ? { ...payload, error: sanitizePublicErrorMessage(payload.error) }
      : payload
  if (typeof res.status === 'function' && typeof res.json === 'function') {
    const withStatus = res.status(statusCode)
    if (typeof withStatus.json === 'function') {
      withStatus.json(safePayload)
      return
    }
  }
  res.statusCode = statusCode
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  res.end(JSON.stringify(safePayload))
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
  if (result.setCookies && result.setCookies.length > 0) {
    res.setHeader('Set-Cookie', result.setCookies)
  }
  sendJson(res, result.status, result.payload)
}
