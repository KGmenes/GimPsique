import { getAuthBearerToken } from '@/lib/neon'
import type { Psicologo } from '@/types/database'

export type TutorialStatus = 'pendente' | 'em_andamento' | 'pulado' | 'concluido'

export interface PsicologoOnboardingRow {
  psicologo_id: string
  tutorial_status: TutorialStatus
  tutorial_passo_atual: number
  tutorial_concluido_em: string | null
  aviso_completo_visto_em: string | null
  updated_at?: string
}

export interface TutorialPasso {
  id: string
  titulo: string
  ondeClicar: string
  rota: string
  targetAttr: string
  descricao: string
  dica: string
}

export const TUTORIAL_REOPEN_EVENT = 'gimpsique:reabrir-tutorial'
export const TUTORIAL_STATE_CHANGED_EVENT = 'gimpsique:onboarding-alterado'

function getLocalStorageKey(psicologoId: string): string {
  return `gimpsique:onboarding:${psicologoId}`
}

export function readLocalOnboardingCache(psicologoId: string): PsicologoOnboardingRow | null {
  if (typeof window === 'undefined') return null
  try {
    const raw = window.localStorage.getItem(getLocalStorageKey(psicologoId))
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<PsicologoOnboardingRow>
    if (!parsed || typeof parsed.tutorial_status !== 'string') return null
    return {
      psicologo_id: psicologoId,
      tutorial_status: parsed.tutorial_status as TutorialStatus,
      tutorial_passo_atual: Number.isFinite(parsed.tutorial_passo_atual)
        ? Number(parsed.tutorial_passo_atual)
        : 0,
      tutorial_concluido_em: parsed.tutorial_concluido_em ?? null,
      aviso_completo_visto_em: parsed.aviso_completo_visto_em ?? null,
    }
  } catch {
    return null
  }
}

function writeLocalOnboardingCache(row: PsicologoOnboardingRow) {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(getLocalStorageKey(row.psicologo_id), JSON.stringify(row))
  } catch {
    // ignore storage errors
  }
}

export const TUTORIAL_PASSOS: TutorialPasso[] = [
  {
    id: 'cadastro',
    titulo: '1. Complete seu cadastro',
    ondeClicar: 'Dados do Profissional (Configurações → Perfil)',
    rota: '/configuracoes?secao=perfil',
    targetAttr: 'cfg-perfil',
    descricao:
      'Aqui você preenche seu nome, CRP, telefone e, se quiser, sua foto ou logo do consultório. Esses dados aparecem nos recibos, declarações e páginas enviadas aos pacientes.',
    dica: 'Você pode personalizar as cores do sistema e o nome da clínica nessa mesma aba.',
  },
  {
    id: 'consultorio',
    titulo: '2. Consultório e modalidade',
    ondeClicar: 'Endereços do Consultório (Configurações → Consultório)',
    rota: '/configuracoes?secao=consultorio',
    targetAttr: 'cfg-consultorio',
    descricao:
      'Aqui você define se atende presencial, online ou os dois, e cadastra um ou mais endereços para escolher rapidamente ao agendar.',
    dica: 'Quem atende 100% online não precisa cadastrar endereço físico.',
  },
  {
    id: 'horarios-link',
    titulo: '3. Horários e agendamento online',
    ondeClicar: 'Página pública de agendamento online (Configurações → Agenda)',
    rota: '/configuracoes?secao=agenda',
    targetAttr: 'cfg-agenda-online',
    descricao:
      'Aqui você liga seu link público de agendamento para compartilhar no Instagram ou WhatsApp, usando os dias e horários que você atende.',
    dica: 'O link público nunca mostra nomes ou dados de outros pacientes — apenas horários livres.',
  },
  {
    id: 'primeiro-paciente',
    titulo: '4. Seu primeiro paciente',
    ondeClicar: 'Botões Importar pacientes e Novo Paciente',
    rota: '/pacientes',
    targetAttr: 'pacientes-acoes',
    descricao:
      'Por estes botões você cadastra seu primeiro paciente ou traz sua lista inteira de uma planilha (.csv, .xlsx ou .xls) com conferência antes de salvar.',
    dica: 'O prontuário oficial (CFP) fica separado das suas anotações privadas.',
  },
  {
    id: 'primeira-sessao',
    titulo: '5. Primeira sessão e confirmação de presença',
    ondeClicar: 'Botão Agendar Sessão na Agenda',
    rota: '/agenda',
    targetAttr: 'agenda-nova-sessao',
    descricao:
      'Aqui você agenda sua consulta preenchendo só o básico (indicadores emocionais entram no dia da sessão). O lembrete automático sai por e-mail 24h antes com confirmação em 1 clique; no WhatsApp, o botão abre a mensagem pronta pra você conferir e enviar.',
    dica: 'O GimPsique não envia WhatsApp sozinho — você sempre confere e aperta enviar.',
  },
  {
    id: 'financeiro',
    titulo: '6. Financeiro, valor e cobrança gentil',
    ondeClicar: 'Painel Financeiro',
    rota: '/financeiro',
    targetAttr: 'financeiro-resumo',
    descricao:
      'Aqui você acompanha o que entrou, o que falta receber e a previsão futura, usa a cobrança gentil pronta com sua Chave Pix e gera o arquivo do Receita Saúde.',
    dica: 'Falta não cobrada e sessão cancelada não inflam seu "A receber".',
  },
  {
    id: 'cantinho-ludico',
    titulo: '7. Cantinho Lúdico',
    ondeClicar: 'Os 3 jogos calmos do Cantinho Lúdico',
    rota: '/cantinho-ludico',
    targetAttr: 'cantinho-jogos',
    descricao:
      'Três jogos calmos para criança e adolescente (incluindo foco em TEA). Dá para jogar durante a sessão ou copiar o link para mandar pra casa.',
    dica: 'O link pra casa abre sem login, sem pedir dado da criança e sem mostrar dado clínico.',
  },
  {
    id: 'thami-mundo',
    titulo: '8. Thami e Mundo da Psicologia',
    ondeClicar: 'Botão da Thami (em destaque) + Mundo da Psicologia ao fundo',
    rota: '/mundo-da-psicologia',
    targetAttr: 'thami-launcher',
    descricao:
      'Esta é a tela do Mundo da Psicologia (notícias oficiais da área). E neste botão destacado fica a Thami — toque nela quando tiver dúvida de como usar o sistema ou quiser um resumo da agenda.',
    dica: 'Quando quiser rever este guia, clique em "Ver o tutorial de novo" nas Configurações.',
  },
]

export interface CadastroChecklistItem {
  id: string
  titulo: string
  porQueImporta: string
  rota: string
  botaoLabel: string
  concluido: boolean
}

export interface CadastroProgressoResumo {
  percentual: number
  concluidos: number
  total: number
  completo: boolean
  itens: CadastroChecklistItem[]
  faltantes: CadastroChecklistItem[]
}

export function avaliarProgressoCadastro(params: {
  psicologo: Psicologo | null | undefined
  totalEnderecos: number
  totalPacientes: number
  totalSessoes: number
}): CadastroProgressoResumo {
  const { psicologo, totalEnderecos, totalPacientes, totalSessoes } = params

  const temPerfilBasico = Boolean(
    psicologo?.nome?.trim() && psicologo?.crp?.trim() && psicologo?.telefone?.trim(),
  )
  const modalidade = psicologo?.modalidade_sessao_padrao || 'online'
  const precisaEndereco = modalidade === 'presencial'
  const temConsultorio = !precisaEndereco || totalEnderecos > 0
  const temHorariosEValor = Boolean(
    Array.isArray(psicologo?.dias_atendimento) &&
      psicologo.dias_atendimento.length > 0 &&
      psicologo?.horario_atendimento_inicio?.trim() &&
      psicologo?.horario_atendimento_fim?.trim() &&
      Number(psicologo?.valor_sessao_padrao ?? 0) > 0,
  )
  const temChavePix = Boolean(psicologo?.chave_pix?.trim())
  const temPaciente = totalPacientes > 0
  const temSessao = totalSessoes > 0

  const itens: CadastroChecklistItem[] = [
    {
      id: 'perfil_basico',
      titulo: 'Completar nome, CRP e telefone',
      porQueImporta: 'Sai no cabeçalho dos recibos, declarações e confirmação de presença.',
      rota: '/configuracoes?secao=perfil',
      botaoLabel: 'Completar perfil',
      concluido: temPerfilBasico,
    },
    {
      id: 'consultorio_endereco',
      titulo: 'Cadastrar endereço do consultório',
      porQueImporta: 'Permite escolher o local certo ao agendar sessões presenciais.',
      rota: '/configuracoes?secao=consultorio',
      botaoLabel: 'Configurar consultório',
      concluido: temConsultorio,
    },
    {
      id: 'agenda_horarios_valor',
      titulo: 'Definir dias, horários e valor padrão da sessão',
      porQueImporta: 'Libera o agendamento online e calcula horários livres e financeiro.',
      rota: '/configuracoes?secao=agenda',
      botaoLabel: 'Definir horários',
      concluido: temHorariosEValor,
    },
    {
      id: 'chave_pix',
      titulo: 'Informar sua Chave Pix',
      porQueImporta: 'Preenche automaticamente a cobrança gentil pronta para enviar.',
      rota: '/configuracoes?secao=financeiro',
      botaoLabel: 'Cadastrar Pix',
      concluido: temChavePix,
    },
    {
      id: 'primeiro_paciente',
      titulo: 'Cadastrar ou importar seu primeiro paciente',
      porQueImporta: 'Necessário para agendar sessões e abrir o prontuário.',
      rota: '/pacientes',
      botaoLabel: 'Ir para Pacientes',
      concluido: temPaciente,
    },
    {
      id: 'primeira_sessao',
      titulo: 'Agendar sua primeira sessão',
      porQueImporta: 'Ativa sua agenda, lembretes e acompanhamento financeiro.',
      rota: '/agenda',
      botaoLabel: 'Ir para Agenda',
      concluido: temSessao,
    },
  ]

  const concluidos = itens.filter((i) => i.concluido).length
  const total = itens.length
  const percentual = Math.round((concluidos / total) * 100)

  return {
    percentual,
    concluidos,
    total,
    completo: concluidos === total,
    itens,
    faltantes: itens.filter((i) => !i.concluido),
  }
}

export function extractOnboardingFromProfile(
  psicologo: Psicologo | null | undefined,
): PsicologoOnboardingRow | null {
  if (!psicologo?.id || !psicologo.tutorial_status) return null
  return {
    psicologo_id: psicologo.id,
    tutorial_status: psicologo.tutorial_status,
    tutorial_passo_atual: Math.max(
      0,
      Math.min(TUTORIAL_PASSOS.length - 1, Number(psicologo.tutorial_passo_atual ?? 0)),
    ),
    tutorial_concluido_em: psicologo.tutorial_concluido_em ?? null,
    aviso_completo_visto_em: psicologo.aviso_completo_visto_em ?? null,
  }
}

export async function fetchOnboardingState(
  psicologoId: string,
  profileFallback?: Psicologo | null,
): Promise<PsicologoOnboardingRow | null> {
  // 1. Consulta direta no servidor (/api/auth-security → PostgreSQL direto, sem cache do Data API)
  try {
    const token = await getAuthBearerToken()
    if (token) {
      const response = await fetch('/api/auth-security', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ acao: 'obter_onboarding' }),
      })
      if (response.ok) {
        const json = (await response.json()) as { ok?: boolean; onboarding?: PsicologoOnboardingRow }
        if (json?.ok && json.onboarding) {
          const resolved: PsicologoOnboardingRow = {
            psicologo_id: psicologoId,
            tutorial_status: json.onboarding.tutorial_status,
            tutorial_passo_atual: Math.max(
              0,
              Math.min(TUTORIAL_PASSOS.length - 1, Number(json.onboarding.tutorial_passo_atual ?? 0)),
            ),
            tutorial_concluido_em: json.onboarding.tutorial_concluido_em ?? null,
            aviso_completo_visto_em: json.onboarding.aviso_completo_visto_em ?? null,
          }
          writeLocalOnboardingCache(resolved)
          return resolved
        }
      }
    }
  } catch {
    // Fallback abaixo em caso de instabilidade momentânea
  }

  // 2. Fallback para cache local da própria conta ou perfil carregado
  return readLocalOnboardingCache(psicologoId) ?? extractOnboardingFromProfile(profileFallback)
}

export async function saveOnboardingState(
  psicologoId: string,
  patch: Partial<{
    tutorial_status: TutorialStatus
    tutorial_passo_atual: number
    tutorial_concluido_em: string | null
    aviso_completo_visto_em: string | null
  }>,
): Promise<PsicologoOnboardingRow> {
  const prev = readLocalOnboardingCache(psicologoId)
  const next: PsicologoOnboardingRow = {
    psicologo_id: psicologoId,
    tutorial_status: patch.tutorial_status ?? prev?.tutorial_status ?? 'em_andamento',
    tutorial_passo_atual: Math.max(
      0,
      Math.min(
        TUTORIAL_PASSOS.length - 1,
        patch.tutorial_passo_atual ?? prev?.tutorial_passo_atual ?? 0,
      ),
    ),
    tutorial_concluido_em:
      patch.tutorial_concluido_em !== undefined
        ? patch.tutorial_concluido_em
        : prev?.tutorial_concluido_em ?? null,
    aviso_completo_visto_em:
      patch.aviso_completo_visto_em !== undefined
        ? patch.aviso_completo_visto_em
        : prev?.aviso_completo_visto_em ?? null,
    updated_at: new Date().toISOString(),
  }

  // Grava imediatamente no cache local da conta para nunca reabrir ao trocar de tela
  writeLocalOnboardingCache(next)

  // Persiste no servidor (PostgreSQL direto via /api/auth-security, sem depender de cache PostgREST)
  try {
    const token = await getAuthBearerToken()
    if (token) {
      const response = await fetch('/api/auth-security', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          acao: 'salvar_onboarding',
          tutorial_status: next.tutorial_status,
          tutorial_passo_atual: next.tutorial_passo_atual,
          tutorial_concluido_em: next.tutorial_concluido_em,
          aviso_completo_visto_em: next.aviso_completo_visto_em,
        }),
      })
      if (response.ok) {
        const json = (await response.json()) as { ok?: boolean; onboarding?: PsicologoOnboardingRow }
        if (json?.ok && json.onboarding) {
          writeLocalOnboardingCache(json.onboarding)
        }
      }
    }
  } catch {
    // Mantém o cache local e não trava a tela
  }

  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(TUTORIAL_STATE_CHANGED_EVENT, { detail: next }))
  }

  return next
}

export function triggerReopenTutorial(fromStart = false) {
  if (typeof window === 'undefined') return
  window.dispatchEvent(new CustomEvent(TUTORIAL_REOPEN_EVENT, { detail: { fromStart } }))
}
