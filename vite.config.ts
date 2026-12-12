import path from 'node:path'
import { defineConfig, loadEnv, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import {
  executarAssistenteClinico,
  verificarTokenSessaoNeon,
} from './api/assistente-clinico'
import { executarSuporteThami } from './api/suporte-thami'
import { executarAdminAction } from './api/admin'
import { executarAuthSecurityAction } from './api/auth-security'

const MAX_BODY_BYTES = 32 * 1024

function createProtectedLocalPostRoute(
  routePath: string,
  neonDataApiUrl: string,
  unauthorizedMessage: string,
  executor: (body: unknown) => Promise<{ status: number; payload: Record<string, unknown> }>,
) {
  return async (
    req: import('node:http').IncomingMessage,
    res: import('node:http').ServerResponse,
    next: () => void,
  ) => {
    if (req.url && req.url !== '/' && !req.url.startsWith('/?')) {
      next()
      return
    }

    res.setHeader('Cache-Control', 'no-store, max-age=0')
    res.setHeader('Pragma', 'no-cache')
    res.setHeader('X-Content-Type-Options', 'nosniff')

    if (req.method === 'OPTIONS') {
      res.statusCode = 204
      res.end()
      return
    }

    if (req.method !== 'POST') {
      res.statusCode = 405
      res.setHeader('Content-Type', 'application/json; charset=utf-8')
      res.end(JSON.stringify({ error: 'Método não permitido. Use POST.' }))
      return
    }

    const isAuthenticated = await verificarTokenSessaoNeon(
      req.headers.authorization,
      neonDataApiUrl,
    )
    if (!isAuthenticated) {
      res.statusCode = 401
      res.setHeader('Content-Type', 'application/json; charset=utf-8')
      res.end(JSON.stringify({ error: unauthorizedMessage }))
      return
    }

    try {
      const chunks: Buffer[] = []
      let totalBytes = 0
      for await (const chunk of req) {
        const buf = typeof chunk === 'string' ? Buffer.from(chunk) : (chunk as Buffer)
        totalBytes += buf.length
        if (totalBytes > MAX_BODY_BYTES) {
          res.statusCode = 413
          res.setHeader('Content-Type', 'application/json; charset=utf-8')
          res.end(JSON.stringify({ error: 'Conteúdo enviado excede o limite permitido.' }))
          return
        }
        chunks.push(buf)
      }
      const raw = Buffer.concat(chunks).toString('utf8').trim()
      const body = raw ? (JSON.parse(raw) as unknown) : null

      const result = await executor(body)
      res.statusCode = result.status
      res.setHeader('Content-Type', 'application/json; charset=utf-8')
      res.end(JSON.stringify(result.payload))
    } catch (err) {
      console.error(`[GimPsique dev middleware ${routePath}]`, err)
      res.statusCode = 400
      res.setHeader('Content-Type', 'application/json; charset=utf-8')
      res.end(JSON.stringify({ error: 'Corpo JSON inválido ou erro interno na API local.' }))
    }
  }
}

function localApiPlugin(
  geminiApiKey: string,
  neonAuthUrl: string,
  neonDataApiUrl: string,
  databaseUrl: string,
): Plugin {
  return {
    name: 'gimpsique-local-api',
    configureServer(server) {
      server.middlewares.use(
        '/api/assistente-clinico',
        createProtectedLocalPostRoute(
          '/api/assistente-clinico',
          neonDataApiUrl,
          'Acesso não autorizado. Faça login no GimPsique para utilizar o Assistente Clínico.',
          (body) => executarAssistenteClinico(body, geminiApiKey),
        ),
      )

      server.middlewares.use(
        '/api/suporte-thami',
        createProtectedLocalPostRoute(
          '/api/suporte-thami',
          neonDataApiUrl,
          'Faça login no GimPsique para conversar com a Thami.',
          (body) => executarSuporteThami(body, geminiApiKey),
        ),
      )

      server.middlewares.use('/api/admin', async (req, res, next) => {
        if (req.url && req.url !== '/' && !req.url.startsWith('/?')) {
          next()
          return
        }
        res.setHeader('Cache-Control', 'no-store, max-age=0')
        res.setHeader('Pragma', 'no-cache')
        res.setHeader('X-Content-Type-Options', 'nosniff')
        if (req.method === 'OPTIONS') {
          res.statusCode = 204
          res.end()
          return
        }
        if (req.method !== 'POST') {
          res.statusCode = 405
          res.setHeader('Content-Type', 'application/json; charset=utf-8')
          res.end(JSON.stringify({ error: 'Método não permitido. Use POST.' }))
          return
        }
        try {
          const chunks: Buffer[] = []
          let totalBytes = 0
          for await (const chunk of req) {
            const buf = typeof chunk === 'string' ? Buffer.from(chunk) : (chunk as Buffer)
            totalBytes += buf.length
            if (totalBytes > MAX_BODY_BYTES) {
              res.statusCode = 413
              res.setHeader('Content-Type', 'application/json; charset=utf-8')
              res.end(JSON.stringify({ error: 'Conteúdo enviado excede o limite permitido.' }))
              return
            }
            chunks.push(buf)
          }
          const raw = Buffer.concat(chunks).toString('utf8').trim()
          const body = raw ? (JSON.parse(raw) as unknown) : null
          const result = await executarAdminAction({
            body,
            authHeader: req.headers.authorization,
            databaseUrl,
            neonDataApiUrl,
          })
          res.statusCode = result.status
          res.setHeader('Content-Type', 'application/json; charset=utf-8')
          res.end(JSON.stringify(result.payload))
        } catch (err) {
          console.error('[GimPsique dev middleware /api/admin]', err)
          res.statusCode = 400
          res.setHeader('Content-Type', 'application/json; charset=utf-8')
          res.end(JSON.stringify({ error: 'Corpo JSON inválido ou erro interno na API local.' }))
        }
      })

      server.middlewares.use('/api/auth-security', async (req, res, next) => {
        if (req.url && req.url !== '/' && !req.url.startsWith('/?')) {
          next()
          return
        }
        res.setHeader('Cache-Control', 'no-store, max-age=0')
        res.setHeader('Pragma', 'no-cache')
        res.setHeader('X-Content-Type-Options', 'nosniff')
        if (req.method === 'OPTIONS') {
          res.statusCode = 204
          res.end()
          return
        }
        if (req.method !== 'POST') {
          res.statusCode = 405
          res.setHeader('Content-Type', 'application/json; charset=utf-8')
          res.end(JSON.stringify({ error: 'Método não permitido. Use POST.' }))
          return
        }
        try {
          const chunks: Buffer[] = []
          let totalBytes = 0
          for await (const chunk of req) {
            const buf = typeof chunk === 'string' ? Buffer.from(chunk) : (chunk as Buffer)
            totalBytes += buf.length
            if (totalBytes > MAX_BODY_BYTES) {
              res.statusCode = 413
              res.setHeader('Content-Type', 'application/json; charset=utf-8')
              res.end(JSON.stringify({ error: 'Conteúdo enviado excede o limite permitido.' }))
              return
            }
            chunks.push(buf)
          }
          const raw = Buffer.concat(chunks).toString('utf8').trim()
          const body = raw ? (JSON.parse(raw) as unknown) : null
          const result = await executarAuthSecurityAction({
            req,
            body,
            databaseUrl,
            neonAuthUrl,
            neonDataApiUrl,
          })
          res.statusCode = result.status
          res.setHeader('Content-Type', 'application/json; charset=utf-8')
          res.end(JSON.stringify(result.payload))
        } catch (err) {
          console.error('[GimPsique dev middleware /api/auth-security]', err)
          res.statusCode = 400
          res.setHeader('Content-Type', 'application/json; charset=utf-8')
          res.end(JSON.stringify({ error: 'Corpo JSON inválido ou erro interno na API local.' }))
        }
      })
    },
  }
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  const geminiApiKey = env.GEMINI_API_KEY ?? process.env.GEMINI_API_KEY ?? ''
  const neonAuthUrl = env.VITE_NEON_AUTH_URL ?? process.env.VITE_NEON_AUTH_URL ?? ''
  const neonDataApiUrl = env.VITE_NEON_DATA_API_URL ?? process.env.VITE_NEON_DATA_API_URL ?? ''
  const databaseUrl = env.DATABASE_URL ?? process.env.DATABASE_URL ?? ''

  return {
    plugins: [
      react(),
      tailwindcss(),
      localApiPlugin(geminiApiKey, neonAuthUrl, neonDataApiUrl, databaseUrl),
    ],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, './src'),
      },
    },
  }
})
