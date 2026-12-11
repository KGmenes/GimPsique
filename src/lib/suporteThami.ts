import { getAuthBearerToken } from '@/lib/neon'

export interface ThamiMessage {
  id: string
  role: 'user' | 'assistant'
  text: string
  timestamp: string
}

export interface ContextoTelaThamiInput {
  rota_atual: string
  pagina_titulo: string
  primeiro_nome: string | null
  abordagem: string | null
  tem_crp: boolean
  modo_privacidade_ativo: boolean
}

function redactAccidentalPii(text: string): string {
  return text
    .replace(/\b\d{3}\.?\d{3}\.?\d{3}-?\d{2}\b/g, '[CPF_OMITIDO]')
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, '[EMAIL_OMITIDO]')
    .replace(/(?:\+?55\s?)?(?:\(?\d{2}\)?\s?)?9?\d{4}-?\d{4}\b/g, '[TELEFONE_OMITIDO]')
}

export async function enviarMensagemThami(params: {
  mensagem: string
  historico: Pick<ThamiMessage, 'role' | 'text'>[]
  contextoTela: ContextoTelaThamiInput
}): Promise<string> {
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
    body: JSON.stringify({
      mensagem: redactAccidentalPii(params.mensagem.trim()),
      historico: params.historico.slice(-10).map((item) => ({
        role: item.role,
        text: redactAccidentalPii(item.text),
      })),
      contextoTela: params.contextoTela,
    }),
  })

  const rawText = await response.text()
  let parsed: unknown = null
  try {
    parsed = rawText ? (JSON.parse(rawText) as unknown) : null
  } catch {
    throw new Error('Ops! Recebi uma resposta inesperada do servidor. Tente novamente em instantes.')
  }

  if (!response.ok) {
    const errMsg =
      parsed &&
      typeof parsed === 'object' &&
      'error' in parsed &&
      typeof (parsed as { error?: unknown }).error === 'string'
        ? (parsed as { error: string }).error
        : 'Não consegui responder agora. Tente novamente em alguns segundos!'
    throw new Error(errMsg)
  }

  if (
    !parsed ||
    typeof parsed !== 'object' ||
    !('reply' in parsed) ||
    typeof (parsed as { reply?: unknown }).reply !== 'string'
  ) {
    throw new Error('Não consegui montar a resposta agora. Pode repetir sua pergunta?')
  }

  return (parsed as { reply: string }).reply
}
