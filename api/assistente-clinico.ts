import { GoogleGenAI, Type, type Schema } from '@google/genai'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { Pool } from 'pg'
import {
  applyStrictApiOriginGuard,
  sanitizePublicErrorMessage,
} from '../scripts/security-guard.mjs'

type AcaoAssistente =
  | 'plano_terapeutico'
  | 'estruturar_evolucao'
  | 'atividade_terapeutica'
  | 'mapa_mental'
  | 'folha_exercicio'

type AcaoEndpoint = AcaoAssistente | 'consultar_uso'

export interface UsoMensalIA {
  ano: number
  mes: number
  usadas: number
  limite: number
  restantes: number
  proximaRenovacao: string
}

export interface AssistenteExecOptions {
  authHeader?: string | string[]
  neonDataApiUrl?: string
  databaseUrl?: string
  resolvedAuth?: { psicologoId: string; authUserId: string } | null
}

interface VercelLikeRequest extends IncomingMessage {
  body?: unknown
}

interface VercelLikeResponse extends ServerResponse {
  status?: (code: number) => VercelLikeResponse
  json?: (payload: unknown) => void
}

const FLASH_MODELS = ['gemini-3.5-flash', 'gemini-3.5-flash-lite'] as const
const MAX_BODY_BYTES = 32 * 1024
const DEFAULT_AI_MONTHLY_LIMIT = 10

let cachedPool: Pool | null = null
let cachedConnectionString = ''
const inFlightByPsicologo = new Set<string>()

function getPool(databaseUrl: string): Pool {
  if (cachedPool && cachedConnectionString === databaseUrl) {
    return cachedPool
  }
  cachedConnectionString = databaseUrl
  cachedPool = new Pool({
    connectionString: databaseUrl,
    max: 5,
    idleTimeoutMillis: 15000,
    connectionTimeoutMillis: 10000,
  })
  return cachedPool
}

function getCurrentSaoPauloPeriod(): {
  ano: number
  mes: number
  proximaRenovacao: string
} {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric',
    month: '2-digit',
  }).formatToParts(new Date())

  const ano = Number(parts.find((p) => p.type === 'year')?.value ?? new Date().getFullYear())
  const mes = Number(parts.find((p) => p.type === 'month')?.value ?? new Date().getMonth() + 1)
  const nextAno = mes === 12 ? ano + 1 : ano
  const nextMes = mes === 12 ? 1 : mes + 1
  const proximaRenovacao = `01/${String(nextMes).padStart(2, '0')}/${nextAno}`

  return { ano, mes, proximaRenovacao }
}

function isValidParsedResponse(acao: AcaoAssistente, parsed: unknown): boolean {
  if (!parsed || typeof parsed !== 'object') return false
  const data = parsed as Record<string, unknown>
  if (acao === 'plano_terapeutico') {
    return (
      typeof data.titulo === 'string' &&
      data.titulo.trim().length > 0 &&
      typeof data.resumo_clinico === 'string'
    )
  }
  if (acao === 'atividade_terapeutica') {
    return typeof data.titulo === 'string' && data.titulo.trim().length > 0
  }
  if (acao === 'mapa_mental') {
    return (
      typeof data.titulo === 'string' &&
      data.titulo.trim().length > 0 &&
      typeof data.centro === 'string' &&
      data.centro.trim().length > 0 &&
      Array.isArray(data.ramificacoes) &&
      data.ramificacoes.length > 0
    )
  }
  if (acao === 'folha_exercicio') {
    return (
      typeof data.titulo === 'string' &&
      data.titulo.trim().length > 0 &&
      typeof data.instrucao_simples === 'string' &&
      data.instrucao_simples.trim().length > 0
    )
  }
  return (
    typeof data.evolucao_prontuario === 'string' && data.evolucao_prontuario.trim().length > 0
  )
}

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

const MAPA_MENTAL_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    titulo: {
      type: Type.STRING,
      description: 'Título curto, amigável e acolhedor para o mapa mental psicoeducativo.',
    },
    centro: {
      type: Type.STRING,
      description: 'Frase central curta que fica no meio do mapa mental.',
    },
    subtitulo_acolhedor: {
      type: Type.STRING,
      description: 'Uma frase curta e empática introduzindo o mapa para o paciente.',
    },
    ramificacoes: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          titulo: {
            type: Type.STRING,
            description: 'Nome curto da ramificação (ex.: Sinais no corpo, Pensamentos, O que me ajuda, O que fazer em casa).',
          },
          itens: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: '3 a 5 itens curtos e simples em linguagem acessível para a faixa etária.',
          },
        },
        required: ['titulo', 'itens'],
      },
      description: '4 ramificações claras e equilibradas ao redor do centro.',
    },
  },
  required: ['titulo', 'centro', 'subtitulo_acolhedor', 'ramificacoes'],
}

const FOLHA_EXERCICIO_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    titulo: {
      type: Type.STRING,
      description: 'Título acolhedor da folha de exercício para casa (ex.: Minha tarefa da semana).',
    },
    subtitulo_acolhedor: {
      type: Type.STRING,
      description: 'Subtítulo curto e gentil explicando o objetivo da prática.',
    },
    instrucao_simples: {
      type: Type.STRING,
      description: 'Instrução curta, clara e empática em linguagem adaptada à faixa etária.',
    },
    passos_praticos: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: '3 a 5 passos curtos e práticos para o paciente experimentar durante a semana.',
    },
    dias_checklist: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: 'Dias da semana curtos para o paciente marcar (Seg, Ter, Qua, Qui, Sex, Sáb, Dom).',
    },
    espaco_reflexao_titulo: {
      type: Type.STRING,
      description: 'Título do espaço para o paciente anotar como foi (ex.: Como foi praticar nesta semana?).',
    },
    perguntas_como_foi: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: '2 a 3 perguntas leves e gentis para o paciente responder com suas próprias palavras.',
    },
    frase_incentivo: {
      type: Type.STRING,
      description: 'Frase curta e encorajadora para encerrar a folha.',
    },
  },
  required: [
    'titulo',
    'subtitulo_acolhedor',
    'instrucao_simples',
    'passos_praticos',
    'dias_checklist',
    'espaco_reflexao_titulo',
    'perguntas_como_foi',
    'frase_incentivo',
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

function sanitizeContextoMaterialLudico(raw: unknown): Record<string, unknown> {
  const ctx = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {}
  const faixaRaw = String(ctx.faixa_etaria ?? 'adolescente')
  const faixa_etaria =
    faixaRaw === 'crianca' || faixaRaw === 'adulto' ? faixaRaw : 'adolescente'

  // Recebe ESTRITAMENTE tema, faixa etária, abordagem e instrução explícita — nunca prontuário/queixa/nome
  return {
    tema: asCleanString(ctx.tema, 160) ?? 'Ansiedade e calma no dia a dia',
    faixa_etaria,
    abordagem_psicologo:
      asCleanString(ctx.abordagem_psicologo, 120) ?? 'Psicologia Clínica',
    instrucao_extra: asCleanString(ctx.instrucao_extra, 400),
  }
}

function buildPromptAndSchema(
  acao: AcaoAssistente,
  contextoRaw: unknown,
): { prompt: string; schema: Schema } {
  if (acao === 'mapa_mental') {
    const contexto = sanitizeContextoMaterialLudico(contextoRaw)
    const tomPorFaixa =
      contexto.faixa_etaria === 'crianca'
        ? 'Linguagem bem simples, carinhosa, concreta e lúdica para crianças (frases bem curtas, sem termos difíceis).'
        : contexto.faixa_etaria === 'adulto'
          ? 'Linguagem clara, acolhedora, respeitosa e prática para adultos (sem jargões pesados).'
          : 'Linguagem leve, empática, direta e sem infantilizar, pensada para adolescentes e jovens.'
    return {
      schema: MAPA_MENTAL_SCHEMA,
      prompt: [
        'Monte um rascunho de Mapa Mental psicoeducativo visual para um(a) psicólogo(a) revisar e entregar ao paciente.',
        tomPorFaixa,
        'Regras obrigatórias: material 100% psicoeducativo e acolhedor; NUNCA fazer diagnóstico, laudo, rótulo patológico nem mencionar dados pessoais ou de prontuário. Crie exatamente 4 ramificações bem organizadas (por exemplo: Sinais no corpo, Pensamentos, O que me ajuda, O que fazer em casa — adaptadas ao tema).',
        'Solicitação do(a) psicólogo(a) (JSON):',
        JSON.stringify(contexto, null, 2),
      ].join('\n\n'),
    }
  }

  if (acao === 'folha_exercicio') {
    const contexto = sanitizeContextoMaterialLudico(contextoRaw)
    const tomPorFaixa =
      contexto.faixa_etaria === 'crianca'
        ? 'Linguagem bem simples, carinhosa, concreta e divertida para crianças.'
        : contexto.faixa_etaria === 'adulto'
          ? 'Linguagem acolhedora, clara e prática para adultos.'
          : 'Linguagem leve, próxima, empática e prática para adolescentes e jovens.'
    return {
      schema: FOLHA_EXERCICIO_SCHEMA,
      prompt: [
        'Monte um rascunho de Folha de Exercício para Casa ("minha tarefa da semana") psicoeducativa para um(a) psicólogo(a) revisar e entregar ao paciente.',
        tomPorFaixa,
        'Regras obrigatórias: instrução curta e simples, 3 a 4 passos práticos leves, checklist com os 7 dias da semana (Seg, Ter, Qua, Qui, Sex, Sáb, Dom), 2 a 3 perguntas gentis para o paciente anotar como foi e uma frase curta de incentivo. NUNCA fazer diagnóstico, laudo nem incluir dado clínico sigiloso.',
        'Solicitação do(a) psicólogo(a) (JSON):',
        JSON.stringify(contexto, null, 2),
      ].join('\n\n'),
    }
  }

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

export async function resolveAuthenticatedPsicologo(
  authHeader: string | string[] | undefined,
  neonDataApiUrl: string | undefined,
): Promise<{ psicologoId: string; authUserId: string } | null> {
  const rawHeader = Array.isArray(authHeader) ? authHeader[0] : authHeader
  if (!rawHeader || !rawHeader.startsWith('Bearer ')) return null
  const token = rawHeader.slice('Bearer '.length).trim()
  if (!token || token.split('.').length !== 3) return null

  const baseUrl = neonDataApiUrl?.trim().replace(/\/+$/, '')
  if (!baseUrl) return null

  try {
    const response = await fetch(`${baseUrl}/psicologos?select=id,auth_user_id&limit=1`, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/json',
      },
    })
    if (!response.ok) return null
    const rows = (await response.json()) as { id?: string; auth_user_id?: string }[]
    if (!Array.isArray(rows) || rows.length === 0 || !rows[0]?.id || !rows[0]?.auth_user_id) {
      return null
    }
    return {
      psicologoId: rows[0].id,
      authUserId: rows[0].auth_user_id,
    }
  } catch {
    return null
  }
}

export async function verificarTokenSessaoNeon(
  authHeader: string | string[] | undefined,
  neonDataApiUrl: string | undefined,
): Promise<boolean> {
  const resolved = await resolveAuthenticatedPsicologo(authHeader, neonDataApiUrl)
  return resolved !== null
}

async function fetchUsoMensalPsicologo(
  pool: Pool,
  authUserId: string,
): Promise<{ psicologoId: string; uso: UsoMensalIA } | null> {
  const { ano, mes, proximaRenovacao } = getCurrentSaoPauloPeriod()
  const { rows } = await pool.query<{
    id: string
    ia_limite_mensal: number | null
    geracoes_usadas: number | null
    limite_padrao: string | null
  }>(
    `SELECT
       p.id,
       p.ia_limite_mensal,
       u.geracoes_usadas,
       (
         SELECT c.valor_texto
         FROM public.configuracoes_sistema c
         WHERE c.chave = 'ia_limite_mensal_padrao'
         LIMIT 1
       ) AS limite_padrao
     FROM public.psicologos p
     LEFT JOIN public.ia_uso_mensal u
       ON u.psicologo_id = p.id
      AND u.ano = $2
      AND u.mes = $3
     WHERE p.auth_user_id = $1
     LIMIT 1`,
    [authUserId, ano, mes],
  )

  const row = rows[0]
  if (!row) return null

  const fallbackDefault =
    row.limite_padrao && /^\d+$/.test(row.limite_padrao.trim())
      ? Number(row.limite_padrao.trim())
      : DEFAULT_AI_MONTHLY_LIMIT

  const limite =
    typeof row.ia_limite_mensal === 'number' && Number.isFinite(row.ia_limite_mensal)
      ? Math.max(0, Math.floor(row.ia_limite_mensal))
      : fallbackDefault

  const usadas =
    typeof row.geracoes_usadas === 'number' && Number.isFinite(row.geracoes_usadas)
      ? Math.max(0, Math.floor(row.geracoes_usadas))
      : 0

  return {
    psicologoId: row.id,
    uso: {
      ano,
      mes,
      usadas,
      limite,
      restantes: Math.max(0, limite - usadas),
      proximaRenovacao,
    },
  }
}

async function incrementUsoMensalPsicologo(
  pool: Pool,
  psicologoId: string,
  ano: number,
  mes: number,
  limite: number,
  proximaRenovacao: string,
): Promise<UsoMensalIA> {
  const { rows } = await pool.query<{ geracoes_usadas: number }>(
    `INSERT INTO public.ia_uso_mensal
       (psicologo_id, ano, mes, geracoes_usadas, ultima_geracao_em, created_at, updated_at)
     VALUES ($1, $2, $3, 1, NOW(), NOW(), NOW())
     ON CONFLICT (psicologo_id, ano, mes)
     DO UPDATE SET
       geracoes_usadas = public.ia_uso_mensal.geracoes_usadas + 1,
       ultima_geracao_em = NOW(),
       updated_at = NOW()
     RETURNING geracoes_usadas`,
    [psicologoId, ano, mes],
  )

  const usadas = Math.max(1, Number(rows[0]?.geracoes_usadas ?? 1))
  return {
    ano,
    mes,
    usadas,
    limite,
    restantes: Math.max(0, limite - usadas),
    proximaRenovacao,
  }
}

function buildLimitReachedMessage(uso: UsoMensalIA): string {
  if (uso.limite <= 0) {
    return 'O uso do Assistente Clínico com IA está temporariamente desativado para esta conta. Fale com o administrador se precisar liberar novas gerações.'
  }
  return `Você atingiu o limite de ${uso.limite} gerações do Assistente IA neste mês. Seu contador renova automaticamente no dia 1º (${uso.proximaRenovacao}).`
}

export async function executarAssistenteClinico(
  body: unknown,
  apiKey: string | undefined,
  options?: AssistenteExecOptions,
): Promise<AssistenteExecResult> {
  if (!body || typeof body !== 'object') {
    return {
      status: 400,
      payload: { error: 'Corpo da requisição inválido. Envie um objeto JSON.' },
    }
  }

  const { acao, contexto } = body as { acao?: unknown; contexto?: unknown }
  const acaoTyped = acao as AcaoEndpoint
  if (
    acaoTyped !== 'consultar_uso' &&
    acaoTyped !== 'plano_terapeutico' &&
    acaoTyped !== 'estruturar_evolucao' &&
    acaoTyped !== 'atividade_terapeutica' &&
    acaoTyped !== 'mapa_mental' &&
    acaoTyped !== 'folha_exercicio'
  ) {
    return {
      status: 400,
      payload: {
        error:
          'Ação inválida. Utilize "consultar_uso", "plano_terapeutico", "estruturar_evolucao", "atividade_terapeutica", "mapa_mental" ou "folha_exercicio".',
      },
    }
  }

  const authInfo =
    options?.resolvedAuth ??
    (await resolveAuthenticatedPsicologo(options?.authHeader, options?.neonDataApiUrl))
  if (!authInfo) {
    return {
      status: 401,
      payload: {
        error: 'Acesso não autorizado. Faça login no GimPsique para utilizar o Assistente Clínico.',
      },
    }
  }

  const databaseUrl = options?.databaseUrl?.trim()
  if (!databaseUrl) {
    return {
      status: 503,
      payload: {
        error: 'Banco de dados não configurado no servidor para controle de uso do Assistente IA.',
      },
    }
  }

  const pool = getPool(databaseUrl)
  let quotaInfo: { psicologoId: string; uso: UsoMensalIA } | null = null
  try {
    quotaInfo = await fetchUsoMensalPsicologo(pool, authInfo.authUserId)
  } catch (err) {
    console.error('[GimPsique /api/assistente-clinico] Erro ao consultar limite mensal:', err)
    return {
      status: 500,
      payload: {
        error: 'Não foi possível verificar seu limite mensal do Assistente IA agora. Tente novamente.',
      },
    }
  }

  if (!quotaInfo) {
    return {
      status: 403,
      payload: {
        error: 'Conta profissional não localizada para utilizar o Assistente Clínico.',
      },
    }
  }

  if (acaoTyped === 'consultar_uso') {
    return {
      status: 200,
      payload: {
        ok: true,
        acao: 'consultar_uso',
        uso: quotaInfo.uso,
      },
    }
  }

  if (quotaInfo.uso.usadas >= quotaInfo.uso.limite) {
    return {
      status: 429,
      payload: {
        code: 'AI_MONTHLY_LIMIT_REACHED',
        error: buildLimitReachedMessage(quotaInfo.uso),
        uso: quotaInfo.uso,
      },
    }
  }

  if (!apiKey || !apiKey.trim()) {
    return {
      status: 503,
      payload: {
        error:
          'GEMINI_API_KEY não configurada no servidor. Configure a variável no .env local ou nas variáveis de ambiente da Vercel.',
        uso: quotaInfo.uso,
      },
    }
  }

  if (inFlightByPsicologo.has(quotaInfo.psicologoId)) {
    return {
      status: 429,
      payload: {
        code: 'AI_GENERATION_IN_PROGRESS',
        error: 'Já existe uma geração do Assistente IA em andamento. Aguarde a conclusão.',
        uso: quotaInfo.uso,
      },
    }
  }

  inFlightByPsicologo.add(quotaInfo.psicologoId)
  try {
    const { prompt, schema } = buildPromptAndSchema(acaoTyped, contexto)
    const ai = new GoogleGenAI({ apiKey: apiKey.trim() })

    let lastErrorMessage = 'Falha ao gerar resposta com o Gemini.'

    for (const model of FLASH_MODELS) {
      try {
        const modelConfig: Record<string, unknown> = {
          systemInstruction: SYSTEM_INSTRUCTION,
          responseMimeType: 'application/json',
          responseSchema: schema,
          temperature: acaoTyped === 'estruturar_evolucao' ? 0.35 : 0.55,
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

        if (!isValidParsedResponse(acaoTyped, parsed)) {
          lastErrorMessage = 'A resposta estruturada do modelo veio incompleta.'
          continue
        }

        // Só contabiliza a geração após sucesso confirmado da API de IA e validação do conteúdo
        let usoAtualizado = quotaInfo.uso
        try {
          usoAtualizado = await incrementUsoMensalPsicologo(
            pool,
            quotaInfo.psicologoId,
            quotaInfo.uso.ano,
            quotaInfo.uso.mes,
            quotaInfo.uso.limite,
            quotaInfo.uso.proximaRenovacao,
          )
        } catch (incErr) {
          console.error('[GimPsique /api/assistente-clinico] Erro ao registrar uso mensal:', incErr)
        }

        return {
          status: 200,
          payload: {
            ok: true,
            acao: acaoTyped,
            model,
            data: parsed,
            uso: usoAtualizado,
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
          'Não foi possível gerar com IA no momento. Esta tentativa não foi descontada do seu limite mensal — tente novamente em instantes.',
        uso: quotaInfo.uso,
      },
    }
  } finally {
    inFlightByPsicologo.delete(quotaInfo.psicologoId)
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
  if (!applyStrictApiOriginGuard(req, res)) {
    return
  }

  if (req.method === 'OPTIONS') {
    res.statusCode = 204
    res.end()
    return
  }

  if (req.method !== 'POST') {
    sendJson(res, 405, { error: 'Método não permitido. Use POST.' })
    return
  }

  const resolvedAuth = await resolveAuthenticatedPsicologo(
    req.headers.authorization,
    process.env.VITE_NEON_DATA_API_URL,
  )
  if (!resolvedAuth) {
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

  const result = await executarAssistenteClinico(body, process.env.GEMINI_API_KEY, {
    authHeader: req.headers.authorization,
    neonDataApiUrl: process.env.VITE_NEON_DATA_API_URL,
    databaseUrl: process.env.DATABASE_URL,
    resolvedAuth,
  })
  const safePayload =
    typeof result.payload.error === 'string'
      ? { ...result.payload, error: sanitizePublicErrorMessage(result.payload.error) }
      : result.payload
  sendJson(res, result.status, safePayload)
}
