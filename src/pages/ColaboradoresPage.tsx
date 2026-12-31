import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  Copy,
  History,
  KeyRound,
  Loader2,
  Lock,
  PauseCircle,
  PlayCircle,
  RefreshCw,
  ShieldCheck,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
} from 'lucide-react'
import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Badge, Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input, Label, Select } from '@/components/ui/input'
import {
  atualizarConfigColaborador,
  COLAB_INATIVIDADE_OPTIONS,
  COLAB_LIBERACAO_PERIODO_OPTIONS,
  COLAB_MODO_ENTRADA_OPTIONS,
  convidarColaborador,
  gerarCodigoManualDono,
  marcarNotificacoesColabLidas,
  obterPainelColaboradores,
  responderConviteColaborador,
  responderSolicitacaoEntrada,
  type ColabModoEntrada,
  type ColabPainelResponse,
  type ColabVinculoItem,
} from '@/lib/colaboradoresApi'
import { formatShortDatePtBr, formatTimePtBr } from '@/lib/utils'

function formatInatShort(min: number): string {
  if (min === 0) return 'Nunca'
  return `${min} min`
}

function formatPeriodoShort(min: number): string {
  if (min === 0) return 'Nunca'
  if (min < 60) return `${min} min`
  const h = Math.round(min / 60)
  return h === 1 ? '1 hora' : `${h} horas`
}

function modoEntradaLabel(modo: ColabModoEntrada): string {
  if (modo === 'livre_com_aviso') return 'Livre com aviso'
  if (modo === 'codigo_email_celular') return 'Código (e-mail/celular)'
  return 'Aprovação no sistema'
}

export function ColaboradoresPage() {
  const navigate = useNavigate()
  const [painel, setPainel] = useState<ColabPainelResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [copiedMyId, setCopiedMyId] = useState(false)

  // Formulário de novo convite (padrões seguros: NUNCA começa com "Nunca")
  const [identificador, setIdentificador] = useState('')
  const [permAgenda, setPermAgenda] = useState(true)
  const [permPacientes, setPermPacientes] = useState(false)
  const [permFinanceiro, setPermFinanceiro] = useState(false)
  const [modoEntrada, setModoEntrada] = useState<ColabModoEntrada>('aprovacao_sistema')
  const [liberacaoPeriodoMin, setLiberacaoPeriodoMin] = useState<number>(120)
  const [inatividadeMin, setInatividadeMin] = useState<number>(15)
  const [inviting, setInviting] = useState(false)

  // Edição inline de colaborador existente
  const [expandedColabId, setExpandedColabId] = useState<string | null>(null)
  const [editDraft, setEditDraft] = useState<{
    perm_agenda: boolean
    perm_pacientes_cadastro: boolean
    perm_financeiro: boolean
    modo_entrada: ColabModoEntrada
    liberacao_periodo_minutos: number
    inatividade_minutos: number
  } | null>(null)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [solPeriodMap, setSolPeriodMap] = useState<Record<string, number>>({})
  const [manualCodes, setManualCodes] = useState<Record<string, string>>({})

  const loadPainel = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await obterPainelColaboradores()
      setPainel(res)
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Não foi possível carregar os colaboradores agora.',
      )
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadPainel()
  }, [loadPainel])

  function openColabEditor(item: ColabVinculoItem) {
    if (expandedColabId === item.id) {
      setExpandedColabId(null)
      setEditDraft(null)
      return
    }
    setExpandedColabId(item.id)
    setEditDraft({
      perm_agenda: item.perm_agenda,
      perm_pacientes_cadastro: item.perm_pacientes_cadastro,
      perm_financeiro: item.perm_financeiro,
      modo_entrada: item.modo_entrada,
      liberacao_periodo_minutos: item.liberacao_periodo_minutos,
      inatividade_minutos: item.inatividade_minutos,
    })
  }

  async function handleConvidar(e: FormEvent) {
    e.preventDefault()
    if (inviting) return
    setError(null)
    setNotice(null)
    if (!identificador.trim()) {
      setError('Digite o ID (ex.: ADM001, PSI002) ou o e-mail do colaborador.')
      return
    }
    if (!permAgenda && !permPacientes && !permFinanceiro) {
      setError('Marque pelo menos uma função para liberar ao colaborador.')
      return
    }
    setInviting(true)
    try {
      const res = await convidarColaborador({
        identificador: identificador.trim(),
        perm_agenda: permAgenda,
        perm_pacientes_cadastro: permPacientes,
        perm_financeiro: permFinanceiro,
        modo_entrada: modoEntrada,
        liberacao_periodo_minutos: liberacaoPeriodoMin,
        inatividade_minutos: inatividadeMin,
      })
      setNotice(res.mensagem)
      setIdentificador('')
      await loadPainel()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível enviar o convite.')
    } finally {
      setInviting(false)
    }
  }

  async function handleResponderConvite(vinculoId: string, aceitar: boolean) {
    if (busyId) return
    setBusyId(vinculoId)
    setError(null)
    setNotice(null)
    try {
      const res = await responderConviteColaborador(vinculoId, aceitar)
      setNotice(res.mensagem)
      await loadPainel()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível responder ao convite.')
    } finally {
      setBusyId(null)
    }
  }

  async function handleSalvarEdicao(vinculoId: string) {
    if (!editDraft || busyId) return
    setBusyId(vinculoId)
    setError(null)
    setNotice(null)
    try {
      const res = await atualizarConfigColaborador({
        vinculoId,
        ...editDraft,
      })
      setNotice(res.mensagem)
      setExpandedColabId(null)
      setEditDraft(null)
      await loadPainel()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível atualizar as configurações.')
    } finally {
      setBusyId(null)
    }
  }

  async function handleAlterarStatus(
    item: ColabVinculoItem,
    nextStatus: 'ativo' | 'pausado' | 'removido',
  ) {
    if (busyId) return
    if (
      nextStatus === 'removido' &&
      !window.confirm(
        `Remover ${item.nome_exibicao || item.convidado_email}? O acesso termina na hora.`,
      )
    ) {
      return
    }
    setBusyId(item.id)
    setError(null)
    setNotice(null)
    try {
      const res = await atualizarConfigColaborador({ vinculoId: item.id, status: nextStatus })
      setNotice(res.mensagem)
      await loadPainel()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível alterar o status agora.')
    } finally {
      setBusyId(null)
    }
  }

  async function handleResponderSolicitacao(solId: string, aprovar: boolean, defaultPeriod: number) {
    if (busyId) return
    setBusyId(solId)
    setError(null)
    setNotice(null)
    try {
      const res = await responderSolicitacaoEntrada({
        solicitacaoId: solId,
        aprovar,
        periodo_minutos: solPeriodMap[solId] ?? defaultPeriod,
      })
      setNotice(res.mensagem)
      await loadPainel()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível responder à solicitação.')
    } finally {
      setBusyId(null)
    }
  }

  async function handleGerarCodigo(solId: string) {
    if (busyId) return
    setBusyId(solId)
    try {
      const res = await gerarCodigoManualDono(solId)
      setManualCodes((prev) => ({ ...prev, [solId]: res.codigo }))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível gerar o código agora.')
    } finally {
      setBusyId(null)
    }
  }

  async function handleMarcarLidas() {
    try {
      await marcarNotificacoesColabLidas()
      await loadPainel()
    } catch {
      // ignora
    }
  }

  if (loading && !painel) {
    return (
      <div className="flex min-h-[260px] items-center justify-center gap-2 text-sm text-slate-500">
        <Loader2 className="h-5 w-5 animate-spin text-blue-700" />
        Carregando colaboradores...
      </div>
    )
  }

  const meuCodigo = painel?.meu_perfil.codigo_id || ''

  return (
    <div className="space-y-6 pb-12">
      {/* Cabeçalho com ID pessoal imutável */}
      <Card>
        <CardContent className="p-5 sm:p-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-display text-xl font-bold text-slate-900">Colaboradores</h2>
              <Badge tone="emerald">Acesso gratuito</Badge>
            </div>
            <p className="text-xs sm:text-sm text-slate-600 max-w-2xl">
              Convide alguém de confiança (ou o suporte oficial) pelo ID ou e-mail e escolha função
              por função o que pode ver e mexer. Prontuário nunca fica visível.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {meuCodigo && (
              <div className="inline-flex items-center gap-2 rounded-xl border border-blue-200 bg-blue-50 px-3.5 py-2">
                <span className="text-xs font-medium text-blue-900">Seu ID:</span>
                <span className="font-mono text-sm font-bold text-blue-950">{meuCodigo}</span>
                <button
                  type="button"
                  onClick={() => {
                    void navigator.clipboard?.writeText(meuCodigo)
                    setCopiedMyId(true)
                    window.setTimeout(() => setCopiedMyId(false), 2000)
                  }}
                  className="inline-flex items-center gap-1 rounded-lg bg-white px-2 py-0.5 text-[11px] font-semibold text-blue-700 ring-1 ring-blue-200 hover:bg-blue-50 cursor-pointer"
                >
                  {copiedMyId ? <Check className="h-3 w-3 text-emerald-600" /> : <Copy className="h-3 w-3" />}
                  {copiedMyId ? 'Copiado' : 'Copiar'}
                </button>
              </div>
            )}
            <Button type="button" size="sm" variant="outline" onClick={() => void loadPainel()}>
              <RefreshCw className="h-3.5 w-3.5" />
              Atualizar
            </Button>
          </div>
        </CardContent>
      </Card>

      {error && <Alert tone="error">{error}</Alert>}
      {notice && <Alert tone="success">{notice}</Alert>}

      {/* Aviso de sigilo absoluto */}
      <div className="flex items-start gap-3 rounded-2xl border border-blue-200/80 bg-blue-50/50 px-4 py-3 text-xs text-slate-700">
        <Lock className="mt-0.5 h-4 w-4 shrink-0 text-blue-700" />
        <p className="leading-relaxed">
          <strong>Sigilo protegido:</strong> prontuário, anotações privadas, evoluções e documentos
          clínicos nunca aparecem para colaboradores, secretária, colegas de clínica ou suporte, nem
          como opção. O ID serve apenas para convite e localização, nunca como senha ou chave de
          entrada.
        </p>
      </div>

      {/* Solicitações de entrada pendentes */}
      {painel && painel.solicitacoes_pendentes.length > 0 && (
        <Card className="border-amber-300 bg-amber-50/55">
          <CardHeader className="border-b border-amber-200/80 pb-3.5">
            <CardTitle className="flex items-center gap-2 text-base text-amber-950">
              <ShieldCheck className="h-5 w-5 text-amber-600" />
              Solicitações de entrada aguardando sua aprovação ({painel.solicitacoes_pendentes.length})
            </CardTitle>
          </CardHeader>
          <CardContent className="pt-4 space-y-3">
            {painel.solicitacoes_pendentes.map((sol) => {
              const isBusy = busyId === sol.id
              const periodoVal = solPeriodMap[sol.id] ?? sol.periodo_minutos_solicitado ?? 120
              return (
                <div
                  key={sol.id}
                  className="flex flex-col gap-3 rounded-2xl border border-amber-200 bg-white p-4 lg:flex-row lg:items-center lg:justify-between"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-slate-900">{sol.colaborador_nome}</span>
                      {sol.colaborador_codigo_id && (
                        <Badge tone="blue">{sol.colaborador_codigo_id}</Badge>
                      )}
                      {sol.is_suporte_admin && <Badge tone="amber">Suporte oficial</Badge>}
                    </div>
                    <p className="text-xs text-slate-600">{sol.motivo}</p>
                    {manualCodes[sol.id] && (
                      <p className="text-xs font-semibold text-blue-900">
                        Código de 6 dígitos:{' '}
                        <span className="font-mono text-sm tracking-widest">
                          {manualCodes[sol.id]}
                        </span>
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <Select
                      value={String(periodoVal)}
                      onChange={(e) =>
                        setSolPeriodMap((prev) => ({ ...prev, [sol.id]: Number(e.target.value) }))
                      }
                      className="h-9 w-auto min-w-[180px] text-xs"
                    >
                      {COLAB_LIBERACAO_PERIODO_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </Select>
                    {sol.tipo === 'codigo_email_celular' && (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={isBusy}
                        onClick={() => void handleGerarCodigo(sol.id)}
                      >
                        <KeyRound className="h-3.5 w-3.5" />
                        Ver código
                      </Button>
                    )}
                    <Button
                      type="button"
                      size="sm"
                      disabled={isBusy}
                      onClick={() => void handleResponderSolicitacao(sol.id, true, periodoVal)}
                      className="bg-emerald-600 hover:bg-emerald-700 text-white"
                    >
                      {isBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : 'Aprovar'}
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={isBusy}
                      onClick={() => void handleResponderSolicitacao(sol.id, false, periodoVal)}
                      className="border-rose-200 text-rose-700 hover:bg-rose-50"
                    >
                      Recusar
                    </Button>
                  </div>
                </div>
              )
            })}
          </CardContent>
        </Card>
      )}

      {/* Convites recebidos (aceite dos dois lados) */}
      {painel && painel.convites_recebidos.length > 0 && (
        <Card className="border-blue-200 bg-blue-50/45">
          <CardHeader className="border-b border-blue-200/70 pb-3.5">
            <CardTitle className="flex items-center gap-2 text-base text-blue-950">
              <UserCheck className="h-5 w-5 text-blue-700" />
              Convites recebidos para você colaborar ({painel.convites_recebidos.length})
            </CardTitle>
            <CardDescription>
              O acesso só começa depois que você aceitar o convite.
            </CardDescription>
          </CardHeader>
          <CardContent className="pt-4 space-y-3">
            {painel.convites_recebidos.map((conv) => {
              const isBusy = busyId === conv.id
              return (
                <div
                  key={conv.id}
                  className="flex flex-col gap-3 rounded-2xl border border-blue-200/80 bg-white p-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-slate-900">{conv.dono_nome}</span>
                      {conv.dono_codigo_id && <Badge tone="blue">{conv.dono_codigo_id}</Badge>}
                      <Badge tone="slate">{conv.codigo_vinculo}</Badge>
                    </div>
                    <p className="text-xs text-slate-600">
                      Funções liberadas:{' '}
                      {[
                        conv.perm_agenda && 'Agenda',
                        conv.perm_pacientes_cadastro && 'Cadastro de pacientes',
                        conv.perm_financeiro && 'Financeiro',
                      ]
                        .filter(Boolean)
                        .join(', ')}
                      {' · '}Entrada: {modoEntradaLabel(conv.modo_entrada)}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <Button
                      type="button"
                      size="sm"
                      disabled={isBusy}
                      onClick={() => void handleResponderConvite(conv.id, true)}
                      className="bg-emerald-600 hover:bg-emerald-700 text-white"
                    >
                      {isBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : 'Aceitar convite'}
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={isBusy}
                      onClick={() => void handleResponderConvite(conv.id, false)}
                      className="border-rose-200 text-rose-700 hover:bg-rose-50"
                    >
                      Recusar
                    </Button>
                  </div>
                </div>
              )
            })}
          </CardContent>
        </Card>
      )}

      {/* Contas em que você colabora */}
      {painel && painel.contas_que_colaboro.length > 0 && (
        <Card>
          <CardHeader className="border-b border-slate-100 pb-3.5">
            <CardTitle className="flex items-center gap-2 text-base">
              <Users className="h-5 w-5 text-blue-700" />
              Contas em que você colabora ({painel.contas_que_colaboro.length})
            </CardTitle>
          </CardHeader>
          <CardContent className="pt-4 space-y-3">
            {painel.contas_que_colaboro.map((item) => (
              <div
                key={item.id}
                className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-slate-50/50 p-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-slate-900">{item.dono_nome}</span>
                    {item.dono_codigo_id && <Badge tone="blue">{item.dono_codigo_id}</Badge>}
                    <Badge tone={item.status === 'ativo' ? 'emerald' : 'amber'}>
                      {item.status === 'ativo' ? 'Ativo' : 'Pausado'}
                    </Badge>
                  </div>
                  <p className="text-xs text-slate-600">
                    Funções:{' '}
                    {[
                      item.perm_agenda && 'Agenda',
                      item.perm_pacientes_cadastro && 'Cadastro de pacientes',
                      item.perm_financeiro && 'Financeiro',
                    ]
                      .filter(Boolean)
                      .join(', ')}
                    {' · '}Inatividade: {formatInatShort(item.inatividade_minutos)}
                  </p>
                </div>

                <Button
                  type="button"
                  size="sm"
                  disabled={item.status !== 'ativo'}
                  onClick={() => navigate(`/colaboradores/workspace/${item.id}`)}
                >
                  {item.acesso_valido_agora ? 'Entrar na conta' : 'Solicitar entrada'}
                </Button>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {/* Formulário: Convidar colaborador */}
      <Card>
        <CardHeader className="border-b border-slate-100 pb-4">
          <CardTitle className="flex items-center gap-2 text-base sm:text-lg">
            <UserPlus className="h-5 w-5 text-blue-700" />
            Convidar colaborador
          </CardTitle>
          <CardDescription>
            Convide pelo ID (ex.: ADM001, PSI002) ou e-mail. O colaborador só entra após aceitar.
          </CardDescription>
        </CardHeader>
        <CardContent className="pt-5">
          <form onSubmit={(e) => void handleConvidar(e)} className="space-y-5">
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Label htmlFor="colab-identificador">ID ou e-mail do colaborador</Label>
                <button
                  type="button"
                  onClick={() => setIdentificador('ADM001')}
                  className="text-xs font-semibold text-blue-700 hover:underline cursor-pointer"
                >
                  Usar ID do Suporte oficial (ADM001)
                </button>
              </div>
              <Input
                id="colab-identificador"
                value={identificador}
                onChange={(e) => setIdentificador(e.target.value)}
                placeholder="Ex.: ADM001, PSI002 ou email@exemplo.com"
                required
              />
            </div>

            <div className="space-y-2">
              <Label>Funções liberadas (o que não for marcado nem aparece para ele)</Label>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                <label className="flex items-start gap-2.5 rounded-xl border border-slate-200 bg-white p-3 cursor-pointer hover:border-blue-300">
                  <input
                    type="checkbox"
                    checked={permAgenda}
                    onChange={(e) => setPermAgenda(e.target.checked)}
                    className="mt-0.5 h-4 w-4 rounded border-slate-300 text-blue-700"
                  />
                  <span className="text-xs text-slate-700">
                    <strong className="block text-slate-900">Agenda</strong>
                    Ver, agendar e atualizar status de sessões.
                  </span>
                </label>

                <label className="flex items-start gap-2.5 rounded-xl border border-slate-200 bg-white p-3 cursor-pointer hover:border-blue-300">
                  <input
                    type="checkbox"
                    checked={permPacientes}
                    onChange={(e) => setPermPacientes(e.target.checked)}
                    className="mt-0.5 h-4 w-4 rounded border-slate-300 text-blue-700"
                  />
                  <span className="text-xs text-slate-700">
                    <strong className="block text-slate-900">Cadastrar pacientes</strong>
                    Dados básicos de contato, sem anamnese nem prontuário.
                  </span>
                </label>

                <label className="flex items-start gap-2.5 rounded-xl border border-slate-200 bg-white p-3 cursor-pointer hover:border-blue-300">
                  <input
                    type="checkbox"
                    checked={permFinanceiro}
                    onChange={(e) => setPermFinanceiro(e.target.checked)}
                    className="mt-0.5 h-4 w-4 rounded border-slate-300 text-blue-700"
                  />
                  <span className="text-xs text-slate-700">
                    <strong className="block text-slate-900">Entradas e saídas</strong>
                    Lançamentos financeiros e marcar sessões pagas.
                  </span>
                </label>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
              <div>
                <Label htmlFor="colab-modo-entrada">Liberação de entrada</Label>
                <Select
                  id="colab-modo-entrada"
                  value={modoEntrada}
                  onChange={(e) => setModoEntrada(e.target.value as ColabModoEntrada)}
                  className="mt-1"
                >
                  {COLAB_MODO_ENTRADA_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </Select>
                <p className="mt-1 text-[11px] text-slate-500">
                  {COLAB_MODO_ENTRADA_OPTIONS.find((o) => o.value === modoEntrada)?.desc}
                </p>
              </div>

              <div>
                <Label htmlFor="colab-tempo-inatividade">
                  Inatividade (volta para login e senha)
                </Label>
                <Select
                  id="colab-tempo-inatividade"
                  value={String(inatividadeMin)}
                  onChange={(e) => setInatividadeMin(Number(e.target.value))}
                  className="mt-1"
                >
                  {COLAB_INATIVIDADE_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </Select>
                <p className="mt-1 text-[11px] text-slate-500">
                  Se o colaborador alterar este tempo, você recebe aviso por e-mail e no sistema.
                </p>
              </div>

              <div>
                <Label htmlFor="colab-tempo-liberacao">
                  Tempo até precisar de nova liberação
                </Label>
                <Select
                  id="colab-tempo-liberacao"
                  value={String(liberacaoPeriodoMin)}
                  onChange={(e) => setLiberacaoPeriodoMin(Number(e.target.value))}
                  className="mt-1"
                >
                  {COLAB_LIBERACAO_PERIODO_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </Select>
                <p className="mt-1 text-[11px] text-slate-500">
                  Evita travar o colaborador enquanto você está em atendimento.
                </p>
              </div>
            </div>

            <div className="flex justify-end">
              <Button type="submit" disabled={inviting}>
                {inviting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Enviando convite...
                  </>
                ) : (
                  <>
                    <UserPlus className="h-4 w-4" />
                    Enviar convite
                  </>
                )}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {/* Meus colaboradores */}
      <Card>
        <CardHeader className="border-b border-slate-100 pb-4">
          <CardTitle className="flex items-center gap-2 text-base sm:text-lg">
            <Users className="h-5 w-5 text-blue-700" />
            Seus colaboradores ({painel?.meus_colaboradores.length ?? 0})
          </CardTitle>
          <CardDescription>
            Ajuste permissões, liberação de entrada, tempos ou pause/remova na hora.
          </CardDescription>
        </CardHeader>
        <CardContent className="pt-4 space-y-3">
          {!painel || painel.meus_colaboradores.length === 0 ? (
            <p className="py-6 text-center text-sm text-slate-500">
              Você ainda não adicionou nenhum colaborador.
            </p>
          ) : (
            painel.meus_colaboradores.map((item) => {
              const isExpanded = expandedColabId === item.id
              const isBusy = busyId === item.id
              const statusTone =
                item.status === 'ativo'
                  ? 'emerald'
                  : item.status === 'convite_pendente'
                    ? 'blue'
                    : item.status === 'pausado'
                      ? 'amber'
                      : 'slate'
              const statusLabel =
                item.status === 'ativo'
                  ? 'Ativo'
                  : item.status === 'convite_pendente'
                    ? 'Aguardando aceite'
                    : item.status === 'pausado'
                      ? 'Pausado'
                      : 'Recusado'

              return (
                <div
                  key={item.id}
                  className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3"
                >
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold text-slate-900 break-words">
                          {item.nome_exibicao}
                        </span>
                        <Badge tone={statusTone}>{statusLabel}</Badge>
                        <Badge tone="slate">{item.codigo_vinculo}</Badge>
                        {item.colab_codigo_id && <Badge tone="blue">{item.colab_codigo_id}</Badge>}
                        {item.is_suporte_admin && <Badge tone="amber">Suporte oficial</Badge>}
                      </div>
                      <p className="text-xs text-slate-500 break-words">
                        {item.email_exibicao} · Funções:{' '}
                        {[
                          item.perm_agenda && 'Agenda',
                          item.perm_pacientes_cadastro && 'Cadastro de pacientes',
                          item.perm_financeiro && 'Financeiro',
                        ]
                          .filter(Boolean)
                          .join(', ')}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        Entrada: {modoEntradaLabel(item.modo_entrada)} · Inatividade:{' '}
                        {formatInatShort(item.inatividade_minutos)} · Nova liberação:{' '}
                        {formatPeriodoShort(item.liberacao_periodo_minutos)}
                        {item.acesso_valido_agora && ' · Sessão liberada agora'}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => openColabEditor(item)}
                      >
                        {isExpanded ? (
                          <>
                            <ChevronUp className="h-3.5 w-3.5" />
                            Fechar
                          </>
                        ) : (
                          <>
                            <ChevronDown className="h-3.5 w-3.5" />
                            Configurar
                          </>
                        )}
                      </Button>

                      {item.status === 'ativo' && (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={isBusy}
                          onClick={() => void handleAlterarStatus(item, 'pausado')}
                          className="border-amber-200 text-amber-800 hover:bg-amber-50"
                        >
                          <PauseCircle className="h-3.5 w-3.5" />
                          Pausar
                        </Button>
                      )}

                      {item.status === 'pausado' && (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={isBusy}
                          onClick={() => void handleAlterarStatus(item, 'ativo')}
                          className="border-emerald-200 text-emerald-700 hover:bg-emerald-50"
                        >
                          <PlayCircle className="h-3.5 w-3.5" />
                          Reativar
                        </Button>
                      )}

                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={isBusy}
                        onClick={() => void handleAlterarStatus(item, 'removido')}
                        className="border-rose-200 text-rose-700 hover:bg-rose-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Remover
                      </Button>
                    </div>
                  </div>

                  {isExpanded && editDraft && (
                    <div className="border-t border-slate-100 pt-3.5 space-y-4">
                      <div className="flex flex-wrap gap-4 text-xs">
                        <label className="inline-flex items-center gap-2 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={editDraft.perm_agenda}
                            onChange={(e) =>
                              setEditDraft({ ...editDraft, perm_agenda: e.target.checked })
                            }
                            className="h-4 w-4 rounded border-slate-300 text-blue-700"
                          />
                          Agenda
                        </label>
                        <label className="inline-flex items-center gap-2 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={editDraft.perm_pacientes_cadastro}
                            onChange={(e) =>
                              setEditDraft({
                                ...editDraft,
                                perm_pacientes_cadastro: e.target.checked,
                              })
                            }
                            className="h-4 w-4 rounded border-slate-300 text-blue-700"
                          />
                          Cadastrar pacientes
                        </label>
                        <label className="inline-flex items-center gap-2 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={editDraft.perm_financeiro}
                            onChange={(e) =>
                              setEditDraft({ ...editDraft, perm_financeiro: e.target.checked })
                            }
                            className="h-4 w-4 rounded border-slate-300 text-blue-700"
                          />
                          Entradas e saídas financeiras
                        </label>
                      </div>

                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                        <div>
                          <Label>Liberação de entrada</Label>
                          <Select
                            value={editDraft.modo_entrada}
                            onChange={(e) =>
                              setEditDraft({
                                ...editDraft,
                                modo_entrada: e.target.value as ColabModoEntrada,
                              })
                            }
                            className="mt-1 h-9 text-xs"
                          >
                            {COLAB_MODO_ENTRADA_OPTIONS.map((opt) => (
                              <option key={opt.value} value={opt.value}>
                                {opt.label}
                              </option>
                            ))}
                          </Select>
                        </div>

                        <div>
                          <Label>Tempo de inatividade</Label>
                          <Select
                            value={String(editDraft.inatividade_minutos)}
                            onChange={(e) =>
                              setEditDraft({
                                ...editDraft,
                                inatividade_minutos: Number(e.target.value),
                              })
                            }
                            className="mt-1 h-9 text-xs"
                          >
                            {COLAB_INATIVIDADE_OPTIONS.map((opt) => (
                              <option key={opt.value} value={opt.value}>
                                {opt.label}
                              </option>
                            ))}
                          </Select>
                        </div>

                        <div>
                          <Label>Nova liberação</Label>
                          <Select
                            value={String(editDraft.liberacao_periodo_minutos)}
                            onChange={(e) =>
                              setEditDraft({
                                ...editDraft,
                                liberacao_periodo_minutos: Number(e.target.value),
                              })
                            }
                            className="mt-1 h-9 text-xs"
                          >
                            {COLAB_LIBERACAO_PERIODO_OPTIONS.map((opt) => (
                              <option key={opt.value} value={opt.value}>
                                {opt.label}
                              </option>
                            ))}
                          </Select>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-end gap-2">
                        {item.acesso_valido_agora && (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            disabled={isBusy}
                            onClick={async () => {
                              setBusyId(item.id)
                              try {
                                const res = await atualizarConfigColaborador({
                                  vinculoId: item.id,
                                  revogar_sessao_agora: true,
                                })
                                setNotice(res.mensagem)
                                await loadPainel()
                              } catch (err) {
                                setError(err instanceof Error ? err.message : 'Erro ao encerrar sessão.')
                              } finally {
                                setBusyId(null)
                              }
                            }}
                          >
                            Encerrar liberação atual
                          </Button>
                        )}
                        <Button
                          type="button"
                          size="sm"
                          disabled={isBusy}
                          onClick={() => void handleSalvarEdicao(item.id)}
                        >
                          {isBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : 'Salvar ajustes'}
                        </Button>
                      </div>
                    </div>
                  )}
                </div>
              )
            })
          )}
        </CardContent>
      </Card>

      {/* Histórico completo de ações dos colaboradores */}
      <Card>
        <CardHeader className="flex flex-col gap-2 border-b border-slate-100 pb-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle className="flex items-center gap-2 text-base sm:text-lg">
              <History className="h-5 w-5 text-blue-700" />
              Histórico de ações ({painel?.historico.length ?? 0})
            </CardTitle>
            <CardDescription>
              Quem fez, o quê e quando. Tudo registrado e avisado por e-mail e no sistema.
            </CardDescription>
          </div>
          {(painel?.nao_lidas_count ?? 0) > 0 && (
            <Button type="button" size="sm" variant="outline" onClick={() => void handleMarcarLidas()}>
              Marcar avisos como lidos ({painel?.nao_lidas_count})
            </Button>
          )}
        </CardHeader>
        <CardContent className="pt-4">
          {!painel || painel.historico.length === 0 ? (
            <p className="py-6 text-center text-sm text-slate-500">
              Nenhuma atividade de colaborador registrada ainda.
            </p>
          ) : (
            <div className="space-y-2">
              {painel.historico.map((h) => (
                <div
                  key={h.id}
                  className={`flex flex-col gap-1.5 rounded-xl border px-3.5 py-2.5 text-xs sm:flex-row sm:items-center sm:justify-between ${
                    h.lida_pelo_dono
                      ? 'border-slate-200/80 bg-white'
                      : 'border-blue-200 bg-blue-50/40'
                  }`}
                >
                  <div className="space-y-0.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-semibold text-slate-900">{h.ator_nome}</span>
                      {h.ator_codigo_id && (
                        <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-600">
                          {h.ator_codigo_id}
                        </span>
                      )}
                      {!h.lida_pelo_dono && <Badge tone="blue">Novo</Badge>}
                      {h.email_enviado && (
                        <span className="text-[10px] font-medium text-emerald-700">
                          E-mail enviado
                        </span>
                      )}
                    </div>
                    <p className="text-slate-700 break-words">{h.resumo}</p>
                  </div>
                  <span className="inline-flex items-center gap-1 text-[11px] text-slate-500 shrink-0">
                    <Clock className="h-3 w-3" />
                    {formatShortDatePtBr(h.created_at)} às {formatTimePtBr(h.created_at)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <div className="text-xs text-slate-500">
        Quer montar uma clínica com vários psicólogos com agendas próprias? Veja em{' '}
        <Link to="/clinica" className="font-semibold text-blue-700 hover:underline">
          Clínica / Equipe
        </Link>
        .
      </div>
    </div>
  )
}
