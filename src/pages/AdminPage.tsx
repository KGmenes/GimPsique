import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import {
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Crown,
  Edit3,
  History,
  KeyRound,
  Loader2,
  RefreshCw,
  Search,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
  UserX,
  Wallet,
  X,
} from 'lucide-react'
import { FinanceiroSaasSection } from '@/components/admin/FinanceiroSaasSection'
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
import {
  alterarStatusPsicologo,
  atualizarColaborador,
  criarColaborador,
  editarPerfilSuporte,
  fetchAdminPainel,
  removerColaborador,
  removerPsicologo,
  resetarSenhaUsuario,
  type AdminActorInfo,
  type AdminAuditLogRow,
  type AdminCobrancaAssinaturaRow,
  type AdminColaboradorRow,
  type AdminPsicologoRow,
} from '@/lib/adminApi'
import { cn, formatShortDatePtBr } from '@/lib/utils'
import {
  ABORDAGENS_TERAPEUTICAS,
  type PermissoesColaborador,
  type StatusConta,
} from '@/types/database'

type AdminTab = 'psicologos' | 'financeiro_saas' | 'colaboradores' | 'auditoria'
type StatusFilter = 'todos' | StatusConta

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
}

export function AdminPage() {
  const [loading, setLoading] = useState(true)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState<string | null>(null)

  const [actor, setActor] = useState<AdminActorInfo | null>(null)
  const [psicologos, setPsicologos] = useState<AdminPsicologoRow[]>([])
  const [colaboradores, setColaboradores] = useState<AdminColaboradorRow[]>([])
  const [cobrancasAssinatura, setCobrancasAssinatura] = useState<AdminCobrancaAssinaturaRow[]>([])
  const [auditLogs, setAuditLogs] = useState<AdminAuditLogRow[]>([])

  const [activeTab, setActiveTab] = useState<AdminTab>('psicologos')
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('todos')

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
  })

  const loadPainel = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const data = await fetchAdminPainel()
      setActor(data.actor)
      setPsicologos(data.psicologos)
      setColaboradores(data.colaboradores)
      setCobrancasAssinatura(data.cobrancasAssinatura ?? [])
      setAuditLogs(data.auditLogs)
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

  const filteredPsicologos = useMemo(() => {
    const q = search.trim().toLowerCase()
    return psicologos.filter((item) => {
      if (statusFilter !== 'todos' && item.status_conta !== statusFilter) return false
      if (!q) return true
      return (
        item.nome.toLowerCase().includes(q) ||
        item.email.toLowerCase().includes(q) ||
        (item.crp ?? '').toLowerCase().includes(q)
      )
    })
  }, [psicologos, search, statusFilter])

  const counts = useMemo(() => {
    let pendentes = 0
    let ativos = 0
    let bloqueados = 0
    for (const p of psicologos) {
      if (p.status_conta === 'pendente') pendentes++
      else if (p.status_conta === 'ativo') ativos++
      else if (p.status_conta === 'bloqueado') bloqueados++
    }
    return { pendentes, ativos, bloqueados }
  }, [psicologos])

  const isSuperAdmin = Boolean(actor?.is_super_admin)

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

      {/* KPIs */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card className={cn(counts.pendentes > 0 && 'border-amber-300 bg-amber-50/40')}>
          <CardContent className="p-5 flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Aguardando Aprovação
              </p>
              <p className="mt-1 font-display text-2xl font-bold text-amber-700">
                {counts.pendentes}
              </p>
            </div>
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-amber-100 text-amber-700">
              <Clock className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-5 flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Psicólogos Ativos
              </p>
              <p className="mt-1 font-display text-2xl font-bold text-emerald-700">
                {counts.ativos}
              </p>
            </div>
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-700">
              <UserCheck className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-5 flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Contas Suspensas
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

        <Card>
          <CardContent className="p-5 flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                {isSuperAdmin ? 'Colaboradores' : 'Total de Psicólogos'}
              </p>
              <p className="mt-1 font-display text-2xl font-bold text-blue-800">
                {isSuperAdmin ? colaboradores.length : psicologos.length}
              </p>
            </div>
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-blue-100 text-blue-700">
              <ShieldCheck className="h-5 w-5" />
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
              <div className="relative w-full sm:w-72">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <Input
                  placeholder="Buscar por nome, e-mail ou CRP..."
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
                  { id: 'pendente', label: `Pendentes (${counts.pendentes})` },
                  { id: 'ativo', label: `Ativos (${counts.ativos})` },
                  { id: 'bloqueado', label: `Suspensos (${counts.bloqueados})` },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setStatusFilter(f.id)}
                  className={cn(
                    'rounded-full px-3 py-1 text-xs font-semibold transition-colors cursor-pointer',
                    statusFilter === f.id
                      ? 'bg-blue-700 text-white'
                      : 'bg-slate-100 text-slate-600 hover:bg-blue-50 hover:text-blue-800',
                  )}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </CardHeader>

          <CardContent className="pt-5">
            {filteredPsicologos.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50/70 py-10 text-center text-sm text-slate-500">
                Nenhum psicólogo encontrado neste filtro.
              </div>
            ) : (
              <div className="space-y-3">
                {filteredPsicologos.map((item) => {
                  const st = statusLabels[item.status_conta]
                  const isBusy = busyId === item.id
                  return (
                    <div
                      key={item.id}
                      className={cn(
                        'rounded-2xl border p-4 transition-colors',
                        item.status_conta === 'pendente'
                          ? 'border-amber-200 bg-amber-50/30'
                          : 'border-slate-200/80 bg-white',
                      )}
                    >
                      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                        <div className="space-y-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-display text-sm sm:text-base font-bold text-slate-900">
                              {item.nome}
                            </span>
                            <Badge tone={st.tone}>{st.label}</Badge>
                            {item.crp && <Badge tone="blue">CRP {item.crp}</Badge>}
                          </div>
                          <p className="text-xs text-slate-600">{item.email}</p>
                          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-500">
                            <span>Cadastro: {formatShortDatePtBr(item.created_at)}</span>
                            {item.abordagem && <span>• {item.abordagem}</span>}
                            <span>
                              • {item.total_pacientes} paciente(s) • {item.total_sessoes} sessão(ões)
                            </span>
                          </div>
                          {item.observacao_admin && (
                            <p className="mt-1 rounded-lg bg-slate-100/80 px-2.5 py-1 text-[11px] text-slate-600">
                              <strong>Obs. admin:</strong> {item.observacao_admin}
                            </p>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          {actor?.permissoes.pode_aprovar_psicologos && (
                            <>
                              {item.status_conta !== 'ativo' ? (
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
                                  {item.status_conta === 'pendente' ? 'Aprovar cadastro' : 'Reativar'}
                                </Button>
                              ) : (
                                <Button
                                  size="sm"
                                  variant="outline"
                                  disabled={isBusy}
                                  onClick={() => void handleAlterarStatus(item, 'bloqueado')}
                                  className="border-amber-200 text-amber-800 hover:bg-amber-50"
                                >
                                  <UserX className="h-3.5 w-3.5" />
                                  Suspender
                                </Button>
                              )}
                            </>
                          )}

                          {actor?.permissoes.pode_resetar_senhas && (
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={isBusy}
                              onClick={() => {
                                setCustomPassword('')
                                setResetTarget({ id: item.id, nome: item.nome, email: item.email })
                              }}
                            >
                              <KeyRound className="h-3.5 w-3.5" />
                              Resetar senha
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
                    </div>
                  )
                })}
              </div>
            )}
          </CardContent>
        </Card>
      )}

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
                  Nova senha (opcional — deixe vazio para gerar senha forte automática)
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
                <h3 className="font-display text-base font-bold">Suporte — Editar Perfil</h3>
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
                    Acesso subordinado — nunca terá privilégios de Administrador Principal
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
                  Senha inicial (opcional — deixe em branco para gerar automaticamente)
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
