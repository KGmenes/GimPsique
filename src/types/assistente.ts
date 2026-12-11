export interface PlanoTerapeuticoFase {
  fase: string
  foco: string
  intervencoes: string[]
}

export interface AtividadeEntreSessoes {
  titulo: string
  objetivo: string
  instrucoes: string
}

export interface PlanoTerapeuticoConteudo {
  titulo: string
  abordagem_utilizada: string
  resumo_clinico: string
  objetivos: {
    curto_prazo: string[]
    medio_prazo: string[]
    longo_prazo: string[]
  }
  fases: PlanoTerapeuticoFase[]
  atividades_entre_sessoes: AtividadeEntreSessoes[]
  indicadores_progresso: string[]
}

export interface AtividadeTerapeuticaConteudo {
  titulo: string
  abordagem_utilizada: string
  objetivo_clinico: string
  orientacoes_paciente: string
  passos: string[]
  perguntas_reflexao: string[]
  frequencia_sugerida: string
  observacoes_psicologo: string
}

export interface EvolucaoEstruturadaResposta {
  evolucao_prontuario: string
  temas_sugeridos: string
  plano_acao_casa_sugerido: string
  aviso_etico: string
}

export type AcaoAssistenteClinico =
  | 'plano_terapeutico'
  | 'estruturar_evolucao'
  | 'atividade_terapeutica'

/**
 * Contexto estritamente anonimizado enviado ao backend (/api/assistente-clinico).
 * Nunca inclui nome completo, CPF, telefone, WhatsApp, e-mail, contatos de emergência
 * nem anotações privadas sigilosas.
 */
export interface ContextoClinicoAnonimizado {
  faixa_etaria: string | null
  genero: string | null
  abordagem_psicologo: string
  queixa_principal: string | null
  demanda_inicial: string | null
  objetivos_terapeuticos: string[]
  objetivo_texto: string | null
  historico_clinico_resumido: string | null
  acompanhamento_psiquiatrico: boolean
  nivel_risco: 'baixo' | 'moderado' | 'alto'
  qualidade_sono: string | null
  rotina_resumida: string | null
  escalas_recentes: {
    total_sessoes_recentes: number
    humor_medio: number | null
    ansiedade_media: number | null
    emocoes_frequentes: string[]
  }
  foco_adicional?: string | null
}

export interface ContextoEvolucaoAnonimizado {
  abordagem_psicologo: string
  modalidade: 'online' | 'presencial'
  duracao_minutos: number
  humor_escala: number | null
  ansiedade_escala: number | null
  emocoes: string[]
  temas_abordados: string | null
  topicos_rascunho: string
  plano_acao_casa_atual: string | null
}
