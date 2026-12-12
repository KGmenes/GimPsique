export interface PasswordChecks {
  minLength: boolean
  hasLetter: boolean
  hasNumber: boolean
  hasSymbol: boolean
  notWeakPattern: boolean
}

export interface PasswordStrengthResult {
  score: number // 0..4
  label: string
  barClass: string
  valid: boolean
  reason: string | null
  checks: PasswordChecks
}

const COMMON_WEAK_TOKENS = [
  '123456789',
  '1234567890',
  '987654321',
  '0123456789',
  '0987654321',
  '12345678',
  '87654321',
  'senha123',
  'senha1234',
  'minhasenha',
  'password',
  'password1',
  'qwerty',
  'qwertyui',
  'qwertyuiop',
  'asdfgh',
  'asdfghjk',
  'zxcvbn',
  'zxcvbnm',
  'admin123',
  'administrador',
  'gimpsique',
  'psicologo',
  'psicologa',
  'psicologia',
  'consultorio',
  'mudar123',
  'teste123',
  'abc12345',
  'abcdefghi',
  'iloveyou',
  'letmein',
  'welcome',
]

function hasObviousSequence(password: string): boolean {
  const lower = password.toLowerCase()
  const keyboardRows = [
    '0123456789',
    '9876543210',
    'abcdefghijklmnopqrstuvwxyz',
    'zyxwvutsrqponmlkjihgfedcba',
    'qwertyuiop',
    'poiuytrewq',
    'asdfghjkl',
    'lkjhgfdsa',
    'zxcvbnm',
    'mnbvcxz',
  ]

  for (const row of keyboardRows) {
    for (let i = 0; i <= row.length - 5; i += 1) {
      const slice = row.slice(i, i + 5)
      if (lower.includes(slice)) return true
    }
  }

  return false
}

export function isWeakOrCommonPassword(password: string): boolean {
  if (!password) return true
  const lower = password.toLowerCase()
  const compact = lower.replace(/[^a-z0-9]/g, '')

  // Apenas números ou apenas letras
  if (/^\d+$/.test(password) || /^[a-zA-Z]+$/.test(password)) return true

  // Todos os caracteres iguais ou baixa entropia (< 4 caracteres distintos)
  if (/^(.)\1+$/.test(password)) return true
  if (new Set(lower).size < 4) return true

  // Sequências longas repetidas (ex.: "123123123", "abcabcabc")
  if (/^(.{1,3})\1{2,}$/.test(compact)) return true

  // Senhas comuns conhecidas
  for (const token of COMMON_WEAK_TOKENS) {
    if (lower === token || compact === token || compact.includes(token)) {
      return true
    }
  }

  // Sequências óbvias de 5+ caracteres (ex.: 12345, abcde, qwert)
  if (hasObviousSequence(password)) return true

  return false
}

export function evaluatePasswordStrength(password: string): PasswordStrengthResult {
  const checks: PasswordChecks = {
    minLength: password.length >= 9,
    hasLetter: /[A-Za-zÀ-ÿ]/.test(password),
    hasNumber: /\d/.test(password),
    hasSymbol: /[^A-Za-zÀ-ÿ0-9\s]/.test(password),
    notWeakPattern: password.length > 0 && !isWeakOrCommonPassword(password),
  }

  if (!password) {
    return {
      score: 0,
      label: '',
      barClass: 'bg-slate-200',
      valid: false,
      reason: 'Informe uma senha segura com no mínimo 9 caracteres.',
      checks,
    }
  }

  if (!checks.minLength) {
    return {
      score: 1,
      label: 'Senha muito curta (mínimo 9 caracteres)',
      barClass: 'bg-rose-500',
      valid: false,
      reason:
        'A senha deve ter no mínimo 9 caracteres, misturando letras, números e um símbolo (ex.: @, #, !).',
      checks,
    }
  }

  if (!checks.notWeakPattern) {
    return {
      score: 1,
      label: 'Senha muito fraca (sequência ou padrão comum)',
      barClass: 'bg-rose-500',
      valid: false,
      reason:
        'Esta senha usa uma sequência óbvia ou combinação comum. Misture letras, números e pelo menos um símbolo (ex.: @, #, !).',
      checks,
    }
  }

  if (!checks.hasLetter || !checks.hasNumber || !checks.hasSymbol) {
    const missing: string[] = []
    if (!checks.hasLetter) missing.push('letras')
    if (!checks.hasNumber) missing.push('números')
    if (!checks.hasSymbol) missing.push('um símbolo (ex.: @, #, !)')

    return {
      score: 1,
      label: 'Senha fraca',
      barClass: 'bg-rose-500',
      valid: false,
      reason: `Para sua segurança, sua senha precisa incluir ${missing.join(', ')}.`,
      checks,
    }
  }

  const hasUpperAndLower = /[A-Z]/.test(password) && /[a-z]/.test(password)
  if (password.length >= 12 && hasUpperAndLower) {
    return {
      score: 4,
      label: 'Senha forte',
      barClass: 'bg-emerald-600',
      valid: true,
      reason: null,
      checks,
    }
  }

  return {
    score: 3,
    label: 'Senha boa',
    barClass: 'bg-blue-600',
    valid: true,
    reason: null,
    checks,
  }
}

export function validateNewPassword(password: string): {
  valid: boolean
  reason: string | null
} {
  const res = evaluatePasswordStrength(password)
  return { valid: res.valid, reason: res.reason }
}
