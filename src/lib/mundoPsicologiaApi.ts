import { getAuthBearerToken } from '@/lib/neon'

export interface MundoNoticia {
  id: string
  fonte_id: string
  fonte_nome: string
  fonte_site_url: string
  link_original: string
  titulo: string
  resumo: string | null
  imagem_url: string | null
  assunto: string
  idioma: 'pt' | 'en'
  publicado_em: string
}

export interface MundoFontePublica {
  id: string
  nome: string
  site_url: string
  categoria: string
  idioma: 'pt' | 'en'
  ultimo_sucesso_em: string | null
  itens_ativos: number
}

export interface MundoFonteAdmin extends MundoFontePublica {
  feed_url: string
  formato: 'rss' | 'atom'
  pais: string
  filtro_relevancia: boolean
  limite_itens: number
  ativa: boolean
  ultima_checagem_em: string | null
  parou_desde: string | null
  ultimo_erro: string | null
  itens_no_feed: number
}

export interface MundoNoticiaAdmin {
  id: string
  fonte_id: string
  fonte_nome: string
  titulo: string
  link_original: string
  assunto: string
  idioma: 'pt' | 'en'
  publicado_em: string
  status: 'ativa' | 'retirada_fonte' | 'oculta_admin'
  oculta_em: string | null
  oculta_por: string | null
  oculta_motivo: string | null
  carga_inicial: boolean
}

export interface MundoListarResponse {
  ok: boolean
  noticias: MundoNoticia[]
  assuntos: string[]
  fontes: MundoFontePublica[]
  ultimaAtualizacaoEm: string | null
  temNovidade: boolean
  quantidadeNovas: number
  ultimoVistoEm: string | null
}

export interface MundoBadgeResponse {
  ok: boolean
  temNovidade: boolean
  quantidadeNovas: number
}

export interface MundoAdminListarResponse {
  ok: boolean
  fontes: MundoFonteAdmin[]
  noticias: MundoNoticiaAdmin[]
}

export interface MundoSyncResultRow {
  fonteId: string
  nome: string
  ok: boolean
  itensNoFeed: number
  itensGravados: number
  retiradas: number
  erro?: string
}

export const MUNDO_VISTO_EVENT = 'gimpsique:mundo-psicologia-visto'

async function callMundoApi<T>(payload: Record<string, unknown>): Promise<T> {
  const token = await getAuthBearerToken()
  if (!token) {
    throw new Error('Sua sessão expirou. Faça login novamente.')
  }
  const response = await fetch('/api/mundo-psicologia', {
    method: 'POST',
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(payload),
  })
  const raw = await response.text()
  let parsed: Record<string, unknown> = {}
  try {
    parsed = raw ? (JSON.parse(raw) as Record<string, unknown>) : {}
  } catch {
    throw new Error('Recebi uma resposta inesperada do servidor. Tente novamente.')
  }
  if (!response.ok) {
    throw new Error(
      typeof parsed.error === 'string'
        ? parsed.error
        : 'Não foi possível carregar o Mundo da Psicologia agora.',
    )
  }
  return parsed as unknown as T
}

export function fetchMundoBadge(): Promise<MundoBadgeResponse> {
  return callMundoApi<MundoBadgeResponse>({ acao: 'badge' })
}

export function fetchMundoNoticias(): Promise<MundoListarResponse> {
  return callMundoApi<MundoListarResponse>({ acao: 'listar' })
}

export async function marcarMundoPsicologiaVisto(): Promise<void> {
  await callMundoApi<{ ok: boolean }>({ acao: 'marcar_visto' })
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event(MUNDO_VISTO_EVENT))
  }
}

export function fetchMundoAdminPainel(): Promise<MundoAdminListarResponse> {
  return callMundoApi<MundoAdminListarResponse>({ acao: 'listar_admin' })
}

export function atualizarFontesMundoAdmin(): Promise<{
  ok: boolean
  executado: boolean
  okCount: number
  failCount: number
  results: MundoSyncResultRow[]
}> {
  return callMundoApi({ acao: 'atualizar_fontes' })
}

export function ocultarNoticiaMundoAdmin(noticiaId: string, motivo?: string): Promise<{ ok: boolean }> {
  return callMundoApi({ acao: 'ocultar_noticia', noticiaId, motivo })
}

export function restaurarNoticiaMundoAdmin(noticiaId: string): Promise<{ ok: boolean }> {
  return callMundoApi({ acao: 'restaurar_noticia', noticiaId })
}
