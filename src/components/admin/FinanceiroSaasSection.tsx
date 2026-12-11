import { useMemo, useState, type FormEvent } from 'react'
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  Download,
  Loader2,
  MessageCircle,
  Plus,
  Receipt,
  Settings2,
  Sparkles,
  Trash2,
  TrendingUp,
  Wallet,
  X,
} from 'lucide-react'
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
import { Input, Label, Select } from '@/components/ui/input'
import { useAuth } from '@/contexts/AuthContext'
import {
  atualizarCobrancaAssinatura,
  configurarAssinaturaPsicologo,
  criarCobrancaAssinatura,
  excluirCobrancaAssinatura,
  gerarCobrancasMes,
  type AdminCobrancaAssinaturaRow,
  type AdminPsicologoRow,
  type FormaPagamentoAssinatura,
  type StatusAssinatura,
  type StatusCobrancaAssinatura,
} from '@/lib/adminApi'
import { printReciboAssinaturaGimPsique } from '@/lib/printDocuments'
import { buildWhatsAppUrl, cn, formatCurrency, formatShortDatePtBr } from '@/lib/utils'

interface FinanceiroSaasSectionProps {
  psicologos: AdminPsicologoRow[]
  cobrancas: AdminCobrancaAssinaturaRow[]
  onUpdated: () => Promise<void>
}

const PLANOS_SUGERIDOS = [
  { nome: 'Essencial', valor: 69.9 },
  { nome: 'Profissional', valor: 97.0 },
  { nome: 'Clínica Plus', valor: 149.9 },
  { nome: 'Cortesia / Parceiro', valor: 0 },
]

const assinaturaBadge: Record<
  StatusAssinatura,
  { label: string; tone: 'blue' | 'emerald' | 'rose' | 'slate' | 'amber' }
> = {
  trial: { label: 'Trial', tone: 'blue' },
  ativa: { label: 'Assinante Ativo', tone: 'emerald' },
  atrasada: { label: 'Em Atraso', tone: 'rose' },
  isenta: { label: 'Isento', tone: 'slate' },
  cancelada: { label: 'Cancelada', tone: 'amber' },
}

const cobrancaBadge: Record<
  StatusCobrancaAssinatura,
  { label: string; tone: 'amber' | 'emerald' | 'rose' | 'slate' }
> = {
  pendente: { label: 'Pendente', tone: 'amber' },
  pago: { label: 'Pago', tone: 'emerald' },
  atrasado: { label: 'Atrasado', tone: 'rose' },
  isento: { label: 'Isento', tone: 'slate' },
  cancelado: { label: 'Cancelado', tone: 'slate' },
}

const formaLabels: Record<string, string> = {
  pix: 'PIX',
  cartao_credito: 'Cartão de Crédito',
  cartao_debito: 'Cartão de Débito',
  boleto: 'Boleto',
  transferencia: 'Transferência',
  dinheiro: 'Dinheiro',
}

function toCompetencia(year: number, monthIndex: number): string {
  return `${year}-${String(monthIndex + 1).padStart(2, '0')}`
}

function formatCompetenciaPtBr(comp: string): string {
  const [y, m] = comp.split('-').map(Number)
  if (!y || !m) return comp
  const label = new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric' }).format(
    new Date(y, m - 1, 1),
  )
  return label.charAt(0).toUpperCase() + label.slice(1)
}

export function FinanceiroSaasSection({
  psicologos,
  cobrancas,
  onUpdated,
}: FinanceiroSaasSectionProps) {
  const { psicologo: adminProfile, user } = useAuth()

  const now = new Date()
  const [year, setYear] = useState(now.getFullYear())
  const [monthIndex, setMonthIndex] = useState(now.getMonth())
  const [statusFilter, setStatusFilter] = useState<'todos' | 'pendente' | 'pago' | 'atrasado'>(
    'todos',
  )

  const [busyId, setBusyId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState<string | null>(null)

  // Modal: Configurar Plano do Psicólogo
  const [planTarget, setPlanTarget] = useState<AdminPsicologoRow | null>(null)
  const [planNome, setPlanNome] = useState('Profissional')
  const [planValor, setPlanValor] = useState('97.00')
  const [planDia, setPlanDia] = useState('10')
  const [planStatus, setPlanStatus] = useState<StatusAssinatura>('ativa')
  const [planTrialAte, setPlanTrialAte] = useState('')

  // Modal: Nova Cobrança
  const [newChargeOpen, setNewChargeOpen] = useState(false)
  const [ncPsicologoId, setNcPsicologoId] = useState('')
  const [ncDescricao, setNcDescricao] = useState('')
  const [ncValor, setNcValor] = useState('97.00')
  const [ncVencimento, setNcVencimento] = useState(() => new Date().toISOString().slice(0, 10))
  const [ncStatus, setNcStatus] = useState<StatusCobrancaAssinatura>('pendente')
  const [ncForma, setNcForma] = useState<FormaPagamentoAssinatura | ''>('pix')
  const [ncDataPag, setNcDataPag] = useState('')
  const [ncObs, setNcObs] = useState('')

  // Modal: Dar Baixa (Confirmar Pagamento)
  const [payTarget, setPayTarget] = useState<AdminCobrancaAssinaturaRow | null>(null)
  const [payForma, setPayForma] = useState<FormaPagamentoAssinatura>('pix')
  const [payData, setPayData] = useState(() => new Date().toISOString().slice(0, 10))

  const competencia = toCompetencia(year, monthIndex)
  const todayIso = new Date().toISOString().slice(0, 10)

  const cobrancasDoMes = useMemo(() => {
    return cobrancas.filter((c) => c.competencia === competencia)
  }, [cobrancas, competencia])

  const filteredCobrancas = useMemo(() => {
    return cobrancasDoMes.filter((c) => {
      const isOverdue =
        c.status === 'atrasado' || (c.status === 'pendente' && c.data_vencimento < todayIso)
      if (statusFilter === 'atrasado') return isOverdue
      if (statusFilter === 'pendente') return c.status === 'pendente' && !isOverdue
      if (statusFilter === 'pago') return c.status === 'pago'
      return true
    })
  }, [cobrancasDoMes, statusFilter, todayIso])

  const metrics = useMemo(() => {
    let mrr = 0
    let assinantesAtivos = 0
    let emTrial = 0
    for (const p of psicologos) {
      if (p.status_conta !== 'ativo') continue
      const val = Number(p.valor_mensalidade ?? 0)
      if (p.status_assinatura === 'ativa' && val > 0) {
        mrr += val
        assinantesAtivos++
      } else if (p.status_assinatura === 'trial') {
        emTrial++
      }
    }

    let recebidoMes = 0
    let pendenteMes = 0
    let atrasadoMes = 0
    for (const c of cobrancasDoMes) {
      const val = Number(c.valor ?? 0)
      if (c.status === 'pago') {
        recebidoMes += val
      } else if (
        c.status === 'atrasado' ||
        (c.status === 'pendente' && c.data_vencimento < todayIso)
      ) {
        atrasadoMes += val
      } else if (c.status === 'pendente') {
        pendenteMes += val
      }
    }

    return { mrr, assinantesAtivos, emTrial, recebidoMes, pendenteMes, atrasadoMes }
  }, [psicologos, cobrancasDoMes, todayIso])

  function shiftMonth(delta: number) {
    const d = new Date(year, monthIndex + delta, 1)
    setYear(d.getFullYear())
    setMonthIndex(d.getMonth())
  }

  function openPlanModal(p: AdminPsicologoRow) {
    setPlanTarget(p)
    setPlanNome(p.plano_nome || 'Profissional')
    setPlanValor(String(Number(p.valor_mensalidade ?? 97).toFixed(2)))
    setPlanDia(String(p.dia_vencimento ?? 10))
    setPlanStatus((p.status_assinatura as StatusAssinatura) || 'trial')
    setPlanTrialAte(p.trial_ate ? p.trial_ate.slice(0, 10) : '')
  }

  function openNewChargeModal(preselected?: AdminPsicologoRow) {
    const target = preselected ?? psicologos[0]
    const [y, m] = competencia.split('-')
    const day = String(Math.min(28, Math.max(1, target?.dia_vencimento ?? 10))).padStart(2, '0')
    setNcPsicologoId(target?.id ?? '')
    setNcDescricao(
      `Assinatura GimPsique — Plano ${target?.plano_nome || 'Profissional'} (${m}/${y})`,
    )
    setNcValor(String(Number(target?.valor_mensalidade ?? 97).toFixed(2)))
    setNcVencimento(`${y}-${m}-${day}`)
    setNcStatus('pendente')
    setNcForma('pix')
    setNcDataPag(todayIso)
    setNcObs('')
    setNewChargeOpen(true)
  }

  async function handleSavePlan(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!planTarget) return
    setError(null)
    setSuccess(null)
    setBusyId(planTarget.id)
    try {
      const valorNum = Number.parseFloat(planValor.replace(',', '.'))
      const diaNum = Number.parseInt(planDia, 10) || 10
      await configurarAssinaturaPsicologo({
        targetId: planTarget.id,
        plano_nome: planNome.trim() || 'Profissional',
        valor_mensalidade: Number.isFinite(valorNum) ? valorNum : 97,
        dia_vencimento: diaNum,
        status_assinatura: planStatus,
        trial_ate: planTrialAte.trim() || null,
      })
      setPlanTarget(null)
      setSuccess(`Plano de ${planTarget.nome} atualizado com sucesso!`)
      await onUpdated()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao atualizar plano.')
    } finally {
      setBusyId(null)
    }
  }

  async function handleGerarMes() {
    setError(null)
    setSuccess(null)
    setBusyId('gerar-mes')
    try {
      const res = await gerarCobrancasMes(competencia)
      setSuccess(
        res.criadas > 0
          ? `${res.criadas} mensalidade(s) gerada(s) para ${formatCompetenciaPtBr(competencia)}!`
          : `Nenhuma nova mensalidade pendente para gerar em ${formatCompetenciaPtBr(competencia)} (todos os assinantes ativos já possuem cobrança ou estão em trial/isento).`,
      )
      await onUpdated()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao gerar mensalidades.')
    } finally {
      setBusyId(null)
    }
  }

  async function handleCreateCharge(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)
    setSuccess(null)
    setBusyId('create-charge')
    try {
      const val = Number.parseFloat(ncValor.replace(',', '.'))
      await criarCobrancaAssinatura({
        psicologo_id: ncPsicologoId,
        competencia,
        descricao: ncDescricao.trim(),
        valor: Number.isFinite(val) ? val : 0,
        data_vencimento: ncVencimento,
        status: ncStatus,
        forma_pagamento: ncStatus === 'pago' ? ncForma : '',
        data_pagamento: ncStatus === 'pago' ? ncDataPag || todayIso : undefined,
        observacoes: ncObs.trim() || undefined,
      })
      setNewChargeOpen(false)
      setSuccess('Cobrança registrada com sucesso!')
      await onUpdated()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao criar cobrança.')
    } finally {
      setBusyId(null)
    }
  }

  async function handleConfirmPayment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!payTarget) return
    setError(null)
    setSuccess(null)
    setBusyId(payTarget.id)
    try {
      const res = await atualizarCobrancaAssinatura({
        cobrancaId: payTarget.id,
        status: 'pago',
        forma_pagamento: payForma,
        data_pagamento: payData || todayIso,
      })
      setPayTarget(null)
      setSuccess(
        `Pagamento confirmado! Recibo ${res.numero_recibo ?? ''} liberado para emissão em PDF.`,
      )
      await onUpdated()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao confirmar pagamento.')
    } finally {
      setBusyId(null)
    }
  }

  async function handleDeleteCharge(c: AdminCobrancaAssinaturaRow) {
    const ok = window.confirm(`Excluir a cobrança "${c.descricao}" de ${c.psicologo_nome}?`)
    if (!ok) return
    setError(null)
    setBusyId(c.id)
    try {
      await excluirCobrancaAssinatura(c.id)
      setSuccess('Cobrança excluída.')
      await onUpdated()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao excluir cobrança.')
    } finally {
      setBusyId(null)
    }
  }

  function handleEmitirRecibo(c: AdminCobrancaAssinaturaRow) {
    printReciboAssinaturaGimPsique({
      emissorNome: adminProfile?.nome || 'Kevin Gimenes',
      emissorEmail: adminProfile?.email || user?.email || 'gimeneskevin@gmail.com',
      emissorCidadeUf: adminProfile?.cidade_uf || 'Brasil',
      clienteNome: c.psicologo_nome,
      clienteEmail: c.psicologo_email,
      clienteCrp: c.psicologo_crp,
      clienteClinica: c.psicologo_clinica,
      planoNome: c.psicologo_plano,
      competencia: c.competencia,
      descricao: c.descricao,
      valor: Number(c.valor ?? 0),
      dataVencimento: c.data_vencimento,
      dataPagamento: c.data_pagamento,
      formaPagamento: c.forma_pagamento,
      numeroRecibo: c.numero_recibo,
      observacoes: c.observacoes,
    })
  }

  function handleExportCsv() {
    const headers = [
      'Competencia',
      'Psicologo',
      'Email',
      'Plano',
      'Descricao',
      'Valor',
      'Vencimento',
      'Pagamento',
      'Status',
      'FormaPagamento',
      'NumeroRecibo',
    ]
    const escapeCsv = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`
    const rows = cobrancasDoMes.map((c) =>
      [
        c.competencia,
        c.psicologo_nome,
        c.psicologo_email,
        c.psicologo_plano ?? '',
        c.descricao,
        Number(c.valor ?? 0).toFixed(2).replace('.', ','),
        c.data_vencimento,
        c.data_pagamento ?? '',
        c.status,
        c.forma_pagamento ? (formaLabels[c.forma_pagamento] ?? c.forma_pagamento) : '',
        c.numero_recibo ?? '',
      ]
        .map(escapeCsv)
        .join(';'),
    )
    const csv = `\uFEFF${headers.join(';')}\n${rows.join('\n')}`
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `gimpsique-financeiro-saas-${competencia}.csv`
    link.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div className="space-y-6">
      {success && (
        <Alert tone="success" title="Financeiro SaaS">
          {success}
        </Alert>
      )}
      {error && (
        <Alert tone="error" title="Atenção">
          {error}
        </Alert>
      )}

      {/* KPIs Executivos SaaS (exclusivo Kevin) */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="border-blue-200/80 bg-gradient-to-br from-blue-50/70 to-white">
          <CardContent className="p-5 flex items-center justify-between">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wide text-blue-700">
                MRR Previsto
              </p>
              <p className="mt-1 font-display text-2xl font-bold text-blue-950">
                {formatCurrency(metrics.mrr)}
              </p>
              <p className="mt-1 text-[11px] text-slate-500">
                {metrics.assinantesAtivos} pagante(s) • {metrics.emTrial} trial
              </p>
            </div>
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-blue-100 text-blue-700">
              <TrendingUp className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-5 flex items-center justify-between">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500">
                Recebido no Mês
              </p>
              <p className="mt-1 font-display text-2xl font-bold text-emerald-700">
                {formatCurrency(metrics.recebidoMes)}
              </p>
              <p className="mt-1 text-[11px] text-slate-500">{formatCompetenciaPtBr(competencia)}</p>
            </div>
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-700">
              <Wallet className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-5 flex items-center justify-between">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500">
                A Receber (Pendente)
              </p>
              <p className="mt-1 font-display text-2xl font-bold text-amber-700">
                {formatCurrency(metrics.pendenteMes)}
              </p>
              <p className="mt-1 text-[11px] text-slate-500">Dentro do vencimento</p>
            </div>
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-amber-100 text-amber-700">
              <CalendarClock className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>

        <Card className={cn(metrics.atrasadoMes > 0 && 'border-rose-300 bg-rose-50/40')}>
          <CardContent className="p-5 flex items-center justify-between">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wide text-rose-700">
                Em Atraso
              </p>
              <p className="mt-1 font-display text-2xl font-bold text-rose-700">
                {formatCurrency(metrics.atrasadoMes)}
              </p>
              <p className="mt-1 text-[11px] text-slate-500">Cobranças vencidas</p>
            </div>
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-rose-100 text-rose-700">
              <AlertTriangle className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Card 1: Cobranças e Recibos do Mês */}
      <Card>
        <CardHeader className="border-b border-slate-100 pb-4 space-y-4">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <CardTitle className="flex items-center gap-2 text-base sm:text-lg">
                <Receipt className="h-5 w-5 text-blue-700" />
                Mensalidades, Pagamentos & Recibos
              </CardTitle>
              <CardDescription>
                Controle privado dos pagamentos dos psicólogos para você — com emissão de recibo em
                PDF e lembrete rápido via WhatsApp.
              </CardDescription>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex items-center rounded-xl border border-slate-200 bg-slate-50 p-1">
                <button
                  type="button"
                  onClick={() => shiftMonth(-1)}
                  className="rounded-lg p-1.5 text-slate-600 hover:bg-white hover:text-blue-700 cursor-pointer"
                  aria-label="Mês anterior"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <span className="px-3 text-xs font-bold text-slate-800 min-w-[130px] text-center">
                  {formatCompetenciaPtBr(competencia)}
                </span>
                <button
                  type="button"
                  onClick={() => shiftMonth(1)}
                  className="rounded-lg p-1.5 text-slate-600 hover:bg-white hover:text-blue-700 cursor-pointer"
                  aria-label="Próximo mês"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>

              <Button
                size="sm"
                variant="outline"
                disabled={busyId === 'gerar-mes'}
                onClick={() => void handleGerarMes()}
              >
                {busyId === 'gerar-mes' ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Sparkles className="h-4 w-4 text-blue-700" />
                )}
                Gerar Mensalidades do Mês
              </Button>

              <Button size="sm" onClick={() => openNewChargeModal()}>
                <Plus className="h-4 w-4" />
                Nova Cobrança
              </Button>

              {cobrancasDoMes.length > 0 && (
                <Button size="sm" variant="outline" onClick={handleExportCsv}>
                  <Download className="h-4 w-4" />
                  CSV
                </Button>
              )}
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {(
              [
                { id: 'todos', label: `Todos (${cobrancasDoMes.length})` },
                { id: 'pendente', label: 'Pendentes' },
                { id: 'pago', label: 'Pagos' },
                { id: 'atrasado', label: 'Em atraso' },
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
          {filteredCobrancas.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50/70 px-6 py-10 text-center space-y-2">
              <p className="text-sm font-semibold text-slate-700">
                Nenhuma cobrança registrada para {formatCompetenciaPtBr(competencia)}
              </p>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                Configure o plano dos psicólogos abaixo como <strong>Assinante Ativo</strong> e
                clique em <strong>Gerar Mensalidades do Mês</strong> ou crie uma cobrança manual.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {filteredCobrancas.map((c) => {
                const isOverdue =
                  c.status === 'atrasado' ||
                  (c.status === 'pendente' && c.data_vencimento < todayIso)
                const badgeInfo = isOverdue ? cobrancaBadge.atrasado : cobrancaBadge[c.status]
                const isBusy = busyId === c.id
                const valorNum = Number(c.valor ?? 0)
                const whatsUrl = buildWhatsAppUrl(
                  c.psicologo_telefone,
                  `Olá ${c.psicologo_nome.split(' ')[0]}, tudo bem? Passando para lembrar da sua mensalidade do GimPsique (${c.descricao}) no valor de ${formatCurrency(valorNum)}, com vencimento em ${formatShortDatePtBr(c.data_vencimento)}. Qualquer dúvida estou à disposição!`,
                )

                return (
                  <div
                    key={c.id}
                    className={cn(
                      'rounded-2xl border p-4 transition-colors',
                      isOverdue
                        ? 'border-rose-200 bg-rose-50/30'
                        : c.status === 'pago'
                          ? 'border-emerald-200/70 bg-emerald-50/20'
                          : 'border-slate-200/80 bg-white',
                    )}
                  >
                    <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-display text-sm font-bold text-slate-900">
                            {c.psicologo_nome}
                          </span>
                          <Badge tone={badgeInfo.tone}>{badgeInfo.label}</Badge>
                          <span className="font-display text-sm font-extrabold text-blue-800">
                            {formatCurrency(valorNum)}
                          </span>
                          {c.numero_recibo && (
                            <Badge tone="blue">Recibo {c.numero_recibo}</Badge>
                          )}
                        </div>
                        <p className="text-xs text-slate-600">{c.descricao}</p>
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-500">
                          <span>{c.psicologo_email}</span>
                          <span>• Venc.: {formatShortDatePtBr(c.data_vencimento)}</span>
                          {c.data_pagamento && (
                            <span>• Pago em {formatShortDatePtBr(c.data_pagamento)}</span>
                          )}
                          {c.forma_pagamento && (
                            <span>• {formaLabels[c.forma_pagamento] ?? c.forma_pagamento}</span>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        {c.status !== 'pago' && (
                          <Button
                            size="sm"
                            disabled={isBusy}
                            onClick={() => {
                              setPayTarget(c)
                              setPayForma('pix')
                              setPayData(todayIso)
                            }}
                            className="bg-emerald-600 hover:bg-emerald-700 text-white"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Confirmar Pago
                          </Button>
                        )}

                        {c.status === 'pago' && (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => handleEmitirRecibo(c)}
                            className="border-blue-200 bg-blue-50/70 text-blue-800 hover:bg-blue-100"
                          >
                            <Receipt className="h-3.5 w-3.5" />
                            Emitir Recibo PDF
                          </Button>
                        )}

                        {c.status !== 'pago' && whatsUrl && (
                          <a
                            href={whatsUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 text-xs font-semibold text-emerald-800 hover:bg-emerald-100"
                          >
                            <MessageCircle className="h-3.5 w-3.5" />
                            Cobrar WhatsApp
                          </a>
                        )}

                        <Button
                          size="sm"
                          variant="ghost"
                          disabled={isBusy}
                          onClick={() => void handleDeleteCharge(c)}
                          className="text-rose-600 hover:bg-rose-50"
                          title="Excluir cobrança"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Card 2: Planos & Assinaturas por Psicólogo */}
      <Card>
        <CardHeader className="border-b border-slate-100 pb-4">
          <CardTitle className="flex items-center gap-2 text-base sm:text-lg">
            <CreditCard className="h-5 w-5 text-blue-700" />
            Planos & Assinaturas dos Psicólogos ({psicologos.length})
          </CardTitle>
          <CardDescription>
            Defina o plano contratado, valor da mensalidade e dia de vencimento de cada cliente do
            GimPsique.
          </CardDescription>
        </CardHeader>
        <CardContent className="pt-5">
          {psicologos.length === 0 ? (
            <p className="text-center text-sm text-slate-500 py-8">
              Nenhum psicólogo cadastrado ainda.
            </p>
          ) : (
            <div className="space-y-2.5">
              {psicologos.map((p) => {
                const subStatus = (p.status_assinatura as StatusAssinatura) || 'trial'
                const subBadge = assinaturaBadge[subStatus]
                return (
                  <div
                    key={p.id}
                    className="flex flex-col gap-3 rounded-2xl border border-slate-200/80 bg-white p-4 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-display text-sm font-bold text-slate-900">
                          {p.nome}
                        </span>
                        <Badge tone={subBadge.tone}>{subBadge.label}</Badge>
                        <Badge tone="blue">{p.plano_nome || 'Profissional'}</Badge>
                      </div>
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                        <span>{p.email}</span>
                        <span className="font-semibold text-blue-900">
                          • {formatCurrency(Number(p.valor_mensalidade ?? 0))}/mês
                        </span>
                        <span>• Venc. dia {p.dia_vencimento ?? 10}</span>
                        {p.trial_ate && (
                          <span>• Trial até {formatShortDatePtBr(p.trial_ate)}</span>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <Button size="sm" variant="outline" onClick={() => openPlanModal(p)}>
                        <Settings2 className="h-3.5 w-3.5" />
                        Configurar Plano
                      </Button>
                      <Button size="sm" variant="secondary" onClick={() => openNewChargeModal(p)}>
                        <Plus className="h-3.5 w-3.5" />
                        Lançar Cobrança
                      </Button>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </CardContent>
      </Card>

      {/* MODAL: CONFIGURAR PLANO DO PSICÓLOGO */}
      {planTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[2px]">
          <div className="w-full max-w-md overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl">
            <div className="flex items-center justify-between bg-gradient-to-r from-blue-950 to-blue-800 px-5 py-4 text-white">
              <div>
                <h3 className="font-display text-base font-bold">Configurar Assinatura</h3>
                <p className="text-xs text-blue-100">{planTarget.nome}</p>
              </div>
              <button
                type="button"
                onClick={() => setPlanTarget(null)}
                className="rounded-lg p-1 text-blue-100 hover:bg-white/15 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleSavePlan} className="p-5 space-y-4">
              <div>
                <Label>Atalhos de plano</Label>
                <div className="flex flex-wrap gap-1.5">
                  {PLANOS_SUGERIDOS.map((pl) => (
                    <button
                      key={pl.nome}
                      type="button"
                      onClick={() => {
                        setPlanNome(pl.nome)
                        setPlanValor(pl.valor.toFixed(2))
                        if (pl.valor === 0) setPlanStatus('isenta')
                        else setPlanStatus('ativa')
                      }}
                      className="rounded-full border border-blue-200 bg-blue-50/70 px-2.5 py-1 text-[11px] font-semibold text-blue-900 hover:bg-blue-100 cursor-pointer"
                    >
                      {pl.nome} ({formatCurrency(pl.valor)})
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <Label htmlFor="pl-nome">Nome do Plano</Label>
                  <Input
                    id="pl-nome"
                    value={planNome}
                    onChange={(e) => setPlanNome(e.target.value)}
                    required
                  />
                </div>
                <div>
                  <Label htmlFor="pl-val">Valor Mensal (R$)</Label>
                  <Input
                    id="pl-val"
                    type="number"
                    step="0.01"
                    min="0"
                    value={planValor}
                    onChange={(e) => setPlanValor(e.target.value)}
                    required
                  />
                </div>
                <div>
                  <Label htmlFor="pl-dia">Dia de Vencimento (1–28)</Label>
                  <Input
                    id="pl-dia"
                    type="number"
                    min={1}
                    max={28}
                    value={planDia}
                    onChange={(e) => setPlanDia(e.target.value)}
                    required
                  />
                </div>
                <div>
                  <Label htmlFor="pl-st">Status da Assinatura</Label>
                  <Select
                    id="pl-st"
                    value={planStatus}
                    onChange={(e) => setPlanStatus(e.target.value as StatusAssinatura)}
                  >
                    <option value="ativa">Assinante Ativo (cobra mensalidade)</option>
                    <option value="trial">Trial / Período de Teste</option>
                    <option value="atrasada">Em Atraso</option>
                    <option value="isenta">Isento / Cortesia</option>
                    <option value="cancelada">Cancelada</option>
                  </Select>
                </div>
              </div>

              {planStatus === 'trial' && (
                <div>
                  <Label htmlFor="pl-trial">Período de teste até (opcional)</Label>
                  <Input
                    id="pl-trial"
                    type="date"
                    value={planTrialAte}
                    onChange={(e) => setPlanTrialAte(e.target.value)}
                  />
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <Button type="button" variant="outline" onClick={() => setPlanTarget(null)}>
                  Cancelar
                </Button>
                <Button type="submit" disabled={Boolean(busyId)}>
                  Salvar Plano
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: NOVA COBRANÇA */}
      {newChargeOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[2px]">
          <div className="w-full max-w-lg overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl">
            <div className="flex items-center justify-between bg-gradient-to-r from-blue-950 to-blue-800 px-5 py-4 text-white">
              <h3 className="font-display text-base font-bold">Nova Cobrança de Assinatura</h3>
              <button
                type="button"
                onClick={() => setNewChargeOpen(false)}
                className="rounded-lg p-1 text-blue-100 hover:bg-white/15 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleCreateCharge} className="p-5 space-y-3.5">
              <div>
                <Label htmlFor="nc-psic">Psicólogo *</Label>
                <Select
                  id="nc-psic"
                  value={ncPsicologoId}
                  required
                  onChange={(e) => {
                    const id = e.target.value
                    setNcPsicologoId(id)
                    const found = psicologos.find((p) => p.id === id)
                    if (found) {
                      setNcValor(String(Number(found.valor_mensalidade ?? 97).toFixed(2)))
                      const [y, m] = competencia.split('-')
                      setNcDescricao(
                        `Assinatura GimPsique — Plano ${found.plano_nome || 'Profissional'} (${m}/${y})`,
                      )
                    }
                  }}
                >
                  <option value="">Selecione...</option>
                  {psicologos.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.nome} ({p.email})
                    </option>
                  ))}
                </Select>
              </div>

              <div>
                <Label htmlFor="nc-desc">Descrição *</Label>
                <Input
                  id="nc-desc"
                  required
                  value={ncDescricao}
                  onChange={(e) => setNcDescricao(e.target.value)}
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <Label htmlFor="nc-val">Valor (R$) *</Label>
                  <Input
                    id="nc-val"
                    type="number"
                    step="0.01"
                    min="0"
                    required
                    value={ncValor}
                    onChange={(e) => setNcValor(e.target.value)}
                  />
                </div>
                <div>
                  <Label htmlFor="nc-venc">Vencimento *</Label>
                  <Input
                    id="nc-venc"
                    type="date"
                    required
                    value={ncVencimento}
                    onChange={(e) => setNcVencimento(e.target.value)}
                  />
                </div>
                <div>
                  <Label htmlFor="nc-st">Status</Label>
                  <Select
                    id="nc-st"
                    value={ncStatus}
                    onChange={(e) => setNcStatus(e.target.value as StatusCobrancaAssinatura)}
                  >
                    <option value="pendente">Pendente</option>
                    <option value="pago">Já Pago (gera recibo)</option>
                    <option value="atrasado">Atrasado</option>
                    <option value="isento">Isento</option>
                  </Select>
                </div>
              </div>

              {ncStatus === 'pago' && (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <Label htmlFor="nc-forma">Forma de pagamento</Label>
                    <Select
                      id="nc-forma"
                      value={ncForma}
                      onChange={(e) => setNcForma(e.target.value as FormaPagamentoAssinatura | '')}
                    >
                      <option value="pix">PIX</option>
                      <option value="cartao_credito">Cartão de Crédito</option>
                      <option value="cartao_debito">Cartão de Débito</option>
                      <option value="boleto">Boleto</option>
                      <option value="transferencia">Transferência</option>
                      <option value="dinheiro">Dinheiro</option>
                    </Select>
                  </div>
                  <div>
                    <Label htmlFor="nc-dpag">Data do pagamento</Label>
                    <Input
                      id="nc-dpag"
                      type="date"
                      value={ncDataPag}
                      onChange={(e) => setNcDataPag(e.target.value)}
                    />
                  </div>
                </div>
              )}

              <div>
                <Label htmlFor="nc-obs">Observações (opcional)</Label>
                <Input
                  id="nc-obs"
                  value={ncObs}
                  onChange={(e) => setNcObs(e.target.value)}
                  placeholder="Ex.: Desconto de indicação, pagamento semestral..."
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <Button type="button" variant="outline" onClick={() => setNewChargeOpen(false)}>
                  Cancelar
                </Button>
                <Button type="submit" disabled={busyId === 'create-charge'}>
                  Salvar Cobrança
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: CONFIRMAR PAGAMENTO (BAIXA + GERAÇÃO DE RECIBO) */}
      {payTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[2px]">
          <div className="w-full max-w-md overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl">
            <div className="bg-emerald-700 px-5 py-4 text-white">
              <h3 className="font-display text-base font-bold">Confirmar Recebimento</h3>
              <p className="text-xs text-emerald-100">
                {payTarget.psicologo_nome} • {formatCurrency(Number(payTarget.valor ?? 0))}
              </p>
            </div>
            <form onSubmit={handleConfirmPayment} className="p-5 space-y-4">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <Label htmlFor="pay-forma">Forma de pagamento</Label>
                  <Select
                    id="pay-forma"
                    value={payForma}
                    onChange={(e) => setPayForma(e.target.value as FormaPagamentoAssinatura)}
                  >
                    <option value="pix">PIX</option>
                    <option value="cartao_credito">Cartão de Crédito</option>
                    <option value="cartao_debito">Cartão de Débito</option>
                    <option value="boleto">Boleto</option>
                    <option value="transferencia">Transferência</option>
                    <option value="dinheiro">Dinheiro</option>
                  </Select>
                </div>
                <div>
                  <Label htmlFor="pay-data">Data do pagamento</Label>
                  <Input
                    id="pay-data"
                    type="date"
                    value={payData}
                    onChange={(e) => setPayData(e.target.value)}
                    required
                  />
                </div>
              </div>
              <p className="text-xs text-slate-500">
                Ao confirmar, o sistema gera automaticamente um número único de recibo (
                <code>GIMP-...</code>) pronto para impressão em PDF.
              </p>
              <div className="flex justify-end gap-2">
                <Button type="button" variant="outline" onClick={() => setPayTarget(null)}>
                  Cancelar
                </Button>
                <Button
                  type="submit"
                  disabled={Boolean(busyId)}
                  className="bg-emerald-600 hover:bg-emerald-700 text-white"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  Confirmar Pago
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
