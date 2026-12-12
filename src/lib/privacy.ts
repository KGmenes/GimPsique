import { formatCurrency, getInitials } from '@/lib/utils'

export const PRIVACY_PATIENT_PLACEHOLDER = 'Paciente oculto'
export const PRIVACY_CLINICAL_PLACEHOLDER = 'Conteúdo clínico oculto'
export const PRIVACY_CURRENCY_PLACEHOLDER = 'R$ •••,••'

export function maskPatientName(privacyMode: boolean, name: string | null | undefined): string {
  if (privacyMode) return PRIVACY_PATIENT_PLACEHOLDER
  return name?.trim() || 'Paciente'
}

export function maskInitials(privacyMode: boolean, name: string | null | undefined): string {
  if (privacyMode) return '••'
  return getInitials(name ?? '')
}

export function maskClinicalText(
  privacyMode: boolean,
  text: string | null | undefined,
  placeholder = PRIVACY_CLINICAL_PLACEHOLDER,
): string {
  if (privacyMode) return placeholder
  return text ?? ''
}

export function maskCurrency(privacyMode: boolean, value: number): string {
  if (privacyMode) return PRIVACY_CURRENCY_PLACEHOLDER
  return formatCurrency(value)
}
