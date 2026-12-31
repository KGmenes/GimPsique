import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import {
  AlertTriangle,
  CalendarPlus,
  Check,
  CheckCircle2,
  ChevronDown,
  Clock,
  Copy,
  Crown,
  Edit3,
  FileCheck2,
  Globe,
  Headphones,
  History,
  KeyRound,
  Loader2,
  Lock,
  MailCheck,
  MailWarning,
  MessageSquarePlus,
  Newspaper,
  Percent,
  Puzzle,
  RefreshCw,
  Search,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Sprout,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
  UserX,
  Wallet,
  X,
} from 'lucide-react'
import { ClinicaAdminCard } from '@/components/admin/ClinicaAdminCard'
import { FinanceiroSaasSection } from '@/components/admin/FinanceiroSaasSection'
import { MundoPsicologiaAdminSection } from '@/components/admin/MundoPsicologiaAdminSection'
import { RedundanciaAdminSection } from '@/components/admin/RedundanciaAdminSection'
import { SuporteAdminSection } from '@/components/admin/SuporteAdminSection'
import { AdminTwoFactorSetupBanner } from '@/components/security/AdminTwoFactorSetupBanner'
import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import {
  Badge,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { Input, Label, Select, Textarea } from '@/components/ui/input'
import { useAuth } from '@/contexts/AuthContext'
import {
  alterarStatusPsicologo,
  atualizarColaborador,
  atualizarLimiteIaPadrao,
  atualizarLimiteIaPsicologo,
  atualizarLimiteThamiPadrao,
  atualizarLimiteThamiPsicologo,
  atualizarStatusFeedback,
  confirmarEmailManual,
  criarColaborador,
  definirDescontoProximaFatura,
  editarPerfilSuporte,
  enviarLinkRedefinirSenhaAdmin,
  fetchAdminPainel,
  liberarAcessoDias,
  listarHistoricoConta,
  moderarPaginaPublicaAdmin,
  removerColaborador,
  removerPsicologo,
  resetarSenhaUsuario,
  salvarNovidadesVersao,
  type AdminActorInfo,
  type AdminAuditLogRow,
  type AdminClinicaRow,
  type AdminCobrancaAssinaturaRow,
  type AdminColaboradorRow,
  type AdminFeedbackUsuarioRow,
  type AdminIaUsoMensalRow,
  type AdminJogoPedidoRow,
  type AdminPsicologoRow,
  type AdminSeedMktInteresseRow,
  type AdminThamiUsoMensalRow,
  type AdminVitrineDigitalInteresseRow,
} from '@/lib/adminApi'
import { evaluateSubscriptionAccess } from '@/lib/subscriptionAccess'
import { cn, formatCurrency, formatShortDatePtBr, formatTimePtBr } from '@/lib/utils'
import {
  ABORDAGENS_TERAPEUTICAS,
  type AdminLoginLog,
  type AssinaturaEvento,
  type PermissoesColaborador,
  type SistemaVersaoNovidade,
  type StatusConta,
  type StatusFeedbackUsuario,
  type TipoFeedbackUsuario,
} from '@/types/database'

type AdminTab =
  | 'psicologos'
  | 'suporte'
  | 'financeiro_saas'
  | 'uso_ia'
  | 'feedbacks'
  | 'jogos_pedidos'
  | 'mundo_psicologia'
  | 'redundancia'
  | 'novidades'
  | 'seedmkt'
  | 'vitrine_digital'
  | 'colaboradores'
  | 'acessos_admin'
  | 'auditoria'
type AccessFilter = 'todos' | 'trial' | 'pago' | 'vencendo' | 'bloqueado'

const statusLabels: Record<
  StatusConta,
  { label: string; tone: 'amber' | 'emerald' | 'rose' }
> = {
  pendente: { label: 'Pendente', tone: 'amber' },
  ativo: { label: 'Ativo', tone: 'emerald' },
  bloqueado: { label: 'Suspenso', tone: 'rose' },
}

const auditActionLabels: Record<string, string> = {
  aprovar_ou_reativar_psicologo: 'Aprovou / reativou psicólogo',
  bloquear_psicologo: 'Suspendeu psicólogo',
  retornar_para_pendente: 'Retornou para pendente',
  resetar_senha: 'Resetou senha',
  editar_perfil_suporte: 'Editou perfil em suporte',
  remover_psicologo: 'Removeu psicólogo',
  criar_colaborador: 'Cadastrou colaborador',
  atualizar_colaborador: 'Atualizou colaborador',
  remover_colaborador: 'Removeu colaborador',
  configurar_assinatura_psicologo: 'Configurou plano/assinatura',
  gerar_cobrancas_mes: 'Gerou mensalidades do mês',
  criar_cobranca_assinatura: 'Criou cobrança SaaS',
  atualizar_cobranca_assinatura: 'Atualizou cobrança / recibo SaaS',
  excluir_cobranca_assinatura: 'Excluiu cobrança SaaS',
  liberar_acesso_dias: 'Liberou dias de acesso manualmente',
  definir_desconto_proxima_fatura: 'Definiu desconto para próxima fatura',
  atualizar_limite_ia_psicologo: 'Alterou limite mensal de IA da conta',
  atualizar_limite_ia_padrao: 'Alterou limite mensal padrão de IA',
  atualizar_limite_thami_psicologo: 'Alterou limite diário da Thami da conta',
  atualizar_limite_thami_padrao: 'Alterou limite diário padrão da Thami',
  atualizar_status_feedback: 'Atualizou status de sugestão/reclamação',
  confirmar_email_manual: 'Confirmou e-mail manualmente',
  publicar_novidades_versao: 'Publicou novidades de versão',
  reset_emergencia_2fa: 'Reset de emergência do 2FA detectado',
  definir_desconto_clinica: 'Definiu desconto na clínica',
  definir_desconto_acesso: 'Definiu desconto no acesso',
  admin_pausar_membro_clinica: 'Pausou afiliado da clínica',
  admin_reativar_membro_clinica: 'Reativou afiliado da clínica',
  admin_desligar_membro_clinica: 'Desligou afiliado da clínica',
  enviar_link_redefinir_senha: 'Enviou link de redefinição de senha por e-mail',
  bloquear_pagina_publica: 'Retirou página pública do ar',
  liberar_pagina_publica: 'Liberou página pública novamente',
}

const adminLoginEventMeta: Record<
  string,
  { label: string; tone: 'emerald' | 'amber' | 'blue' | 'rose' | 'slate' }
> = {
  login_2fa_ok: { label: 'Login com 2FA', tone: 'emerald' },
  login_2fa_recuperacao: { label: 'Código de recuperação', tone: 'amber' },
  '2fa_ativado': { label: '2FA ativado', tone: 'blue' },
  reset_emergencia_detectado: { label: 'Reset de emergência', tone: 'rose' },
}

const feedbackTipoMeta: Record<
  TipoFeedbackUsuario,
  { label: string; tone: 'blue' | 'rose' | 'emerald' | 'slate' }
> = {
  sugestao: { label: 'Sugestão', tone: 'blue' },
  reclamacao: { label: 'Reclamação', tone: 'rose' },
  elogio: { label: 'Elogio', tone: 'emerald' },
  outro: { label: 'Outro', tone: 'slate' },
}

const feedbackStatusMeta: Record<
  StatusFeedbackUsuario,
  { label: string; tone: 'amber' | 'blue' | 'emerald' }
> = {
  nova: { label: 'Nova', tone: 'amber' },
  lida: { label: 'Lida', tone: 'blue' },
  resolvida: { label: 'Resolvida', tone: 'emerald' },
}

const eventoTipoMeta: Record<string, { label: string; tone: 'blue' | 'emerald' | 'amber' | 'rose' | 'slate' }> = {
  cadastro: { label: 'Cadastro', tone: 'blue' },
  fim_teste: { label: 'Fim do teste', tone: 'amber' },
  pagamento_confirmado: { label: 'Pagamento Asaas', tone: 'emerald' },
  liberacao_manual: { label: 'Liberação manual', tone: 'emerald' },
  desconto_concedido: { label: 'Desconto concedido', tone: 'blue' },
  desconto_usado: { label: 'Desconto usado', tone: 'slate' },
  bloqueio_manual: { label: 'Bloqueio manual', tone: 'rose' },
  desbloqueio_manual: { label: 'Desbloqueio', tone: 'emerald' },
  checkout_criado: { label: 'Checkout gerado', tone: 'slate' },
}

export function AdminPage() {
  const { twoFactorStatus, refreshTwoFactorStatus, refreshProfile } = useAuth()
  const [loading, setLoading] = useState(true)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState<string | null>(null)

  const [actor, setActor] = useState<AdminActorInfo | null>(null)
  const [psicologos, setPsicologos] = useState<AdminPsicologoRow[]>([])
  const [clinicas, setClinicas] = useState<AdminClinicaRow[]>([])
  const [expandedClinicaIds, setExpandedClinicaIds] = useState<Record<string, boolean>>({})
  const [colaboradores, setColaboradores] = useState<AdminColaboradorRow[]>([])
  const [cobrancasAssinatura, setCobrancasAssinatura] = useState<AdminCobrancaAssinaturaRow[]>([])
  const [auditLogs, setAuditLogs] = useState<AdminAuditLogRow[]>([])
  const [adminLoginLogs, setAdminLoginLogs] = useState<AdminLoginLog[]>([])
  const [iaLimitePadrao, setIaLimitePadrao] = useState<number>(10)
  const [iaLimitePadraoInput, setIaLimitePadraoInput] = useState<string>('10')
  const [iaAplicarTodasContas, setIaAplicarTodasContas] = useState(false)
  const [savingIaPadrao, setSavingIaPadrao] = useState(false)
  const [iaHistoricoMensal, setIaHistoricoMensal] = useState<AdminIaUsoMensalRow[]>([])
  const [thamiLimiteDiarioPadrao, setThamiLimiteDiarioPadrao] = useState<number>(20)
  const [thamiLimitePadraoInput, setThamiLimitePadraoInput] = useState<string>('20')
  const [thamiAplicarTodasContas, setThamiAplicarTodasContas] = useState(false)
  const [savingThamiPadrao, setSavingThamiPadrao] = useState(false)
  const [thamiHistoricoMensal, setThamiHistoricoMensal] = useState<AdminThamiUsoMensalRow[]>([])
  const [thamiLimitById, setThamiLimitById] = useState<Record<string, string>>({})
  const [iaMesFilter, setIaMesFilter] = useState<string>('todos')
  const [feedbacksUsuarios, setFeedbacksUsuarios] = useState<AdminFeedbackUsuarioRow[]>([])
  const [feedbackStatusFilter, setFeedbackStatusFilter] = useState<'todas' | StatusFeedbackUsuario>('todas')
  const [feedbackTipoFilter, setFeedbackTipoFilter] = useState<'todos' | TipoFeedbackUsuario>('todos')
  const [seedMktInteresses, setSeedMktInteresses] = useState<AdminSeedMktInteresseRow[]>([])
  const [vitrineDigitalInteresses, setVitrineDigitalInteresses] = useState<
    AdminVitrineDigitalInteresseRow[]
  >([])
  const [jogosPedidos, setJogosPedidos] = useState<AdminJogoPedidoRow[]>([])
  const [versoesNovidades, setVersoesNovidades] = useState<SistemaVersaoNovidade[]>([])
  const [novVersao, setNovVersao] = useState('1.2')
  const [novTitulo, setNovTitulo] = useState('Novidades da versão 1.2')
  const [novItensText, setNovItensText] = useState('')
  const [savingNovidades, setSavingNovidades] = useState(false)
  const [emailServiceConfigured, setEmailServiceConfigured] = useState<boolean | null>(null)

  const [activeTab, setActiveTab] = useState<AdminTab>('psicologos')
  const [search, setSearch] = useState('')
  const [accessFilter, setAccessFilter] = useState<AccessFilter>('todos')
  // Cards recolhíveis da lista de psicólogos: abrir/fechar nunca dispara ação automática
  const [expandedPsicologoIds, setExpandedPsicologoIds] = useState<Record<string, boolean>>({})

  function togglePsicologoExpanded(id: string) {
    setExpandedPsicologoIds((prev) => {
      if (prev[id]) {
        const next = { ...prev }
        delete next[id]
        return next
      }
      const isDesktop = typeof window !== 'undefined' && window.innerWidth >= 1024
      // No celular só um aberto por vez; no computador pode abrir vários
      return isDesktop ? { ...prev, [id]: true } : { [id]: true }
    })
  }

  // Controles rápidos por conta (liberar X dias, desconto % e limite mensal de IA)
  const [releaseDaysById, setReleaseDaysById] = useState<Record<string, string>>({})
  const [discountPctById, setDiscountPctById] = useState<Record<string, string>>({})
  const [iaLimitById, setIaLimitById] = useState<Record<string, string>>({})

  // Modal de Histórico da Conta
  const [historyModalOpen, setHistoryModalOpen] = useState(false)
  const [historyLoading, setHistoryLoading] = useState(false)
  const [historyAccount, setHistoryAccount] = useState<{
    id: string
    nome: string
    email: string
    trial_ends_at: string | null
    paid_until: string | null
    desconto_proxima_fatura_percent: number | string | null
    created_at: string
  } | null>(null)
  const [historyEvents, setHistoryEvents] = useState<AssinaturaEvento[]>([])

  // Modal de Reset de Senha
  const [resetTarget, setResetTarget] = useState<{
    id: string
    nome: string
    email: string
  } | null>(null)
  const [customPassword, setCustomPassword] = useState('')
  const [generatedPasswordModal, setGeneratedPasswordModal] = useState<{
    title: string
    email: string
    password: string
  } | null>(null)
  const [copiedPass, setCopiedPass] = useState(false)

  // Modal de Edição de Suporte (Psicólogo)
  const [editTarget, setEditTarget] = useState<AdminPsicologoRow | null>(null)
  const [editNome, setEditNome] = useState('')
  const [editCrp, setEditCrp] = useState('')
  const [editAbordagem, setEditAbordagem] = useState('')
  const [editTelefone, setEditTelefone] = useState('')
  const [editClinica, setEditClinica] = useState('')
  const [editCidade, setEditCidade] = useState('')
  const [editObs, setEditObs] = useState('')

  // Modal Novo Colaborador (exclusivo super_admin)
  const [colabModalOpen, setColabModalOpen] = useState(false)
  const [colabNome, setColabNome] = useState('')
  const [colabEmail, setColabEmail] = useState('')
  const [colabSenha, setColabSenha] = useState('')
  const [colabObs, setColabObs] = useState('')
  const [colabPerms, setColabPerms] = useState<PermissoesColaborador>({
    pode_aprovar_psicologos: true,
    pode_resetar_senhas: false,
    pode_editar_perfil_suporte: true,
    pode_ver_documentacao: false,
  })

  const loadPainel = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const data = await fetchAdminPainel()
      setActor(data.actor)
      setPsicologos(data.psicologos)
      setClinicas(data.clinicas ?? [])
      setColaboradores(data.colaboradores)
      setCobrancasAssinatura(data.cobrancasAssinatura ?? [])
      setAuditLogs(data.auditLogs)
      setAdminLoginLogs(data.adminLoginLogs ?? [])
      const nextDefault = typeof data.iaLimitePadrao === 'number' ? data.iaLimitePadrao : 10
      setIaLimitePadrao(nextDefault)
      setIaLimitePadraoInput(String(nextDefault))
      setIaHistoricoMensal(data.iaHistoricoMensal ?? [])
      const nextThamiDefault =
        typeof data.thamiLimiteDiarioPadrao === 'number' ? data.thamiLimiteDiarioPadrao : 20
      setThamiLimiteDiarioPadrao(nextThamiDefault)
      setThamiLimitePadraoInput(String(nextThamiDefault))
      setThamiHistoricoMensal(data.thamiHistoricoMensal ?? [])
      setFeedbacksUsuarios(data.feedbacksUsuarios ?? [])
      setSeedMktInteresses(data.seedMktInteresses ?? [])
      setVitrineDigitalInteresses(data.vitrineDigitalInteresses ?? [])
      setJogosPedidos(data.jogosPersonalizadosPedidos ?? [])
      const releases = data.versoesNovidades ?? []
      setVersoesNovidades(releases)
      const activeRel = releases.find((r) => r.ativa) ?? releases[0]
      if (activeRel) {
        const parts = activeRel.versao.split('.').map((n) => Number.parseInt(n, 10))
        if (parts.length === 2 && Number.isFinite(parts[0]) && Number.isFinite(parts[1])) {
          const nextVer = `${parts[0]}.${parts[1] + 1}`
          setNovVersao((curr) => (curr === '1.2' ? nextVer : curr))
          setNovTitulo((curr) =>
            curr === 'Novidades da versão 1.2' ? `Novidades da versão ${nextVer}` : curr,
          )
        }
      }
      setEmailServiceConfigured(
        typeof data.emailServiceConfigured === 'boolean' ? data.emailServiceConfigured : null,
      )
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Não foi possível carregar o painel administrativo.',
      )
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadPainel()
  }, [loadPainel])

  const psicologosWithAccess = useMemo(
    () =>
      psicologos.map((item) => ({
        item,
        access: evaluateSubscriptionAccess(item, item.email),
      })),
    [psicologos],
  )

  const psicologoById = useMemo(
    () => new Map(psicologos.map((p) => [p.id, p])),
    [psicologos],
  )

  // IDs de usuários que já aparecem agrupados dentro de um cartão de clínica (dona + afiliados)
  const clinicGroupedUserIds = useMemo(() => {
    const ids = new Set<string>()
    for (const cl of clinicas) {
      ids.add(cl.dono_psicologo_id)
      for (const m of cl.membros) {
        ids.add(m.psicologo_id)
      }
    }
    return ids
  }, [clinicas])

  const filteredClinicas = useMemo(() => {
    const q = search.trim().toLowerCase()
    return clinicas.filter((cl) => {
      const ownerRow = psicologoById.get(cl.dono_psicologo_id)
      if (!ownerRow) return false
      const access = evaluateSubscriptionAccess(ownerRow, ownerRow.email)
      if (accessFilter === 'trial' && access.state !== 'active_trial') return false
      if (accessFilter === 'pago' && access.state !== 'active_paid') return false
      if (
        accessFilter === 'vencendo' &&
        !access.expiringSoon &&
        access.state !== 'grace_period'
      ) {
        return false
      }
      if (
        accessFilter === 'bloqueado' &&
        access.state !== 'blocked_manual' &&
        access.state !== 'expired_blocked'
      ) {
        return false
      }
      if (!q) return true
      if (cl.nome.toLowerCase().includes(q)) return true
      if (
        ownerRow.nome.toLowerCase().includes(q) ||
        ownerRow.email.toLowerCase().includes(q) ||
        (ownerRow.crp ?? '').toLowerCase().includes(q)
      ) {
        return true
      }
      return cl.membros.some(
        (m) =>
          m.nome.toLowerCase().includes(q) ||
          m.email.toLowerCase().includes(q) ||
          (m.crp ?? '').toLowerCase().includes(q),
      )
    })
  }, [clinicas, psicologoById, search, accessFilter])

  const filteredPsicologos = useMemo(() => {
    const q = search.trim().toLowerCase()
    return psicologosWithAccess.filter(({ item, access }) => {
      if (clinicGroupedUserIds.has(item.id)) return false
      if (accessFilter === 'trial' && access.state !== 'active_trial') return false
      if (accessFilter === 'pago' && access.state !== 'active_paid') return false
      if (
        accessFilter === 'vencendo' &&
        !access.expiringSoon &&
        access.state !== 'grace_period'
      ) {
        return false
      }
      if (
        accessFilter === 'bloqueado' &&
        access.state !== 'blocked_manual' &&
        access.state !== 'expired_blocked'
      ) {
        return false
      }
      if (!q) return true
      return (
        item.nome.toLowerCase().includes(q) ||
        item.email.toLowerCase().includes(q) ||
        (item.codigo_id ?? '').toLowerCase().includes(q) ||
        (item.crp ?? '').toLowerCase().includes(q) ||
        (item.clinica_nome ?? '').toLowerCase().includes(q)
      )
    })
  }, [psicologosWithAccess, clinicGroupedUserIds, search, accessFilter])

  function toggleClinicaExpanded(id: string) {
    const isMobile = typeof window !== 'undefined' && window.innerWidth < 1024
    setExpandedClinicaIds((prev) => {
      const nextOpen = !prev[id]
      if (isMobile) {
        return nextOpen ? { [id]: true } : {}
      }
      return { ...prev, [id]: nextOpen }
    })
  }

  async function handleEnviarLinkRedefinirSenha(item: AdminPsicologoRow) {
    const ok = window.confirm(
      `Enviar link de redefinição de senha para o e-mail ${item.email} (${item.nome})?\n\nA pessoa escolhe a própria nova senha pelo link, ninguém do suporte vê ou digita a senha dela.`,
    )
    if (!ok) return
    setError(null)
    setSuccess(null)
    setBusyId(item.id)
    try {
      const res = await enviarLinkRedefinirSenhaAdmin(item.id)
      setSuccess(res.mensagem)
      await loadPainel()
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Não foi possível enviar o link de redefinição agora.',
      )
    } finally {
      setBusyId(null)
    }
  }

  const counts = useMemo(() => {
    let emTeste = 0
    let pagos = 0
    let vencendo = 0
    let bloqueados = 0
    for (const { access } of psicologosWithAccess) {
      if (access.state === 'active_trial') emTeste++
      else if (access.state === 'active_paid') pagos++
      else if (access.state === 'blocked_manual' || access.state === 'expired_blocked') bloqueados++
      if (access.expiringSoon || access.state === 'grace_period') vencendo++
    }
    return { emTeste, pagos, vencendo, bloqueados }
  }, [psicologosWithAccess])

  const isSuperAdmin = Boolean(actor?.is_super_admin)

  async function handleConfirmarEmailManual(item: AdminPsicologoRow) {
    const ok = window.confirm(
      `Confirmar manualmente o e-mail ${item.email} de ${item.nome}?\n\nIsso libera imediatamente a conta sem exigir o código de 6 dígitos.`,
    )
    if (!ok) return

    setError(null)
    setSuccess(null)
    setBusyId(item.id)
    try {
      const res = await confirmarEmailManual(item.id)
      setSuccess(res.message || `E-mail de ${item.nome} marcado como confirmado manualmente.`)
      await loadPainel()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao confirmar e-mail manualmente.')
    } finally {
      setBusyId(null)
    }
  }

  async function handleLiberarDias(item: AdminPsicologoRow) {
    const rawDays = releaseDaysById[item.id] ?? '30'
    const dias = Math.floor(Number.parseInt(rawDays, 10))
    if (!Number.isFinite(dias) || dias < 1 || dias > 3650) {
      setError('Digite uma quantidade válida de dias (ex.: 7, 15, 30 ou 90).')
      return
    }
    setError(null)
    setSuccess(null)
    setBusyId(item.id)
    try {
      const res = await liberarAcessoDias({ targetId: item.id, dias })
      setSuccess(
        `Acesso de ${item.nome} liberado por +${dias} dia(s)${
          res.paid_until ? ` (ativo até ${formatShortDatePtBr(res.paid_until)})` : ''
        }.`,
      )
      await loadPainel()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao liberar dias de acesso.')
    } finally {
      setBusyId(null)
    }
  }

  async function handleDefinirDesconto(item: AdminPsicologoRow, overrideValue?: number) {
    const rawVal =
      overrideValue !== undefined
        ? String(overrideValue)
        : (discountPctById[item.id] ?? String(Number(item.desconto_proxima_fatura_percent ?? 0)))
    const pct = Number.parseFloat(rawVal.replace(',', '.'))
    if (!Number.isFinite(pct) || pct < 0 || pct > 99) {
      setError('Informe uma porcentagem de desconto entre 0% e 99%.')
      return
    }
    setError(null)
    setSuccess(null)
    setBusyId(item.id)
    try {
      const res = await definirDescontoProximaFatura({
        targetId: item.id,
        desconto_percent: pct,
      })
      setSuccess(
        pct > 0
          ? `Desconto de ${res.desconto_percent}% aplicado à próxima fatura de ${item.nome} (${formatCurrency(
              res.valor_com_desconto,
            )}). Após o pagamento, volta ao preço cheio.`
          : `Desconto da próxima fatura de ${item.nome} removido.`,
      )
      setDiscountPctById((prev) => ({ ...prev, [item.id]: String(res.desconto_percent) }))
      await loadPainel()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao configurar desconto.')
    } finally {
      setBusyId(null)
    }
  }

  async function handleSalvarLimiteIaConta(item: AdminPsicologoRow) {
    const raw = (iaLimitById[item.id] ?? String(item.ia_limite_mensal ?? iaLimitePadrao)).trim()
    const limite = Number.parseInt(raw, 10)
    if (!Number.isFinite(limite) || limite < 0 || limite > 10000 || String(limite) !== raw) {
      setError('Informe um limite mensal inteiro entre 0 e 10.000 gerações.')
      return
    }
    setError(null)
    setSuccess(null)
    setBusyId(item.id)
    try {
      await atualizarLimiteIaPsicologo({ targetId: item.id, limite })
      setSuccess(`Limite mensal do Assistente IA de ${item.nome} atualizado para ${limite} gerações/mês.`)
      setIaLimitById((prev) => {
        const next = { ...prev }
        delete next[item.id]
        return next
      })
      await loadPainel()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao atualizar limite mensal de IA.')
    } finally {
      setBusyId(null)
    }
  }

  async function handleSalvarLimiteIaPadrao(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const raw = iaLimitePadraoInput.trim()
    const limite = Number.parseInt(raw, 10)
    if (!Number.isFinite(limite) || limite < 0 || limite > 10000 || String(limite) !== raw) {
      setError('Informe um limite mensal padrão inteiro entre 0 e 10.000 gerações.')
      return
    }
    setError(null)
    setSuccess(null)
    setSavingIaPadrao(true)
    try {
      const res = await atualizarLimiteIaPadrao({
        limite,
        aplicar_em_todas_contas: iaAplicarTodasContas,
      })
      setSuccess(
        iaAplicarTodasContas
          ? `Limite padrão alterado para ${res.ia_limite_padrao} gerações/mês e aplicado a ${res.contas_atualizadas} conta(s) existente(s).`
          : `Limite padrão para novas contas alterado para ${res.ia_limite_padrao} gerações/mês.`,
      )
      setIaAplicarTodasContas(false)
      await loadPainel()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao salvar limite padrão global de IA.')
    } finally {
      setSavingIaPadrao(false)
    }
  }

  async function handleSalvarLimiteThamiConta(item: AdminPsicologoRow) {
    const raw = (thamiLimitById[item.id] ?? String(item.thami_limite_diario ?? thamiLimiteDiarioPadrao)).trim()
    const limite = Number.parseInt(raw, 10)
    if (!Number.isFinite(limite) || limite < 0 || limite > 500 || String(limite) !== raw) {
      setError('Informe um limite diário inteiro entre 0 e 500 mensagens.')
      return
    }
    setError(null)
    setSuccess(null)
    setBusyId(item.id)
    try {
      await atualizarLimiteThamiPsicologo({ targetId: item.id, limite })
      setSuccess(`Limite diário da Thami de ${item.nome} atualizado para ${limite} mensagens/dia.`)
      setThamiLimitById((prev) => {
        const next = { ...prev }
        delete next[item.id]
        return next
      })
      await loadPainel()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao atualizar limite diário da Thami.')
    } finally {
      setBusyId(null)
    }
  }

  async function handleModerarPaginaPublica(
    item: AdminPsicologoRow,
    operacao: 'bloquear' | 'liberar',
  ) {
    let motivo: string | undefined
    if (operacao === 'bloquear') {
      const resp = window.prompt(
        `Motivo para retirar a página pública de ${item.nome} do ar (opcional):`,
        'Conteúdo fora das diretrizes da plataforma.',
      )
      if (resp === null) return
      motivo = resp.trim() || undefined
    } else {
      const ok = window.confirm(
        `Liberar novamente a página pública de ${item.nome}? Ela continuará desligada até o profissional ligar nas Configurações.`,
      )
      if (!ok) return
    }

    setError(null)
    setSuccess(null)
    setBusyId(item.id)
    try {
      const res = await moderarPaginaPublicaAdmin({
        targetId: item.id,
        operacao,
        motivo,
      })
      setSuccess(res.mensagem)
      await loadPainel()
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Não foi possível atualizar o status da página pública.',
      )
    } finally {
      setBusyId(null)
    }
  }

  async function handleSalvarLimiteThamiPadrao(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const raw = thamiLimitePadraoInput.trim()
    const limite = Number.parseInt(raw, 10)
    if (!Number.isFinite(limite) || limite < 0 || limite > 500 || String(limite) !== raw) {
      setError('Informe um limite diário padrão inteiro entre 0 e 500 mensagens.')
      return
    }
    setError(null)
    setSuccess(null)
    setSavingThamiPadrao(true)
    try {
      const res = await atualizarLimiteThamiPadrao({
        limite,
        aplicar_em_todas_contas: thamiAplicarTodasContas,
      })
      setSuccess(
        thamiAplicarTodasContas
          ? `Limite diário da Thami alterado para ${res.thami_limite_diario_padrao}/dia e aplicado a ${res.contas_atualizadas} conta(s).`
          : `Limite diário padrão da Thami alterado para ${res.thami_limite_diario_padrao}/dia.`,
      )
      setThamiAplicarTodasContas(false)
      await loadPainel()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao salvar limite diário padrão da Thami.')
    } finally {
      setSavingThamiPadrao(false)
    }
  }

  async function handleAbrirHistoricoConta(item: AdminPsicologoRow) {
    setHistoryModalOpen(true)
    setHistoryLoading(true)
    setHistoryAccount(null)
    setHistoryEvents([])
    try {
      const res = await listarHistoricoConta(item.id)
      setHistoryAccount(res.conta)
      setHistoryEvents(res.eventos)
    } catch (err) {
      setHistoryModalOpen(false)
      setError(err instanceof Error ? err.message : 'Erro ao carregar histórico da conta.')
    } finally {
      setHistoryLoading(false)
    }
  }

  async function handleAlterarStatus(item: AdminPsicologoRow, novoStatus: StatusConta) {
    setError(null)
    setSuccess(null)
    setBusyId(item.id)
    try {
      await alterarStatusPsicologo({ targetId: item.id, status_conta: novoStatus })
      setSuccess(
        novoStatus === 'ativo'
          ? `Conta de ${item.nome} aprovada/ativada com sucesso!`
          : `Conta de ${item.nome} suspensa e sessões encerradas.`,
      )
      await loadPainel()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao alterar status da conta.')
    } finally {
      setBusyId(null)
    }
  }

  async function handleRemoverPsicologo(item: AdminPsicologoRow) {
    const ok = window.confirm(
      `ATENÇÃO: Deseja remover permanentemente a conta de "${item.nome}" (${item.email}) e todos os seus dados? Esta ação não pode ser desfeita.`,
    )
    if (!ok) return

    setError(null)
    setSuccess(null)
    setBusyId(item.id)
    try {
      await removerPsicologo(item.id)
      setSuccess(`Conta de ${item.nome} (${item.email}) removida permanentemente.`)
      await loadPainel()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao remover psicólogo.')
    } finally {
      setBusyId(null)
    }
  }

  async function handleConfirmResetPassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!resetTarget) return
    setError(null)
    setSuccess(null)
    setBusyId(resetTarget.id)
    try {
      const res = await resetarSenhaUsuario({
        targetId: resetTarget.id,
        novaSenha: customPassword.trim() || undefined,
      })
      setResetTarget(null)
      setCustomPassword('')
      setCopiedPass(false)
      setGeneratedPasswordModal({
        title: 'Senha resetada com sucesso',
        email: res.email,
        password: res.senhaTemporaria,
      })
      await loadPainel()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao resetar senha.')
    } finally {
      setBusyId(null)
    }
  }

  function openEditModal(item: AdminPsicologoRow) {
    setEditTarget(item)
    setEditNome(item.nome)
    setEditCrp(item.crp ?? '')
    setEditAbordagem(item.abordagem ?? '')
    setEditTelefone(item.telefone ?? '')
    setEditClinica(item.clinica_nome ?? '')
    setEditCidade(item.cidade_uf ?? '')
    setEditObs(item.observacao_admin ?? '')
  }

  async function handleConfirmEditSupport(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!editTarget) return
    setError(null)
    setSuccess(null)
    setBusyId(editTarget.id)
    try {
      await editarPerfilSuporte({
        targetId: editTarget.id,
        nome: editNome.trim(),
        crp: editCrp.trim() || null,
        abordagem: editAbordagem.trim() || null,
        telefone: editTelefone.trim() || null,
        clinica_nome: editClinica.trim() || null,
        cidade_uf: editCidade.trim() || null,
        observacao_admin: editObs.trim() || null,
      })
      setEditTarget(null)
      setSuccess(`Dados de suporte de ${editNome.trim()} atualizados com sucesso!`)
      await loadPainel()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao salvar alterações.')
    } finally {
      setBusyId(null)
    }
  }

  async function handleCreateColaborador(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)
    setSuccess(null)
    setBusyId('create-colab')
    try {
      const res = await criarColaborador({
        nome: colabNome.trim(),
        email: colabEmail.trim().toLowerCase(),
        senha: colabSenha.trim() || undefined,
        permissoes: colabPerms,
        observacao_admin: colabObs.trim() || undefined,
      })
      setColabModalOpen(false)
      setColabNome('')
      setColabEmail('')
      setColabSenha('')
      setColabObs('')
      setCopiedPass(false)
      setGeneratedPasswordModal({
        title: 'Colaborador cadastrado com sucesso',
        email: res.email,
        password: res.senhaInicial,
      })
      await loadPainel()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao cadastrar colaborador.')
    } finally {
      setBusyId(null)
    }
  }

  async function handleToggleColabPermission(
    colab: AdminColaboradorRow,
    key: keyof PermissoesColaborador,
  ) {
    setError(null)
    setBusyId(colab.id)
    const current: PermissoesColaborador = {
      pode_aprovar_psicologos: Boolean(colab.permissoes_colaborador?.pode_aprovar_psicologos),
      pode_resetar_senhas: Boolean(colab.permissoes_colaborador?.pode_resetar_senhas),
      pode_editar_perfil_suporte: Boolean(colab.permissoes_colaborador?.pode_editar_perfil_suporte),
      pode_ver_documentacao: Boolean(colab.permissoes_colaborador?.pode_ver_documentacao),
    }
    try {
      await atualizarColaborador({
        targetId: colab.id,
        permissoes: { ...current, [key]: !current[key] },
      })
      await loadPainel()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao atualizar permissão.')
    } finally {
      setBusyId(null)
    }
  }

  async function handleToggleColabStatus(colab: AdminColaboradorRow) {
    setError(null)
    setSuccess(null)
    setBusyId(colab.id)
    const nextStatus = colab.status_conta === 'ativo' ? 'bloqueado' : 'ativo'
    try {
      await atualizarColaborador({ targetId: colab.id, status_conta: nextStatus })
      setSuccess(
        nextStatus === 'ativo'
          ? `Colaborador ${colab.nome} reativado.`
          : `Colaborador ${colab.nome} suspenso e desconectado.`,
      )
      await loadPainel()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao atualizar colaborador.')
    } finally {
      setBusyId(null)
    }
  }

  async function handleRemoverColaborador(colab: AdminColaboradorRow) {
    const ok = window.confirm(
      `Remover permanentemente o colaborador "${colab.nome}" (${colab.email})?`,
    )
    if (!ok) return
    setError(null)
    setSuccess(null)
    setBusyId(colab.id)
    try {
      await removerColaborador(colab.id)
      setSuccess(`Colaborador ${colab.nome} removido com sucesso.`)
      await loadPainel()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao remover colaborador.')
    } finally {
      setBusyId(null)
    }
  }

  const novosFeedbacksCount = useMemo(
    () => feedbacksUsuarios.filter((f) => f.status === 'nova').length,
    [feedbacksUsuarios],
  )

  const filteredFeedbacks = useMemo(
    () =>
      feedbacksUsuarios.filter((f) => {
        if (feedbackStatusFilter !== 'todas' && f.status !== feedbackStatusFilter) return false
        if (feedbackTipoFilter !== 'todos' && f.tipo !== feedbackTipoFilter) return false
        return true
      }),
    [feedbacksUsuarios, feedbackStatusFilter, feedbackTipoFilter],
  )

  async function handleUpdateFeedbackStatus(
    fb: AdminFeedbackUsuarioRow,
    nextStatus: StatusFeedbackUsuario,
  ) {
    setError(null)
    setSuccess(null)
    setBusyId(fb.id)
    try {
      await atualizarStatusFeedback({ feedbackId: fb.id, status: nextStatus })
      setSuccess(
        nextStatus === 'resolvida'
          ? `Mensagem "${fb.titulo}" marcada como resolvida.`
          : nextStatus === 'lida'
            ? `Mensagem "${fb.titulo}" marcada como lida.`
            : `Mensagem "${fb.titulo}" reaberta como nova.`,
      )
      await loadPainel()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao atualizar status da mensagem.')
    } finally {
      setBusyId(null)
    }
  }

  async function handleCopyPassword(text: string) {
    try {
      await navigator.clipboard.writeText(text)
      setCopiedPass(true)
      window.setTimeout(() => setCopiedPass(false), 2500)
    } catch {
      // ignore clipboard errors
    }
  }

  if (loading && !actor) {
    return (
      <div className="space-y-4 animate-pulse">
        <div className="h-32 rounded-3xl bg-white border border-slate-200" />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-24 rounded-2xl bg-white border border-slate-200" />
          ))}
        </div>
        <div className="h-72 rounded-2xl bg-white border border-slate-200" />
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {/* Banner do Administrador Principal */}
      <Card className="overflow-hidden border-blue-200/80 bg-gradient-to-br from-blue-950 via-blue-900 to-blue-800 text-white">
        <CardContent className="p-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <Badge className="bg-amber-400/20 text-amber-100 ring-amber-300/40">
                {isSuperAdmin ? (
                  <>
                    <Crown className="h-3.5 w-3.5" />
                    Administrador Principal (Exclusivo)
                  </>
                ) : (
                  <>
                    <Shield className="h-3.5 w-3.5" />
                    Colaborador de Suporte (Acesso Restrito)
                  </>
                )}
              </Badge>
              {isSuperAdmin && (
                <>
                  {twoFactorStatus?.twoFactorAtivo ? (
                    <Badge className="bg-emerald-400/20 text-emerald-100 ring-emerald-300/35">
                      <ShieldCheck className="h-3.5 w-3.5" />
                      2FA verificado
                    </Badge>
                  ) : (
                    <Badge className="bg-amber-400/25 text-amber-100 ring-amber-300/40">
                      <AlertTriangle className="h-3.5 w-3.5" />
                      2FA pendente
                    </Badge>
                  )}
                  <Badge className="bg-white/15 text-blue-100 ring-white/25">
                    <Lock className="h-3.5 w-3.5" />
                    Tranca em 5 min
                  </Badge>
                </>
              )}
            </div>
            <h2 className="font-display text-xl sm:text-2xl font-bold">
              Central Administrativa GimPsique
            </h2>
            <p className="text-xs sm:text-sm text-blue-100/90 max-w-2xl">
              {isSuperAdmin
                ? `Logado como ${actor?.nome} (${actor?.email}). Somente sua conta possui privilégios de Super Admin para aprovar ou remover contas, resetar senhas, auditar ações e gerenciar colaboradores.`
                : `Logado como colaborador (${actor?.email}). Suas permissões são limitadas pelo Administrador Principal.`}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => void loadPainel()}
              disabled={loading}
              className="bg-white/15 text-white border border-white/20 hover:bg-white/25"
            >
              <RefreshCw className={cn('h-4 w-4', loading && 'animate-spin')} />
              Atualizar
            </Button>
            {isSuperAdmin && (
              <Button
                size="sm"
                onClick={() => setColabModalOpen(true)}
                className="bg-white text-blue-950 hover:bg-blue-50 font-semibold"
              >
                <UserPlus className="h-4 w-4 text-blue-700" />
                Novo Colaborador
              </Button>
            )}
          </div>
        </CardContent>
      </Card>

      {success && (
        <Alert tone="success" title="Operação concluída">
          {success}
        </Alert>
      )}
      {error && (
        <Alert tone="error" title="Atenção">
          {error}
        </Alert>
      )}
      {isSuperAdmin && (
        <AdminTwoFactorSetupBanner
          email={actor?.email || 'gimeneskevin@gmail.com'}
          status={twoFactorStatus}
          onActivated={async () => {
            await Promise.all([refreshTwoFactorStatus(), refreshProfile()])
            await loadPainel()
          }}
        />
      )}

      {isSuperAdmin && twoFactorStatus?.senhaFracaOuAntiga && (
        <Alert tone="warning" title="Recomendado reforçar a senha do administrador">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <span>
              {twoFactorStatus.senhaAvisoMotivo ||
                'Atualize para uma senha forte com pelo menos 12 caracteres (maiúscula, minúscula, número e símbolo).'}
            </span>
            <Link to="/configuracoes?secao=seguranca" className="shrink-0">
              <Button type="button" size="sm" variant="outline" className="bg-white">
                <KeyRound className="h-3.5 w-3.5" />
                Atualizar senha
              </Button>
            </Link>
          </div>
        </Alert>
      )}

      {isSuperAdmin && emailServiceConfigured === false && (
        <Alert tone="warning" title="Envio automático de códigos por e-mail ainda não ativado">
          O serviço de envio de e-mails (Resend) ainda não está configurado nas variáveis da Vercel.
          Para não travar novos cadastros, novas contas estão entrando normalmente como{' '}
          <strong>e-mail pendente de confirmação</strong> e você pode confirmar qualquer conta
          manualmente abaixo. Assim que o envio estiver configurado e testado, novos cadastros
          passarão a exigir o código de 6 dígitos antes de entrar.
        </Alert>
      )}

      {/* KPIs de Relance (Quem está em teste, pago, vencendo e bloqueado) */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card
          onClick={() => {
            setActiveTab('psicologos')
            setAccessFilter('trial')
          }}
          className="cursor-pointer transition-shadow hover:shadow-sm border-blue-200/80 bg-blue-50/30"
        >
          <CardContent className="p-5 flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-blue-800">
                Em Teste (14 dias)
              </p>
              <p className="mt-1 font-display text-2xl font-bold text-blue-800">
                {counts.emTeste}
              </p>
            </div>
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-blue-100 text-blue-700">
              <Sparkles className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>

        <Card
          onClick={() => {
            setActiveTab('psicologos')
            setAccessFilter('pago')
          }}
          className="cursor-pointer transition-shadow hover:shadow-sm"
        >
          <CardContent className="p-5 flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Pagos / Ativos
              </p>
              <p className="mt-1 font-display text-2xl font-bold text-emerald-700">
                {counts.pagos}
              </p>
            </div>
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-700">
              <UserCheck className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>

        <Card
          onClick={() => {
            setActiveTab('psicologos')
            setAccessFilter('vencendo')
          }}
          className={cn(
            'cursor-pointer transition-shadow hover:shadow-sm',
            counts.vencendo > 0 && 'border-amber-300 bg-amber-50/40',
          )}
        >
          <CardContent className="p-5 flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-amber-800">
                Vencem em Breve
              </p>
              <p className="mt-1 font-display text-2xl font-bold text-amber-700">
                {counts.vencendo}
              </p>
            </div>
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-amber-100 text-amber-700">
              <Clock className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>

        <Card
          onClick={() => {
            setActiveTab('psicologos')
            setAccessFilter('bloqueado')
          }}
          className={cn(
            'cursor-pointer transition-shadow hover:shadow-sm',
            counts.bloqueados > 0 && 'border-rose-200 bg-rose-50/30',
          )}
        >
          <CardContent className="p-5 flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Bloqueados / Vencidos
              </p>
              <p className="mt-1 font-display text-2xl font-bold text-rose-700">
                {counts.bloqueados}
              </p>
            </div>
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-rose-100 text-rose-700">
              <UserX className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Navegação por abas */}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setActiveTab('psicologos')}
          className={cn(
            'inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs sm:text-sm font-semibold transition-all cursor-pointer',
            activeTab === 'psicologos'
              ? 'bg-blue-700 text-white shadow-xs'
              : 'bg-white border border-slate-200 text-slate-600 hover:border-blue-300 hover:text-blue-800',
          )}
        >
          <Users className="h-4 w-4" />
          Psicólogos ({psicologos.length})
        </button>

        {isSuperAdmin && (
          <>
            <button
              type="button"
              onClick={() => setActiveTab('suporte')}
              className={cn(
                'inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs sm:text-sm font-semibold transition-all cursor-pointer',
                activeTab === 'suporte'
                  ? 'bg-blue-700 text-white shadow-xs'
                  : 'bg-white border border-slate-200 text-slate-600 hover:border-blue-300 hover:text-blue-800',
              )}
            >
              <Headphones className="h-4 w-4" />
              Suporte
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('financeiro_saas')}
              className={cn(
                'inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs sm:text-sm font-semibold transition-all cursor-pointer',
                activeTab === 'financeiro_saas'
                  ? 'bg-blue-700 text-white shadow-xs'
                  : 'bg-white border border-slate-200 text-slate-600 hover:border-blue-300 hover:text-blue-800',
              )}
            >
              <Wallet className="h-4 w-4" />
              Financeiro SaaS & Recibos
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('uso_ia')}
              className={cn(
                'inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs sm:text-sm font-semibold transition-all cursor-pointer',
                activeTab === 'uso_ia'
                  ? 'bg-blue-700 text-white shadow-xs'
                  : 'bg-white border border-slate-200 text-slate-600 hover:border-blue-300 hover:text-blue-800',
              )}
            >
              <Sparkles className="h-4 w-4" />
              Assistente IA & Limites
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('feedbacks')}
              className={cn(
                'inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs sm:text-sm font-semibold transition-all cursor-pointer',
                activeTab === 'feedbacks'
                  ? 'bg-blue-700 text-white shadow-xs'
                  : 'bg-white border border-slate-200 text-slate-600 hover:border-blue-300 hover:text-blue-800',
              )}
            >
              <MessageSquarePlus className="h-4 w-4" />
              Sugestões ({feedbacksUsuarios.length})
              {novosFeedbacksCount > 0 && (
                <span
                  className={cn(
                    'rounded-full px-2 py-0.5 text-[10px] font-bold',
                    activeTab === 'feedbacks'
                      ? 'bg-amber-300 text-slate-900'
                      : 'bg-amber-500 text-white',
                  )}
                >
                  {novosFeedbacksCount} {novosFeedbacksCount === 1 ? 'nova' : 'novas'}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('jogos_pedidos')}
              className={cn(
                'inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs sm:text-sm font-semibold transition-all cursor-pointer',
                activeTab === 'jogos_pedidos'
                  ? 'bg-blue-700 text-white shadow-xs'
                  : 'bg-white border border-slate-200 text-slate-600 hover:border-blue-300 hover:text-blue-800',
              )}
            >
              <Puzzle className="h-4 w-4" />
              Pedidos de Jogos ({jogosPedidos.length})
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('mundo_psicologia')}
              className={cn(
                'inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs sm:text-sm font-semibold transition-all cursor-pointer',
                activeTab === 'mundo_psicologia'
                  ? 'bg-blue-700 text-white shadow-xs'
                  : 'bg-white border border-slate-200 text-slate-600 hover:border-blue-300 hover:text-blue-800',
              )}
            >
              <Newspaper className="h-4 w-4" />
              Mundo da Psicologia
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('redundancia')}
              className={cn(
                'inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs sm:text-sm font-semibold transition-all cursor-pointer',
                activeTab === 'redundancia'
                  ? 'bg-blue-700 text-white shadow-xs'
                  : 'bg-white border border-slate-200 text-slate-600 hover:border-blue-300 hover:text-blue-800',
              )}
            >
              <ShieldCheck className="h-4 w-4" />
              Backup e Vigia
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('novidades')}
              className={cn(
                'inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs sm:text-sm font-semibold transition-all cursor-pointer',
                activeTab === 'novidades'
                  ? 'bg-blue-700 text-white shadow-xs'
                  : 'bg-white border border-slate-200 text-slate-600 hover:border-blue-300 hover:text-blue-800',
              )}
            >
              <Sparkles className="h-4 w-4" />
              Novidades / Versão
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('seedmkt')}
              className={cn(
                'inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs sm:text-sm font-semibold transition-all cursor-pointer',
                activeTab === 'seedmkt'
                  ? 'bg-emerald-700 text-white shadow-xs'
                  : 'bg-white border border-slate-200 text-slate-600 hover:border-emerald-300 hover:text-emerald-800',
              )}
            >
              <Sprout className="h-4 w-4" />
              SeedMKT ({seedMktInteresses.length})
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('vitrine_digital')}
              className={cn(
                'inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs sm:text-sm font-semibold transition-all cursor-pointer',
                activeTab === 'vitrine_digital'
                  ? 'bg-blue-700 text-white shadow-xs'
                  : 'bg-white border border-slate-200 text-slate-600 hover:border-blue-300 hover:text-blue-800',
              )}
            >
              <Globe className="h-4 w-4" />
              Vitrine Digital ({vitrineDigitalInteresses.length})
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('colaboradores')}
              className={cn(
                'inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs sm:text-sm font-semibold transition-all cursor-pointer',
                activeTab === 'colaboradores'
                  ? 'bg-blue-700 text-white shadow-xs'
                  : 'bg-white border border-slate-200 text-slate-600 hover:border-blue-300 hover:text-blue-800',
              )}
            >
              <Shield className="h-4 w-4" />
              Colaboradores ({colaboradores.length})
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('acessos_admin')}
              className={cn(
                'inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs sm:text-sm font-semibold transition-all cursor-pointer',
                activeTab === 'acessos_admin'
                  ? 'bg-blue-700 text-white shadow-xs'
                  : 'bg-white border border-slate-200 text-slate-600 hover:border-blue-300 hover:text-blue-800',
              )}
            >
              <ShieldCheck className="h-4 w-4" />
              Acessos Admin ({adminLoginLogs.length})
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('auditoria')}
              className={cn(
                'inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs sm:text-sm font-semibold transition-all cursor-pointer',
                activeTab === 'auditoria'
                  ? 'bg-blue-700 text-white shadow-xs'
                  : 'bg-white border border-slate-200 text-slate-600 hover:border-blue-300 hover:text-blue-800',
              )}
            >
              <History className="h-4 w-4" />
              Auditoria ({auditLogs.length})
            </button>
          </>
        )}
      </div>

      {/* ABA EXCLUSIVA SUPER ADMIN: FINANCEIRO SAAS & RECIBOS */}
      {activeTab === 'financeiro_saas' && isSuperAdmin && (
        <FinanceiroSaasSection
          psicologos={psicologos}
          cobrancas={cobrancasAssinatura}
          onUpdated={loadPainel}
        />
      )}

      {/* ABA SUPORTE (somente psicólogos que adicionaram ADM001 como colaborador) */}
      {activeTab === 'suporte' && isSuperAdmin && <SuporteAdminSection />}

      {/* ABA 1: PSICÓLOGOS */}
      {activeTab === 'psicologos' && (
        <Card>
          <CardHeader className="border-b border-slate-100 pb-4 space-y-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <CardTitle className="text-base sm:text-lg">Gestão de Psicólogos</CardTitle>
                <CardDescription>
                  Aprove novos cadastros, suspenda acessos, resete senhas ou ajude com dados
                  cadastrais (mantendo sigilo clínico CFP).
                </CardDescription>
              </div>
              <div className="relative w-full sm:w-80">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <Input
                  placeholder="Buscar por clínica, psicólogo, e-mail ou CRP..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="pl-9 h-9 text-xs"
                />
              </div>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  { id: 'todos', label: `Todos (${psicologos.length})` },
                  { id: 'trial', label: `Em teste (${counts.emTeste})` },
                  { id: 'pago', label: `Pagos (${counts.pagos})` },
                  { id: 'vencendo', label: `Vencem em breve (${counts.vencendo})` },
                  { id: 'bloqueado', label: `Bloqueados / Vencidos (${counts.bloqueados})` },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setAccessFilter(f.id)}
                  className={cn(
                    'rounded-full px-3 py-1 text-xs font-semibold transition-colors cursor-pointer',
                    accessFilter === f.id
                      ? 'bg-blue-700 text-white'
                      : 'bg-slate-100 text-slate-600 hover:bg-blue-50 hover:text-blue-800',
                  )}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </CardHeader>

          <CardContent className="pt-5 space-y-5">
            {isSuperAdmin && filteredClinicas.length > 0 && (
              <div className="space-y-3">
                <p className="text-xs font-bold uppercase tracking-wider text-blue-800">
                  Clínicas e afiliados ({filteredClinicas.length})
                </p>
                {filteredClinicas.map((cl) => {
                  const ownerRow = psicologoById.get(cl.dono_psicologo_id)
                  if (!ownerRow) return null
                  const q = search.trim().toLowerCase()
                  const autoExpandBySearch =
                    q.length > 0 &&
                    cl.afiliados.some(
                      (af) =>
                        af.nome.toLowerCase().includes(q) || af.email.toLowerCase().includes(q),
                    )
                  return (
                    <ClinicaAdminCard
                      key={cl.id}
                      clinica={cl}
                      ownerRow={ownerRow}
                      expanded={Boolean(expandedClinicaIds[cl.id]) || autoExpandBySearch}
                      onToggleExpand={() => toggleClinicaExpanded(cl.id)}
                      onUpdated={loadPainel}
                      onSuccessMessage={(msg) => {
                        setError(null)
                        setSuccess(msg)
                      }}
                      onErrorMessage={(msg) => {
                        setSuccess(null)
                        setError(msg)
                      }}
                    />
                  )
                })}
              </div>
            )}

            {filteredClinicas.length === 0 && filteredPsicologos.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50/70 py-10 text-center text-sm text-slate-500">
                Nenhuma clínica ou psicólogo encontrado neste filtro.
              </div>
            ) : filteredPsicologos.length > 0 ? (
              <div className="space-y-3">
                {isSuperAdmin && filteredClinicas.length > 0 && (
                  <p className="text-xs font-bold uppercase tracking-wider text-slate-500 pt-2">
                    Psicólogos individuais ({filteredPsicologos.length})
                  </p>
                )}
                {filteredPsicologos.map(({ item, access }) => {
                  const st = statusLabels[item.status_conta]
                  const isBusy = busyId === item.id
                  const releaseDaysValue = releaseDaysById[item.id] ?? '30'
                  const discountInputValue =
                    discountPctById[item.id] ??
                    (access.discountPercent > 0 ? String(access.discountPercent) : '')
                  const previewDiscountPct = Number.parseFloat(
                    discountInputValue.replace(',', '.'),
                  )
                  const previewDiscountPrice =
                    Number.isFinite(previewDiscountPct) &&
                    previewDiscountPct > 0 &&
                    previewDiscountPct < 100
                      ? Math.max(
                          5,
                          Math.round(access.basePrice * (1 - previewDiscountPct / 100) * 100) /
                            100,
                        )
                      : null

                  const isExpanded = Boolean(expandedPsicologoIds[item.id])
                  const seloAcesso: {
                    label: string
                    tone: 'emerald' | 'blue' | 'amber' | 'rose' | 'slate'
                  } = !isSuperAdmin
                    ? { label: st.label, tone: st.tone }
                    : access.state === 'active_paid'
                      ? { label: 'Pago', tone: 'emerald' }
                      : access.state === 'active_trial'
                        ? { label: 'Em teste', tone: 'blue' }
                        : access.state === 'grace_period'
                          ? { label: 'Tolerância', tone: 'amber' }
                          : access.state === 'blocked_manual'
                            ? { label: 'Bloqueado', tone: 'rose' }
                            : { label: 'Vencido', tone: 'rose' }
                  const vencimentoTexto = !isSuperAdmin
                    ? null
                    : access.state === 'active_paid' && access.paidUntil
                      ? `Assinatura até ${formatShortDatePtBr(access.paidUntil)}`
                      : access.state === 'active_paid'
                        ? 'Ativo (isento)'
                        : access.state === 'active_trial' && access.trialEndsAt
                          ? `Teste até ${formatShortDatePtBr(access.trialEndsAt)} (${access.daysRemaining}d)`
                          : access.state === 'grace_period' && access.graceUntil
                            ? `Tolerância até ${formatShortDatePtBr(access.graceUntil)} (${access.graceDaysRemaining}d)`
                            : access.state === 'blocked_manual'
                              ? 'Bloqueado manualmente'
                              : access.wasEverPaid
                                ? 'Assinatura vencida'
                                : 'Teste vencido'

                  return (
                    <div
                      key={item.id}
                      className={cn(
                        'rounded-2xl border transition-colors',
                        access.state === 'blocked_manual' || access.state === 'expired_blocked'
                          ? 'border-rose-200 bg-rose-50/20'
                          : access.state === 'grace_period'
                            ? 'border-amber-200 bg-amber-50/30'
                            : 'border-slate-200/80 bg-white',
                      )}
                    >
                      <button
                        type="button"
                        onClick={() => togglePsicologoExpanded(item.id)}
                        aria-expanded={isExpanded}
                        aria-controls={`admin-psi-${item.id}`}
                        className="flex w-full items-start justify-between gap-3 rounded-2xl p-4 text-left cursor-pointer hover:bg-slate-50/60 transition-colors"
                      >
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-display text-sm sm:text-base font-bold text-slate-900 break-words">
                              {item.nome}
                            </span>
                            {item.codigo_id && (
                              <span className="rounded bg-blue-50 px-1.5 py-0.5 font-mono text-[11px] font-bold text-blue-800">
                                {item.codigo_id}
                              </span>
                            )}
                            <Badge tone={seloAcesso.tone}>{seloAcesso.label}</Badge>
                            {isSuperAdmin && access.expiringSoon && (
                              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-700">
                                <AlertTriangle className="h-3 w-3" />
                                Vence em breve
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-slate-600 break-all">
                            {item.email}
                            {vencimentoTexto && (
                              <span className="text-slate-500"> • {vencimentoTexto}</span>
                            )}
                          </p>
                        </div>
                        <span className="mt-0.5 inline-flex shrink-0 items-center gap-1 text-[11px] font-semibold text-slate-500">
                          <span className="hidden sm:inline">{isExpanded ? 'Fechar' : 'Detalhes'}</span>
                          <ChevronDown
                            className={cn(
                              'h-5 w-5 transition-transform duration-200',
                              isExpanded && 'rotate-180',
                            )}
                          />
                        </span>
                      </button>

                      {isExpanded && (
                      <div
                        id={`admin-psi-${item.id}`}
                        className="space-y-3 border-t border-slate-100 px-4 pb-4 pt-3"
                      >
                      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                        <div className="space-y-1.5 min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            {isSuperAdmin && vencimentoTexto && (
                              <Badge tone={seloAcesso.tone}>{vencimentoTexto}</Badge>
                            )}

                            {item.crp && <Badge tone="slate">CRP {item.crp}</Badge>}

                            {item.email_confirmado === false ? (
                              <Badge tone="amber">
                                <MailWarning className="h-3 w-3" />
                                E-mail pendente
                                {isSuperAdmin && item.email_confirmacao_envio_status === 'nao_configurado'
                                  ? ' (envio não configurado)'
                                  : isSuperAdmin && item.email_confirmacao_envio_status === 'falha_envio'
                                    ? ' (falha no envio)'
                                    : isSuperAdmin && item.email_confirmacao_envio_status === 'enviado'
                                      ? ' (código enviado)'
                                      : ''}
                              </Badge>
                            ) : (
                              <Badge tone="emerald">
                                <MailCheck className="h-3 w-3" />
                                E-mail confirmado
                                {item.email_confirmado_em
                                  ? ` (${formatShortDatePtBr(item.email_confirmado_em)})`
                                  : ''}
                                {isSuperAdmin && item.email_confirmacao_envio_status === 'confirmado_manual'
                                  ? ' • manual'
                                  : ''}
                              </Badge>
                            )}

                            {isSuperAdmin && access.discountPercent > 0 && (
                              <Badge tone="emerald">
                                <Percent className="h-3 w-3" />
                                Desconto ativo: {access.discountPercent}% ({formatCurrency(access.finalPrice)})
                              </Badge>
                            )}

                            {isSuperAdmin && (
                              <Badge
                                tone={
                                  (item.ia_uso_mes_atual ?? 0) >=
                                  (item.ia_limite_mensal ?? iaLimitePadrao)
                                    ? 'amber'
                                    : 'blue'
                                }
                              >
                                <Sparkles className="h-3 w-3" />
                                IA no mês: {item.ia_uso_mes_atual ?? 0}/
                                {item.ia_limite_mensal ?? iaLimitePadrao}
                              </Badge>
                            )}
                          </div>

                          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-500">
                            <span>Cadastro: {formatShortDatePtBr(item.created_at)}</span>
                            <span className="inline-flex items-center gap-1">
                              <FileCheck2 className="h-3 w-3 text-slate-400" />
                              {item.termos_aceitos_em
                                ? `Termos v.${item.termos_versao || '2026-12-14'} aceitos em ${formatShortDatePtBr(item.termos_aceitos_em)} às ${formatTimePtBr(item.termos_aceitos_em)}`
                                : `Termos v.${item.termos_versao || '2026-12-14'} pendente de aceite (conta anterior)`}
                              {isSuperAdmin &&
                                item.termos_aceitos_em &&
                                (item.termos_aceitos_ip || item.termos_aceitos_navegador) && (
                                  <span className="text-slate-400">
                                    {' '}
                                    • {[item.termos_aceitos_ip, item.termos_aceitos_navegador].filter(Boolean).join(' · ')}
                                  </span>
                                )}
                            </span>
                            {item.abordagem && <span>• {item.abordagem}</span>}
                            <span>
                              • {item.total_pacientes} paciente(s) • {item.total_sessoes} sessão(ões)
                            </span>
                            {isSuperAdmin && access.expiringSoon && (
                              <span className="inline-flex items-center gap-1 font-semibold text-amber-700">
                                <AlertTriangle className="h-3 w-3" />
                                Vence em breve
                              </span>
                            )}
                          </div>
                          {item.observacao_admin && (
                            <p className="mt-1 rounded-lg bg-slate-100/80 px-2.5 py-1 text-[11px] text-slate-600">
                              <strong>Obs. admin:</strong> {item.observacao_admin}
                            </p>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          {actor?.permissoes.pode_aprovar_psicologos &&
                            item.email_confirmado === false && (
                              <Button
                                size="sm"
                                disabled={isBusy}
                                onClick={() => void handleConfirmarEmailManual(item)}
                                className="bg-emerald-600 hover:bg-emerald-700 text-white"
                              >
                                {isBusy ? (
                                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                ) : (
                                  <MailCheck className="h-3.5 w-3.5" />
                                )}
                                Confirmar e-mail
                              </Button>
                            )}

                          {isSuperAdmin && (
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={isBusy}
                              onClick={() => void handleAbrirHistoricoConta(item)}
                            >
                              <History className="h-3.5 w-3.5" />
                              Histórico
                            </Button>
                          )}

                          {actor?.permissoes.pode_aprovar_psicologos && (
                            <>
                              {item.status_conta === 'bloqueado' ? (
                                <Button
                                  size="sm"
                                  disabled={isBusy}
                                  onClick={() => void handleAlterarStatus(item, 'ativo')}
                                  className="bg-emerald-600 hover:bg-emerald-700 text-white"
                                >
                                  {isBusy ? (
                                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                  ) : (
                                    <CheckCircle2 className="h-3.5 w-3.5" />
                                  )}
                                  Desbloquear
                                </Button>
                              ) : (
                                <Button
                                  size="sm"
                                  variant="outline"
                                  disabled={isBusy}
                                  onClick={() => void handleAlterarStatus(item, 'bloqueado')}
                                  className="border-rose-200 text-rose-700 hover:bg-rose-50"
                                >
                                  <UserX className="h-3.5 w-3.5" />
                                  Bloquear acesso
                                </Button>
                              )}
                            </>
                          )}

                          {actor?.permissoes.pode_resetar_senhas && (
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={isBusy}
                              onClick={() => void handleEnviarLinkRedefinirSenha(item)}
                            >
                              <KeyRound className="h-3.5 w-3.5" />
                              Enviar link pra redefinir a senha
                            </Button>
                          )}

                          {actor?.permissoes.pode_editar_perfil_suporte && (
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={isBusy}
                              onClick={() => openEditModal(item)}
                            >
                              <Edit3 className="h-3.5 w-3.5" />
                              Ajudar / Editar
                            </Button>
                          )}

                          {isSuperAdmin && (
                            <Button
                              size="sm"
                              variant="ghost"
                              disabled={isBusy}
                              onClick={() => void handleRemoverPsicologo(item)}
                              className="text-rose-600 hover:bg-rose-50 hover:text-rose-700"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              Remover
                            </Button>
                          )}
                        </div>
                      </div>

                      {/* Moderação da página pública do psicólogo */}
                      {isSuperAdmin &&
                        (item.pagina_publica_ativa ||
                          item.pagina_publica_bloqueada_admin ||
                          item.pagina_publica_slug) && (
                          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200/80 bg-slate-50/70 px-3.5 py-2.5">
                            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-700">
                              <Globe className="h-3.5 w-3.5 text-blue-700 shrink-0" />
                              <span className="font-semibold">Página pública:</span>
                              {item.pagina_publica_bloqueada_admin ? (
                                <Badge tone="rose">Retirada do ar pelo admin</Badge>
                              ) : item.pagina_publica_ativa && item.pagina_publica_slug ? (
                                <>
                                  <Badge tone="emerald">No ar</Badge>
                                  <a
                                    href={`/${encodeURIComponent(item.pagina_publica_slug)}`}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="font-medium text-blue-700 underline hover:text-blue-900"
                                  >
                                    gimpsique.com.br/{item.pagina_publica_slug}
                                  </a>
                                </>
                              ) : (
                                <Badge tone="slate">
                                  Desligada
                                  {item.pagina_publica_slug ? ` (/${item.pagina_publica_slug})` : ''}
                                </Badge>
                              )}
                              {item.pagina_publica_bloqueada_admin &&
                                item.pagina_publica_bloqueio_motivo && (
                                  <span className="text-[11px] text-rose-700">
                                    Motivo: {item.pagina_publica_bloqueio_motivo}
                                  </span>
                                )}
                            </div>

                            <div className="flex items-center gap-2">
                              {item.pagina_publica_bloqueada_admin ? (
                                <Button
                                  size="sm"
                                  variant="outline"
                                  disabled={isBusy}
                                  onClick={() => void handleModerarPaginaPublica(item, 'liberar')}
                                  className="h-8 text-xs border-emerald-200 text-emerald-800 hover:bg-emerald-50"
                                >
                                  Liberar página pública
                                </Button>
                              ) : (
                                <Button
                                  size="sm"
                                  variant="outline"
                                  disabled={isBusy}
                                  onClick={() => void handleModerarPaginaPublica(item, 'bloquear')}
                                  className="h-8 text-xs border-rose-200 text-rose-700 hover:bg-rose-50"
                                >
                                  <ShieldAlert className="h-3.5 w-3.5" />
                                  Tirar página do ar
                                </Button>
                              )}
                            </div>
                          </div>
                        )}

                      {/* Controles exclusivos do dono: Liberar +X dias e Desconto na próxima fatura */}
                      {isSuperAdmin && (
                        <div className="flex flex-col gap-3 border-t border-slate-100 pt-3 xl:flex-row xl:items-center xl:justify-between">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-xs font-semibold text-slate-700">
                              Liberar acesso manual:
                            </span>
                            <Input
                              type="number"
                              min={1}
                              max={3650}
                              value={releaseDaysValue}
                              onChange={(e) =>
                                setReleaseDaysById((prev) => ({
                                  ...prev,
                                  [item.id]: e.target.value,
                                }))
                              }
                              aria-label={`Quantidade de dias para liberar acesso de ${item.nome}`}
                              className="h-8 w-20 text-xs"
                              disabled={isBusy}
                            />
                            <span className="text-xs text-slate-500">dias</span>
                            <Button
                              size="sm"
                              disabled={isBusy}
                              onClick={() => void handleLiberarDias(item)}
                              className="h-8 px-3 text-xs bg-emerald-600 hover:bg-emerald-700 text-white"
                            >
                              {isBusy ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                <CalendarPlus className="h-3.5 w-3.5" />
                              )}
                              Liberar acesso
                            </Button>
                          </div>

                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-xs font-semibold text-slate-700">
                              Desconto próxima fatura:
                            </span>
                            <Input
                              type="number"
                              min={0}
                              max={99}
                              step="1"
                              placeholder="Ex.: 20"
                              value={discountInputValue}
                              onChange={(e) =>
                                setDiscountPctById((prev) => ({
                                  ...prev,
                                  [item.id]: e.target.value,
                                }))
                              }
                              aria-label={`Desconto percentual para próxima fatura de ${item.nome}`}
                              className="h-8 w-20 text-xs"
                              disabled={isBusy}
                            />
                            <span className="text-xs text-slate-500">
                              %{previewDiscountPrice !== null ? ` (${formatCurrency(previewDiscountPrice)})` : ''}
                            </span>
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={isBusy}
                              onClick={() => void handleDefinirDesconto(item)}
                              className="h-8 px-3 text-xs border-blue-200 text-blue-800 hover:bg-blue-50"
                            >
                              <Percent className="h-3 w-3" />
                              Aplicar desconto
                            </Button>
                            {access.discountPercent > 0 && (
                              <Button
                                size="sm"
                                variant="ghost"
                                disabled={isBusy}
                                onClick={() => void handleDefinirDesconto(item, 0)}
                                className="h-8 px-2 text-xs text-slate-500 hover:text-rose-700"
                              >
                                Remover
                              </Button>
                            )}
                          </div>

                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-xs font-semibold text-slate-700">
                              Limite IA/mês:
                            </span>
                            <Input
                              type="number"
                              min={0}
                              max={10000}
                              step="1"
                              value={
                                iaLimitById[item.id] ??
                                String(item.ia_limite_mensal ?? iaLimitePadrao)
                              }
                              onChange={(e) =>
                                setIaLimitById((prev) => ({
                                  ...prev,
                                  [item.id]: e.target.value,
                                }))
                              }
                              aria-label={`Limite mensal de gerações de IA para ${item.nome}`}
                              className="h-8 w-20 text-xs"
                              disabled={isBusy}
                            />
                              <Button
                                size="sm"
                                variant="outline"
                                disabled={isBusy}
                                onClick={() => void handleSalvarLimiteIaConta(item)}
                                className="h-8 px-3 text-xs border-blue-200 text-blue-800 hover:bg-blue-50"
                              >
                                <Sparkles className="h-3 w-3" />
                                Salvar limite IA
                              </Button>

                              <span className="ml-2 text-xs font-semibold text-slate-700">
                                Thami/dia:
                              </span>
                              <Input
                                type="number"
                                min={0}
                                max={500}
                                step="1"
                                value={
                                  thamiLimitById[item.id] ??
                                  String(item.thami_limite_diario ?? thamiLimiteDiarioPadrao)
                                }
                                onChange={(e) =>
                                  setThamiLimitById((prev) => ({
                                    ...prev,
                                    [item.id]: e.target.value,
                                  }))
                                }
                                aria-label={`Limite diário da Thami para ${item.nome}`}
                                className="h-8 w-20 text-xs"
                                disabled={isBusy}
                              />
                              <Button
                                size="sm"
                                variant="outline"
                                disabled={isBusy}
                                onClick={() => void handleSalvarLimiteThamiConta(item)}
                                className="h-8 px-3 text-xs border-blue-200 text-blue-800 hover:bg-blue-50"
                              >
                                Salvar Thami
                              </Button>
                            </div>
                        </div>
                      )}
                      </div>
                      )}
                    </div>
                  )
                })}
              </div>
            ) : null}
          </CardContent>
        </Card>
      )}

      {/* ABA EXCLUSIVA SUPER ADMIN: ASSISTENTE IA & LIMITES */}
      {activeTab === 'uso_ia' && isSuperAdmin && (() => {
        const mesesMap = new Map<
          string,
          { ano: number; mes: number; totalGeracoes: number; contasAtivas: number }
        >()
        for (const row of iaHistoricoMensal) {
          const key = `${row.ano}-${String(row.mes).padStart(2, '0')}`
          const cur = mesesMap.get(key) ?? {
            ano: row.ano,
            mes: row.mes,
            totalGeracoes: 0,
            contasAtivas: 0,
          }
          cur.totalGeracoes += Number(row.geracoes_usadas || 0)
          if (Number(row.geracoes_usadas || 0) > 0) cur.contasAtivas += 1
          mesesMap.set(key, cur)
        }
        const mesesOrdenados = [...mesesMap.entries()].sort((a, b) => b[0].localeCompare(a[0]))
        const totalGeracoesMesAtual = psicologos.reduce(
          (acc, p) => acc + Number(p.ia_uso_mes_atual ?? 0),
          0,
        )
        const totalGeracoesHistorico = iaHistoricoMensal.reduce(
          (acc, row) => acc + Number(row.geracoes_usadas ?? 0),
          0,
        )
        const historicoFiltrado =
          iaMesFilter === 'todos'
            ? iaHistoricoMensal
            : iaHistoricoMensal.filter(
                (row) => `${row.ano}-${String(row.mes).padStart(2, '0')}` === iaMesFilter,
              )

        const totalThamiMesAtual = psicologos.reduce(
          (acc, p) => acc + Number(p.thami_uso_mes_atual ?? 0),
          0,
        )
        const totalThamiHistorico = thamiHistoricoMensal.reduce(
          (acc, row) => acc + Number(row.mensagens_usadas ?? 0),
          0,
        )

        return (
          <div className="space-y-6">
            {/* Limite diário global da Thami (suporte e ações) */}
            <Card>
              <CardHeader className="border-b border-slate-100 pb-4">
                <CardTitle className="flex items-center gap-2 text-base sm:text-lg">
                  <MessageSquarePlus className="h-5 w-5 text-blue-700" />
                  Limite Diário da Thami (Suporte & Ações)
                </CardTitle>
                <CardDescription>
                  Ajuste quantas mensagens por dia cada psicólogo pode enviar para a Thami (zera
                  todo dia automaticamente). Você também pode personalizar por conta na aba
                  Psicólogos.
                </CardDescription>
              </CardHeader>
              <CardContent className="pt-5 space-y-5">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                  <div className="rounded-2xl border border-blue-100 bg-blue-50/40 p-4">
                    <p className="text-xs font-semibold uppercase tracking-wide text-blue-800">
                      Limite diário padrão
                    </p>
                    <p className="mt-1 font-display text-2xl font-bold text-blue-950">
                      {thamiLimiteDiarioPadrao}{' '}
                      <span className="text-sm font-medium text-blue-700">msgs/dia</span>
                    </p>
                  </div>
                  <div className="rounded-2xl border border-slate-200/80 bg-white p-4">
                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                      Thami neste mês
                    </p>
                    <p className="mt-1 font-display text-2xl font-bold text-slate-900">
                      {totalThamiMesAtual}{' '}
                      <span className="text-sm font-medium text-slate-500">mensagens</span>
                    </p>
                  </div>
                  <div className="rounded-2xl border border-slate-200/80 bg-white p-4">
                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                      Total acumulado Thami
                    </p>
                    <p className="mt-1 font-display text-2xl font-bold text-emerald-700">
                      {totalThamiHistorico}{' '}
                      <span className="text-sm font-medium text-slate-500">mensagens</span>
                    </p>
                  </div>
                </div>

                <form
                  onSubmit={(e) => void handleSalvarLimiteThamiPadrao(e)}
                  className="rounded-2xl border border-slate-200/80 bg-slate-50/60 p-4 space-y-3"
                >
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
                    <div className="w-full sm:w-56">
                      <Label htmlFor="admin-thami-limite-padrao">
                        Limite padrão da Thami (msgs/dia)
                      </Label>
                      <Input
                        id="admin-thami-limite-padrao"
                        type="number"
                        min={0}
                        max={500}
                        step="1"
                        value={thamiLimitePadraoInput}
                        onChange={(e) => setThamiLimitePadraoInput(e.target.value)}
                        disabled={savingThamiPadrao}
                      />
                    </div>
                    <Button type="submit" disabled={savingThamiPadrao}>
                      {savingThamiPadrao ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Check className="h-4 w-4" />
                      )}
                      Salvar limite Thami
                    </Button>
                  </div>
                  <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={thamiAplicarTodasContas}
                      onChange={(e) => setThamiAplicarTodasContas(e.target.checked)}
                      disabled={savingThamiPadrao}
                      className="h-4 w-4 rounded border-slate-300 text-blue-700 focus:ring-blue-600"
                    />
                    <span>
                      Aplicar este limite diário da Thami a todas as contas de psicólogos
                    </span>
                  </label>
                </form>

                {/* Contador consolidado do mês: Thami + Documentos por psicólogo */}
                <div className="overflow-x-auto rounded-2xl border border-slate-200/80">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                      <tr>
                        <th className="px-4 py-3">Psicólogo</th>
                        <th className="px-4 py-3">Thami hoje</th>
                        <th className="px-4 py-3">Thami no mês</th>
                        <th className="px-4 py-3">Documentos IA no mês</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 bg-white">
                      {psicologos.map((p) => {
                        const thamiLim = p.thami_limite_diario ?? thamiLimiteDiarioPadrao
                        const docLim = p.ia_limite_mensal ?? iaLimitePadrao
                        return (
                          <tr key={p.id} className="hover:bg-blue-50/30">
                            <td className="px-4 py-3">
                              <p className="font-semibold text-slate-900">{p.nome}</p>
                              <p className="text-[11px] text-slate-500">{p.email}</p>
                            </td>
                            <td className="px-4 py-3 whitespace-nowrap text-slate-700">
                              <strong>{p.thami_uso_hoje ?? 0}</strong> / {thamiLim} dia
                            </td>
                            <td className="px-4 py-3 whitespace-nowrap">
                              <Badge tone={(p.thami_uso_mes_atual ?? 0) > 0 ? 'blue' : 'slate'}>
                                {p.thami_uso_mes_atual ?? 0} msgs
                              </Badge>
                            </td>
                            <td className="px-4 py-3 whitespace-nowrap text-slate-700">
                              <strong>{p.ia_uso_mes_atual ?? 0}</strong> / {docLim} mês
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
              </CardContent>
            </Card>

            {/* Configuração global do limite padrão de documentos com IA */}
            <Card>
              <CardHeader className="border-b border-slate-100 pb-4">
                <CardTitle className="flex items-center gap-2 text-base sm:text-lg">
                  <Sparkles className="h-5 w-5 text-blue-700" />
                  Limite Mensal do Assistente Clínico com IA
                </CardTitle>
                <CardDescription>
                  Defina o limite padrão de gerações por mês (renova automaticamente no dia 1º de
                  cada mês). Você também pode personalizar o limite individual de cada psicólogo na
                  aba Psicólogos.
                </CardDescription>
              </CardHeader>
              <CardContent className="pt-5 space-y-5">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                  <div className="rounded-2xl border border-blue-100 bg-blue-50/40 p-4">
                    <p className="text-xs font-semibold uppercase tracking-wide text-blue-800">
                      Limite padrão atual
                    </p>
                    <p className="mt-1 font-display text-2xl font-bold text-blue-950">
                      {iaLimitePadrao} <span className="text-sm font-medium text-blue-700">gerações/mês</span>
                    </p>
                  </div>
                  <div className="rounded-2xl border border-slate-200/80 bg-white p-4">
                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                      Total usado neste mês
                    </p>
                    <p className="mt-1 font-display text-2xl font-bold text-slate-900">
                      {totalGeracoesMesAtual} <span className="text-sm font-medium text-slate-500">gerações</span>
                    </p>
                  </div>
                  <div className="rounded-2xl border border-slate-200/80 bg-white p-4">
                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                      Total acumulado registrado
                    </p>
                    <p className="mt-1 font-display text-2xl font-bold text-emerald-700">
                      {totalGeracoesHistorico} <span className="text-sm font-medium text-slate-500">gerações</span>
                    </p>
                  </div>
                </div>

                <form
                  onSubmit={(e) => void handleSalvarLimiteIaPadrao(e)}
                  className="rounded-2xl border border-slate-200/80 bg-slate-50/60 p-4 space-y-3"
                >
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
                    <div className="w-full sm:w-56">
                      <Label htmlFor="admin-ia-limite-padrao">
                        Limite padrão para novas contas (gerações/mês)
                      </Label>
                      <Input
                        id="admin-ia-limite-padrao"
                        type="number"
                        min={0}
                        max={10000}
                        step="1"
                        value={iaLimitePadraoInput}
                        onChange={(e) => setIaLimitePadraoInput(e.target.value)}
                        disabled={savingIaPadrao}
                      />
                    </div>
                    <Button type="submit" disabled={savingIaPadrao}>
                      {savingIaPadrao ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Check className="h-4 w-4" />
                      )}
                      Salvar limite padrão
                    </Button>
                  </div>
                  <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={iaAplicarTodasContas}
                      onChange={(e) => setIaAplicarTodasContas(e.target.checked)}
                      disabled={savingIaPadrao}
                      className="h-4 w-4 rounded border-slate-300 text-blue-700 focus:ring-blue-600"
                    />
                    <span>
                      Aplicar este novo limite também a todas as contas de psicólogos já cadastradas
                    </span>
                  </label>
                </form>
              </CardContent>
            </Card>

            {/* Resumo mensal consolidado */}
            <Card>
              <CardHeader className="border-b border-slate-100 pb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <CardTitle className="text-base sm:text-lg">
                    Histórico Mensal de Uso da IA (Controle de Custo)
                  </CardTitle>
                  <CardDescription>
                    Gerações concluídas com sucesso por mês e por conta. Falhas da API ou tempo
                    esgotado não entram na contagem.
                  </CardDescription>
                </div>
                {mesesOrdenados.length > 0 && (
                  <div className="w-full sm:w-52">
                    <Select
                      aria-label="Filtrar histórico de IA por mês"
                      value={iaMesFilter}
                      onChange={(e) => setIaMesFilter(e.target.value)}
                      className="h-9 text-xs"
                    >
                      <option value="todos">Todos os meses ({iaHistoricoMensal.length})</option>
                      {mesesOrdenados.map(([key, info]) => (
                        <option key={key} value={key}>
                          {String(info.mes).padStart(2, '0')}/{info.ano}: {info.totalGeracoes}{' '}
                          geração(ões)
                        </option>
                      ))}
                    </Select>
                  </div>
                )}
              </CardHeader>

              <CardContent className="pt-5 space-y-5">
                {mesesOrdenados.length > 0 && (
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                    {mesesOrdenados.slice(0, 8).map(([key, info]) => (
                      <button
                        key={key}
                        type="button"
                        onClick={() => setIaMesFilter(iaMesFilter === key ? 'todos' : key)}
                        className={cn(
                          'rounded-2xl border p-3.5 text-left transition-all cursor-pointer',
                          iaMesFilter === key
                            ? 'border-blue-600 bg-blue-50/70 shadow-xs'
                            : 'border-slate-200/80 bg-white hover:border-blue-300',
                        )}
                      >
                        <p className="text-xs font-semibold text-slate-500">
                          {String(info.mes).padStart(2, '0')}/{info.ano}
                        </p>
                        <p className="mt-1 font-display text-xl font-bold text-slate-900">
                          {info.totalGeracoes}{' '}
                          <span className="text-xs font-medium text-slate-500">gerações</span>
                        </p>
                        <p className="mt-0.5 text-[11px] text-slate-500">
                          {info.contasAtivas} conta(s) utilizaram IA
                        </p>
                      </button>
                    ))}
                  </div>
                )}

                {historicoFiltrado.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50/70 py-10 text-center text-sm text-slate-500">
                    Nenhuma geração de IA registrada neste período ainda.
                  </div>
                ) : (
                  <div className="overflow-x-auto rounded-2xl border border-slate-200/80">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                        <tr>
                          <th className="px-4 py-3">Mês/Ano</th>
                          <th className="px-4 py-3">Psicólogo</th>
                          <th className="px-4 py-3">Gerações no mês</th>
                          <th className="px-4 py-3">Limite atual</th>
                          <th className="px-4 py-3">Última geração</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 bg-white">
                        {historicoFiltrado.map((row) => {
                          const lim = row.ia_limite_mensal ?? iaLimitePadrao
                          const atingiu = row.geracoes_usadas >= lim
                          return (
                            <tr key={row.id} className="hover:bg-blue-50/30">
                              <td className="px-4 py-3 font-semibold text-slate-900 whitespace-nowrap">
                                {String(row.mes).padStart(2, '0')}/{row.ano}
                              </td>
                              <td className="px-4 py-3">
                                <p className="font-semibold text-slate-900">{row.psicologo_nome}</p>
                                <p className="text-[11px] text-slate-500">{row.psicologo_email}</p>
                              </td>
                              <td className="px-4 py-3 whitespace-nowrap">
                                <Badge tone={atingiu ? 'amber' : 'blue'}>
                                  {row.geracoes_usadas} geração(ões)
                                </Badge>
                              </td>
                              <td className="px-4 py-3 text-slate-600 whitespace-nowrap">
                                {lim}/mês
                              </td>
                              <td className="px-4 py-3 text-slate-500 whitespace-nowrap">
                                {row.ultima_geracao_em
                                  ? `${formatShortDatePtBr(row.ultima_geracao_em)} às ${formatTimePtBr(row.ultima_geracao_em)}`
                                  : '-'}
                              </td>
                            </tr>
                          )
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        )
      })()}

      {/* ABA 2: COLABORADORES (EXCLUSIVO DO SUPER ADMIN KEVIN) */}
      {activeTab === 'colaboradores' && isSuperAdmin && (
        <Card>
          <CardHeader className="border-b border-slate-100 pb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle className="flex items-center gap-2 text-base sm:text-lg">
                <Shield className="h-5 w-5 text-blue-700" />
                Equipe de Colaboradores
              </CardTitle>
              <CardDescription>
                Cadastre colaboradores de apoio com permissões limitadas. Nenhum colaborador jamais
                terá acesso de Administrador Principal, gestão de colaboradores ou exclusão de contas.
              </CardDescription>
            </div>
            <Button size="sm" onClick={() => setColabModalOpen(true)}>
              <UserPlus className="h-4 w-4" />
              Cadastrar Colaborador
            </Button>
          </CardHeader>

          <CardContent className="pt-5 space-y-4">
            <div className="flex items-start gap-2.5 rounded-2xl border border-blue-200 bg-blue-50/70 px-4 py-3 text-xs text-blue-950">
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-blue-700" />
              <p>
                <strong>Proteção de Hierarquia Ativa:</strong> Uma trava no banco PostgreSQL garante
                que somente <code>gimeneskevin@gmail.com</code> pode ser <strong>super_admin</strong>.
                Colaboradores não conseguem ver esta aba, não removem contas e não podem alterar seu
                próprio nível de acesso.
              </p>
            </div>

            {colaboradores.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50/70 py-10 text-center space-y-2">
                <p className="text-sm font-semibold text-slate-700">
                  Nenhum colaborador cadastrado ainda
                </p>
                <p className="text-xs text-slate-500">
                  Atualmente apenas você (Kevin Gimenes) possui acesso administrativo ao sistema.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {colaboradores.map((colab) => {
                  const st = statusLabels[colab.status_conta]
                  const isBusy = busyId === colab.id
                  const perms = colab.permissoes_colaborador ?? {}
                  return (
                    <div
                      key={colab.id}
                      className="rounded-2xl border border-slate-200/80 bg-white p-4 space-y-3"
                    >
                      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-display text-sm font-bold text-slate-900">
                              {colab.nome}
                            </span>
                            <Badge tone="blue">Colaborador</Badge>
                            <Badge tone={st.tone}>{st.label}</Badge>
                          </div>
                          <p className="text-xs text-slate-600 mt-0.5">{colab.email}</p>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={isBusy}
                            onClick={() => void handleToggleColabStatus(colab)}
                          >
                            {colab.status_conta === 'ativo' ? 'Suspender' : 'Reativar'}
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={isBusy}
                            onClick={() => {
                              setCustomPassword('')
                              setResetTarget({
                                id: colab.id,
                                nome: colab.nome,
                                email: colab.email,
                              })
                            }}
                          >
                            <KeyRound className="h-3.5 w-3.5" />
                            Resetar senha
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            disabled={isBusy}
                            onClick={() => void handleRemoverColaborador(colab)}
                            className="text-rose-600 hover:bg-rose-50"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            Remover
                          </Button>
                        </div>
                      </div>

                      <div className="flex flex-wrap gap-2 pt-1 border-t border-slate-100">
                        {(
                          [
                            {
                              key: 'pode_aprovar_psicologos',
                              label: 'Aprovar / suspender psicólogos',
                            },
                            { key: 'pode_resetar_senhas', label: 'Resetar senhas de psicólogos' },
                            {
                              key: 'pode_editar_perfil_suporte',
                              label: 'Editar dados em suporte',
                            },
                            {
                              key: 'pode_ver_documentacao',
                              label: 'Ver Documentação do sistema',
                            },
                          ] as const
                        ).map(({ key, label }) => {
                          const enabled = Boolean(perms[key])
                          return (
                            <button
                              key={key}
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleToggleColabPermission(colab, key)}
                              className={cn(
                                'inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-colors cursor-pointer',
                                enabled
                                  ? 'border-blue-300 bg-blue-50 text-blue-900'
                                  : 'border-slate-200 bg-slate-50 text-slate-500',
                              )}
                            >
                              <span
                                className={cn(
                                  'h-2 w-2 rounded-full',
                                  enabled ? 'bg-blue-600' : 'bg-slate-300',
                                )}
                              />
                              {label}
                            </button>
                          )
                        })}
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* ABA: SUGESTÕES E RECLAMAÇÕES (EXCLUSIVO DO DONO) */}
      {activeTab === 'feedbacks' && isSuperAdmin && (
        <Card>
          <CardHeader className="border-b border-slate-100 pb-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <CardTitle className="flex flex-wrap items-center gap-2 text-base sm:text-lg">
                <MessageSquarePlus className="h-5 w-5 text-blue-700" />
                Sugestões e Reclamações ({feedbacksUsuarios.length})
                {novosFeedbacksCount > 0 && (
                  <Badge tone="amber">
                    {novosFeedbacksCount} {novosFeedbacksCount === 1 ? 'nova' : 'novas'}
                  </Badge>
                )}
              </CardTitle>
              <CardDescription>
                Visível exclusivamente para você. Nenhum psicólogo enxerga mensagens enviadas por
                outras contas.
              </CardDescription>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Select
                aria-label="Filtrar por status"
                value={feedbackStatusFilter}
                onChange={(e) =>
                  setFeedbackStatusFilter(e.target.value as 'todas' | StatusFeedbackUsuario)
                }
                className="h-9 w-auto min-w-[140px] text-xs"
              >
                <option value="todas">Todos os status</option>
                <option value="nova">Novas ({novosFeedbacksCount})</option>
                <option value="lida">
                  Lidas ({feedbacksUsuarios.filter((f) => f.status === 'lida').length})
                </option>
                <option value="resolvida">
                  Resolvidas ({feedbacksUsuarios.filter((f) => f.status === 'resolvida').length})
                </option>
              </Select>

              <Select
                aria-label="Filtrar por tipo"
                value={feedbackTipoFilter}
                onChange={(e) =>
                  setFeedbackTipoFilter(e.target.value as 'todos' | TipoFeedbackUsuario)
                }
                className="h-9 w-auto min-w-[140px] text-xs"
              >
                <option value="todos">Todos os tipos</option>
                <option value="sugestao">Sugestão</option>
                <option value="reclamacao">Reclamação</option>
                <option value="elogio">Elogio</option>
                <option value="outro">Outro</option>
              </Select>
            </div>
          </CardHeader>

          <CardContent className="pt-5">
            {filteredFeedbacks.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50/70 py-10 px-4 text-center space-y-1.5">
                <MessageSquarePlus className="mx-auto h-8 w-8 text-blue-300" />
                <p className="text-sm font-semibold text-slate-700">
                  Nenhuma mensagem encontrada para este filtro
                </p>
                <p className="text-xs text-slate-500">
                  As sugestões, reclamações e elogios enviados pelos psicólogos aparecerão aqui.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {filteredFeedbacks.map((fb) => {
                  const tipoInfo = feedbackTipoMeta[fb.tipo] ?? feedbackTipoMeta.outro
                  const statusInfo = feedbackStatusMeta[fb.status] ?? feedbackStatusMeta.nova
                  const isBusy = busyId === fb.id

                  return (
                    <div
                      key={fb.id}
                      className={cn(
                        'rounded-2xl border p-4 space-y-3 transition-colors',
                        fb.status === 'nova'
                          ? 'border-amber-200 bg-amber-50/35'
                          : 'border-slate-200/80 bg-white',
                      )}
                    >
                      <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                        <div className="space-y-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <Badge tone={tipoInfo.tone}>{tipoInfo.label}</Badge>
                            <Badge tone={statusInfo.tone}>{statusInfo.label}</Badge>
                            <span className="text-xs text-slate-500">
                              {formatShortDatePtBr(fb.created_at)} às {formatTimePtBr(fb.created_at)}
                            </span>
                          </div>
                          <h3 className="font-display text-sm sm:text-base font-bold text-slate-900">
                            {fb.titulo}
                          </h3>
                          <p className="text-xs text-slate-500">
                            Conta: <strong className="text-slate-700">{fb.psicologo_nome}</strong> (
                            {fb.psicologo_email})
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                          {fb.status === 'nova' && (
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              disabled={isBusy}
                              onClick={() => void handleUpdateFeedbackStatus(fb, 'lida')}
                            >
                              {isBusy ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                <Check className="h-3.5 w-3.5" />
                              )}
                              Marcar lida
                            </Button>
                          )}
                          {fb.status !== 'resolvida' && (
                            <Button
                              type="button"
                              size="sm"
                              disabled={isBusy}
                              onClick={() => void handleUpdateFeedbackStatus(fb, 'resolvida')}
                              className="bg-emerald-600 text-white hover:bg-emerald-700"
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              Marcar resolvida
                            </Button>
                          )}
                          {fb.status === 'resolvida' && (
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              disabled={isBusy}
                              onClick={() => void handleUpdateFeedbackStatus(fb, 'lida')}
                            >
                              Reabrir como lida
                            </Button>
                          )}
                        </div>
                      </div>

                      <p className="rounded-xl border border-slate-200/70 bg-white/90 px-3.5 py-2.5 text-sm leading-relaxed text-slate-700 whitespace-pre-line">
                        {fb.mensagem}
                      </p>
                    </div>
                  )
                })}
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* ABA: PEDIDOS DE JOGOS PERSONALIZADOS (EXCLUSIVO DO DONO) */}
      {activeTab === 'jogos_pedidos' && isSuperAdmin && (
        <Card>
          <CardHeader className="border-b border-slate-100 pb-4">
            <CardTitle className="flex items-center gap-2 text-base sm:text-lg">
              <Puzzle className="h-5 w-5 text-blue-700" />
              Pedidos de Jogos Personalizados ({jogosPedidos.length})
            </CardTitle>
            <CardDescription>
              Ideias enviadas pelos psicólogos no Cantinho Lúdico. Visível somente para você.
            </CardDescription>
          </CardHeader>
          <CardContent className="pt-5">
            {jogosPedidos.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50/70 py-10 px-4 text-center space-y-1.5">
                <Puzzle className="mx-auto h-8 w-8 text-blue-300" />
                <p className="text-sm font-semibold text-slate-700">
                  Nenhum pedido de jogo personalizado ainda
                </p>
                <p className="text-xs text-slate-500">
                  Quando algum psicólogo enviar uma ideia no Cantinho Lúdico, ela aparecerá aqui com
                  data, hora e contato.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {jogosPedidos.map((item) => {
                  const phoneDigits = (item.psicologo_telefone || '').replace(/\D/g, '')
                  const waHref = phoneDigits
                    ? `https://wa.me/${phoneDigits.startsWith('55') ? phoneDigits : `55${phoneDigits}`}?text=${encodeURIComponent(
                        `Olá, ${item.nome.split(' ')[0]}! Recebi sua ideia de jogo personalizado no Cantinho Lúdico do GimPsique. Vamos conversar sobre ela?`,
                      )}`
                    : null

                  return (
                    <div
                      key={item.id}
                      className="rounded-2xl border border-blue-200/80 bg-blue-50/25 p-4 space-y-2.5"
                    >
                      <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                        <div className="space-y-0.5 min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-display text-sm font-bold text-slate-900">
                              {item.nome}
                            </span>
                            {item.psicologo_crp && (
                              <Badge tone="slate">CRP {item.psicologo_crp}</Badge>
                            )}
                          </div>
                          <p className="text-xs text-slate-600">
                            {item.email}
                            {item.psicologo_telefone ? ` • ${item.psicologo_telefone}` : ''}
                          </p>
                        </div>
                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          <span className="text-xs font-medium text-blue-800">
                            {formatShortDatePtBr(item.created_at)} às {formatTimePtBr(item.created_at)}
                          </span>
                          {waHref && (
                            <a
                              href={waHref}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 transition-colors"
                            >
                              Chamar no WhatsApp
                            </a>
                          )}
                        </div>
                      </div>
                      <p className="rounded-xl border border-slate-200/80 bg-white px-3.5 py-2.5 text-xs sm:text-sm text-slate-800 whitespace-pre-wrap leading-relaxed">
                        {item.ideia}
                      </p>
                    </div>
                  )
                })}
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* ABA: NOVIDADES POR VERSÃO (EXCLUSIVO DO DONO) */}
      {activeTab === 'mundo_psicologia' && isSuperAdmin && (
        <MundoPsicologiaAdminSection />
      )}

      {activeTab === 'redundancia' && isSuperAdmin && (
        <RedundanciaAdminSection />
      )}

      {activeTab === 'novidades' && isSuperAdmin && (
        <div className="space-y-5">
          <Card>
            <CardHeader className="border-b border-slate-100 pb-4">
              <CardTitle className="flex items-center gap-2 text-base sm:text-lg">
                <Sparkles className="h-5 w-5 text-blue-700" />
                Publicar novidades de uma nova versão
              </CardTitle>
              <CardDescription>
                Escreva os 3 a 5 itens curtos em português simples. Ao publicar, cada psicólogo verá
                este card uma única vez no próximo acesso ao Dashboard, sem precisar mexer em código.
              </CardDescription>
            </CardHeader>
            <CardContent className="pt-5">
              <form
                onSubmit={async (e) => {
                  e.preventDefault()
                  setError(null)
                  setSuccess(null)
                  const itens = novItensText
                    .split('\n')
                    .map((l) => l.replace(/^[-•*]\s*/, '').trim())
                    .filter((l) => l.length > 0)
                  if (!novVersao.trim() || !novTitulo.trim() || itens.length === 0) {
                    setError('Preencha o número da versão, o título e pelo menos 1 item de novidade.')
                    return
                  }
                  setSavingNovidades(true)
                  try {
                    const res = await salvarNovidadesVersao({
                      versao: novVersao.trim(),
                      titulo: novTitulo.trim(),
                      itens,
                    })
                    setSuccess(res.message)
                    setNovItensText('')
                    await loadPainel()
                  } catch (err) {
                    setError(
                      err instanceof Error ? err.message : 'Não foi possível salvar as novidades.',
                    )
                  } finally {
                    setSavingNovidades(false)
                  }
                }}
                className="space-y-4"
              >
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                  <div>
                    <Label htmlFor="admin-nov-versao">Versão (ex.: 1.2)</Label>
                    <Input
                      id="admin-nov-versao"
                      value={novVersao}
                      onChange={(e) => {
                        const v = e.target.value
                        setNovVersao(v)
                        if (novTitulo.startsWith('Novidades da versão ')) {
                          setNovTitulo(`Novidades da versão ${v}`)
                        }
                      }}
                      placeholder="1.2"
                      disabled={savingNovidades}
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <Label htmlFor="admin-nov-titulo">Título do card</Label>
                    <Input
                      id="admin-nov-titulo"
                      value={novTitulo}
                      onChange={(e) => setNovTitulo(e.target.value)}
                      placeholder="Novidades da versão 1.2"
                      disabled={savingNovidades}
                    />
                  </div>
                </div>

                <div>
                  <Label htmlFor="admin-nov-itens">
                    Itens das novidades (1 item curto por linha, de 3 a 5 linhas)
                  </Label>
                  <Textarea
                    id="admin-nov-itens"
                    rows={5}
                    value={novItensText}
                    onChange={(e) => setNovItensText(e.target.value)}
                    placeholder={`Ex.:\nNova visualização mensal mais rápida na agenda.\nNovo jogo calmo adicionado ao Cantinho Lúdico.\nMelhoria no carregamento da lista de pacientes.`}
                    disabled={savingNovidades}
                  />
                </div>

                <Button type="submit" disabled={savingNovidades}>
                  {savingNovidades ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Publicando novidades...
                    </>
                  ) : (
                    <>
                      <Sparkles className="h-4 w-4" />
                      Salvar e publicar versão
                    </>
                  )}
                </Button>
              </form>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="border-b border-slate-100 pb-4">
              <CardTitle className="text-base">Versões já publicadas</CardTitle>
            </CardHeader>
            <CardContent className="pt-4 space-y-3">
              {versoesNovidades.length === 0 ? (
                <p className="text-sm text-slate-500">Nenhuma versão registrada ainda.</p>
              ) : (
                versoesNovidades.map((rel) => (
                  <div
                    key={rel.versao}
                    className={cn(
                      'rounded-2xl border p-4 space-y-2',
                      rel.ativa ? 'border-blue-200 bg-blue-50/40' : 'border-slate-200 bg-white',
                    )}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="font-display text-sm font-bold text-slate-900">
                          {rel.titulo}
                        </span>
                        <Badge tone={rel.ativa ? 'blue' : 'slate'}>
                          v.{rel.versao} {rel.ativa ? '• Ativa' : ''}
                        </Badge>
                      </div>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          setNovVersao(rel.versao)
                          setNovTitulo(rel.titulo)
                          setNovItensText(Array.isArray(rel.itens) ? rel.itens.join('\n') : '')
                        }}
                      >
                        Carregar para editar
                      </Button>
                    </div>
                    <ul className="list-disc pl-5 text-xs text-slate-700 space-y-1">
                      {(Array.isArray(rel.itens) ? rel.itens : []).map((it, i) => (
                        <li key={i}>{it}</li>
                      ))}
                    </ul>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {/* ABA: INTERESSADOS SEEDMKT (EXCLUSIVO DO DONO) */}
      {activeTab === 'seedmkt' && isSuperAdmin && (
        <Card>
          <CardHeader className="border-b border-slate-100 pb-4">
            <CardTitle className="flex items-center gap-2 text-base sm:text-lg">
              <Sprout className="h-5 w-5 text-emerald-600" />
              Interessados na SeedMKT ({seedMktInteresses.length})
            </CardTitle>
            <CardDescription>
              Psicólogos que clicaram em &ldquo;Quero ser avisado&rdquo; na página interna
              SeedMKT: Anúncios. Visível somente para o administrador principal.
            </CardDescription>
          </CardHeader>
          <CardContent className="pt-5">
            {seedMktInteresses.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50/70 py-10 px-4 text-center space-y-1.5">
                <Sprout className="mx-auto h-8 w-8 text-emerald-300" />
                <p className="text-sm font-semibold text-slate-700">
                  Nenhum interesse registrado na SeedMKT ainda
                </p>
                <p className="text-xs text-slate-500">
                  Quando algum psicólogo clicar em &ldquo;Quero ser avisado&rdquo;, nome, conta e
                  data aparecerão aqui.
                </p>
              </div>
            ) : (
              <div className="space-y-2.5">
                {seedMktInteresses.map((item) => (
                  <div
                    key={item.id}
                    className="flex flex-col gap-2 rounded-2xl border border-emerald-200/70 bg-emerald-50/25 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="space-y-0.5 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-display text-sm font-bold text-slate-900">
                          {item.nome}
                        </span>
                        {item.psicologo_crp && (
                          <Badge tone="slate">CRP {item.psicologo_crp}</Badge>
                        )}
                      </div>
                      <p className="text-xs text-slate-600">
                        {item.email}
                        {item.psicologo_telefone ? ` • ${item.psicologo_telefone}` : ''}
                      </p>
                    </div>
                    <div className="text-xs font-medium text-emerald-800 shrink-0">
                      Registrado em {formatShortDatePtBr(item.created_at)} às{' '}
                      {formatTimePtBr(item.created_at)}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* ABA: INTERESSADOS VITRINE DIGITAL (EXCLUSIVO DO DONO) */}
      {activeTab === 'vitrine_digital' && isSuperAdmin && (
        <Card>
          <CardHeader className="border-b border-slate-100 pb-4">
            <CardTitle className="flex items-center gap-2 text-base sm:text-lg">
              <Globe className="h-5 w-5 text-blue-700" />
              Interessados na Vitrine Digital ({vitrineDigitalInteresses.length})
            </CardTitle>
            <CardDescription>
              Psicólogos que clicaram em &ldquo;Quero saber mais&rdquo; na página interna Vitrine
              Digital. Visível somente para o administrador principal.
            </CardDescription>
          </CardHeader>
          <CardContent className="pt-5">
            {vitrineDigitalInteresses.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50/70 py-10 px-4 text-center space-y-1.5">
                <Globe className="mx-auto h-8 w-8 text-blue-300" />
                <p className="text-sm font-semibold text-slate-700">
                  Nenhum interesse registrado na Vitrine Digital ainda
                </p>
                <p className="text-xs text-slate-500">
                  Quando algum profissional clicar em &ldquo;Quero saber mais&rdquo;, nome, opção
                  escolhida e data aparecerão aqui.
                </p>
              </div>
            ) : (
              <div className="space-y-2.5">
                {vitrineDigitalInteresses.map((item) => {
                  const tipoLabel =
                    item.tipo === 'site_proprio'
                      ? 'Site próprio'
                      : item.tipo === 'landing_page'
                        ? 'Landing page'
                        : 'Aplicativo / sistema sob medida'
                  return (
                    <div
                      key={item.id}
                      className="flex flex-col gap-2 rounded-2xl border border-blue-200/70 bg-blue-50/25 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="space-y-0.5 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-display text-sm font-bold text-slate-900">
                            {item.nome}
                          </span>
                          <Badge tone="blue">{tipoLabel}</Badge>
                          {item.psicologo_crp && (
                            <Badge tone="slate">CRP {item.psicologo_crp}</Badge>
                          )}
                        </div>
                        <p className="text-xs text-slate-600">
                          {item.email}
                          {item.psicologo_telefone ? ` • ${item.psicologo_telefone}` : ''}
                        </p>
                      </div>
                      <div className="text-xs font-medium text-blue-800 shrink-0">
                        Registrado em {formatShortDatePtBr(item.created_at)} às{' '}
                        {formatTimePtBr(item.created_at)}
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* ABA EXCLUSIVA DO DONO: ACESSOS DO ADMIN */}
      {activeTab === 'acessos_admin' && isSuperAdmin && (
        <Card>
          <CardHeader className="border-b border-slate-100 pb-4">
            <CardTitle className="flex items-center gap-2 text-base sm:text-lg">
              <ShieldCheck className="h-5 w-5 text-blue-700" />
              Histórico de Acessos da Conta de Administrador
            </CardTitle>
            <CardDescription>
              Registro de cada login verificado na conta do dono (data, hora, aparelho e IP), com
              alerta por e-mail a cada novo acesso. Visível somente para você.
            </CardDescription>
          </CardHeader>
          <CardContent className="pt-5">
            {adminLoginLogs.length === 0 ? (
              <p className="text-center text-sm text-slate-500 py-8">
                Nenhum login registrado ainda. Novos logins com 2FA aparecerão aqui.
              </p>
            ) : (
              <div className="space-y-2.5">
                {adminLoginLogs.map((log) => {
                  const meta = adminLoginEventMeta[log.evento] ?? {
                    label: log.evento,
                    tone: 'slate' as const,
                  }
                  return (
                    <div
                      key={log.id}
                      className="flex flex-col gap-2 rounded-xl border border-slate-200/80 bg-slate-50/60 px-4 py-3 text-xs sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge tone={meta.tone}>{meta.label}</Badge>
                          <span className="font-semibold text-slate-900">
                            {log.aparelho || 'Aparelho não identificado'}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-600 break-words">
                          IP: <strong>{log.ip || 'Não informado'}</strong>
                          {log.detalhes ? ` • ${log.detalhes}` : ''}
                        </p>
                      </div>
                      <span className="text-[11px] font-medium text-slate-500 shrink-0">
                        {formatShortDatePtBr(log.created_at)} às {formatTimePtBr(log.created_at)}
                      </span>
                    </div>
                  )
                })}
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* ABA 3: AUDITORIA (EXCLUSIVO DO SUPER ADMIN KEVIN) */}
      {activeTab === 'auditoria' && isSuperAdmin && (
        <Card>
          <CardHeader className="border-b border-slate-100 pb-4">
            <CardTitle className="flex items-center gap-2 text-base sm:text-lg">
              <History className="h-5 w-5 text-blue-700" />
              Registro de Auditoria Administrativa
            </CardTitle>
            <CardDescription>
              Histórico imutável das últimas 50 ações realizadas no painel administrativo.
            </CardDescription>
          </CardHeader>
          <CardContent className="pt-5">
            {auditLogs.length === 0 ? (
              <p className="text-center text-sm text-slate-500 py-8">
                Nenhuma ação registrada ainda.
              </p>
            ) : (
              <div className="space-y-2.5">
                {auditLogs.map((log) => (
                  <div
                    key={log.id}
                    className="flex flex-col gap-1 rounded-xl border border-slate-200/80 bg-slate-50/60 px-4 py-3 text-xs sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div>
                      <span className="font-semibold text-slate-900">
                        {auditActionLabels[log.acao] ?? log.acao}
                      </span>
                      {log.alvo_email && (
                        <span className="text-slate-600">
                          {' '}
                          • Alvo: <strong>{log.alvo_email}</strong>
                        </span>
                      )}
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        Por: {log.actor_email} ({log.actor_role})
                      </p>
                    </div>
                    <span className="text-[11px] text-slate-500 shrink-0">
                      {new Date(log.created_at).toLocaleString('pt-BR')}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* MODAL: RESETAR SENHA */}
      {resetTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[2px]">
          <div className="w-full max-w-md overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl">
            <div className="flex items-center justify-between bg-gradient-to-r from-blue-950 to-blue-800 px-5 py-4 text-white">
              <div className="flex items-center gap-2.5">
                <KeyRound className="h-5 w-5" />
                <h3 className="font-display text-base font-bold">Resetar Senha</h3>
              </div>
              <button
                type="button"
                onClick={() => setResetTarget(null)}
                className="rounded-lg p-1 text-blue-100 hover:bg-white/15 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleConfirmResetPassword} className="p-5 space-y-4">
              <p className="text-xs text-slate-600 leading-relaxed">
                Definir nova senha para <strong>{resetTarget.nome}</strong> ({resetTarget.email}).
                Todas as sessões ativas desse usuário serão encerradas imediatamente.
              </p>
              <div>
                <Label htmlFor="adm-reset-pass">
                  Nova senha (opcional: deixe vazio para gerar senha forte automática)
                </Label>
                <Input
                  id="adm-reset-pass"
                  type="text"
                  placeholder="Mínimo 9 caracteres ou deixe em branco"
                  value={customPassword}
                  onChange={(e) => setCustomPassword(e.target.value)}
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <Button type="button" variant="outline" onClick={() => setResetTarget(null)}>
                  Cancelar
                </Button>
                <Button type="submit" disabled={Boolean(busyId)}>
                  {busyId ? <Loader2 className="h-4 w-4 animate-spin" /> : <KeyRound className="h-4 w-4" />}
                  Confirmar Reset
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: EXIBIÇÃO ÚNICA DA SENHA GERADA */}
      {generatedPasswordModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-4 backdrop-blur-[2px]">
          <div className="w-full max-w-md overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl">
            <div className="bg-emerald-700 px-5 py-4 text-white">
              <h3 className="font-display text-base font-bold">{generatedPasswordModal.title}</h3>
              <p className="text-xs text-emerald-100 mt-0.5">{generatedPasswordModal.email}</p>
            </div>
            <div className="p-5 space-y-4">
              <p className="text-xs text-slate-600">
                Copie e envie esta senha com segurança para o usuário. Por segurança, ela não é
                armazenada em texto puro e não poderá ser visualizada novamente depois de fechar.
              </p>
              <div className="flex items-center justify-between gap-2 rounded-2xl border border-blue-200 bg-blue-50/70 px-4 py-3">
                <code className="font-mono text-sm font-bold text-blue-950 break-all">
                  {generatedPasswordModal.password}
                </code>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => void handleCopyPassword(generatedPasswordModal.password)}
                >
                  {copiedPass ? <Check className="h-4 w-4 text-emerald-600" /> : <Copy className="h-4 w-4" />}
                  {copiedPass ? 'Copiada!' : 'Copiar'}
                </Button>
              </div>
              <div className="flex justify-end">
                <Button onClick={() => setGeneratedPasswordModal(null)}>Concluir</Button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: AJUDAR / EDITAR PERFIL DE SUPORTE */}
      {editTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[2px]">
          <div className="w-full max-w-lg overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl">
            <div className="flex items-center justify-between bg-gradient-to-r from-blue-950 to-blue-800 px-5 py-4 text-white">
              <div>
                <h3 className="font-display text-base font-bold">Suporte: Editar Perfil</h3>
                <p className="text-xs text-blue-100">{editTarget.email}</p>
              </div>
              <button
                type="button"
                onClick={() => setEditTarget(null)}
                className="rounded-lg p-1 text-blue-100 hover:bg-white/15 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleConfirmEditSupport} className="p-5 space-y-3.5 max-h-[80vh] overflow-y-auto">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <Label htmlFor="ed-nome">Nome completo *</Label>
                  <Input
                    id="ed-nome"
                    required
                    value={editNome}
                    onChange={(e) => setEditNome(e.target.value)}
                  />
                </div>
                <div>
                  <Label htmlFor="ed-crp">CRP</Label>
                  <Input
                    id="ed-crp"
                    value={editCrp}
                    onChange={(e) => setEditCrp(e.target.value)}
                    placeholder="06/123456"
                  />
                </div>
                <div>
                  <Label htmlFor="ed-ab">Abordagem</Label>
                  <Select
                    id="ed-ab"
                    value={editAbordagem}
                    onChange={(e) => setEditAbordagem(e.target.value)}
                  >
                    <option value="">Não definida</option>
                    {ABORDAGENS_TERAPEUTICAS.map((ab) => (
                      <option key={ab} value={ab}>
                        {ab}
                      </option>
                    ))}
                  </Select>
                </div>
                <div>
                  <Label htmlFor="ed-tel">Telefone</Label>
                  <Input
                    id="ed-tel"
                    value={editTelefone}
                    onChange={(e) => setEditTelefone(e.target.value)}
                  />
                </div>
                <div>
                  <Label htmlFor="ed-clin">Clínica</Label>
                  <Input
                    id="ed-clin"
                    value={editClinica}
                    onChange={(e) => setEditClinica(e.target.value)}
                  />
                </div>
                <div>
                  <Label htmlFor="ed-cid">Cidade / UF</Label>
                  <Input
                    id="ed-cid"
                    value={editCidade}
                    onChange={(e) => setEditCidade(e.target.value)}
                  />
                </div>
              </div>
              <div>
                <Label htmlFor="ed-obs">Observação administrativa interna</Label>
                <Textarea
                  id="ed-obs"
                  rows={2}
                  value={editObs}
                  onChange={(e) => setEditObs(e.target.value)}
                  placeholder="Anotação interna de suporte (visível apenas na administração)..."
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <Button type="button" variant="outline" onClick={() => setEditTarget(null)}>
                  Cancelar
                </Button>
                <Button type="submit" disabled={Boolean(busyId)}>
                  Salvar ajustes
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL HISTÓRICO COMPLETO POR CONTA (EXCLUSIVO SUPER ADMIN) */}
      {historyModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-4 backdrop-blur-[2px]">
          <div className="flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl">
            <div className="flex items-center justify-between bg-gradient-to-r from-blue-950 to-blue-700 px-6 py-4 text-white">
              <div className="min-w-0">
                <h3 className="font-display text-base font-bold truncate">
                  Histórico da Conta{historyAccount ? `: ${historyAccount.nome}` : ''}
                </h3>
                {historyAccount && (
                  <p className="text-xs text-blue-100 truncate">{historyAccount.email}</p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setHistoryModalOpen(false)}
                className="rounded-lg p-1 text-blue-100 hover:bg-white/15 cursor-pointer"
                aria-label="Fechar histórico"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-5">
              {historyLoading ? (
                <div className="flex items-center justify-center gap-2 py-12 text-sm text-slate-500">
                  <Loader2 className="h-4 w-4 animate-spin text-blue-700" />
                  Carregando histórico completo...
                </div>
              ) : (
                <>
                  {historyAccount && (
                    <div className="grid grid-cols-1 gap-3 rounded-2xl border border-slate-200 bg-slate-50/70 p-4 text-xs sm:grid-cols-3">
                      <div>
                        <p className="text-slate-500 font-semibold uppercase text-[10px]">
                          Cadastro
                        </p>
                        <p className="mt-0.5 font-bold text-slate-900">
                          {formatShortDatePtBr(historyAccount.created_at)}
                        </p>
                      </div>
                      <div>
                        <p className="text-slate-500 font-semibold uppercase text-[10px]">
                          Fim do teste (trial_ends_at)
                        </p>
                        <p className="mt-0.5 font-bold text-slate-900">
                          {historyAccount.trial_ends_at
                            ? formatShortDatePtBr(historyAccount.trial_ends_at)
                            : '-'}
                        </p>
                      </div>
                      <div>
                        <p className="text-slate-500 font-semibold uppercase text-[10px]">
                          Pago até (paid_until)
                        </p>
                        <p className="mt-0.5 font-bold text-emerald-700">
                          {historyAccount.paid_until
                            ? formatShortDatePtBr(historyAccount.paid_until)
                            : 'Ainda não pagou'}
                        </p>
                      </div>
                    </div>
                  )}

                  {historyEvents.length === 0 ? (
                    <p className="py-8 text-center text-sm text-slate-500">
                      Nenhum evento registrado ainda para esta conta.
                    </p>
                  ) : (
                    <div className="divide-y divide-slate-100 rounded-2xl border border-slate-200">
                      {historyEvents.map((ev) => {
                        const meta = eventoTipoMeta[ev.tipo] ?? { label: ev.tipo, tone: 'slate' as const }
                        return (
                          <div key={ev.id} className="p-3.5 space-y-1 text-xs">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex flex-wrap items-center gap-2">
                                <Badge tone={meta.tone}>{meta.label}</Badge>
                                {ev.valor !== null && Number(ev.valor) > 0 && (
                                  <span className="font-bold text-emerald-700">
                                    {formatCurrency(Number(ev.valor))}
                                  </span>
                                )}
                                {ev.forma_pagamento && (
                                  <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-slate-600">
                                    {ev.forma_pagamento}
                                  </span>
                                )}
                                {ev.dias_adicionados !== null && ev.dias_adicionados > 0 && (
                                  <span className="font-semibold text-blue-800">
                                    +{ev.dias_adicionados} dias
                                  </span>
                                )}
                                {ev.desconto_percent !== null && Number(ev.desconto_percent) > 0 && (
                                  <span className="font-semibold text-emerald-700">
                                    {Number(ev.desconto_percent)}% OFF
                                  </span>
                                )}
                              </div>
                              <span className="text-[11px] text-slate-500">
                                {formatShortDatePtBr(ev.created_at)} às{' '}
                                {formatTimePtBr(ev.created_at)}
                              </span>
                            </div>
                            <p className="text-slate-700">{ev.descricao}</p>
                            {ev.ator_email && (
                              <p className="text-[11px] text-slate-400">Por: {ev.ator_email}</p>
                            )}
                          </div>
                        )
                      })}
                    </div>
                  )}
                </>
              )}
            </div>

            <div className="border-t border-slate-100 bg-slate-50 px-6 py-3.5 flex justify-end">
              <Button type="button" variant="outline" onClick={() => setHistoryModalOpen(false)}>
                Fechar
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: NOVO COLABORADOR (EXCLUSIVO KEVIN) */}
      {colabModalOpen && isSuperAdmin && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[2px]">
          <div className="w-full max-w-lg overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl">
            <div className="flex items-center justify-between bg-gradient-to-r from-blue-950 to-blue-800 px-5 py-4 text-white">
              <div className="flex items-center gap-2.5">
                <UserPlus className="h-5 w-5" />
                <div>
                  <h3 className="font-display text-base font-bold">Cadastrar Colaborador</h3>
                  <p className="text-xs text-blue-100">
                    Acesso subordinado, nunca terá privilégios de Administrador Principal
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setColabModalOpen(false)}
                className="rounded-lg p-1 text-blue-100 hover:bg-white/15 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleCreateColaborador} className="p-5 space-y-4">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <Label htmlFor="col-nome">Nome completo *</Label>
                  <Input
                    id="col-nome"
                    required
                    value={colabNome}
                    onChange={(e) => setColabNome(e.target.value)}
                  />
                </div>
                <div>
                  <Label htmlFor="col-email">E-mail *</Label>
                  <Input
                    id="col-email"
                    type="email"
                    required
                    value={colabEmail}
                    onChange={(e) => setColabEmail(e.target.value)}
                  />
                </div>
              </div>
              <div>
                <Label htmlFor="col-senha">
                  Senha inicial (opcional: deixe em branco para gerar automaticamente)
                </Label>
                <Input
                  id="col-senha"
                  type="text"
                  placeholder="Mínimo 9 caracteres"
                  value={colabSenha}
                  onChange={(e) => setColabSenha(e.target.value)}
                />
              </div>

              <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 space-y-2.5">
                <p className="text-xs font-bold text-slate-800">
                  Permissões delegadas a este colaborador:
                </p>
                {(
                  [
                    {
                      key: 'pode_aprovar_psicologos',
                      label: 'Aprovar e suspender cadastros de psicólogos',
                    },
                    {
                      key: 'pode_resetar_senhas',
                      label: 'Resetar senhas de psicólogos em suporte',
                    },
                    {
                      key: 'pode_editar_perfil_suporte',
                      label: 'Editar dados cadastrais de psicólogos em suporte',
                    },
                    {
                      key: 'pode_ver_documentacao',
                      label: 'Ler e baixar Documentação do sistema',
                    },
                  ] as const
                ).map(({ key, label }) => (
                  <label key={key} className="flex items-center gap-2.5 text-xs text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={colabPerms[key]}
                      onChange={(e) =>
                        setColabPerms((prev) => ({ ...prev, [key]: e.target.checked }))
                      }
                      className="h-4 w-4 rounded border-slate-300 text-blue-700"
                    />
                    <span>{label}</span>
                  </label>
                ))}
                <p className="text-[11px] text-slate-500 pt-1">
                  Bloqueado permanentemente para colaboradores: remover contas, cadastrar/editar
                  outros colaboradores, acessar logs de auditoria ou alterar o Administrador
                  Principal.
                </p>
              </div>

              <div>
                <Label htmlFor="col-obs">Observação interna (opcional)</Label>
                <Input
                  id="col-obs"
                  value={colabObs}
                  onChange={(e) => setColabObs(e.target.value)}
                  placeholder="Ex.: Equipe de atendimento / suporte"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <Button type="button" variant="outline" onClick={() => setColabModalOpen(false)}>
                  Cancelar
                </Button>
                <Button type="submit" disabled={busyId === 'create-colab'}>
                  {busyId === 'create-colab' ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <UserPlus className="h-4 w-4" />
                  )}
                  Criar Colaborador
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
