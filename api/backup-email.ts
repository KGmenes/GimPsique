import crypto from 'node:crypto'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { Pool } from 'pg'
import * as XLSX from 'xlsx'
import {
  runEncryptedDatabaseBackupToBlob,
  runHealthChecksAndAlerts,
} from '../scripts/redundancia-core.mjs'
import { applyStrictApiOriginGuard } from '../scripts/security-guard.mjs'

const MAX_BODY_BYTES = 16 * 1024
const DEFAULT_BACKUP_FROM = 'GimPsique Backup <backup@gimpsique.com.br>'

interface VercelLikeRequest extends IncomingMessage {
  body?: unknown
}

interface VercelLikeResponse extends ServerResponse {
  status?: (code: number) => VercelLikeResponse
  json?: (payload: unknown) => void
}

interface PsicologoBackupRow {
  id: string
  auth_user_id: string
  nome: string
  email: string
  crp: string | null
  status_conta: string
  backup_email_ativo: boolean
  backup_email_destino: string | null
  ultimo_backup_em: string | null
}

interface PacienteDbRow {
  id: string
  nome: string
  telefone: string | null
  whatsapp: string | null
  email: string | null
  cpf: string | null
  data_nascimento: string | null
  valor_sessao: string | number | null
  endereco: string | null
  responsavel_legal: string | null
  profissao: string | null
  genero: string | null
  estado_civil: string | null
  modalidade_preferida: string | null
  status: string | null
  queixa_principal: string | null
  observacoes: string | null
}

interface SessaoDbRow {
  id: string
  paciente_id: string
  data_hora: string
  status: string
  valor: string | number | null
  valor_recebido: string | number | null
  status_pagamento: string | null
  forma_pagamento: string | null
  cobrar_falta: boolean | null
}

interface TransacaoDbRow {
  id: string
  paciente_id: string | null
  sessao_id: string | null
  tipo: string
  categoria: string
  descricao: string
  valor: string | number
  data_vencimento: string
  status: string
  forma_pagamento: string | null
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

function isValidEmailAddress(email: string): boolean {
  const trimmed = email.trim().toLowerCase()
  if (!trimmed || trimmed.length > 254) return false
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(trimmed)
}

function neutralizeFormula(raw: string | null | undefined): string {
  if (!raw) return ''
  const str = String(raw).trim()
  if (!str) return ''
  if (/^[=@\t\r]/.test(str)) return `'${str}`
  if (/^[+-]/.test(str) && !/^[+-]?\d/.test(str)) return `'${str}`
  return str
}

function toSaoPauloDateIso(dateInput: Date | string): string {
  const d = typeof dateInput === 'string' ? new Date(dateInput) : dateInput
  if (Number.isNaN(d.getTime())) return new Date().toISOString().slice(0, 10)
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(d)
  const y = parts.find((p) => p.type === 'year')?.value ?? '2026'
  const m = parts.find((p) => p.type === 'month')?.value ?? '01'
  const day = parts.find((p) => p.type === 'day')?.value ?? '01'
  return `${y}-${m}-${day}`
}

function isoDateToBr(iso: string | null | undefined): string {
  if (!iso) return ''
  const clean = String(iso).slice(0, 10)
  const m = clean.match(/^(\d{4})-(\d{2})-(\d{2})$/)
  if (!m) return clean
  return `${m[3]}/${m[2]}/${m[1]}`
}

function formatMonthLabelPtBr(yearMonth: string): string {
  const [y, m] = yearMonth.split('-').map((n) => Number.parseInt(n, 10))
  if (!y || !m) return yearMonth
  const d = new Date(Date.UTC(y, m - 1, 15))
  const formatted = new Intl.DateTimeFormat('pt-BR', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(d)
  return formatted.charAt(0).toUpperCase() + formatted.slice(1)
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

async function buildWeeklyBackupXlsx(pool: Pool, psicologo: PsicologoBackupRow): Promise<{
  base64: string
  filename: string
  monthLabel: string
  totalPacientes: number
  totalLancamentosMes: number
}> {
  const todayIso = toSaoPauloDateIso(new Date())
  const currentYearMonth = todayIso.slice(0, 7) // YYYY-MM
  const monthLabel = formatMonthLabelPtBr(currentYearMonth)

  // Consulta estritamente filtrada pelo psicologo_id dono dos dados
  const [pacRes, sesRes, txRes] = await Promise.all([
    pool.query<PacienteDbRow>(
      `SELECT id, nome, telefone, whatsapp, email, cpf, data_nascimento,
              valor_sessao, endereco, responsavel_legal, profissao, genero,
              estado_civil, modalidade_preferida, status, queixa_principal, observacoes
       FROM public.pacientes
       WHERE psicologo_id = $1
       ORDER BY nome ASC`,
      [psicologo.id],
    ),
    pool.query<SessaoDbRow>(
      `SELECT id, paciente_id, data_hora, status, valor, valor_recebido,
              status_pagamento, forma_pagamento, cobrar_falta
       FROM public.sessoes
       WHERE psicologo_id = $1
         AND to_char(data_hora AT TIME ZONE 'America/Sao_Paulo', 'YYYY-MM') = $2
       ORDER BY data_hora DESC`,
      [psicologo.id, currentYearMonth],
    ),
    pool.query<TransacaoDbRow>(
      `SELECT id, paciente_id, sessao_id, tipo, categoria, descricao,
              valor, data_vencimento, status, forma_pagamento
       FROM public.transacoes_financeiras
       WHERE psicologo_id = $1
         AND to_char(data_vencimento, 'YYYY-MM') = $2
       ORDER BY data_vencimento DESC`,
      [psicologo.id, currentYearMonth],
    ),
  ])

  const pacientes = pacRes.rows
  const sessoes = sesRes.rows
  const transacoes = txRes.rows

  const pacById = new Map<string, string>()
  for (const p of pacientes) pacById.set(p.id, p.nome)

  const wb = XLSX.utils.book_new()

  // Aba 1: Pacientes (mesmos cabeçalhos canônicos da importação)
  const pacHeaders = [
    'Nome completo',
    'Telefone',
    'WhatsApp',
    'E-mail',
    'CPF',
    'Data de nascimento',
    'Valor da sessão',
    'Endereço',
    'Responsável',
    'Profissão',
    'Gênero',
    'Estado civil',
    'Modalidade',
    'Status',
    'Queixa principal',
    'Observações',
  ]

  const pacRows = pacientes.map((p) => ({
    'Nome completo': neutralizeFormula(p.nome),
    Telefone: neutralizeFormula(p.telefone),
    WhatsApp: neutralizeFormula(p.whatsapp),
    'E-mail': neutralizeFormula(p.email),
    CPF: neutralizeFormula(p.cpf),
    'Data de nascimento': isoDateToBr(p.data_nascimento),
    'Valor da sessão':
      p.valor_sessao !== null && p.valor_sessao !== undefined ? Number(p.valor_sessao) : '',
    Endereço: neutralizeFormula(p.endereco),
    Responsável: neutralizeFormula(p.responsavel_legal),
    Profissão: neutralizeFormula(p.profissao),
    Gênero: neutralizeFormula(p.genero),
    'Estado civil': neutralizeFormula(p.estado_civil),
    Modalidade:
      p.modalidade_preferida === 'presencial'
        ? 'Presencial'
        : p.modalidade_preferida === 'hibrido'
          ? 'Híbrido'
          : 'Online',
    Status:
      p.status === 'inativo'
        ? 'Inativo'
        : p.status === 'pausa'
          ? 'Em pausa'
          : p.status === 'alta'
            ? 'Alta'
            : 'Ativo',
    'Queixa principal': neutralizeFormula(p.queixa_principal),
    Observações: neutralizeFormula(p.observacoes),
  }))

  const wsPac =
    pacRows.length > 0
      ? XLSX.utils.json_to_sheet(pacRows, { header: pacHeaders })
      : XLSX.utils.aoa_to_sheet([pacHeaders])
  XLSX.utils.book_append_sheet(wb, wsPac, 'Pacientes')

  // Aba 2: Financeiro do Mês
  const finHeaders = [
    'Data',
    'Tipo',
    'Origem',
    'Categoria',
    'Descrição',
    'Paciente',
    'Valor (R$)',
    'Valor recebido (R$)',
    'Status',
    'Forma de pagamento',
  ]
  const linkedSessionIds = new Set(
    transacoes.filter((t) => t.sessao_id).map((t) => t.sessao_id as string),
  )
  const finRows: Record<string, string | number>[] = []

  for (const s of sessoes) {
    if (linkedSessionIds.has(s.id)) continue
    if (s.status === 'cancelada') continue
    if (s.status === 'falta' && !s.cobrar_falta && s.status_pagamento !== 'pago') continue

    const valor = Number(s.valor ?? 0)
    const statusPag =
      s.status_pagamento === 'isento' || valor <= 0 ? 'isento' : s.status_pagamento || 'pendente'
    const valorRecebido =
      statusPag === 'pago'
        ? s.valor_recebido !== null && s.valor_recebido !== undefined
          ? Number(s.valor_recebido)
          : valor
        : statusPag === 'parcial'
          ? Number(s.valor_recebido ?? 0)
          : 0

    finRows.push({
      Data: isoDateToBr(toSaoPauloDateIso(s.data_hora)),
      Tipo: 'Receita',
      Origem: 'Sessão',
      Categoria: s.cobrar_falta ? 'Falta cobrada' : 'Sessão',
      Descrição: 'Sessão de psicoterapia',
      Paciente: neutralizeFormula(pacById.get(s.paciente_id) ?? 'Paciente'),
      'Valor (R$)': valor,
      'Valor recebido (R$)': valorRecebido,
      Status: statusPag,
      'Forma de pagamento': neutralizeFormula(s.forma_pagamento),
    })
  }

  for (const t of transacoes) {
    if (t.status === 'cancelado') continue
    const valor = Number(t.valor ?? 0)
    finRows.push({
      Data: isoDateToBr(t.data_vencimento),
      Tipo: t.tipo === 'receita' ? 'Receita' : 'Despesa',
      Origem: 'Lançamento manual',
      Categoria: neutralizeFormula(t.categoria),
      Descrição: neutralizeFormula(t.descricao),
      Paciente: t.paciente_id ? neutralizeFormula(pacById.get(t.paciente_id) ?? '') : '',
      'Valor (R$)': valor,
      'Valor recebido (R$)': t.status === 'pago' ? valor : 0,
      Status: t.status,
      'Forma de pagamento': neutralizeFormula(t.forma_pagamento),
    })
  }

  const wsFin =
    finRows.length > 0
      ? XLSX.utils.json_to_sheet(finRows, { header: finHeaders })
      : XLSX.utils.aoa_to_sheet([finHeaders])
  XLSX.utils.book_append_sheet(wb, wsFin, 'Financeiro do Mês')

  const buffer = XLSX.write(wb, { bookType: 'xlsx', type: 'buffer' }) as Buffer
  return {
    base64: buffer.toString('base64'),
    filename: `gimpsique-backup-${todayIso}.xlsx`,
    monthLabel,
    totalPacientes: pacientes.length,
    totalLancamentosMes: finRows.length,
  }
}

async function sendBackupViaResend(params: {
  resendApiKey: string
  fromEmail: string
  toEmail: string
  psicologoNome: string
  filename: string
  attachmentBase64: string
  monthLabel: string
  totalPacientes: number
  totalLancamentosMes: number
  isManual: boolean
}): Promise<{ ok: boolean; error?: string }> {
  const {
    resendApiKey,
    fromEmail,
    toEmail,
    psicologoNome,
    filename,
    attachmentBase64,
    monthLabel,
    totalPacientes,
    totalLancamentosMes,
    isManual,
  } = params

  const firstName = psicologoNome.trim().split(/\s+/)[0] || 'Psicólogo(a)'
  const subject = `GimPsique — Cópia de segurança dos seus dados (${monthLabel})`

  const text = [
    `Olá, ${firstName}.`,
    '',
    isManual
      ? 'Segue em anexo a cópia de segurança (backup) solicitada agora na sua conta do GimPsique.'
      : 'Segue em anexo o seu backup automático semanal do GimPsique.',
    '',
    `O arquivo Excel (${filename}) contém:`,
    `- Pacientes cadastrados: ${totalPacientes} (formato compatível com reimportação no GimPsique)`,
    `- Financeiro de ${monthLabel}: ${totalLancamentosMes} lançamento(s)`,
    '',
    'AVISO IMPORTANTE DE SEGURANÇA E SIGILO:',
    'Este anexo contém dados pessoais de pacientes protegidos pela LGPD e pelo sigilo profissional (CFP).',
    'Guarde este arquivo em local seguro, protegido por senha ou criptografia, e não o encaminhe a terceiros.',
    '',
    'Você pode alterar o e-mail de destino ou desativar o envio semanal a qualquer momento em Configurações > Meus dados no GimPsique.',
    '',
    'Equipe GimPsique',
  ].join('\n')

  const html = `
    <div style="font-family: Arial, Helvetica, sans-serif; color: #0f172a; max-width: 600px; margin: 0 auto; line-height: 1.6;">
      <div style="background: #172554; color: #ffffff; padding: 20px 24px; border-radius: 12px 12px 0 0;">
        <h1 style="margin: 0; font-size: 18px;">GimPsique — Cópia de Segurança</h1>
        <p style="margin: 4px 0 0; font-size: 13px; color: #bfdbfe;">Backup em Excel (Pacientes + Financeiro de ${monthLabel})</p>
      </div>
      <div style="border: 1px solid #e2e8f0; border-top: 0; border-radius: 0 0 12px 12px; padding: 24px; background: #ffffff;">
        <p style="margin-top: 0;">Olá, <strong>${firstName}</strong>.</p>
        <p>${
          isManual
            ? 'Segue em anexo a cópia de segurança solicitada agora na sua conta do GimPsique.'
            : 'Segue em anexo o seu backup automático semanal do GimPsique.'
        }</p>
        <ul style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 14px 18px 14px 32px; font-size: 14px;">
          <li><strong>Pacientes cadastrados:</strong> ${totalPacientes} (pronto para reimportação)</li>
          <li><strong>Financeiro de ${monthLabel}:</strong> ${totalLancamentosMes} lançamento(s)</li>
        </ul>
        <div style="margin: 20px 0; padding: 14px 16px; border-radius: 8px; background: #fef3c7; border: 1px solid #fcd34d; color: #78350f; font-size: 13px;">
          <strong>Aviso importante de segurança e sigilo:</strong><br/>
          O arquivo em anexo contém dados de pacientes. Guarde-o em lugar seguro, protegido por senha, e evite encaminhar este e-mail.
        </div>
        <p style="font-size: 12px; color: #64748b; margin-bottom: 0;">
          Para ajustar o e-mail de destino ou pausar o backup semanal, acesse <strong>Configurações &gt; Meus dados</strong> no GimPsique.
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
        from: fromEmail.trim() || DEFAULT_BACKUP_FROM,
        to: [toEmail],
        subject,
        text,
        html,
        attachments: [
          {
            filename,
            content: attachmentBase64,
          },
        ],
      }),
    })

    if (!response.ok) {
      const errText = await response.text()
      console.error('[GimPsique /api/backup-email] Resend error:', response.status, errText)
      return {
        ok: false,
        error:
          'Não foi possível enviar o e-mail de backup pelo provedor configurado. Verifique o remetente verificado e a chave RESEND_API_KEY na Vercel.',
      }
    }

    return { ok: true }
  } catch (err) {
    console.error('[GimPsique /api/backup-email] Network error:', err)
    return {
      ok: false,
      error: 'Falha de conexão com o serviço de e-mail ao enviar o backup.',
    }
  }
}

export async function executarBackupEmailPost(params: {
  authHeader: string | string[] | undefined
  body: unknown
  databaseUrl: string | undefined
  neonDataApiUrl: string | undefined
  resendApiKey: string | undefined
  backupEmailFrom: string | undefined
}): Promise<{ status: number; payload: Record<string, unknown> }> {
  const { authHeader, body, databaseUrl, neonDataApiUrl, resendApiKey, backupEmailFrom } = params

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
          'O envio de e-mail de backup ainda não foi ativado no servidor (configure RESEND_API_KEY e BACKUP_EMAIL_FROM nas variáveis de ambiente da Vercel). Enquanto isso, você pode baixar o Excel manualmente em "Exportar pacientes" ou "Exportar tudo".',
      },
    }
  }

  const pool = getPool(databaseUrl.trim())
  const { rows } = await pool.query<PsicologoBackupRow>(
    `SELECT id, auth_user_id, nome, email, crp, status_conta,
            backup_email_ativo, backup_email_destino, ultimo_backup_em
     FROM public.psicologos
     WHERE auth_user_id = $1
     LIMIT 1`,
    [authUserId],
  )
  const psicologo = rows[0]
  if (!psicologo) {
    return { status: 404, payload: { error: 'Conta profissional não encontrada.' } }
  }

  const reqObj =
    body && typeof body === 'object' ? (body as Record<string, unknown>) : ({} as Record<string, unknown>)
  const confirmadoOutroEmail = reqObj.confirmadoOutroEmail === true

  const accountEmail = psicologo.email.trim().toLowerCase()
  const savedTarget = (psicologo.backup_email_destino ?? '').trim().toLowerCase()
  const targetEmail = savedTarget || accountEmail

  if (!isValidEmailAddress(targetEmail)) {
    return {
      status: 400,
      payload: { error: 'O e-mail de destino do backup é inválido. Revise nas Configurações.' },
    }
  }

  // Segurança: nunca envia para e-mail diferente da conta sem confirmação explícita salva e confirmada
  if (targetEmail !== accountEmail && !confirmadoOutroEmail) {
    return {
      status: 400,
      payload: {
        error:
          'Confirme nas Configurações que você autoriza o envio do backup com dados de pacientes para um e-mail diferente do e-mail da sua conta.',
      },
    }
  }

  const xlsxData = await buildWeeklyBackupXlsx(pool, psicologo)
  const sendRes = await sendBackupViaResend({
    resendApiKey,
    fromEmail: backupEmailFrom || DEFAULT_BACKUP_FROM,
    toEmail: targetEmail,
    psicologoNome: psicologo.nome,
    filename: xlsxData.filename,
    attachmentBase64: xlsxData.base64,
    monthLabel: xlsxData.monthLabel,
    totalPacientes: xlsxData.totalPacientes,
    totalLancamentosMes: xlsxData.totalLancamentosMes,
    isManual: true,
  })

  if (!sendRes.ok) {
    return { status: 502, payload: { error: sendRes.error || 'Erro ao enviar e-mail de backup.' } }
  }

  const upd = await pool.query<{ ultimo_backup_em: string }>(
    `UPDATE public.psicologos
     SET ultimo_backup_em = NOW()
     WHERE id = $1
     RETURNING ultimo_backup_em`,
    [psicologo.id],
  )

  return {
    status: 200,
    payload: {
      ok: true,
      enviadoPara: targetEmail,
      ultimo_backup_em: upd.rows[0]?.ultimo_backup_em ?? new Date().toISOString(),
      totalPacientes: xlsxData.totalPacientes,
      totalLancamentosMes: xlsxData.totalLancamentosMes,
    },
  }
}

export async function executarBackupEmailCron(params: {
  authHeader: string | string[] | undefined
  cronSecret: string | undefined
  databaseUrl: string | undefined
  resendApiKey: string | undefined
  backupEmailFrom: string | undefined
}): Promise<{ status: number; payload: Record<string, unknown> }> {
  const { authHeader, cronSecret, databaseUrl, resendApiKey, backupEmailFrom } = params

  if (!cronSecret?.trim()) {
    return { status: 503, payload: { error: 'CRON_SECRET não configurado no servidor.' } }
  }

  const rawHeader = Array.isArray(authHeader) ? authHeader[0] : authHeader
  const expected = `Bearer ${cronSecret.trim()}`
  if (!rawHeader || !timingSafeCompare(rawHeader.trim(), expected)) {
    return { status: 401, payload: { error: 'Autorização inválida para execução do cron.' } }
  }

  if (!databaseUrl?.trim() || !resendApiKey?.trim()) {
    return {
      status: 503,
      payload: { error: 'DATABASE_URL ou RESEND_API_KEY não configurados no servidor.' },
    }
  }

  const pool = getPool(databaseUrl.trim())
  const { rows } = await pool.query<PsicologoBackupRow>(
    `SELECT id, auth_user_id, nome, email, crp, status_conta,
            backup_email_ativo, backup_email_destino, ultimo_backup_em
     FROM public.psicologos
     WHERE backup_email_ativo = TRUE
       AND COALESCE(backup_intervalo_dias, 7) > 0
       AND status_conta <> 'bloqueado'
       AND (
         GREATEST(
           COALESCE(ultimo_backup_em, '1970-01-01'::timestamptz),
           COALESCE(backup_ultimo_manual_em, '1970-01-01'::timestamptz)
         ) <= NOW() - make_interval(days => COALESCE(backup_intervalo_dias, 7))
       )
     ORDER BY ultimo_backup_em ASC NULLS FIRST
     LIMIT 50`,
  )

  let enviados = 0
  let falhas = 0

  for (const psicologo of rows) {
    const targetEmail = (psicologo.backup_email_destino || psicologo.email || '').trim().toLowerCase()
    if (!isValidEmailAddress(targetEmail)) {
      falhas += 1
      continue
    }

    try {
      const xlsxData = await buildWeeklyBackupXlsx(pool, psicologo)
      const sendRes = await sendBackupViaResend({
        resendApiKey,
        fromEmail: backupEmailFrom || DEFAULT_BACKUP_FROM,
        toEmail: targetEmail,
        psicologoNome: psicologo.nome,
        filename: xlsxData.filename,
        attachmentBase64: xlsxData.base64,
        monthLabel: xlsxData.monthLabel,
        totalPacientes: xlsxData.totalPacientes,
        totalLancamentosMes: xlsxData.totalLancamentosMes,
        isManual: false,
      })

      if (sendRes.ok) {
        await pool.query(
          `UPDATE public.psicologos SET ultimo_backup_em = NOW() WHERE id = $1`,
          [psicologo.id],
        )
        enviados += 1
      } else {
        falhas += 1
      }
    } catch (err) {
      console.error('[GimPsique cron backup-email] Erro para conta:', psicologo.id, err)
      falhas += 1
    }
  }

  // Cópia completa criptografada (AES-256-GCM) do banco guardada fora do Neon (Vercel Blob privado)
  const backupOffNeon = await runEncryptedDatabaseBackupToBlob({
    pool,
    origem: 'cron_noturno',
    executadoPor: 'cron_03h_brt',
  }).catch((err) => ({
    ok: false,
    error: err instanceof Error ? err.message : 'Erro inesperado no backup fora do Neon.',
  }))

  return {
    status: 200,
    payload: {
      ok: true,
      elegiveis: rows.length,
      enviados,
      falhas,
      backupOffNeon,
    },
  }
}

async function readJsonBody(req: VercelLikeRequest): Promise<unknown> {
  if (req.body !== undefined) {
    if (typeof req.body === 'string') {
      return req.body.trim() ? JSON.parse(req.body) : null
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
  return raw ? (JSON.parse(raw) as unknown) : null
}

function sendJson(res: VercelLikeResponse, statusCode: number, payload: Record<string, unknown>) {
  res.setHeader('Cache-Control', 'no-store, max-age=0')
  res.setHeader('Pragma', 'no-cache')
  res.setHeader('X-Content-Type-Options', 'nosniff')
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  if (typeof res.status === 'function' && typeof res.json === 'function') {
    const jsonRes = res.status(statusCode)
    if (typeof jsonRes.json === 'function') {
      jsonRes.json(payload)
      return
    }
  }
  res.statusCode = statusCode
  res.end(JSON.stringify(payload))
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
    const reqUrl = new URL(req.url || '/', 'https://www.gimpsique.com.br')
    if (reqUrl.searchParams.get('health') === '1') {
      if (!process.env.DATABASE_URL?.trim()) {
        sendJson(res, 503, {
          ok: false,
          timestamp: new Date().toISOString(),
          services: {
            site: { ok: true, ms: 0, detalhe: 'Respondendo normalmente' },
            banco: { ok: false, ms: 0, detalhe: 'DATABASE_URL ausente' },
            email: { ok: false, ms: 0, detalhe: 'Não verificado' },
            pagamento: { ok: false, ms: 0, detalhe: 'Não verificado' },
          },
        })
        return
      }
      const healthPool = getPool(process.env.DATABASE_URL.trim())
      const summary = await runHealthChecksAndAlerts({
        pool: healthPool,
        resendApiKey: process.env.RESEND_API_KEY,
        asaasApiKey: process.env.ASAAS_API_KEY,
        sendEmails: true,
      })
      sendJson(res, summary.ok ? 200 : 503, summary as unknown as Record<string, unknown>)
      return
    }

    const result = await executarBackupEmailCron({
      authHeader: req.headers.authorization,
      cronSecret: process.env.CRON_SECRET,
      databaseUrl: process.env.DATABASE_URL,
      resendApiKey: process.env.RESEND_API_KEY,
      backupEmailFrom: process.env.BACKUP_EMAIL_FROM,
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
        sendJson(res, 413, { error: 'Requisição excede o tamanho permitido.' })
        return
      }
      sendJson(res, 400, { error: 'Corpo JSON inválido.' })
      return
    }

    const result = await executarBackupEmailPost({
      authHeader: req.headers.authorization,
      body,
      databaseUrl: process.env.DATABASE_URL,
      neonDataApiUrl: process.env.VITE_NEON_DATA_API_URL,
      resendApiKey: process.env.RESEND_API_KEY,
      backupEmailFrom: process.env.BACKUP_EMAIL_FROM,
    })
    sendJson(res, result.status, result.payload)
    return
  }

  sendJson(res, 405, { error: 'Método não permitido. Use GET ou POST.' })
}
