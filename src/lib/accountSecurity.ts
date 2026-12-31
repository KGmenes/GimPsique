import { getAuthBearerToken } from '@/lib/neon'
import type { Psicologo } from '@/types/database'

export const TRANCA_INATIVIDADE_OPTIONS = [
  { value: 5, label: '5 minutos' },
  { value: 10, label: '10 minutos' },
  { value: 15, label: '15 minutos (padrão)' },
  { value: 30, label: '30 minutos' },
  { value: 0, label: 'Desligado' },
] as const

export const DESLOGAR_INATIVIDADE_OPTIONS = [
  { value: 0, label: 'Desligado (padrão)' },
  { value: 15, label: '15 minutos' },
  { value: 30, label: '30 minutos' },
  { value: 60, label: '1 hora (60 min)' },
  { value: 120, label: '2 horas (120 min)' },
] as const

export interface InatividadeSecurityPrefs {
  ok: true
  obrigatorio_admin: boolean
  tranca_inatividade_minutos: number
  deslogar_inatividade_minutos: number
}

export const BACKUP_INTERVALO_OPTIONS = [
  { value: 1, label: 'Todo dia' },
  { value: 3, label: 'A cada 3 dias' },
  { value: 7, label: 'A cada 7 dias (padrão)' },
  { value: 15, label: 'A cada 15 dias' },
  { value: 30, label: 'A cada 30 dias' },
  { value: 0, label: 'Só manual' },
] as const

export interface TwoFactorSecurityStatus {
  twoFactorAtivo: boolean
  twoFactorObrigatorio: boolean
  precisaConfigurar2fa: boolean
  sessao2faVerificada: boolean
  resetEmergenciaDetectado: boolean
  codigosRecuperacaoRestantes: number
  senhaFracaOuAntiga: boolean
  senhaAvisoMotivo: string | null
}

async function postAuthSecurity<T>(payload: Record<string, unknown>, requireAuth = true): Promise<T> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' }
  if (requireAuth) {
    const token = await getAuthBearerToken()
    if (!token) {
      throw new Error('Sessão expirada. Faça login novamente.')
    }
    headers.Authorization = `Bearer ${token}`
  }

  const res = await fetch('/api/auth-security', {
    method: 'POST',
    credentials: 'include',
    headers,
    body: JSON.stringify(payload),
  })
  const data = (await res.json().catch(() => null)) as (T & { error?: string }) | null
  if (!res.ok || !data) {
    throw new Error(data?.error || 'Não foi possível concluir a verificação de segurança.')
  }
  return data
}

export async function verificarSenhaDesbloqueio(password: string): Promise<void> {
  await postAuthSecurity<{ ok: true }>({
    acao: 'verificar_senha_desbloqueio',
    password,
  })
}

export async function consultarStatusSeguranca2FA(): Promise<TwoFactorSecurityStatus> {
  return postAuthSecurity<TwoFactorSecurityStatus>({
    acao: 'status_seguranca_2fa',
  })
}

export async function iniciarAtivacao2FA(options?: { forcarNovo?: boolean }): Promise<{
  ok: true
  otpauthUrl: string
  manualSecret: string
}> {
  return postAuthSecurity({
    acao: 'iniciar_ativacao_2fa',
    forcarNovo: options?.forcarNovo === true,
  })
}

export function formatManualSecretDisplay(secret: string): string {
  const clean = secret.toUpperCase().replace(/[^A-Z2-7]/g, '')
  return clean.replace(/(.{4})(?=.)/g, '$1 ')
}

export async function confirmarAtivacao2FA(codigo: string): Promise<{
  ok: true
  recoveryCodes: string[]
}> {
  return postAuthSecurity({
    acao: 'confirmar_ativacao_2fa',
    codigo,
  })
}

export async function verificarCodigo2FA(codigo: string): Promise<{
  ok: true
  usedRecoveryCode: boolean
  remainingRecoveryCodes: number
}> {
  return postAuthSecurity({
    acao: 'verificar_codigo_2fa',
    codigo,
  })
}

export async function desativar2FA(password: string): Promise<void> {
  await postAuthSecurity({
    acao: 'desativar_2fa',
    password,
  })
}

export async function encerrarSessao2FA(): Promise<void> {
  await postAuthSecurity({ acao: 'encerrar_sessao_2fa' }, false).catch(() => {})
}

export async function avaliarSenhaLoginAdmin(password: string): Promise<void> {
  await postAuthSecurity({ acao: 'avaliar_senha_login', password }, true).catch(() => {})
}

export async function alterarSenhaAutenticado(params: {
  currentPassword: string
  newPassword: string
}): Promise<{ ok: true; message: string }> {
  return postAuthSecurity({
    acao: 'alterar_senha_autenticado',
    currentPassword: params.currentPassword,
    newPassword: params.newPassword,
  })
}

export async function obterSegurancaInatividade(): Promise<InatividadeSecurityPrefs> {
  return postAuthSecurity<InatividadeSecurityPrefs>({
    acao: 'obter_seguranca_inatividade',
  })
}

export async function salvarSegurancaInatividade(params: {
  tranca_inatividade_minutos?: number
  deslogar_inatividade_minutos?: number
}): Promise<InatividadeSecurityPrefs> {
  return postAuthSecurity<InatividadeSecurityPrefs>({
    acao: 'salvar_seguranca_inatividade',
    ...params,
  })
}

/**
 * Calcula último backup, próximo backup e se está atrasado conforme a escolha do psicólogo.
 */
export function computeBackupScheduleStatus(psicologo: Psicologo | null | undefined): {
  intervaloDias: number
  ultimoBackupIso: string | null
  proximoBackupIso: string | null
  isOverdue: boolean
  daysSinceLastBackup: number | null
} {
  const rawInt = Number(psicologo?.backup_intervalo_dias ?? 7)
  const intervaloDias = [0, 1, 3, 7, 15, 30].includes(rawInt) ? rawInt : 7

  const emailTs = psicologo?.ultimo_backup_em ? new Date(psicologo.ultimo_backup_em).getTime() : 0
  const manualTs = psicologo?.backup_ultimo_manual_em
    ? new Date(psicologo.backup_ultimo_manual_em).getTime()
    : 0
  const latestTs = Math.max(
    Number.isFinite(emailTs) ? emailTs : 0,
    Number.isFinite(manualTs) ? manualTs : 0,
  )
  const ultimoBackupIso = latestTs > 0 ? new Date(latestTs).toISOString() : null

  if (intervaloDias === 0) {
    return {
      intervaloDias: 0,
      ultimoBackupIso,
      proximoBackupIso: null,
      isOverdue: false,
      daysSinceLastBackup:
        latestTs > 0 ? Math.floor((Date.now() - latestTs) / 86_400_000) : null,
    }
  }

  const nowMs = Date.now()
  if (latestTs > 0) {
    const nextMs = latestTs + intervaloDias * 86_400_000
    const daysSince = Math.floor((nowMs - latestTs) / 86_400_000)
    return {
      intervaloDias,
      ultimoBackupIso,
      proximoBackupIso: new Date(nextMs).toISOString(),
      isOverdue: nowMs >= nextMs,
      daysSinceLastBackup: daysSince,
    }
  }

  // Sem nenhum backup realizado ainda: usa a data de criação da conta como referência inicial
  const createdTs = psicologo?.created_at ? new Date(psicologo.created_at).getTime() : nowMs
  const refTs = Number.isFinite(createdTs) ? createdTs : nowMs
  const nextMs = refTs + intervaloDias * 86_400_000
  const daysSinceCreated = Math.floor((nowMs - refTs) / 86_400_000)

  return {
    intervaloDias,
    ultimoBackupIso: null,
    proximoBackupIso: new Date(nextMs).toISOString(),
    isOverdue: nowMs >= nextMs,
    daysSinceLastBackup: daysSinceCreated,
  }
}

export function getBackupIntervalLabel(dias: number): string {
  const found = BACKUP_INTERVALO_OPTIONS.find((o) => o.value === dias)
  if (found) return found.label.replace(' (padrão)', '')
  return dias === 0 ? 'Só manual' : `A cada ${dias} dias`
}

function uint8ToBase64(bytes: Uint8Array): string {
  let binary = ''
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i])
  }
  return window.btoa(binary)
}

/**
 * Confere o tipo real (assinatura binária / magic bytes) e o tamanho do arquivo no servidor
 * antes de processar logo, foto, assinatura ou planilha de importação.
 */
export async function validarArquivoUploadServidor(
  file: File,
  kind: 'logo' | 'foto' | 'assinatura' | 'importacao_pacientes',
): Promise<void> {
  const sampleBuf = await file.slice(0, 1024).arrayBuffer()
  const base64Sample = uint8ToBase64(new Uint8Array(sampleBuf))

  const res = await postAuthSecurity<{ ok: boolean; detectedType?: string; error?: string }>({
    acao: 'validar_arquivo_upload',
    kind,
    fileName: file.name,
    mimeType: file.type || '',
    base64Sample,
    totalBytes: file.size,
  })

  if (!res.ok) {
    throw new Error(res.error || 'Arquivo recusado pela validação de segurança.')
  }
}
