import { getAuthBearerToken } from '@/lib/neon'

export type ClinicSharingLevel = 'nao_compartilhar' | 'ocupado_livre' | 'agenda_completa'
export type ClinicBillingMode = 'centralizada' | 'compartilhada'
export type ClinicMemberRole = 'conta_principal' | 'psicologo_afiliado' | 'secretaria'

export interface SeatPricingInfo {
  valorBase: number
  valorFinal: number
  descontoAplicado: boolean
  origemDesconto: 'nenhum' | 'acesso' | 'clinica' | 'fatura_unica'
  descontoMotivo: string | null
  descontoInicio: string | null
  descontoFim: string | null
  descontoPercentEfetivo: number
}

export interface ClinicaInfo {
  id: string
  nome: string
  dono_psicologo_id: string
  modo_cobranca: ClinicBillingMode
  proximo_modo_cobranca: ClinicBillingMode | null
  proximo_modo_vigencia_em: string | null
  agenda_compartilhada_nivel_padrao: ClinicSharingLevel
  aviso_pagamento_falho_em: string | null
}

export interface ClinicaMembroItem {
  id: string
  psicologo_id: string
  nome: string
  email?: string
  crp: string | null
  papel: ClinicMemberRole
  status: 'ativo' | 'pausado' | 'desligado'
  compartilhar_agenda_nivel: ClinicSharingLevel
  adicionado_em: string
  entra_na_proxima_cobranca: boolean
  pricing?: SeatPricingInfo
}

export interface ClinicaConvitePendente {
  id: string
  email: string
  nome_sugerido: string
  papel: 'psicologo_afiliado' | 'secretaria'
  status: string
  expires_at: string
  created_at: string
}

export interface ClinicaAuditoriaItem {
  id: string
  ator_nome: string
  acao: string
  alvo_nome: string | null
  detalhes: Record<string, unknown>
  created_at: string
}

export interface ClinicaResumoCobranca {
  acessos_pagantes?: number
  tem_secretaria_gratis?: boolean
  valor_base_unitario?: number
  valor_novo_acesso?: number
  valor_base_total?: number
  valor_mensal_final?: number
  valor_se_adicionar_um?: number
  modo_cobranca: ClinicBillingMode
  proximo_modo_cobranca: ClinicBillingMode | null
  proximo_modo_vigencia_em?: string | null
  desconto_clinica_ativo?: boolean
  desconto_clinica_motivo?: string | null
  desconto_clinica_inicio?: string | null
  desconto_clinica_fim?: string | null
  valor_meu_acesso?: number
  desconto_meu_acesso_ativo?: boolean
  desconto_meu_acesso_motivo?: string | null
  desconto_meu_acesso_inicio?: string | null
  desconto_meu_acesso_fim?: string | null
}

export interface ClinicaEstadoResponse {
  ok: true
  papel_atual: ClinicMemberRole | 'autonomo'
  clinica: ClinicaInfo | null
  meu_membro: {
    id: string
    papel: ClinicMemberRole
    status: 'ativo' | 'pausado' | 'desligado'
    compartilhar_agenda_nivel: ClinicSharingLevel
    pricing: SeatPricingInfo
  } | null
  membros: ClinicaMembroItem[]
  convites_pendentes: ClinicaConvitePendente[]
  auditoria: ClinicaAuditoriaItem[]
  resumo_cobranca: ClinicaResumoCobranca | null
  numeros_clinica: {
    por_psicologo: {
      psicologo_id: string
      nome: string
      papel: ClinicMemberRole
      status: string
      sessoes_mes: number
      realizadas_mes: number
      agendadas_futuras: number
    }[]
  } | null
  dono_assinatura: {
    nome: string
    status_conta: string
    status_assinatura: string | null
    paid_until: string | null
    trial_ends_at: string | null
    aviso_pagamento_falho_em: string | null
  } | null
  meu_preco?: SeatPricingInfo
}

export interface AgendaEquipeSessao {
  id: string
  psicologo_id: string
  psicologo_nome: string
  paciente_id?: string
  paciente_nome?: string
  paciente_telefone?: string | null
  data_hora: string
  duracao_minutos: number
  modalidade?: string
  status: string
  confirmacao_status?: string | null
  confirmacao_token?: string | null
  nivel: 'ocupado_livre' | 'agenda_completa'
}

export interface AgendaEquipeResponse {
  ok: true
  papel_atual: ClinicMemberRole
  nivel_clinica: ClinicSharingLevel
  profissionais: {
    psicologo_id: string
    nome: string
    duracao_sessao_padrao: number
    nivel_visivel: ClinicSharingLevel
  }[]
  sessoes: AgendaEquipeSessao[]
  pacientes_recepcao: {
    id: string
    psicologo_id: string
    nome: string
    telefone: string | null
  }[]
}

export interface SecretariaPagamentoItem {
  sessao_id: string
  psicologo_id: string
  psicologo_nome: string
  paciente_nome: string
  paciente_telefone: string | null
  data_hora: string
  status: string
  status_pagamento: string
  valor: number
  valor_pago: number
  forma_pagamento: string | null
  data_pagamento: string | null
  mensagem_cobranca: string
}

async function callClinicEndpoint<T>(
  body: Record<string, unknown>,
  options?: { public?: boolean },
): Promise<T> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' }
  if (!options?.public) {
    const token = await getAuthBearerToken()
    if (!token) {
      throw new Error('Sessão expirada. Faça login novamente.')
    }
    headers.Authorization = `Bearer ${token}`
  }

  const response = await fetch('/api/assinatura-checkout', {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
  })

  const data = (await response.json().catch(() => null)) as (T & { error?: string }) | null
  if (!response.ok || !data) {
    throw new Error(data?.error || 'Não foi possível concluir a operação da clínica agora.')
  }
  return data
}

export function obterEstadoClinica(): Promise<ClinicaEstadoResponse> {
  return callClinicEndpoint<ClinicaEstadoResponse>({ acao: 'clinica_obter_estado' })
}

export function ativarOuAtualizarClinica(payload: {
  nome?: string
  agenda_compartilhada_nivel_padrao?: ClinicSharingLevel
  modo_cobranca?: ClinicBillingMode
}): Promise<{ ok: true; clinica_id?: string; mensagem: string }> {
  return callClinicEndpoint({ acao: 'clinica_ativar_ou_atualizar', ...payload })
}

export function convidarMembroClinica(payload: {
  nome: string
  email: string
  papel: 'psicologo_afiliado' | 'secretaria'
}): Promise<{ ok: true; inviteUrl: string; emailEnviado: boolean; mensagem: string }> {
  return callClinicEndpoint({ acao: 'clinica_convidar_membro', ...payload })
}

export function cancelarConviteClinica(conviteId: string): Promise<{ ok: true }> {
  return callClinicEndpoint({ acao: 'clinica_cancelar_convite', conviteId })
}

export function consultarConvitePublico(token: string): Promise<{
  ok: true
  convite: {
    clinica_nome: string
    convidado_por_nome: string
    email: string
    email_mascarado: string
    nome_sugerido: string
    papel: 'psicologo_afiliado' | 'secretaria'
    expires_at: string
    ja_tem_conta: boolean
  }
}> {
  return callClinicEndpoint({ acao: 'clinica_info_convite', token }, { public: true })
}

export function aceitarConviteClinica(token: string): Promise<{
  ok: true
  clinica_nome: string
  papel: 'psicologo_afiliado' | 'secretaria'
  mensagem: string
}> {
  return callClinicEndpoint({ acao: 'clinica_aceitar_convite', token })
}

export function atualizarCompartilhamentoAgenda(
  compartilhar_agenda_nivel: ClinicSharingLevel,
): Promise<{ ok: true; compartilhar_agenda_nivel: ClinicSharingLevel }> {
  return callClinicEndpoint({
    acao: 'clinica_atualizar_compartilhamento',
    compartilhar_agenda_nivel,
  })
}

export function desligarMembroClinica(
  psicologoId: string,
): Promise<{ ok: true; mensagem: string }> {
  return callClinicEndpoint({ acao: 'clinica_desligar_membro', psicologoId })
}

export function sairDaClinica(): Promise<{ ok: true; mensagem: string }> {
  return callClinicEndpoint({ acao: 'clinica_sair_da_clinica' })
}

export function obterAgendaEquipe(params?: {
  inicioIso?: string
  fimIso?: string
}): Promise<AgendaEquipeResponse> {
  return callClinicEndpoint<AgendaEquipeResponse>({
    acao: 'clinica_agenda_equipe',
    ...params,
  })
}

export function executarAcaoSecretariaAgenda(payload: {
  subacao: 'criar_sessao' | 'remarcar_sessao' | 'confirmar_presenca' | 'cadastrar_paciente_basico'
  psicologoId?: string
  pacienteId?: string
  sessaoId?: string
  dataHora?: string
  duracaoMinutos?: number
  modalidade?: 'presencial' | 'online'
  nome?: string
  telefone?: string
}): Promise<{ ok: true; sessao_id?: string; paciente?: { id: string; nome: string; telefone: string | null } }> {
  return callClinicEndpoint({ acao: 'clinica_secretaria_acao_agenda', ...payload })
}

export function obterPagamentosSecretaria(mes?: string): Promise<{
  ok: true
  mes: string
  itens: SecretariaPagamentoItem[]
}> {
  return callClinicEndpoint({ acao: 'clinica_secretaria_pagamentos', mes })
}

export function marcarPagamentoSecretaria(payload: {
  sessaoId: string
  formaPagamento: string
}): Promise<{ ok: true }> {
  return callClinicEndpoint({ acao: 'clinica_secretaria_marcar_pago', ...payload })
}
