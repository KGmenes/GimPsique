import { createHash } from 'node:crypto'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { Pool } from 'pg'
import { applyStrictApiOriginGuard } from '../scripts/security-guard.mjs'

const SUPER_ADMIN_EMAIL = 'gimeneskevin@gmail.com'
const TWO_FACTOR_COOKIE_NAME = 'gp_2fa_session'
const AUTO_SYNC_INTERVAL_MS = 6 * 60 * 60 * 1000 // 6h (~4x/dia no máximo)
const FEED_FETCH_TIMEOUT_MS = 8500
const SYNC_LOCK_KEY = 'mundo_psicologia_sync_lock_until'
const SYNC_LOCK_TTL_SECONDS = 90
const MAX_BODY_BYTES = 16 * 1024
const MAX_SUMMARY_CHARS = 360
const MAX_TITLE_CHARS = 240
const MAX_NEWS_RETURNED = 120
const MAX_AGE_MS = 540 * 24 * 60 * 60 * 1000 // 18 meses (cobre periódicos científicos anuais)

const PSYCHOLOGY_KEYWORDS_RE =
  /(psicolog|psicanal|saude mental|ansiedad|depress|burnout|autis|\btea\b|\btdah\b|sono|estresse|luto|trauma|terapi|psiquiatr|comportament|emocion|suicid|\bcvv\b|\bcaps\b|bem-estar|adolescen|infan|idoso|cognitiv|neuro)/i

interface VercelLikeRequest extends IncomingMessage {
  body?: unknown
}

interface VercelLikeResponse extends ServerResponse {
  status?: (code: number) => VercelLikeResponse
  json?: (payload: unknown) => void
}

interface AuthenticatedActor {
  id: string
  auth_user_id: string
  nome: string
  email: string
  role: 'super_admin' | 'colaborador' | 'psicologo'
  status_conta: 'pendente' | 'ativo' | 'bloqueado'
  created_at: string
}

interface MundoFonteDbRow {
  id: string
  nome: string
  site_url: string
  feed_url: string
  formato: 'rss' | 'atom'
  categoria: string
  idioma: 'pt' | 'en'
  pais: string
  filtro_relevancia: boolean
  limite_itens: number
  ativa: boolean
  ultima_checagem_em: string | null
  ultimo_sucesso_em: string | null
  parou_desde: string | null
  ultimo_erro: string | null
  itens_no_feed: number
  itens_ativos: number
}

interface ParsedFeedItem {
  linkOriginal: string
  titulo: string
  resumo: string | null
  imagemUrl: string | null
  publicadoEm: Date
}

export interface MundoSyncResultRow {
  fonteId: string
  nome: string
  ok: boolean
  itensNoFeed: number
  itensGravados: number
  retiradas: number
  erro?: string
}

export interface MundoExecResult {
  status: number
  payload: Record<string, unknown>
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

function normalizeForMatch(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
}

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => {
      const code = Number.parseInt(hex, 16)
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff
        ? String.fromCodePoint(code)
        : ''
    })
    .replace(/&#(\d+);/g, (_, dec) => {
      const code = Number.parseInt(dec, 10)
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff
        ? String.fromCodePoint(code)
        : ''
    })
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&ldquo;|&rdquo;/gi, '"')
    .replace(/&lsquo;|&rsquo;/gi, "'")
    .replace(/&ndash;/gi, '–')
    .replace(/&mdash;/gi, '—')
    .replace(/&hellip;/gi, '…')
}

function stripTagsToPlainText(raw: string | undefined): string {
  if (!raw) return ''
  // Descodifica uma vez antes de remover tags (cobre feeds Atom com &lt;i&gt; escapado)
  const firstPass = decodeHtmlEntities(raw)
  const withoutBlocks = firstPass
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
  return decodeHtmlEntities(withoutBlocks).replace(/\s+/g, ' ').trim()
}

function truncateAtWord(text: string, maxLen: number): string {
  if (text.length <= maxLen) return text
  const cut = text.slice(0, maxLen)
  const lastSpace = cut.lastIndexOf(' ')
  const clean = lastSpace > maxLen * 0.6 ? cut.slice(0, lastSpace) : cut
  return `${clean.replace(/[,.;:\s]+$/, '')}…`
}

function canonicalizeArticleUrl(raw: string | undefined): string | null {
  if (!raw) return null
  const decoded = decodeHtmlEntities(raw).trim()
  if (!decoded) return null
  try {
    const parsed = new URL(decoded)
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null
    parsed.hash = ''
    for (const key of [...parsed.searchParams.keys()]) {
      const lower = key.toLowerCase()
      if (
        lower.startsWith('utm_') ||
        lower === 'fbclid' ||
        lower === 'gclid' ||
        lower === 'mc_cid' ||
        lower === 'mc_eid' ||
        lower === 'ref'
      ) {
        parsed.searchParams.delete(key)
      }
    }
    parsed.protocol = 'https:'
    let href = parsed.toString()
    if (parsed.pathname !== '/' && href.endsWith('/')) {
      href = href.slice(0, -1)
    }
    return href
  } catch {
    return null
  }
}

function sanitizeImageUrl(raw: string | undefined, baseSiteUrl: string): string | null {
  if (!raw) return null
  const decoded = decodeHtmlEntities(raw).trim()
  if (!decoded) return null
  try {
    const parsed = new URL(decoded, baseSiteUrl)
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null
    if (parsed.protocol === 'http:') {
      parsed.protocol = 'https:'
    }
    const lower = parsed.toString().toLowerCase()
    if (
      /gravatar\.com|doubleclick\.net|feedburner\.com|1x1|spacer\.gif|pixel\.gif|\/pixel\b/.test(
        lower,
      )
    ) {
      return null
    }
    return parsed.toString()
  } catch {
    return null
  }
}

function extractTagValue(block: string, tagNames: string[]): string | undefined {
  for (const tag of tagNames) {
    const re = new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${tag}>`, 'i')
    const match = block.match(re)
    if (match?.[1]?.trim()) return match[1].trim()
  }
  return undefined
}

function extractAtomLink(block: string): string | undefined {
  // Prioriza link rel="alternate"
  const linkTags = [...block.matchAll(/<link\b([^>]*?)\/?>/gi)].map((m) => m[1] || '')
  let fallback: string | undefined
  for (const attrs of linkTags) {
    const hrefMatch = attrs.match(/\bhref\s*=\s*["']([^"']+)["']/i)
    if (!hrefMatch?.[1]) continue
    const relMatch = attrs.match(/\brel\s*=\s*["']([^"']+)["']/i)
    const rel = relMatch?.[1]?.toLowerCase() ?? 'alternate'
    if (rel === 'alternate') return hrefMatch[1]
    if (!fallback && rel !== 'self' && rel !== 'replies') fallback = hrefMatch[1]
  }
  return fallback ?? extractTagValue(block, ['id'])
}

function extractFeedImage(block: string, baseSiteUrl: string): string | null {
  // 0. <imagem-destaque> (usado pela Agência Brasil / EBC com foto oficial em alta resolução)
  const imgDestaque = extractTagValue(block, ['imagem-destaque'])
  if (imgDestaque) {
    const clean = sanitizeImageUrl(imgDestaque, baseSiteUrl)
    if (clean) return clean
  }

  // 1. <enclosure url="..." type="image/...">
  const encMatch = block.match(/<enclosure\b([^>]*?)\/?>/i)
  if (encMatch?.[1]) {
    const attrs = encMatch[1]
    const typeOk = /type\s*=\s*["']image\//i.test(attrs)
    const urlMatch = attrs.match(/\burl\s*=\s*["']([^"']+)["']/i)
    if (typeOk && urlMatch?.[1]) {
      const clean = sanitizeImageUrl(urlMatch[1], baseSiteUrl)
      if (clean) return clean
    }
  }

  // 2. <media:content url="..." ...>
  const mediaMatches = [...block.matchAll(/<media:(?:content|thumbnail)\b([^>]*?)\/?>/gi)]
  for (const m of mediaMatches) {
    const attrs = m[1] || ''
    const urlMatch = attrs.match(/\burl\s*=\s*["']([^"']+)["']/i)
    if (!urlMatch?.[1]) continue
    const looksLikeImg =
      /medium\s*=\s*["']image["']|type\s*=\s*["']image\//i.test(attrs) ||
      /\.(jpe?g|png|webp|avif)(?:\?|$)/i.test(urlMatch[1])
    if (looksLikeImg) {
      const clean = sanitizeImageUrl(urlMatch[1], baseSiteUrl)
      if (clean) return clean
    }
  }

  // 3. Primeiro <img src="..."> dentro do resumo/content:encoded entregue pelo próprio feed
  const richContent =
    extractTagValue(block, ['content:encoded', 'content', 'description', 'summary']) ?? ''
  const decodedRich = decodeHtmlEntities(richContent)
  const imgMatches = [...decodedRich.matchAll(/<img\b[^>]*\bsrc\s*=\s*["']([^"']+)["'][^>]*>/gi)]
  for (const m of imgMatches) {
    if (!m[1] || /logo[-_]?agenciabrasil|\.svg(?:\?|$)/i.test(m[1])) continue
    const clean = sanitizeImageUrl(m[1], baseSiteUrl)
    if (clean) return clean
  }

  return null
}

function parseFeedItems(xml: string, fonte: MundoFonteDbRow): ParsedFeedItem[] {
  const isAtom = fonte.formato === 'atom' || /<feed\b/i.test(xml)
  const blockRe = isAtom
    ? /<entry\b[\s\S]*?<\/entry>/gi
    : /<item\b[\s\S]*?<\/item>/gi
  const blocks = xml.match(blockRe) ?? []
  const nowMs = Date.now()
  const cutoffMs = nowMs - MAX_AGE_MS
  const seenLinks = new Set<string>()
  const parsed: ParsedFeedItem[] = []

  for (const block of blocks) {
    const rawLink = isAtom
      ? extractAtomLink(block)
      : extractTagValue(block, ['link', 'guid'])
    const linkOriginal = canonicalizeArticleUrl(rawLink)
    if (!linkOriginal || seenLinks.has(linkOriginal)) continue

    const rawTitle = extractTagValue(block, ['title'])
    const titulo = truncateAtWord(stripTagsToPlainText(rawTitle), MAX_TITLE_CHARS)
    if (!titulo || titulo.length < 6) continue

    const rawSummary = isAtom
      ? extractTagValue(block, ['summary', 'content'])
      : extractTagValue(block, ['description', 'content:encoded', 'summary'])
    let plainSummary = stripTagsToPlainText(rawSummary)
    // Em artigos SciELO, começa direto no "Resumo:" em vez da lista de autores
    const resumoIdx = plainSummary.search(/\bResumo\s*:/i)
    if (resumoIdx > 0 && resumoIdx < 600) {
      plainSummary = plainSummary.slice(resumoIdx).replace(/^Resumo\s*:\s*/i, '')
    }
    const resumo =
      plainSummary && plainSummary.toLowerCase() !== titulo.toLowerCase()
        ? truncateAtWord(plainSummary, MAX_SUMMARY_CHARS)
        : null

    if (fonte.filtro_relevancia) {
      const hay = normalizeForMatch(`${titulo} ${resumo ?? ''}`)
      if (!PSYCHOLOGY_KEYWORDS_RE.test(hay)) continue
    }

    // Em feeds Atom (ex.: SciELO), <published> pode trazer a data histórica de entrada do periódico,
    // enquanto <updated> traz a data efetiva de publicação/atualização do artigo
    const rawDate = isAtom
      ? extractTagValue(block, ['updated', 'published', 'pubDate', 'dc:date'])
      : extractTagValue(block, ['pubDate', 'published', 'dc:date', 'updated'])
    const parsedTime = rawDate ? Date.parse(decodeHtmlEntities(rawDate).trim()) : NaN
    if (Number.isNaN(parsedTime)) continue
    if (parsedTime < cutoffMs) continue
    // Datas no futuro (ex.: fuso horário adiantado) são limitadas ao momento atual
    const safeTime = Math.min(parsedTime, nowMs)

    const imagemUrl = extractFeedImage(block, fonte.site_url)

    seenLinks.add(linkOriginal)
    parsed.push({
      linkOriginal,
      titulo,
      resumo,
      imagemUrl,
      publicadoEm: new Date(safeTime),
    })
  }

  parsed.sort((a, b) => b.publicadoEm.getTime() - a.publicadoEm.getTime())
  return parsed.slice(0, Math.max(1, Math.min(30, fonte.limite_itens || 15)))
}

function mapFonteAssunto(categoria: string): string {
  if (categoria === 'Saúde Pública') return 'Saúde Mental'
  return categoria
}

function formatShortError(err: unknown): string {
  if (err instanceof Error) {
    if (err.name === 'AbortError') return 'Tempo limite excedido ao consultar a fonte.'
    return err.message.replace(/\s+/g, ' ').trim().slice(0, 180)
  }
  return 'Falha desconhecida ao consultar a fonte.'
}

async function syncSingleFonte(
  pool: Pool,
  fonte: MundoFonteDbRow,
  isInitialLoad: boolean,
): Promise<MundoSyncResultRow> {
  const syncStartedAt = new Date()
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), FEED_FETCH_TIMEOUT_MS)

  try {
    const res = await fetch(fonte.feed_url, {
      signal: ctrl.signal,
      redirect: 'follow',
      headers: {
        'User-Agent': 'GimPsique-MundoDaPsicologia/1.0 (+https://www.gimpsique.com.br)',
        Accept:
          'application/rss+xml, application/atom+xml, application/xml, text/xml;q=0.9, */*;q=0.5',
      },
    })
    if (!res.ok) {
      throw new Error(`HTTP ${res.status} ao acessar o feed oficial.`)
    }
    const xml = await res.text()
    if (!/<(rss|feed|rdf:RDF)\b/i.test(xml)) {
      throw new Error('Resposta recebida não está em formato RSS/Atom válido.')
    }

    const items = parseFeedItems(xml, fonte)
    const assunto = mapFonteAssunto(fonte.categoria)
    let savedCount = 0

    for (const item of items) {
      const up = await pool.query(
        `INSERT INTO public.mundo_noticias
           (fonte_id, link_original, titulo, resumo, imagem_url, assunto, idioma,
            publicado_em, carga_inicial, status, ultima_vez_vista_em, updated_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8::timestamptz, $9, 'ativa', $10::timestamptz, NOW())
         ON CONFLICT (link_original) DO UPDATE SET
           titulo = EXCLUDED.titulo,
           resumo = COALESCE(EXCLUDED.resumo, public.mundo_noticias.resumo),
           imagem_url = COALESCE(EXCLUDED.imagem_url, public.mundo_noticias.imagem_url),
           ultima_vez_vista_em = EXCLUDED.ultima_vez_vista_em,
           updated_at = NOW(),
           status = CASE
             WHEN public.mundo_noticias.status = 'oculta_admin' THEN 'oculta_admin'
             ELSE 'ativa'
           END`,
        [
          fonte.id,
          item.linkOriginal,
          item.titulo,
          item.resumo,
          item.imagemUrl,
          assunto,
          fonte.idioma,
          item.publicadoEm.toISOString(),
          isInitialLoad,
          syncStartedAt.toISOString(),
        ],
      )
      savedCount += up.rowCount ?? 0
    }

    // Se a fonte retirou uma matéria que ainda estava dentro da janela atual do feed,
    // marca como retirada_fonte (nunca mexe em matérias ocultas pelo admin nem em arquivos antigos)
    let retiradas = 0
    if (items.length > 0 && !fonte.filtro_relevancia) {
      const oldestInFeed = items[items.length - 1].publicadoEm.toISOString()
      const delRes = await pool.query(
        `UPDATE public.mundo_noticias
         SET status = 'retirada_fonte', updated_at = NOW()
         WHERE fonte_id = $1
           AND status = 'ativa'
           AND publicado_em >= $2::timestamptz
           AND ultima_vez_vista_em < $3::timestamptz`,
        [fonte.id, oldestInFeed, syncStartedAt.toISOString()],
      )
      retiradas = delRes.rowCount ?? 0
    }

    const activeCountRes = await pool.query<{ total: number }>(
      `SELECT count(*)::int AS total FROM public.mundo_noticias WHERE fonte_id = $1 AND status = 'ativa'`,
      [fonte.id],
    )
    const activeCount = activeCountRes.rows[0]?.total ?? 0

    await pool.query(
      `UPDATE public.mundo_fontes
       SET ultima_checagem_em = NOW(),
           ultimo_sucesso_em = NOW(),
           parou_desde = NULL,
           ultimo_erro = NULL,
           itens_no_feed = $2,
           itens_ativos = $3,
           updated_at = NOW()
       WHERE id = $1`,
      [fonte.id, items.length, activeCount],
    )

    return {
      fonteId: fonte.id,
      nome: fonte.nome,
      ok: true,
      itensNoFeed: items.length,
      itensGravados: savedCount,
      retiradas,
    }
  } catch (err) {
    const errMsg = formatShortError(err)
    await pool.query(
      `UPDATE public.mundo_fontes
       SET ultima_checagem_em = NOW(),
           parou_desde = COALESCE(parou_desde, NOW()),
           ultimo_erro = $2,
           updated_at = NOW()
       WHERE id = $1`,
      [fonte.id, errMsg],
    )
    return {
      fonteId: fonte.id,
      nome: fonte.nome,
      ok: false,
      itensNoFeed: 0,
      itensGravados: 0,
      retiradas: 0,
      erro: errMsg,
    }
  } finally {
    clearTimeout(timer)
  }
}

export async function syncAllMundoFontes(
  pool: Pool,
  options?: { force?: boolean },
): Promise<{ executed: boolean; results: MundoSyncResultRow[] }> {
  // Trava atômica baseada em lease na tabela configuracoes_sistema (100% compatível com Neon Pooler)
  const lockRes = await pool.query<{ chave: string }>(
    `INSERT INTO public.configuracoes_sistema (chave, valor_texto)
     VALUES ($1, (NOW() + make_interval(secs => $2))::text)
     ON CONFLICT (chave) DO UPDATE SET valor_texto = (NOW() + make_interval(secs => $2))::text
     WHERE
       CASE
         WHEN public.configuracoes_sistema.valor_texto ~ '^\\d{4}-\\d{2}-\\d{2}'
           THEN public.configuracoes_sistema.valor_texto::timestamptz < NOW()
         ELSE true
       END
     RETURNING chave`,
    [SYNC_LOCK_KEY, SYNC_LOCK_TTL_SECONDS],
  )
  if (lockRes.rows.length === 0) {
    return { executed: false, results: [] }
  }

  try {
    const fontesRes = await pool.query<MundoFonteDbRow>(
      `SELECT id, nome, site_url, feed_url, formato, categoria, idioma, pais,
              filtro_relevancia, limite_itens, ativa, ultima_checagem_em,
              ultimo_sucesso_em, parou_desde, ultimo_erro, itens_no_feed, itens_ativos
       FROM public.mundo_fontes
       WHERE ativa = true
       ORDER BY id ASC`,
    )
    const fontes = fontesRes.rows
    if (fontes.length === 0) return { executed: false, results: [] }

    const nowMs = Date.now()
    const fontesToSync = options?.force
      ? fontes
      : fontes.filter((f) => {
          if (!f.ultima_checagem_em) return true
          return nowMs - new Date(f.ultima_checagem_em).getTime() >= AUTO_SYNC_INTERVAL_MS
        })

    if (fontesToSync.length === 0) {
      return { executed: false, results: [] }
    }

    const flagRes = await pool.query<{ valor_texto: string }>(
      `SELECT valor_texto FROM public.configuracoes_sistema
       WHERE chave = 'mundo_psicologia_carga_inicial_concluida'
       LIMIT 1`,
    )
    const isInitialLoad = flagRes.rows[0]?.valor_texto !== '1'

    // Executa em lotes de 6 para não sobrecarregar fontes nem estourar tempo
    const results: MundoSyncResultRow[] = []
    for (let i = 0; i < fontesToSync.length; i += 6) {
      const batch = fontesToSync.slice(i, i + 6)
      const batchRes = await Promise.all(
        batch.map((fonte) => syncSingleFonte(pool, fonte, isInitialLoad)),
      )
      results.push(...batchRes)
    }

    if (isInitialLoad && results.some((r) => r.ok)) {
      await pool.query(
        `INSERT INTO public.configuracoes_sistema (chave, valor_texto)
         VALUES ('mundo_psicologia_carga_inicial_concluida', '1')
         ON CONFLICT (chave) DO UPDATE SET valor_texto = '1'`,
      )
    }

    return { executed: true, results }
  } finally {
    await pool
      .query(
        `UPDATE public.configuracoes_sistema
         SET valor_texto = (NOW() - INTERVAL '1 second')::text
         WHERE chave = $1`,
        [SYNC_LOCK_KEY],
      )
      .catch(() => {})
  }
}

async function resolveAuthenticatedActor(
  authHeader: string | string[] | undefined,
  neonDataApiUrl: string | undefined,
  pool: Pool,
): Promise<AuthenticatedActor | null> {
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
    const rows = (await response.json()) as { id?: string }[]
    const first = Array.isArray(rows) ? rows[0] : null
    if (!first?.id) return null

    const dbRes = await pool.query<AuthenticatedActor>(
      `SELECT id, auth_user_id, nome, email, role, status_conta, created_at
       FROM public.psicologos
       WHERE id = $1
       LIMIT 1`,
      [first.id],
    )
    return dbRes.rows[0] ?? null
  } catch {
    return null
  }
}

function extractCookieValue(
  cookieHeader: string | string[] | undefined,
  name: string,
): string | null {
  const raw = Array.isArray(cookieHeader) ? cookieHeader.join('; ') : cookieHeader
  if (!raw) return null
  for (const part of raw.split(';')) {
    const idx = part.indexOf('=')
    if (idx === -1) continue
    const k = part.slice(0, idx).trim()
    if (k === name) {
      return decodeURIComponent(part.slice(idx + 1).trim())
    }
  }
  return null
}

function isSuperAdmin(actor: AuthenticatedActor): boolean {
  return (
    actor.role === 'super_admin' &&
    actor.status_conta === 'ativo' &&
    actor.email.trim().toLowerCase() === SUPER_ADMIN_EMAIL
  )
}

async function verifyAdminAccess(
  pool: Pool,
  actor: AuthenticatedActor,
  cookieHeader: string | string[] | undefined,
): Promise<{ ok: boolean; status?: number; payload?: Record<string, unknown> }> {
  const superAdmin = isSuperAdmin(actor)
  const colab = actor.role === 'colaborador' && actor.status_conta === 'ativo'
  if (!superAdmin && !colab) {
    return {
      ok: false,
      status: 403,
      payload: { error: 'Acesso restrito à administração do GimPsique.' },
    }
  }

  if (superAdmin) {
    const tfaRes = await pool.query<{ ativo: boolean }>(
      `SELECT ativo FROM public.usuario_2fa WHERE psicologo_id = $1 LIMIT 1`,
      [actor.id],
    )
    if (tfaRes.rows[0]?.ativo) {
      const cookieToken = extractCookieValue(cookieHeader, TWO_FACTOR_COOKIE_NAME)
      if (!cookieToken) {
        return {
          ok: false,
          status: 403,
          payload: {
            code: 'ADMIN_2FA_REQUIRED',
            error:
              'Confirme o código de 6 dígitos do aplicativo autenticador para gerenciar o Mundo da Psicologia.',
          },
        }
      }
      const sessionHash = createHash('sha256').update(cookieToken).digest('hex')
      const verRes = await pool.query<{ id: string }>(
        `UPDATE public.sessoes_2fa_verificadas
         SET ultima_atividade_em = NOW()
         WHERE psicologo_id = $1
           AND session_fingerprint = $2
           AND expires_at > NOW()
           AND ultima_atividade_em > NOW() - INTERVAL '10 minutes'
         RETURNING id`,
        [actor.id, sessionHash],
      )
      if (verRes.rows.length === 0) {
        void pool
          .query(`DELETE FROM public.sessoes_2fa_verificadas WHERE session_fingerprint = $1`, [
            sessionHash,
          ])
          .catch(() => {})
        return {
          ok: false,
          status: 403,
          payload: {
            code: 'ADMIN_2FA_REQUIRED',
            error:
              'Sua sessão de administrador expirou por inatividade. Entre novamente com e-mail, senha e 2FA.',
          },
        }
      }
    }
  }

  return { ok: true }
}

async function getBadgeState(
  pool: Pool,
  actor: AuthenticatedActor,
): Promise<{ temNovidade: boolean; quantidadeNovas: number; ultimoVistoEm: string | null }> {
  const res = await pool.query<{ qtd: number; ultimo_visto_em: string | null }>(
    `SELECT
       (
         SELECT count(*)::int
         FROM public.mundo_noticias n
         WHERE n.status = 'ativa'
           AND n.carga_inicial = false
           AND n.publicado_em > COALESCE(l.ultimo_visto_em, $2::timestamptz)
       ) AS qtd,
       l.ultimo_visto_em
     FROM (SELECT 1) AS dummy
     LEFT JOIN public.mundo_leitura_psicologo l
       ON l.psicologo_id = $1`,
    [actor.id, actor.created_at],
  )
  const qtd = Number(res.rows[0]?.qtd ?? 0)
  return {
    temNovidade: qtd > 0,
    quantidadeNovas: qtd,
    ultimoVistoEm: res.rows[0]?.ultimo_visto_em ?? null,
  }
}

export async function executarMundoPsicologia(
  body: unknown,
  options: {
    authHeader?: string | string[]
    cookieHeader?: string | string[]
    neonDataApiUrl?: string
    databaseUrl?: string
  },
): Promise<MundoExecResult> {
  const { authHeader, cookieHeader, neonDataApiUrl, databaseUrl } = options
  if (!databaseUrl?.trim()) {
    return {
      status: 503,
      payload: { error: 'Serviço temporariamente indisponível.' },
    }
  }

  const pool = getPool(databaseUrl.trim())
  const actor = await resolveAuthenticatedActor(authHeader, neonDataApiUrl, pool)
  if (!actor) {
    return {
      status: 401,
      payload: { error: 'Faça login no GimPsique para ler o Mundo da Psicologia.' },
    }
  }

  const req = body && typeof body === 'object' ? (body as Record<string, unknown>) : {}
  const acao = typeof req.acao === 'string' ? req.acao : 'listar'

  try {
    // 1. Consulta leve para o pontinho vermelho no menu
    if (acao === 'badge') {
      const badge = await getBadgeState(pool, actor)
      return { status: 200, payload: { ok: true, ...badge } }
    }

    // 2. Marca a aba como vista (persiste por psicólogo)
    if (acao === 'marcar_visto') {
      await pool.query(
        `INSERT INTO public.mundo_leitura_psicologo (psicologo_id, ultimo_visto_em, updated_at)
         VALUES ($1, NOW(), NOW())
         ON CONFLICT (psicologo_id) DO UPDATE SET
           ultimo_visto_em = NOW(),
           updated_at = NOW()`,
        [actor.id],
      )
      return {
        status: 200,
        payload: { ok: true, temNovidade: false, quantidadeNovas: 0 },
      }
    }

    // 3. Listagem do jornal para o psicólogo logado
    if (acao === 'listar') {
      // Atualiza automaticamente quando alguma fonte passou de 6h sem checagem (com lock no banco)
      await syncAllMundoFontes(pool, { force: false }).catch((err) => {
        console.error('[GimPsique /api/mundo-psicologia] Sync automático falhou:', err)
      })

      const [newsRes, sourcesRes, badge] = await Promise.all([
        pool.query<{
          id: string
          fonte_id: string
          fonte_nome: string
          fonte_site_url: string
          link_original: string
          titulo: string
          resumo: string | null
          imagem_url: string | null
          assunto: string
          idioma: 'pt' | 'en'
          publicado_em: string
        }>(
          `SELECT n.id, n.fonte_id, f.nome AS fonte_nome, f.site_url AS fonte_site_url,
                  n.link_original, n.titulo, n.resumo, n.imagem_url, n.assunto,
                  n.idioma, n.publicado_em
           FROM public.mundo_noticias n
           JOIN public.mundo_fontes f ON f.id = n.fonte_id
           WHERE n.status = 'ativa'
           ORDER BY n.publicado_em DESC
           LIMIT $1`,
          [MAX_NEWS_RETURNED],
        ),
        pool.query<{
          id: string
          nome: string
          site_url: string
          categoria: string
          idioma: 'pt' | 'en'
          ultimo_sucesso_em: string | null
          itens_ativos: number
        }>(
          `SELECT id, nome, site_url, categoria, idioma, ultimo_sucesso_em, itens_ativos
           FROM public.mundo_fontes
           WHERE ativa = true
           ORDER BY categoria ASC, nome ASC`,
        ),
        getBadgeState(pool, actor),
      ])

      const assuntosSet = new Set<string>()
      for (const row of newsRes.rows) {
        if (row.assunto) assuntosSet.add(row.assunto)
      }
      const order = ['Conselhos', 'Universidades', 'Saúde Mental', 'Pesquisa', 'Internacional']
      const assuntos = [...assuntosSet].sort((a, b) => {
        const ia = order.indexOf(a)
        const ib = order.indexOf(b)
        return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib)
      })

      const latestSync = sourcesRes.rows
        .map((s) => s.ultimo_sucesso_em)
        .filter((v): v is string => Boolean(v))
        .sort()
        .pop() ?? null

      return {
        status: 200,
        payload: {
          ok: true,
          noticias: newsRes.rows,
          assuntos,
          fontes: sourcesRes.rows.filter((s) => s.itens_ativos > 0),
          ultimaAtualizacaoEm: latestSync,
          ...badge,
        },
      }
    }

    // --- Ações administrativas (exigem admin + 2FA verificado quando ativo) ---
    const adminCheck = await verifyAdminAccess(pool, actor, cookieHeader)
    if (!adminCheck.ok) {
      return {
        status: adminCheck.status ?? 403,
        payload: adminCheck.payload ?? { error: 'Acesso negado.' },
      }
    }

    if (acao === 'listar_admin') {
      const [fontesRes, noticiasRes] = await Promise.all([
        pool.query<MundoFonteDbRow>(
          `SELECT id, nome, site_url, feed_url, formato, categoria, idioma, pais,
                  filtro_relevancia, limite_itens, ativa, ultima_checagem_em,
                  ultimo_sucesso_em, parou_desde, ultimo_erro, itens_no_feed, itens_ativos
           FROM public.mundo_fontes
           ORDER BY (parou_desde IS NOT NULL) DESC, categoria ASC, nome ASC`,
        ),
        pool.query(
          `SELECT n.id, n.fonte_id, f.nome AS fonte_nome, n.titulo, n.link_original,
                  n.assunto, n.idioma, n.publicado_em, n.status, n.oculta_em,
                  n.oculta_por, n.oculta_motivo, n.carga_inicial
           FROM public.mundo_noticias n
           JOIN public.mundo_fontes f ON f.id = n.fonte_id
           ORDER BY n.publicado_em DESC
           LIMIT 80`,
        ),
      ])
      return {
        status: 200,
        payload: {
          ok: true,
          fontes: fontesRes.rows,
          noticias: noticiasRes.rows,
        },
      }
    }

    if (acao === 'atualizar_fontes') {
      const syncOut = await syncAllMundoFontes(pool, { force: true })
      const okCount = syncOut.results.filter((r) => r.ok).length
      const failCount = syncOut.results.filter((r) => !r.ok).length
      return {
        status: 200,
        payload: {
          ok: true,
          executado: syncOut.executed,
          okCount,
          failCount,
          results: syncOut.results,
        },
      }
    }

    if (acao === 'ocultar_noticia') {
      const noticiaId = typeof req.noticiaId === 'string' ? req.noticiaId.trim() : ''
      const motivo =
        typeof req.motivo === 'string' ? req.motivo.trim().slice(0, 200) : 'Removida pelo administrador.'
      if (!noticiaId) {
        return { status: 400, payload: { error: 'ID da notícia não informado.' } }
      }
      const upd = await pool.query(
        `UPDATE public.mundo_noticias
         SET status = 'oculta_admin',
             oculta_em = NOW(),
             oculta_por = $2,
             oculta_motivo = $3,
             updated_at = NOW()
         WHERE id = $1
         RETURNING id, status`,
        [noticiaId, actor.email, motivo],
      )
      if (upd.rows.length === 0) {
        return { status: 404, payload: { error: 'Notícia não encontrada.' } }
      }
      await pool.query(
        `UPDATE public.mundo_fontes f
         SET itens_ativos = (
           SELECT count(*)::int FROM public.mundo_noticias n
           WHERE n.fonte_id = f.id AND n.status = 'ativa'
         )
         WHERE f.id = (SELECT fonte_id FROM public.mundo_noticias WHERE id = $1)`,
        [noticiaId],
      )
      return { status: 200, payload: { ok: true, id: noticiaId, status: 'oculta_admin' } }
    }

    if (acao === 'restaurar_noticia') {
      const noticiaId = typeof req.noticiaId === 'string' ? req.noticiaId.trim() : ''
      if (!noticiaId) {
        return { status: 400, payload: { error: 'ID da notícia não informado.' } }
      }
      const upd = await pool.query(
        `UPDATE public.mundo_noticias
         SET status = 'ativa',
             oculta_em = NULL,
             oculta_por = NULL,
             oculta_motivo = NULL,
             updated_at = NOW()
         WHERE id = $1
         RETURNING id, status`,
        [noticiaId],
      )
      if (upd.rows.length === 0) {
        return { status: 404, payload: { error: 'Notícia não encontrada.' } }
      }
      await pool.query(
        `UPDATE public.mundo_fontes f
         SET itens_ativos = (
           SELECT count(*)::int FROM public.mundo_noticias n
           WHERE n.fonte_id = f.id AND n.status = 'ativa'
         )
         WHERE f.id = (SELECT fonte_id FROM public.mundo_noticias WHERE id = $1)`,
        [noticiaId],
      )
      return { status: 200, payload: { ok: true, id: noticiaId, status: 'ativa' } }
    }

    return { status: 400, payload: { error: 'Ação inválida.' } }
  } catch (err) {
    console.error('[GimPsique /api/mundo-psicologia] Erro:', err)
    return {
      status: 500,
      payload: { error: 'Não foi possível carregar o Mundo da Psicologia agora. Tente novamente em instantes.' },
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
      sendJson(res, 413, { error: 'Requisição muito grande.' })
      return
    }
    sendJson(res, 400, { error: 'JSON inválido.' })
    return
  }

  const result = await executarMundoPsicologia(body, {
    authHeader: req.headers.authorization,
    cookieHeader: req.headers.cookie,
    neonDataApiUrl: process.env.VITE_NEON_DATA_API_URL,
    databaseUrl: process.env.DATABASE_URL,
  })
  sendJson(res, result.status, result.payload)
}
