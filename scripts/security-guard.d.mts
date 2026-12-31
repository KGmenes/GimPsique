import type { IncomingMessage, ServerResponse } from 'node:http'

export function isAllowedBrowserOrigin(originHeader: string | string[] | undefined): boolean
export function applyStrictApiOriginGuard(req: IncomingMessage, res: ServerResponse): boolean
export function sanitizePublicErrorMessage(rawMessage: unknown, fallback?: string): string
export function validateUploadedFileBytes(params: {
  kind: 'logo' | 'foto' | 'assinatura' | 'importacao_pacientes'
  fileName: string
  mimeType: string
  base64Sample: string
  totalBytes: number
}): { ok: boolean; detectedType?: string; error?: string }
