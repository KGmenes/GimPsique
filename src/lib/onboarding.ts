import { neon } from '@/lib/neon'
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
  descricao: string
  dica: string
}

export const TUTORIAL_REOPEN_EVENT = 'gimpsique:reabrir-tutorial'

export const TUTORIAL_PASSOS: TutorialPasso[] = [
  {
    id: 'cadastro',
    titulo: '1. Complete seu cadastro',
    ondeClicar: 'Menu Configurações → seção Perfil',
    rota: '/configuracoes?secao=perfil',
    descricao:
      'Preencha seu nome, CRP, telefone e, se quiser, sua foto ou logo do consultório. Esses dados aparecem nos recibos, declarações e páginas enviadas aos pacientes.',
    dica: 'Você pode personalizar as cores do sistema e o nome da clínica nessa mesma aba.',
  },
  {
    id: 'consultorio',
    titulo: '2. Consultório e modalidade',
    ondeClicar: 'Configurações → seção Consultório / Endereços',
    rota: '/configuracoes?secao=consultorio',
    descricao:
      'Escolha se atende presencial, online ou os dois. Se atender presencialmente, cadastre um ou mais endereços para selecionar rapidamente ao agendar.',
    dica: 'Quem atende 100% online não precisa cadastrar endereço físico.',
  },
  {
    id: 'horarios-link',
    titulo: '3. Horários e agendamento online',
    ondeClicar: 'Configurações → seção Agenda',
    rota: '/configuracoes?secao=agenda',
    descricao:
      'Defina os dias e horários em que você atende e, se quiser, ative seu link público de agendamento para compartilhar no Instagram ou WhatsApp.',
    dica: 'O link público nunca mostra nomes ou dados de outros pacientes — apenas horários livres.',
  },
  {
    id: 'primeiro-paciente',
    titulo: '4. Seu primeiro paciente',
    ondeClicar: 'Menu Pacientes → Novo Paciente ou Importar pacientes',
    rota: '/pacientes',
    descricao:
      'Cadastre seu primeiro paciente ou traga sua lista de uma vez importando planilha (.csv, .xlsx ou .xls) com conferência antes de salvar.',
    dica: 'O prontuário oficial (CFP) fica separado das suas anotações privadas.',
  },
  {
    id: 'primeira-sessao',
    titulo: '5. Primeira sessão e confirmação de presença',
    ondeClicar: 'Menu Agenda → Agendar Sessão',
    rota: '/agenda',
    descricao:
      'Ao agendar sessão futura, você preenche só o básico (indicadores emocionais entram no dia da consulta). O lembrete automático sai por e-mail 24h antes com confirmação em 1 clique; no WhatsApp, o botão abre a mensagem pronta pra você conferir e enviar.',
    dica: 'O GimPsique não envia WhatsApp sozinho — você sempre confere e aperta enviar.',
  },
  {
    id: 'financeiro',
    titulo: '6. Financeiro, valor e cobrança gentil',
    ondeClicar: 'Menu Financeiro (e Configurações → Financeiro / Pix)',
    rota: '/financeiro',
    descricao:
      'Defina o valor padrão da sessão e sua Chave Pix. O sistema separa o que entrou, o que falta receber e a previsão futura, prepara a cobrança gentil pronta e gera o CSV do Receita Saúde.',
    dica: 'Falta não cobrada e sessão cancelada não inflam seu "A receber".',
  },
  {
    id: 'cantinho-ludico',
    titulo: '7. Cantinho Lúdico',
    ondeClicar: 'Menu Cantinho Lúdico',
    rota: '/cantinho-ludico',
    descricao:
      'Três jogos calmos para criança e adolescente (incluindo foco em TEA). Você pode usar durante a sessão ou copiar o link para mandar pra casa.',
    dica: 'O link pra casa abre sem login, sem pedir dado da criança e sem mostrar dado clínico.',
  },
  {
    id: 'thami-mundo',
    titulo: '8. Thami e Mundo da Psicologia',
    ondeClicar: 'Botão da Thami (canto inferior direito) + Menu Mundo da Psicologia',
    rota: '/mundo-da-psicologia',
    descricao:
      'Sempre que tiver dúvida de como usar o sistema, toque na Thami — ela ensina passo a passo e faz resumos da sua agenda. Logo abaixo do Cantinho Lúdico fica o Mundo da Psicologia, com notícias oficiais da área.',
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

export async function fetchOnboardingState(
  psicologoId: string,
): Promise<PsicologoOnboardingRow | null> {
  const { data, error } = await neon
    .from('psicologo_onboarding')
    .select(
      'psicologo_id, tutorial_status, tutorial_passo_atual, tutorial_concluido_em, aviso_completo_visto_em, updated_at',
    )
    .eq('psicologo_id', psicologoId)
    .maybeSingle()

  if (error || !data) return null
  return data as PsicologoOnboardingRow
}

export async function saveOnboardingState(
  psicologoId: string,
  patch: Partial<{
    tutorial_status: TutorialStatus
    tutorial_passo_atual: number
    tutorial_concluido_em: string | null
    aviso_completo_visto_em: string | null
  }>,
): Promise<void> {
  const existing = await fetchOnboardingState(psicologoId)
  const payload = {
    psicologo_id: psicologoId,
    tutorial_status: patch.tutorial_status ?? existing?.tutorial_status ?? 'em_andamento',
    tutorial_passo_atual: patch.tutorial_passo_atual ?? existing?.tutorial_passo_atual ?? 0,
    tutorial_concluido_em:
      patch.tutorial_concluido_em !== undefined
        ? patch.tutorial_concluido_em
        : existing?.tutorial_concluido_em ?? null,
    aviso_completo_visto_em:
      patch.aviso_completo_visto_em !== undefined
        ? patch.aviso_completo_visto_em
        : existing?.aviso_completo_visto_em ?? null,
    updated_at: new Date().toISOString(),
  }

  await neon
    .from('psicologo_onboarding')
    .upsert(payload, { onConflict: 'psicologo_id' })
}

export function triggerReopenTutorial(fromStart = true) {
  if (typeof window === 'undefined') return
  window.dispatchEvent(new CustomEvent(TUTORIAL_REOPEN_EVENT, { detail: { fromStart } }))
}
