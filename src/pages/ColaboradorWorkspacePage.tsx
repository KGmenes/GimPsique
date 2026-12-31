import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import {
  ArrowLeft,
  CalendarDays,
  CheckCircle2,
  Clock,
  KeyRound,
  Loader2,
  Lock,
  Plus,
  RefreshCw,
  ShieldCheck,
  UserPlus,
  Users,
  Wallet,
} from 'lucide-react'
import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Badge, Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input, Label, Select } from '@/components/ui/input'
import { useAuth } from '@/contexts/AuthContext'
import {
  atualizarInatividadePeloColaborador,
  atualizarSessaoComoColaborador,
  carregarWorkspaceColaborador,
  COLAB_INATIVIDADE_OPTIONS,
  ColabAccessError,
  criarSessaoComoColaborador,
  criarTransacaoComoColaborador,
  marcarSessaoPagaComoColaborador,
  salvarPacienteComoColaborador,
  solicitarEntradaColaborador,
  validarCodigoEntradaColaborador,
  type ColabWorkspaceResponse,
} from '@/lib/colaboradoresApi'
import { cn, formatCurrency, formatShortDatePtBr, formatTimePtBr } from '@/lib/utils'

type WorkspaceTab = 'agenda' | 'pacientes' | 'financeiro'

const STATUS_LABELS: Record<string, { label: string; tone: 'blue' | 'emerald' | 'rose' | 'amber' | 'slate' }> = {
  aguardando_confirmacao: { label: 'Aguardando confirmação', tone: 'amber' },
  agendada: { label: 'Agendada', tone: 'blue' },
  confirmada: { label: 'Confirmada', tone: 'blue' },
  realizada: { label: 'Realizada', tone: 'emerald' },
  falta: { label: 'Falta', tone: 'rose' },
  falta_justificada: { label: 'Falta justificada', tone: 'amber' },
  remarcada: { label: 'Remarcada', tone: 'slate' },
  cancelada: { label: 'Cancelada', tone: 'slate' },
}

export function ColaboradorWorkspacePage() {
  const { vinculoId } = useParams<{ vinculoId: string }>()
  const navigate = useNavigate()
  const { signOut } = useAuth()

  const [gateState, setGateState] = useState<
    'checking' | 'autorizado' | 'aguardando_aprovacao' | 'requer_codigo' | 'bloqueado'
  >('checking')
  const [solicitacaoId, setSolicitacaoId] = useState<string | null>(null)
  const [gateMessage, setGateMessage] = useState<string | null>(null)
  const [codigoInput, setCodigoInput] = useState('')
  const [submittingCode, setSubmittingCode] = useState(false)

  const [workspace, setWorkspace] = useState<ColabWorkspaceResponse | null>(null)
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('agenda')
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [savingInat, setSavingInat] = useState(false)

  // Aviso de inatividade do colaborador (volta ao login + senha sozinho)
  const lastActivityRef = useRef<number>(Date.now())
  const [idleWarningSeconds, setIdleWarningSeconds] = useState<number | null>(null)
  const idleLogoutTriggeredRef = useRef(false)

  // Form nova sessão (somente campos de agenda)
  const [sesPacId, setSesPacId] = useState('')
  const [sesData, setSesData] = useState(() => new Date().toISOString().slice(0, 10))
  const [sesHora, setSesHora] = useState('10:00')
  const [sesDuracao, setSesDuracao] = useState('50')
  const [sesModalidade, setSesModalidade] = useState<'online' | 'presencial'>('online')
  const [sesValor, setSesValor] = useState('')

  // Form cadastro básico de paciente (ZERO prontuário/anamnese)
  const [pacNome, setPacNome] = useState('')
  const [pacWhatsapp, setPacWhatsapp] = useState('')
  const [pacEmail, setPacEmail] = useState('')
  const [pacCpf, setPacCpf] = useState('')
  const [pacValor, setPacValor] = useState('')

  // Form financeiro (entradas/saídas)
  const [txTipo, setTxTipo] = useState<'receita' | 'despesa'>('receita')
  const [txDescricao, setTxDescricao] = useState('')
  const [txValor, setTxValor] = useState('')
  const [txData, setTxData] = useState(() => new Date().toISOString().slice(0, 10))
  const [txStatus, setTxStatus] = useState<'pago' | 'pendente'>('pago')

  const loadWorkspaceData = useCallback(async () => {
    if (!vinculoId) return
    try {
      const data = await carregarWorkspaceColaborador(vinculoId)
      setWorkspace(data)
      setGateState('autorizado')
      setError(null)
      setActiveTab((cur) => {
        if (cur === 'agenda' && data.vinculo.perm_agenda) return 'agenda'
        if (cur === 'pacientes' && data.vinculo.perm_pacientes_cadastro) return 'pacientes'
        if (cur === 'financeiro' && data.vinculo.perm_financeiro) return 'financeiro'
        if (data.vinculo.perm_agenda) return 'agenda'
        if (data.vinculo.perm_pacientes_cadastro) return 'pacientes'
        return 'financeiro'
      })
    } catch (err) {
      if (err instanceof ColabAccessError && (err.revogado || err.expirado)) {
        setWorkspace(null)
        setGateState('bloqueado')
        setGateMessage(err.message)
      } else {
        setError(err instanceof Error ? err.message : 'Não foi possível carregar esta conta.')
      }
    }
  }, [vinculoId])

  const checkOrRequestEntry = useCallback(
    async (reenviarCodigo = false) => {
      if (!vinculoId) return
      setError(null)
      try {
        const res = await solicitarEntradaColaborador(vinculoId, reenviarCodigo)
        if (res.autorizado) {
          await loadWorkspaceData()
          return
        }
        setSolicitacaoId(res.solicitacao_id ?? null)
        setGateMessage(res.mensagem ?? null)
        if (res.requer_codigo) {
          setGateState('requer_codigo')
        } else if (res.aguardando_aprovacao) {
          setGateState('aguardando_aprovacao')
        } else {
          setGateState('bloqueado')
        }
      } catch (err) {
        setGateState('bloqueado')
        setGateMessage(err instanceof Error ? err.message : 'Não foi possível solicitar entrada.')
      }
    },
    [vinculoId, loadWorkspaceData],
  )

  useEffect(() => {
    void checkOrRequestEntry(false)
  }, [checkOrRequestEntry])

  // Polling calmo enquanto aguarda aprovação do psicólogo dentro do sistema
  useEffect(() => {
    if (gateState !== 'aguardando_aprovacao') return
    const timer = window.setInterval(() => {
      void checkOrRequestEntry(false)
    }, 5000)
    return () => window.clearInterval(timer)
  }, [gateState, checkOrRequestEntry])

  // Verificação periódica para encerrar acesso na hora se o psicólogo pausar/remover ou expirar o período
  useEffect(() => {
    if (gateState !== 'autorizado') return
    const timer = window.setInterval(() => {
      void loadWorkspaceData()
    }, 25000)
    return () => window.clearInterval(timer)
  }, [gateState, loadWorkspaceData])

  // Temporizador de inatividade específico do colaborador: volta para login e senha sozinho
  const inatividadeMin = workspace?.vinculo.inatividade_minutos ?? 15
  useEffect(() => {
    if (gateState !== 'autorizado' || inatividadeMin <= 0) {
      setIdleWarningSeconds(null)
      return
    }
    lastActivityRef.current = Date.now()
    idleLogoutTriggeredRef.current = false

    const onActivity = () => {
      lastActivityRef.current = Date.now()
      setIdleWarningSeconds(null)
    }

    const events: (keyof WindowEventMap)[] = [
      'mousemove',
      'mousedown',
      'keydown',
      'touchstart',
      'scroll',
    ]
    for (const ev of events) {
      window.addEventListener(ev, onActivity, { passive: true })
    }

    const idleLimitMs = inatividadeMin * 60_000
    const warnBeforeMs = Math.min(60_000, Math.floor(idleLimitMs / 2))

    const interval = window.setInterval(() => {
      const elapsed = Date.now() - lastActivityRef.current
      const remainingMs = idleLimitMs - elapsed
      if (remainingMs <= 0) {
        if (!idleLogoutTriggeredRef.current) {
          idleLogoutTriggeredRef.current = true
          void signOut('/login?motivo=inatividade')
        }
        return
      }
      if (remainingMs <= warnBeforeMs) {
        setIdleWarningSeconds(Math.max(1, Math.ceil(remainingMs / 1000)))
      } else {
        setIdleWarningSeconds(null)
      }
    }, 1000)

    return () => {
      for (const ev of events) {
        window.removeEventListener(ev, onActivity)
      }
      window.clearInterval(interval)
    }
  }, [gateState, inatividadeMin, signOut])

  const pacientesMap = useMemo(() => {
    const map = new Map<string, ColabWorkspaceResponse['pacientes'][number]>()
    for (const p of workspace?.pacientes ?? []) map.set(p.id, p)
    return map
  }, [workspace?.pacientes])

  async function handleValidarCodigo(e: FormEvent) {
    e.preventDefault()
    if (!solicitacaoId || submittingCode) return
    setSubmittingCode(true)
    setError(null)
    try {
      await validarCodigoEntradaColaborador(solicitacaoId, codigoInput)
      setCodigoInput('')
      await loadWorkspaceData()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Código inválido.')
    } finally {
      setSubmittingCode(false)
    }
  }

  async function handleAlterarInatividade(nextMin: number) {
    if (!vinculoId || savingInat) return
    setSavingInat(true)
    setError(null)
    setNotice(null)
    try {
      const res = await atualizarInatividadePeloColaborador(vinculoId, nextMin)
      setNotice(res.mensagem)
      await loadWorkspaceData()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível alterar o tempo de inatividade.')
    } finally {
      setSavingInat(false)
    }
  }

  async function handleCriarSessao(e: FormEvent) {
    e.preventDefault()
    if (!vinculoId || busy) return
    if (!sesPacId || !sesData || !sesHora) {
      setError('Escolha paciente, data e horário.')
      return
    }
    setBusy(true)
    setError(null)
    setNotice(null)
    try {
      const dataHoraIso = new Date(`${sesData}T${sesHora}:00-03:00`).toISOString()
      const parsedVal = sesValor.trim()
        ? Number(sesValor.replace(/\./g, '').replace(',', '.'))
        : null
      await criarSessaoComoColaborador({
        vinculoId,
        paciente_id: sesPacId,
        data_hora: dataHoraIso,
        duracao_minutos: Number(sesDuracao) || 50,
        modalidade: sesModalidade,
        valor: parsedVal && Number.isFinite(parsedVal) ? parsedVal : null,
      })
      setNotice('Sessão agendada e registrada no histórico do psicólogo.')
      setSesValor('')
      await loadWorkspaceData()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao agendar sessão.')
    } finally {
      setBusy(false)
    }
  }

  async function handleSalvarPaciente(e: FormEvent) {
    e.preventDefault()
    if (!vinculoId || busy) return
    setBusy(true)
    setError(null)
    setNotice(null)
    try {
      const parsedVal = pacValor.trim()
        ? Number(pacValor.replace(/\./g, '').replace(',', '.'))
        : null
      await salvarPacienteComoColaborador({
        vinculoId,
        nome: pacNome,
        whatsapp: pacWhatsapp,
        telefone: pacWhatsapp,
        email: pacEmail,
        cpf: pacCpf,
        valor_sessao: parsedVal && Number.isFinite(parsedVal) ? parsedVal : null,
      })
      setNotice('Paciente cadastrado com sucesso e registrado no histórico do psicólogo.')
      setPacNome('')
      setPacWhatsapp('')
      setPacEmail('')
      setPacCpf('')
      setPacValor('')
      await loadWorkspaceData()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao cadastrar paciente.')
    } finally {
      setBusy(false)
    }
  }

  async function handleCriarTransacao(e: FormEvent) {
    e.preventDefault()
    if (!vinculoId || busy) return
    const val = Number(txValor.replace(/\./g, '').replace(',', '.'))
    if (!txDescricao.trim() || !Number.isFinite(val) || val <= 0) {
      setError('Informe descrição e valor válido.')
      return
    }
    setBusy(true)
    setError(null)
    setNotice(null)
    try {
      await criarTransacaoComoColaborador({
        vinculoId,
        tipo: txTipo,
        descricao: txDescricao.trim(),
        valor: val,
        status: txStatus,
        data_vencimento: txData,
      })
      setNotice('Lançamento financeiro registrado no histórico do psicólogo.')
      setTxDescricao('')
      setTxValor('')
      await loadWorkspaceData()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao registrar lançamento.')
    } finally {
      setBusy(false)
    }
  }

  const exitPath = workspace?.vinculo.is_suporte_admin ? '/admin' : '/colaboradores'

  if (gateState === 'checking') {
    return (
      <div className="flex min-h-[300px] flex-col items-center justify-center gap-3 text-slate-500">
        <Loader2 className="h-6 w-6 animate-spin text-blue-700" />
        <p className="text-sm">Verificando liberação de entrada...</p>
      </div>
    )
  }

  if (gateState === 'aguardando_aprovacao' || gateState === 'requer_codigo' || gateState === 'bloqueado') {
    return (
      <div className="mx-auto max-w-lg space-y-5 py-6">
        <Button type="button" variant="outline" size="sm" onClick={() => navigate(-1)}>
          <ArrowLeft className="h-4 w-4" />
          Voltar
        </Button>

        <Card className="border-slate-200 shadow-sm">
          <CardHeader className="border-b border-slate-100 pb-4">
            <CardTitle className="flex items-center gap-2 text-lg">
              {gateState === 'requer_codigo' ? (
                <KeyRound className="h-5 w-5 text-blue-700" />
              ) : (
                <ShieldCheck className="h-5 w-5 text-blue-700" />
              )}
              {gateState === 'aguardando_aprovacao'
                ? 'Aguardando aprovação do psicólogo'
                : gateState === 'requer_codigo'
                  ? 'Digite o código de liberação'
                  : 'Entrada não liberada'}
            </CardTitle>
            {gateMessage && <CardDescription>{gateMessage}</CardDescription>}
          </CardHeader>

          <CardContent className="pt-5 space-y-4">
            {error && <Alert tone="error">{error}</Alert>}

            {gateState === 'aguardando_aprovacao' && (
              <div className="space-y-4 text-center py-3">
                <Loader2 className="mx-auto h-8 w-8 animate-spin text-blue-700" />
                <p className="text-sm text-slate-700">
                  Assim que o psicólogo clicar em <strong>Aprovar entrada</strong> na tela dele,
                  esta página abrirá automaticamente.
                </p>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => void checkOrRequestEntry(false)}
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Verificar agora
                </Button>
              </div>
            )}

            {gateState === 'requer_codigo' && (
              <form onSubmit={(e) => void handleValidarCodigo(e)} className="space-y-4">
                <div>
                  <Label htmlFor="colab-codigo-6">Código de 6 dígitos enviado ao psicólogo</Label>
                  <Input
                    id="colab-codigo-6"
                    inputMode="numeric"
                    maxLength={6}
                    value={codigoInput}
                    onChange={(e) => setCodigoInput(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder="000000"
                    className="mt-1 text-center font-mono text-lg tracking-widest"
                    required
                  />
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => void checkOrRequestEntry(true)}
                  >
                    Reenviar código
                  </Button>
                  <Button type="submit" disabled={submittingCode || codigoInput.length !== 6}>
                    {submittingCode ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Confirmar e entrar'}
                  </Button>
                </div>
              </form>
            )}

            {gateState === 'bloqueado' && (
              <div className="space-y-3">
                <Button type="button" onClick={() => void checkOrRequestEntry(false)}>
                  Tentar solicitar novamente
                </Button>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    )
  }

  if (!workspace) return null

  const { vinculo } = workspace
  const allowedTabs: { id: WorkspaceTab; label: string; icon: typeof CalendarDays }[] = []
  if (vinculo.perm_agenda) {
    allowedTabs.push({ id: 'agenda', label: 'Agenda', icon: CalendarDays })
  }
  if (vinculo.perm_pacientes_cadastro) {
    allowedTabs.push({ id: 'pacientes', label: 'Cadastrar pacientes', icon: Users })
  }
  if (vinculo.perm_financeiro) {
    allowedTabs.push({ id: 'financeiro', label: 'Financeiro', icon: Wallet })
  }

  return (
    <div className="space-y-6 pb-12" data-colab-workspace="true">
      {/* Barra superior do modo colaborador/suporte */}
      <Card className="border-blue-200 bg-blue-50/55">
        <CardContent className="p-4 sm:p-5 space-y-3">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="space-y-1 min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone={vinculo.is_suporte_admin ? 'amber' : 'blue'}>
                  {vinculo.is_suporte_admin ? 'Modo Suporte (ADM001)' : `Colaborador (${vinculo.codigo_vinculo})`}
                </Badge>
                <span className="font-display text-base font-bold text-slate-900 break-words">
                  Conta de {vinculo.dono_nome}
                  {vinculo.dono_codigo_id ? ` (${vinculo.dono_codigo_id})` : ''}
                </span>
              </div>
              <p className="inline-flex items-center gap-1.5 text-xs text-slate-600">
                <Lock className="h-3.5 w-3.5 text-blue-700 shrink-0" />
                Prontuário, anotações privadas e documentos clínicos nunca ficam visíveis. Tudo que
                você fizer aparece no histórico do psicólogo.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <div className="flex items-center gap-1.5">
                <Clock className="h-3.5 w-3.5 text-slate-500 shrink-0" />
                <Select
                  aria-label="Meu tempo de inatividade"
                  value={String(vinculo.inatividade_minutos)}
                  disabled={savingInat}
                  onChange={(e) => void handleAlterarInatividade(Number(e.target.value))}
                  className="h-8 w-auto min-w-[165px] bg-white text-xs"
                >
                  {COLAB_INATIVIDADE_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      Inatividade: {opt.label}
                    </option>
                  ))}
                </Select>
              </div>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => navigate(exitPath)}
                className="bg-white"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Sair desta conta
              </Button>
            </div>
          </div>

          {idleWarningSeconds !== null && (
            <Alert tone="warning" title="Tela será encerrada por inatividade">
              Sem atividade detectada. Em {idleWarningSeconds}s esta sessão voltará para login e
              senha. Mova o mouse ou toque na tela para continuar trabalhando.
            </Alert>
          )}
        </CardContent>
      </Card>

      {error && <Alert tone="error">{error}</Alert>}
      {notice && <Alert tone="success">{notice}</Alert>}

      {/* Abas: SOMENTE funções liberadas pelo psicólogo */}
      <div className="flex flex-wrap items-center gap-2">
        {allowedTabs.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            onClick={() => setActiveTab(id)}
            className={cn(
              'inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs sm:text-sm font-semibold transition-all cursor-pointer',
              activeTab === id
                ? 'bg-blue-700 text-white shadow-xs'
                : 'border border-slate-200 bg-white text-slate-600 hover:border-blue-300 hover:text-blue-800',
            )}
          >
            <Icon className="h-4 w-4" />
            {label}
          </button>
        ))}
      </div>

      {/* ABA AGENDA (somente se perm_agenda = true) */}
      {activeTab === 'agenda' && vinculo.perm_agenda && (
        <div className="space-y-5">
          <Card>
            <CardHeader className="border-b border-slate-100 pb-3.5">
              <CardTitle className="text-base">Agendar nova sessão</CardTitle>
            </CardHeader>
            <CardContent className="pt-4">
              <form
                onSubmit={(e) => void handleCriarSessao(e)}
                className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-6 items-end"
              >
                <div className="lg:col-span-2">
                  <Label htmlFor="colab-ses-pac">Paciente</Label>
                  <Select
                    id="colab-ses-pac"
                    value={sesPacId}
                    onChange={(e) => setSesPacId(e.target.value)}
                    required
                    className="mt-1"
                  >
                    <option value="">Escolha o paciente</option>
                    {workspace.pacientes.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.nome} {p.codigo_id ? `(${p.codigo_id})` : ''}
                      </option>
                    ))}
                  </Select>
                </div>
                <div>
                  <Label htmlFor="colab-ses-data">Data</Label>
                  <Input
                    id="colab-ses-data"
                    type="date"
                    value={sesData}
                    onChange={(e) => setSesData(e.target.value)}
                    required
                    className="mt-1"
                  />
                </div>
                <div>
                  <Label htmlFor="colab-ses-hora">Horário</Label>
                  <Input
                    id="colab-ses-hora"
                    type="time"
                    value={sesHora}
                    onChange={(e) => setSesHora(e.target.value)}
                    required
                    className="mt-1"
                  />
                </div>
                <div>
                  <Label htmlFor="colab-ses-mod">Modalidade</Label>
                  <Select
                    id="colab-ses-mod"
                    value={sesModalidade}
                    onChange={(e) => setSesModalidade(e.target.value as 'online' | 'presencial')}
                    className="mt-1"
                  >
                    <option value="online">Online</option>
                    <option value="presencial">Presencial</option>
                  </Select>
                </div>
                <div className="flex gap-2">
                  <div className="w-20">
                    <Label htmlFor="colab-ses-dur">Min</Label>
                    <Input
                      id="colab-ses-dur"
                      type="number"
                      min={15}
                      max={240}
                      value={sesDuracao}
                      onChange={(e) => setSesDuracao(e.target.value)}
                      className="mt-1"
                    />
                  </div>
                  <div className="flex-1">
                    <Label htmlFor="colab-ses-val">Valor</Label>
                    <Input
                      id="colab-ses-val"
                      value={sesValor}
                      onChange={(e) => setSesValor(e.target.value)}
                      placeholder="150,00"
                      className="mt-1"
                    />
                  </div>
                </div>
                <div className="sm:col-span-2 lg:col-span-6 flex justify-end">
                  <Button type="submit" size="sm" disabled={busy}>
                    <Plus className="h-4 w-4" />
                    Agendar sessão
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="border-b border-slate-100 pb-3.5">
              <CardTitle className="text-base">
                Sessões da agenda ({workspace.sessoes.length})
              </CardTitle>
            </CardHeader>
            <CardContent className="pt-4 space-y-2">
              {workspace.sessoes.length === 0 ? (
                <p className="py-6 text-center text-sm text-slate-500">Nenhuma sessão na agenda.</p>
              ) : (
                workspace.sessoes.slice(0, 40).map((s) => {
                  const pac = pacientesMap.get(s.paciente_id)
                  const st = STATUS_LABELS[s.status] ?? { label: s.status, tone: 'slate' as const }
                  return (
                    <div
                      key={s.id}
                      className="flex flex-col gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="space-y-0.5 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-xs font-bold text-blue-900">
                            {formatShortDatePtBr(s.data_hora)} às {formatTimePtBr(s.data_hora)}
                          </span>
                          <span className="text-sm font-semibold text-slate-900 break-words">
                            {pac?.nome || 'Paciente'}
                          </span>
                          {pac?.codigo_id && (
                            <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-600">
                              {pac.codigo_id}
                            </span>
                          )}
                          <Badge tone={st.tone}>{st.label}</Badge>
                        </div>
                        <p className="text-xs text-slate-500">
                          {s.duracao_minutos} min · {s.modalidade === 'online' ? 'Online' : 'Presencial'}
                        </p>
                      </div>
                      <Select
                        aria-label="Alterar status da sessão"
                        value={s.status}
                        onChange={async (e) => {
                          if (!vinculoId) return
                          try {
                            await atualizarSessaoComoColaborador({
                              vinculoId,
                              sessao_id: s.id,
                              status: e.target.value,
                            })
                            setNotice('Status atualizado e registrado no histórico do psicólogo.')
                            await loadWorkspaceData()
                          } catch (err) {
                            setError(err instanceof Error ? err.message : 'Erro ao atualizar status.')
                          }
                        }}
                        className="h-8 w-auto min-w-[160px] text-xs"
                      >
                        <option value="agendada">Agendada</option>
                        <option value="confirmada">Confirmada</option>
                        <option value="realizada">Realizada</option>
                        <option value="falta">Falta</option>
                        <option value="remarcada">Remarcada</option>
                        <option value="cancelada">Cancelada</option>
                      </Select>
                    </div>
                  )
                })
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {/* ABA CADASTRAR PACIENTES (somente dados básicos, ZERO prontuário) */}
      {activeTab === 'pacientes' && vinculo.perm_pacientes_cadastro && (
        <div className="space-y-5">
          <Card>
            <CardHeader className="border-b border-slate-100 pb-3.5">
              <CardTitle className="flex items-center gap-2 text-base">
                <UserPlus className="h-4 w-4 text-blue-700" />
                Cadastrar novo paciente (somente dados básicos)
              </CardTitle>
              <CardDescription>
                Apenas identificação e contato. Anamnese e prontuário ficam exclusivos do psicólogo.
              </CardDescription>
            </CardHeader>
            <CardContent className="pt-4">
              <form
                onSubmit={(e) => void handleSalvarPaciente(e)}
                className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5 items-end"
              >
                <div className="lg:col-span-2">
                  <Label htmlFor="colab-pac-nome">Nome completo</Label>
                  <Input
                    id="colab-pac-nome"
                    value={pacNome}
                    onChange={(e) => setPacNome(e.target.value)}
                    required
                    className="mt-1"
                  />
                </div>
                <div>
                  <Label htmlFor="colab-pac-whats">WhatsApp / Telefone</Label>
                  <Input
                    id="colab-pac-whats"
                    value={pacWhatsapp}
                    onChange={(e) => setPacWhatsapp(e.target.value)}
                    placeholder="(11) 99999-9999"
                    className="mt-1"
                  />
                </div>
                <div>
                  <Label htmlFor="colab-pac-email">E-mail</Label>
                  <Input
                    id="colab-pac-email"
                    type="email"
                    value={pacEmail}
                    onChange={(e) => setPacEmail(e.target.value)}
                    className="mt-1"
                  />
                </div>
                <div className="flex gap-2">
                  <div className="flex-1">
                    <Label htmlFor="colab-pac-cpf">CPF</Label>
                    <Input
                      id="colab-pac-cpf"
                      value={pacCpf}
                      onChange={(e) => setPacCpf(e.target.value)}
                      className="mt-1"
                    />
                  </div>
                  <div className="w-24">
                    <Label htmlFor="colab-pac-val">Sessão</Label>
                    <Input
                      id="colab-pac-val"
                      value={pacValor}
                      onChange={(e) => setPacValor(e.target.value)}
                      placeholder="150,00"
                      className="mt-1"
                    />
                  </div>
                </div>
                <div className="sm:col-span-2 lg:col-span-5 flex justify-end">
                  <Button type="submit" size="sm" disabled={busy}>
                    <UserPlus className="h-4 w-4" />
                    Cadastrar paciente
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="border-b border-slate-100 pb-3.5">
              <CardTitle className="text-base">
                Pacientes cadastrados ({workspace.pacientes.length})
              </CardTitle>
            </CardHeader>
            <CardContent className="pt-4 space-y-2">
              {workspace.pacientes.map((p) => (
                <div
                  key={p.id}
                  className="flex flex-col gap-1 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="flex flex-wrap items-center gap-2 min-w-0">
                    <span className="font-semibold text-sm text-slate-900 break-words">{p.nome}</span>
                    {p.codigo_id && (
                      <span className="rounded bg-blue-50 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-blue-800">
                        {p.codigo_id}
                      </span>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500">
                    {p.whatsapp || p.telefone ? <span>{p.whatsapp || p.telefone}</span> : <span>Sem telefone</span>}
                    {p.email && <span>{p.email}</span>}
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      )}

      {/* ABA FINANCEIRO (somente entradas e saídas, ZERO prontuário) */}
      {activeTab === 'financeiro' && vinculo.perm_financeiro && (
        <div className="space-y-5">
          <Card>
            <CardHeader className="border-b border-slate-100 pb-3.5">
              <CardTitle className="text-base">Registrar entrada ou saída financeira</CardTitle>
            </CardHeader>
            <CardContent className="pt-4">
              <form
                onSubmit={(e) => void handleCriarTransacao(e)}
                className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5 items-end"
              >
                <div>
                  <Label htmlFor="colab-tx-tipo">Tipo</Label>
                  <Select
                    id="colab-tx-tipo"
                    value={txTipo}
                    onChange={(e) => setTxTipo(e.target.value as 'receita' | 'despesa')}
                    className="mt-1"
                  >
                    <option value="receita">Entrada (Receita)</option>
                    <option value="despesa">Saída (Despesa)</option>
                  </Select>
                </div>
                <div className="lg:col-span-2">
                  <Label htmlFor="colab-tx-desc">Descrição</Label>
                  <Input
                    id="colab-tx-desc"
                    value={txDescricao}
                    onChange={(e) => setTxDescricao(e.target.value)}
                    placeholder="Ex.: Aluguel da sala ou pagamento de sessão"
                    required
                    className="mt-1"
                  />
                </div>
                <div>
                  <Label htmlFor="colab-tx-val">Valor (R$)</Label>
                  <Input
                    id="colab-tx-val"
                    value={txValor}
                    onChange={(e) => setTxValor(e.target.value)}
                    placeholder="150,00"
                    required
                    className="mt-1"
                  />
                </div>
                <div className="flex gap-2">
                  <div className="flex-1">
                    <Label htmlFor="colab-tx-data">Data</Label>
                    <Input
                      id="colab-tx-data"
                      type="date"
                      value={txData}
                      onChange={(e) => setTxData(e.target.value)}
                      className="mt-1"
                    />
                  </div>
                  <div className="w-28">
                    <Label htmlFor="colab-tx-st">Status</Label>
                    <Select
                      id="colab-tx-st"
                      value={txStatus}
                      onChange={(e) => setTxStatus(e.target.value as 'pago' | 'pendente')}
                      className="mt-1"
                    >
                      <option value="pago">Pago</option>
                      <option value="pendente">Pendente</option>
                    </Select>
                  </div>
                </div>
                <div className="sm:col-span-2 lg:col-span-5 flex justify-end">
                  <Button type="submit" size="sm" disabled={busy}>
                    <Plus className="h-4 w-4" />
                    Registrar movimentação
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>

          {/* Sessões com pagamento pendente */}
          <Card>
            <CardHeader className="border-b border-slate-100 pb-3.5">
              <CardTitle className="text-base">Sessões pendentes de pagamento</CardTitle>
            </CardHeader>
            <CardContent className="pt-4 space-y-2">
              {workspace.sessoes_financeiro.filter(
                (s) => s.status_pagamento === 'pendente' && Number(s.valor ?? 0) > 0 && s.status !== 'cancelada',
              ).length === 0 ? (
                <p className="py-4 text-center text-sm text-slate-500">
                  Nenhuma sessão pendente encontrada.
                </p>
              ) : (
                workspace.sessoes_financeiro
                  .filter(
                    (s) =>
                      s.status_pagamento === 'pendente' &&
                      Number(s.valor ?? 0) > 0 &&
                      s.status !== 'cancelada',
                  )
                  .slice(0, 20)
                  .map((s) => {
                    const pac = pacientesMap.get(s.paciente_id)
                    return (
                      <div
                        key={s.id}
                        className="flex flex-col gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div className="text-xs sm:text-sm min-w-0">
                          <span className="font-semibold text-slate-900">
                            {pac?.nome || 'Paciente'}
                          </span>
                          {pac?.codigo_id && (
                            <span className="ml-1.5 rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] text-slate-600">
                              {pac.codigo_id}
                            </span>
                          )}
                          <span className="text-slate-500">
                            {' '}
                            · {formatShortDatePtBr(s.data_hora)} ·{' '}
                            <strong>{formatCurrency(Number(s.valor ?? 0))}</strong>
                          </span>
                        </div>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={busy}
                          onClick={async () => {
                            if (!vinculoId) return
                            setBusy(true)
                            try {
                              await marcarSessaoPagaComoColaborador({
                                vinculoId,
                                sessao_id: s.id,
                                forma_pagamento: 'pix',
                              })
                              setNotice('Pagamento registrado e avisado ao psicólogo.')
                              await loadWorkspaceData()
                            } catch (err) {
                              setError(err instanceof Error ? err.message : 'Erro ao marcar pago.')
                            } finally {
                              setBusy(false)
                            }
                          }}
                          className="border-emerald-200 text-emerald-700 hover:bg-emerald-50"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Marcar paga
                        </Button>
                      </div>
                    )
                  })
              )}
            </CardContent>
          </Card>

          {/* Lançamentos financeiros */}
          <Card>
            <CardHeader className="border-b border-slate-100 pb-3.5">
              <CardTitle className="text-base">
                Últimos lançamentos ({workspace.transacoes.length})
              </CardTitle>
            </CardHeader>
            <CardContent className="pt-4 space-y-2">
              {workspace.transacoes.length === 0 ? (
                <p className="py-4 text-center text-sm text-slate-500">Nenhum lançamento recente.</p>
              ) : (
                workspace.transacoes.slice(0, 30).map((t) => (
                  <div
                    key={t.id}
                    className="flex flex-col gap-1 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900 break-words">
                        {t.descricao}
                      </p>
                      <p className="text-xs text-slate-500">
                        {t.data_vencimento} · {t.status}
                      </p>
                    </div>
                    <span
                      className={cn(
                        'font-display text-sm font-bold tabular-nums shrink-0',
                        t.tipo === 'receita' ? 'text-emerald-700' : 'text-rose-700',
                      )}
                    >
                      {t.tipo === 'receita' ? '+' : '-'} {formatCurrency(Number(t.valor ?? 0))}
                    </span>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  )
}
