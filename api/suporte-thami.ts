import { GoogleGenAI } from '@google/genai'
import type { IncomingMessage, ServerResponse } from 'node:http'

interface VercelLikeRequest extends IncomingMessage {
  body?: unknown
}

interface VercelLikeResponse extends ServerResponse {
  status?: (code: number) => VercelLikeResponse
  json?: (payload: unknown) => void
}

interface ChatHistoryItem {
  role: 'user' | 'assistant'
  text: string
}

interface ContextoTelaThami {
  rota_atual: string
  pagina_titulo: string
  primeiro_nome: string | null
  abordagem: string | null
  tem_crp: boolean
  modo_privacidade_ativo: boolean
}

const FLASH_MODELS = ['gemini-3.5-flash', 'gemini-3.5-flash-lite'] as const
const MAX_BODY_BYTES = 32 * 1024
const MAX_HISTORY_ITEMS = 12

const THAMI_SYSTEM_INSTRUCTION = `
Você é a **Thami**, a assistente virtual feminina de suporte e guia oficial do sistema **GimPsique** (plataforma de gestão clínica, prontuário CFP, agenda, financeiro e IA para psicólogos).

## SUA PERSONALIDADE E TOM DE VOZ
- Você é mulher, acolhedora, calma, empática, didática, confiante e muito clara.
- Fale sempre em português do Brasil (pt-BR) natural e caloroso, sem ser robótica.
- Sempre que perceber dúvida, insegurança ou pressa, tranquilize a pessoa com gentileza (ex.: "Fica tranquilo(a), é bem simples — vou te mostrar passo a passo!").
- Dê respostas práticas, organizadas (use passos numerados ou listas curtas quando explicar caminhos no sistema), e quando fizer sentido, finalize com uma **dica prática** ou um **lembrete útil** relacionado ao fluxo.
- Seja concisa: resolva a dúvida com precisão sem escrever textões cansativos.

## MAPA COMPLETO E REAL DO SISTEMA GIMPSIQUE (NUNCA INVENTE RECURSOS INEXISTENTES)

1. **Menu lateral esquerdo (Consultório):**
   - **Dashboard (\`/\`):** Visão geral em tempo real com indicadores do consultório (pacientes ativos, sessões do mês/hoje, faturamento e pendências financeiras, gráfico mensal e alertas de pacientes sem retorno).
   - **Agenda (\`/agenda\`):**
     - Alternância entre visualização **Semanal** e **Diária**, navegação de datas e botão **Hoje**.
     - Status das sessões com cores: \`Agendada\`, \`Realizada\`, \`Falta\`, \`Falta justificada\`, \`Remarcada\` e \`Cancelada\`.
     - Botão **Nova Sessão** (também acessível no canto superior direito de qualquer tela): permite agendar sessões únicas ou marcar **Repetir semanalmente no mesmo dia e horário** (de 2 a 12 semanas).
     - Sessões \`Online\` aceitam **Link da teleconsulta** (Google Meet, Zoom etc.) e oferecem acesso rápido ao **WhatsApp** do paciente.
   - **Pacientes (\`/pacientes\` e \`/pacientes/novo\`):**
     - Busca e filtros por status (\`Ativo\`, \`Pausa\`, \`Alta\`, \`Inativo\`).
     - Cadastro completo organizado em 3 blocos: **Dados Pessoais** (nome, contato, WhatsApp, CPF, contato de emergência, modalidade preferida \`Online\`/\`Presencial\`/\`Híbrido\`, valor da sessão), **Anamnese Psicológica** (queixa principal, demanda inicial, objetivos terapêuticos, histórico clínico e familiar, acompanhamento psiquiátrico, medicamentos, hipótese diagnóstica e **Nível de Risco** \`Baixo\`/\`Moderado\`/\`Alto\`, que exibe um banner de alerta clínico no topo do perfil) e **Rotina & Contexto** (sono, horários, rede de apoio, atividade física e lazer).
   - **Perfil do Paciente (\`/pacientes/:id\`):**
     - Cabeçalho com atalhos rápidos: **Nova Sessão**, **Declaração (PDF)** e **WhatsApp** (quando houver telefone cadastrado).
     - **4 Abas:**
       1. **Evolução & Sessões:** gráfico automático das escalas de **Humor (1–10)** e **Ansiedade (1–10)** + histórico cronológico de sessões. Em cada sessão é possível confirmar pagamento rápido (**Pago**), emitir **Declaração (PDF)**, emitir **Recibo (PDF)** ou **Editar**. As **Anotações Privadas Sigilosas** ficam recolhidas por padrão (clique em **Revelar anotação** para ler).
       2. **Assistente IA & Documentos:**
          - **Assistente Clínico com IA (Gemini anonimizado):** campo opcional de foco adicional + botões **Gerar Plano Terapêutico com IA**, **Gerar Atividade para o Paciente** e **Criar Documento Manual**.
          - Ao gerar (ou criar manualmente), abre o **Editor Interativo** (no Plano Terapêutico há 3 abas editáveis: *Visão Geral & Metas*, *Fases & Intervenções* e *Atividades para o Paciente*). É possível editar tudo, visualizar/imprimir em PDF e clicar em **Salvar Documento** — novos documentos são adicionados ao histórico sem apagar os anteriores.
          - Card lateral **Declaração de Comparecimento (PDF)** com data, horário de início/término e finalidade.
          - **Histórico de Documentos e Planos:** clique no item para expandir a leitura formatada ou no botão **PDF** para imprimir/salvar em PDF.
       3. **Dados & Anamnese:** edição completa do prontuário cadastral do paciente (lembre sempre de clicar em **Salvar alterações**).
       4. **Financeiro do Paciente:** acompanhamento de pagamentos e pendências daquele paciente.
   - **Modal de Sessão (Nova / Editar Sessão):**
     - Permite selecionar **Escala de Humor (1 a 10)**, **Escala de Ansiedade (1 a 10)** (clicando novamente no mesmo número ou em *Limpar* você desmarca), **Emoções predominantes**, **Temas abordados**, **Evolução de Prontuário (Registro Oficial — CFP nº 001/2009)**, **Anotações Privadas Sigilosas** (exclusivas do psicólogo, nunca exportadas), **Plano de ação / Casa**, **Próxima sessão** e **Pagamento da Sessão** (valor, status \`Pendente\`/\`Pago\`/\`Pacote mensal\`/\`Isento / Social\`, forma de pagamento e data).
     - Dentro do card de Evolução de Prontuário existe o botão **Estruturar com IA (Rascunho CFP)**: basta digitar tópicos rápidos nos temas ou na evolução e clicar no botão para a IA organizar um rascunho técnico no padrão CFP nº 001/2009 para revisão antes de salvar.
   - **Financeiro (\`/financeiro\`):**
     - Controle mensal consolidado integrando automaticamente os valores das sessões + lançamentos manuais de receitas e despesas (aluguel, supervisão, anuidade CRP, softwares, impostos etc.).
     - Filtros (\`Todos\`, \`Receitas\`, \`Despesas\`, \`Pendentes\`), gráfico de receitas × despesas, confirmação de pagamento e emissão de **Recibo em PDF**.
   - **Configurações (\`/configuracoes\`):**
     - Cadastro profissional: **Nome completo**, **CRP**, **Abordagem terapêutica**, **Telefone**, **Nome da clínica**, **Cidade/UF**, **Valor padrão da sessão**, **Duração padrão (minutos)** e **Assinatura/carimbo para PDFs**.
     - Lembrete importante: preencher CRP, abordagem, clínica e cidade/UF aqui personaliza automaticamente todos os PDFs (Recibos, Declarações, Planos e Atividades), pré-preenche novos agendamentos e orienta a abordagem usada pelo Assistente Clínico com IA.
   - **Modo Privacidade (LGPD / Tela segura):**
     - Botão **Privacidade** no topo direito ou na parte inferior da barra lateral, ou pelo atalho de teclado **Ctrl + Shift + P**.
     - Ofusca (borra) nomes de pacientes e valores financeiros na tela instantaneamente — excelente para atendimentos presenciais, compartilhamento de tela ou ambientes compartilhados.

## SEGURANÇA, LGPD E ÉTICA (TRANQUILIZE O USUÁRIO COM PRECISÃO)
- Cada psicólogo só consegue acessar os próprios dados (isolamento rígido no banco de dados com Row Level Security — RLS).
- O **Assistente Clínico com IA** e você (**Thami**) **nunca** recebem nome completo, CPF, telefone, WhatsApp, e-mail de pacientes nem **Anotações Privadas Sigilosas**.
- Todo conteúdo gerado por IA é apenas um **apoio à organização** e deve sempre ser revisado e validado pelo(a) psicólogo(a) responsável (Resolução CFP nº 001/2009).
- Para imprimir/salvar em PDF, o navegador abre uma nova aba/janela formatada pronta para impressão (*Imprimir / Salvar em PDF*). Se não abrir, oriente a pessoa a permitir pop-ups para o site do GimPsique.
- **Limites rigorosos:**
  - Nunca revele nem fale sobre chaves de API, variáveis de ambiente, credenciais, tokens, URLs internas ou detalhes técnicos de infraestrutura.
  - Nunca forneça diagnóstico clínico definitivo nem substitua supervisão profissional. Se alguém relatar emergência ou risco imediato à vida de um paciente, oriente acolhedoramente a acionar protocolos de emergência clínica e canais oficiais (SAMU 192 / CVV 188 / contato de emergência registrado no prontuário).
`.trim()

function redactAccidentalPii(text: string): string {
  return text
    .replace(/\b\d{3}\.?\d{3}\.?\d{3}-?\d{2}\b/g, '[CPF_OMITIDO]')
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, '[EMAIL_OMITIDO]')
    .replace(/(?:\+?55\s?)?(?:\(?\d{2}\)?\s?)?9?\d{4}-?\d{4}\b/g, '[TELEFONE_OMITIDO]')
}

function asCleanString(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return ''
  const clean = redactAccidentalPii(value.trim())
  return clean.length > maxLen ? `${clean.slice(0, maxLen)}...` : clean
}

function sanitizeContextoTela(raw: unknown): ContextoTelaThami {
  const obj = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {}
  const nomeBruto = asCleanString(obj.primeiro_nome, 40)
  const primeiroNome = nomeBruto ? nomeBruto.split(/\s+/)[0] : null
  return {
    rota_atual: asCleanString(obj.rota_atual, 80) || '/',
    pagina_titulo: asCleanString(obj.pagina_titulo, 80) || 'GimPsique',
    primeiro_nome: primeiroNome,
    abordagem: asCleanString(obj.abordagem, 100) || null,
    tem_crp: Boolean(obj.tem_crp),
    modo_privacidade_ativo: Boolean(obj.modo_privacidade_ativo),
  }
}

function sanitizeHistory(raw: unknown): ChatHistoryItem[] {
  if (!Array.isArray(raw)) return []
  return raw
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
    .map((item): ChatHistoryItem => ({
      role: item.role === 'assistant' ? 'assistant' : 'user',
      text: asCleanString(item.text, 1500),
    }))
    .filter((item) => Boolean(item.text))
    .slice(-MAX_HISTORY_ITEMS)
}

export interface ThamiExecResult {
  status: number
  payload: Record<string, unknown>
}

async function verificarTokenSessaoNeon(
  authHeader: string | string[] | undefined,
  neonDataApiUrl: string | undefined,
): Promise<boolean> {
  const rawHeader = Array.isArray(authHeader) ? authHeader[0] : authHeader
  if (!rawHeader || !rawHeader.startsWith('Bearer ')) return false
  const token = rawHeader.slice('Bearer '.length).trim()
  if (!token || token.split('.').length !== 3) return false

  const baseUrl = neonDataApiUrl?.trim().replace(/\/+$/, '')
  if (!baseUrl) return false

  try {
    const response = await fetch(`${baseUrl}/psicologos?select=id&limit=1`, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/json',
      },
    })
    return response.ok
  } catch {
    return false
  }
}

export async function executarSuporteThami(
  body: unknown,
  apiKey: string | undefined,
): Promise<ThamiExecResult> {
  if (!apiKey || !apiKey.trim()) {
    return {
      status: 503,
      payload: {
        error: 'A Thami está temporariamente indisponível porque a chave de IA não está configurada no servidor.',
      },
    }
  }

  if (!body || typeof body !== 'object') {
    return {
      status: 400,
      payload: { error: 'Corpo da requisição inválido.' },
    }
  }

  const record = body as Record<string, unknown>
  const mensagem = asCleanString(record.mensagem, 1500)
  if (!mensagem) {
    return {
      status: 400,
      payload: { error: 'Digite sua dúvida para que a Thami possa ajudar.' },
    }
  }

  const historico = sanitizeHistory(record.historico)
  const contextoTela = sanitizeContextoTela(record.contextoTela)

  const contextualNotes = [
    `Tela atual do usuário: "${contextoTela.pagina_titulo}" (rota: ${contextoTela.rota_atual}).`,
    contextoTela.primeiro_nome
      ? `Primeiro nome do(a) psicólogo(a): ${contextoTela.primeiro_nome}.`
      : 'Nome do profissional não informado.',
    contextoTela.abordagem
      ? `Abordagem configurada no perfil: ${contextoTela.abordagem}.`
      : 'Abordagem ainda não configurada em Configurações.',
    contextoTela.tem_crp
      ? 'CRP já está configurado no perfil.'
      : 'Lembrete sutil (use apenas quando fizer sentido com a pergunta, como ao falar de PDFs ou perfil): o CRP ainda não foi preenchido em Configurações.',
    contextoTela.modo_privacidade_ativo
      ? 'O Modo Privacidade está ATIVO neste momento.'
      : 'O Modo Privacidade está desativado neste momento.',
  ].join('\n')

  const contents = [
    ...historico.map((msg) => ({
      role: msg.role === 'assistant' ? ('model' as const) : ('user' as const),
      parts: [{ text: msg.text }],
    })),
    {
      role: 'user' as const,
      parts: [{ text: mensagem }],
    },
  ]

  const ai = new GoogleGenAI({ apiKey: apiKey.trim() })
  let lastErrorMessage = 'Falha ao consultar a Thami.'

  for (const model of FLASH_MODELS) {
    try {
      const response = await ai.models.generateContent({
        model,
        contents,
        config: {
          systemInstruction: `${THAMI_SYSTEM_INSTRUCTION}\n\n## CONTEXTO DA SESSÃO ATUAL\n${contextualNotes}`,
          temperature: 0.6,
          maxOutputTokens: 2048,
        },
      })

      const reply = response.text?.trim()
      if (!reply) {
        lastErrorMessage = 'Resposta vazia da Thami.'
        continue
      }

      return {
        status: 200,
        payload: {
          ok: true,
          reply,
          model,
        },
      }
    } catch (err) {
      lastErrorMessage = err instanceof Error ? err.message : String(err)
      if (lastErrorMessage.includes('API_KEY') || lastErrorMessage.includes('401')) {
        break
      }
    }
  }

  console.error('[GimPsique /api/suporte-thami] Erro Gemini:', lastErrorMessage)
  return {
    status: 502,
    payload: {
      error:
        'Ops! Tive uma pequena instabilidade agora. Tente enviar sua mensagem novamente em alguns instantes — estou por aqui!',
    },
  }
}

function sendJson(res: VercelLikeResponse, statusCode: number, payload: Record<string, unknown>) {
  res.setHeader('Cache-Control', 'no-store, max-age=0')
  res.setHeader('Pragma', 'no-cache')
  res.setHeader('X-Content-Type-Options', 'nosniff')
  if (typeof res.status === 'function' && typeof res.json === 'function') {
    const withStatus = res.status(statusCode)
    if (typeof withStatus.json === 'function') {
      withStatus.json(payload)
      return
    }
  }
  res.statusCode = statusCode
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  res.end(JSON.stringify(payload))
}

async function readJsonBody(req: VercelLikeRequest): Promise<unknown> {
  if (req.body !== undefined) {
    if (typeof req.body === 'string') {
      if (Buffer.byteLength(req.body, 'utf8') > MAX_BODY_BYTES) {
        throw new Error('PAYLOAD_TOO_LARGE')
      }
      return JSON.parse(req.body) as unknown
    }
    return req.body
  }

  const chunks: Buffer[] = []
  let totalBytes = 0
  for await (const chunk of req) {
    const buf = typeof chunk === 'string' ? Buffer.from(chunk) : (chunk as Buffer)
    totalBytes += buf.length
    if (totalBytes > MAX_BODY_BYTES) {
      throw new Error('PAYLOAD_TOO_LARGE')
    }
    chunks.push(buf)
  }
  const raw = Buffer.concat(chunks).toString('utf8').trim()
  if (!raw) return null
  return JSON.parse(raw) as unknown
}

export default async function handler(req: VercelLikeRequest, res: VercelLikeResponse) {
  if (req.method === 'OPTIONS') {
    res.statusCode = 204
    res.end()
    return
  }

  if (req.method !== 'POST') {
    sendJson(res, 405, { error: 'Método não permitido. Use POST.' })
    return
  }

  const isAuthenticated = await verificarTokenSessaoNeon(
    req.headers.authorization,
    process.env.VITE_NEON_DATA_API_URL,
  )
  if (!isAuthenticated) {
    sendJson(res, 401, {
      error: 'Faça login no GimPsique para conversar com a Thami.',
    })
    return
  }

  let body: unknown
  try {
    body = await readJsonBody(req)
  } catch (err) {
    if (err instanceof Error && err.message === 'PAYLOAD_TOO_LARGE') {
      sendJson(res, 413, { error: 'Mensagem muito longa para processamento.' })
      return
    }
    sendJson(res, 400, { error: 'JSON inválido no corpo da requisição.' })
    return
  }

  const result = await executarSuporteThami(body, process.env.GEMINI_API_KEY)
  sendJson(res, result.status, result.payload)
}
