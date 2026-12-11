import { getAuthBearerToken } from '@/lib/neon'
import type { PermissoesColaborador, StatusConta, UserRole } from '@/types/database'

export interface AdminActorInfo {
  id: string
  nome: string
  email: string
  role: UserRole
  is_super_admin: boolean
  permissoes: PermissoesColaborador
}

export interface AdminPsicologoRow {
  id: string
  auth_user_id: string
  nome: string
  email: string
  crp: string | null
  abordagem: string | null
  telefone: string | null
  clinica_nome: string | null
  cidade_uf: string | null
  role: 'psicologo'
  status_conta: StatusConta
  aprovado_em: string | null
  observacao_admin: string | null
  created_at: string
  total_pacientes: number
  total_sessoes: number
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

export interface AdminPainelResponse {
  ok: true
  actor: AdminActorInfo
  psicologos: AdminPsicologoRow[]
  colaboradores: AdminColaboradorRow[]
  auditLogs: AdminAuditLogRow[]
}

async function callAdminApi<T>(payload: Record<string, unknown>): Promise<T> {
  const token = await getAuthBearerToken()
  if (!token) {
    throw new Error('Sessão expirada. Faça login novamente.')
  }

  const response = await fetch('/api/admin', {
    method: 'POST',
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
