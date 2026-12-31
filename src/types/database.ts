export type PacienteStatus = 'ativo' | 'pausa' | 'alta' | 'inativo'
export type ModalidadePreferida = 'presencial' | 'online' | 'hibrido'
export type ModalidadeSessao = 'presencial' | 'online'
export type NivelRisco = 'baixo' | 'moderado' | 'alto'

export type SessaoStatus =
  | 'aguardando_confirmacao'
  | 'agendada'
  | 'confirmada'
  | 'realizada'
  | 'falta'
  | 'falta_justificada'
  | 'remarcada'
  | 'cancelada'

export const SESSAO_STATUS_OPTIONS: { value: SessaoStatus; label: string; shortLabel: string }[] = [
  {
    value: 'aguardando_confirmacao',
    label: 'Aguardando confirmação',
    shortLabel: 'Aguard. confirm.',
  },
  { value: 'agendada', label: 'Agendada', shortLabel: 'Agendada' },
  { value: 'confirmada', label: 'Confirmada', shortLabel: 'Confirmada' },
  { value: 'realizada', label: 'Realizada', shortLabel: 'Realizada' },
  { value: 'falta', label: 'Falta', shortLabel: 'Falta' },
  { value: 'falta_justificada', label: 'Falta justificada', shortLabel: 'Falta justif.' },
  { value: 'remarcada', label: 'Remarcada', shortLabel: 'Remarcada' },
  { value: 'cancelada', label: 'Cancelada', shortLabel: 'Cancelada' },
]

export type StatusPagamentoSessao = 'pago' | 'parcial' | 'pendente' | 'isento' | 'pacote'
export type TratamentoCancelamento = 'manter_receita' | 'estorno' | 'credito'
export type ConfirmacaoPacienteStatus = 'confirmada' | 'remarcacao_solicitada'
export type CanalCobrancaGentil = 'whatsapp' | 'email'
export type PeriodoListaEspera = 'manha' | 'tarde' | 'noite'
export type StatusListaEspera = 'aguardando' | 'atendido' | 'removido'
export type TipoMaterialPaciente = 'mapa_mental' | 'folha_exercicio'
export type FaixaEtariaMaterial = 'crianca' | 'adolescente' | 'adulto'

export interface EvolucaoHistoricoEntry {
  texto: string
  editado_em: string
}

export type FormaPagamentoSessao =
  | 'pix'
  | 'cartao_credito'
  | 'cartao_debito'
  | 'dinheiro'
  | 'transferencia'
  | 'convenio'

export type FormaPagamentoTransacao = FormaPagamentoSessao | 'boleto'

export type TipoDocumentoClinico =
  | 'plano_terapeutico'
  | 'atividade_terapeutica'
  | 'declaracao_comparecimento'
  | 'atestado_psicologico'
  | 'relatorio_psicologico'
  | 'resumo_evolutivo'

export type TipoTransacao = 'receita' | 'despesa'
export type StatusTransacao = 'pago' | 'pendente' | 'atrasado' | 'cancelado'
export type UserRole = 'super_admin' | 'colaborador' | 'psicologo'
export type StatusConta = 'pendente' | 'ativo' | 'bloqueado'

export interface PermissoesColaborador {
  pode_aprovar_psicologos: boolean
  pode_resetar_senhas: boolean
  pode_editar_perfil_suporte: boolean
  pode_ver_documentacao?: boolean
}

export type LogoFormato = 'quadrado' | 'redondo'
export type CorPrincipal = 'azul' | 'verde' | 'roxo' | 'rosa' | 'laranja' | 'cinza'
export type TemaSistema = 'claro' | 'escuro'
export type TamanhoFonte = 'pequeno' | 'normal' | 'grande'
export type TelaInicial = 'dashboard' | 'agenda' | 'pacientes'
export type ChavePixTipo = 'aleatoria' | 'email' | 'telefone' | 'cpf' | 'cnpj'

export interface PreferenciasVisualizacao {
  agenda_expandir_todos?: boolean
  financeiro_detalhes_abertos?: boolean
  financeiro_grafico_aberto?: boolean
  dashboard_detalhes_abertos?: boolean
  dashboard_grafico_aberto?: boolean
  relatorio_detalhes_abertos?: boolean
}

export interface Psicologo {
  id: string
  auth_user_id: string
  codigo_id?: string | null
  nome: string
  email: string
  crp: string | null
  abordagem: string | null
  telefone: string | null
  clinica_nome: string | null
  cidade_uf: string | null
  valor_sessao_padrao: number | null
  duracao_sessao_padrao: number | null
  bio_assinatura: string | null
  role: UserRole
  tipo_acesso?: 'psicologo' | 'secretaria'
  clinica_id?: string | null
  clinica_papel?: 'conta_principal' | 'psicologo_afiliado' | 'secretaria' | null
  status_conta: StatusConta
  permissoes_colaborador?: Partial<PermissoesColaborador> | null
  aprovado_em?: string | null
  observacao_admin?: string | null
  plano_nome?: string | null
  valor_mensalidade?: number | string | null
  status_assinatura?: 'trial' | 'ativa' | 'atrasada' | 'cancelada' | 'isenta' | null
  trial_ate?: string | null
  trial_ends_at?: string | null
  paid_until?: string | null
  desconto_proxima_fatura_percent?: number | string | null
  desconto_valor_fixo?: number | string | null
  desconto_motivo?: string | null
  desconto_inicio?: string | null
  desconto_fim?: string | null
  asaas_customer_id?: string | null
  backup_email_ativo?: boolean
  backup_email_destino?: string | null
  ultimo_backup_em?: string | null
  backup_intervalo_dias?: 0 | 1 | 3 | 7 | 15 | 30 | number | null
  backup_ultimo_manual_em?: string | null
  tranca_inatividade_minutos?: 0 | 5 | 10 | 15 | 30 | number | null
  deslogar_inatividade_minutos?: 0 | 15 | 30 | 60 | 120 | number | null
  two_factor_ativo?: boolean
  two_factor_ja_configurado?: boolean
  senha_atualizada_em?: string | null
  senha_forte_admin?: boolean | null
  ia_limite_mensal?: number | null
  thami_limite_diario?: number | null
  // Parte 1 — Personalização visual
  logo_url?: string | null
  logo_formato?: LogoFormato | null
  cor_principal?: CorPrincipal | null
  // Parte 3 — Conforto visual
  tema?: TemaSistema | null
  foto_url?: string | null
  tamanho_fonte?: TamanhoFonte | null
  tela_inicial?: TelaInicial | null
  // Parte 4 — Identidade profissional nos documentos e cobranças
  assinatura_url?: string | null
  chave_pix?: string | null
  chave_pix_tipo?: ChavePixTipo | string | null
  mensagem_whatsapp_padrao?: string | null
  modalidade_sessao_padrao?: ModalidadeSessao | null
  dias_atendimento?: number[] | null
  horario_atendimento_inicio?: string | null
  horario_atendimento_fim?: string | null
  // Página pública de agendamento online
  agendamento_online_ativo?: boolean
  agendamento_slug?: string | null
  // Página pública do psicólogo (gimpsique.com.br/nome)
  pagina_publica_ativa?: boolean
  pagina_publica_slug?: string | null
  pagina_publica_bio?: string | null
  pagina_publica_especialidades?: string[] | null
  pagina_publica_mostrar_abordagem?: boolean
  pagina_publica_cidade?: string | null
  pagina_publica_atendimento_online?: boolean
  pagina_publica_atendimento_presencial?: boolean
  pagina_publica_mostrar_endereco_consultorio?: boolean
  pagina_publica_endereco_consultorio_id?: string | null
  pagina_publica_bloqueada_admin?: boolean
  pagina_publica_bloqueio_motivo?: string | null
  pagina_publica_bloqueada_em?: string | null
  // Lembrete automático de sessão por e-mail (24h antes)
  lembrete_email_ativo?: boolean
  // Cobrança gentil automática e assistida
  cobranca_gentil_ativo?: boolean
  cobranca_gentil_email_ativo?: boolean
  cobranca_gentil_dias_apos_sessao?: number | null
  cobranca_gentil_intervalo_dias?: number | null
  mensagem_cobranca_padrao?: string | null
  // Lista de espera inteligente
  mensagem_lista_espera_padrao?: string | null
  // Aceite de Termos & Política de Privacidade + Confirmação de e-mail
  termos_aceitos_em?: string | null
  // Preferências de expandir/encolher nas telas internas (salvas por psicólogo)
  preferencias_visualizacao?: PreferenciasVisualizacao | null
  termos_versao?: string | null
  termos_aceitos_ip?: string | null
  termos_aceitos_navegador?: string | null
  email_confirmado?: boolean
  email_confirmado_em?: string | null
  email_confirmacao_envio_status?: 'enviado' | 'nao_configurado' | 'falha_envio' | 'confirmado_manual' | null
  ultima_versao_novidades_vista?: string | null
  tutorial_status?: 'pendente' | 'em_andamento' | 'pulado' | 'concluido' | null
  tutorial_passo_atual?: number | null
  tutorial_concluido_em?: string | null
  aviso_completo_visto_em?: string | null
  created_at: string
  updated_at: string
}

export interface Paciente {
  id: string
  psicologo_id: string
  codigo_id?: string | null
  nome: string
  status: PacienteStatus
  data_nascimento: string | null
  genero: string | null
  cpf: string | null
  estado_civil: string | null
  profissao: string | null
  telefone: string | null
  whatsapp: string | null
  email: string | null
  endereco?: string | null
  contato_emergencia_nome: string | null
  contato_emergencia_telefone: string | null
  contato_emergencia_parentesco: string | null
  responsavel_legal: string | null
  valor_sessao: number | null
  credito_saldo?: number | null
  modalidade_preferida: ModalidadePreferida | null
  data_inicio_tratamento: string | null
  queixa_principal: string | null
  demanda_inicial: string | null
  objetivos_terapeuticos: string[]
  objetivo_texto: string | null
  historico_clinico: string | null
  historico_familiar: string | null
  acompanhamento_psiquiatrico: boolean
  psiquiatra_contato: string | null
  medicamentos: string | null
  hipotese_diagnostica: string | null
  nivel_risco: NivelRisco
  alertas_clinicos: string | null
  qualidade_sono: string | null
  horario_acorda: string | null
  horario_dorme: string | null
  rede_apoio: string | null
  atividade_fisica: boolean
  atividade_fisica_descricao: string | null
  habitos_lazer: string | null
  observacoes: string | null
  origem_agendamento_online?: boolean
  receber_lembrete_email?: boolean
  receber_cobranca_gentil?: boolean
  created_at: string
  updated_at: string
}

export interface Sessao {
  id: string
  psicologo_id: string
  paciente_id: string
  data_hora: string
  duracao_minutos: number
  modalidade: ModalidadeSessao
  link_teleconsulta: string | null
  status: SessaoStatus
  humor_escala: number | null
  ansiedade_escala: number | null
  emocoes: string[]
  temas_abordados: string | null
  evolucao_prontuario: string | null
  evolucao_editada_em?: string | null
  evolucao_historico?: EvolucaoHistoricoEntry[] | null
  anotacoes_privadas: string | null
  plano_acao_casa: string | null
  proxima_sessao: string | null
  valor: number | null
  valor_recebido?: number | null
  cobrar_falta?: boolean
  tratamento_cancelamento?: TratamentoCancelamento | null
  status_pagamento: StatusPagamentoSessao
  forma_pagamento: FormaPagamentoSessao | null
  data_pagamento: string | null
  origem_agendamento_online?: boolean
  lembrete_email_enviado_em?: string | null
  lembrete_email_para_data_hora?: string | null
  lembrete_email_falhou_em?: string | null
  lembrete_email_erro?: string | null
  confirmacao_token?: string | null
  confirmacao_paciente_status?: ConfirmacaoPacienteStatus | null
  confirmacao_paciente_em?: string | null
  ultima_cobranca_em?: string | null
  ultima_cobranca_canal?: CanalCobrancaGentil | null
  total_cobrancas_enviadas?: number | null
  consultorio_endereco_id?: string | null
  created_at: string
  updated_at: string
}

export interface DocumentoClinico {
  id: string
  psicologo_id: string
  paciente_id: string
  tipo: TipoDocumentoClinico
  titulo: string
  conteudo: Record<string, unknown>
  gerado_por_ia: boolean
  created_at: string
  updated_at: string
}

export interface TransacaoFinanceira {
  id: string
  psicologo_id: string
  paciente_id: string | null
  sessao_id: string | null
  tipo: TipoTransacao
  categoria: string
  descricao: string
  valor: number
  status: StatusTransacao
  forma_pagamento: FormaPagamentoTransacao | null
  data_vencimento: string
  data_pagamento: string | null
  observacoes: string | null
  origem_agendamento_online?: boolean
  receber_lembrete_email?: boolean
  receber_cobranca_gentil?: boolean
  created_at: string
  updated_at: string
}

export interface ReciboEmitido {
  id: string
  psicologo_id: string
  paciente_id: string
  sessao_id: string
  numero_recibo: string
  versao: number
  eh_retificacao: boolean
  recibo_anterior_id: string | null
  valor: number
  motivo_referencia: string
  emitido_em: string
}

export type AcaoAuditoriaFinanceira =
  | 'edicao'
  | 'exclusao'
  | 'cancelamento_pago'
  | 'estorno'
  | 'credito'
  | 'pagamento_parcial'

export interface AuditoriaFinanceira {
  id: string
  psicologo_id: string
  entidade: 'transacao' | 'sessao'
  entidade_id: string
  acao: AcaoAuditoriaFinanceira
  descricao_item: string
  usuario_nome: string
  valor_anterior: number | null
  valor_novo: number | null
  status_anterior: string | null
  status_novo: string | null
  detalhes: string | null
  created_at: string
}

export type TipoEventoAssinatura =
  | 'cadastro'
  | 'fim_teste'
  | 'pagamento_confirmado'
  | 'liberacao_manual'
  | 'desconto_concedido'
  | 'desconto_usado'
  | 'bloqueio_manual'
  | 'desbloqueio_manual'
  | 'checkout_criado'

export interface AssinaturaEvento {
  id: string
  psicologo_id?: string
  tipo: TipoEventoAssinatura
  descricao: string
  valor: number | string | null
  forma_pagamento: string | null
  dias_adicionados: number | null
  desconto_percent: number | string | null
  ator_email: string | null
  created_at: string
}

export const ABORDAGENS_TERAPEUTICAS = [
  'Terapia Cognitivo-Comportamental (TCC)',
  'Psicanálise',
  'Gestalt-terapia',
  'Terapia Sistêmica',
  'Abordagem Centrada na Pessoa (Humanista)',
  'Terapia de Aceitação e Compromisso (ACT)',
  'Psicologia Analítica (Junguiana)',
  'Terapia Integrativa',
  'Outra',
] as const

export const OBJETIVOS_TERAPEUTICOS_OPTIONS = [
  'Ansiedade',
  'Depressão',
  'Autoconhecimento',
  'Relacionamentos',
  'Carreira e Burnout',
  'Luto',
  'Autoestima',
  'Regulação emocional',
  'TDAH e Foco',
  'Traumas',
] as const

export const GENERO_OPTIONS = [
  'Feminino',
  'Masculino',
  'Não-binário',
  'Outro',
  'Prefiro não informar',
] as const

export const ESTADO_CIVIL_OPTIONS = [
  'Solteiro(a)',
  'Casado(a)',
  'União estável',
  'Divorciado(a)',
  'Viúvo(a)',
  'Outro',
] as const

export const QUALIDADE_SONO_OPTIONS = [
  'Ótima',
  'Regular',
  'Irregular',
  'Insônia / Ruim',
] as const

export interface MapaMentalRamificacao {
  titulo: string
  itens: string[]
}

export interface MapaMentalConteudo {
  titulo: string
  centro: string
  subtitulo_acolhedor: string
  ramificacoes: MapaMentalRamificacao[]
}

export interface FolhaExercicioConteudo {
  titulo: string
  subtitulo_acolhedor: string
  instrucao_simples: string
  passos_praticos: string[]
  dias_checklist: string[]
  espaco_reflexao_titulo: string
  perguntas_como_foi: string[]
  frase_incentivo: string
}

export interface MaterialPaciente {
  id: string
  psicologo_id: string
  paciente_id: string
  tipo: TipoMaterialPaciente
  tema: string
  titulo: string
  faixa_etaria: FaixaEtariaMaterial
  cor_tema: CorPrincipal | string
  conteudo: Record<string, unknown>
  gerado_por_ia: boolean
  entregue_em: string | null
  created_at: string
  updated_at: string
}

export interface ListaEsperaItem {
  id: string
  psicologo_id: string
  paciente_id: string | null
  nome: string
  telefone: string
  dias_preferidos: number[]
  periodos_preferidos: PeriodoListaEspera[]
  preferencia_texto: string | null
  observacao: string | null
  ordem: number
  status: StatusListaEspera
  ultima_oferta_em: string | null
  created_at: string
  updated_at: string
}

export interface CobrancaLembreteHistorico {
  id: string
  psicologo_id: string
  paciente_id: string
  sessao_id: string
  canal: CanalCobrancaGentil
  valor: number | string
  mensagem_resumo: string | null
  enviado_em: string
}

export interface ReceitaSaudeCompetencia {
  id: string
  psicologo_id: string
  ano: number
  mes: number
  emitido: boolean
  emitido_em: string
  quantidade_recibos: number
  valor_total: number
  updated_at: string
}

export type TipoFeedbackUsuario = 'sugestao' | 'reclamacao' | 'elogio' | 'outro'
export type StatusFeedbackUsuario = 'nova' | 'lida' | 'resolvida'

export interface FeedbackUsuario {
  id: string
  psicologo_id: string
  tipo: TipoFeedbackUsuario
  titulo: string
  mensagem: string
  status: StatusFeedbackUsuario
  lida_em: string | null
  resolvida_em: string | null
  created_at: string
  updated_at: string
}

export interface SeedMktInteresse {
  id: string
  psicologo_id: string
  nome: string
  email: string
  created_at: string
}

export type StatusPedidoJogo = 'novo' | 'em_contato' | 'concluido'

export interface JogoPersonalizadoPedido {
  id: string
  psicologo_id: string
  nome: string
  email: string
  ideia: string
  status: StatusPedidoJogo
  created_at: string
  updated_at: string
}

export interface JogoProgresso {
  id: string
  psicologo_id: string
  paciente_id: string
  jogo_slug: string
  dificuldade: 'facil' | 'normal'
  fases_concluidas: number
  concluido: boolean
  ultimo_acesso_em: string
  created_at: string
  updated_at: string
}

export interface SistemaVersaoNovidade {
  versao: string
  titulo: string
  itens: string[]
  ativa: boolean
  publicada_em: string
  updated_at: string
}

export interface ConsultorioEndereco {
  id: string
  psicologo_id: string
  nome_local: string
  endereco_completo: string
  is_principal: boolean
  created_at: string
  updated_at: string
}

export type TipoVitrineDigital = 'site_proprio' | 'landing_page' | 'sistema_sob_medida'

export interface VitrineDigitalInteresse {
  id: string
  psicologo_id: string
  nome: string
  email: string
  tipo: TipoVitrineDigital
  created_at: string
}

export interface AdminLoginLog {
  id: string
  psicologo_id: string
  evento: 'login_2fa_ok' | 'login_2fa_recuperacao' | '2fa_ativado' | 'reset_emergencia_detectado'
  ip: string | null
  aparelho: string | null
  detalhes: string | null
  created_at: string
}

export const EMOCOES_OPTIONS = [
  'Calmo',
  'Ansioso',
  'Triste',
  'Sobrecarregado',
  'Motivado',
  'Irritado',
  'Confiante',
  'Apático',
  'Grato',
] as const
