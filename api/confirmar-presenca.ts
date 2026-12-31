import { createHash } from 'node:crypto'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { Pool } from 'pg'
import { applyStrictApiOriginGuard } from '../scripts/security-guard.mjs'

interface VercelLikeRequest extends IncomingMessage {
  body?: unknown
  query?: Record<string, string | string[] | undefined>
}

interface VercelLikeResponse extends ServerResponse {
  status?: (code: number) => VercelLikeResponse
  json?: (payload: unknown) => void
}

export interface ConfirmacaoPresencaResult {
  status: number
  payload: Record<string, unknown>
}

interface ConfirmacaoSessaoRow {
  id: string
  data_hora: string | Date
  duracao_minutos: number | null
  modalidade: string
  status: string
  confirmacao_paciente_status: 'confirmada' | 'remarcacao_solicitada' | null
  confirmacao_paciente_em: string | Date | null
  psicologo_nome: string
  clinica_nome: string | null
  crp: string | null
  cor_principal: string | null
  logo_url: string | null
  logo_formato: string | null
  psicologo_telefone: string | null
  local_nome: string | null
  local_endereco: string | null
}

const MAX_BODY_BYTES = 8 * 1024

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

function sha256Hex(value: string): string {
  return createHash('sha256').update(value).digest('hex')
}

function extractClientIp(req: IncomingMessage): string {
  const forwarded = req.headers['x-forwarded-for']
  const raw = Array.isArray(forwarded) ? forwarded[0] : forwarded
  if (raw) {
    const first = raw.split(',')[0]?.trim()
    if (first) return first.slice(0, 120)
  }
  const realIp = req.headers['x-real-ip']
  const rawReal = Array.isArray(realIp) ? realIp[0] : realIp
  if (rawReal?.trim()) return rawReal.trim().slice(0, 120)
  return req.socket?.remoteAddress?.trim() || 'unknown'
}

function normalizeConfirmToken(raw: unknown): string | null {
  if (typeof raw !== 'string') return null
  const clean = raw.trim().toLowerCase()
  if (!/^[a-f0-9]{32,96}$/.test(clean)) return null
  return clean
}

function normalizePhoneDigits(raw: string | null | undefined): string | null {
  if (!raw) return null
  let digits = raw.replace(/\D/g, '')
  if ((digits.length === 12 || digits.length === 13) && digits.startsWith('55')) {
    digits = digits.slice(2)
  }
  if (digits.length !== 10 && digits.length !== 11) return null
  return digits
}

function formatSaoPauloSessionDateTime(dateInput: Date | string): {
  dataBr: string
  horaBr: string
  diaSemana: string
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
    dataBr: `${day}/${m}/${y}`,
    horaBr: `${hour}:${minute}`,
    diaSemana: weekdayRaw.charAt(0).toUpperCase() + weekdayRaw.slice(1),
  }
}

function buildPublicPayload(row: ConfirmacaoSessaoRow) {
  const sessionDate = new Date(row.data_hora)
  const expirado = Number.isNaN(sessionDate.getTime()) || sessionDate.getTime() <= Date.now()
  const cancelada = ['cancelada', 'falta', 'falta_justificada', 'realizada', 'remarcada'].includes(
    row.status,
  )
  const sp = formatSaoPauloSessionDateTime(sessionDate)
  const respondidoSp = row.confirmacao_paciente_em
    ? formatSaoPauloSessionDateTime(row.confirmacao_paciente_em)
    : null

  return {
    profissional: {
      nome: row.psicologo_nome,
      clinica_nome: row.clinica_nome,
      crp: row.crp,
      cor_principal: row.cor_principal ?? 'azul',
      logo_url: row.logo_url,
      logo_formato: row.logo_formato === 'redondo' ? 'redondo' : 'quadrado',
      whatsapp_contato: normalizePhoneDigits(row.psicologo_telefone),
    },
    sessao: {
      data_br: sp.dataBr,
      hora_br: sp.horaBr,
      dia_semana: sp.diaSemana,
      duracao_minutos: row.duracao_minutos ?? 50,
      modalidade: row.modalidade === 'presencial' ? 'presencial' : 'online',
      local_nome: row.modalidade === 'presencial' ? row.local_nome : null,
      local_endereco: row.modalidade === 'presencial' ? row.local_endereco : null,
      status_confirmacao: row.confirmacao_paciente_status,
      respondido_em_br: respondidoSp
        ? `${respondidoSp.dataBr} às ${respondidoSp.horaBr}`
        : null,
      expirado,
      cancelada,
    },
  }
}

async function checkAndRecordRateLimit(params: {
  pool: Pool
  ipHash: string
  tokenHash: string
  maxPerWindow: number
}): Promise<boolean> {
  const { pool, ipHash, tokenHash, maxPerWindow } = params
  const { rows } = await pool.query<{ by_token: number; by_ip: number }>(
    `SELECT
       count(*) FILTER (WHERE token_hash = $1)::int AS by_token,
       count(*) FILTER (WHERE ip_hash = $2)::int AS by_ip
     FROM public.confirmacao_presenca_tentativas
     WHERE created_at >= NOW() - INTERVAL '15 minutes'
       AND (token_hash = $1 OR ip_hash = $2)`,
    [tokenHash, ipHash],
  )

  const byToken = rows[0]?.by_token ?? 0
  const byIp = rows[0]?.by_ip ?? 0
  if (byToken >= maxPerWindow || byIp >= maxPerWindow * 2) {
    return false
  }

  await pool.query(
    `INSERT INTO public.confirmacao_presenca_tentativas (ip_hash, token_hash)
     VALUES ($1, $2)`,
    [ipHash, tokenHash],
  )

  // Limpeza oportuna de registros antigos (> 7 dias)
  void pool
    .query(
      `DELETE FROM public.confirmacao_presenca_tentativas WHERE created_at < NOW() - INTERVAL '7 days'`,
    )
    .catch(() => {})

  return true
}

async function fetchSessionByToken(
  pool: Pool,
  token: string,
): Promise<ConfirmacaoSessaoRow | null> {
  // Consulta estritamente dados da sessão (data/hora/modalidade/status) e nome do profissional —
  // NUNCA faz join com pacientes nem lê prontuário, queixa ou valor.
  const { rows } = await pool.query<ConfirmacaoSessaoRow>(
    `SELECT
       s.id,
       s.data_hora,
       s.duracao_minutos,
       s.modalidade,
       s.status,
       s.confirmacao_paciente_status,
       s.confirmacao_paciente_em,
       p.nome AS psicologo_nome,
       p.clinica_nome,
       p.crp,
       p.cor_principal,
       p.logo_url,
       p.logo_formato,
       p.telefone AS psicologo_telefone,
       COALESCE(ce_sel.nome_local, ce_pri.nome_local) AS local_nome,
       COALESCE(ce_sel.endereco_completo, ce_pri.endereco_completo) AS local_endereco
     FROM public.sessoes s
     JOIN public.psicologos p ON p.id = s.psicologo_id
     LEFT JOIN public.consultorio_enderecos ce_sel
       ON ce_sel.id = s.consultorio_endereco_id AND ce_sel.psicologo_id = s.psicologo_id
     LEFT JOIN public.consultorio_enderecos ce_pri
       ON ce_pri.psicologo_id = s.psicologo_id AND ce_pri.is_principal = true
     WHERE s.confirmacao_token = $1
       AND p.status_conta = 'ativo'
     LIMIT 1`,
    [token],
  )
  return rows[0] ?? null
}

export async function executarConfirmacaoPresencaGet(params: {
  req: IncomingMessage
  codigo: string | undefined
  databaseUrl: string | undefined
}): Promise<ConfirmacaoPresencaResult> {
  const token = normalizeConfirmToken(params.codigo)
  if (!token) {
    return {
      status: 404,
      payload: { error: 'Link de confirmação inválido ou não encontrado.' },
    }
  }

  const databaseUrl = params.databaseUrl?.trim()
  if (!databaseUrl) {
    return {
      status: 503,
      payload: { error: 'Serviço temporariamente indisponível.' },
    }
  }

  const pool = getPool(databaseUrl)
  const ipHash = sha256Hex(`ip:${extractClientIp(params.req)}`)
  const tokenHash = sha256Hex(`tok:${token}`)

  const allowed = await checkAndRecordRateLimit({
    pool,
    ipHash,
    tokenHash,
    maxPerWindow: 25,
  })
  if (!allowed) {
    return {
      status: 429,
      payload: {
        error:
          'Muitas tentativas seguidas neste link. Por segurança, aguarde alguns minutos e tente novamente.',
      },
    }
  }

  const row = await fetchSessionByToken(pool, token)
  if (!row) {
    return {
      status: 404,
      payload: { error: 'Link de confirmação inválido ou expirado.' },
    }
  }

  return {
    status: 200,
    payload: {
      ok: true,
      ...buildPublicPayload(row),
    },
  }
}

export async function executarConfirmacaoPresencaPost(params: {
  req: IncomingMessage
  body: unknown
  databaseUrl: string | undefined
}): Promise<ConfirmacaoPresencaResult> {
  const databaseUrl = params.databaseUrl?.trim()
  if (!databaseUrl) {
    return {
      status: 503,
      payload: { error: 'Serviço temporariamente indisponível.' },
    }
  }

  if (!params.body || typeof params.body !== 'object') {
    return { status: 400, payload: { error: 'Requisição inválida.' } }
  }

  const raw = params.body as Record<string, unknown>
  const token = normalizeConfirmToken(raw.codigo)
  const acao = raw.acao === 'confirmar' || raw.acao === 'remarcar' ? raw.acao : null

  if (!token) {
    return {
      status: 404,
      payload: { error: 'Link de confirmação inválido ou não encontrado.' },
    }
  }
  if (!acao) {
    return {
      status: 400,
      payload: { error: 'Escolha "Confirmar presença" ou "Preciso remarcar".' },
    }
  }

  const pool = getPool(databaseUrl)
  const ipHash = sha256Hex(`ip:${extractClientIp(params.req)}`)
  const tokenHash = sha256Hex(`tok:${token}`)

  const allowed = await checkAndRecordRateLimit({
    pool,
    ipHash,
    tokenHash,
    maxPerWindow: 12,
  })
  if (!allowed) {
    return {
      status: 429,
      payload: {
        error:
          'Muitas tentativas seguidas neste link. Por segurança, aguarde alguns minutos e tente novamente.',
      },
    }
  }

  const row = await fetchSessionByToken(pool, token)
  if (!row) {
    return {
      status: 404,
      payload: { error: 'Link de confirmação inválido ou expirado.' },
    }
  }

  // Idempotência: se já houve resposta anterior, apenas devolve o registro sem duplicar nem alterar
  if (row.confirmacao_paciente_status) {
    return {
      status: 200,
      payload: {
        ok: true,
        ja_respondido: true,
        ...buildPublicPayload(row),
      },
    }
  }

  const sessionDate = new Date(row.data_hora)
  if (Number.isNaN(sessionDate.getTime()) || sessionDate.getTime() <= Date.now()) {
    return {
      status: 410,
      payload: {
        code: 'LINK_EXPIRED',
        error: 'Este link expirou porque o horário da sessão já passou.',
        ...buildPublicPayload(row),
      },
    }
  }

  if (!['agendada', 'confirmada', 'aguardando_confirmacao'].includes(row.status)) {
    return {
      status: 410,
      payload: {
        code: 'SESSION_INACTIVE',
        error: 'Esta sessão não está mais ativa para confirmação.',
        ...buildPublicPayload(row),
      },
    }
  }

  if (acao === 'confirmar') {
    await pool.query(
      `UPDATE public.sessoes
       SET status = 'confirmada',
           confirmacao_paciente_status = 'confirmada',
           confirmacao_paciente_em = NOW(),
           updated_at = NOW()
       WHERE id = $1
         AND confirmacao_paciente_status IS NULL`,
      [row.id],
    )
  } else {
    // Pedido de remarcação: mantém o horário original reservado até o psicólogo decidir
    await pool.query(
      `UPDATE public.sessoes
       SET confirmacao_paciente_status = 'remarcacao_solicitada',
           confirmacao_paciente_em = NOW(),
           updated_at = NOW()
       WHERE id = $1
         AND confirmacao_paciente_status IS NULL`,
      [row.id],
    )
  }

  const updated = (await fetchSessionByToken(pool, token)) ?? row
  return {
    status: 200,
    payload: {
      ok: true,
      ja_respondido: false,
      ...buildPublicPayload(updated),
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

function extractCodigoFromReq(req: VercelLikeRequest): string | undefined {
  if (req.query?.codigo) {
    return Array.isArray(req.query.codigo) ? req.query.codigo[0] : req.query.codigo
  }
  if (req.url) {
    try {
      const parsedUrl = new URL(req.url, 'http://localhost')
      return parsedUrl.searchParams.get('codigo') ?? undefined
    } catch {
      return undefined
    }
  }
  return undefined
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

  if (req.method === 'GET') {
    const codigo = extractCodigoFromReq(req)
    const result = await executarConfirmacaoPresencaGet({
      req,
      codigo,
      databaseUrl: process.env.DATABASE_URL,
    })
    sendJson(res, result.status, result.payload)
    return
  }

  if (req.method === 'POST') {
    let body: unknown
    try {
      body = await readJsonBody(req)
    } catch (err) {
      if (err instanceof Error && err.message === 'PAYLOAD_TOO_LARGE') {
        sendJson(res, 413, { error: 'Conteúdo enviado excede o limite permitido.' })
        return
      }
      sendJson(res, 400, { error: 'JSON inválido no corpo da requisição.' })
      return
    }

    const result = await executarConfirmacaoPresencaPost({
      req,
      body,
      databaseUrl: process.env.DATABASE_URL,
    })
    sendJson(res, result.status, result.payload)
    return
  }

  sendJson(res, 405, { error: 'Método não permitido. Use GET ou POST.' })
}
