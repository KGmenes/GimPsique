import { getAuthBearerToken } from '@/lib/neon'

export interface ThamiUsoDiario {
  dataRef: string
  usadas: number
  limite: number
  restantes: number
  avisoPertoDoLimite: boolean
}

export interface ThamiActionLink {
  label: string
  href: string
  kind: 'whatsapp' | 'route'
  previewText?: string
}

export interface ThamiPendingAction {
  id: string
  tipoAcao: string
  resumoConfirmacao: string
  expiresAt: string
}

export interface ThamiActionLog {
  id: string
  tipoAcao: string
  resumo: string
  createdAt: string
}

export interface ThamiMessage {
  id: string
  role: 'user' | 'assistant'
  text: string
  timestamp: string
  links?: ThamiActionLink[]
  isOfflineError?: boolean
  whatsappSupportUrl?: string
}

export interface ContextoTelaThamiInput {
  rota_atual: string
  pagina_titulo: string
  primeiro_nome: string | null
  abordagem: string | null
  tem_crp: boolean
  modo_privacidade_ativo: boolean
}

export interface ThamiResponsePayload {
  ok: boolean
  reply?: string
  links?: ThamiActionLink[]
  pendingAction?: ThamiPendingAction | null
  usoDiario?: ThamiUsoDiario
  recentActions?: ThamiActionLog[]
  recentMessages?: ThamiMessage[]
  manualVersion?: string
  manualDate?: string
  limitReached?: boolean
  offline?: boolean
  whatsappUrl?: string
  error?: string
}

function redactAccidentalPii(text: string): string {
  return text
    .replace(/\b\d{3}\.?\d{3}\.?\d{3}-?\d{2}\b/g, '[CPF_OMITIDO]')
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, '[EMAIL_OMITIDO]')
    .replace(/(?:\+?55\s?)?(?:\(?\d{2}\)?\s?)?9?\d{4}-?\d{4}\b/g, '[TELEFONE_OMITIDO]')
}

async function callThamiEndpoint(body: Record<string, unknown>): Promise<ThamiResponsePayload> {
  const token = await getAuthBearerToken()
  if (!token) {
    throw new Error('Sua sessão expirou. Faça login novamente para continuar conversando com a Thami.')
  }

  const response = await fetch('/api/suporte-thami', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(body),
  })

  const rawText = await response.text()
  let parsed: ThamiResponsePayload | null = null
  try {
    parsed = rawText ? (JSON.parse(rawText) as ThamiResponsePayload) : null
  } catch {
    throw new Error('Ops! Recebi uma resposta inesperada do servidor. Tente novamente em instantes.')
  }

  if (!response.ok || !parsed) {
    return {
      ok: false,
      error:
        parsed?.error ||
        'Estou fora do ar um pouquinho agora. Tente novamente em instantes ou chame o suporte no WhatsApp.',
      usoDiario: parsed?.usoDiario,
      limitReached: parsed?.limitReached,
      offline: parsed?.offline ?? response.status >= 500,
      whatsappUrl: parsed?.whatsappUrl,
    }
  }

  return parsed
}

export async function consultarStatusThami(): Promise<ThamiResponsePayload> {
  return callThamiEndpoint({ acao: 'consultar_status' })
}

export async function limparConversaThami(): Promise<ThamiResponsePayload> {
  return callThamiEndpoint({ acao: 'limpar_conversa' })
}

export async function confirmarAcaoThami(pendingId: string): Promise<ThamiResponsePayload> {
  return callThamiEndpoint({ acao: 'confirmar_acao', pendingId })
}

export async function cancelarAcaoThami(pendingId: string): Promise<ThamiResponsePayload> {
  return callThamiEndpoint({ acao: 'cancelar_acao', pendingId })
}

export async function enviarMensagemThami(params: {
  mensagem: string
  historico: Pick<ThamiMessage, 'role' | 'text'>[]
  contextoTela: ContextoTelaThamiInput
}): Promise<ThamiResponsePayload> {
  return callThamiEndpoint({
    acao: 'conversar',
    mensagem: redactAccidentalPii(params.mensagem.trim()),
    historico: params.historico.slice(-10).map((item) => ({
      role: item.role,
      text: redactAccidentalPii(item.text),
    })),
    contextoTela: params.contextoTela,
  })
}
