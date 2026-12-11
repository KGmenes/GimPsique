import path from 'node:path'
import { defineConfig, loadEnv, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { executarAssistenteClinico } from './api/assistente-clinico'

function localAssistenteApiPlugin(geminiApiKey: string): Plugin {
  return {
    name: 'gimpsique-local-assistente-api',
    configureServer(server) {
      server.middlewares.use('/api/assistente-clinico', async (req, res, next) => {
        if (req.url && req.url !== '/' && !req.url.startsWith('/?')) {
          next()
          return
        }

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

          const result = await executarAssistenteClinico(body, geminiApiKey)
          res.statusCode = result.status
          res.setHeader('Content-Type', 'application/json; charset=utf-8')
          res.end(JSON.stringify(result.payload))
        } catch (err) {
          console.error('[GimPsique dev middleware /api/assistente-clinico]', err)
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

  return {
    plugins: [react(), tailwindcss(), localAssistenteApiPlugin(geminiApiKey)],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, './src'),
      },
    },
  }
})
