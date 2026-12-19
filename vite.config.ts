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
import { executarCriarCheckoutAsaas } from './api/assinatura-checkout'
import { executarAsaasWebhook } from './api/asaas-webhook'
import { executarBackupEmailCron, executarBackupEmailPost } from './api/backup-email'
import {
  executarAgendamentoPublicoGet,
  executarAgendamentoPublicoPost,
} from './api/agendamento-publico'
import {
  executarLembreteSessoesCron,
  executarLembreteSessoesPost,
} from './api/lembrete-sessoes'
import {
  executarConfirmacaoPresencaGet,
  executarConfirmacaoPresencaPost,
} from './api/confirmar-presenca'
import { executarCobrancaGentilPost } from './api/cobranca-gentil'

const MAX_BODY_BYTES = 32 * 1024

function createProtectedLocalPostRoute(
  routePath: string,
  neonDataApiUrl: string,
  unauthorizedMessage: string,
  executor: (
    body: unknown,
    authHeader: string | string[] | undefined,
  ) => Promise<{ status: number; payload: Record<string, unknown> }>,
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

      const result = await executor(body, req.headers.authorization)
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
  asaasApiKey: string,
  asaasWebhookToken: string,
  asaasEnv: string,
  appUrl: string,
  resendApiKey: string,
  backupEmailFrom: string,
  reminderEmailFrom: string,
  cronSecret: string,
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
          (body, authHeader) =>
            executarAssistenteClinico(body, geminiApiKey, {
              authHeader,
              neonDataApiUrl,
              databaseUrl,
            }),
        ),
      )

      server.middlewares.use(
        '/api/suporte-thami',
        createProtectedLocalPostRoute(
          '/api/suporte-thami',
          neonDataApiUrl,
          'Faça login no GimPsique para conversar com a Thami.',
          (body, authHeader) =>
            executarSuporteThami(body, {
              authHeader,
              neonDataApiUrl,
              databaseUrl,
              apiKey: geminiApiKey,
              requestOrigin: appUrl || 'http://localhost:5173',
            }),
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
            cookieHeader: req.headers.cookie,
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
            resendApiKey,
            emailFrom: reminderEmailFrom,
          })
          if (result.setCookies && result.setCookies.length > 0) {
            res.setHeader('Set-Cookie', result.setCookies)
          }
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

      server.middlewares.use('/api/assinatura-checkout', async (req, res, next) => {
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
          const result = await executarCriarCheckoutAsaas({
            authHeader: req.headers.authorization,
            originHeader: req.headers.origin,
            databaseUrl,
            neonDataApiUrl,
            asaasApiKey,
            asaasEnv,
            appUrl,
          })
          res.statusCode = result.status
          res.setHeader('Content-Type', 'application/json; charset=utf-8')
          res.end(JSON.stringify(result.payload))
        } catch (err) {
          console.error('[GimPsique dev middleware /api/assinatura-checkout]', err)
          res.statusCode = 500
          res.setHeader('Content-Type', 'application/json; charset=utf-8')
          res.end(JSON.stringify({ error: 'Erro interno na API local de checkout.' }))
        }
      })

      server.middlewares.use('/api/asaas-webhook', async (req, res, next) => {
        if (req.url && req.url !== '/' && !req.url.startsWith('/?')) {
          next()
          return
        }
        res.setHeader('Cache-Control', 'no-store, max-age=0')
        res.setHeader('Pragma', 'no-cache')
        res.setHeader('X-Content-Type-Options', 'nosniff')
        if (req.method !== 'POST') {
          res.statusCode = 405
          res.setHeader('Content-Type', 'application/json; charset=utf-8')
          res.end(JSON.stringify({ error: 'Método não permitido. Use POST.' }))
          return
        }
        try {
          const chunks: Buffer[] = []
          for await (const chunk of req) {
            chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : (chunk as Buffer))
          }
          const raw = Buffer.concat(chunks).toString('utf8').trim()
          const body = raw ? (JSON.parse(raw) as unknown) : null
          const result = await executarAsaasWebhook({
            body,
            headers: req.headers,
            databaseUrl,
            webhookToken: asaasWebhookToken,
          })
          res.statusCode = result.status
          res.setHeader('Content-Type', 'application/json; charset=utf-8')
          res.end(JSON.stringify(result.payload))
        } catch (err) {
          console.error('[GimPsique dev middleware /api/asaas-webhook]', err)
          res.statusCode = 400
          res.setHeader('Content-Type', 'application/json; charset=utf-8')
          res.end(JSON.stringify({ error: 'Corpo JSON inválido no webhook local.' }))
        }
      })

      server.middlewares.use('/api/backup-email', async (req, res, next) => {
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
        try {
          if (req.method === 'GET') {
            const result = await executarBackupEmailCron({
              authHeader: req.headers.authorization,
              cronSecret,
              databaseUrl,
              resendApiKey,
              backupEmailFrom,
            })
            res.statusCode = result.status
            res.setHeader('Content-Type', 'application/json; charset=utf-8')
            res.end(JSON.stringify(result.payload))
            return
          }
          if (req.method === 'POST') {
            const chunks: Buffer[] = []
            for await (const chunk of req) {
              chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : (chunk as Buffer))
            }
            const raw = Buffer.concat(chunks).toString('utf8').trim()
            const body = raw ? (JSON.parse(raw) as unknown) : null
            const result = await executarBackupEmailPost({
              authHeader: req.headers.authorization,
              body,
              databaseUrl,
              neonDataApiUrl,
              resendApiKey,
              backupEmailFrom,
            })
            res.statusCode = result.status
            res.setHeader('Content-Type', 'application/json; charset=utf-8')
            res.end(JSON.stringify(result.payload))
            return
          }
          res.statusCode = 405
          res.setHeader('Content-Type', 'application/json; charset=utf-8')
          res.end(JSON.stringify({ error: 'Método não permitido. Use GET ou POST.' }))
        } catch (err) {
          console.error('[GimPsique dev middleware /api/backup-email]', err)
          res.statusCode = 500
          res.setHeader('Content-Type', 'application/json; charset=utf-8')
          res.end(JSON.stringify({ error: 'Erro interno na API local de backup por e-mail.' }))
        }
      })

      server.middlewares.use('/api/agendamento-publico', async (req, res, next) => {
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
        try {
          if (req.method === 'GET') {
            const parsedUrl = new URL(req.url ?? '/', 'http://localhost')
            const slug = parsedUrl.searchParams.get('slug') ?? undefined
            const result = await executarAgendamentoPublicoGet({ slug, databaseUrl })
            res.statusCode = result.status
            res.setHeader('Content-Type', 'application/json; charset=utf-8')
            res.end(JSON.stringify(result.payload))
            return
          }
          if (req.method === 'POST') {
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
            const result = await executarAgendamentoPublicoPost({ req, body, databaseUrl })
            res.statusCode = result.status
            res.setHeader('Content-Type', 'application/json; charset=utf-8')
            res.end(JSON.stringify(result.payload))
            return
          }
          res.statusCode = 405
          res.setHeader('Content-Type', 'application/json; charset=utf-8')
          res.end(JSON.stringify({ error: 'Método não permitido. Use GET ou POST.' }))
        } catch (err) {
          console.error('[GimPsique dev middleware /api/agendamento-publico]', err)
          res.statusCode = 500
          res.setHeader('Content-Type', 'application/json; charset=utf-8')
          res.end(JSON.stringify({ error: 'Erro interno na API local de agendamento público.' }))
        }
      })

      server.middlewares.use('/api/lembrete-sessoes', async (req, res, next) => {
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
        try {
          if (req.method === 'GET') {
            const result = await executarLembreteSessoesCron({
              req,
              authHeader: req.headers.authorization,
              cronSecret,
              databaseUrl,
              resendApiKey,
              reminderEmailFrom,
            })
            res.statusCode = result.status
            res.setHeader('Content-Type', 'application/json; charset=utf-8')
            res.end(JSON.stringify(result.payload))
            return
          }
          if (req.method === 'POST') {
            const chunks: Buffer[] = []
            for await (const chunk of req) {
              chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : (chunk as Buffer))
            }
            const raw = Buffer.concat(chunks).toString('utf8').trim()
            const body = raw ? (JSON.parse(raw) as unknown) : null
            const result = await executarLembreteSessoesPost({
              req,
              authHeader: req.headers.authorization,
              body,
              databaseUrl,
              neonDataApiUrl,
              resendApiKey,
              reminderEmailFrom,
            })
            res.statusCode = result.status
            res.setHeader('Content-Type', 'application/json; charset=utf-8')
            res.end(JSON.stringify(result.payload))
            return
          }
          res.statusCode = 405
          res.setHeader('Content-Type', 'application/json; charset=utf-8')
          res.end(JSON.stringify({ error: 'Método não permitido. Use GET ou POST.' }))
        } catch (err) {
          console.error('[GimPsique dev middleware /api/lembrete-sessoes]', err)
          res.statusCode = 500
          res.setHeader('Content-Type', 'application/json; charset=utf-8')
          res.end(JSON.stringify({ error: 'Erro interno na API local de lembretes.' }))
        }
      })

      server.middlewares.use('/api/confirmar-presenca', async (req, res, next) => {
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
        try {
          if (req.method === 'GET') {
            const parsedUrl = new URL(req.url ?? '/', 'http://localhost')
            const codigo = parsedUrl.searchParams.get('codigo') ?? undefined
            const result = await executarConfirmacaoPresencaGet({
              req,
              codigo,
              databaseUrl,
            })
            res.statusCode = result.status
            res.setHeader('Content-Type', 'application/json; charset=utf-8')
            res.end(JSON.stringify(result.payload))
            return
          }
          if (req.method === 'POST') {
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
            const result = await executarConfirmacaoPresencaPost({
              req,
              body,
              databaseUrl,
            })
            res.statusCode = result.status
            res.setHeader('Content-Type', 'application/json; charset=utf-8')
            res.end(JSON.stringify(result.payload))
            return
          }
          res.statusCode = 405
          res.setHeader('Content-Type', 'application/json; charset=utf-8')
          res.end(JSON.stringify({ error: 'Método não permitido. Use GET ou POST.' }))
        } catch (err) {
          console.error('[GimPsique dev middleware /api/confirmar-presenca]', err)
          res.statusCode = 500
          res.setHeader('Content-Type', 'application/json; charset=utf-8')
          res.end(JSON.stringify({ error: 'Erro interno na API local de confirmação.' }))
        }
      })

      server.middlewares.use('/api/cobranca-gentil', async (req, res, next) => {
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
          for await (const chunk of req) {
            chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : (chunk as Buffer))
          }
          const raw = Buffer.concat(chunks).toString('utf8').trim()
          const body = raw ? (JSON.parse(raw) as unknown) : null
          const result = await executarCobrancaGentilPost({
            authHeader: req.headers.authorization,
            body,
            databaseUrl,
            neonDataApiUrl,
            resendApiKey,
            reminderEmailFrom,
          })
          res.statusCode = result.status
          res.setHeader('Content-Type', 'application/json; charset=utf-8')
          res.end(JSON.stringify(result.payload))
        } catch (err) {
          console.error('[GimPsique dev middleware /api/cobranca-gentil]', err)
          res.statusCode = 500
          res.setHeader('Content-Type', 'application/json; charset=utf-8')
          res.end(JSON.stringify({ error: 'Erro interno na API local de cobrança gentil.' }))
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
  const asaasApiKey = env.ASAAS_API_KEY ?? process.env.ASAAS_API_KEY ?? ''
  const asaasWebhookToken = env.ASAAS_WEBHOOK_TOKEN ?? process.env.ASAAS_WEBHOOK_TOKEN ?? ''
  const asaasEnv = env.ASAAS_ENV ?? process.env.ASAAS_ENV ?? 'production'
  const appUrl = env.APP_URL ?? process.env.APP_URL ?? 'https://www.gimpsique.com.br'
  const resendApiKey = env.RESEND_API_KEY ?? process.env.RESEND_API_KEY ?? ''
  const backupEmailFrom = env.BACKUP_EMAIL_FROM ?? process.env.BACKUP_EMAIL_FROM ?? ''
  const reminderEmailFrom =
    env.EMAIL_FROM ??
    process.env.EMAIL_FROM ??
    env.LEMBRETE_EMAIL_FROM ??
    process.env.LEMBRETE_EMAIL_FROM ??
    backupEmailFrom
  const cronSecret = env.CRON_SECRET ?? process.env.CRON_SECRET ?? ''

  return {
    plugins: [
      react(),
      tailwindcss(),
      localApiPlugin(
        geminiApiKey,
        neonAuthUrl,
        neonDataApiUrl,
        databaseUrl,
        asaasApiKey,
        asaasWebhookToken,
        asaasEnv,
        appUrl,
        resendApiKey,
        backupEmailFrom,
        reminderEmailFrom,
        cronSecret,
      ),
    ],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, './src'),
      },
    },
  }
})
