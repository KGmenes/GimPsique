import { clsx, type ClassValue } from 'clsx'
import { twMerge } from 'tailwind-merge'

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
  return age >= 0 && age <= 130 ? age : null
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

  const currentYear = new Date().getFullYear()
  if (year < 1900 || year > currentYear + 1 || month < 1 || month > 12 || day < 1 || day > 31) {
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

export function formatCurrency(value: number): string {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  }).format(Number.isFinite(value) ? value : 0)
}

export function getInitials(name: string): string {
  const parts = name
    .trim()
    .split(/\s+/)
    .filter(Boolean)
  if (parts.length === 0) return 'GP'
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase()
}

export function getGreetingByHour(date = new Date()): string {
  const hour = date.getHours()
  if (hour < 12) return 'Bom dia'
  if (hour < 18) return 'Boa tarde'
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
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(isoString))
}

export function formatShortDatePtBr(isoOrDate: string): string {
  const date = isoOrDate.length === 10 ? new Date(`${isoOrDate}T12:00:00`) : new Date(isoOrDate)
  return new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(date)
}

export function buildWhatsAppUrl(phone: string | null | undefined, message: string): string | null {
  if (!phone) return null
  const digits = phone.replace(/\D/g, '')
  if (digits.length < 10) return null
  const normalized = digits.startsWith('55') ? digits : `55${digits}`
  return `https://wa.me/${normalized}?text=${encodeURIComponent(message)}`
}
