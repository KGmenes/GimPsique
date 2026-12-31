import { getAuthBearerToken } from '@/lib/neon'
import type {
  AssinaturaEvento,
  PermissoesColaborador,
  SistemaVersaoNovidade,
  StatusConta,
  StatusFeedbackUsuario,
  TipoFeedbackUsuario,
  UserRole,
} from '@/types/database'

export interface AdminActorInfo {
  id: string
  nome: string
  email: string
  role: UserRole
  is_super_admin: boolean
  permissoes: PermissoesColaborador
}

export type StatusAssinatura = 'trial' | 'ativa' | 'atrasada' | 'cancelada' | 'isenta'
export type StatusCobrancaAssinatura = 'pendente' | 'pago' | 'atrasado' | 'isento' | 'cancelado'
export type FormaPagamentoAssinatura =
  | 'pix'
  | 'cartao_credito'
  | 'cartao_debito'
  | 'boleto'
  | 'transferencia'
  | 'dinheiro'

export interface AdminPsicologoRow {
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
  role: 'psicologo'
  tipo_acesso?: 'psicologo' | 'secretaria'
  clinica_id?: string | null
  clinica_papel?: 'conta_principal' | 'psicologo_afiliado' | 'secretaria' | null
  status_conta: StatusConta
  aprovado_em: string | null
  observacao_admin: string | null
  plano_nome: string | null
  valor_mensalidade: number | string | null
  dia_vencimento: number | null
  status_assinatura: StatusAssinatura | null
  trial_ate: string | null
  trial_ends_at: string | null
  paid_until: string | null
  desconto_proxima_fatura_percent: number | string | null
  desconto_valor_fixo?: number | string | null
  desconto_motivo?: string | null
  desconto_inicio?: string | null
  desconto_fim?: string | null
  asaas_customer_id: string | null
  ia_limite_mensal: number | null
  thami_limite_diario: number | null
  ia_uso_mes_atual: number | null
  thami_uso_mes_atual: number | null
  thami_uso_hoje: number | null
  ia_uso_total: number | null
  termos_aceitos_em: string | null
  termos_versao: string | null
  termos_aceitos_ip: string | null
  termos_aceitos_navegador: string | null
  email_confirmado?: boolean
  email_confirmado_em: string | null
  email_confirmacao_envio_status: 'enviado' | 'nao_configurado' | 'falha_envio' | 'confirmado_manual' | null
  pagina_publica_ativa?: boolean
  pagina_publica_slug?: string | null
  pagina_publica_bloqueada_admin?: boolean
  pagina_publica_bloqueio_motivo?: string | null
  pagina_publica_bloqueada_em?: string | null
  created_at: string
  total_pacientes: number
  total_sessoes: number
}

export interface AdminCobrancaAssinaturaRow {
  id: string
  psicologo_id: string
  competencia: string
  descricao: string
  valor: number | string
  data_vencimento: string
  data_pagamento: string | null
  status: StatusCobrancaAssinatura
  forma_pagamento: FormaPagamentoAssinatura | null
  numero_recibo: string | null
  observacoes: string | null
  created_at: string
  psicologo_nome: string
  psicologo_email: string
  psicologo_crp: string | null
  psicologo_telefone: string | null
  psicologo_clinica: string | null
  psicologo_plano: string | null
}

export interface AdminColaboradorRow {
  id: string
  auth_user_id: string
  nome: string
  email: string
  telefone: string | null
  role: 'colaborador'
  status_conta: StatusConta
  permissoes_colaborador: Partial<PermissoesColaborador> | null
  aprovado_em: string | null
  observacao_admin: string | null
  created_at: string
}

export interface AdminAuditLogRow {
  id: string
  actor_email: string
  actor_role: string
  acao: string
  alvo_email: string | null
  detalhes: Record<string, unknown>
  created_at: string
}

export interface AdminIaUsoMensalRow {
  id: string
  psicologo_id: string
  psicologo_nome: string
  psicologo_email: string
  ia_limite_mensal: number | null
  ano: number
  mes: number
  geracoes_usadas: number
  ultima_geracao_em: string | null
}

export interface AdminFeedbackUsuarioRow {
  id: string
  psicologo_id: string
  psicologo_nome: string
  psicologo_email: string
  tipo: TipoFeedbackUsuario
  titulo: string
  mensagem: string
  status: StatusFeedbackUsuario
  lida_em: string | null
  resolvida_em: string | null
  created_at: string
  updated_at: string
}

export interface AdminSeedMktInteresseRow {
  id: string
  psicologo_id: string
  nome: string
  email: string
  psicologo_crp: string | null
  psicologo_telefone: string | null
  created_at: string
}

export interface AdminVitrineDigitalInteresseRow {
  id: string
  psicologo_id: string
  nome: string
  email: string
  tipo: 'site_proprio' | 'landing_page' | 'sistema_sob_medida'
  psicologo_crp: string | null
  psicologo_telefone: string | null
  created_at: string
}

export interface AdminJogoPedidoRow {
  id: string
  psicologo_id: string
  nome: string
  email: string
  ideia: string
  status: 'novo' | 'em_contato' | 'concluido'
  psicologo_crp: string | null
  psicologo_telefone: string | null
  created_at: string
  updated_at: string
}

export interface AdminThamiUsoMensalRow {
  id: string
  psicologo_id: string
  psicologo_nome: string
  psicologo_email: string
  thami_limite_diario: number | null
  ano: number
  mes: number
  mensagens_usadas: number
  ultima_mensagem_em: string | null
}

export interface AdminClinicaMembroRow {
  id: string
  clinica_id: string
  psicologo_id: string
  papel: 'conta_principal' | 'psicologo_afiliado' | 'secretaria'
  status: 'ativo' | 'pausado' | 'desligado'
  compartilhar_agenda_nivel: string
  valor_acesso_personalizado: number | string | null
  desconto_percent: number | string | null
  desconto_motivo: string | null
  desconto_inicio: string | null
  desconto_fim: string | null
  adicionado_em: string
  nome: string
  email: string
  crp: string | null
  status_conta: StatusConta
  status_assinatura: StatusAssinatura | null
  paid_until: string | null
  trial_ends_at: string | null
  valor_final_acesso: number
  desconto_origem: 'nenhum' | 'acesso' | 'clinica'
  desconto_motivo_efetivo: string | null
  desconto_inicio_efetivo: string | null
  desconto_fim_efetivo: string | null
}

export interface AdminClinicaRow {
  id: string
  nome: string
  dono_psicologo_id: string
  modo_cobranca: 'centralizada' | 'compartilhada'
  proximo_modo_cobranca: 'centralizada' | 'compartilhada' | null
  agenda_compartilhada_nivel_padrao: string
  desconto_valor_fixo_acesso: number | string | null
  desconto_percent: number | string | null
  desconto_motivo: string | null
  desconto_inicio: string | null
  desconto_fim: string | null
  aviso_pagamento_falho_em: string | null
  created_at: string
  acessos_pagantes: number
  total_afiliados: number
  tem_secretaria_gratis: boolean
  valor_total_mensal: number
  membros: AdminClinicaMembroRow[]
  afiliados: AdminClinicaMembroRow[]
}

export interface AdminPainelResponse {
  ok: true
  actor: AdminActorInfo
  psicologos: AdminPsicologoRow[]
  clinicas?: AdminClinicaRow[]
  colaboradores: AdminColaboradorRow[]
  cobrancasAssinatura: AdminCobrancaAssinaturaRow[]
  auditLogs: AdminAuditLogRow[]
  iaLimitePadrao: number
  iaHistoricoMensal: AdminIaUsoMensalRow[]
  thamiLimiteDiarioPadrao?: number
  thamiHistoricoMensal?: AdminThamiUsoMensalRow[]
  feedbacksUsuarios: AdminFeedbackUsuarioRow[]
  seedMktInteresses: AdminSeedMktInteresseRow[]
  vitrineDigitalInteresses?: AdminVitrineDigitalInteresseRow[]
  jogosPersonalizadosPedidos?: AdminJogoPedidoRow[]
  versoesNovidades?: SistemaVersaoNovidade[]
  adminLoginLogs?: {
    id: string
    psicologo_id: string
    evento: 'login_2fa_ok' | 'login_2fa_recuperacao' | '2fa_ativado' | 'reset_emergencia_detectado'
    ip: string | null
    aparelho: string | null
    detalhes: string | null
    created_at: string
  }[]
  emailServiceConfigured?: boolean
}

async function callAdminApi<T>(payload: Record<string, unknown>): Promise<T> {
  const token = await getAuthBearerToken()
  if (!token) {
    throw new Error('Sessão expirada. Faça login novamente.')
  }

  const response = await fetch('/api/admin', {
    method: 'POST',
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(payload),
  })

  const rawText = await response.text()
  let parsed: unknown = null
  try {
    parsed = rawText ? (JSON.parse(rawText) as unknown) : null
  } catch {
    throw new Error('Resposta inválida recebida da API administrativa.')
  }

  if (!response.ok) {
    const errMsg =
      parsed &&
      typeof parsed === 'object' &&
      'error' in parsed &&
      typeof (parsed as { error?: unknown }).error === 'string'
        ? (parsed as { error: string }).error
        : 'Não foi possível concluir a operação administrativa.'
    throw new Error(errMsg)
  }

  return parsed as T
}

export function fetchAdminPainel() {
  return callAdminApi<AdminPainelResponse>({ acao: 'listar_painel' })
}

export function alterarStatusPsicologo(params: {
  targetId: string
  status_conta: StatusConta
  motivo?: string
}) {
  return callAdminApi<{ ok: true; status_conta: StatusConta }>({
    acao: 'alterar_status_psicologo',
    ...params,
  })
}

export function resetarSenhaUsuario(params: { targetId: string; novaSenha?: string }) {
  return callAdminApi<{ ok: true; email: string; senhaTemporaria: string }>({
    acao: 'resetar_senha',
    ...params,
  })
}

export function editarPerfilSuporte(params: {
  targetId: string
  nome: string
  crp: string | null
  abordagem: string | null
  telefone: string | null
  clinica_nome: string | null
  cidade_uf: string | null
  observacao_admin: string | null
}) {
  return callAdminApi<{ ok: true }>({
    acao: 'editar_perfil_suporte',
    ...params,
  })
}

export function removerPsicologo(targetId: string) {
  return callAdminApi<{ ok: true }>({
    acao: 'remover_psicologo',
    targetId,
  })
}

export function criarColaborador(params: {
  nome: string
  email: string
  senha?: string
  permissoes: PermissoesColaborador
  observacao_admin?: string
}) {
  return callAdminApi<{ ok: true; email: string; senhaInicial: string }>({
    acao: 'criar_colaborador',
    ...params,
  })
}

export function atualizarColaborador(params: {
  targetId: string
  status_conta?: 'ativo' | 'bloqueado'
  permissoes?: PermissoesColaborador
}) {
  return callAdminApi<{ ok: true }>({
    acao: 'atualizar_colaborador',
    ...params,
  })
}

export function removerColaborador(targetId: string) {
  return callAdminApi<{ ok: true }>({
    acao: 'remover_colaborador',
    targetId,
  })
}

export function configurarAssinaturaPsicologo(params: {
  targetId: string
  plano_nome: string
  valor_mensalidade: number
  dia_vencimento: number
  status_assinatura: StatusAssinatura
  trial_ate?: string | null
}) {
  return callAdminApi<{ ok: true }>({
    acao: 'configurar_assinatura_psicologo',
    ...params,
  })
}

export function gerarCobrancasMes(competencia: string) {
  return callAdminApi<{ ok: true; criadas: number }>({
    acao: 'gerar_cobrancas_mes',
    competencia,
  })
}

export function criarCobrancaAssinatura(params: {
  psicologo_id: string
  competencia: string
  descricao: string
  valor: number
  data_vencimento: string
  status: StatusCobrancaAssinatura
  forma_pagamento?: FormaPagamentoAssinatura | ''
  data_pagamento?: string
  observacoes?: string
}) {
  return callAdminApi<{ ok: true; id: string; numero_recibo: string | null }>({
    acao: 'criar_cobranca_assinatura',
    ...params,
  })
}

export function atualizarCobrancaAssinatura(params: {
  cobrancaId: string
  status?: StatusCobrancaAssinatura
  valor?: number
  forma_pagamento?: FormaPagamentoAssinatura | '' | null
  data_pagamento?: string | null
  observacoes?: string | null
}) {
  return callAdminApi<{ ok: true; numero_recibo: string | null }>({
    acao: 'atualizar_cobranca_assinatura',
    ...params,
  })
}

export function excluirCobrancaAssinatura(cobrancaId: string) {
  return callAdminApi<{ ok: true }>({
    acao: 'excluir_cobranca_assinatura',
    cobrancaId,
  })
}

export function liberarAcessoDias(params: {
  targetId: string
  dias: number
  motivo?: string
}) {
  return callAdminApi<{ ok: true; paid_until: string | null; dias: number }>({
    acao: 'liberar_acesso_dias',
    ...params,
  })
}

export function definirDescontoProximaFatura(params: {
  targetId: string
  desconto_percent: number
  motivo?: string
}) {
  return callAdminApi<{
    ok: true
    desconto_percent: number
    valor_com_desconto: number
  }>({
    acao: 'definir_desconto_proxima_fatura',
    ...params,
  })
}

export function listarHistoricoConta(targetId: string) {
  return callAdminApi<{
    ok: true
    conta: {
      id: string
      nome: string
      email: string
      status_conta: StatusConta
      status_assinatura: StatusAssinatura | null
      valor_mensalidade: number | string | null
      trial_ends_at: string | null
      trial_ate: string | null
      paid_until: string | null
      desconto_proxima_fatura_percent: number | string | null
      created_at: string
    }
    eventos: AssinaturaEvento[]
  }>({
    acao: 'listar_historico_conta',
    targetId,
  })
}

export function atualizarLimiteIaPsicologo(params: { targetId: string; limite: number }) {
  return callAdminApi<{ ok: true; ia_limite_mensal: number }>({
    acao: 'atualizar_limite_ia_psicologo',
    ...params,
  })
}

export function atualizarLimiteIaPadrao(params: {
  limite: number
  aplicar_em_todas_contas?: boolean
}) {
  return callAdminApi<{ ok: true; ia_limite_padrao: number; contas_atualizadas: number }>({
    acao: 'atualizar_limite_ia_padrao',
    ...params,
  })
}

export function atualizarLimiteThamiPsicologo(params: { targetId: string; limite: number }) {
  return callAdminApi<{ ok: true; thami_limite_diario: number }>({
    acao: 'atualizar_limite_thami_psicologo',
    ...params,
  })
}

export function atualizarLimiteThamiPadrao(params: {
  limite: number
  aplicar_em_todas_contas?: boolean
}) {
  return callAdminApi<{
    ok: true
    thami_limite_diario_padrao: number
    contas_atualizadas: number
  }>({
    acao: 'atualizar_limite_thami_padrao',
    ...params,
  })
}

export function atualizarStatusFeedback(params: {
  feedbackId: string
  status: StatusFeedbackUsuario
}) {
  return callAdminApi<{ ok: true; id: string; status: StatusFeedbackUsuario }>({
    acao: 'atualizar_status_feedback',
    ...params,
  })
}

export function confirmarEmailManual(targetId: string) {
  return callAdminApi<{ ok: true; message: string }>({
    acao: 'confirmar_email_manual',
    targetId,
  })
}

export function salvarNovidadesVersao(params: {
  versao: string
  titulo: string
  itens: string[]
}) {
  return callAdminApi<{ ok: true; message: string }>({
    acao: 'salvar_novidades_versao',
    ...params,
  })
}

export interface AdminRedundanciaConfig {
  blobConfigurado: boolean
  chaveCriptografiaConfigurada: boolean
  retencaoCopias: number
  horarioAutomatico: string
  destino: string
  criptografia: string
}

export interface AdminBackupLogRow {
  id: string
  origem: 'cron_noturno' | 'manual_admin' | 'teste_restauracao'
  status: 'sucesso' | 'falha'
  destino: string
  blob_pathname: string | null
  tamanho_bytes: number | string
  sha256_criptografado: string | null
  criptografia: string
  tabelas_incluidas: number
  total_registros: number
  retencao_dias: number
  erro_resumo: string | null
  executado_por: string | null
  created_at: string
}

export interface AdminMonitorStatusRow {
  servico: 'site' | 'banco' | 'email' | 'pagamento'
  status: 'ok' | 'falhou'
  latencia_ms: number | null
  detalhe: string | null
  falhou_desde: string | null
  ultima_checagem_em: string
  ultimo_alerta_em: string | null
  ultimo_normalizado_em: string | null
}

export function fetchRedundanciaPainel() {
  return callAdminApi<{
    ok: true
    config: AdminRedundanciaConfig
    backups: AdminBackupLogRow[]
    monitor: AdminMonitorStatusRow[]
  }>({ acao: 'redundancia_painel' })
}

export function executarBackupAgoraAdmin() {
  return callAdminApi<{
    ok: true
    backup: {
      id?: string
      pathname?: string
      bytes?: number
      sha256?: string
      tabelas?: number
      totalRegistros?: number
    }
  }>({ acao: 'executar_backup_agora' })
}

export function baixarBackupRecenteAdmin() {
  return callAdminApi<{
    ok: true
    filename: string
    sha256: string | null
    criadoEm: string
    bytes: number
    base64: string
  }>({ acao: 'baixar_backup_recente' })
}

export function checarVigiaAgoraAdmin() {
  return callAdminApi<{
    ok: boolean
    timestamp: string
    services: Record<string, { ok: boolean; ms: number; detalhe: string }>
  }>({ acao: 'checar_vigia_agora' })
}

export function moderarPaginaPublicaAdmin(params: {
  targetId: string
  operacao: 'bloquear' | 'liberar'
  motivo?: string
}) {
  return callAdminApi<{ ok: true; operacao: 'bloquear' | 'liberar'; mensagem: string }>({
    acao: 'moderar_pagina_publica',
    ...params,
  })
}

export function definirDescontoClinicaOuAcesso(params: {
  escopo: 'clinica' | 'acesso'
  clinicaId?: string
  psicologoId?: string
  valorFixo?: number | null
  percentual?: number | null
  motivo?: string
  dataInicio?: string | null
  dataFim?: string | null
  limpar?: boolean
}) {
  return callAdminApi<{ ok: true }>({
    acao: 'definir_desconto_clinica_ou_acesso',
    ...params,
  })
}

export function alterarStatusMembroClinica(params: {
  clinicaId: string
  psicologoId: string
  operacao: 'pausar' | 'reativar' | 'desligar'
}) {
  return callAdminApi<{ ok: true }>({
    acao: 'alterar_status_membro_clinica',
    ...params,
  })
}

export function enviarLinkRedefinirSenhaAdmin(targetId: string) {
  return callAdminApi<{ ok: true; email: string; mensagem: string }>({
    acao: 'enviar_link_redefinir_senha',
    targetId,
  })
}
