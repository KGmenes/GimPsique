import { createClient } from '@neondatabase/neon-js'
import { BetterAuthReactAdapter } from '@neondatabase/neon-js/auth/react/adapters'

const authUrl = import.meta.env.VITE_NEON_AUTH_URL?.trim() ?? ''
const dataApiUrl = import.meta.env.VITE_NEON_DATA_API_URL?.trim() ?? ''

export const isNeonConfigured = Boolean(authUrl && dataApiUrl)

if (!isNeonConfigured) {
  console.warn(
    '[GimPsique] Variáveis VITE_NEON_AUTH_URL e VITE_NEON_DATA_API_URL não configuradas no arquivo .env.',
  )
}

export const neon = createClient({
  auth: {
    url: authUrl || 'https://placeholder.neonauth.aws.neon.tech/neondb/auth',
    adapter: BetterAuthReactAdapter(),
  },
  dataApi: {
    url: dataApiUrl || 'https://placeholder.apirest.aws.neon.tech/neondb/rest/v1',
  },
})

export async function getAuthBearerToken(): Promise<string | null> {
  if (!isNeonConfigured) return null
  try {
    const authWithJwt = neon.auth as unknown as {
      token?: () => Promise<{ data?: { token?: string } | null }>
    }
    if (typeof authWithJwt.token === 'function') {
      const result = await authWithJwt.token()
      if (result?.data?.token) return result.data.token
    }
  } catch {
    // Fallback via endpoint /token com cookie da sessão
  }

  try {
    const response = await fetch(`${authUrl.replace(/\/+$/, '')}/token`, {
      method: 'GET',
      credentials: 'include',
    })
    if (!response.ok) return null
    const data = (await response.json()) as { token?: unknown }
    return typeof data.token === 'string' && data.token.trim() ? data.token.trim() : null
  } catch {
    return null
  }
}
