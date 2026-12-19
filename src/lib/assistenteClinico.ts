import { getAuthBearerToken } from '@/lib/neon'
import { calculateAge } from '@/lib/utils'
import type {
  AtividadeTerapeuticaConteudo,
  ContextoClinicoAnonimizado,
  ContextoEvolucaoAnonimizado,
  EvolucaoEstruturadaResposta,
  PlanoTerapeuticoConteudo,
} from '@/types/assistente'
import type {
  FaixaEtariaMaterial,
  FolhaExercicioConteudo,
  MapaMentalConteudo,
  Paciente,
  Psicologo,
  Sessao,
} from '@/types/database'

function getFaixaEtaria(dataNascimento: string | null): string | null {
  const age = calculateAge(dataNascimento)
  if (age === null) return null
  if (age < 12) return 'Criança (menor de 12 anos)'
  if (age < 18) return 'Adolescente (12 a 17 anos)'
  if (age < 25) return 'Jovem adulto (18 a 24 anos)'
  if (age < 35) return 'Adulto (25 a 34 anos)'
  if (age < 45) return 'Adulto (35 a 44 anos)'
  if (age < 60) return 'Adulto (45 a 59 anos)'
  return 'Idoso (60 anos ou mais)'
}

function redactAccidentalPii(text: string): string {
  return text
    .replace(/\b\d{3}\.?\d{3}\.?\d{3}-?\d{2}\b/g, '[CPF_OMITIDO]')
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, '[EMAIL_OMITIDO]')
    .replace(/(?:\+?55\s?)?(?:\(?\d{2}\)?\s?)?9?\d{4}-?\d{4}\b/g, '[TELEFONE_OMITIDO]')
}

function truncateText(text: string | null | undefined, maxLen = 700): string | null {
  if (!text) return null
  const clean = redactAccidentalPii(text.trim())
  if (!clean) return null
  return clean.length > maxLen ? `${clean.slice(0, maxLen)}...` : clean
}

/**
 * Monta payload clínico estritamente anonimizado (LGPD & CFP).
 * Nunca inclui nome, CPF, telefone, WhatsApp, e-mail, contatos ou anotações sigilosas.
 */
export function buildContextoClinicoAnonimizado(params: {
  paciente: Paciente
  psicologo: Psicologo | null
  sessoes: Sessao[]
  focoAdicional?: string
}): ContextoClinicoAnonimizado {
  const { paciente, psicologo, sessoes, focoAdicional } = params

  const recentSessions = sessoes
    .filter(
      (s) =>
        s.status !== 'cancelada' &&
        s.status !== 'falta' &&
        s.status !== 'falta_justificada',
    )
    .slice(0, 6)
  const humorValues = recentSessions
    .map((s) => s.humor_escala)
    .filter((v): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 1 && v <= 10)
  const ansiedadeValues = recentSessions
    .map((s) => s.ansiedade_escala)
    .filter((v): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 1 && v <= 10)

  const emocoesCount = new Map<string, number>()
  for (const sessao of recentSessions) {
    for (const emocao of sessao.emocoes ?? []) {
      emocoesCount.set(emocao, (emocoesCount.get(emocao) ?? 0) + 1)
    }
  }
  const emocoesFrequentes = [...emocoesCount.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([emocao]) => emocao)

  const rotinaParts: string[] = []
  if (paciente.qualidade_sono) rotinaParts.push(`Sono: ${paciente.qualidade_sono}`)
  if (paciente.horario_acorda || paciente.horario_dorme) {
    rotinaParts.push(
      `Horários: acorda ${paciente.horario_acorda || 'não informado'}, dorme ${paciente.horario_dorme || 'não informado'}`,
    )
  }
  if (paciente.atividade_fisica) {
    rotinaParts.push(
      paciente.atividade_fisica_descricao
        ? `Atividade física: ${truncateText(paciente.atividade_fisica_descricao, 160)}`
        : 'Pratica atividade física regularmente',
    )
  } else {
    rotinaParts.push('Sem prática regular de atividade física informada')
  }
  if (paciente.habitos_lazer) {
    rotinaParts.push(`Lazer: ${truncateText(paciente.habitos_lazer, 160)}`)
  }

  return {
    faixa_etaria: getFaixaEtaria(paciente.data_nascimento),
    genero: paciente.genero,
    abordagem_psicologo:
      psicologo?.abordagem?.trim() || 'Terapia Cognitivo-Comportamental (TCC)',
    queixa_principal: truncateText(paciente.queixa_principal, 500),
    demanda_inicial: truncateText(paciente.demanda_inicial, 500),
    objetivos_terapeuticos: Array.isArray(paciente.objetivos_terapeuticos)
      ? paciente.objetivos_terapeuticos.slice(0, 12)
      : [],
    objetivo_texto: truncateText(paciente.objetivo_texto, 400),
    historico_clinico_resumido: truncateText(paciente.historico_clinico, 600),
    acompanhamento_psiquiatrico: Boolean(paciente.acompanhamento_psiquiatrico),
    nivel_risco: paciente.nivel_risco ?? 'baixo',
    qualidade_sono: paciente.qualidade_sono,
    rotina_resumida: rotinaParts.length > 0 ? rotinaParts.join(' | ') : null,
    escalas_recentes: {
      total_sessoes_recentes: recentSessions.length,
      humor_medio:
        humorValues.length > 0
          ? Number((humorValues.reduce((a, b) => a + b, 0) / humorValues.length).toFixed(1))
          : null,
      ansiedade_media:
        ansiedadeValues.length > 0
          ? Number(
              (ansiedadeValues.reduce((a, b) => a + b, 0) / ansiedadeValues.length).toFixed(1),
            )
          : null,
      emocoes_frequentes: emocoesFrequentes,
    },
    foco_adicional: truncateText(focoAdicional, 400),
  }
}

export function createEmptyPlanoTerapeutico(abordagem?: string | null): PlanoTerapeuticoConteudo {
  return {
    titulo: 'Plano Terapêutico Individualizado',
    abordagem_utilizada: abordagem?.trim() || 'Psicologia Clínica',
    resumo_clinico: '',
    objetivos: {
      curto_prazo: [''],
      medio_prazo: [''],
      longo_prazo: [''],
    },
    fases: [
      {
        fase: 'Fase 1 — Acolhimento e Avaliação Inicial',
        foco: '',
        intervencoes: [''],
      },
    ],
    atividades_entre_sessoes: [
      {
        titulo: '',
        objetivo: '',
        instrucoes: '',
      },
    ],
    indicadores_progresso: [''],
  }
}

export function createEmptyAtividadeTerapeutica(
  abordagem?: string | null,
): AtividadeTerapeuticaConteudo {
  return {
    titulo: 'Atividade Terapêutica Entre Sessões',
    abordagem_utilizada: abordagem?.trim() || 'Psicologia Clínica',
    objetivo_clinico: '',
    orientacoes_paciente: '',
    passos: [''],
    perguntas_reflexao: [''],
    frequencia_sugerida: '2 a 3 vezes por semana',
    observacoes_psicologo: '',
  }
}

function normalizeStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return []
  return value.map((item) => String(item ?? '').trim()).filter(Boolean)
}

export function parsePlanoTerapeutico(raw: unknown): PlanoTerapeuticoConteudo | null {
  if (!raw || typeof raw !== 'object') return null
  const data = raw as Record<string, unknown>
  if (typeof data.titulo !== 'string' || typeof data.resumo_clinico !== 'string') return null

  const objetivosRaw = (data.objetivos ?? {}) as Record<string, unknown>
  const fasesRaw = Array.isArray(data.fases) ? data.fases : []
  const atividadesRaw = Array.isArray(data.atividades_entre_sessoes)
    ? data.atividades_entre_sessoes
    : []

  return {
    titulo: data.titulo.trim() || 'Plano Terapêutico',
    abordagem_utilizada:
      typeof data.abordagem_utilizada === 'string' && data.abordagem_utilizada.trim()
        ? data.abordagem_utilizada.trim()
        : 'Psicologia Clínica',
    resumo_clinico: data.resumo_clinico.trim(),
    objetivos: {
      curto_prazo: normalizeStringArray(objetivosRaw.curto_prazo),
      medio_prazo: normalizeStringArray(objetivosRaw.medio_prazo),
      longo_prazo: normalizeStringArray(objetivosRaw.longo_prazo),
    },
    fases: fasesRaw
      .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
      .map((item) => ({
        fase: String(item.fase ?? '').trim(),
        foco: String(item.foco ?? '').trim(),
        intervencoes: normalizeStringArray(item.intervencoes),
      }))
      .filter((item) => item.fase || item.foco || item.intervencoes.length > 0),
    atividades_entre_sessoes: atividadesRaw
      .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
      .map((item) => ({
        titulo: String(item.titulo ?? '').trim(),
        objetivo: String(item.objetivo ?? '').trim(),
        instrucoes: String(item.instrucoes ?? '').trim(),
      }))
      .filter((item) => item.titulo || item.instrucoes),
    indicadores_progresso: normalizeStringArray(data.indicadores_progresso),
  }
}

export function parseAtividadeTerapeutica(raw: unknown): AtividadeTerapeuticaConteudo | null {
  if (!raw || typeof raw !== 'object') return null
  const data = raw as Record<string, unknown>
  if (typeof data.titulo !== 'string') return null

  return {
    titulo: data.titulo.trim() || 'Atividade Terapêutica',
    abordagem_utilizada:
      typeof data.abordagem_utilizada === 'string' && data.abordagem_utilizada.trim()
        ? data.abordagem_utilizada.trim()
        : 'Psicologia Clínica',
    objetivo_clinico: String(data.objetivo_clinico ?? '').trim(),
    orientacoes_paciente: String(data.orientacoes_paciente ?? '').trim(),
    passos: normalizeStringArray(data.passos),
    perguntas_reflexao: normalizeStringArray(data.perguntas_reflexao),
    frequencia_sugerida: String(data.frequencia_sugerida ?? '').trim(),
    observacoes_psicologo: String(data.observacoes_psicologo ?? '').trim(),
  }
}

export interface UsoMensalIA {
  ano: number
  mes: number
  usadas: number
  limite: number
  restantes: number
  proximaRenovacao: string
}

export class AiLimitReachedError extends Error {
  readonly isLimitReached = true
  readonly uso?: UsoMensalIA

  constructor(message: string, uso?: UsoMensalIA) {
    super(message)
    this.name = 'AiLimitReachedError'
    this.uso = uso
  }
}

let cachedUsoMensal: UsoMensalIA | null = null
const usoListeners = new Set<(uso: UsoMensalIA) => void>()

function parseUsoMensal(raw: unknown): UsoMensalIA | null {
  if (!raw || typeof raw !== 'object') return null
  const obj = raw as Record<string, unknown>
  const ano = Number(obj.ano)
  const mes = Number(obj.mes)
  const usadas = Number(obj.usadas)
  const limite = Number(obj.limite)
  const restantes = Number(obj.restantes)
  const proximaRenovacao = typeof obj.proximaRenovacao === 'string' ? obj.proximaRenovacao : ''
  if (
    !Number.isFinite(ano) ||
    !Number.isFinite(mes) ||
    !Number.isFinite(usadas) ||
    !Number.isFinite(limite) ||
    !Number.isFinite(restantes)
  ) {
    return null
  }
  return {
    ano,
    mes,
    usadas: Math.max(0, Math.floor(usadas)),
    limite: Math.max(0, Math.floor(limite)),
    restantes: Math.max(0, Math.floor(restantes)),
    proximaRenovacao,
  }
}

function notifyUsoMensal(uso: UsoMensalIA | null) {
  if (!uso) return
  cachedUsoMensal = uso
  for (const listener of usoListeners) {
    listener(uso)
  }
}

export function getCachedUsoMensalIA(): UsoMensalIA | null {
  return cachedUsoMensal
}

export function clearCachedUsoMensalIA() {
  cachedUsoMensal = null
}

export function subscribeUsoMensalIA(listener: (uso: UsoMensalIA) => void): () => void {
  usoListeners.add(listener)
  return () => {
    usoListeners.delete(listener)
  }
}

export async function consultarUsoMensalIA(): Promise<UsoMensalIA | null> {
  const token = await getAuthBearerToken()
  if (!token) return null

  try {
    const response = await fetch('/api/assistente-clinico', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ acao: 'consultar_uso' }),
    })
    if (!response.ok) return null
    const parsed = (await response.json()) as { uso?: unknown }
    const uso = parseUsoMensal(parsed?.uso)
    notifyUsoMensal(uso)
    return uso
  } catch {
    return null
  }
}

async function callAssistenteApi<T>(body: Record<string, unknown>): Promise<T> {
  const token = await getAuthBearerToken()
  if (!token) {
    throw new Error('Sessão não autenticada. Faça login novamente para usar o Assistente Clínico.')
  }

  const controller = new AbortController()
  const timeoutId = window.setTimeout(() => controller.abort(), 115_000)

  let response: Response
  try {
    response = await fetch('/api/assistente-clinico', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(body),
      signal: controller.signal,
    })
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new Error(
        'A geração com IA demorou mais do que o esperado (cerca de 2 minutos). Esta tentativa não foi descontada do seu limite mensal e seu texto foi mantido — clique em "Tentar novamente".',
      )
    }
    throw new Error(
      'Falha de conexão ao comunicar com o Assistente Clínico. Esta tentativa não foi descontada do seu limite mensal — verifique sua internet e tente novamente.',
    )
  } finally {
    window.clearTimeout(timeoutId)
  }

  let parsed: unknown = null
  const rawText = await response.text()
  try {
    parsed = rawText ? (JSON.parse(rawText) as unknown) : null
  } catch {
    throw new Error('Resposta inválida recebida do servidor de IA.')
  }

  const usoFromResponse =
    parsed && typeof parsed === 'object' && 'uso' in parsed
      ? parseUsoMensal((parsed as { uso?: unknown }).uso)
      : null
  if (usoFromResponse) {
    notifyUsoMensal(usoFromResponse)
  }

  if (!response.ok) {
    const errObj =
      parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : null
    const errMsg =
      typeof errObj?.error === 'string'
        ? errObj.error
        : 'Não foi possível comunicar com o Assistente Clínico no momento.'

    if (response.status === 429 && errObj?.code === 'AI_MONTHLY_LIMIT_REACHED') {
      throw new AiLimitReachedError(errMsg, usoFromResponse ?? undefined)
    }

    throw new Error(errMsg)
  }

  if (!parsed || typeof parsed !== 'object' || !('data' in parsed)) {
    throw new Error('Formato inesperado na resposta do Assistente Clínico.')
  }

  return (parsed as { data: T }).data
}

export async function gerarPlanoTerapeuticoIA(
  contexto: ContextoClinicoAnonimizado,
): Promise<PlanoTerapeuticoConteudo> {
  const raw = await callAssistenteApi<unknown>({
    acao: 'plano_terapeutico',
    contexto,
  })
  const parsed = parsePlanoTerapeutico(raw)
  if (!parsed) {
    throw new Error('O conteúdo retornado para o plano terapêutico não pôde ser validado.')
  }
  return parsed
}

export async function gerarAtividadeTerapeuticaIA(
  contexto: ContextoClinicoAnonimizado,
): Promise<AtividadeTerapeuticaConteudo> {
  const raw = await callAssistenteApi<unknown>({
    acao: 'atividade_terapeutica',
    contexto,
  })
  const parsed = parseAtividadeTerapeutica(raw)
  if (!parsed) {
    throw new Error('O conteúdo retornado para a atividade terapêutica não pôde ser validado.')
  }
  return parsed
}

export async function estruturarEvolucaoIA(
  contexto: ContextoEvolucaoAnonimizado,
): Promise<EvolucaoEstruturadaResposta> {
  const sanitizedContexto: ContextoEvolucaoAnonimizado = {
    ...contexto,
    temas_abordados: truncateText(contexto.temas_abordados, 400),
    topicos_rascunho: truncateText(contexto.topicos_rascunho, 2000) ?? '',
    plano_acao_casa_atual: truncateText(contexto.plano_acao_casa_atual, 400),
  }
  const raw = await callAssistenteApi<unknown>({
    acao: 'estruturar_evolucao',
    contexto: sanitizedContexto,
  })
  if (!raw || typeof raw !== 'object') {
    throw new Error('Não foi possível validar o rascunho de evolução retornado.')
  }
  const data = raw as Record<string, unknown>
  const evolucao = String(data.evolucao_prontuario ?? '').trim()
  if (!evolucao) {
    throw new Error('O assistente não retornou texto para a evolução clínica.')
  }
  return {
    evolucao_prontuario: evolucao,
    temas_sugeridos: String(data.temas_sugeridos ?? '').trim(),
    plano_acao_casa_sugerido: String(data.plano_acao_casa_sugerido ?? '').trim(),
    aviso_etico:
      String(data.aviso_etico ?? '').trim() ||
      'Rascunho gerado por IA como apoio à organização clínica. Revise e valide antes de salvar no prontuário.',
  }
}

export async function gerarMapaMentalIA(params: {
  tema: string
  faixa_etaria: FaixaEtariaMaterial
  abordagem_psicologo?: string | null
  instrucao_extra?: string | null
}): Promise<MapaMentalConteudo> {
  const raw = await callAssistenteApi<unknown>({
    acao: 'mapa_mental',
    contexto: {
      tema: truncateText(params.tema, 160) ?? 'Ansiedade',
      faixa_etaria: params.faixa_etaria,
      abordagem_psicologo: params.abordagem_psicologo?.trim() || 'Psicologia Clínica',
      instrucao_extra: truncateText(params.instrucao_extra, 400),
    },
  })
  if (!raw || typeof raw !== 'object') {
    throw new Error('Não foi possível validar o rascunho do mapa mental.')
  }
  const obj = raw as Record<string, unknown>
  const ramRaw = Array.isArray(obj.ramificacoes) ? obj.ramificacoes : []
  const ramificacoes = ramRaw
    .filter((r): r is Record<string, unknown> => Boolean(r && typeof r === 'object'))
    .map((r) => ({
      titulo: String(r.titulo ?? '').trim(),
      itens: normalizeStringArray(r.itens),
    }))
    .filter((r) => r.titulo || r.itens.length > 0)

  if (!String(obj.titulo ?? '').trim() || ramificacoes.length === 0) {
    throw new Error('O mapa mental retornado veio incompleto.')
  }

  return {
    titulo: String(obj.titulo).trim(),
    centro: String(obj.centro ?? obj.titulo).trim(),
    subtitulo_acolhedor: String(obj.subtitulo_acolhedor ?? '').trim(),
    ramificacoes,
  }
}

export async function gerarFolhaExercicioIA(params: {
  tema: string
  faixa_etaria: FaixaEtariaMaterial
  abordagem_psicologo?: string | null
  instrucao_extra?: string | null
}): Promise<FolhaExercicioConteudo> {
  const raw = await callAssistenteApi<unknown>({
    acao: 'folha_exercicio',
    contexto: {
      tema: truncateText(params.tema, 160) ?? 'Tarefa da semana',
      faixa_etaria: params.faixa_etaria,
      abordagem_psicologo: params.abordagem_psicologo?.trim() || 'Psicologia Clínica',
      instrucao_extra: truncateText(params.instrucao_extra, 400),
    },
  })
  if (!raw || typeof raw !== 'object') {
    throw new Error('Não foi possível validar o rascunho da folha de exercício.')
  }
  const obj = raw as Record<string, unknown>
  const titulo = String(obj.titulo ?? '').trim()
  const instrucao = String(obj.instrucao_simples ?? '').trim()
  if (!titulo || !instrucao) {
    throw new Error('A folha de exercício retornada veio incompleta.')
  }

  const dias = normalizeStringArray(obj.dias_checklist)
  return {
    titulo,
    subtitulo_acolhedor: String(obj.subtitulo_acolhedor ?? '').trim(),
    instrucao_simples: instrucao,
    passos_praticos: normalizeStringArray(obj.passos_praticos),
    dias_checklist: dias.length > 0 ? dias : ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'],
    espaco_reflexao_titulo:
      String(obj.espaco_reflexao_titulo ?? '').trim() || 'Como foi praticar nesta semana?',
    perguntas_como_foi: normalizeStringArray(obj.perguntas_como_foi),
    frase_incentivo:
      String(obj.frase_incentivo ?? '').trim() ||
      'Um pequeno passo por dia já faz muita diferença!',
  }
}
