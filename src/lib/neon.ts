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
