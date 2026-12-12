import { GoogleGenAI, Type, type Schema } from '@google/genai'
import type { IncomingMessage, ServerResponse } from 'node:http'

type AcaoAssistente =
  | 'plano_terapeutico'
  | 'estruturar_evolucao'
  | 'atividade_terapeutica'

interface VercelLikeRequest extends IncomingMessage {
  body?: unknown
}

interface VercelLikeResponse extends ServerResponse {
  status?: (code: number) => VercelLikeResponse
  json?: (payload: unknown) => void
}

const FLASH_MODELS = ['gemini-3.5-flash', 'gemini-3.5-flash-lite'] as const
const MAX_BODY_BYTES = 32 * 1024

function redactAccidentalPii(text: string): string {
  return text
    .replace(/\b\d{3}\.?\d{3}\.?\d{3}-?\d{2}\b/g, '[CPF_OMITIDO]')
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, '[EMAIL_OMITIDO]')
    .replace(/(?:\+?55\s?)?(?:\(?\d{2}\)?\s?)?9?\d{4}-?\d{4}\b/g, '[TELEFONE_OMITIDO]')
}

const SYSTEM_INSTRUCTION = [
  'Você é um assistente clínico especializado em psicologia clínica baseada em evidências no Brasil, atuando exclusivamente como apoio à organização técnica de psicólogos(as) registrados(as) no CFP.',
  'Responda sempre em português do Brasil (pt-BR), com linguagem técnica, ética, objetiva, respeitosa e aderente à Resolução CFP nº 001/2009 e ao Código de Ética Profissional do Psicólogo.',
  'Nunca realize diagnósticos definitivos nem prescrição médica/medicamentosa; apresente hipóteses organizadas, intervenções compatíveis com a abordagem informada e atividades práticas revisáveis pelo profissional.',
  'O contexto recebido é estritamente anonimizado (LGPD). Nunca invente dados pessoais identificáveis.',
].join(' ')

const PLANO_TERAPEUTICO_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    titulo: {
      type: Type.STRING,
      description: 'Título clínico objetivo do plano terapêutico (sem nome do paciente).',
    },
    abordagem_utilizada: {
      type: Type.STRING,
      description: 'Abordagem psicológica utilizada como base do plano.',
    },
    resumo_clinico: {
      type: Type.STRING,
      description: 'Síntese objetiva do foco terapêutico inicial e formulação clínica resumida.',
    },
    objetivos: {
      type: Type.OBJECT,
      properties: {
        curto_prazo: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
          description: '2 a 4 metas concretas de curto prazo (primeiras semanas).',
        },
        medio_prazo: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
          description: '2 a 4 metas de médio prazo.',
        },
        longo_prazo: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
          description: '2 a 3 metas de longo prazo e prevenção de recaídas/autonomia.',
        },
      },
      required: ['curto_prazo', 'medio_prazo', 'longo_prazo'],
    },
    fases: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          fase: { type: Type.STRING, description: 'Nome da fase e estimativa de semanas.' },
          foco: { type: Type.STRING, description: 'Foco terapêutico central da fase.' },
          intervencoes: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: '2 a 4 intervenções técnicas alinhadas à abordagem.',
          },
        },
        required: ['fase', 'foco', 'intervencoes'],
      },
    },
    atividades_entre_sessoes: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          titulo: { type: Type.STRING },
          objetivo: { type: Type.STRING },
          instrucoes: {
            type: Type.STRING,
            description: 'Passo a passo claro e acolhedor para entrega ao paciente.',
          },
        },
        required: ['titulo', 'objetivo', 'instrucoes'],
      },
    },
    indicadores_progresso: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: '3 a 5 indicadores clínicos observáveis de evolução.',
    },
  },
  required: [
    'titulo',
    'abordagem_utilizada',
    'resumo_clinico',
    'objetivos',
    'fases',
    'atividades_entre_sessoes',
    'indicadores_progresso',
  ],
}

const ATIVIDADE_TERAPEUTICA_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    titulo: { type: Type.STRING },
    abordagem_utilizada: { type: Type.STRING },
    objetivo_clinico: { type: Type.STRING },
    orientacoes_paciente: {
      type: Type.STRING,
      description: 'Explicação acolhedora e clara dirigida ao paciente.',
    },
    passos: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: 'Passo a passo prático numerável para o paciente executar entre sessões.',
    },
    perguntas_reflexao: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: '3 a 5 perguntas de reflexão para o paciente registrar por escrito.',
    },
    frequencia_sugerida: { type: Type.STRING },
    observacoes_psicologo: {
      type: Type.STRING,
      description: 'Dicas técnicas breves para o psicólogo retomar na sessão seguinte.',
    },
  },
  required: [
    'titulo',
    'abordagem_utilizada',
    'objetivo_clinico',
    'orientacoes_paciente',
    'passos',
    'perguntas_reflexao',
    'frequencia_sugerida',
    'observacoes_psicologo',
  ],
}

const ESTRUTURAR_EVOLUCAO_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    evolucao_prontuario: {
      type: Type.STRING,
      description:
        'Texto de evolução psicológica técnica, sucinta, objetiva e respeitosa no padrão da Resolução CFP nº 001/2009, sem dados identificáveis.',
    },
    temas_sugeridos: {
      type: Type.STRING,
      description: 'Resumo curto separado por vírgulas dos principais temas clínicos.',
    },
    plano_acao_casa_sugerido: {
      type: Type.STRING,
      description: 'Sugestão breve de encaminhamento ou atividade entre sessões.',
    },
    aviso_etico: {
      type: Type.STRING,
      description: 'Lembrete breve de que o texto é um rascunho sujeito à revisão do psicólogo.',
    },
  },
  required: [
    'evolucao_prontuario',
    'temas_sugeridos',
    'plano_acao_casa_sugerido',
    'aviso_etico',
  ],
}

function asCleanString(value: unknown, maxLen = 700): string | null {
  if (typeof value !== 'string') return null
  const trimmed = redactAccidentalPii(value.trim())
  if (!trimmed) return null
  return trimmed.length > maxLen ? `${trimmed.slice(0, maxLen)}...` : trimmed
}

function asCleanStringArray(value: unknown, maxItems = 12, maxLen = 120): string[] {
  if (!Array.isArray(value)) return []
  return value
    .map((item) => asCleanString(item, maxLen))
    .filter((item): item is string => Boolean(item))
    .slice(0, maxItems)
}

function asBoundedNumber(value: unknown, min: number, max: number): number | null {
  if (typeof value !== 'number' || !Number.isFinite(value)) return null
  return Math.min(max, Math.max(min, value))
}

/**
 * Permite somente campos clínicos anonimizados — descarta qualquer campo extra (defesa em profundidade LGPD).
 */
function sanitizeContextoClinico(raw: unknown): Record<string, unknown> {
  const ctx = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {}
  const escalasRaw =
    ctx.escalas_recentes && typeof ctx.escalas_recentes === 'object'
      ? (ctx.escalas_recentes as Record<string, unknown>)
      : {}

  return {
    faixa_etaria: asCleanString(ctx.faixa_etaria, 80),
    genero: asCleanString(ctx.genero, 60),
    abordagem_psicologo:
      asCleanString(ctx.abordagem_psicologo, 120) ?? 'Terapia Cognitivo-Comportamental (TCC)',
    queixa_principal: asCleanString(ctx.queixa_principal, 600),
    demanda_inicial: asCleanString(ctx.demanda_inicial, 600),
    objetivos_terapeuticos: asCleanStringArray(ctx.objetivos_terapeuticos, 12, 80),
    objetivo_texto: asCleanString(ctx.objetivo_texto, 500),
    historico_clinico_resumido: asCleanString(ctx.historico_clinico_resumido, 700),
    acompanhamento_psiquiatrico: Boolean(ctx.acompanhamento_psiquiatrico),
    nivel_risco: ['baixo', 'moderado', 'alto'].includes(String(ctx.nivel_risco))
      ? String(ctx.nivel_risco)
      : 'baixo',
    qualidade_sono: asCleanString(ctx.qualidade_sono, 80),
    rotina_resumida: asCleanString(ctx.rotina_resumida, 500),
    escalas_recentes: {
      total_sessoes_recentes: asBoundedNumber(escalasRaw.total_sessoes_recentes, 0, 100) ?? 0,
      humor_medio: asBoundedNumber(escalasRaw.humor_medio, 1, 10),
      ansiedade_media: asBoundedNumber(escalasRaw.ansiedade_media, 1, 10),
      emocoes_frequentes: asCleanStringArray(escalasRaw.emocoes_frequentes, 6, 40),
    },
    foco_adicional: asCleanString(ctx.foco_adicional, 500),
  }
}

function sanitizeContextoEvolucao(raw: unknown): Record<string, unknown> {
  const ctx = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {}
  return {
    abordagem_psicologo:
      asCleanString(ctx.abordagem_psicologo, 120) ?? 'Terapia Cognitivo-Comportamental (TCC)',
    modalidade: ctx.modalidade === 'presencial' ? 'presencial' : 'online',
    duracao_minutos: asBoundedNumber(ctx.duracao_minutos, 10, 240) ?? 50,
    humor_escala: asBoundedNumber(ctx.humor_escala, 1, 10),
    ansiedade_escala: asBoundedNumber(ctx.ansiedade_escala, 1, 10),
    emocoes: asCleanStringArray(ctx.emocoes, 10, 40),
    temas_abordados: asCleanString(ctx.temas_abordados, 400),
    topicos_rascunho: asCleanString(ctx.topicos_rascunho, 2000),
    plano_acao_casa_atual: asCleanString(ctx.plano_acao_casa_atual, 400),
  }
}

function buildPromptAndSchema(
  acao: AcaoAssistente,
  contextoRaw: unknown,
): { prompt: string; schema: Schema } {
  if (acao === 'plano_terapeutico') {
    const contexto = sanitizeContextoClinico(contextoRaw)
    return {
      schema: PLANO_TERAPEUTICO_SCHEMA,
      prompt: [
        'Com base no contexto clínico estritamente anonimizado abaixo, elabore um Plano Terapêutico estruturado, prático e personalizado para a abordagem do(a) psicólogo(a).',
        'Inclua 3 fases progressivas, metas claras de curto, médio e longo prazo, 2 a 3 atividades práticas entre sessões e indicadores observáveis de progresso.',
        'Contexto clínico anonimizado (JSON):',
        JSON.stringify(contexto, null, 2),
      ].join('\n\n'),
    }
  }

  if (acao === 'atividade_terapeutica') {
    const contexto = sanitizeContextoClinico(contextoRaw)
    return {
      schema: ATIVIDADE_TERAPEUTICA_SCHEMA,
      prompt: [
        'Com base no contexto clínico estritamente anonimizado abaixo, crie uma Atividade Terapêutica Personalizada para ser entregue ao paciente entre sessões, alinhada à abordagem do(a) psicólogo(a) (ex.: RPD/Diário de Pensamentos na TCC, clarificação de valores na ACT, registro fenomenológico na Gestalt, reflexões estruturadas etc.).',
        'Use tom acolhedor e acessível nas orientações ao paciente, e linguagem técnica breve nas observações ao psicólogo.',
        'Contexto clínico anonimizado (JSON):',
        JSON.stringify(contexto, null, 2),
      ].join('\n\n'),
    }
  }

  const contexto = sanitizeContextoEvolucao(contextoRaw)
  return {
    schema: ESTRUTURAR_EVOLUCAO_SCHEMA,
    prompt: [
      'Transforme os tópicos e indicadores anonimizados da sessão abaixo em um rascunho de Evolução de Prontuário Psicológico técnico, conciso, objetivo e respeitoso, seguindo as diretrizes da Resolução CFP nº 001/2009 (registro sucinto do trabalho realizado, intervenções, estado emocional observado e encaminhamentos, sem expor detalhes sigilosos desnecessários ou juízos de valor).',
      'Referencie o paciente apenas como "o(a) paciente".',
      'Dados anonimizados da sessão (JSON):',
      JSON.stringify(contexto, null, 2),
    ].join('\n\n'),
  }
}

export interface AssistenteExecResult {
  status: number
  payload: Record<string, unknown>
}

export async function verificarTokenSessaoNeon(
  authHeader: string | string[] | undefined,
  neonDataApiUrl: string | undefined,
): Promise<boolean> {
  const rawHeader = Array.isArray(authHeader) ? authHeader[0] : authHeader
  if (!rawHeader || !rawHeader.startsWith('Bearer ')) return false
  const token = rawHeader.slice('Bearer '.length).trim()
  if (!token || token.split('.').length !== 3) return false

  const baseUrl = neonDataApiUrl?.trim().replace(/\/+$/, '')
  if (!baseUrl) return false

  try {
    const response = await fetch(`${baseUrl}/psicologos?select=id&limit=1`, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/json',
      },
    })
    return response.ok
  } catch {
    return false
  }
}

export async function executarAssistenteClinico(
  body: unknown,
  apiKey: string | undefined,
): Promise<AssistenteExecResult> {
  if (!apiKey || !apiKey.trim()) {
    return {
      status: 503,
      payload: {
        error:
          'GEMINI_API_KEY não configurada no servidor. Configure a variável no .env local ou nas variáveis de ambiente da Vercel.',
      },
    }
  }

  if (!body || typeof body !== 'object') {
    return {
      status: 400,
      payload: { error: 'Corpo da requisição inválido. Envie um objeto JSON.' },
    }
  }

  const { acao, contexto } = body as { acao?: unknown; contexto?: unknown }
  if (
    acao !== 'plano_terapeutico' &&
    acao !== 'estruturar_evolucao' &&
    acao !== 'atividade_terapeutica'
  ) {
    return {
      status: 400,
      payload: {
        error:
          'Ação inválida. Utilize "plano_terapeutico", "estruturar_evolucao" ou "atividade_terapeutica".',
      },
    }
  }

  const { prompt, schema } = buildPromptAndSchema(acao, contexto)
  const ai = new GoogleGenAI({ apiKey: apiKey.trim() })

  let lastErrorMessage = 'Falha ao gerar resposta com o Gemini.'

  for (const model of FLASH_MODELS) {
    try {
      const modelConfig: Record<string, unknown> = {
        systemInstruction: SYSTEM_INSTRUCTION,
        responseMimeType: 'application/json',
        responseSchema: schema,
        temperature: acao === 'estruturar_evolucao' ? 0.35 : 0.55,
      }
      // gemini-3.5-flash com thinkingBudget=0 reduz a latência de >2 min para ~3-6s mantendo JSON estruturado
      if (model === 'gemini-3.5-flash') {
        modelConfig.thinkingConfig = { thinkingBudget: 0 }
      }

      const timeoutMs = 45_000
      let timeoutHandle: ReturnType<typeof setTimeout> | undefined
      const response = await Promise.race([
        ai.models.generateContent({
          model,
          contents: prompt,
          config: modelConfig,
        }),
        new Promise<never>((_, reject) => {
          timeoutHandle = setTimeout(
            () => reject(new Error(`Tempo limite excedido ao aguardar o modelo ${model}.`)),
            timeoutMs,
          )
        }),
      ]).finally(() => {
        if (timeoutHandle) clearTimeout(timeoutHandle)
      })

      const rawText = response.text?.trim() ?? ''
      if (!rawText) {
        lastErrorMessage = 'O modelo retornou uma resposta vazia.'
        continue
      }

      let parsed: unknown
      try {
        parsed = JSON.parse(rawText) as unknown
      } catch {
        const cleaned = rawText
          .replace(/^```json\s*/i, '')
          .replace(/^```\s*/i, '')
          .replace(/\s*```$/i, '')
          .trim()
        parsed = JSON.parse(cleaned) as unknown
      }

      return {
        status: 200,
        payload: {
          ok: true,
          acao,
          model,
          data: parsed,
        },
      }
    } catch (err) {
      lastErrorMessage = err instanceof Error ? err.message : String(err)
      // Se erro de autenticação/chave inválida, não precisa tentar outro modelo
      if (lastErrorMessage.includes('API_KEY') || lastErrorMessage.includes('401')) {
        break
      }
    }
  }

  console.error('[GimPsique /api/assistente-clinico] Erro Gemini:', lastErrorMessage)
  return {
    status: 502,
    payload: {
      error:
        'Não foi possível gerar com IA no momento. Verifique a chave GEMINI_API_KEY ou tente novamente em instantes.',
    },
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

export default async function handler(req: VercelLikeRequest, res: VercelLikeResponse) {
  if (req.method === 'OPTIONS') {
    res.statusCode = 204
    res.end()
    return
  }

  if (req.method !== 'POST') {
    sendJson(res, 405, { error: 'Método não permitido. Use POST.' })
    return
  }

  const isAuthenticated = await verificarTokenSessaoNeon(
    req.headers.authorization,
    process.env.VITE_NEON_DATA_API_URL,
  )
  if (!isAuthenticated) {
    sendJson(res, 401, {
      error: 'Acesso não autorizado. Faça login no GimPsique para utilizar o Assistente Clínico.',
    })
    return
  }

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

  const result = await executarAssistenteClinico(body, process.env.GEMINI_API_KEY)
  sendJson(res, result.status, result.payload)
}
