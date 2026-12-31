/**
 * Guardas compartilhadas de segurança das rotas de API do GimPsique:
 * - Aceita apenas requisições do próprio domínio (ou sem Origin, como servidor/webhook/cron).
 * - Rejeita Origin de terceiros com 403 e nunca libera Access-Control-Allow-Origin: *.
 * - Remove detalhes internos de banco/tabelas/chaves de mensagens de erro antes de devolver ao navegador.
 */

const EXACT_ALLOWED_ORIGINS = new Set([
  'https://www.gimpsique.com.br',
  'https://gimpsique.com.br',
  'https://gim-psique.vercel.app',
  'http://localhost:5173',
  'http://127.0.0.1:5173',
])

const OWN_VERCEL_PREVIEW_RE = /^https:\/\/gim-psique(?:-[a-z0-9-]+)?\.vercel\.app$/i

export function isAllowedBrowserOrigin(originHeader) {
  if (!originHeader) return true
  const raw = Array.isArray(originHeader) ? originHeader[0] : originHeader
  const clean = String(raw || '').trim().replace(/\/+$/, '')
  if (!clean) return true
  if (EXACT_ALLOWED_ORIGINS.has(clean.toLowerCase())) return true
  if (OWN_VERCEL_PREVIEW_RE.test(clean)) return true
  const envAppUrl = (process.env.APP_URL || '').trim().replace(/\/+$/, '').toLowerCase()
  if (envAppUrl && clean.toLowerCase() === envAppUrl) return true
  return false
}

export function applyStrictApiOriginGuard(req, res) {
  const originHeader = req?.headers?.origin
  const cleanOrigin = Array.isArray(originHeader)
    ? String(originHeader[0] || '').trim()
    : String(originHeader || '').trim()

  res.setHeader('Vary', 'Origin')
  res.setHeader('X-Content-Type-Options', 'nosniff')
  res.setHeader('X-Frame-Options', 'DENY')
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin')

  if (cleanOrigin) {
    if (!isAllowedBrowserOrigin(cleanOrigin)) {
      res.statusCode = 403
      res.setHeader('Content-Type', 'application/json; charset=utf-8')
      res.end(JSON.stringify({ error: 'Origem não autorizada para acessar esta API.' }))
      return false
    }
    res.setHeader('Access-Control-Allow-Origin', cleanOrigin)
    res.setHeader('Access-Control-Allow-Credentials', 'true')
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS')
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization')
  }

  return true
}

const INTERNAL_ERROR_PATTERNS = [
  /relation\s+"[^"]+"/i,
  /column\s+"[^"]+"/i,
  /violates\s+(foreign key|unique|check|not-null)\s+constraint/i,
  /invalid input syntax for type/i,
  /syntax error at or near/i,
  /permission denied for/i,
  /schema cache/i,
  /DATABASE_URL|RESEND_API_KEY|GEMINI_API_KEY|ASAAS_API_KEY|TWO_FACTOR_ENCRYPTION_KEY/i,
  /\/api\/[a-z0-9_-]+/i,
  /ECONNREFUSED|ENOTFOUND|ETIMEDOUT|SQLSTATE|pg_catalog|neon_auth\./i,
]

export function sanitizePublicErrorMessage(rawMessage, fallback = 'Não foi possível concluir a operação agora. Tente novamente.') {
  const text = typeof rawMessage === 'string' ? rawMessage.trim() : ''
  if (!text || text.length > 360) return fallback
  for (const re of INTERNAL_ERROR_PATTERNS) {
    if (re.test(text)) return fallback
  }
  return text
}

/**
 * Valida bytes reais (assinatura mágica) e tamanho de arquivo enviado ao servidor.
 * Nunca executa o arquivo. Rejeita SVG, HTML, scripts e binários executáveis.
 */
export function validateUploadedFileBytes({ kind, fileName, mimeType, base64Sample, totalBytes }) {
  const size = Number(totalBytes)
  if (!Number.isFinite(size) || size <= 0) {
    return { ok: false, error: 'Arquivo vazio ou inválido.' }
  }

  const ext = String(fileName || '').trim().toLowerCase().split('.').pop() || ''
  const mime = String(mimeType || '').trim().toLowerCase()
  const rawBuf = Buffer.from(String(base64Sample || ''), 'base64')
  if (rawBuf.length < 4) {
    return { ok: false, error: 'Não foi possível verificar o conteúdo do arquivo enviado.' }
  }

  // Bloqueia executáveis (PE/MZ, ELF, Mach-O) e HTML/SVG/Script em qualquer tipo de upload
  const isExe =
    (rawBuf[0] === 0x4d && rawBuf[1] === 0x5a) || // MZ (Windows EXE/DLL)
    (rawBuf[0] === 0x7f && rawBuf[1] === 0x45 && rawBuf[2] === 0x4c && rawBuf[3] === 0x46) || // ELF
    (rawBuf[0] === 0xcf && rawBuf[1] === 0xfa && rawBuf[2] === 0xed && rawBuf[3] === 0xfe) // Mach-O
  if (isExe) {
    return { ok: false, error: 'Este tipo de arquivo não é permitido por segurança.' }
  }

  const headText = rawBuf.subarray(0, 512).toString('utf8').toLowerCase()
  if (
    headText.includes('<svg') ||
    headText.includes('<script') ||
    headText.includes('<!doctype html') ||
    headText.includes('<html') ||
    headText.includes('<?php')
  ) {
    return { ok: false, error: 'Arquivos com código, HTML ou SVG não são aceitos.' }
  }

  if (kind === 'logo' || kind === 'foto' || kind === 'assinatura') {
    const maxBytes = 2 * 1024 * 1024 // 2 MB
    if (size > maxBytes) {
      return { ok: false, error: 'A imagem excede o limite de 2 MB.' }
    }

    const isPng =
      rawBuf.length >= 8 &&
      rawBuf[0] === 0x89 &&
      rawBuf[1] === 0x50 &&
      rawBuf[2] === 0x4e &&
      rawBuf[3] === 0x47 &&
      rawBuf[4] === 0x0d &&
      rawBuf[5] === 0x0a &&
      rawBuf[6] === 0x1a &&
      rawBuf[7] === 0x0a

    const isJpeg = rawBuf[0] === 0xff && rawBuf[1] === 0xd8 && rawBuf[2] === 0xff

    const isWebp =
      rawBuf.length >= 12 &&
      rawBuf[0] === 0x52 &&
      rawBuf[1] === 0x49 &&
      rawBuf[2] === 0x46 &&
      rawBuf[3] === 0x46 &&
      rawBuf[8] === 0x57 &&
      rawBuf[9] === 0x45 &&
      rawBuf[10] === 0x42 &&
      rawBuf[11] === 0x50

    if (!isPng && !isJpeg && !isWebp) {
      return {
        ok: false,
        error: 'O conteúdo real do arquivo não corresponde a uma imagem PNG, JPG ou WebP válida.',
      }
    }

    const detectedType = isPng ? 'image/png' : isJpeg ? 'image/jpeg' : 'image/webp'
    return { ok: true, detectedType }
  }

  if (kind === 'importacao_pacientes') {
    const maxBytes = 5 * 1024 * 1024 // 5 MB
    if (size > maxBytes) {
      return { ok: false, error: 'A planilha excede o limite de 5 MB.' }
    }

    const allowedExts = new Set(['csv', 'xlsx', 'xls'])
    if (!allowedExts.has(ext)) {
      return { ok: false, error: 'Envie apenas planilhas nos formatos .csv, .xlsx ou .xls.' }
    }

    const isZipXlsx = rawBuf[0] === 0x50 && rawBuf[1] === 0x4b && (rawBuf[2] === 0x03 || rawBuf[2] === 0x05)
    const isOleXls =
      rawBuf.length >= 8 &&
      rawBuf[0] === 0xd0 &&
      rawBuf[1] === 0xcf &&
      rawBuf[2] === 0x11 &&
      rawBuf[3] === 0xe0

    if (ext === 'xlsx' && !isZipXlsx) {
      return { ok: false, error: 'O conteúdo real do arquivo não corresponde a uma planilha .xlsx válida.' }
    }
    if (ext === 'xls' && !isOleXls && !isZipXlsx) {
      // Alguns sistemas antigos salvam CSV ou texto com extensão .xls; rejeita binário desconhecido
      const hasNullBytes = rawBuf.subarray(0, 256).includes(0x00)
      if (hasNullBytes) {
        return { ok: false, error: 'O conteúdo real do arquivo não corresponde a uma planilha .xls válida.' }
      }
    }
    if (ext === 'csv') {
      const hasNullBytes = rawBuf.subarray(0, 512).includes(0x00)
      if (hasNullBytes || (mime && mime.startsWith('application/x-msdownload'))) {
        return { ok: false, error: 'O arquivo .csv contém dados binários inválidos.' }
      }
    }

    return { ok: true, detectedType: ext }
  }

  return { ok: false, error: 'Tipo de envio não suportado.' }
}
