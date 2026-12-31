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

export interface AgendamentoPublicoResult {
  status: number
  payload: Record<string, unknown>
}

const MAX_BODY_BYTES = 16 * 1024
const MAX_BOOKING_DAYS_AHEAD = 60
const MIN_LEAD_MINUTES = 30
const DEFAULT_DIAS_ATENDIMENTO = [1, 2, 3, 4, 5]
const DEFAULT_HORARIO_INICIO = '08:00'
const DEFAULT_HORARIO_FIM = '19:00'
const DEFAULT_DURACAO_MINUTOS = 50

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

function normalizeSlug(raw: unknown): string | null {
  if (typeof raw !== 'string') return null
  const clean = raw.trim().toLowerCase()
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(clean) || clean.length < 3 || clean.length > 60) {
    return null
  }
  return clean
}

function normalizeBrazilianPhone(raw: unknown): { digits: string; formatted: string } | null {
  if (typeof raw !== 'string') return null
  let digits = raw.replace(/\D/g, '')
  if ((digits.length === 12 || digits.length === 13) && digits.startsWith('55')) {
    digits = digits.slice(2)
  }
  if (digits.length !== 10 && digits.length !== 11) return null
  if (/^(\d)\1+$/.test(digits)) return null
  const ddd = Number(digits.slice(0, 2))
  if (!Number.isFinite(ddd) || ddd < 11 || ddd > 99) return null

  const formatted =
    digits.length === 11
      ? `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7)}`
      : `(${digits.slice(0, 2)}) ${digits.slice(2, 6)}-${digits.slice(6)}`

  return { digits, formatted }
}

function normalizePatientName(raw: unknown): string | null {
  if (typeof raw !== 'string') return null
  // Remove caracteres de controle e colapsa espaços
  const clean = raw
    .replace(/[\p{Cc}<>]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  const lettersCount = (clean.match(/\p{L}/gu) ?? []).length
  if (clean.length < 3 || clean.length > 120 || lettersCount < 3) return null
  return clean
}

function parseHmToMinutes(hm: string | null | undefined, fallback: number): number {
  if (!hm) return fallback
  const m = hm.trim().match(/^(\d{1,2}):(\d{2})$/)
  if (!m) return fallback
  const h = Number.parseInt(m[1], 10)
  const min = Number.parseInt(m[2], 10)
  if (!Number.isFinite(h) || !Number.isFinite(min) || h < 0 || h > 23 || min < 0 || min > 59) {
    return fallback
  }
  return h * 60 + min
}

function minutesToHm(totalMinutes: number): string {
  const h = Math.floor(totalMinutes / 60)
  const m = totalMinutes % 60
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`
}

function getSaoPauloTodayParts(now = new Date()): { year: number; month: number; day: number } {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now)
  return {
    year: Number(parts.find((p) => p.type === 'year')?.value ?? now.getUTCFullYear()),
    month: Number(parts.find((p) => p.type === 'month')?.value ?? now.getUTCMonth() + 1),
    day: Number(parts.find((p) => p.type === 'day')?.value ?? now.getUTCDate()),
  }
}

function addDaysToYmd(
  base: { year: number; month: number; day: number },
  offsetDays: number,
): { ymd: string; weekday: number } {
  const utcDate = new Date(Date.UTC(base.year, base.month - 1, base.day + offsetDays, 12, 0, 0))
  const y = utcDate.getUTCFullYear()
  const m = String(utcDate.getUTCMonth() + 1).padStart(2, '0')
  const d = String(utcDate.getUTCDate()).padStart(2, '0')
  return {
    ymd: `${y}-${m}-${d}`,
    weekday: utcDate.getUTCDay(),
  }
}

/**
 * Converte data YYYY-MM-DD + hora HH:MM no fuso America/Sao_Paulo (-03:00) para Date (UTC).
 */
function buildSaoPauloDate(ymd: string, hm: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(ymd) || !/^\d{2}:\d{2}$/.test(hm)) return null
  const date = new Date(`${ymd}T${hm}:00-03:00`)
  if (Number.isNaN(date.getTime())) return null
  // Valida que não houve overflow de calendário (ex.: 2026-02-31)
  const check = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(date)
  const cy = check.find((p) => p.type === 'year')?.value
  const cm = check.find((p) => p.type === 'month')?.value
  const cd = check.find((p) => p.type === 'day')?.value
  const ch = check.find((p) => p.type === 'hour')?.value
  const cmin = check.find((p) => p.type === 'minute')?.value
  if (`${cy}-${cm}-${cd}` !== ymd || `${ch}:${cmin}` !== hm) return null
  return date
}

function getSlotStepMinutes(duracaoMinutos: number): number {
  if (duracaoMinutos >= 45 && duracaoMinutos <= 60) return 60
  return Math.max(15, duracaoMinutos)
}

interface PublicPsicologoRow {
  id: string
  nome: string
  clinica_nome: string | null
  crp: string | null
  abordagem: string | null
  cidade_uf: string | null
  telefone: string | null
  logo_url: string | null
  logo_formato: string | null
  foto_url: string | null
  cor_principal: string | null
  duracao_sessao_padrao: number | null
  modalidade_sessao_padrao: string | null
  valor_sessao_padrao: number | string | null
  dias_atendimento: number[] | null
  horario_atendimento_inicio: string | null
  horario_atendimento_fim: string | null
  agendamento_slug: string
}

interface BusyInterval {
  startMs: number
  endMs: number
}

function computeDaySlots(params: {
  ymd: string
  startMinutes: number
  endMinutes: number
  duracaoMinutos: number
  busyIntervals: BusyInterval[]
  minStartMs: number
}): { hora: string; livre: boolean }[] {
  const { ymd, startMinutes, endMinutes, duracaoMinutos, busyIntervals, minStartMs } = params
  const step = getSlotStepMinutes(duracaoMinutos)
  const slots: { hora: string; livre: boolean }[] = []

  for (let m = startMinutes; m + duracaoMinutos <= endMinutes; m += step) {
    const hora = minutesToHm(m)
    const slotDate = buildSaoPauloDate(ymd, hora)
    if (!slotDate) continue
    const slotStartMs = slotDate.getTime()
    const slotEndMs = slotStartMs + duracaoMinutos * 60_000
    if (slotStartMs < minStartMs) continue

    const isBusy = busyIntervals.some(
      (interval) => slotStartMs < interval.endMs && slotEndMs > interval.startMs,
    )
    slots.push({ hora, livre: !isBusy })
  }

  return slots
}

function normalizeScheduleConfig(prof: PublicPsicologoRow) {
  const rawDays = Array.isArray(prof.dias_atendimento)
    ? prof.dias_atendimento.filter((d) => Number.isInteger(d) && d >= 0 && d <= 6)
    : DEFAULT_DIAS_ATENDIMENTO
  const days = rawDays.length > 0 ? rawDays : DEFAULT_DIAS_ATENDIMENTO
  const startTime = (prof.horario_atendimento_inicio ?? '').trim() || DEFAULT_HORARIO_INICIO
  const endTime = (prof.horario_atendimento_fim ?? '').trim() || DEFAULT_HORARIO_FIM
  const startMinutes = parseHmToMinutes(startTime, 8 * 60)
  const endMinutes = parseHmToMinutes(endTime, 19 * 60)
  const duracaoMinutos =
    typeof prof.duracao_sessao_padrao === 'number' &&
    prof.duracao_sessao_padrao >= 15 &&
    prof.duracao_sessao_padrao <= 240
      ? Math.floor(prof.duracao_sessao_padrao)
      : DEFAULT_DURACAO_MINUTOS
  const modalidade = prof.modalidade_sessao_padrao === 'presencial' ? 'presencial' : 'online'

  return {
    days,
    startTime,
    endTime,
    startMinutes,
    endMinutes,
    duracaoMinutos,
    modalidade,
  }
}

export async function executarAgendamentoPublicoGet(params: {
  slug: string | undefined
  databaseUrl: string | undefined
}): Promise<AgendamentoPublicoResult> {
  const slug = normalizeSlug(params.slug)
  if (!slug) {
    return {
      status: 404,
      payload: { error: 'Página de agendamento não encontrada.' },
    }
  }

  const databaseUrl = params.databaseUrl?.trim()
  if (!databaseUrl) {
    return {
      status: 503,
      payload: { error: 'Serviço de agendamento temporariamente indisponível.' },
    }
  }

  const pool = getPool(databaseUrl)

  const { rows: profRows } = await pool.query<PublicPsicologoRow>(
    `SELECT
       id,
       nome,
       clinica_nome,
       crp,
       abordagem,
       cidade_uf,
       telefone,
       logo_url,
       logo_formato,
       foto_url,
       cor_principal,
       duracao_sessao_padrao,
       modalidade_sessao_padrao,
       valor_sessao_padrao,
       dias_atendimento,
       horario_atendimento_inicio,
       horario_atendimento_fim,
       agendamento_slug
     FROM public.psicologos
     WHERE lower(agendamento_slug) = lower($1)
       AND agendamento_online_ativo = true
       AND status_conta = 'ativo'
     LIMIT 1`,
    [slug],
  )

  const prof = profRows[0]
  if (!prof) {
    return {
      status: 404,
      payload: { error: 'Página de agendamento não encontrada ou desativada.' },
    }
  }

  // Seleciona ESTRITAMENTE data_hora e duracao_minutos — zero dado de paciente ou clínico
  const [{ rows: sessRows }, { rows: enderecosRows }] = await Promise.all([
    pool.query<{
      data_hora: string | Date
      duracao_minutos: number | null
    }>(
      `SELECT data_hora, duracao_minutos
       FROM public.sessoes
       WHERE psicologo_id = $1
         AND status NOT IN ('cancelada', 'falta', 'falta_justificada', 'remarcada')
         AND data_hora >= NOW() - INTERVAL '1 day'
         AND data_hora <= NOW() + INTERVAL '62 days'`,
      [prof.id],
    ),
    pool.query<{
      id: string
      nome_local: string
      endereco_completo: string
      is_principal: boolean
    }>(
      `SELECT id, nome_local, endereco_completo, is_principal
       FROM public.consultorio_enderecos
       WHERE psicologo_id = $1
       ORDER BY is_principal DESC, created_at ASC`,
      [prof.id],
    ),
  ])

  const busyIntervals: BusyInterval[] = sessRows
    .map((row) => {
      const startMs = new Date(row.data_hora).getTime()
      if (!Number.isFinite(startMs)) return null
      const dur =
        typeof row.duracao_minutos === 'number' && row.duracao_minutos > 0
          ? row.duracao_minutos
          : DEFAULT_DURACAO_MINUTOS
      return { startMs, endMs: startMs + dur * 60_000 }
    })
    .filter((item): item is BusyInterval => item !== null)

  const schedule = normalizeScheduleConfig(prof)
  const now = new Date()
  const minStartMs = now.getTime() + MIN_LEAD_MINUTES * 60_000
  const todaySp = getSaoPauloTodayParts(now)

  const dias: {
    data: string
    dia_semana: number
    horarios: { hora: string; livre: boolean }[]
  }[] = []

  if (schedule.endMinutes > schedule.startMinutes) {
    for (let offset = 0; offset < MAX_BOOKING_DAYS_AHEAD; offset += 1) {
      const { ymd, weekday } = addDaysToYmd(todaySp, offset)
      if (!schedule.days.includes(weekday)) continue
      const horarios = computeDaySlots({
        ymd,
        startMinutes: schedule.startMinutes,
        endMinutes: schedule.endMinutes,
        duracaoMinutos: schedule.duracaoMinutos,
        busyIntervals,
        minStartMs,
      })
      if (horarios.length > 0) {
        dias.push({
          data: ymd,
          dia_semana: weekday,
          horarios,
        })
      }
    }
  }

  const whatsappContact = normalizeBrazilianPhone(prof.telefone)?.digits ?? null

  return {
    status: 200,
    payload: {
      ok: true,
      limite_dias: MAX_BOOKING_DAYS_AHEAD,
      profissional: {
        slug: prof.agendamento_slug,
        nome: prof.nome,
        clinica_nome: prof.clinica_nome,
        crp: prof.crp,
        abordagem: prof.abordagem,
        cidade_uf: prof.cidade_uf,
        logo_url: prof.logo_url,
        logo_formato: prof.logo_formato === 'redondo' ? 'redondo' : 'quadrado',
        foto_url: prof.foto_url,
        cor_principal: prof.cor_principal ?? 'azul',
        duracao_sessao_padrao: schedule.duracaoMinutos,
        modalidade_sessao_padrao: schedule.modalidade,
        dias_atendimento: schedule.days,
        horario_atendimento_inicio: schedule.startTime,
        horario_atendimento_fim: schedule.endTime,
        whatsapp_contato: whatsappContact,
        enderecos: enderecosRows.map((e) => ({
          id: e.id,
          nome_local: e.nome_local,
          endereco_completo: e.endereco_completo,
          is_principal: Boolean(e.is_principal),
        })),
      },
      dias,
    },
  }
}

export async function executarAgendamentoPublicoPost(params: {
  req: IncomingMessage
  body: unknown
  databaseUrl: string | undefined
}): Promise<AgendamentoPublicoResult> {
  const databaseUrl = params.databaseUrl?.trim()
  if (!databaseUrl) {
    return {
      status: 503,
      payload: { error: 'Serviço de agendamento temporariamente indisponível.' },
    }
  }

  if (!params.body || typeof params.body !== 'object') {
    return {
      status: 400,
      payload: { error: 'Dados do agendamento inválidos.' },
    }
  }

  const raw = params.body as Record<string, unknown>
  const slug = normalizeSlug(raw.slug)
  const dataYmd = typeof raw.data === 'string' ? raw.data.trim() : ''
  const horaHm = typeof raw.hora === 'string' ? raw.hora.trim() : ''
  const nome = normalizePatientName(raw.nome)
  const phone = normalizeBrazilianPhone(raw.telefone)
  const requestedEnderecoId =
    typeof raw.consultorio_endereco_id === 'string' &&
    /^[0-9a-f-]{36}$/i.test(raw.consultorio_endereco_id.trim())
      ? raw.consultorio_endereco_id.trim()
      : null

  if (!slug) {
    return { status: 404, payload: { error: 'Página de agendamento não encontrada.' } }
  }
  if (!nome) {
    return {
      status: 400,
      payload: { error: 'Informe seu nome completo (pelo menos 3 letras).' },
    }
  }
  if (!phone) {
    return {
      status: 400,
      payload: {
        error: 'Informe um número de WhatsApp válido com DDD (ex.: (11) 99999-9999).',
      },
    }
  }

  const slotDate = buildSaoPauloDate(dataYmd, horaHm)
  if (!slotDate) {
    return { status: 400, payload: { error: 'Data ou horário escolhido é inválido.' } }
  }

  const now = new Date()
  const minStartMs = now.getTime() + MIN_LEAD_MINUTES * 60_000
  const todaySp = getSaoPauloTodayParts(now)
  const maxDayInfo = addDaysToYmd(todaySp, MAX_BOOKING_DAYS_AHEAD - 1)

  if (slotDate.getTime() < minStartMs) {
    return {
      status: 400,
      payload: {
        error: 'Não é possível agendar em datas passadas ou muito próximas do horário atual.',
      },
    }
  }
  if (dataYmd > maxDayInfo.ymd) {
    return {
      status: 400,
      payload: {
        error: `O agendamento online permite reservas com até ${MAX_BOOKING_DAYS_AHEAD} dias de antecedência.`,
      },
    }
  }

  const pool = getPool(databaseUrl)
  const clientIp = extractClientIp(params.req)
  const ipHash = sha256Hex(`ip:${clientIp}`)
  const telHash = sha256Hex(`tel:${phone.digits}`)

  // 1. Proteção contra abuso por IP e por telefone
  const [ipRateRes, telRateRes] = await Promise.all([
    pool.query<{ total: number }>(
      `SELECT count(*)::int AS total
       FROM public.agendamento_publico_tentativas
       WHERE ip_hash = $1
         AND created_at >= NOW() - INTERVAL '15 minutes'`,
      [ipHash],
    ),
    pool.query<{ total_1h: number; sucessos_24h: number }>(
      `SELECT
         count(*) FILTER (WHERE created_at >= NOW() - INTERVAL '1 hour')::int AS total_1h,
         count(*) FILTER (WHERE sucesso = true AND created_at >= NOW() - INTERVAL '24 hours')::int AS sucessos_24h
       FROM public.agendamento_publico_tentativas
       WHERE telefone_hash = $1
         AND created_at >= NOW() - INTERVAL '24 hours'`,
      [telHash],
    ),
  ])

  if ((ipRateRes.rows[0]?.total ?? 0) >= 8) {
    return {
      status: 429,
      payload: {
        error:
          'Muitas tentativas seguidas deste dispositivo. Por segurança, aguarde alguns minutos e tente novamente.',
      },
    }
  }

  if (
    (telRateRes.rows[0]?.total_1h ?? 0) >= 5 ||
    (telRateRes.rows[0]?.sucessos_24h ?? 0) >= 3
  ) {
    return {
      status: 429,
      payload: {
        error:
          'Você já realizou agendamentos recentes com este telefone. Aguarde a confirmação do(a) profissional ou fale pelo WhatsApp.',
      },
    }
  }

  // Limpeza oportuna de registros de rate limit antigos (> 7 dias)
  void pool
    .query(`DELETE FROM public.agendamento_publico_tentativas WHERE created_at < NOW() - INTERVAL '7 days'`)
    .catch(() => {})

  const client = await pool.connect()
  try {
    await client.query('BEGIN')

    const { rows: profRows } = await client.query<PublicPsicologoRow>(
      `SELECT
         id,
         nome,
         clinica_nome,
         crp,
         abordagem,
         cidade_uf,
         telefone,
         logo_url,
         logo_formato,
         foto_url,
         cor_principal,
         duracao_sessao_padrao,
         modalidade_sessao_padrao,
         valor_sessao_padrao,
         dias_atendimento,
         horario_atendimento_inicio,
         horario_atendimento_fim,
         agendamento_slug
       FROM public.psicologos
       WHERE lower(agendamento_slug) = lower($1)
         AND agendamento_online_ativo = true
         AND status_conta = 'ativo'
       LIMIT 1`,
      [slug],
    )

    const prof = profRows[0]
    if (!prof) {
      await client.query('ROLLBACK')
      await pool.query(
        `INSERT INTO public.agendamento_publico_tentativas (ip_hash, telefone_hash, psicologo_id, sucesso)
         VALUES ($1, $2, NULL, false)`,
        [ipHash, telHash],
      )
      return {
        status: 404,
        payload: { error: 'Página de agendamento não encontrada ou desativada.' },
      }
    }

    // Trava transacional por psicólogo: impede que duas pessoas reservem o mesmo horário simultaneamente
    await client.query(`SELECT pg_advisory_xact_lock(hashtext($1))`, [prof.id])

    const schedule = normalizeScheduleConfig(prof)

    // Valida se o dia e horário estão dentro da grade configurada pelo psicólogo
    const targetDayUtc = new Date(
      Date.UTC(
        Number(dataYmd.slice(0, 4)),
        Number(dataYmd.slice(5, 7)) - 1,
        Number(dataYmd.slice(8, 10)),
        12,
        0,
        0,
      ),
    )
    const targetWeekday = targetDayUtc.getUTCDay()
    const validDaySlots = schedule.days.includes(targetWeekday)
      ? computeDaySlots({
          ymd: dataYmd,
          startMinutes: schedule.startMinutes,
          endMinutes: schedule.endMinutes,
          duracaoMinutos: schedule.duracaoMinutos,
          busyIntervals: [],
          minStartMs,
        })
      : []

    if (!validDaySlots.some((s) => s.hora === horaHm)) {
      await client.query('ROLLBACK')
      await pool.query(
        `INSERT INTO public.agendamento_publico_tentativas (ip_hash, telefone_hash, psicologo_id, sucesso)
         VALUES ($1, $2, $3, false)`,
        [ipHash, telHash, prof.id],
      )
      return {
        status: 400,
        payload: {
          error: 'O horário escolhido não faz parte dos horários de atendimento disponíveis.',
        },
      }
    }

    const slotEndDate = new Date(slotDate.getTime() + schedule.duracaoMinutos * 60_000)

    // Confere conflito com sessões ativas (incluindo aguardando_confirmacao, agendada, confirmada, realizada)
    const conflictRes = await client.query<{ id: string }>(
      `SELECT id
       FROM public.sessoes
       WHERE psicologo_id = $1
         AND status NOT IN ('cancelada', 'falta', 'falta_justificada', 'remarcada')
         AND data_hora < $3::timestamptz
         AND (data_hora + (duracao_minutos * INTERVAL '1 minute')) > $2::timestamptz
       LIMIT 1`,
      [prof.id, slotDate.toISOString(), slotEndDate.toISOString()],
    )

    if (conflictRes.rows.length > 0) {
      await client.query('ROLLBACK')
      await pool.query(
        `INSERT INTO public.agendamento_publico_tentativas (ip_hash, telefone_hash, psicologo_id, sucesso)
         VALUES ($1, $2, $3, false)`,
        [ipHash, telHash, prof.id],
      )
      return {
        status: 409,
        payload: {
          code: 'SLOT_ALREADY_TAKEN',
          error:
            'Este horário acabou de ser reservado por outra pessoa. Escolha outro horário livre.',
        },
      }
    }

    // Procura paciente já cadastrado somente na conta deste psicólogo pelo telefone/WhatsApp
    const phoneWith55 = `55${phone.digits}`
    const existingPacRes = await client.query<{ id: string }>(
      `SELECT id
       FROM public.pacientes
       WHERE psicologo_id = $1
         AND (
           regexp_replace(COALESCE(whatsapp, ''), '[^0-9]', '', 'g') IN ($2, $3)
           OR regexp_replace(COALESCE(telefone, ''), '[^0-9]', '', 'g') IN ($2, $3)
         )
       ORDER BY CASE WHEN status = 'ativo' THEN 0 ELSE 1 END, created_at ASC
       LIMIT 1`,
      [prof.id, phone.digits, phoneWith55],
    )

    let pacienteId = existingPacRes.rows[0]?.id ?? null
    if (!pacienteId) {
      const insertedPac = await client.query<{ id: string }>(
        `INSERT INTO public.pacientes (
           psicologo_id,
           nome,
           telefone,
           whatsapp,
           status,
           origem_agendamento_online
         )
         VALUES ($1, $2, $3, $3, 'ativo', true)
         RETURNING id`,
        [prof.id, nome, phone.formatted],
      )
      pacienteId = insertedPac.rows[0].id
    }

    const defaultValor =
      prof.valor_sessao_padrao !== null &&
      prof.valor_sessao_padrao !== undefined &&
      Number.isFinite(Number(prof.valor_sessao_padrao)) &&
      Number(prof.valor_sessao_padrao) >= 0
        ? Number(prof.valor_sessao_padrao)
        : null

    let resolvedEnderecoId: string | null = null
    let resolvedLocalNome: string | null = null
    let resolvedLocalEndereco: string | null = null
    if (schedule.modalidade === 'presencial') {
      const { rows: profEnderecos } = await client.query<{
        id: string
        nome_local: string
        endereco_completo: string
        is_principal: boolean
      }>(
        `SELECT id, nome_local, endereco_completo, is_principal
         FROM public.consultorio_enderecos
         WHERE psicologo_id = $1
         ORDER BY is_principal DESC, created_at ASC`,
        [prof.id],
      )
      const chosen =
        (requestedEnderecoId
          ? profEnderecos.find((e) => e.id === requestedEnderecoId)
          : undefined) ??
        profEnderecos.find((e) => e.is_principal) ??
        profEnderecos[0] ??
        null
      if (chosen) {
        resolvedEnderecoId = chosen.id
        resolvedLocalNome = chosen.nome_local
        resolvedLocalEndereco = chosen.endereco_completo
      }
    }

    const insertedSess = await client.query<{
      id: string
      data_hora: string
      duracao_minutos: number
      modalidade: string
      status: string
    }>(
      `INSERT INTO public.sessoes (
         psicologo_id,
         paciente_id,
         data_hora,
         duracao_minutos,
         modalidade,
         consultorio_endereco_id,
         status,
         valor,
         status_pagamento,
         origem_agendamento_online
       )
       VALUES ($1, $2, $3::timestamptz, $4, $5, $6, 'aguardando_confirmacao', $7, 'pendente', true)
       RETURNING id, data_hora, duracao_minutos, modalidade, status`,
      [
        prof.id,
        pacienteId,
        slotDate.toISOString(),
        schedule.duracaoMinutos,
        schedule.modalidade,
        resolvedEnderecoId,
        defaultValor,
      ],
    )

    await client.query(
      `INSERT INTO public.agendamento_publico_tentativas (ip_hash, telefone_hash, psicologo_id, sucesso)
       VALUES ($1, $2, $3, true)`,
      [ipHash, telHash, prof.id],
    )

    await client.query('COMMIT')

    return {
      status: 201,
      payload: {
        ok: true,
        agendamento: {
          data: dataYmd,
          hora: horaHm,
          duracao_minutos: insertedSess.rows[0].duracao_minutos,
          modalidade: insertedSess.rows[0].modalidade,
          status: insertedSess.rows[0].status,
          local_nome: resolvedLocalNome,
          local_endereco: resolvedLocalEndereco,
        },
        mensagem:
          'Solicitação enviada com sucesso! O(a) profissional foi notificado(a) e confirmará o seu horário em breve.',
      },
    }
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {})
    console.error('[GimPsique /api/agendamento-publico] Erro ao confirmar agendamento:', err)
    return {
      status: 500,
      payload: {
        error: 'Não foi possível concluir o agendamento agora. Tente novamente em instantes.',
      },
    }
  } finally {
    client.release()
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

function extractQueryParamFromReq(req: VercelLikeRequest, key: string): string | undefined {
  if (req.query?.[key]) {
    const val = req.query[key]
    return Array.isArray(val) ? val[0] : val
  }
  if (req.url) {
    try {
      const parsedUrl = new URL(req.url, 'http://localhost')
      return parsedUrl.searchParams.get(key) ?? undefined
    } catch {
      return undefined
    }
  }
  return undefined
}

const RESERVED_PROFILE_SLUGS = new Set([
  'agenda', 'pacientes', 'financeiro', 'relatorio-mensal', 'colaboradores',
  'clinica', 'configuracoes', 'cantinho-ludico', 'mundo-da-psicologia',
  'seedmkt', 'vitrine-digital', 'admin', 'login', 'cadastro', 'esqueci-senha',
  'redefinir-senha', 'confirmar-email', 'agendar', 'confirmar', 'convite-clinica',
  'jogos', 'termos', 'privacidade', 'seguranca', 'quem-faz',
  'agenda-para-psicologos', 'receita-saude-psicologos',
  'prontuario-psicologico-online', 'cobranca-pacientes-psicologia',
  'api', 'assets', 'brand', 'videos', 'suporte', 'ajuda', 'planos', 'precos',
  'sobre', 'contato', 'blog', 'app', 'sistema', 'dashboard', 'auth',
  'logout', 'sair', 'entrar', 'criar-conta', 'perfil', 'psicologo',
  'psicologa', 'gimpsique', 'robots.txt', 'sitemap.xml', 'favicon.ico',
])

export async function executarPaginaPublicaPerfilGet(params: {
  slug?: string
  databaseUrl?: string
}): Promise<AgendamentoPublicoResult> {
  const cleanSlug = normalizeSlug(params.slug)
  if (!cleanSlug || RESERVED_PROFILE_SLUGS.has(cleanSlug)) {
    return {
      status: 404,
      payload: { error: 'Página pública não encontrada ou indisponível no momento.' },
    }
  }

  const databaseUrl = params.databaseUrl?.trim()
  if (!databaseUrl) {
    return {
      status: 500,
      payload: { error: 'Configuração de banco indisponível no servidor.' },
    }
  }

  const pool = getPool(databaseUrl)
  try {
    const profRes = await pool.query<{
      id: string
      nome: string
      crp: string
      foto_url: string | null
      cor_principal: string | null
      abordagem: string | null
      pagina_publica_slug: string
      pagina_publica_bio: string | null
      pagina_publica_especialidades: string[] | null
      pagina_publica_mostrar_abordagem: boolean | null
      pagina_publica_cidade: string | null
      pagina_publica_atendimento_online: boolean | null
      pagina_publica_atendimento_presencial: boolean | null
      pagina_publica_mostrar_endereco_consultorio: boolean | null
      pagina_publica_endereco_consultorio_id: string | null
      agendamento_online_ativo: boolean | null
      agendamento_slug: string | null
    }>(
      `SELECT
         id,
         nome,
         crp,
         foto_url,
         cor_principal,
         abordagem,
         pagina_publica_slug,
         pagina_publica_bio,
         pagina_publica_especialidades,
         pagina_publica_mostrar_abordagem,
         pagina_publica_cidade,
         pagina_publica_atendimento_online,
         pagina_publica_atendimento_presencial,
         pagina_publica_mostrar_endereco_consultorio,
         pagina_publica_endereco_consultorio_id,
         agendamento_online_ativo,
         agendamento_slug
       FROM public.psicologos
       WHERE lower(pagina_publica_slug) = $1
         AND COALESCE(pagina_publica_ativa, false) = true
         AND COALESCE(pagina_publica_bloqueada_admin, false) = false
         AND status_conta = 'ativo'
         AND COALESCE(tipo_acesso, 'psicologo') = 'psicologo'
         AND btrim(COALESCE(nome, '')) <> ''
         AND btrim(COALESCE(crp, '')) <> ''
       LIMIT 1`,
      [cleanSlug],
    )

    const prof = profRes.rows[0]
    if (!prof) {
      return {
        status: 404,
        payload: { error: 'Página pública não encontrada ou indisponível no momento.' },
      }
    }

    let enderecoConsultorio: { nome_local: string; endereco_completo: string } | null = null
    if (
      prof.pagina_publica_mostrar_endereco_consultorio === true &&
      prof.pagina_publica_endereco_consultorio_id
    ) {
      const addrRes = await pool.query<{ nome_local: string; endereco_completo: string }>(
        `SELECT nome_local, endereco_completo
         FROM public.consultorio_enderecos
         WHERE id = $1
           AND psicologo_id = $2
         LIMIT 1`,
        [prof.pagina_publica_endereco_consultorio_id, prof.id],
      )
      if (addrRes.rows[0]) {
        enderecoConsultorio = {
          nome_local: addrRes.rows[0].nome_local,
          endereco_completo: addrRes.rows[0].endereco_completo,
        }
      }
    }

    const especialidades = Array.isArray(prof.pagina_publica_especialidades)
      ? prof.pagina_publica_especialidades
          .map((item) => (typeof item === 'string' ? item.trim() : ''))
          .filter((item) => item.length > 0)
          .slice(0, 12)
      : []

    const agendamentoSlugClean =
      prof.agendamento_online_ativo === true && prof.agendamento_slug?.trim()
        ? prof.agendamento_slug.trim().toLowerCase()
        : null

    return {
      status: 200,
      payload: {
        ok: true,
        perfil: {
          slug: prof.pagina_publica_slug.trim().toLowerCase(),
          nome: prof.nome.trim(),
          crp: prof.crp.trim(),
          foto_url: prof.foto_url || null,
          cor_principal: prof.cor_principal || 'azul',
          abordagem:
            prof.pagina_publica_mostrar_abordagem !== false && prof.abordagem?.trim()
              ? prof.abordagem.trim()
              : null,
          especialidades,
          bio: prof.pagina_publica_bio?.trim() || null,
          cidade: prof.pagina_publica_cidade?.trim() || null,
          atendimento_online: prof.pagina_publica_atendimento_online !== false,
          atendimento_presencial: prof.pagina_publica_atendimento_presencial === true,
          endereco_consultorio: enderecoConsultorio,
          agendamento_ativo: Boolean(agendamentoSlugClean),
          agendamento_slug: agendamentoSlugClean,
        },
      },
    }
  } catch (err) {
    console.error('[GimPsique /api/agendamento-publico] Erro ao buscar página pública:', err)
    return {
      status: 500,
      payload: { error: 'Não foi possível carregar esta página agora. Tente novamente em instantes.' },
    }
  }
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
    const slug = extractQueryParamFromReq(req, 'slug')
    const mode = extractQueryParamFromReq(req, 'mode')
    if (mode === 'perfil') {
      const result = await executarPaginaPublicaPerfilGet({
        slug,
        databaseUrl: process.env.DATABASE_URL,
      })
      sendJson(res, result.status, result.payload)
      return
    }

    const result = await executarAgendamentoPublicoGet({
      slug,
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

    const result = await executarAgendamentoPublicoPost({
      req,
      body,
      databaseUrl: process.env.DATABASE_URL,
    })
    sendJson(res, result.status, result.payload)
    return
  }

  sendJson(res, 405, { error: 'Método não permitido. Use GET ou POST.' })
}
