export interface ColaboradoresActionResult {
  status: number
  payload: Record<string, unknown>
}

export function handleColaboradoresActions(params: {
  acao: string
  reqData: Record<string, unknown>
  authHeader?: string
  originHeader?: string
  databaseUrl?: string
  neonDataApiUrl?: string
  resendApiKey?: string
  emailFrom?: string
  appUrl?: string
}): Promise<ColaboradoresActionResult>
