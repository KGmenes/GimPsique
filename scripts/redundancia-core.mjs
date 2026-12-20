import crypto from 'node:crypto'
import zlib from 'node:zlib'
import { del, get, list, put } from '@vercel/blob'

export const BACKUP_PREFIX = 'backups/gimpsique-'
export const BACKUP_RETENTION_COPIES = 14
export const MONITOR_REMINDER_MS = 6 * 60 * 60 * 1000 // 6h entre lembretes de mesma queda
const MAGIC = Buffer.from('GPB1', 'ascii')
const IV_BYTES = 12
const TAG_BYTES = 16
const DEFAULT_ALERT_TO = 'gimeneskevin@gmail.com'
const DEFAULT_ALERT_FROM = 'GimPsique Vigia <backup@gimpsique.com.br>'

function parseEncryptionKey(keyBase64) {
  if (!keyBase64 || typeof keyBase64 !== 'string') {
    throw new Error('BACKUP_ENCRYPTION_KEY não configurada no servidor.')
  }
  const key = Buffer.from(keyBase64.trim(), 'base64')
  if (key.length !== 32) {
    throw new Error('BACKUP_ENCRYPTION_KEY inválida (precisa ter 32 bytes em base64).')
  }
  return key
}

export function encryptBackupPayload(plainBuf, keyBase64) {
  const key = parseEncryptionKey(keyBase64)
  const compressed = zlib.gzipSync(plainBuf, { level: 6 })
  const iv = crypto.randomBytes(IV_BYTES)
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv)
  const ciphertext = Buffer.concat([cipher.update(compressed), cipher.final()])
  const authTag = cipher.getAuthTag()
  const payload = Buffer.concat([MAGIC, iv, authTag, ciphertext])
  const sha256 = crypto.createHash('sha256').update(payload).digest('hex')
  return { payload, sha256, bytes: payload.length }
}

export async function runEncryptedDatabaseBackupToBlob({
  pool,
  origem,
  executadoPor = 'sistema',
  encryptionKey = process.env.BACKUP_ENCRYPTION_KEY,
  blobToken = process.env.BLOB_READ_WRITE_TOKEN,
}) {
  if (!encryptionKey?.trim()) {
    const err = 'BACKUP_ENCRYPTION_KEY ainda não foi configurada na Vercel.'
    await pool.query(
      `INSERT INTO public.sistema_backups_log (origem, status, erro_resumo, executado_por)
       VALUES ($1, 'falha', $2, $3)`,
      [origem, err, executadoPor],
    ).catch(() => {})
    return { ok: false, error: err }
  }
  if (!blobToken?.trim()) {
    const err = 'Armazenamento privado Vercel Blob (BLOB_READ_WRITE_TOKEN) não encontrado.'
    await pool.query(
      `INSERT INTO public.sistema_backups_log (origem, status, erro_resumo, executado_por)
       VALUES ($1, 'falha', $2, $3)`,
      [origem, err, executadoPor],
    ).catch(() => {})
    return { ok: false, error: err }
  }

  try {
    const tablesRes = await pool.query(
      `SELECT tablename
       FROM pg_tables
       WHERE schemaname = 'public'
       ORDER BY tablename ASC`,
    )
    const tables = tablesRes.rows.map((r) => r.tablename)
    const dados = {}
    const colunas = {}
    let totalRegistros = 0

    for (const table of tables) {
      const safeIdent = `"${table.replace(/"/g, '""')}"`
      const colsRes = await pool.query(
        `SELECT column_name, data_type, udt_name
         FROM information_schema.columns
         WHERE table_schema = 'public' AND table_name = $1
         ORDER BY ordinal_position ASC`,
        [table],
      )
      colunas[table] = colsRes.rows
      const rowsRes = await pool.query(`SELECT * FROM public.${safeIdent}`)
      dados[table] = rowsRes.rows
      totalRegistros += rowsRes.rows.length
    }

    const snapshot = {
      versao: 1,
      criadoEm: new Date().toISOString(),
      schema: 'public',
      tabelas: tables,
      colunas,
      totalRegistros,
      dados,
    }

    const { payload, sha256, bytes } = encryptBackupPayload(
      Buffer.from(JSON.stringify(snapshot), 'utf8'),
      encryptionKey,
    )

    const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19)
    const pathname = `${BACKUP_PREFIX}${stamp}.json.gz.enc`

    await put(pathname, payload, {
      access: 'private',
      token: blobToken,
      contentType: 'application/octet-stream',
      addRandomSuffix: false,
    })

    // Mantém sempre até BACKUP_RETENTION_COPIES cópias mais recentes fora do Neon
    let removidas = 0
    try {
      const listed = await list({ prefix: BACKUP_PREFIX, token: blobToken })
      const sorted = [...listed.blobs].sort(
        (a, b) => new Date(b.uploadedAt).getTime() - new Date(a.uploadedAt).getTime(),
      )
      const toDelete = sorted.slice(BACKUP_RETENTION_COPIES).map((b) => b.url)
      if (toDelete.length > 0) {
        await del(toDelete, { token: blobToken })
        removidas = toDelete.length
      }
    } catch {
      // Falha de limpeza não invalida o backup recém-salvo
    }

    const ins = await pool.query(
      `INSERT INTO public.sistema_backups_log
         (origem, status, destino, blob_pathname, tamanho_bytes, sha256_criptografado,
          criptografia, tabelas_incluidas, total_registros, retencao_dias, executado_por)
       VALUES ($1, 'sucesso', 'vercel_blob_privado', $2, $3, $4, 'aes-256-gcm', $5, $6, $7, $8)
       RETURNING id, created_at`,
      [
        origem,
        pathname,
        bytes,
        sha256,
        tables.length,
        totalRegistros,
        BACKUP_RETENTION_COPIES,
        executadoPor,
      ],
    )

    return {
      ok: true,
      id: ins.rows[0]?.id,
      pathname,
      bytes,
      sha256,
      tabelas: tables.length,
      totalRegistros,
      copiasRemovidas: removidas,
      criadoEm: ins.rows[0]?.created_at,
    }
  } catch (err) {
    const errMsg = err instanceof Error ? err.message.slice(0, 240) : 'Falha ao gerar backup.'
    await pool.query(
      `INSERT INTO public.sistema_backups_log (origem, status, erro_resumo, executado_por)
       VALUES ($1, 'falha', $2, $3)`,
      [origem, errMsg, executadoPor],
    ).catch(() => {})
    return { ok: false, error: errMsg }
  }
}

export async function downloadPrivateBackupFromBlob({
  pathname,
  blobToken = process.env.BLOB_READ_WRITE_TOKEN,
}) {
  if (!blobToken?.trim()) {
    throw new Error('BLOB_READ_WRITE_TOKEN não configurado.')
  }
  if (!pathname || !pathname.startsWith(BACKUP_PREFIX)) {
    throw new Error('Caminho de backup inválido.')
  }
  const result = await get(pathname, { access: 'private', token: blobToken })
  if (!result || result.statusCode !== 200 || !result.stream) {
    throw new Error('Arquivo de backup não encontrado no armazenamento privado.')
  }
  const reader = result.stream.getReader()
  const chunks = []
  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    if (value) chunks.push(Buffer.from(value))
  }
  return Buffer.concat(chunks)
}

function nowBrtString(date = new Date()) {
  return new Intl.DateTimeFormat('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date)
}

const SERVICE_META = {
  site: {
    label: 'Site (www.gimpsique.com.br)',
    firstStep: 'Abra o painel da Vercel (projeto gim-psique) e confira o status do último deploy.',
  },
  banco: {
    label: 'Banco de dados (Neon)',
    firstStep: 'Abra o console do Neon (região São Paulo) e confira se o endpoint está ativo.',
  },
  email: {
    label: 'E-mail de lembrete (Resend)',
    firstStep: 'Abra o painel do Resend, confira o domínio gimpsique.com.br e o limite de envios.',
  },
  pagamento: {
    label: 'Pagamento (Asaas)',
    firstStep: 'Abra o painel do Asaas, confira status da API e webhook /api/asaas-webhook.',
  },
}

async function sendMonitorAlert({ resendApiKey, fromEmail, toEmail, subject, html }) {
  if (!resendApiKey?.trim()) return false
  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${resendApiKey.trim()}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: fromEmail || DEFAULT_ALERT_FROM,
        to: [toEmail || DEFAULT_ALERT_TO],
        subject,
        html,
      }),
    })
    return res.ok
  } catch {
    return false
  }
}

async function checkHttpOk(url, headers = {}, timeoutMs = 6000) {
  const start = Date.now()
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), timeoutMs)
  try {
    const res = await fetch(url, { signal: ctrl.signal, headers })
    return {
      ok: res.ok,
      status: res.status,
      ms: Date.now() - start,
    }
  } catch (err) {
    return {
      ok: false,
      status: 0,
      ms: Date.now() - start,
      err: err instanceof Error && err.name === 'AbortError' ? 'Timeout' : 'Erro de rede',
    }
  } finally {
    clearTimeout(timer)
  }
}

export async function runHealthChecksAndAlerts({
  pool,
  resendApiKey = process.env.RESEND_API_KEY,
  asaasApiKey = process.env.ASAAS_API_KEY,
  alertToEmail = process.env.ADMIN_ALERT_EMAIL || DEFAULT_ALERT_TO,
  alertFromEmail = process.env.LEMBRETE_EMAIL_FROM || DEFAULT_ALERT_FROM,
  sendEmails = true,
}) {
  const checks = {
    site: { ok: true, ms: 0, detalhe: 'Respondendo normalmente' },
    banco: { ok: false, ms: 0, detalhe: 'Não verificado' },
    email: { ok: false, ms: 0, detalhe: 'Não verificado' },
    pagamento: { ok: false, ms: 0, detalhe: 'Não verificado' },
  }

  // 1. Banco de dados (Neon)
  const dbStart = Date.now()
  try {
    await pool.query('SELECT 1')
    checks.banco = { ok: true, ms: Date.now() - dbStart, detalhe: 'Conexão ativa' }
  } catch {
    checks.banco = { ok: false, ms: Date.now() - dbStart, detalhe: 'Falha ao conectar no banco' }
  }

  // 2. E-mail (Resend) — chamada GET somente leitura (zero e-mail disparado)
  if (!resendApiKey?.trim()) {
    checks.email = { ok: false, ms: 0, detalhe: 'RESEND_API_KEY não configurada' }
  } else {
    const r = await checkHttpOk('https://api.resend.com/domains', {
      Authorization: `Bearer ${resendApiKey.trim()}`,
    })
    checks.email = {
      ok: r.ok,
      ms: r.ms,
      detalhe: r.ok ? 'API Resend respondendo' : `API Resend falhou (${r.err || `HTTP ${r.status}`})`,
    }
  }

  // 3. Pagamento (Asaas) — chamada GET somente leitura (zero cobrança criada)
  if (!asaasApiKey?.trim()) {
    checks.pagamento = { ok: false, ms: 0, detalhe: 'ASAAS_API_KEY não configurada' }
  } else {
    const r = await checkHttpOk('https://api.asaas.com/v3/customers?limit=1', {
      access_token: asaasApiKey.trim(),
    })
    checks.pagamento = {
      ok: r.ok,
      ms: r.ms,
      detalhe: r.ok ? 'API Asaas respondendo' : `API Asaas falhou (${r.err || `HTTP ${r.status}`})`,
    }
  }

  // Persiste estado e dispara alertas sem repetição excessiva (se o banco estiver de pé)
  if (checks.banco.ok) {
    const prevRes = await pool.query(
      `SELECT servico, status, falhou_desde, ultimo_alerta_em FROM public.sistema_monitor_status`,
    )
    const prevMap = new Map(prevRes.rows.map((r) => [r.servico, r]))
    const now = new Date()

    for (const [servico, result] of Object.entries(checks)) {
      const prev = prevMap.get(servico)
      const nextStatus = result.ok ? 'ok' : 'falhou'
      const wasFailed = prev?.status === 'falhou'
      const meta = SERVICE_META[servico]

      if (!result.ok) {
        const falhouDesde = prev?.falhou_desde ? new Date(prev.falhou_desde) : now
        const lastAlertMs = prev?.ultimo_alerta_em ? new Date(prev.ultimo_alerta_em).getTime() : 0
        const shouldAlert =
          sendEmails &&
          servico !== 'email' && // se o próprio Resend caiu, o GitHub Actions notifica fora da banda
          (!wasFailed || now.getTime() - lastAlertMs >= MONITOR_REMINDER_MS)

        let alerted = false
        if (shouldAlert) {
          alerted = await sendMonitorAlert({
            resendApiKey,
            fromEmail: alertFromEmail,
            toEmail: alertToEmail,
            subject: `[ALERTA GimPsique] ${meta.label} parou de responder`,
            html: `<div style="font-family:Arial,sans-serif;line-height:1.5;color:#0f172a">
              <h2 style="color:#be123c">Vigia GimPsique — Aviso de queda</h2>
              <p><strong>O que caiu:</strong> ${meta.label}</p>
              <p><strong>Desde quando:</strong> ${nowBrtString(falhouDesde)} (Brasília)</p>
              <p><strong>Detalhe:</strong> ${result.detalhe}</p>
              <p><strong>O que fazer primeiro:</strong> ${meta.firstStep}</p>
              <p style="font-size:12px;color:#64748b">Este aviso não repete a cada minuto. Você receberá novo lembrete só se seguir fora do ar por 6 horas ou quando voltar ao normal.</p>
            </div>`,
          })
        }

        await pool.query(
          `INSERT INTO public.sistema_monitor_status
             (servico, status, latencia_ms, detalhe, falhou_desde, ultima_checagem_em, ultimo_alerta_em)
           VALUES ($1, $2, $3, $4, $5::timestamptz, NOW(), $6::timestamptz)
           ON CONFLICT (servico) DO UPDATE SET
             status = EXCLUDED.status,
             latencia_ms = EXCLUDED.latencia_ms,
             detalhe = EXCLUDED.detalhe,
             falhou_desde = COALESCE(public.sistema_monitor_status.falhou_desde, EXCLUDED.falhou_desde),
             ultima_checagem_em = NOW(),
             ultimo_alerta_em = CASE WHEN $7 THEN NOW() ELSE public.sistema_monitor_status.ultimo_alerta_em END`,
          [
            servico,
            nextStatus,
            result.ms,
            result.detalhe,
            falhouDesde.toISOString(),
            alerted ? now.toISOString() : prev?.ultimo_alerta_em ?? null,
            alerted,
          ],
        )
      } else {
        if (sendEmails && wasFailed && prev?.falhou_desde) {
          const downMin = Math.max(
            1,
            Math.round((now.getTime() - new Date(prev.falhou_desde).getTime()) / 60_000),
          )
          await sendMonitorAlert({
            resendApiKey,
            fromEmail: alertFromEmail,
            toEmail: alertToEmail,
            subject: `[NORMALIZADO GimPsique] ${meta.label} voltou ao normal`,
            html: `<div style="font-family:Arial,sans-serif;line-height:1.5;color:#0f172a">
              <h2 style="color:#047857">Vigia GimPsique — Tudo normalizado</h2>
              <p><strong>Serviço:</strong> ${meta.label}</p>
              <p><strong>Voltou em:</strong> ${nowBrtString(now)} (Brasília)</p>
              <p><strong>Duração aproximada da queda:</strong> ${downMin} minuto(s)</p>
            </div>`,
          })
        }

        await pool.query(
          `INSERT INTO public.sistema_monitor_status
             (servico, status, latencia_ms, detalhe, falhou_desde, ultima_checagem_em, ultimo_normalizado_em)
           VALUES ($1, 'ok', $2, $3, NULL, NOW(), $4::timestamptz)
           ON CONFLICT (servico) DO UPDATE SET
             status = 'ok',
             latencia_ms = EXCLUDED.latencia_ms,
             detalhe = EXCLUDED.detalhe,
             falhou_desde = NULL,
             ultima_checagem_em = NOW(),
             ultimo_normalizado_em = CASE WHEN $5 THEN NOW() ELSE public.sistema_monitor_status.ultimo_normalizado_em END`,
          [
            servico,
            result.ms,
            result.detalhe,
            wasFailed ? now.toISOString() : null,
            wasFailed,
          ],
        )
      }
    }
  }

  const allOk = Object.values(checks).every((c) => c.ok)
  return {
    ok: allOk,
    timestamp: new Date().toISOString(),
    services: checks,
  }
}
