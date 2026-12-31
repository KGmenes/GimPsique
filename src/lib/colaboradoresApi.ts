import { getAuthBearerToken } from '@/lib/neon'

export type ColabModoEntrada =
  | 'livre_com_aviso'
  | 'codigo_email_celular'
  | 'aprovacao_sistema'

export type ColabVinculoStatus =
  | 'convite_pendente'
  | 'ativo'
  | 'pausado'
  | 'removido'
  | 'recusado'

export interface ColabVinculoItem {
  id: string
  psicologo_dono_id: string
  colaborador_psicologo_id: string | null
  codigo_vinculo: string
  convidado_email: string
  convidado_nome: string | null
  is_suporte_admin: boolean
  status: ColabVinculoStatus
  perm_agenda: boolean
  perm_pacientes_cadastro: boolean
  perm_financeiro: boolean
  modo_entrada: ColabModoEntrada
  liberacao_periodo_minutos: number
  inatividade_minutos: number
  inatividade_alterada_por: string | null
  inatividade_alterada_em: string | null
  acesso_liberado_ate: string | null
  acesso_liberado_permanente: boolean
  convite_aceito_em: string | null
  created_at: string
  // Campos enriquecidos dependendo da lista
  nome_exibicao?: string
  email_exibicao?: string
  colab_codigo_id?: string | null
  dono_nome?: string
  dono_email?: string
  dono_codigo_id?: string | null
  acesso_valido_agora?: boolean
  solicitacao_pendente_id?: string | null
  solicitacao_pendente_tipo?: 'aprovacao_sistema' | 'codigo_email_celular' | null
}

export interface ColabSolicitacaoEntradaItem {
  id: string
  vinculo_id: string
  tipo: 'aprovacao_sistema' | 'codigo_email_celular'
  periodo_minutos_solicitado: number
  motivo: string | null
  expires_at: string
  created_at: string
  codigo_vinculo: string
  is_suporte_admin: boolean
  perm_agenda: boolean
  perm_pacientes_cadastro: boolean
  perm_financeiro: boolean
  colaborador_nome: string
  colaborador_codigo_id: string | null
}

export interface ColabHistoricoItem {
  id: string
  vinculo_id: string | null
  ator_nome: string
  ator_codigo_id: string | null
  acao: string
  resumo: string
  detalhes: Record<string, unknown>
  lida_pelo_dono: boolean
  email_enviado: boolean
  created_at: string
}

export interface ColabPainelResponse {
  ok: true
  meu_perfil: {
    id: string
    nome: string
    email: string
    codigo_id: string | null
    is_super_admin: boolean
  }
  meus_colaboradores: ColabVinculoItem[]
  convites_recebidos: ColabVinculoItem[]
  contas_que_colaboro: ColabVinculoItem[]
  solicitacoes_pendentes: ColabSolicitacaoEntradaItem[]
  historico: ColabHistoricoItem[]
  nao_lidas_count: number
}

export interface ColabAlertasRapidosResponse {
  ok: true
  solicitacoes_pendentes: ColabSolicitacaoEntradaItem[]
  convites_recebidos_count: number
  notificacoes_nao_lidas: {
    id: string
    acao: string
    resumo: string
    ator_nome: string
    ator_codigo_id: string | null
    created_at: string
  }[]
  notificacoes_nao_lidas_count: number
}

export interface ColabWorkspacePaciente {
  id: string
  codigo_id: string | null
  nome: string
  telefone: string | null
  whatsapp: string | null
  email: string | null
  cpf: string | null
  data_nascimento: string | null
  endereco: string | null
  valor_sessao: number | null
  status: string
}

export interface ColabWorkspaceSessao {
  id: string
  paciente_id: string
  data_hora: string
  duracao_minutos: number
  modalidade: 'online' | 'presencial'
  status: string
  status_pagamento: string
  valor: number | null
  valor_recebido?: number | null
  forma_pagamento?: string | null
  data_pagamento?: string | null
  confirmacao_paciente_status?: string | null
}

export interface ColabWorkspaceTransacao {
  id: string
  paciente_id: string | null
  sessao_id: string | null
  tipo: 'receita' | 'despesa'
  categoria: string
  descricao: string
  valor: number
  status: string
  forma_pagamento: string | null
  data_vencimento: string
  data_pagamento: string | null
}

export interface ColabWorkspaceResponse {
  ok: true
  vinculo: {
    id: string
    codigo_vinculo: string
    dono_nome: string
    dono_codigo_id: string | null
    is_suporte_admin: boolean
    perm_agenda: boolean
    perm_pacientes_cadastro: boolean
    perm_financeiro: boolean
    modo_entrada: ColabModoEntrada
    liberacao_periodo_minutos: number
    inatividade_minutos: number
    acesso_liberado_ate: string | null
    acesso_liberado_permanente: boolean
  }
  pacientes: ColabWorkspacePaciente[]
  sessoes: ColabWorkspaceSessao[]
  transacoes: ColabWorkspaceTransacao[]
  sessoes_financeiro: ColabWorkspaceSessao[]
}

export const COLAB_INATIVIDADE_OPTIONS: { value: number; label: string }[] = [
  { value: 5, label: '5 minutos' },
  { value: 10, label: '10 minutos' },
  { value: 15, label: '15 minutos (padrão seguro)' },
  { value: 30, label: '30 minutos' },
  { value: 60, label: '60 minutos' },
  { value: 0, label: 'Nunca (não recomendado)' },
]

export const COLAB_LIBERACAO_PERIODO_OPTIONS: { value: number; label: string }[] = [
  { value: 30, label: 'A cada 30 minutos' },
  { value: 60, label: 'A cada 1 hora' },
  { value: 120, label: 'A cada 2 horas (padrão seguro)' },
  { value: 240, label: 'A cada 4 horas' },
  { value: 480, label: 'A cada 8 horas (expediente)' },
  { value: 1440, label: 'A cada 24 horas' },
  { value: 0, label: 'Nunca pedir novamente (até você revogar)' },
]

export const COLAB_MODO_ENTRADA_OPTIONS: {
  value: ColabModoEntrada
  label: string
  desc: string
}[] = [
  {
    value: 'aprovacao_sistema',
    label: 'Pedir aprovação dentro do sistema (padrão)',
    desc: 'Um aviso acende na sua tela para você aprovar ou recusar em 1 toque.',
  },
  {
    value: 'codigo_email_celular',
    label: 'Código enviado ao seu e-mail ou celular',
    desc: 'Um código de 6 dígitos é gerado para você informar ao colaborador.',
  },
  {
    value: 'livre_com_aviso',
    label: 'Entrar livre com aviso',
    desc: 'O colaborador entra direto e você é avisado por e-mail e no sistema.',
  },
]

export class ColabAccessError extends Error {
  revogado?: boolean
  expirado?: boolean
  constructor(message: string, opts?: { revogado?: boolean; expirado?: boolean }) {
    super(message)
    this.revogado = opts?.revogado
    this.expirado = opts?.expirado
  }
}

async function callColabEndpoint<T>(body: Record<string, unknown>): Promise<T> {
  const token = await getAuthBearerToken()
  if (!token) {
    throw new Error('Sessão expirada. Faça login novamente.')
  }

  const response = await fetch('/api/assinatura-checkout', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(body),
  })

  const data = (await response.json().catch(() => null)) as
    | (T & { error?: string; revogado?: boolean; expirado?: boolean; revogado_ou_expirado?: boolean })
    | null

  if (!response.ok || !data) {
    throw new ColabAccessError(data?.error || 'Não foi possível concluir a operação agora.', {
      revogado: Boolean(data?.revogado || data?.revogado_ou_expirado),
      expirado: Boolean(data?.expirado),
    })
  }
  return data
}

export function obterPainelColaboradores(): Promise<ColabPainelResponse> {
  return callColabEndpoint<ColabPainelResponse>({ acao: 'colab_obter_painel' })
}

export function obterAlertasColaboradores(): Promise<ColabAlertasRapidosResponse> {
  return callColabEndpoint<ColabAlertasRapidosResponse>({ acao: 'colab_alertas_rapidos' })
}

export function marcarNotificacoesColabLidas(): Promise<{ ok: true }> {
  return callColabEndpoint({ acao: 'colab_marcar_notificacoes_lidas' })
}

export function convidarColaborador(payload: {
  identificador: string
  nome_opcional?: string
  perm_agenda: boolean
  perm_pacientes_cadastro: boolean
  perm_financeiro: boolean
  modo_entrada: ColabModoEntrada
  liberacao_periodo_minutos: number
  inatividade_minutos: number
}): Promise<{ ok: true; vinculo: ColabVinculoItem; email_enviado: boolean; mensagem: string }> {
  return callColabEndpoint({ acao: 'colab_convidar', ...payload })
}

export function responderConviteColaborador(
  vinculoId: string,
  aceitar: boolean,
): Promise<{ ok: true; mensagem: string }> {
  return callColabEndpoint({ acao: 'colab_responder_convite', vinculoId, aceitar })
}

export function atualizarConfigColaborador(payload: {
  vinculoId: string
  perm_agenda?: boolean
  perm_pacientes_cadastro?: boolean
  perm_financeiro?: boolean
  modo_entrada?: ColabModoEntrada
  liberacao_periodo_minutos?: number
  inatividade_minutos?: number
  status?: 'ativo' | 'pausado' | 'removido'
  revogar_sessao_agora?: boolean
}): Promise<{ ok: true; mensagem: string }> {
  return callColabEndpoint({ acao: 'colab_atualizar_config', ...payload })
}

export function solicitarEntradaColaborador(
  vinculoId: string,
  reenviarCodigo = false,
): Promise<{
  ok: true
  autorizado: boolean
  aguardando_aprovacao?: boolean
  requer_codigo?: boolean
  solicitacao_id?: string
  expires_at?: string
  email_enviado?: boolean
  mensagem?: string
}> {
  return callColabEndpoint({
    acao: 'colab_solicitar_entrada',
    vinculoId,
    reenviar_codigo: reenviarCodigo,
  })
}

export function responderSolicitacaoEntrada(payload: {
  solicitacaoId: string
  aprovar: boolean
  periodo_minutos?: number
}): Promise<{ ok: true; mensagem: string }> {
  return callColabEndpoint({ acao: 'colab_responder_solicitacao', ...payload })
}

export function gerarCodigoManualDono(
  solicitacaoId: string,
): Promise<{ ok: true; codigo: string; expires_at: string }> {
  return callColabEndpoint({ acao: 'colab_gerar_codigo_manual_dono', solicitacaoId })
}

export function validarCodigoEntradaColaborador(
  solicitacaoId: string,
  codigo: string,
): Promise<{ ok: true; autorizado: boolean }> {
  return callColabEndpoint({ acao: 'colab_validar_codigo_entrada', solicitacaoId, codigo })
}

export function atualizarInatividadePeloColaborador(
  vinculoId: string,
  inatividadeMinutos: number,
): Promise<{ ok: true; inatividade_minutos: number; email_enviado: boolean; mensagem: string }> {
  return callColabEndpoint({
    acao: 'colab_atualizar_inatividade_colaborador',
    vinculoId,
    inatividade_minutos: inatividadeMinutos,
  })
}

export function carregarWorkspaceColaborador(vinculoId: string): Promise<ColabWorkspaceResponse> {
  return callColabEndpoint<ColabWorkspaceResponse>({
    acao: 'colab_workspace_carregar',
    vinculoId,
  })
}

export function criarSessaoComoColaborador(payload: {
  vinculoId: string
  paciente_id: string
  data_hora: string
  duracao_minutos: number
  modalidade: 'online' | 'presencial'
  valor?: number | null
}): Promise<{ ok: true; sessao: ColabWorkspaceSessao }> {
  return callColabEndpoint({ acao: 'colab_workspace_criar_sessao', ...payload })
}

export function atualizarSessaoComoColaborador(payload: {
  vinculoId: string
  sessao_id: string
  status?: string
  data_hora?: string
}): Promise<{ ok: true; sessao: ColabWorkspaceSessao }> {
  return callColabEndpoint({ acao: 'colab_workspace_atualizar_sessao', ...payload })
}

export function salvarPacienteComoColaborador(payload: {
  vinculoId: string
  paciente_id?: string
  nome: string
  telefone?: string
  whatsapp?: string
  email?: string
  cpf?: string
  data_nascimento?: string
  endereco?: string
  valor_sessao?: number | null
}): Promise<{ ok: true; paciente: ColabWorkspacePaciente }> {
  return callColabEndpoint({ acao: 'colab_workspace_salvar_paciente', ...payload })
}

export function criarTransacaoComoColaborador(payload: {
  vinculoId: string
  tipo: 'receita' | 'despesa'
  categoria?: string
  descricao: string
  valor: number
  status?: 'pago' | 'pendente'
  data_vencimento?: string
  forma_pagamento?: string
}): Promise<{ ok: true; transacao: ColabWorkspaceTransacao }> {
  return callColabEndpoint({ acao: 'colab_workspace_criar_transacao', ...payload })
}

export function marcarSessaoPagaComoColaborador(payload: {
  vinculoId: string
  sessao_id: string
  forma_pagamento?: string
}): Promise<{ ok: true; sessao: ColabWorkspaceSessao }> {
  return callColabEndpoint({ acao: 'colab_workspace_marcar_sessao_paga', ...payload })
}

export function listarContasSuporteAdmin(): Promise<{
  ok: true
  admin_codigo_id: string
  contas_suporte: ColabVinculoItem[]
}> {
  return callColabEndpoint({ acao: 'suporte_admin_listar' })
}
