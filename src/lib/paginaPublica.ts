import { SITE_CONFIG } from '@/config/siteConfig'

export const RESERVED_PUBLIC_PROFILE_SLUGS = new Set([
  'agenda',
  'pacientes',
  'financeiro',
  'relatorio-mensal',
  'colaboradores',
  'clinica',
  'configuracoes',
  'cantinho-ludico',
  'mundo-da-psicologia',
  'seedmkt',
  'vitrine-digital',
  'admin',
  'login',
  'cadastro',
  'esqueci-senha',
  'redefinir-senha',
  'confirmar-email',
  'agendar',
  'confirmar',
  'convite-clinica',
  'jogos',
  'termos',
  'privacidade',
  'seguranca',
  'quem-faz',
  'agenda-para-psicologos',
  'receita-saude-psicologos',
  'prontuario-psicologico-online',
  'cobranca-pacientes-psicologia',
  'api',
  'assets',
  'brand',
  'videos',
  'suporte',
  'ajuda',
  'planos',
  'precos',
  'sobre',
  'contato',
  'blog',
  'app',
  'sistema',
  'dashboard',
  'auth',
  'logout',
  'sair',
  'entrar',
  'criar-conta',
  'perfil',
  'psicologo',
  'psicologa',
  'gimpsique',
  'robots.txt',
  'sitemap.xml',
  'favicon.ico',
])

export const ESPECIALIDADES_SUGERIDAS = [
  'Ansiedade',
  'Depressão',
  'Estresse e esgotamento',
  'Autoconhecimento',
  'Relacionamentos',
  'Autoestima',
  'Luto',
  'Transições de carreira',
  'Infância e adolescência',
  'Orientação parental',
  'Casal e família',
  'TEA e neurodiversidade',
  'TDAH',
  'Avaliação psicológica',
] as const

export function sanitizePublicProfileSlug(input: string): string {
  const normalized = input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 54)
    .replace(/-+$/, '')

  if (normalized.length < 3) return ''
  if (RESERVED_PUBLIC_PROFILE_SLUGS.has(normalized)) {
    return `${normalized.slice(0, 44)}-psicologia`
  }
  return normalized
}

export function buildPublicProfileUrl(slug: string): string {
  const clean = slug.trim().toLowerCase()
  const rawOrigin =
    typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin
      : SITE_CONFIG.siteUrl
  const origin = rawOrigin.replace(/\/+$/, '')
  return `${origin}/${encodeURIComponent(clean)}`
}

export function buildPublicProfileDisplayUrl(slug: string): string {
  const clean = slug.trim().toLowerCase()
  return `gimpsique.com.br/${clean}`
}
