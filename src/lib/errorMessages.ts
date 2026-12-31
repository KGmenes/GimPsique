export const DEFAULT_FRIENDLY_ERROR =
  'Não consegui concluir agora. Tente de novo em instantes. Se continuar, fale com o suporte.'

const TECHNICAL_ERROR_PATTERNS: RegExp[] = [
  /permission denied/i,
  /\bfor schema\b/i,
  /\bfor table\b/i,
  /\bfor relation\b/i,
  /\bfor function\b/i,
  /\bsqlstate\b/i,
  /\bpgrst\d*\b/i,
  /\bpostgres(?:ql)?\b/i,
  /\bsyntax error\b/i,
  /\bviolates\b/i,
  /\bduplicate key\b/i,
  /\bnull value in column\b/i,
  /\bforeign key\b/i,
  /\bcould not find\b/i,
  /\bschema cache\b/i,
  /\brelation\s+"[^"]+"/i,
  /\bcolumn\s+"[^"]+"/i,
  /\brow-level security\b/i,
  /\btrigger\b/i,
  /\bjwt\b/i,
  /\bfailed to fetch\b/i,
  /\bnetworkerror\b/i,
  /\bload failed\b/i,
  /\btypeerror\b/i,
  /\breferenceerror\b/i,
  /\bunexpected token\b/i,
  /\binternal server error\b/i,
  /\bbad gateway\b/i,
  /\bservice unavailable\b/i,
  /\beconnrefused\b/i,
  /\benotfound\b/i,
  /\bauth\.[a-z_]+/i,
  /\bpublic\.[a-z_]+/i,
  /\bpg_[a-z_]+/i,
  /\binvalid input syntax\b/i,
  /\bcannot read propert/i,
  /\bis not a function\b/i,
  /\bpublic_profiles\b/i,
  /\bstack trace\b/i,
  /\bhttp\s*5\d\d\b/i,
]

export function isTechnicalErrorText(message: string): boolean {
  return TECHNICAL_ERROR_PATTERNS.some((pattern) => pattern.test(message))
}

/**
 * Converte qualquer erro técnico (banco, tabela, schema, inglês, rede) em uma
 * mensagem simples em português para o usuário. O detalhe técnico vai só para o console.
 */
export function humanizeErrorMessage(
  err: unknown,
  fallback: string = DEFAULT_FRIENDLY_ERROR,
): string {
  const raw =
    typeof err === 'string'
      ? err.trim()
      : err instanceof Error
        ? err.message.trim()
        : ''

  if (!raw) return fallback

  if (isTechnicalErrorText(raw)) {
    console.error('[GimPsique detalhe técnico oculto da tela]:', raw)
    return fallback
  }

  return raw
}
