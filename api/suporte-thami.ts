import { GoogleGenAI } from '@google/genai'
import { randomBytes } from 'node:crypto'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { Pool } from 'pg'
import {
  buildKevinWhatsAppUrl,
  THAMI_DEFAULT_DAILY_LIMIT,
  THAMI_MANUAL_DATE,
  THAMI_MANUAL_VERSION,
  THAMI_SUPPORT_WHATSAPP_DISPLAY,
  THAMI_SYSTEM_MANUAL_TEXT,
} from '../src/data/thamiManual.mjs'

interface VercelLikeRequest extends IncomingMessage {
  body?: unknown
}

interface VercelLikeResponse extends ServerResponse {
  status?: (code: number) => VercelLikeResponse
  json?: (payload: unknown) => void
}

interface ChatHistoryItem {
  role: 'user' | 'assistant'
  text: string
}

interface ContextoTelaThami {
  rota_atual: string
  pagina_titulo: string
  primeiro_nome: string | null
  abordagem: string | null
  tem_crp: boolean
  modo_privacidade_ativo: boolean
}

export interface ThamiUsoDiarioInfo {
  dataRef: string
  usadas: number
  limite: number
  restantes: number
  avisoPertoDoLimite: boolean
}

export interface ThamiActionSuggestionLink {
  label: string
  href: string
  kind: 'whatsapp' | 'route'
  previewText?: string
}

export interface ThamiPendingActionView {
  id: string
  tipoAcao: string
  resumoConfirmacao: string
  expiresAt: string
}

export interface ThamiActionLogView {
  id: string
  tipoAcao: string
  resumo: string
  createdAt: string
}

export interface ThamiExecResult {
  status: number
  payload: Record<string, unknown>
}

interface AuthenticatedPsicologo {
  id: string
  auth_user_id: string
  nome: string
  email: string
  crp: string | null
  abordagem: string | null
  chave_pix: string | null
  valor_sessao_padrao: number | null
  duracao_sessao_padrao: number | null
  modalidade_sessao_padrao: string | null
  dias_atendimento: number[] | null
  horario_atendimento_inicio: string | null
  horario_atendimento_fim: string | null
  mensagem_whatsapp_padrao: string | null
  mensagem_cobranca_padrao: string | null
  cobranca_gentil_dias_apos_sessao: number | null
  cobranca_gentil_intervalo_dias: number | null
  thami_limite_diario: number | null
}

const FLASH_MODELS = ['gemini-3.5-flash-lite', 'gemini-3.5-flash'] as const
const MAX_BODY_BYTES = 32 * 1024
const MAX_HISTORY_ITEMS = 12
const TIME_ZONE = 'America/Sao_Paulo'
const DEFAULT_APP_ORIGIN = 'https://www.gimpsique.com.br'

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

function redactAccidentalPii(text: string): string {
  return text
    .replace(/\b\d{3}\.?\d{3}\.?\d{3}-?\d{2}\b/g, '[CPF_OMITIDO]')
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, '[EMAIL_OMITIDO]')
    .replace(/(?:\+?55\s?)?(?:\(?\d{2}\)?\s?)?9?\d{4}-?\d{4}\b/g, '[TELEFONE_OMITIDO]')
}

function normalizeText(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
}

function asCleanString(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return ''
  const clean = redactAccidentalPii(value.trim())
  return clean.length > maxLen ? `${clean.slice(0, maxLen)}...` : clean
}

function formatBrl(value: number): string {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
    minimumFractionDigits: 2,
  }).format(Number.isFinite(value) ? value : 0)
}

function getSaoPauloNowParts(date = new Date()): {
  year: number
  month: number
  day: number
  dateIso: string
  hour: number
  minute: number
  weekday: number
} {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(date)
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value ?? 0)
  const year = get('year')
  const month = get('month')
  const day = get('day')
  const hour = get('hour') === 24 ? 0 : get('hour')
  const minute = get('minute')
  const dateIso = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
  const mid = new Date(`${dateIso}T12:00:00-03:00`)
  return { year, month, day, dateIso, hour, minute, weekday: mid.getUTCDay() }
}

function toSpDateIso(iso: string): string {
  return getSaoPauloNowParts(new Date(iso)).dateIso
}

function formatDateBrFromIso(dateIso: string): string {
  const [y, m, d] = dateIso.split('-')
  if (!y || !m || !d) return dateIso
  return `${d}/${m}/${y}`
}

function formatDateTimeBrFromSp(iso: string): string {
  const p = getSaoPauloNowParts(new Date(iso))
  return `${String(p.day).padStart(2, '0')}/${String(p.month).padStart(2, '0')} às ${String(p.hour).padStart(2, '0')}:${String(p.minute).padStart(2, '0')}`
}

function addDaysToIso(dateIso: string, days: number): string {
  const dt = new Date(`${dateIso}T12:00:00-03:00`)
  dt.setDate(dt.getDate() + days)
  return getSaoPauloNowParts(dt).dateIso
}

function getWeekdayNamePtBr(dateIso: string): string {
  const names = [
    'domingo',
    'segunda-feira',
    'terça-feira',
    'quarta-feira',
    'quinta-feira',
    'sexta-feira',
    'sábado',
  ]
  const dt = new Date(`${dateIso}T12:00:00-03:00`)
  return names[dt.getUTCDay()] ?? ''
}

function cleanPhoneForWa(phone: string | null | undefined): string | null {
  if (!phone) return null
  const digits = phone.replace(/\D/g, '')
  if (digits.length < 10) return null
  return digits.startsWith('55') ? digits : `55${digits}`
}

function buildWaUrl(phone: string | null | undefined, message: string): string | null {
  const waPhone = cleanPhoneForWa(phone)
  if (!waPhone) return null
  return `https://wa.me/${waPhone}?text=${encodeURIComponent(message)}`
}

function resolveAppOrigin(reqOrigin?: string): string {
  if (reqOrigin && /^https:\/\/(www\.)?gimpsique\.com\.br$/i.test(reqOrigin)) {
    return reqOrigin.replace(/\/+$/, '')
  }
  if (reqOrigin && /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(reqOrigin)) {
    return reqOrigin.replace(/\/+$/, '')
  }
  return DEFAULT_APP_ORIGIN
}

function sanitizeContextoTela(raw: unknown): ContextoTelaThami {
  const obj = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {}
  const nomeBruto = asCleanString(obj.primeiro_nome, 40)
  const primeiroNome = nomeBruto ? nomeBruto.split(/\s+/)[0] : null
  return {
    rota_atual: asCleanString(obj.rota_atual, 80) || '/',
    pagina_titulo: asCleanString(obj.pagina_titulo, 80) || 'GimPsique',
    primeiro_nome: primeiroNome,
    abordagem: asCleanString(obj.abordagem, 100) || null,
    tem_crp: Boolean(obj.tem_crp),
    modo_privacidade_ativo: Boolean(obj.modo_privacidade_ativo),
  }
}

function sanitizeHistory(raw: unknown): ChatHistoryItem[] {
  if (!Array.isArray(raw)) return []
  return raw
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
    .map((item): ChatHistoryItem => ({
      role: item.role === 'assistant' ? 'assistant' : 'user',
      text: asCleanString(item.text, 1500),
    }))
    .filter((item) => Boolean(item.text))
    .slice(-MAX_HISTORY_ITEMS)
}

async function resolveAuthenticatedPsicologo(
  authHeader: string | string[] | undefined,
  neonDataApiUrl: string | undefined,
  pool: Pool,
): Promise<AuthenticatedPsicologo | null> {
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
    const rows = (await response.json()) as { id?: string; auth_user_id?: string }[]
    const first = Array.isArray(rows) ? rows[0] : null
    if (!first?.id) return null

    const dbRes = await pool.query<AuthenticatedPsicologo>(
      `SELECT
         id, auth_user_id, nome, email, crp, abordagem, chave_pix,
         valor_sessao_padrao, duracao_sessao_padrao, modalidade_sessao_padrao,
         dias_atendimento, horario_atendimento_inicio, horario_atendimento_fim,
         mensagem_whatsapp_padrao, mensagem_cobranca_padrao,
         cobranca_gentil_dias_apos_sessao, cobranca_gentil_intervalo_dias,
         thami_limite_diario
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

async function getDailyUsageInfo(
  pool: Pool,
  psi: AuthenticatedPsicologo,
): Promise<ThamiUsoDiarioInfo> {
  const now = getSaoPauloNowParts()
  const cfgRes = await pool.query<{ valor_texto: string }>(
    `SELECT valor_texto FROM public.configuracoes_sistema WHERE chave = 'thami_limite_diario_padrao' LIMIT 1`,
  )
  const rawGlobal = cfgRes.rows[0]?.valor_texto?.trim()
  const globalLimit =
    rawGlobal && /^\d+$/.test(rawGlobal) ? Number(rawGlobal) : THAMI_DEFAULT_DAILY_LIMIT

  const limite =
    typeof psi.thami_limite_diario === 'number' && Number.isFinite(psi.thami_limite_diario)
      ? Math.max(0, Math.floor(psi.thami_limite_diario))
      : globalLimit

  const useRes = await pool.query<{ mensagens_usadas: number }>(
    `SELECT mensagens_usadas FROM public.thami_uso_diario WHERE psicologo_id = $1 AND data_ref = $2::date LIMIT 1`,
    [psi.id, now.dateIso],
  )
  const usadas = Number(useRes.rows[0]?.mensagens_usadas ?? 0)
  const restantes = Math.max(0, limite - usadas)
  const threshold = Math.max(2, Math.ceil(limite * 0.2))
  const avisoPertoDoLimite = limite > 0 && restantes > 0 && restantes <= threshold

  return { dataRef: now.dateIso, usadas, limite, restantes, avisoPertoDoLimite }
}

async function incrementThamiUsage(pool: Pool, psicologoId: string): Promise<void> {
  const now = getSaoPauloNowParts()
  await pool.query(
    `INSERT INTO public.thami_uso_diario (psicologo_id, data_ref, mensagens_usadas, ultima_mensagem_em)
     VALUES ($1, $2::date, 1, NOW())
     ON CONFLICT (psicologo_id, data_ref)
     DO UPDATE SET
       mensagens_usadas = public.thami_uso_diario.mensagens_usadas + 1,
       ultima_mensagem_em = NOW()`,
    [psicologoId, now.dateIso],
  )
  await pool.query(
    `INSERT INTO public.thami_uso_mensal (psicologo_id, ano, mes, mensagens_usadas, ultima_mensagem_em)
     VALUES ($1, $2, $3, 1, NOW())
     ON CONFLICT (psicologo_id, ano, mes)
     DO UPDATE SET
       mensagens_usadas = public.thami_uso_mensal.mensagens_usadas + 1,
       ultima_mensagem_em = NOW()`,
    [psicologoId, now.year, now.month],
  )
}

async function getLatestPendingAction(
  pool: Pool,
  psicologoId: string,
): Promise<ThamiPendingActionView | null> {
  await pool.query(
    `UPDATE public.thami_acoes_pendentes
     SET status = 'expirada'
     WHERE psicologo_id = $1 AND status = 'pendente' AND expires_at <= NOW()`,
    [psicologoId],
  )
  const res = await pool.query<{
    id: string
    tipo_acao: string
    resumo_confirmacao: string
    expires_at: string
  }>(
    `SELECT id, tipo_acao, resumo_confirmacao, expires_at
     FROM public.thami_acoes_pendentes
     WHERE psicologo_id = $1 AND status = 'pendente' AND expires_at > NOW()
     ORDER BY created_at DESC
     LIMIT 1`,
    [psicologoId],
  )
  const row = res.rows[0]
  if (!row) return null
  return {
    id: row.id,
    tipoAcao: row.tipo_acao,
    resumoConfirmacao: row.resumo_confirmacao,
    expiresAt: row.expires_at,
  }
}

async function getRecentActionLogs(
  pool: Pool,
  psicologoId: string,
): Promise<ThamiActionLogView[]> {
  const res = await pool.query<{
    id: string
    tipo_acao: string
    resumo: string
    created_at: string
  }>(
    `SELECT id, tipo_acao, resumo, created_at
     FROM public.thami_acoes_log
     WHERE psicologo_id = $1
     ORDER BY created_at DESC
     LIMIT 10`,
    [psicologoId],
  )
  return res.rows.map((r) => ({
    id: r.id,
    tipoAcao: r.tipo_acao,
    resumo: r.resumo,
    createdAt: r.created_at,
  }))
}

async function createPendingAction(
  pool: Pool,
  psicologoId: string,
  tipoAcao: string,
  payload: Record<string, unknown>,
  resumoConfirmacao: string,
): Promise<ThamiPendingActionView> {
  // Cancela pendência anterior para não deixar confirmação ambígua
  await pool.query(
    `UPDATE public.thami_acoes_pendentes
     SET status = 'cancelada'
     WHERE psicologo_id = $1 AND status = 'pendente'`,
    [psicologoId],
  )
  const ins = await pool.query<{ id: string; expires_at: string }>(
    `INSERT INTO public.thami_acoes_pendentes (psicologo_id, tipo_acao, payload, resumo_confirmacao, expires_at)
     VALUES ($1, $2, $3::jsonb, $4, NOW() + INTERVAL '15 minutes')
     RETURNING id, expires_at`,
    [psicologoId, tipoAcao, JSON.stringify(payload), resumoConfirmacao],
  )
  return {
    id: ins.rows[0].id,
    tipoAcao,
    resumoConfirmacao,
    expiresAt: ins.rows[0].expires_at,
  }
}

async function executePendingAction(
  pool: Pool,
  psi: AuthenticatedPsicologo,
  pendingId?: string,
): Promise<{ ok: boolean; reply: string; actionLog?: ThamiActionLogView }> {
  const res = await pool.query<{
    id: string
    tipo_acao: string
    payload: Record<string, unknown>
    resumo_confirmacao: string
  }>(
    pendingId
      ? `SELECT id, tipo_acao, payload, resumo_confirmacao
         FROM public.thami_acoes_pendentes
         WHERE id = $1 AND psicologo_id = $2 AND status = 'pendente' AND expires_at > NOW()
         LIMIT 1`
      : `SELECT id, tipo_acao, payload, resumo_confirmacao
         FROM public.thami_acoes_pendentes
         WHERE psicologo_id = $1 AND status = 'pendente' AND expires_at > NOW()
         ORDER BY created_at DESC
         LIMIT 1`,
    pendingId ? [pendingId, psi.id] : [psi.id],
  )
  const pending = res.rows[0]
  if (!pending) {
    return {
      ok: false,
      reply: 'Não encontrei nenhuma ação pendente para confirmar (ela pode ter expirado). Se quiser, peça novamente!',
    }
  }

  const p = pending.payload ?? {}
  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    let entidadeId: string | null = null
    let logResumo = ''
    let reply = ''

    if (pending.tipo_acao === 'marcar_sessao') {
      const pacienteId = String(p.paciente_id ?? '')
      const pacienteNome = String(p.paciente_nome ?? 'Paciente')
      const dataHoraIso = String(p.data_hora ?? '')
      const duracao = Number(p.duracao_minutos ?? 50)
      const modalidade = p.modalidade === 'presencial' ? 'presencial' : 'online'
      const valor = p.valor !== null && p.valor !== undefined ? Number(p.valor) : null
      const enderecoId = typeof p.consultorio_endereco_id === 'string' ? p.consultorio_endereco_id : null

      // Reconfere dono do paciente
      const pacCheck = await client.query<{ id: string }>(
        `SELECT id FROM public.pacientes WHERE id = $1 AND psicologo_id = $2 LIMIT 1`,
        [pacienteId, psi.id],
      )
      if (pacCheck.rows.length === 0) {
        throw new Error('Paciente não encontrado na sua conta.')
      }

      const ins = await client.query<{ id: string }>(
        `INSERT INTO public.sessoes
           (psicologo_id, paciente_id, data_hora, duracao_minutos, modalidade, status, valor, status_pagamento, consultorio_endereco_id)
         VALUES ($1, $2, $3::timestamptz, $4, $5, 'agendada', $6, $7, $8)
         RETURNING id`,
        [
          psi.id,
          pacienteId,
          dataHoraIso,
          duracao,
          modalidade,
          valor,
          valor === 0 ? 'isento' : 'pendente',
          modalidade === 'presencial' ? enderecoId : null,
        ],
      )
      entidadeId = ins.rows[0].id
      const whenBr = formatDateTimeBrFromSp(dataHoraIso)
      logResumo = `Marcou sessão com ${pacienteNome} para ${whenBr} (${modalidade}).`
      reply = `Pronto! **${logResumo}**\n\nSalvei só o básico — os indicadores emocionais ficam no prontuário a partir do dia da consulta. Esse registro ficou salvo no histórico da Thami.`
    } else if (pending.tipo_acao === 'remarcar_sessao') {
      const sessaoId = String(p.sessao_id ?? '')
      const pacienteNome = String(p.paciente_nome ?? 'Paciente')
      const novaDataHoraIso = String(p.nova_data_hora ?? '')
      const oldDataHoraIso = String(p.data_hora_anterior ?? '')

      const upd = await client.query<{ id: string }>(
        `UPDATE public.sessoes
         SET data_hora = $1::timestamptz,
             status = CASE WHEN status IN ('cancelada','falta','falta_justificada') THEN 'agendada' ELSE status END,
             lembrete_email_enviado_em = NULL,
             lembrete_email_para_data_hora = NULL,
             updated_at = NOW()
         WHERE id = $2 AND psicologo_id = $3
         RETURNING id`,
        [novaDataHoraIso, sessaoId, psi.id],
      )
      if (upd.rows.length === 0) {
        throw new Error('Sessão não encontrada na sua conta.')
      }
      entidadeId = sessaoId
      logResumo = `Remarcou sessão de ${pacienteNome}: de ${formatDateTimeBrFromSp(oldDataHoraIso)} para ${formatDateTimeBrFromSp(novaDataHoraIso)}.`
      reply = `Feito! **${logResumo}**\n\nNenhum registro clínico foi perdido. Quer conferir sua agenda atualizada?`
    } else if (pending.tipo_acao === 'cancelar_sessao') {
      const sessaoId = String(p.sessao_id ?? '')
      const pacienteNome = String(p.paciente_nome ?? 'Paciente')
      const dataHoraIso = String(p.data_hora ?? '')
      const eraPaga = Boolean(p.era_paga)

      const upd = await client.query<{ id: string }>(
        `UPDATE public.sessoes
         SET status = 'cancelada',
             updated_at = NOW()
         WHERE id = $1 AND psicologo_id = $2
         RETURNING id`,
        [sessaoId, psi.id],
      )
      if (upd.rows.length === 0) {
        throw new Error('Sessão não encontrada na sua conta.')
      }
      entidadeId = sessaoId
      logResumo = `Cancelou sessão de ${pacienteNome} de ${formatDateTimeBrFromSp(dataHoraIso)}.`
      reply = eraPaga
        ? `Sessão cancelada! **${logResumo}**\n\nComo essa sessão já estava marcada como paga, não mexi no valor recebido — ajuste estorno ou crédito direto em **Financeiro** se precisar.`
        : `Pronto! **${logResumo}**\n\nEla não entra mais no "A receber". Quer ver se alguém da lista de espera combina com esse horário?`
    } else if (pending.tipo_acao === 'registrar_pagamento') {
      const sessaoId = String(p.sessao_id ?? '')
      const pacienteNome = String(p.paciente_nome ?? 'Paciente')
      const dataHoraIso = String(p.data_hora ?? '')
      const valor = Number(p.valor ?? 0)
      const formaPagamento = String(p.forma_pagamento ?? 'pix')
      const dataPagamento = String(p.data_pagamento ?? getSaoPauloNowParts().dateIso)

      const upd = await client.query<{ id: string }>(
        `UPDATE public.sessoes
         SET status_pagamento = 'pago',
             valor_recebido = COALESCE(valor, $1),
             forma_pagamento = $2,
             data_pagamento = $3::date,
             updated_at = NOW()
         WHERE id = $4 AND psicologo_id = $5
         RETURNING id`,
        [valor, formaPagamento, dataPagamento, sessaoId, psi.id],
      )
      if (upd.rows.length === 0) {
        throw new Error('Sessão não encontrada na sua conta.')
      }
      entidadeId = sessaoId
      logResumo = `Registrou pagamento de ${formatBrl(valor)} de ${pacienteNome} (sessão ${formatDateTimeBrFromSp(dataHoraIso)}, ${formaPagamento}).`
      reply = `Anotado! **${logResumo}**\n\nFicou registrado no histórico da Thami. Para emitir o comprovante em PDF, abra o menu **Financeiro**.`
    } else {
      throw new Error('Tipo de ação não suportado.')
    }

    await client.query(
      `UPDATE public.thami_acoes_pendentes
       SET status = 'confirmada', executada_em = NOW()
       WHERE id = $1 AND psicologo_id = $2`,
      [pending.id, psi.id],
    )
    const logRes = await client.query<{ id: string; created_at: string }>(
      `INSERT INTO public.thami_acoes_log (psicologo_id, tipo_acao, entidade_id, resumo, detalhes)
       VALUES ($1, $2, $3, $4, $5::jsonb)
       RETURNING id, created_at`,
      [psi.id, pending.tipo_acao, entidadeId, logResumo, JSON.stringify(p)],
    )
    await client.query('COMMIT')

    return {
      ok: true,
      reply,
      actionLog: {
        id: logRes.rows[0].id,
        tipoAcao: pending.tipo_acao,
        resumo: logResumo,
        createdAt: logRes.rows[0].created_at,
      },
    }
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {})
    const msg = err instanceof Error ? err.message : 'Erro desconhecido ao gravar no banco.'
    console.error('[GimPsique /api/suporte-thami] Erro ao executar ação:', msg)
    return {
      ok: false,
      reply: `Não consegui concluir essa gravação agora (${msg}). Nada foi alterado no sistema. Quer tentar de novo ou fazer direto na tela?`,
    }
  } finally {
    client.release()
  }
}

async function cancelPendingAction(
  pool: Pool,
  psicologoId: string,
  pendingId?: string,
): Promise<string> {
  await pool.query(
    pendingId
      ? `UPDATE public.thami_acoes_pendentes SET status = 'cancelada' WHERE id = $1 AND psicologo_id = $2 AND status = 'pendente'`
      : `UPDATE public.thami_acoes_pendentes SET status = 'cancelada' WHERE psicologo_id = $1 AND status = 'pendente'`,
    pendingId ? [pendingId, psicologoId] : [psicologoId],
  )
  return 'Sem problema, cancelei essa ação e **nada foi gravado**. Se quiser ajustar algum detalhe ou fazer outra coisa, é só me dizer!'
}

// ============================================================================
// PARSERS SIMPLES (DATA, HORA, PACIENTE, MÊS, VALOR)
// ============================================================================
function extractDateIsoFromMessage(text: string): string | null {
  const norm = normalizeText(text)
  const today = getSaoPauloNowParts()

  if (/\bhoje\b/.test(norm)) return today.dateIso
  if (/\bamanha\b/.test(norm)) return addDaysToIso(today.dateIso, 1)
  if (/\bdepois de amanha\b/.test(norm)) return addDaysToIso(today.dateIso, 2)

  // dd/mm/aaaa ou dd/mm
  const brMatch = norm.match(/\b(\d{1,2})\/(\d{1,2})(?:\/(\d{4}))?\b/)
  if (brMatch) {
    const d = Number(brMatch[1])
    const m = Number(brMatch[2])
    const y = brMatch[3] ? Number(brMatch[3]) : today.year
    if (d >= 1 && d <= 31 && m >= 1 && m <= 12 && y >= 2020 && y <= 2040) {
      let candidate = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`
      if (!brMatch[3] && candidate < today.dateIso) {
        candidate = `${y + 1}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`
      }
      return candidate
    }
  }

  // Dias da semana: "segunda", "terça", "quarta", "quinta", "sexta", "sabado", "domingo"
  const weekdayMap: [RegExp, number][] = [
    [/\bdomingo\b/, 0],
    [/\bsegunda\b/, 1],
    [/\bterca\b/, 2],
    [/\bquarta\b/, 3],
    [/\bquinta\b/, 4],
    [/\bsexta\b/, 5],
    [/\bsabado\b/, 6],
  ]
  for (const [regex, targetDow] of weekdayMap) {
    if (regex.test(norm)) {
      let diff = (targetDow - today.weekday + 7) % 7
      if (diff === 0) diff = 7 // próxima ocorrência
      return addDaysToIso(today.dateIso, diff)
    }
  }

  return null
}

function extractTimeFromMessage(text: string): { hour: number; minute: number; hhmm: string } | null {
  const norm = normalizeText(text)
  const m1 = norm.match(/\b([01]?\d|2[0-3])[:h]([0-5]\d)\b/)
  if (m1) {
    const hour = Number(m1[1])
    const minute = Number(m1[2])
    return { hour, minute, hhmm: `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}` }
  }
  const m2 = norm.match(/\b(?:as|para|pra)\s+([01]?\d|2[0-3])\s*(?:h|hs|horas?)\b/)
  if (m2) {
    const hour = Number(m2[1])
    return { hour, minute: 0, hhmm: `${String(hour).padStart(2, '0')}:00` }
  }
  const m3 = norm.match(/\b([01]?\d|2[0-3])\s*(?:h|hs|horas?)\b/)
  if (m3) {
    const hour = Number(m3[1])
    return { hour, minute: 0, hhmm: `${String(hour).padStart(2, '0')}:00` }
  }
  return null
}

function extractMonthYearFromMessage(text: string): { year: number; month: number; label: string } {
  const norm = normalizeText(text)
  const now = getSaoPauloNowParts()
  const months = [
    ['janeiro', 1],
    ['fevereiro', 2],
    ['marco', 3],
    ['abril', 4],
    ['maio', 5],
    ['junho', 6],
    ['julho', 7],
    ['agosto', 8],
    ['setembro', 9],
    ['outubro', 10],
    ['novembro', 11],
    ['dezembro', 12],
  ] as const
  const monthNamesFull = [
    '',
    'janeiro',
    'fevereiro',
    'março',
    'abril',
    'maio',
    'junho',
    'julho',
    'agosto',
    'setembro',
    'outubro',
    'novembro',
    'dezembro',
  ]

  if (/\bmes passado\b|\bmes anterior\b/.test(norm)) {
    const prevM = now.month === 1 ? 12 : now.month - 1
    const prevY = now.month === 1 ? now.year - 1 : now.year
    return { year: prevY, month: prevM, label: `${monthNamesFull[prevM]}/${prevY}` }
  }

  for (const [name, num] of months) {
    if (new RegExp(`\\b${name}\\b`).test(norm)) {
      const yMatch = norm.match(/\b(202\d)\b/)
      const y = yMatch ? Number(yMatch[1]) : num > now.month ? now.year - 1 : now.year
      return { year: y, month: num, label: `${monthNamesFull[num]}/${y}` }
    }
  }

  const mmYyyy = norm.match(/\b(0?[1-9]|1[0-2])\/(202\d)\b/)
  if (mmYyyy) {
    const m = Number(mmYyyy[1])
    const y = Number(mmYyyy[2])
    return { year: y, month: m, label: `${monthNamesFull[m]}/${y}` }
  }

  return { year: now.year, month: now.month, label: `${monthNamesFull[now.month]}/${now.year}` }
}

function extractPaymentMethod(text: string): string {
  const norm = normalizeText(text)
  if (/cartao\s*de\s*credito|\bcredito\b/.test(norm)) return 'cartao_credito'
  if (/cartao\s*de\s*debito|\bdebito\b/.test(norm)) return 'cartao_debito'
  if (/\bdinheiro\b|\bespecie\b/.test(norm)) return 'dinheiro'
  if (/\btransferencia\b|\bted\b/.test(norm)) return 'transferencia'
  if (/\bconvenio\b/.test(norm)) return 'convenio'
  return 'pix'
}

function extractModalidade(text: string): 'presencial' | 'online' | null {
  const norm = normalizeText(text)
  if (/\bpresencial\b|\bconsultorio\b/.test(norm)) return 'presencial'
  if (/\bonline\b|\bteleconsulta\b|\bvideo\b/.test(norm)) return 'online'
  return null
}

interface PatientSummaryRow {
  id: string
  nome: string
  telefone: string | null
  whatsapp: string | null
  email: string | null
  cpf: string | null
  valor_sessao: number | null
  modalidade_preferida: string | null
  status: string
}

async function findMatchingPatients(
  pool: Pool,
  psicologoId: string,
  message: string,
): Promise<PatientSummaryRow[]> {
  const res = await pool.query<PatientSummaryRow>(
    `SELECT id, nome, telefone, whatsapp, email, cpf, valor_sessao, modalidade_preferida, status
     FROM public.pacientes
     WHERE psicologo_id = $1 AND status <> 'inativo'
     ORDER BY nome ASC`,
    [psicologoId],
  )
  const normMsg = ` ${normalizeText(message).replace(/[^a-z0-9\s]/g, ' ')} `
  const exactFull: PatientSummaryRow[] = []
  const byFirstOrToken: PatientSummaryRow[] = []

  for (const pac of res.rows) {
    const normName = normalizeText(pac.nome)
    if (!normName) continue
    if (normMsg.includes(` ${normName} `)) {
      exactFull.push(pac)
      continue
    }
    const tokens = normName.split(/\s+/).filter((t) => t.length >= 3)
    if (tokens.some((tok) => normMsg.includes(` ${tok} `))) {
      byFirstOrToken.push(pac)
    }
  }

  return exactFull.length > 0 ? exactFull : byFirstOrToken
}

async function checkScheduleConflict(
  pool: Pool,
  psicologoId: string,
  startIso: string,
  duracaoMinutos: number,
  ignoreSessaoId?: string,
): Promise<{ id: string; data_hora: string; paciente_nome: string }[]> {
  const res = await pool.query<{ id: string; data_hora: string; paciente_nome: string }>(
    `SELECT s.id, s.data_hora, p.nome AS paciente_nome
     FROM public.sessoes s
     JOIN public.pacientes p ON p.id = s.paciente_id
     WHERE s.psicologo_id = $1
       AND s.status NOT IN ('cancelada', 'remarcada')
       AND ($4::uuid IS NULL OR s.id <> $4::uuid)
       AND s.data_hora < ($2::timestamptz + make_interval(mins => $3))
       AND (s.data_hora + make_interval(mins => COALESCE(s.duracao_minutos, 50))) > $2::timestamptz
     ORDER BY s.data_hora ASC`,
    [psicologoId, startIso, duracaoMinutos, ignoreSessaoId ?? null],
  )
  return res.rows
}

function findConflictsInRows(
  rows: { id: string; data_hora: string; duracao_minutos: number | null; paciente_nome: string }[],
): string[] {
  const alerts: string[] = []
  for (let i = 0; i < rows.length; i += 1) {
    for (let j = i + 1; j < rows.length; j += 1) {
      const a = rows[i]
      const b = rows[j]
      const aStart = new Date(a.data_hora).getTime()
      const aEnd = aStart + (a.duracao_minutos ?? 50) * 60_000
      const bStart = new Date(b.data_hora).getTime()
      const bEnd = bStart + (b.duracao_minutos ?? 50) * 60_000
      if (aStart < bEnd && bStart < aEnd) {
        alerts.push(
          `Conflito em ${formatDateTimeBrFromSp(a.data_hora)}: **${a.paciente_nome}** e **${b.paciente_nome}** estão sobrepostos.`,
        )
      }
    }
  }
  return alerts
}

// ============================================================================
// HANDLERS DETERMINÍSTICOS (ZERO VAZAMENTO PARA A IA, 100% SQL POR DONO)
// ============================================================================
async function handleResumoAgenda(
  pool: Pool,
  psi: AuthenticatedPsicologo,
  mode: 'hoje' | 'semana',
): Promise<string> {
  const today = getSaoPauloNowParts()
  const endDateIso = mode === 'hoje' ? today.dateIso : addDaysToIso(today.dateIso, 6)
  const startTs = `${today.dateIso}T00:00:00-03:00`
  const endTs = `${endDateIso}T23:59:59-03:00`

  const res = await pool.query<{
    id: string
    data_hora: string
    duracao_minutos: number | null
    modalidade: string | null
    status: string
    confirmacao_paciente_status: string | null
    paciente_nome: string
  }>(
    `SELECT s.id, s.data_hora, s.duracao_minutos, s.modalidade, s.status,
            s.confirmacao_paciente_status, p.nome AS paciente_nome
     FROM public.sessoes s
     JOIN public.pacientes p ON p.id = s.paciente_id
     WHERE s.psicologo_id = $1
       AND s.data_hora >= $2::timestamptz
       AND s.data_hora <= $3::timestamptz
     ORDER BY s.data_hora ASC`,
    [psi.id, startTs, endTs],
  )

  const rows = res.rows
  const ativas = rows.filter((r) => !['cancelada', 'remarcada'].includes(r.status))
  const confirmadas = ativas.filter(
    (r) => r.confirmacao_paciente_status === 'confirmada' || r.status === 'confirmada',
  )
  const pediuRemarcar = ativas.filter(
    (r) => r.confirmacao_paciente_status === 'remarcacao_solicitada',
  )
  const semResposta = ativas.filter(
    (r) =>
      ['agendada', 'aguardando_confirmacao'].includes(r.status) &&
      !r.confirmacao_paciente_status,
  )
  const conflitos = findConflictsInRows(ativas)

  const titulo =
    mode === 'hoje'
      ? `Resumo da sua agenda de hoje (${formatDateBrFromIso(today.dateIso)}):`
      : `Resumo da sua agenda da semana (${formatDateBrFromIso(today.dateIso)} a ${formatDateBrFromIso(endDateIso)}):`

  if (rows.length === 0) {
    return `**${titulo}**\n\nVocê não tem sessões marcadas nesse período.\n\nQuer que eu mostre seus horários livres ou marque uma consulta?`
  }

  const lines: string[] = [
    `**${titulo}**`,
    `- Total de sessões ativas: **${ativas.length}** (confirmadas: **${confirmadas.length}**, sem resposta ainda: **${semResposta.length}**${pediuRemarcar.length > 0 ? `, pediram remarcação: **${pediuRemarcar.length}**` : ''}).`,
  ]

  if (conflitos.length > 0) {
    lines.push('', '⚠️ **Atenção — conflito de horário:**')
    conflitos.slice(0, 3).forEach((c) => lines.push(`- ${c}`))
  }

  lines.push('')
  const preview = ativas.slice(0, 8)
  for (const s of preview) {
    const tag =
      s.confirmacao_paciente_status === 'remarcacao_solicitada'
        ? ' • pediu remarcação'
        : s.confirmacao_paciente_status === 'confirmada' || s.status === 'confirmada'
          ? ' • confirmada'
          : s.status === 'realizada'
            ? ' • realizada'
            : s.status === 'aguardando_confirmacao'
              ? ' • aguardando confirmação'
              : ' • sem resposta'
    lines.push(`- ${formatDateTimeBrFromSp(s.data_hora)} — **${s.paciente_nome}** (${s.modalidade || 'online'})${tag}`)
  }
  if (ativas.length > preview.length) {
    lines.push(`- ... e mais ${ativas.length - preview.length} sessão(ões) em **Agenda**.`)
  }

  lines.push('', 'Quer que eu prepare lembrete de WhatsApp para alguém ou mostre horários livres?')
  return lines.join('\n')
}

async function handleResumoFinanceiro(
  pool: Pool,
  psi: AuthenticatedPsicologo,
  message: string,
): Promise<string> {
  const { year, month, label } = extractMonthYearFromMessage(message)
  const monthStr = String(month).padStart(2, '0')
  const lastDay = new Date(year, month, 0).getDate()
  const startIso = `${year}-${monthStr}-01`
  const endIso = `${year}-${monthStr}-${String(lastDay).padStart(2, '0')}`
  const todayIso = getSaoPauloNowParts().dateIso

  const [sesRes, txRes, cadRes] = await Promise.all([
    pool.query<{
      id: string
      data_hora: string
      status: string
      status_pagamento: string | null
      cobrar_falta: boolean | null
      valor: number | null
      valor_recebido: number | null
      data_pagamento: string | null
      ultima_cobranca_em: string | null
      paciente_nome: string
    }>(
      `SELECT s.id, s.data_hora, s.status, s.status_pagamento, s.cobrar_falta,
              s.valor, s.valor_recebido, s.data_pagamento, s.ultima_cobranca_em,
              p.nome AS paciente_nome
       FROM public.sessoes s
       JOIN public.pacientes p ON p.id = s.paciente_id
       WHERE s.psicologo_id = $1
         AND (
           (s.data_hora >= $2::timestamptz AND s.data_hora <= $3::timestamptz)
           OR (s.data_pagamento >= $4::date AND s.data_pagamento <= $5::date)
         )
       ORDER BY s.data_hora ASC`,
      [psi.id, `${startIso}T00:00:00-03:00`, `${endIso}T23:59:59-03:00`, startIso, endIso],
    ),
    pool.query<{ tipo: string; status: string; valor: number; data_vencimento: string }>(
      `SELECT tipo, status, valor, data_vencimento
       FROM public.transacoes_financeiras
       WHERE psicologo_id = $1
         AND data_vencimento >= $2::date
         AND data_vencimento <= $3::date`,
      [psi.id, startIso, endIso],
    ),
    pool.query<{ sem_cpf: number }>(
      `SELECT count(*)::int AS sem_cpf
       FROM public.pacientes
       WHERE psicologo_id = $1 AND status = 'ativo' AND (cpf IS NULL OR btrim(cpf) = '')`,
      [psi.id],
    ),
  ])

  let recebido = 0
  let pendenteRealizado = 0
  let previsaoFutura = 0
  let semCobrancaEnviada = 0
  const devedores = new Map<string, number>()

  for (const s of sesRes.rows) {
    const val = Number(s.valor ?? 0)
    const pago = s.status_pagamento === 'pago'
    const isento = s.status_pagamento === 'isento' || val === 0
    const sesDateIso = toSpDateIso(s.data_hora)
    const inPeriod = sesDateIso >= startIso && sesDateIso <= endIso
    const paidInPeriod =
      s.data_pagamento && String(s.data_pagamento).slice(0, 10) >= startIso && String(s.data_pagamento).slice(0, 10) <= endIso

    if (pago && (paidInPeriod || (!s.data_pagamento && inPeriod))) {
      recebido += Number(s.valor_recebido ?? val)
      continue
    }

    if (!inPeriod || isento) continue
    if (s.status === 'cancelada') continue
    if ((s.status === 'falta' || s.status === 'falta_justificada') && !s.cobrar_falta) continue

    const isDoneOrCharged = s.status === 'realizada' || Boolean(s.cobrar_falta) || sesDateIso <= todayIso
    if (isDoneOrCharged) {
      pendenteRealizado += val
      devedores.set(s.paciente_nome, (devedores.get(s.paciente_nome) ?? 0) + val)
      if (!s.ultima_cobranca_em) semCobrancaEnviada += 1
    } else {
      previsaoFutura += val
    }
  }

  let despesas = 0
  for (const t of txRes.rows) {
    if (t.status === 'cancelado') continue
    const val = Number(t.valor ?? 0)
    if (t.tipo === 'receita' && t.status === 'pago') recebido += val
    if (t.tipo === 'despesa' && t.status === 'pago') despesas += val
  }

  const lines: string[] = [
    `**Resumo financeiro de ${label} (números conferidos):**`,
    `- **Entrou (recebido):** ${formatBrl(recebido)}`,
    `- **Falta receber (sessões realizadas/cobradas):** ${formatBrl(pendenteRealizado)}`,
    `- **Previsão de sessões futuras:** ${formatBrl(previsaoFutura)}`,
  ]
  if (despesas > 0) {
    lines.push(`- **Despesas pagas no período:** ${formatBrl(despesas)}`)
  }

  if (devedores.size > 0) {
    const ordered = [...devedores.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6)
    lines.push('', '**Quem está com pagamento pendente:**')
    for (const [nome, total] of ordered) {
      lines.push(`- ${nome}: **${formatBrl(total)}**`)
    }
  } else {
    lines.push('', 'Nenhum paciente está com pagamento pendente de sessão realizada nesse período.')
  }

  const avisos: string[] = []
  if (semCobrancaEnviada > 0) {
    avisos.push(
      `${semCobrancaEnviada} sessão(ões) pendente(s) ainda estão sem cobrança enviada.`,
    )
  }
  const semCpf = cadRes.rows[0]?.sem_cpf ?? 0
  if (semCpf > 0) {
    avisos.push(
      `${semCpf} paciente(s) ativo(s) estão sem CPF cadastrado (precisa de CPF para o Receita Saúde).`,
    )
  }
  if (avisos.length > 0) {
    lines.push('', '⚠️ **Avisos úteis:**')
    avisos.forEach((a) => lines.push(`- ${a}`))
  }

  lines.push('', 'Quer que eu prepare uma cobrança gentil ou registre algum pagamento recebido?')
  return lines.join('\n')
}

async function handleHorariosLivres(
  pool: Pool,
  psi: AuthenticatedPsicologo,
  message: string,
): Promise<string> {
  const today = getSaoPauloNowParts()
  const targetDateIso = extractDateIsoFromMessage(message) ?? today.dateIso
  const dt = new Date(`${targetDateIso}T12:00:00-03:00`)
  const dow = dt.getUTCDay()
  const diasAtend = Array.isArray(psi.dias_atendimento) && psi.dias_atendimento.length > 0
    ? psi.dias_atendimento
    : [1, 2, 3, 4, 5]

  if (!diasAtend.includes(dow)) {
    return `No seu expediente configurado, **${getWeekdayNamePtBr(targetDateIso)} (${formatDateBrFromIso(targetDateIso)})** não está marcado como dia de atendimento.\n\nQuer consultar outro dia ou ajustar seus horários em **Configurações > Agenda**?`
  }

  const iniStr = psi.horario_atendimento_inicio || '08:00'
  const fimStr = psi.horario_atendimento_fim || '18:00'
  const [ih, im] = iniStr.split(':').map((n) => Number(n) || 0)
  const [fh, fm] = fimStr.split(':').map((n) => Number(n) || 0)
  const startMins = ih * 60 + im
  const endMins = fh * 60 + fm
  const dur = Math.max(20, Math.min(240, Number(psi.duracao_sessao_padrao ?? 50)))

  const sesRes = await pool.query<{ data_hora: string; duracao_minutos: number | null }>(
    `SELECT data_hora, duracao_minutos
     FROM public.sessoes
     WHERE psicologo_id = $1
       AND status NOT IN ('cancelada', 'remarcada')
       AND data_hora >= $2::timestamptz
       AND data_hora <= $3::timestamptz`,
    [psi.id, `${targetDateIso}T00:00:00-03:00`, `${targetDateIso}T23:59:59-03:00`],
  )

  const occupied = sesRes.rows.map((r) => {
    const p = getSaoPauloNowParts(new Date(r.data_hora))
    const s = p.hour * 60 + p.minute
    return [s, s + (r.duracao_minutos ?? dur)] as const
  })

  const livres: string[] = []
  const nowMins = targetDateIso === today.dateIso ? today.hour * 60 + today.minute : -1
  for (let m = startMins; m + dur <= endMins; m += 60) {
    if (m <= nowMins) continue
    const slotEnd = m + dur
    const busy = occupied.some(([os, oe]) => m < oe && slotEnd > os)
    if (!busy) {
      livres.push(`${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`)
    }
  }

  if (livres.length === 0) {
    return `Não há horários livres em **${getWeekdayNamePtBr(targetDateIso)} (${formatDateBrFromIso(targetDateIso)})** dentro do seu expediente (${iniStr} às ${fimStr}).\n\nQuer que eu olhe o dia seguinte?`
  }

  return `**Horários livres em ${getWeekdayNamePtBr(targetDateIso)} (${formatDateBrFromIso(targetDateIso)}):**\n${livres.map((h) => `- ${h}`).join('\n')}\n\nQuer que eu marque uma consulta em algum desses horários?`
}

async function handleListaEspera(
  pool: Pool,
  psi: AuthenticatedPsicologo,
): Promise<{ reply: string; links: ThamiActionSuggestionLink[] }> {
  const res = await pool.query<{
    id: string
    nome: string
    telefone: string | null
    preferencia_texto: string | null
    periodos_preferidos: string[] | null
    created_at: string
  }>(
    `SELECT id, nome, telefone, preferencia_texto, periodos_preferidos, created_at
     FROM public.lista_espera
     WHERE psicologo_id = $1 AND status = 'aguardando'
     ORDER BY ordem ASC, created_at ASC
     LIMIT 12`,
    [psi.id],
  )

  if (res.rows.length === 0) {
    return {
      reply:
        'Sua **lista de espera** está vazia no momento.\n\nVocê pode adicionar interessados (só nome, telefone e turno preferido) direto no menu **Agenda**.',
      links: [{ label: 'Abrir Agenda', href: '/agenda', kind: 'route' }],
    }
  }

  const nowMs = Date.now()
  const lines = [`**Lista de espera (${res.rows.length} pessoa(s) aguardando):**`]
  const links: ThamiActionSuggestionLink[] = []
  for (const row of res.rows) {
    const days = Math.max(0, Math.floor((nowMs - new Date(row.created_at).getTime()) / 86_400_000))
    const pref = row.preferencia_texto || (row.periodos_preferidos?.join(', ') || 'horário flexível')
    lines.push(`- **${row.nome}** — espera há ${days} dia(s) (${pref})`)
  }
  lines.push('', 'Quer que eu prepare uma mensagem de WhatsApp ou mostre horários livres para oferecer?')
  return { reply: lines.join('\n'), links }
}

async function handleConsultarPaciente(
  pool: Pool,
  psi: AuthenticatedPsicologo,
  message: string,
): Promise<string> {
  const matches = await findMatchingPatients(pool, psi.id, message)
  if (matches.length === 0) {
    return 'Não encontrei esse paciente na sua conta. Qual é o nome (ou primeiro nome) do paciente que você quer consultar?'
  }
  if (matches.length > 1) {
    return `Encontrei mais de um paciente parecido:\n${matches.slice(0, 6).map((p) => `- **${p.nome}**`).join('\n')}\n\nQual deles você quer consultar?`
  }

  const pac = matches[0]
  const sesRes = await pool.query<{
    data_hora: string
    status: string
    status_pagamento: string | null
    valor: number | null
    modalidade: string | null
  }>(
    `SELECT data_hora, status, status_pagamento, valor, modalidade
     FROM public.sessoes
     WHERE psicologo_id = $1 AND paciente_id = $2
     ORDER BY data_hora DESC
     LIMIT 8`,
    [psi.id, pac.id],
  )

  const pendingVal = sesRes.rows
    .filter((s) => s.status === 'realizada' && s.status_pagamento === 'pendente')
    .reduce((acc, s) => acc + Number(s.valor ?? 0), 0)

  const lines = [
    `**${pac.nome}** (${pac.status})`,
    `- Sessões recentes listadas: **${sesRes.rows.length}**`,
    `- Pendente em sessões realizadas: **${formatBrl(pendingVal)}**`,
  ]
  if (!pac.cpf) {
    lines.push('- ⚠️ Sem CPF cadastrado (necessário para Receita Saúde).')
  }
  if (sesRes.rows.length > 0) {
    lines.push('', '**Últimas / próximas sessões:**')
    sesRes.rows.slice(0, 5).forEach((s) => {
      lines.push(
        `- ${formatDateTimeBrFromSp(s.data_hora)} — ${s.status} (${s.status_pagamento || 'pendente'})`,
      )
    })
  }
  lines.push('', 'Quer remarcar alguma sessão, registrar pagamento ou preparar um lembrete?')
  return lines.join('\n')
}

async function handlePrepararCobranca(
  pool: Pool,
  psi: AuthenticatedPsicologo,
  message: string,
): Promise<{ reply: string; links: ThamiActionSuggestionLink[] }> {
  const matches = await findMatchingPatients(pool, psi.id, message)
  const filterPatientId = matches.length === 1 ? matches[0].id : null

  const res = await pool.query<{
    id: string
    data_hora: string
    valor: number | null
    paciente_nome: string
    whatsapp: string | null
    telefone: string | null
  }>(
    `SELECT s.id, s.data_hora, s.valor, p.nome AS paciente_nome, p.whatsapp, p.telefone
     FROM public.sessoes s
     JOIN public.pacientes p ON p.id = s.paciente_id
     WHERE s.psicologo_id = $1
       AND ($2::uuid IS NULL OR s.paciente_id = $2::uuid)
       AND (s.status = 'realizada' OR s.cobrar_falta = true)
       AND s.status_pagamento = 'pendente'
       AND COALESCE(s.valor, 0) > 0
     ORDER BY s.data_hora ASC
     LIMIT 1`,
    [psi.id, filterPatientId],
  )
  const row = res.rows[0]
  if (!row) {
    return {
      reply:
        'Não encontrei nenhuma sessão realizada com pagamento pendente para preparar cobrança agora. Está tudo em dia!',
      links: [],
    }
  }

  const dataBr = formatDateBrFromIso(toSpDateIso(row.data_hora))
  const valorFmt = Number(row.valor ?? 0).toFixed(2).replace('.', ',')
  const pix = psi.chave_pix?.trim() || '[cadastre sua Chave Pix em Configurações]'
  const template =
    psi.mensagem_cobranca_padrao?.trim() ||
    'Olá, {nome}! Passando para lembrar do pagamento da sessão do dia {data}, no valor de R$ {valor}. Pode ser por Pix: {chave_pix}. Qualquer dúvida, me chama por aqui. Obrigado(a)!'
  const texto = template
    .replace(/\{nome\}/gi, row.paciente_nome.split(/\s+/)[0] || row.paciente_nome)
    .replace(/\{data\}/gi, dataBr)
    .replace(/\{valor\}/gi, valorFmt)
    .replace(/\{chave_pix\}/gi, pix)

  const waUrl = buildWaUrl(row.whatsapp || row.telefone, texto)
  const links: ThamiActionSuggestionLink[] = waUrl
    ? [
        {
          label: `Enviar no WhatsApp (${row.paciente_nome.split(/\s+/)[0]})`,
          href: waUrl,
          kind: 'whatsapp',
          previewText: texto,
        },
      ]
    : [{ label: 'Abrir Financeiro', href: '/financeiro', kind: 'route' }]

  return {
    reply: `Preparei a mensagem de **cobrança gentil** para **${row.paciente_nome}** (referente a ${dataBr}, ${formatBrl(Number(row.valor ?? 0))}).\n\n> ${texto}\n\n${waUrl ? 'Toque no botão abaixo para abrir seu WhatsApp — **eu nunca envio nada sozinha**, você só confere e aperta enviar.' : 'Esse paciente ainda não tem telefone cadastrado, então deixei o texto pronto para copiar.'}`,
    links,
  }
}

async function handlePrepararLembrete(
  pool: Pool,
  psi: AuthenticatedPsicologo,
  message: string,
  appOrigin: string,
): Promise<{ reply: string; links: ThamiActionSuggestionLink[] }> {
  const matches = await findMatchingPatients(pool, psi.id, message)
  const filterPatientId = matches.length === 1 ? matches[0].id : null

  const res = await pool.query<{
    id: string
    data_hora: string
    confirmacao_token: string | null
    paciente_nome: string
    whatsapp: string | null
    telefone: string | null
  }>(
    `SELECT s.id, s.data_hora, s.confirmacao_token, p.nome AS paciente_nome, p.whatsapp, p.telefone
     FROM public.sessoes s
     JOIN public.pacientes p ON p.id = s.paciente_id
     WHERE s.psicologo_id = $1
       AND ($2::uuid IS NULL OR s.paciente_id = $2::uuid)
       AND s.status IN ('agendada', 'confirmada', 'aguardando_confirmacao')
       AND s.data_hora >= NOW() - INTERVAL '2 hours'
     ORDER BY s.data_hora ASC
     LIMIT 1`,
    [psi.id, filterPatientId],
  )
  const row = res.rows[0]
  if (!row) {
    return {
      reply: 'Não encontrei nenhuma sessão futura agendada para preparar lembrete agora.',
      links: [],
    }
  }

  let token = row.confirmacao_token
  if (!token) {
    token = randomBytes(20).toString('hex')
    await pool.query(
      `UPDATE public.sessoes SET confirmacao_token = $1 WHERE id = $2 AND psicologo_id = $3`,
      [token, row.id, psi.id],
    )
  }

  const sp = getSaoPauloNowParts(new Date(row.data_hora))
  const dataBr = `${String(sp.day).padStart(2, '0')}/${String(sp.month).padStart(2, '0')}/${sp.year}`
  const horaBr = `${String(sp.hour).padStart(2, '0')}:${String(sp.minute).padStart(2, '0')}`
  const confirmUrl = `${appOrigin}/confirmar/${token}`
  const firstName = row.paciente_nome.split(/\s+/)[0] || row.paciente_nome
  const template =
    psi.mensagem_whatsapp_padrao?.trim() ||
    'Olá, {nome}! Passando para lembrar da nossa sessão no dia {data}, às {hora}. Qualquer imprevisto, me avise por aqui.'
  const textoBase = template
    .replace(/\{nome\}/gi, firstName)
    .replace(/\{data\}/gi, dataBr)
    .replace(/\{hora\}/gi, horaBr)
  const texto = `${textoBase}\n\nPara confirmar presença em 1 clique: ${confirmUrl}`

  const waUrl = buildWaUrl(row.whatsapp || row.telefone, texto)
  return {
    reply: `Preparei o lembrete para **${row.paciente_nome}** (sessão em ${dataBr} às ${horaBr}):\n\n> ${texto}\n\n${waUrl ? 'Toque no botão abaixo para conferir e enviar no seu WhatsApp (**não envio sozinha**).' : 'Esse paciente não tem telefone cadastrado; copie o texto acima.'}`,
    links: waUrl
      ? [
          {
            label: `Lembrar no WhatsApp (${firstName})`,
            href: waUrl,
            kind: 'whatsapp',
            previewText: texto,
          },
        ]
      : [],
  }
}

async function handlePlanMarcarSessao(
  pool: Pool,
  psi: AuthenticatedPsicologo,
  message: string,
  historico: ChatHistoryItem[],
): Promise<{ reply: string; pendingAction?: ThamiPendingActionView }> {
  const combined = [...historico.slice(-4).filter((m) => m.role === 'user').map((m) => m.text), message].join(' | ')
  const matches = await findMatchingPatients(pool, psi.id, message)
  const pacList =
    matches.length > 0 ? matches : await findMatchingPatients(pool, psi.id, combined)

  if (pacList.length === 0) {
    return {
      reply: 'Claro! Para marcar a sessão (só o básico, sem indicador emocional), **qual é o nome do paciente**?',
    }
  }
  if (pacList.length > 1) {
    return {
      reply: `Encontrei mais de um paciente parecido:\n${pacList.slice(0, 5).map((p) => `- **${p.nome}**`).join('\n')}\n\nCom qual deles você quer marcar?`,
    }
  }
  const pac = pacList[0]

  const dateIso = extractDateIsoFromMessage(message) ?? extractDateIsoFromMessage(combined)
  if (!dateIso) {
    return {
      reply: `Certo, sessão com **${pac.nome}**. Para **qual dia** quer marcar? (Ex.: amanhã, sexta ou 28/12)`,
    }
  }

  const time = extractTimeFromMessage(message) ?? extractTimeFromMessage(combined)
  if (!time) {
    return {
      reply: `Anotado: **${pac.nome}** em **${formatDateBrFromIso(dateIso)}**. Qual **horário**? (Ex.: 14:00)`,
    }
  }

  const dataHoraIso = `${dateIso}T${time.hhmm}:00-03:00`
  const duracao = Number(psi.duracao_sessao_padrao ?? 50)
  const conflicts = await checkScheduleConflict(pool, psi.id, dataHoraIso, duracao)
  if (conflicts.length > 0) {
    const names = conflicts.map((c) => `${c.paciente_nome} (${formatDateTimeBrFromSp(c.data_hora)})`).join(', ')
    return {
      reply: `⚠️ **Conflito de horário:** você já tem sessão marcada nesse horário com **${names}**.\n\nQual outro horário você prefere para **${pac.nome}**?`,
    }
  }

  const modalidade =
    extractModalidade(message) ??
    extractModalidade(combined) ??
    (pac.modalidade_preferida === 'presencial' || psi.modalidade_sessao_padrao === 'presencial'
      ? 'presencial'
      : 'online')
  const valor = pac.valor_sessao ?? psi.valor_sessao_padrao ?? null

  const resumo = `Marcar sessão com ${pac.nome} em ${formatDateBrFromIso(dateIso)} (${getWeekdayNamePtBr(dateIso)}) às ${time.hhmm}, ${modalidade}, ${valor !== null ? formatBrl(Number(valor)) : 'sem valor definido'}.`
  const pending = await createPendingAction(
    pool,
    psi.id,
    'marcar_sessao',
    {
      paciente_id: pac.id,
      paciente_nome: pac.nome,
      data_hora: dataHoraIso,
      duracao_minutos: duracao,
      modalidade,
      valor,
    },
    resumo,
  )

  return {
    reply: `Confere antes de eu gravar:\n- **Paciente:** ${pac.nome}\n- **Data e hora:** ${formatDateBrFromIso(dateIso)} (${getWeekdayNamePtBr(dateIso)}) às ${time.hhmm}\n- **Modalidade:** ${modalidade} (${duracao} min)\n- **Valor:** ${valor !== null ? formatBrl(Number(valor)) : 'não definido'}\n\nPosso confirmar e marcar? Responda **sim** ou toque no botão abaixo.`,
    pendingAction: pending,
  }
}

async function handlePlanRemarcarSessao(
  pool: Pool,
  psi: AuthenticatedPsicologo,
  message: string,
  historico: ChatHistoryItem[],
): Promise<{ reply: string; pendingAction?: ThamiPendingActionView }> {
  const combined = [...historico.slice(-4).filter((m) => m.role === 'user').map((m) => m.text), message].join(' | ')
  const matches = await findMatchingPatients(pool, psi.id, message)
  const pacList =
    matches.length > 0 ? matches : await findMatchingPatients(pool, psi.id, combined)

  if (pacList.length !== 1) {
    return {
      reply:
        pacList.length === 0
          ? 'Para remarcar, **qual é o nome do paciente**?'
          : `Qual destes pacientes você quer remarcar?\n${pacList.slice(0, 5).map((p) => `- **${p.nome}**`).join('\n')}`,
    }
  }
  const pac = pacList[0]

  const sesRes = await pool.query<{ id: string; data_hora: string; duracao_minutos: number | null }>(
    `SELECT id, data_hora, duracao_minutos
     FROM public.sessoes
     WHERE psicologo_id = $1 AND paciente_id = $2
       AND status IN ('agendada', 'confirmada', 'aguardando_confirmacao')
     ORDER BY CASE WHEN data_hora >= NOW() - INTERVAL '2 hours' THEN 0 ELSE 1 END, data_hora ASC
     LIMIT 1`,
    [psi.id, pac.id],
  )
  const ses = sesRes.rows[0]
  if (!ses) {
    return {
      reply: `Não encontrei sessão futura aberta para **${pac.nome}** remarcar. Quer marcar uma nova sessão?`,
    }
  }

  const newDate = extractDateIsoFromMessage(message)
  if (!newDate) {
    return {
      reply: `Encontrei a sessão de **${pac.nome}** em **${formatDateTimeBrFromSp(ses.data_hora)}**. Para **qual nova data** quer remarcar?`,
    }
  }
  const newTime = extractTimeFromMessage(message)
  if (!newTime) {
    return {
      reply: `Qual **novo horário** para **${pac.nome}** em **${formatDateBrFromIso(newDate)}**?`,
    }
  }

  const novaDataHoraIso = `${newDate}T${newTime.hhmm}:00-03:00`
  const dur = ses.duracao_minutos ?? 50
  const conflicts = await checkScheduleConflict(pool, psi.id, novaDataHoraIso, dur, ses.id)
  if (conflicts.length > 0) {
    return {
      reply: `⚠️ **Conflito de horário:** já existe sessão marcada com **${conflicts[0].paciente_nome}** em ${formatDateTimeBrFromSp(conflicts[0].data_hora)}. Escolha outro horário!`,
    }
  }

  const resumo = `Remarcar sessão de ${pac.nome} de ${formatDateTimeBrFromSp(ses.data_hora)} para ${formatDateBrFromIso(newDate)} às ${newTime.hhmm}.`
  const pending = await createPendingAction(
    pool,
    psi.id,
    'remarcar_sessao',
    {
      sessao_id: ses.id,
      paciente_nome: pac.nome,
      data_hora_anterior: ses.data_hora,
      nova_data_hora: novaDataHoraIso,
    },
    resumo,
  )

  return {
    reply: `Confere antes de eu remarcar:\n- **Paciente:** ${pac.nome}\n- **De:** ${formatDateTimeBrFromSp(ses.data_hora)}\n- **Para:** ${formatDateBrFromIso(newDate)} às ${newTime.hhmm}\n\nPosso confirmar? Responda **sim** ou toque no botão abaixo.`,
    pendingAction: pending,
  }
}

async function handlePlanCancelarSessao(
  pool: Pool,
  psi: AuthenticatedPsicologo,
  message: string,
): Promise<{ reply: string; pendingAction?: ThamiPendingActionView }> {
  const matches = await findMatchingPatients(pool, psi.id, message)
  if (matches.length !== 1) {
    return {
      reply:
        matches.length === 0
          ? 'Para cancelar uma sessão (nunca apago histórico nem prontuário), **qual é o nome do paciente**?'
          : `Qual destes pacientes você quer cancelar a sessão?\n${matches.slice(0, 5).map((p) => `- **${p.nome}**`).join('\n')}`,
    }
  }
  const pac = matches[0]

  const requestedDate = extractDateIsoFromMessage(message)
  const requestedTime = extractTimeFromMessage(message)

  const sesRes = await pool.query<{ id: string; data_hora: string; status_pagamento: string | null }>(
    `SELECT id, data_hora, status_pagamento
     FROM public.sessoes
     WHERE psicologo_id = $1 AND paciente_id = $2
       AND status IN ('agendada', 'confirmada', 'aguardando_confirmacao')
     ORDER BY CASE WHEN data_hora >= NOW() - INTERVAL '2 hours' THEN 0 ELSE 1 END, data_hora ASC
     LIMIT 20`,
    [psi.id, pac.id],
  )
  let candidates = sesRes.rows
  if (requestedDate) {
    candidates = candidates.filter((r) => toSpDateIso(r.data_hora) === requestedDate)
  }
  if (requestedTime) {
    candidates = candidates.filter((r) => {
      const p = getSaoPauloNowParts(new Date(r.data_hora))
      const hhmm = `${String(p.hour).padStart(2, '0')}:${String(p.minute).padStart(2, '0')}`
      return hhmm === requestedTime.hhmm
    })
  }
  if (candidates.length === 0) {
    const detalheData = requestedDate
      ? ` em **${formatDateBrFromIso(requestedDate)}${requestedTime ? ` às ${requestedTime.hhmm}` : ''}**`
      : ''
    return {
      reply: `Não encontrei sessão agendada para **${pac.nome}**${detalheData}.`,
    }
  }
  if (candidates.length > 1) {
    const listLines = candidates.slice(0, 5).map((c) => {
      const pagaTag = c.status_pagamento === 'pago' ? ' (já paga)' : ''
      return `- **${formatDateTimeBrFromSp(c.data_hora)}**${pagaTag}`
    })
    return {
      reply: `Encontrei **${candidates.length} sessões ativas** para **${pac.nome}**. Para não cancelar a errada, qual data e horário você quer cancelar?\n${listLines.join('\n')}${candidates.length > 5 ? `\n- ... e mais ${candidates.length - 5} sessão(ões) na **Agenda**.` : ''}`,
    }
  }
  const ses = candidates[0]

  const eraPaga = ses.status_pagamento === 'pago'
  const resumo = `Cancelar sessão de ${pac.nome} de ${formatDateTimeBrFromSp(ses.data_hora)}.`
  const pending = await createPendingAction(
    pool,
    psi.id,
    'cancelar_sessao',
    {
      sessao_id: ses.id,
      paciente_nome: pac.nome,
      data_hora: ses.data_hora,
      era_paga: eraPaga,
    },
    resumo,
  )

  return {
    reply: `Confere antes de cancelar:\n- **Paciente:** ${pac.nome}\n- **Sessão:** ${formatDateTimeBrFromSp(ses.data_hora)}${eraPaga ? '\n- ⚠️ **Aviso:** esta sessão já está paga — o valor recebido não será apagado.' : ''}\n\nPosso confirmar o cancelamento? Responda **sim** ou toque no botão abaixo.`,
    pendingAction: pending,
  }
}

async function handlePlanRegistrarPagamento(
  pool: Pool,
  psi: AuthenticatedPsicologo,
  message: string,
): Promise<{ reply: string; pendingAction?: ThamiPendingActionView }> {
  const matches = await findMatchingPatients(pool, psi.id, message)
  if (matches.length !== 1) {
    return {
      reply:
        matches.length === 0
          ? 'Para registrar um pagamento recebido, **qual é o nome do paciente**?'
          : `De qual destes pacientes você quer registrar o pagamento?\n${matches.slice(0, 5).map((p) => `- **${p.nome}**`).join('\n')}`,
    }
  }
  const pac = matches[0]

  const sesRes = await pool.query<{
    id: string
    data_hora: string
    valor: number | null
    status: string
  }>(
    `SELECT id, data_hora, valor, status
     FROM public.sessoes
     WHERE psicologo_id = $1 AND paciente_id = $2
       AND status_pagamento = 'pendente'
       AND status <> 'cancelada'
     ORDER BY CASE WHEN status = 'realizada' THEN 0 ELSE 1 END, data_hora ASC
     LIMIT 1`,
    [psi.id, pac.id],
  )
  const ses = sesRes.rows[0]
  if (!ses) {
    return {
      reply: `Não encontrei nenhuma sessão pendente de pagamento para **${pac.nome}**.`,
    }
  }

  const forma = extractPaymentMethod(message)
  const dataPag = extractDateIsoFromMessage(message) ?? getSaoPauloNowParts().dateIso
  const valor = Number(ses.valor ?? pac.valor_sessao ?? psi.valor_sessao_padrao ?? 0)
  const resumo = `Registrar pagamento de ${formatBrl(valor)} (${forma}) de ${pac.nome} — sessão ${formatDateTimeBrFromSp(ses.data_hora)}.`
  const pending = await createPendingAction(
    pool,
    psi.id,
    'registrar_pagamento',
    {
      sessao_id: ses.id,
      paciente_nome: pac.nome,
      data_hora: ses.data_hora,
      valor,
      forma_pagamento: forma,
      data_pagamento: dataPag,
    },
    resumo,
  )

  return {
    reply: `Confere antes de registrar o pagamento:\n- **Paciente:** ${pac.nome}\n- **Sessão:** ${formatDateTimeBrFromSp(ses.data_hora)}\n- **Valor:** ${formatBrl(valor)}\n- **Forma / data:** ${forma} em ${formatDateBrFromIso(dataPag)}\n\nPosso confirmar? Responda **sim** ou toque no botão abaixo.`,
    pendingAction: pending,
  }
}

function isAffirmativeReply(norm: string): boolean {
  return /^(sim|s|confirmo|confirmar|pode confirmar|pode fazer|pode marcar|pode remarcar|pode cancelar|pode registrar|ok|beleza|tudo certo|isso mesmo)[!.]*$/.test(
    norm,
  )
}

function isNegativeReply(norm: string): boolean {
  return /^(nao|n|cancela|cancelar|deixa|deixa pra la|esquece|parar|agora nao)[!.]*$/.test(norm)
}

async function tryHandleStructuredIntent(
  pool: Pool,
  psi: AuthenticatedPsicologo,
  mensagem: string,
  historico: ChatHistoryItem[],
  appOrigin: string,
): Promise<{
  handled: boolean
  reply?: string
  links?: ThamiActionSuggestionLink[]
  pendingAction?: ThamiPendingActionView | null
  actionLog?: ThamiActionLogView
}> {
  const norm = normalizeText(mensagem)

  // 1. Limites de segurança que a Thami nunca faz
  if (/(apag|exclu|delet|remov)\w*\s+(paciente|prontuario|evolucao|financeiro|lancamento|tudo)/.test(norm)) {
    return {
      handled: true,
      reply:
        'Eu **nunca apago** paciente, prontuário ou registro financeiro por aqui, para proteger o seu histórico.\n\nSe precisar ajustar algo específico, faça direto na tela correspondente (sempre com confirmação) ou fale com o Kevin no WhatsApp se precisar de ajuda.',
      links: [{ label: 'Chamar Kevin no WhatsApp', href: buildKevinWhatsAppUrl(), kind: 'whatsapp' }],
    }
  }
  if (/(manda|envia|dispara)\w*\s+.*(whatsapp|email|e-mail)\s*(sozinh|automatic)/.test(norm)) {
    return {
      handled: true,
      reply:
        'Eu **não envio WhatsApp nem e-mail sozinha**. No WhatsApp, preparo a mensagem pronta para você conferir e apertar enviar com um toque.\n\nQuer que eu prepare um lembrete ou uma cobrança gentil agora?',
    }
  }
  if (/(outro psicologo|outra conta|paciente de outr|ver prontuario de outr)/.test(norm)) {
    return {
      handled: true,
      reply:
        'Cada conta é totalmente isolada: eu **só enxergo os seus próprios dados** e nunca acesso nada de outra conta.',
    }
  }
  if (/(mud|cancel|alter|troc)\w*\s+(minha\s+)?(assinatura|plano|cartao)/.test(norm)) {
    return {
      handled: true,
      reply:
        'Eu **não mexo em assinatura nem em dados de cartão** por segurança. Para ver ou alterar seu plano, abra **Configurações > Assinatura** (lembrando que você pode exportar todos os dados antes em **Configurações > Segurança**).',
      links: [{ label: 'Abrir Configurações', href: '/configuracoes?secao=assinatura', kind: 'route' }],
    }
  }

  // 2. Histórico de ações da Thami
  if (/o que (voce|vc) (fez|gravou|registrou|alterou)|historico da thami|registro da thami/.test(norm)) {
    const logs = await getRecentActionLogs(pool, psi.id)
    if (logs.length === 0) {
      return {
        handled: true,
        reply: 'Ainda não gravei nenhuma ação na sua conta. Quando você confirmar algo por aqui, tudo fica registrado com data e hora!',
      }
    }
    const lines = ['**Últimas ações que gravei para você:**']
    logs.forEach((l) => {
      lines.push(`- ${formatDateTimeBrFromSp(l.createdAt)} — ${l.resumo}`)
    })
    return { handled: true, reply: lines.join('\n') }
  }

  // 3. Ações de escrita (pedem confirmação obrigatória antes de gravar)
  if (/^(remarc|reagend|adiar|muda.*horario)/.test(norm) || /\bremarcar\b|\breagendar\b/.test(norm)) {
    const res = await handlePlanRemarcarSessao(pool, psi, mensagem, historico)
    return { handled: true, ...res }
  }
  if (/\b(cancelar|cancela)\b.*\bsessao\b|\bcancelar consulta\b|\bcancela a sessao\b/.test(norm)) {
    const res = await handlePlanCancelarSessao(pool, psi, mensagem)
    return { handled: true, ...res }
  }
  if (/(registr|lanc|marc|anot)\w*\s+.*(pagamento|pago|receb)/.test(norm) || /\bpagou\b/.test(norm)) {
    const res = await handlePlanRegistrarPagamento(pool, psi, mensagem)
    return { handled: true, ...res }
  }
  if (
    !/(como\s+marc|como\s+agend|como\s+funcion)/.test(norm) &&
    /(marc|agend)\w*\s+.*(sessao|consulta|horario|amanha|segunda|terca|quarta|quinta|sexta|sabado|\d{1,2}[:h]\d{0,2}|\d{1,2}\/\d{1,2})/.test(
      norm,
    )
  ) {
    const res = await handlePlanMarcarSessao(pool, psi, mensagem, historico)
    return { handled: true, ...res }
  }

  // 4. Preparar mensagens (nunca envia sozinha)
  if (/(prepar|ger|faz|mand|mont)\w*\s+.*cobranc|cobrar\s+/.test(norm)) {
    const res = await handlePrepararCobranca(pool, psi, mensagem)
    return { handled: true, ...res }
  }
  if (/(prepar|ger|faz|mont)\w*\s+.*lembrete|lembrar\s+/.test(norm)) {
    const res = await handlePrepararLembrete(pool, psi, mensagem, appOrigin)
    return { handled: true, ...res }
  }

  // 5. Resumos e consultas (somente SQL do psicólogo logado)
  if (/lista de espera/.test(norm) && !/como\s+funcion|o\s+que\s+e/.test(norm)) {
    const res = await handleListaEspera(pool, psi)
    return { handled: true, ...res }
  }
  if (/horario.*livre|vaga.*livre|tem.*horario|agenda.*livre|quando.*livre/.test(norm)) {
    const reply = await handleHorariosLivres(pool, psi, mensagem)
    return { handled: true, reply }
  }
  if (
    /(resumo|relatorio|quanto).*(financeir|entrou|recebi|fatur|devend|pendent|mes|novembro|dezembro|outubro|janeiro|fevereiro|marco|abril|maio|junho|julho|agosto|setembro)/.test(
      norm,
    ) ||
    /quem esta devendo|quem deve|pagamentos pendentes/.test(norm)
  ) {
    const reply = await handleResumoFinanceiro(pool, psi, mensagem)
    return { handled: true, reply }
  }
  if (/(resumo|minha|como esta).*(agenda|sessoes).*(hoje)|agenda de hoje|sessoes de hoje/.test(norm)) {
    const reply = await handleResumoAgenda(pool, psi, 'hoje')
    return { handled: true, reply }
  }
  if (/(resumo|minha|como esta).*(agenda|sessoes).*(semana)|agenda da semana|sessoes da semana/.test(norm)) {
    const reply = await handleResumoAgenda(pool, psi, 'semana')
    return { handled: true, reply }
  }
  if (/(consult|ver|mostr|dados|sessoes)\s+.*(paciente|de|do|da)\s+[a-z]{3,}/.test(norm) && !/como\s+/.test(norm)) {
    const reply = await handleConsultarPaciente(pool, psi, mensagem)
    return { handled: true, reply }
  }

  return { handled: false }
}

export interface ThamiExecOptions {
  authHeader?: string | string[]
  neonDataApiUrl?: string
  databaseUrl?: string
  apiKey?: string
  requestOrigin?: string
}

export async function executarSuporteThami(
  body: unknown,
  options: ThamiExecOptions,
): Promise<ThamiExecResult> {
  const { authHeader, neonDataApiUrl, databaseUrl, apiKey, requestOrigin } = options
  if (!databaseUrl?.trim()) {
    return {
      status: 503,
      payload: {
        error: 'O serviço de banco de dados está temporariamente indisponível.',
        offline: true,
        whatsappUrl: buildKevinWhatsAppUrl(),
      },
    }
  }

  const pool = getPool(databaseUrl.trim())
  const psi = await resolveAuthenticatedPsicologo(authHeader, neonDataApiUrl, pool)
  if (!psi) {
    return {
      status: 401,
      payload: { error: 'Faça login no GimPsique para conversar com a Thami.' },
    }
  }

  const record = body && typeof body === 'object' ? (body as Record<string, unknown>) : {}
  const acao = typeof record.acao === 'string' ? record.acao : 'conversar'
  const appOrigin = resolveAppOrigin(requestOrigin)

  try {
    // 1. Consultar status (uso diário, manual e pendências) — não consome cota
    if (acao === 'consultar_status') {
      const [usoDiario, pendingAction, recentActions] = await Promise.all([
        getDailyUsageInfo(pool, psi),
        getLatestPendingAction(pool, psi.id),
        getRecentActionLogs(pool, psi.id),
      ])
      return {
        status: 200,
        payload: {
          ok: true,
          manualVersion: THAMI_MANUAL_VERSION,
          manualDate: THAMI_MANUAL_DATE,
          usoDiario,
          pendingAction,
          recentActions,
        },
      }
    }

    // 2. Confirmar ação pendente via botão
    if (acao === 'confirmar_acao') {
      const pendingId = typeof record.pendingId === 'string' ? record.pendingId : undefined
      const exec = await executePendingAction(pool, psi, pendingId)
      const [usoDiario, recentActions] = await Promise.all([
        getDailyUsageInfo(pool, psi),
        getRecentActionLogs(pool, psi.id),
      ])
      return {
        status: exec.ok ? 200 : 400,
        payload: {
          ok: exec.ok,
          reply: exec.reply,
          usoDiario,
          pendingAction: null,
          recentActions,
        },
      }
    }

    // 3. Cancelar ação pendente via botão
    if (acao === 'cancelar_acao') {
      const pendingId = typeof record.pendingId === 'string' ? record.pendingId : undefined
      const reply = await cancelPendingAction(pool, psi.id, pendingId)
      const [usoDiario, recentActions] = await Promise.all([
        getDailyUsageInfo(pool, psi),
        getRecentActionLogs(pool, psi.id),
      ])
      return {
        status: 200,
        payload: {
          ok: true,
          reply,
          usoDiario,
          pendingAction: null,
          recentActions,
        },
      }
    }

    // 4. Conversa normal (dúvidas do manual, resumos e ações)
    const mensagem = asCleanString(record.mensagem, 1500)
    if (!mensagem) {
      return {
        status: 400,
        payload: { error: 'Digite sua dúvida ou pedido para a Thami.' },
      }
    }

    const historico = sanitizeHistory(record.historico)
    const contextoTela = sanitizeContextoTela(record.contextoTela)
    const normMsg = normalizeText(mensagem)

    // Se há ação pendente e a pessoa respondeu "sim" ou "não", resolve imediatamente sem gastar cota de IA
    const existingPending = await getLatestPendingAction(pool, psi.id)
    if (existingPending) {
      if (isAffirmativeReply(normMsg)) {
        const exec = await executePendingAction(pool, psi, existingPending.id)
        const [usoDiario, recentActions] = await Promise.all([
          getDailyUsageInfo(pool, psi),
          getRecentActionLogs(pool, psi.id),
        ])
        return {
          status: exec.ok ? 200 : 400,
          payload: {
            ok: exec.ok,
            reply: exec.reply,
            usoDiario,
            pendingAction: null,
            recentActions,
          },
        }
      }
      if (isNegativeReply(normMsg)) {
        const reply = await cancelPendingAction(pool, psi.id, existingPending.id)
        const [usoDiario, recentActions] = await Promise.all([
          getDailyUsageInfo(pool, psi),
          getRecentActionLogs(pool, psi.id),
        ])
        return {
          status: 200,
          payload: {
            ok: true,
            reply,
            usoDiario,
            pendingAction: null,
            recentActions,
          },
        }
      }
    }

    // Verifica limite diário da Thami antes de processar
    const usoAntes = await getDailyUsageInfo(pool, psi)
    if (usoAntes.limite > 0 && usoAntes.usadas >= usoAntes.limite) {
      return {
        status: 429,
        payload: {
          limitReached: true,
          usoDiario: usoAntes,
          whatsappUrl: buildKevinWhatsAppUrl(
            'Olá, Kevin! Atingi o limite diário de mensagens da Thami e preciso de ajuda no GimPsique.',
          ),
          error: `Você atingiu seu limite diário de **${usoAntes.limite} mensagens** com a Thami hoje. Amanhã ela zera automaticamente — e o restante do sistema continua funcionando normalmente! Se for urgente, chame o Kevin no WhatsApp (${THAMI_SUPPORT_WHATSAPP_DISPLAY}).`,
        },
      }
    }

    // Tenta atender resumos, preparações e ações com dados 100% conferidos no Postgres (sem enviar dado clínico para a IA!)
    const structured = await tryHandleStructuredIntent(pool, psi, mensagem, historico, appOrigin)
    if (structured.handled && structured.reply) {
      await incrementThamiUsage(pool, psi.id)
      const [usoDepois, recentActions] = await Promise.all([
        getDailyUsageInfo(pool, psi),
        getRecentActionLogs(pool, psi.id),
      ])
      return {
        status: 200,
        payload: {
          ok: true,
          reply: structured.reply,
          links: structured.links ?? [],
          pendingAction: structured.pendingAction ?? null,
          usoDiario: usoDepois,
          recentActions,
          manualVersion: THAMI_MANUAL_VERSION,
          manualDate: THAMI_MANUAL_DATE,
        },
      }
    }

    // Conversa aberta e dúvidas do manual via Gemini (sem nenhum dado de paciente!)
    if (!apiKey?.trim()) {
      return {
        status: 503,
        payload: {
          offline: true,
          usoDiario: usoAntes,
          whatsappUrl: buildKevinWhatsAppUrl(),
          error: `Estou fora do ar um pouquinho agora (a IA está indisponível). Você pode continuar usando o GimPsique normalmente ou chamar o Kevin no WhatsApp (${THAMI_SUPPORT_WHATSAPP_DISPLAY}).`,
        },
      }
    }

    const contextualNotes = [
      `Tela atual: "${contextoTela.pagina_titulo}" (rota: ${contextoTela.rota_atual}).`,
      contextoTela.primeiro_nome
        ? `Primeiro nome do(a) profissional: ${contextoTela.primeiro_nome}.`
        : 'Nome não informado.',
      contextoTela.tem_crp
        ? 'CRP já preenchido no perfil.'
        : 'CRP ainda não foi preenchido em Configurações > Perfil (só lembre se tiver relação com a pergunta).',
      contextoTela.modo_privacidade_ativo
        ? 'Modo Privacidade está ATIVO.'
        : 'Modo Privacidade está desativado.',
      `Uso da Thami hoje: ${usoAntes.usadas + 1} de ${usoAntes.limite} mensagens.`,
    ].join('\n')

    const contents = [
      ...historico.map((msg) => ({
        role: msg.role === 'assistant' ? ('model' as const) : ('user' as const),
        parts: [{ text: msg.text }],
      })),
      { role: 'user' as const, parts: [{ text: mensagem }] },
    ]

    const ai = new GoogleGenAI({ apiKey: apiKey.trim() })
    let lastErr = 'Falha ao consultar a IA.'

    for (const model of FLASH_MODELS) {
      try {
        const modelConfig: Record<string, unknown> = {
          systemInstruction: `${THAMI_SYSTEM_MANUAL_TEXT}\n\n## CONTEXTO DA TELA ATUAL\n${contextualNotes}`,
          temperature: 0.45,
          maxOutputTokens: 1200,
        }
        // thinkingBudget=0 evita latência excessiva no gemini-3.5-flash em respostas diretas de suporte
        if (model === 'gemini-3.5-flash') {
          modelConfig.thinkingConfig = { thinkingBudget: 0 }
        }

        let timeoutHandle: ReturnType<typeof setTimeout> | undefined
        const response = await Promise.race([
          ai.models.generateContent({
            model,
            contents,
            config: modelConfig,
          }),
          new Promise<never>((_, reject) => {
            timeoutHandle = setTimeout(
              () => reject(new Error(`Tempo limite excedido ao aguardar o modelo ${model}.`)),
              15_000,
            )
          }),
        ]).finally(() => {
          if (timeoutHandle) clearTimeout(timeoutHandle)
        })
        const reply = response.text?.trim()
        if (!reply) {
          lastErr = 'Resposta vazia.'
          continue
        }

        // Só contabiliza uso quando a resposta deu certo
        await incrementThamiUsage(pool, psi.id)
        const [usoDepois, recentActions] = await Promise.all([
          getDailyUsageInfo(pool, psi),
          getRecentActionLogs(pool, psi.id),
        ])

        return {
          status: 200,
          payload: {
            ok: true,
            reply,
            links: [],
            pendingAction: null,
            usoDiario: usoDepois,
            recentActions,
            manualVersion: THAMI_MANUAL_VERSION,
            manualDate: THAMI_MANUAL_DATE,
          },
        }
      } catch (err) {
        lastErr = err instanceof Error ? err.message : String(err)
        if (lastErr.includes('API_KEY') || lastErr.includes('401') || lastErr.includes('429') || lastErr.toLowerCase().includes('quota')) {
          break
        }
      }
    }

    console.error('[GimPsique /api/suporte-thami] Erro Gemini:', lastErr)
    return {
      status: 502,
      payload: {
        offline: true,
        usoDiario: usoAntes,
        whatsappUrl: buildKevinWhatsAppUrl(),
        error: `Estou fora do ar um pouquinho agora e não consegui responder (não descontou do seu limite). O restante do sistema segue funcionando normalmente! Se precisar agora, chame o Kevin no WhatsApp (${THAMI_SUPPORT_WHATSAPP_DISPLAY}).`,
      },
    }
  } catch (err) {
    console.error('[GimPsique /api/suporte-thami] Erro inesperado:', err)
    return {
      status: 500,
      payload: {
        offline: true,
        whatsappUrl: buildKevinWhatsAppUrl(),
        error: `Tive um imprevisto agora e não consegui concluir. Nada foi alterado sem sua confirmação. Se persistir, chame o Kevin no WhatsApp (${THAMI_SUPPORT_WHATSAPP_DISPLAY}).`,
      },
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
      sendJson(res, 413, { error: 'Mensagem muito longa para processamento.' })
      return
    }
    sendJson(res, 400, { error: 'JSON inválido no corpo da requisição.' })
    return
  }

  const proto = String(req.headers['x-forwarded-proto'] || 'https').split(',')[0].trim()
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim()
  const reqOrigin = host ? `${proto}://${host}` : undefined

  const result = await executarSuporteThami(body, {
    authHeader: req.headers.authorization,
    neonDataApiUrl: process.env.VITE_NEON_DATA_API_URL,
    databaseUrl: process.env.DATABASE_URL,
    apiKey: process.env.GEMINI_API_KEY,
    requestOrigin: reqOrigin,
  })
  sendJson(res, result.status, result.payload)
}
