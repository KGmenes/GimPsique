import type { Pool } from 'pg'

export const BACKUP_PREFIX: string
export const BACKUP_RETENTION_COPIES: number
export const MONITOR_REMINDER_MS: number

export interface BackupRunResult {
  ok: boolean
  id?: string
  pathname?: string
  bytes?: number
  sha256?: string
  tabelas?: number
  totalRegistros?: number
  copiasRemovidas?: number
  criadoEm?: string
  error?: string
}

export interface ServiceHealthResult {
  ok: boolean
  ms: number
  detalhe: string
}

export interface HealthCheckSummary {
  ok: boolean
  timestamp: string
  services: {
    site: ServiceHealthResult
    banco: ServiceHealthResult
    email: ServiceHealthResult
    pagamento: ServiceHealthResult
  }
}

export function runEncryptedDatabaseBackupToBlob(params: {
  pool: Pool
  origem: 'cron_noturno' | 'manual_admin'
  executadoPor?: string
  encryptionKey?: string
  blobToken?: string
}): Promise<BackupRunResult>

export function downloadPrivateBackupFromBlob(params: {
  pathname: string
  blobToken?: string
}): Promise<Buffer>

export function runHealthChecksAndAlerts(params: {
  pool: Pool
  resendApiKey?: string
  asaasApiKey?: string
  alertToEmail?: string
  alertFromEmail?: string
  sendEmails?: boolean
}): Promise<HealthCheckSummary>
