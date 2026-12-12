import { clsx, type ClassValue } from 'clsx'
import { twMerge } from 'tailwind-merge'

export const MAX_SESSION_VALUE = 100_000
export const MAX_TRANSACTION_VALUE = 1_000_000

/**
 * Normaliza texto para buscas sem diferenciar acentos, apóstrofos ou maiúsculas/minúsculas.
 * Exemplo: "José d'Ávila" -> "jose davila"
 */
export function normalizeSearchText(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/['’`´]/g, '')
    .toLowerCase()
    .trim()
}

/**
 * Faz o parse de valores monetários no formato brasileiro (ponto = milhar, vírgula = decimal)
 * ou decimal simples com ponto.
 * Exemplos:
 *  - "1.234,56" -> 1234.56
 *  - "1.200" -> 1200
 *  - "250,50" -> 250.5
 *  - "250.50" -> 250.5
 *  - "R$ 2.500,00" -> 2500
 */
export function parseBrazilianCurrency(raw: string): number | null {
  const cleaned = raw
    .replace(/R\$/gi, '')
    .replace(/\s+/g, '')
    .trim()
  if (!cleaned) return null

  // Permite apenas dígitos, ponto, vírgula e sinal inicial opcional
  if (!/^-?[\d.,]+$/.test(cleaned)) return null

  const isNegative = cleaned.startsWith('-')
  const unsigned = isNegative ? cleaned.slice(1) : cleaned
  if (!unsigned) return null

  const hasComma = unsigned.includes(',')
  const hasDot = unsigned.includes('.')

  let normalized: string
  if (hasComma && hasDot) {
    const lastComma = unsigned.lastIndexOf(',')
    const lastDot = unsigned.lastIndexOf('.')
    if (lastComma > lastDot) {
      // Formato brasileiro: 1.234,56
      normalized = unsigned.replace(/\./g, '').replace(',', '.')
    } else {
      // Formato US: 1,234.56
      normalized = unsigned.replace(/,/g, '')
    }
  } else if (hasComma) {
    // Apenas vírgula: se múltiplas vírgulas com grupos de 3 dígitos (ex.: 1,234,567), milhar; senão decimal
    const parts = unsigned.split(',')
    if (parts.length > 2) {
      normalized = parts.join('')
    } else {
      normalized = `${parts[0]}.${parts[1]}`
    }
  } else if (hasDot) {
    // Apenas ponto: padrão brasileiro de milhar (ex.: 1.200 ou 1.234.567) vs decimal (ex.: 150.50, 0.001)
    if (/^\d{1,3}(\.\d{3})+$/.test(unsigned)) {
      normalized = unsigned.replace(/\./g, '')
    } else {
      const parts = unsigned.split('.')
      if (parts.length > 2) {
        normalized = parts.join('')
      } else {
        normalized = unsigned
      }
    }
  } else {
    normalized = unsigned
  }

  const parsed = Number.parseFloat(isNegative ? `-${normalized}` : normalized)
  return Number.isFinite(parsed) ? parsed : null
}

/**
 * Formata número para exibição editável em padrão brasileiro (ex.: 1234.56 -> "1.234,56").
 */
export function formatMonetaryInputBr(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return ''
  return new Intl.NumberFormat('pt-BR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value)
}

/**
 * Valida valor monetário em formato brasileiro (1.234,56) com arredondamento explícito
 * para 2 casas decimais e mensagem clara em português.
 */
export function validateMonetaryValue(
  raw: string,
  maxAllowed = MAX_SESSION_VALUE,
  options?: { disallowZero?: boolean },
): { value: number | null; wasRounded?: boolean; error: string | null } {
  const trimmed = raw.trim()
  if (!trimmed) return { value: null, error: null }

  const parsed = parseBrazilianCurrency(trimmed)
  if (parsed === null) {
    return {
      value: null,
      error: 'Informe um valor numérico válido (ex.: 180,00 ou 1.234,56).',
    }
  }
  if (parsed < 0) {
    return { value: null, error: 'O valor não pode ser negativo.' }
  }
  if (parsed > maxAllowed) {
    return {
      value: null,
      error: 'Este valor parece alto demais. Confira se digitou certo.',
    }
  }

  const rounded = Math.round(parsed * 100) / 100
  const wasRounded = Math.abs(parsed - rounded) > 1e-9

  if (options?.disallowZero) {
    if (parsed <= 0 || rounded < 0.01) {
      return {
        value: null,
        error: 'Informe um valor de pelo menos R$ 0,01.',
      }
    }
  } else if (parsed > 0 && rounded < 0.01) {
    return {
      value: null,
      error: 'Valor menor que R$ 0,01. Informe R$ 0,00 (gratuito) ou pelo menos R$ 0,01.',
    }
  }

  return { value: rounded, wasRounded, error: null }
}

/**
 * Valida formato básico de e-mail.
 */
export function isValidEmail(raw: string): boolean {
  const trimmed = raw.trim()
  if (!trimmed) return false
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(trimmed)
}

/**
 * Valida telefone/WhatsApp brasileiro: DDD (11 a 99) + 8 ou 9 dígitos (10 ou 11 dígitos no total).
 */
export function isValidPhoneBr(raw: string): boolean {
  const digits = raw.replace(/\D/g, '')
  if (digits.length !== 10 && digits.length !== 11) return false
  const ddd = Number.parseInt(digits.slice(0, 2), 10)
  if (ddd < 11 || ddd > 99) return false
  if (/^(\d)\1+$/.test(digits)) return false
  return true
}

export const CLINIC_TIMEZONE = 'America/Sao_Paulo'

/**
 * Retorna YYYY-MM-DD no fuso oficial do consultório (America/Sao_Paulo),
 * evitando que sessões às 23:59 caiam no dia/mês seguinte em UTC.
 */
export function toSaoPauloDateIso(isoOrDate: string | Date): string {
  if (typeof isoOrDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(isoOrDate.trim())) {
    return isoOrDate.trim()
  }
  const dt = typeof isoOrDate === 'string' ? new Date(isoOrDate) : isoOrDate
  if (Number.isNaN(dt.getTime())) return ''
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: CLINIC_TIMEZONE,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(dt)
    const y = parts.find((p) => p.type === 'year')?.value
    const m = parts.find((p) => p.type === 'month')?.value
    const d = parts.find((p) => p.type === 'day')?.value
    if (y && m && d) return `${y}-${m}-${d}`
  } catch {
    // fallback local calendar date
  }
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}`
}

export function getTodaySaoPauloIso(): string {
  return toSaoPauloDateIso(new Date())
}

/**
 * Retorna { year, month (0-11), day } da data no fuso America/Sao_Paulo.
 */
export function getSaoPauloDateParts(isoOrDate: string | Date): {
  year: number
  month: number
  day: number
} | null {
  const iso = toSaoPauloDateIso(isoOrDate)
  const match = iso.match(/^(\d{4})-(\d{2})-(\d{2})$/)
  if (!match) return null
  return {
    year: Number.parseInt(match[1], 10),
    month: Number.parseInt(match[2], 10) - 1,
    day: Number.parseInt(match[3], 10),
  }
}

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

export function formatCrp(raw: string): string {
  const digits = raw.replace(/\D/g, '').slice(0, 8)
  if (digits.length <= 2) return digits
  return `${digits.slice(0, 2)}/${digits.slice(2)}`
}

export function formatCpf(raw: string): string {
  const digits = raw.replace(/\D/g, '').slice(0, 11)
  if (digits.length <= 3) return digits
  if (digits.length <= 6) return `${digits.slice(0, 3)}.${digits.slice(3)}`
  if (digits.length <= 9) return `${digits.slice(0, 3)}.${digits.slice(3, 6)}.${digits.slice(6)}`
  return `${digits.slice(0, 3)}.${digits.slice(3, 6)}.${digits.slice(6, 9)}-${digits.slice(9)}`
}

/**
 * Valida CPF brasileiro verificando 11 dígitos, rejeitando sequências repetidas
 * (ex.: 000.000.000-00) e conferindo ambos os dígitos verificadores.
 */
export function isValidCpf(raw: string): boolean {
  const digits = raw.replace(/\D/g, '')
  if (digits.length !== 11) return false
  if (/^(\d)\1{10}$/.test(digits)) return false

  let sum = 0
  for (let i = 0; i < 9; i += 1) {
    sum += Number.parseInt(digits[i], 10) * (10 - i)
  }
  let remainder = (sum * 10) % 11
  if (remainder === 10) remainder = 0
  if (remainder !== Number.parseInt(digits[9], 10)) return false

  sum = 0
  for (let i = 0; i < 10; i += 1) {
    sum += Number.parseInt(digits[i], 10) * (11 - i)
  }
  remainder = (sum * 10) % 11
  if (remainder === 10) remainder = 0
  return remainder === Number.parseInt(digits[10], 10)
}

export function formatPhoneBr(raw: string): string {
  const digits = raw.replace(/\D/g, '').slice(0, 11)
  if (digits.length === 0) return ''
  if (digits.length <= 2) return `(${digits}`
  if (digits.length <= 6) return `(${digits.slice(0, 2)}) ${digits.slice(2)}`
  if (digits.length <= 10) {
    return `(${digits.slice(0, 2)}) ${digits.slice(2, 6)}-${digits.slice(6)}`
  }
  return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7)}`
}

/**
 * Converte entradas numéricas ou parciais para formato HH:MM.
 * Exemplos: "6" -> "06:00", "630" -> "06:30", "23" -> "23:00", "2230" -> "22:30"
 */
export function formatTimeShortcut(raw: string): string {
  const cleaned = raw.trim()
  if (!cleaned) return ''

  if (cleaned.includes(':')) {
    const [hPart, mPart = '0'] = cleaned.split(':')
    const hours = Math.min(23, Math.max(0, Number.parseInt(hPart.replace(/\D/g, ''), 10) || 0))
    const mins = Math.min(59, Math.max(0, Number.parseInt(mPart.replace(/\D/g, ''), 10) || 0))
    return `${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')}`
  }

  const digits = cleaned.replace(/\D/g, '')
  if (!digits) return ''

  let hours = 0
  let mins = 0

  if (digits.length <= 2) {
    hours = Number.parseInt(digits, 10)
    mins = 0
  } else if (digits.length === 3) {
    hours = Number.parseInt(digits.slice(0, 1), 10)
    mins = Number.parseInt(digits.slice(1, 3), 10)
  } else {
    hours = Number.parseInt(digits.slice(0, 2), 10)
    mins = Number.parseInt(digits.slice(2, 4), 10)
  }

  hours = Math.min(23, Math.max(0, hours))
  mins = Math.min(59, Math.max(0, mins))

  return `${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')}`
}

export function calculateAge(birthDate: string | null | undefined): number | null {
  if (!birthDate) return null
  const parsed = new Date(`${birthDate.slice(0, 10)}T12:00:00`)
  if (Number.isNaN(parsed.getTime())) return null

  const today = new Date()
  let age = today.getFullYear() - parsed.getFullYear()
  const monthDiff = today.getMonth() - parsed.getMonth()
  if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < parsed.getDate())) {
    age -= 1
  }
  return age >= 0 && age <= 200 ? age : null
}

/**
 * Converte data ISO (YYYY-MM-DD) para formato brasileiro (dd/mm/aaaa).
 */
export function isoDateToBr(iso: string | null | undefined): string {
  if (!iso) return ''
  const match = iso.trim().match(/^(\d{4})-(\d{2})-(\d{2})/)
  if (!match) return ''
  return `${match[3]}/${match[2]}/${match[1]}`
}

/**
 * Formata digitação ou texto colado (ex.: "15/03/1990", "15031990", "1990-03-15")
 * para máscara dd/mm/aaaa.
 */
export function formatDateBrInput(raw: string): string {
  const trimmed = raw.trim()
  const isoMatch = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})$/)
  if (isoMatch) {
    return `${isoMatch[3]}/${isoMatch[2]}/${isoMatch[1]}`
  }

  const digits = trimmed.replace(/\D/g, '').slice(0, 8)
  if (digits.length <= 2) return digits
  if (digits.length <= 4) return `${digits.slice(0, 2)}/${digits.slice(2)}`
  return `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4)}`
}

/**
 * Valida e converte data brasileira (dd/mm/aaaa) ou ISO (YYYY-MM-DD) para ISO (YYYY-MM-DD).
 * Retorna null se incompleta ou calendário inválido (ex.: 31/02/1990).
 */
export function parseDateBrToIso(raw: string | null | undefined): string | null {
  if (!raw) return null
  const trimmed = raw.trim()
  if (!trimmed) return null

  let day: number
  let month: number
  let year: number

  const brMatch = trimmed.match(/^(\d{2})\/(\d{2})\/(\d{4})$/)
  const isoMatch = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})$/)

  if (brMatch) {
    day = Number.parseInt(brMatch[1], 10)
    month = Number.parseInt(brMatch[2], 10)
    year = Number.parseInt(brMatch[3], 10)
  } else if (isoMatch) {
    year = Number.parseInt(isoMatch[1], 10)
    month = Number.parseInt(isoMatch[2], 10)
    day = Number.parseInt(isoMatch[3], 10)
  } else {
    return null
  }

  if (year < 1850 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) {
    return null
  }

  const check = new Date(year, month - 1, day)
  if (
    check.getFullYear() !== year ||
    check.getMonth() !== month - 1 ||
    check.getDate() !== day
  ) {
    return null
  }

  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
}

/**
 * Formata ISO/Date para data e hora brasileira "dd/mm/aaaa hh:mm".
 */
export function isoDateTimeToBr(isoOrDate: string | Date | null | undefined): string {
  if (!isoOrDate) return ''
  const date = typeof isoOrDate === 'string' ? new Date(isoOrDate) : isoOrDate
  if (Number.isNaN(date.getTime())) return ''
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${pad(date.getDate())}/${pad(date.getMonth() + 1)}/${date.getFullYear()} ${pad(
    date.getHours(),
  )}:${pad(date.getMinutes())}`
}

/**
 * Formata digitação ou texto colado (ex.: "14/12/2026 10:00", "2026-12-14T10:00", "141220261000")
 * para máscara "dd/mm/aaaa hh:mm".
 */
export function formatDateTimeBrInput(raw: string): string {
  const trimmed = raw.trim()
  const isoMatch = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})[T\s](\d{2}):(\d{2})/)
  if (isoMatch) {
    return `${isoMatch[3]}/${isoMatch[2]}/${isoMatch[1]} ${isoMatch[4]}:${isoMatch[5]}`
  }

  const digits = trimmed.replace(/\D/g, '').slice(0, 12)
  if (digits.length <= 2) return digits
  if (digits.length <= 4) return `${digits.slice(0, 2)}/${digits.slice(2)}`
  if (digits.length <= 8) return `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4)}`
  if (digits.length <= 10) {
    return `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4, 8)} ${digits.slice(8)}`
  }
  return `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4, 8)} ${digits.slice(
    8,
    10,
  )}:${digits.slice(10)}`
}

/**
 * Formata digitação/colagem de horário para máscara "hh:mm" sem bagunçar os dígitos.
 * Exemplos: "0900" -> "09:00", "9:00" -> "9:00", "0300" -> "03:00".
 */
export function formatTimeBrInput(raw: string): string {
  const cleaned = raw.trim()
  if (!cleaned) return ''

  if (cleaned.includes(':')) {
    const parts = cleaned.split(':')
    const h = parts[0].replace(/\D/g, '').slice(0, 2)
    const m = (parts[1] ?? '').replace(/\D/g, '').slice(0, 2)
    return `${h}:${m}`
  }

  const digits = cleaned.replace(/\D/g, '').slice(0, 4)
  if (digits.length <= 2) return digits
  return `${digits.slice(0, 2)}:${digits.slice(2)}`
}

/**
 * Faz parse rigoroso de horário ("09:00", "9:00", "0900", "9") retornando { hour, minute } ou null.
 */
export function parseTimeBr(raw: string | null | undefined): { hour: number; minute: number } | null {
  if (!raw) return null
  const cleaned = raw.trim()
  if (!cleaned) return null

  let hour: number
  let minute: number

  const colonMatch = cleaned.match(/^(\d{1,2}):(\d{1,2})$/)
  if (colonMatch) {
    hour = Number.parseInt(colonMatch[1], 10)
    minute = Number.parseInt(colonMatch[2], 10)
  } else {
    const digits = cleaned.replace(/\D/g, '')
    if (!digits || digits.length > 4) return null
    if (digits.length <= 2) {
      hour = Number.parseInt(digits, 10)
      minute = 0
    } else if (digits.length === 3) {
      hour = Number.parseInt(digits.slice(0, 1), 10)
      minute = Number.parseInt(digits.slice(1, 3), 10)
    } else {
      hour = Number.parseInt(digits.slice(0, 2), 10)
      minute = Number.parseInt(digits.slice(2, 4), 10)
    }
  }

  if (hour < 0 || hour > 23 || minute < 0 || minute > 59) return null
  return { hour, minute }
}

/**
 * Faz parse de "dd/mm/aaaa hh:mm" (ou ISO "YYYY-MM-DDTHH:mm") em Date local validando calendário e hora.
 */
export function parseDateTimeBrToDate(raw: string | null | undefined): Date | null {
  if (!raw) return null
  const trimmed = raw.trim()
  if (!trimmed) return null

  let day: number
  let month: number
  let year: number
  let hour: number
  let minute: number

  const brMatch = trimmed.match(/^(\d{2})\/(\d{2})\/(\d{4})[\s,]+(?:às\s+)?(\d{1,2}):(\d{2})$/i)
  const isoMatch = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})[T\s](\d{1,2}):(\d{2})/)

  if (brMatch) {
    day = Number.parseInt(brMatch[1], 10)
    month = Number.parseInt(brMatch[2], 10)
    year = Number.parseInt(brMatch[3], 10)
    hour = Number.parseInt(brMatch[4], 10)
    minute = Number.parseInt(brMatch[5], 10)
  } else if (isoMatch) {
    year = Number.parseInt(isoMatch[1], 10)
    month = Number.parseInt(isoMatch[2], 10)
    day = Number.parseInt(isoMatch[3], 10)
    hour = Number.parseInt(isoMatch[4], 10)
    minute = Number.parseInt(isoMatch[5], 10)
  } else {
    return null
  }

  if (
    year < 1900 ||
    year > 2100 ||
    month < 1 ||
    month > 12 ||
    day < 1 ||
    day > 31 ||
    hour < 0 ||
    hour > 23 ||
    minute < 0 ||
    minute > 59
  ) {
    return null
  }

  const parsed = new Date(year, month - 1, day, hour, minute, 0, 0)
  if (
    parsed.getFullYear() !== year ||
    parsed.getMonth() !== month - 1 ||
    parsed.getDate() !== day ||
    parsed.getHours() !== hour ||
    parsed.getMinutes() !== minute
  ) {
    return null
  }

  return parsed
}

export function formatCurrency(value: number): string {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  }).format(Number.isFinite(value) ? value : 0)
}

export function getInitials(name: string): string {
  const letterWords = name
    .trim()
    .split(/\s+/)
    .map((part) => part.replace(/[^A-Za-zÀ-ÿ]/g, ''))
    .filter(Boolean)

  if (letterWords.length === 0) return 'GP'
  if (letterWords.length === 1) return letterWords[0].slice(0, 2).toUpperCase()
  return `${letterWords[0][0]}${letterWords[letterWords.length - 1][0]}`.toUpperCase()
}

export function getGreetingByHour(date = new Date()): string {
  const hour = date.getHours()
  if (hour >= 5 && hour < 12) return 'Bom dia'
  if (hour >= 12 && hour < 18) return 'Boa tarde'
  return 'Boa noite'
}

export function formatFullDatePtBr(date = new Date()): string {
  const formatted = new Intl.DateTimeFormat('pt-BR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(date)
  return formatted.charAt(0).toUpperCase() + formatted.slice(1)
}

export function formatTimePtBr(isoString: string): string {
  return new Intl.DateTimeFormat('pt-BR', {
    timeZone: CLINIC_TIMEZONE,
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(isoString))
}

export function formatShortDatePtBr(isoOrDate: string): string {
  if (/^\d{4}-\d{2}-\d{2}$/.test(isoOrDate)) {
    const [y, m, d] = isoOrDate.split('-')
    return `${d}/${m}/${y}`
  }
  return new Intl.DateTimeFormat('pt-BR', {
    timeZone: CLINIC_TIMEZONE,
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(new Date(isoOrDate))
}

export function buildWhatsAppUrl(phone: string | null | undefined, message: string): string | null {
  if (!phone) return null
  const digits = phone.replace(/\D/g, '')
  if (digits.length < 10) return null
  const normalized = digits.startsWith('55') ? digits : `55${digits}`
  return `https://wa.me/${normalized}?text=${encodeURIComponent(message)}`
}
