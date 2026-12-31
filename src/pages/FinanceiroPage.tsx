import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Clock,
  Edit3,
  ExternalLink,
  History,
  Loader2,
  Plus,
  Receipt,
  RefreshCw,
  Trash2,
  TrendingUp,
  Wallet,
  X,
} from 'lucide-react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { WhatsAppLogo } from '@/components/brand/SocialIcons'
import { CobrancaGentilPanel } from '@/components/financeiro/CobrancaGentilPanel'
import { ConfirmPaymentModal } from '@/components/financeiro/ConfirmPaymentModal'
import { ReceitaSaudeSection } from '@/components/financeiro/ReceitaSaudeSection'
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
import { usePrivacy } from '@/contexts/PrivacyContext'
import { useThemePreferences } from '@/contexts/ThemeContext'
import {
  listarAuditoriaFinanceira,
  registrarAuditoriaFinanceira,
} from '@/lib/auditoriaFinanceira'
import {
  evaluateSessionGentleBilling,
  formatGentleBillingMessage,
  formatShortDayMonthBr,
  getGentleBillingConfig,
  registrarCobrancaEnviada,
} from '@/lib/cobrancaGentil'
import { neon } from '@/lib/neon'
import { maskClinicalText, maskCurrency, maskPatientName } from '@/lib/privacy'
import { getPendingReceitaSaudeMonths } from '@/lib/receitaSaude'
import { emitirReciboSessaoComRegistro } from '@/lib/recibos'
import {
  canEmitirReciboSessao,
  getEffectivePaymentStatus,
  getSessionPendingAmount,
  getSessionReceivedAmount,
  isAbsenceStatus,
  isFutureSession,
  shouldCountSessionAsPending,
  shouldCountSessionAsRecebido,
  shouldIncludeSessionInFinanceiro,
} from '@/lib/sessionBilling'
import {
  buildWhatsAppUrl,
  cn,
  formatCurrency,
  formatDateBrInput,
  formatMonetaryInputBr,
  formatShortDatePtBr,
  formatTimePtBr,
  getSaoPauloDateParts,
  getTodaySaoPauloIso,
  isoDateToBr,
  MAX_TRANSACTION_VALUE,
  parseDateBrToIso,
  toSaoPauloDateIso,
  validateMonetaryValue,
} from '@/lib/utils'
import { useVisualizacaoPrefs } from '@/lib/visualizacaoPrefs'
import type {
  AuditoriaFinanceira,
  FormaPagamentoTransacao,
  Paciente,
  ReceitaSaudeCompetencia,
  ReciboEmitido,
  Sessao,
  StatusTransacao,
  TipoTransacao,
  TransacaoFinanceira,
} from '@/types/database'

type LedgerFilter = 'todos' | 'receitas' | 'despesas' | 'pendentes'

interface LedgerItem {
  id: string
  source: 'sessao' | 'transacao'
  tipo: TipoTransacao
  descricao: string
  categoria: string
  pacienteNome?: string
  valor: number
  valorRecebido?: number
  saldoRestante?: number
  isFuture?: boolean
  status: 'pago' | 'parcial' | 'pendente' | 'atrasado' | 'pacote' | 'isento'
  data: string
  formaPagamento: string | null
  sessao?: Sessao
  paciente?: Paciente
  transacao?: TransacaoFinanceira
}

const CATEGORIAS_RECEITA = ['Sessão avulsa', 'Pacote mensal', 'Avaliação psicológica', 'Palestra / Supervisão', 'Outros']
const CATEGORIAS_DESPESA = ['Aluguel / Sublocação', 'Supervisão clínica', 'Anuidade CRP', 'Softwares e Plataformas', 'Impostos / Contabilidade', 'Marketing', 'Outros']

function getMoneySizeClass(displayValue: string): string {
  if (displayValue.length >= 13) return 'text-lg sm:text-xl'
  return 'text-xl sm:text-2xl'
}

export function FinanceiroPage() {
  const { psicologo } = useAuth()
  const { privacyMode } = usePrivacy()
  const { palette, isDark } = useThemePreferences()
  const { prefs, setPref } = useVisualizacaoPrefs()
  const chartReceitaFill = isDark ? palette.chartStrokeDark : palette.chartStroke
  const showFinanceDetails = Boolean(prefs.financeiro_detalhes_abertos)
  const showFinanceChart = prefs.financeiro_grafico_aberto !== false

  const now = new Date()
  const [selectedMonth, setSelectedMonth] = useState(now.getMonth())
  const [selectedYear, setSelectedYear] = useState(now.getFullYear())
  const [activeSection, setActiveSection] = useState<'fluxo' | 'receita_saude'>('fluxo')
  const [filter, setFilter] = useState<LedgerFilter>('todos')

  const [pacientes, setPacientes] = useState<Paciente[]>([])
  const [sessoes, setSessoes] = useState<Sessao[]>([])
  const [transacoes, setTransacoes] = useState<TransacaoFinanceira[]>([])
  const [recibos, setRecibos] = useState<ReciboEmitido[]>([])
  const [competenciasReceitaSaude, setCompetenciasReceitaSaude] = useState<
    ReceitaSaudeCompetencia[]
  >([])
  const [auditoria, setAuditoria] = useState<AuditoriaFinanceira[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [successMsg, setSuccessMsg] = useState<string | null>(null)

  // Modal Novo / Editar Lançamento
  const [modalOpen, setModalOpen] = useState(false)
  const [editingTx, setEditingTx] = useState<TransacaoFinanceira | null>(null)
  const [confirmPaidEdit, setConfirmPaidEdit] = useState(false)
  const [tipo, setTipo] = useState<TipoTransacao>('despesa')
  const [categoria, setCategoria] = useState(CATEGORIAS_DESPESA[0])
  const [descricao, setDescricao] = useState('')
  const [valor, setValor] = useState('')
  const [valorRoundingNotice, setValorRoundingNotice] = useState<string | null>(null)
  const [status, setStatus] = useState<StatusTransacao>('pendente')
  const [formaPagamento, setFormaPagamento] = useState<FormaPagamentoTransacao | ''>('pix')
  const [dataVencimentoText, setDataVencimentoText] = useState(() =>
    isoDateToBr(getTodaySaoPauloIso()),
  )
  const [pacienteId, setPacienteId] = useState('')
  const [modalError, setModalError] = useState<string | null>(null)
  const [savingTx, setSavingTx] = useState(false)

  // Modal Pagamento Parcial / Integral de Sessão
  const [paymentModalSessao, setPaymentModalSessao] = useState<{
    sessao: Sessao
    paciente?: Paciente
  } | null>(null)

  // Modal Confirmação de Exclusão
  const [pendingDeleteItem, setPendingDeleteItem] = useState<LedgerItem | null>(null)
  const [deletingTx, setDeletingTx] = useState(false)

  // Modal Confirmação de envio de Cobrança Gentil pelo WhatsApp (a partir de Lançamentos)
  const [pendingLedgerWhatsConfirm, setPendingLedgerWhatsConfirm] = useState<{
    sessao: Sessao
    paciente: Paciente
    valorPendente: number
    mensagem: string
  } | null>(null)
  const [savingLedgerWhatsConfirm, setSavingLedgerWhatsConfirm] = useState(false)

  const loadFinanceiro = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const [pacRes, sesRes, txRes, recRes, rsCompRes, auditRows] = await Promise.all([
        neon.from('pacientes').select('*').order('nome', { ascending: true }),
        neon.from('sessoes').select('*').order('data_hora', { ascending: false }),
        neon
          .from('transacoes_financeiras')
          .select('*')
          .order('data_vencimento', { ascending: false }),
        neon.from('recibos_emitidos').select('*').order('emitido_em', { ascending: false }),
        neon
          .from('receita_saude_competencias')
          .select('*')
          .order('ano', { ascending: false })
          .order('mes', { ascending: false }),
        listarAuditoriaFinanceira(30),
      ])

      if (pacRes.error) throw new Error(pacRes.error.message)
      if (sesRes.error) throw new Error(sesRes.error.message)
      if (txRes.error) throw new Error(txRes.error.message)

      setPacientes((pacRes.data as Paciente[] | null) ?? [])
      setSessoes((sesRes.data as Sessao[] | null) ?? [])
      setTransacoes((txRes.data as TransacaoFinanceira[] | null) ?? [])
      setRecibos((recRes.data as ReciboEmitido[] | null) ?? [])
      setCompetenciasReceitaSaude(
        (rsCompRes.data as ReceitaSaudeCompetencia[] | null) ?? [],
      )
      setAuditoria(auditRows)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao carregar dados financeiros.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadFinanceiro()
  }, [loadFinanceiro])

  const pacientesById = useMemo(() => {
    const map = new Map<string, Paciente>()
    for (const p of pacientes) map.set(p.id, p)
    return map
  }, [pacientes])

  const linkedSessionIds = useMemo(
    () => new Set(transacoes.filter((t) => t.sessao_id).map((t) => t.sessao_id as string)),
    [transacoes],
  )

  const recibosBySessao = useMemo(() => {
    const map = new Map<string, ReciboEmitido[]>()
    for (const r of recibos) {
      const list = map.get(r.sessao_id) ?? []
      list.push(r)
      map.set(r.sessao_id, list)
    }
    return map
  }, [recibos])

  const monthData = useMemo(() => {
    const items: LedgerItem[] = []
    const nowMs = Date.now()
    let recebido = 0
    let recebidoAntecipado = 0
    let aReceber = 0
    let previsaoFutura = 0
    let despesasPagas = 0
    let aPagar = 0

    for (const s of sessoes) {
      if (linkedSessionIds.has(s.id) || !shouldIncludeSessionInFinanceiro(s)) continue
      const spParts = getSaoPauloDateParts(s.data_hora)
      if (!spParts || spParts.month !== selectedMonth || spParts.year !== selectedYear) continue

      const val = Number(s.valor ?? 0)
      const receivedVal = getSessionReceivedAmount(s)
      const pendingVal = getSessionPendingAmount(s)
      const pac = pacientesById.get(s.paciente_id)
      const future = isFutureSession(s, nowMs)

      if (shouldCountSessionAsRecebido(s)) {
        if (future) recebidoAntecipado += receivedVal
        else recebido += receivedVal
      }
      if (shouldCountSessionAsPending(s)) {
        if (future) previsaoFutura += pendingVal
        else aReceber += pendingVal
      }

      const isChargedAbsence = isAbsenceStatus(s.status) && Boolean(s.cobrar_falta)
      const effectiveStatus = getEffectivePaymentStatus(s)

      let descLabel = 'Sessão de psicoterapia'
      if (s.tratamento_cancelamento === 'manter_receita') {
        descLabel = 'Sessão cancelada (receita mantida)'
      } else if (s.tratamento_cancelamento === 'estorno') {
        descLabel = 'Sessão cancelada (estornada)'
      } else if (s.tratamento_cancelamento === 'credito') {
        descLabel = 'Sessão cancelada (convertida em crédito)'
      } else if (isChargedAbsence) {
        descLabel = 'Sessão de psicoterapia (Falta cobrada)'
      }

      items.push({
        id: s.id,
        source: 'sessao',
        tipo: 'receita',
        descricao: descLabel,
        categoria: isChargedAbsence ? 'Falta cobrada' : 'Sessão',
        pacienteNome: pac?.nome ?? 'Paciente',
        valor: val,
        valorRecebido: receivedVal,
        saldoRestante: pendingVal,
        isFuture: future,
        status: effectiveStatus,
        data: toSaoPauloDateIso(s.data_hora),
        formaPagamento: s.forma_pagamento,
        sessao: s,
        paciente: pac,
      })
    }

    for (const t of transacoes) {
      if (t.status === 'cancelado') continue
      const dt = new Date(`${t.data_vencimento}T12:00:00`)
      if (dt.getMonth() !== selectedMonth || dt.getFullYear() !== selectedYear) continue

      const val = Number(t.valor ?? 0)
      const pac = t.paciente_id ? pacientesById.get(t.paciente_id) : undefined

      if (t.tipo === 'receita') {
        if (t.status === 'pago') recebido += val
        if (t.status === 'pendente' || t.status === 'atrasado') aReceber += val
      } else {
        if (t.status === 'pago') {
          despesasPagas += val
        } else if (t.status === 'pendente' || t.status === 'atrasado') {
          aPagar += val
        }
      }

      items.push({
        id: t.id,
        source: 'transacao',
        tipo: t.tipo,
        descricao: t.descricao,
        categoria: t.categoria,
        pacienteNome: pac?.nome,
        valor: val,
        status: t.status,
        data: t.data_vencimento,
        formaPagamento: t.forma_pagamento,
        paciente: pac,
        transacao: t,
      })
    }

    items.sort((a, b) => b.data.localeCompare(a.data))

    return {
      items,
      recebido,
      recebidoAntecipado,
      aReceber,
      previsaoFutura,
      despesasPagas,
      aPagar,
      saldoLiquido: recebido - despesasPagas,
    }
  }, [sessoes, transacoes, selectedMonth, selectedYear, pacientesById, linkedSessionIds])

  const filteredItems = useMemo(() => {
    return monthData.items.filter((item) => {
      if (filter === 'receitas') return item.tipo === 'receita'
      if (filter === 'despesas') return item.tipo === 'despesa'
      if (filter === 'pendentes') {
        return item.status === 'pendente' || item.status === 'atrasado' || item.status === 'parcial'
      }
      return true
    })
  }, [monthData.items, filter])

  const chartSeries = useMemo(() => {
    const result: { mes: string; receitas: number; despesas: number }[] = []
    for (let offset = 5; offset >= 0; offset -= 1) {
      const ref = new Date(selectedYear, selectedMonth - offset, 1)
      const m = ref.getMonth()
      const y = ref.getFullYear()
      const rawLabel = new Intl.DateTimeFormat('pt-BR', { month: 'short' })
        .format(ref)
        .replace('.', '')
      const mes = rawLabel.charAt(0).toUpperCase() + rawLabel.slice(1)

      let rec = 0
      let desp = 0

      const nowMs = Date.now()
      for (const s of sessoes) {
        if (linkedSessionIds.has(s.id) || !shouldCountSessionAsRecebido(s) || isFutureSession(s, nowMs)) {
          continue
        }
        const spParts = getSaoPauloDateParts(s.data_hora)
        if (spParts && spParts.month === m && spParts.year === y) {
          rec += getSessionReceivedAmount(s)
        }
      }

      for (const t of transacoes) {
        if (t.status === 'cancelado') continue
        const dt = new Date(`${t.data_vencimento}T12:00:00`)
        if (dt.getMonth() !== m || dt.getFullYear() !== y) continue
        if (t.tipo === 'receita' && t.status === 'pago') rec += Number(t.valor ?? 0)
        if (t.tipo === 'despesa' && t.status === 'pago') desp += Number(t.valor ?? 0)
      }

      result.push({ mes, receitas: rec, despesas: desp })
    }
    return result
  }, [sessoes, transacoes, selectedMonth, selectedYear, linkedSessionIds])

  function changeMonth(delta: -1 | 1) {
    const next = new Date(selectedYear, selectedMonth + delta, 1)
    setSelectedMonth(next.getMonth())
    setSelectedYear(next.getFullYear())
  }

  const monthTitle = useMemo(() => {
    const label = new Intl.DateTimeFormat('pt-BR', {
      month: 'long',
      year: 'numeric',
    }).format(new Date(selectedYear, selectedMonth, 1))
    return label.charAt(0).toUpperCase() + label.slice(1)
  }, [selectedMonth, selectedYear])

  async function handleConfirmPayment(item: LedgerItem) {
    setError(null)
    setSuccessMsg(null)

    if (item.source === 'sessao' && item.sessao) {
      setPaymentModalSessao({ sessao: item.sessao, paciente: item.paciente })
      return
    }

    const today = getTodaySaoPauloIso()
    const { error: err } = await neon
      .from('transacoes_financeiras')
      .update({ status: 'pago', data_pagamento: today })
      .eq('id', item.id)
    if (err) {
      setError(err.message)
      return
    }

    setSuccessMsg('Pagamento confirmado!')
    await loadFinanceiro()
  }

  function openNewTransactionModal() {
    setEditingTx(null)
    setConfirmPaidEdit(false)
    setTipo('despesa')
    setCategoria(CATEGORIAS_DESPESA[0])
    setDescricao('')
    setValor('')
    setValorRoundingNotice(null)
    setStatus('pendente')
    setFormaPagamento('pix')
    setDataVencimentoText(isoDateToBr(getTodaySaoPauloIso()))
    setPacienteId('')
    setModalError(null)
    setModalOpen(true)
  }

  function openEditTransactionModal(tx: TransacaoFinanceira) {
    setEditingTx(tx)
    setConfirmPaidEdit(false)
    setTipo(tx.tipo)
    setCategoria(tx.categoria)
    setDescricao(tx.descricao)
    setValor(formatMonetaryInputBr(Number(tx.valor)))
    setValorRoundingNotice(null)
    setStatus(tx.status === 'cancelado' ? 'pendente' : tx.status)
    setFormaPagamento(tx.forma_pagamento ?? 'pix')
    setDataVencimentoText(isoDateToBr(tx.data_vencimento))
    setPacienteId(tx.paciente_id ?? '')
    setModalError(null)
    setModalOpen(true)
  }

  function handleBlurTxValor() {
    const check = validateMonetaryValue(valor, MAX_TRANSACTION_VALUE, { disallowZero: true })
    if (!check.error && check.value !== null) {
      setValor(formatMonetaryInputBr(check.value))
      if (check.wasRounded) {
        setValorRoundingNotice(
          `Valor arredondado para 2 casas decimais: ${formatCurrency(check.value)}.`,
        )
      } else {
        setValorRoundingNotice(null)
      }
    }
  }

  async function confirmDeleteTransaction() {
    if (!pendingDeleteItem || deletingTx) return
    setDeletingTx(true)
    setError(null)
    setSuccessMsg(null)

    try {
      const wasPaid = pendingDeleteItem.status === 'pago'
      const { data, error: err } = await neon
        .from('transacoes_financeiras')
        .delete()
        .eq('id', pendingDeleteItem.id)
        .select('id')

      if (err) throw new Error(err.message)
      if (!data || data.length === 0) {
        throw new Error('Não foi possível excluir este lançamento. Tente atualizar a página.')
      }

      if (psicologo?.id && wasPaid) {
        await registrarAuditoriaFinanceira({
          psicologoId: psicologo.id,
          entidade: 'transacao',
          entidadeId: pendingDeleteItem.id,
          acao: 'exclusao',
          descricaoItem: pendingDeleteItem.descricao,
          usuarioNome: psicologo.nome,
          valorAnterior: pendingDeleteItem.valor,
          valorNovo: null,
          statusAnterior: pendingDeleteItem.status,
          statusNovo: 'excluido',
          detalhes: `Lançamento confirmado (${pendingDeleteItem.tipo}) excluído pelo profissional.`,
        })
      }

      const deletedId = pendingDeleteItem.id
      setPendingDeleteItem(null)
      setTransacoes((prev) => prev.filter((t) => t.id !== deletedId))
      setSuccessMsg(
        wasPaid
          ? 'Lançamento confirmado excluído e alteração registrada no histórico financeiro.'
          : 'Lançamento excluído com sucesso!',
      )
      await loadFinanceiro()
    } catch (err) {
      setPendingDeleteItem(null)
      setError(err instanceof Error ? err.message : 'Erro ao excluir lançamento.')
    } finally {
      setDeletingTx(false)
    }
  }

  async function handleSaveTransaction(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)
    setModalError(null)
    setSuccessMsg(null)

    const valorCheck = validateMonetaryValue(valor, MAX_TRANSACTION_VALUE, { disallowZero: true })
    if (valorCheck.error) {
      setModalError(valorCheck.error)
      return
    }
    if (!descricao.trim() || valorCheck.value === null) {
      setModalError('Informe uma descrição e um valor de pelo menos R$ 0,01.')
      return
    }
    const parsedValor = valorCheck.value
    setValor(formatMonetaryInputBr(parsedValor))

    const parsedDateIso = parseDateBrToIso(dataVencimentoText)
    if (!parsedDateIso) {
      setModalError('Data inválida. Informe ou cole no formato dd/mm/aaaa (ex.: 15/12/2026).')
      return
    }

    // Se estiver editando um lançamento já confirmado como pago, exige ciência explícita
    if (editingTx && editingTx.status === 'pago' && !confirmPaidEdit) {
      setModalError(
        'Este lançamento já foi confirmado como pago. Marque a confirmação abaixo para registrar a edição no histórico financeiro.',
      )
      return
    }

    const record = {
      paciente_id: tipo === 'receita' ? pacienteId || null : null,
      tipo,
      categoria,
      descricao: descricao.trim(),
      valor: parsedValor,
      status,
      forma_pagamento: formaPagamento || null,
      data_vencimento: parsedDateIso,
      data_pagamento: status === 'pago' ? parsedDateIso : null,
    }

    setSavingTx(true)
    try {
      if (editingTx) {
        const { error: updateErr } = await neon
          .from('transacoes_financeiras')
          .update(record)
          .eq('id', editingTx.id)

        if (updateErr) throw new Error(updateErr.message)

        if (psicologo?.id && editingTx.status === 'pago') {
          await registrarAuditoriaFinanceira({
            psicologoId: psicologo.id,
            entidade: 'transacao',
            entidadeId: editingTx.id,
            acao: 'edicao',
            descricaoItem: record.descricao,
            usuarioNome: psicologo.nome,
            valorAnterior: Number(editingTx.valor),
            valorNovo: parsedValor,
            statusAnterior: editingTx.status,
            statusNovo: record.status,
            detalhes: `Edição de lançamento já confirmado (${formatCurrency(
              Number(editingTx.valor),
            )} → ${formatCurrency(parsedValor)}).`,
          })
        }

        const wasPaidEdit = editingTx.status === 'pago'
        setModalOpen(false)
        setEditingTx(null)
        setConfirmPaidEdit(false)
        setSuccessMsg(
          wasPaidEdit
            ? 'Lançamento confirmado atualizado e alteração registrada no histórico financeiro.'
            : 'Lançamento atualizado com sucesso!',
        )
      } else {
        const { error: insertErr } = await neon.from('transacoes_financeiras').insert({
          ...(psicologo?.id ? { psicologo_id: psicologo.id } : {}),
          ...record,
        })

        if (insertErr) throw new Error(insertErr.message)

        setModalOpen(false)
        setSuccessMsg('Lançamento salvo com sucesso!')
      }

      await loadFinanceiro()
    } catch (err) {
      setModalError(err instanceof Error ? err.message : 'Erro ao salvar lançamento.')
    } finally {
      setSavingTx(false)
    }
  }

  return (
    <div className="space-y-6">
      {successMsg && (
        <Alert tone="success" title="Financeiro atualizado">
          {successMsg}
        </Alert>
      )}

      {error && (
        <Alert tone="error" title="Atenção">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span>{error}</span>
            <Button size="sm" variant="outline" onClick={() => void loadFinanceiro()}>
              <RefreshCw className="h-3.5 w-3.5" />
              Recarregar
            </Button>
          </div>
        </Alert>
      )}

      {/* Alternador de seção: Movimentações vs Receita Saúde */}
      <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-slate-200/80 bg-white p-1.5 shadow-xs">
        <button
          type="button"
          onClick={() => setActiveSection('fluxo')}
          className={cn(
            'inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs sm:text-sm font-semibold transition-all cursor-pointer',
            activeSection === 'fluxo'
              ? 'bg-blue-700 text-white shadow-xs'
              : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900',
          )}
        >
          <Wallet className="h-4 w-4" />
          Movimentações e Fluxo
        </button>

        <button
          type="button"
          onClick={() => setActiveSection('receita_saude')}
          className={cn(
            'inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs sm:text-sm font-semibold transition-all cursor-pointer',
            activeSection === 'receita_saude'
              ? 'bg-blue-700 text-white shadow-xs'
              : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900',
          )}
        >
          <Receipt className="h-4 w-4" />
          Receita Saúde (Recibo oficial e-CAC)
          {!loading &&
            getPendingReceitaSaudeMonths(sessoes, competenciasReceitaSaude).length > 0 && (
              <span
                className={cn(
                  'rounded-full px-2 py-0.5 text-[10px] font-bold',
                  activeSection === 'receita_saude'
                    ? 'bg-white/20 text-white'
                    : 'bg-amber-100 text-amber-800',
                )}
              >
                {getPendingReceitaSaudeMonths(sessoes, competenciasReceitaSaude).length}
              </span>
            )}
        </button>
      </div>

      {activeSection === 'receita_saude' ? (
        <ReceitaSaudeSection
          sessoes={sessoes}
          pacientesById={pacientesById}
          competencias={competenciasReceitaSaude}
          selectedMonth0={selectedMonth}
          selectedYear={selectedYear}
          loading={loading}
          onSelectPeriod={(year, month0) => {
            setSelectedYear(year)
            setSelectedMonth(month0)
          }}
          onCompetenciasUpdated={loadFinanceiro}
        />
      ) : (
        <>
      {/* Barra de período e CTA */}
      <Card>
        <CardContent className="p-4 sm:p-5 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2.5">
            <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1">
              <button
                type="button"
                onClick={() => changeMonth(-1)}
                className="rounded-lg p-1.5 text-slate-600 hover:bg-slate-100 cursor-pointer"
                aria-label="Mês anterior"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => {
                  const d = new Date()
                  setSelectedMonth(d.getMonth())
                  setSelectedYear(d.getFullYear())
                }}
                className="rounded-lg px-3 py-1 text-xs font-semibold text-blue-800 hover:bg-blue-50 cursor-pointer"
              >
                Mês atual
              </button>
              <button
                type="button"
                onClick={() => changeMonth(1)}
                className="rounded-lg p-1.5 text-slate-600 hover:bg-slate-100 cursor-pointer"
                aria-label="Próximo mês"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
            <h2 className="font-display text-lg font-bold text-slate-900">{monthTitle}</h2>
          </div>

          <Button onClick={openNewTransactionModal}>
            <Plus className="h-4 w-4" />
            Novo Lançamento
          </Button>
        </CardContent>
      </Card>

      {/* 3 KPIs principais na frente (sempre separados, nunca vazam da borda) */}
      <div data-tour="financeiro-resumo" className="space-y-3">
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {(() => {
            const recebidoStr = maskCurrency(privacyMode, monthData.recebido)
            const aReceberStr = maskCurrency(privacyMode, monthData.aReceber)
            const saldoStr = maskCurrency(privacyMode, monthData.saldoLiquido)
            return (
              <>
                <Card data-finance-kpi="recebido" className="overflow-hidden">
                  <CardContent className="p-5 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                        Recebido
                      </p>
                      <ArrowUpRight className="h-4.5 w-4.5 shrink-0 text-emerald-600" />
                    </div>
                    {loading ? (
                      <div
                        className="mt-2.5 h-8 w-28 animate-pulse rounded-lg bg-slate-200/80"
                        aria-label="Carregando"
                      />
                    ) : (
                      <p
                        className={cn(
                          'mt-2 font-display font-bold tabular-nums leading-tight break-words text-emerald-700',
                          getMoneySizeClass(recebidoStr),
                          privacyMode && 'text-slate-400 select-none',
                        )}
                      >
                        {recebidoStr}
                      </p>
                    )}
                    {monthData.recebidoAntecipado > 0 && (
                      <p className="mt-1 text-[11px] font-semibold text-emerald-700">
                        + {maskCurrency(privacyMode, monthData.recebidoAntecipado)} antecipado
                      </p>
                    )}
                  </CardContent>
                </Card>

                <Card data-finance-kpi="a-receber" className="overflow-hidden">
                  <CardContent className="p-5 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                        A Receber
                      </p>
                      <Wallet className="h-4.5 w-4.5 shrink-0 text-amber-600" />
                    </div>
                    {loading ? (
                      <div
                        className="mt-2.5 h-8 w-28 animate-pulse rounded-lg bg-slate-200/80"
                        aria-label="Carregando"
                      />
                    ) : (
                      <p
                        className={cn(
                          'mt-2 font-display font-bold tabular-nums leading-tight break-words text-amber-700',
                          getMoneySizeClass(aReceberStr),
                          privacyMode && 'text-slate-400 select-none',
                        )}
                      >
                        {aReceberStr}
                      </p>
                    )}
                  </CardContent>
                </Card>

                <Card
                  data-finance-kpi="saldo"
                  className="border-blue-200/80 bg-blue-50/40 overflow-hidden"
                >
                  <CardContent className="p-5 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-semibold uppercase tracking-wide text-blue-800">
                        Saldo do Mês
                      </p>
                      <TrendingUp className="h-4.5 w-4.5 shrink-0 text-blue-700" />
                    </div>
                    {loading ? (
                      <div
                        className="mt-2.5 h-8 w-28 animate-pulse rounded-lg bg-blue-200/70"
                        aria-label="Carregando"
                      />
                    ) : (
                      <p
                        className={cn(
                          'mt-2 font-display font-bold tabular-nums leading-tight break-words',
                          getMoneySizeClass(saldoStr),
                          monthData.saldoLiquido >= 0 ? 'text-blue-900' : 'text-rose-700',
                          privacyMode && 'text-slate-400 select-none',
                        )}
                      >
                        {saldoStr}
                      </p>
                    )}
                  </CardContent>
                </Card>
              </>
            )
          })()}
        </div>

        {/* Botão expandir/encolher detalhes secundários (salvo por psicólogo) */}
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => void setPref('financeiro_detalhes_abertos', !showFinanceDetails)}
          >
            {showFinanceDetails ? (
              <>
                <ChevronUp className="h-4 w-4" />
                Ocultar detalhes
              </>
            ) : (
              <>
                <ChevronDown className="h-4 w-4" />
                Ver detalhes (previsão e despesas)
              </>
            )}
          </Button>
        </div>

        {/* Detalhes secundários (Previsão Futura, Despesas Pagas e A Pagar) */}
        {showFinanceDetails && (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            {(() => {
              const previsaoStr = maskCurrency(privacyMode, monthData.previsaoFutura)
              const despPagasStr = maskCurrency(privacyMode, monthData.despesasPagas)
              const aPagarStr = maskCurrency(privacyMode, monthData.aPagar)
              return (
                <>
                  <Card className="border-sky-200/80 bg-sky-50/30 overflow-hidden">
                    <CardContent className="p-5 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-xs font-semibold uppercase tracking-wide text-sky-800">
                          Previsão Futura
                        </p>
                        <Clock className="h-4.5 w-4.5 shrink-0 text-sky-600" />
                      </div>
                      {loading ? (
                        <div
                          className="mt-2.5 h-8 w-28 animate-pulse rounded-lg bg-sky-200/60"
                          aria-label="Carregando"
                        />
                      ) : (
                        <p
                          className={cn(
                            'mt-2 font-display font-bold tabular-nums leading-tight break-words text-sky-800',
                            getMoneySizeClass(previsaoStr),
                            privacyMode && 'text-slate-400 select-none',
                          )}
                        >
                          {previsaoStr}
                        </p>
                      )}
                    </CardContent>
                  </Card>

                  <Card className="overflow-hidden">
                    <CardContent className="p-5 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                          Despesas Pagas
                        </p>
                        <ArrowDownRight className="h-4.5 w-4.5 shrink-0 text-rose-600" />
                      </div>
                      {loading ? (
                        <div
                          className="mt-2.5 h-8 w-28 animate-pulse rounded-lg bg-slate-200/80"
                          aria-label="Carregando"
                        />
                      ) : (
                        <p
                          className={cn(
                            'mt-2 font-display font-bold tabular-nums leading-tight break-words text-rose-700',
                            getMoneySizeClass(despPagasStr),
                            privacyMode && 'text-slate-400 select-none',
                          )}
                        >
                          {despPagasStr}
                        </p>
                      )}
                    </CardContent>
                  </Card>

                  <Card className="border-orange-200/70 bg-orange-50/30 overflow-hidden">
                    <CardContent className="p-5 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-xs font-semibold uppercase tracking-wide text-orange-800">
                          A Pagar
                        </p>
                        <Clock className="h-4.5 w-4.5 shrink-0 text-orange-600" />
                      </div>
                      {loading ? (
                        <div
                          className="mt-2.5 h-8 w-28 animate-pulse rounded-lg bg-orange-200/60"
                          aria-label="Carregando"
                        />
                      ) : (
                        <p
                          className={cn(
                            'mt-2 font-display font-bold tabular-nums leading-tight break-words text-orange-700',
                            getMoneySizeClass(aPagarStr),
                            privacyMode && 'text-slate-400 select-none',
                          )}
                        >
                          {aPagarStr}
                        </p>
                      )}
                    </CardContent>
                  </Card>
                </>
              )
            })()}
          </div>
        )}
      </div>

      {/* Lista de pagamentos pendentes para cobrar (Cobrança Gentil) */}
      {!loading && (
        <CobrancaGentilPanel
          sessoes={sessoes}
          pacientesById={pacientesById}
          psicologo={psicologo}
          privacyMode={privacyMode}
          onUpdated={loadFinanceiro}
        />
      )}

      {/* Gráfico 6 meses: só ocupa altura real quando tem dados e respeita expandir/encolher */}
      {(() => {
        const hasChartData = chartSeries.some((row) => row.receitas > 0 || row.despesas > 0)
        return (
          <Card>
            <CardHeader className="flex flex-row items-center justify-between gap-3 py-4">
              <CardTitle className="text-base sm:text-lg">
                Receitas e Despesas (6 meses)
              </CardTitle>
              {!loading && hasChartData && !privacyMode && (
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => void setPref('financeiro_grafico_aberto', !showFinanceChart)}
                  className="text-xs text-slate-600"
                >
                  {showFinanceChart ? (
                    <>
                      <ChevronUp className="h-4 w-4" />
                      Encolher
                    </>
                  ) : (
                    <>
                      <ChevronDown className="h-4 w-4" />
                      Expandir
                    </>
                  )}
                </Button>
              )}
            </CardHeader>
            {loading ? (
              <CardContent className="pt-0 pb-5">
                <div className="h-14 w-full animate-pulse rounded-xl bg-slate-100" />
              </CardContent>
            ) : privacyMode ? (
              <CardContent className="pt-0 pb-4">
                <p className="text-xs text-slate-500 select-none">
                  Gráfico oculto no Modo Privacidade.
                </p>
              </CardContent>
            ) : !hasChartData ? (
              <CardContent className="pt-0 pb-4">
                <p className="text-xs text-slate-500">
                  Sem movimentações nos últimos 6 meses para exibir no gráfico.
                </p>
              </CardContent>
            ) : showFinanceChart ? (
              <CardContent className="border-t border-slate-100 pt-5">
                <div className="h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={chartSeries} margin={{ top: 10, right: 16, left: 0, bottom: 0 }}>
                      <CartesianGrid
                        strokeDasharray="3 3"
                        vertical={false}
                        stroke={isDark ? '#243249' : '#E2E8F0'}
                      />
                      <XAxis
                        dataKey="mes"
                        axisLine={false}
                        tickLine={false}
                        tick={{ fill: isDark ? '#94A3B8' : '#64748B', fontSize: 12 }}
                      />
                      <YAxis
                        axisLine={false}
                        tickLine={false}
                        tick={{ fill: isDark ? '#94A3B8' : '#64748B', fontSize: 12 }}
                        width={76}
                        tickFormatter={(v: number) => `R$ ${v}`}
                      />
                      <Tooltip
                        contentStyle={{
                          borderRadius: '12px',
                          border: `1px solid ${isDark ? '#334155' : palette.softRing}`,
                          backgroundColor: isDark ? '#0f172a' : '#ffffff',
                          color: isDark ? '#f1f5f9' : '#0f172a',
                          fontSize: '13px',
                        }}
                        formatter={(value, name) => [
                          formatCurrency(Number(value ?? 0)),
                          name === 'receitas' ? 'Receitas recebidas' : 'Despesas',
                        ]}
                      />
                      <Legend
                        wrapperStyle={{ fontSize: '12px' }}
                        formatter={(val) => (val === 'receitas' ? 'Receitas' : 'Despesas')}
                      />
                      <Bar dataKey="receitas" fill={chartReceitaFill} radius={[8, 8, 0, 0]} maxBarSize={36} />
                      <Bar dataKey="despesas" fill={isDark ? '#64748B' : '#94A3B8'} radius={[8, 8, 0, 0]} maxBarSize={36} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </CardContent>
            ) : null}
          </Card>
        )
      })()}

      {/* Extrato Consolidado */}
      <Card>
        <CardHeader className="flex flex-col gap-3 border-b border-slate-100 pb-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle className="text-base sm:text-lg">
              Lançamentos de {monthTitle}
              {!loading && !privacyMode && ` (${filteredItems.length})`}
            </CardTitle>
            <CardDescription>Sessões registradas e movimentações extras do consultório</CardDescription>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {(
              [
                { id: 'todos', label: 'Todos' },
                { id: 'receitas', label: 'Receitas' },
                { id: 'despesas', label: 'Despesas' },
                { id: 'pendentes', label: 'Pendentes' },
              ] as const
            ).map((btn) => (
              <button
                key={btn.id}
                type="button"
                onClick={() => setFilter(btn.id)}
                className={cn(
                  'rounded-full px-3.5 py-1.5 text-xs font-semibold transition-all cursor-pointer',
                  filter === btn.id
                    ? 'bg-blue-700 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-blue-50 hover:text-blue-800',
                )}
              >
                {btn.label}
              </button>
            ))}
          </div>
        </CardHeader>

        <CardContent className="pt-4">
          {loading ? (
            <div className="space-y-3 animate-pulse py-4">
              {[1, 2, 3].map((i) => (
                <div key={i} className="h-14 rounded-xl bg-slate-100" />
              ))}
            </div>
          ) : filteredItems.length === 0 ? (
            <div className="py-12 text-center text-sm text-slate-500">
              Nenhum lançamento encontrado para este período/filtro.
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {filteredItems.map((item) => (
                <div
                  key={`${item.source}-${item.id}`}
                  className="flex flex-col gap-3 py-3.5 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={cn(
                          'font-semibold text-sm text-slate-900',
                          privacyMode && 'text-slate-500 italic select-none',
                        )}
                      >
                        {maskClinicalText(
                          privacyMode,
                          item.descricao,
                          item.source === 'sessao'
                            ? 'Sessão oculta'
                            : item.tipo === 'receita'
                              ? 'Receita oculta'
                              : 'Despesa oculta',
                        )}
                      </span>
                      {item.pacienteNome && (
                        <span
                          className={cn(
                            'text-xs font-medium text-blue-700',
                            privacyMode && 'text-slate-400 italic select-none',
                          )}
                        >
                          • {maskPatientName(privacyMode, item.pacienteNome)}
                        </span>
                      )}
                      <Badge tone={item.tipo === 'receita' ? 'blue' : 'slate'}>
                        {privacyMode ? 'Oculto' : item.categoria}
                      </Badge>
                      {item.isFuture && (
                        <Badge tone="blue">
                          {item.status === 'pago' || item.status === 'parcial'
                            ? 'Antecipado (futura)'
                            : 'Sessão futura'}
                        </Badge>
                      )}
                      {item.source === 'sessao' && item.sessao?.ultima_cobranca_em && (
                        <Badge tone="amber">
                          Cobrança enviada em{' '}
                          {formatShortDayMonthBr(item.sessao.ultima_cobranca_em)}
                        </Badge>
                      )}
                    </div>
                    <p className="mt-0.5 text-xs text-slate-500">
                      {formatShortDatePtBr(item.data)}
                      {!privacyMode && item.formaPagamento
                        ? ` • ${item.formaPagamento.toUpperCase()}`
                        : ''}
                      {item.status === 'parcial' &&
                        item.valorRecebido !== undefined &&
                        item.saldoRestante !== undefined && (
                          <span className="font-semibold text-amber-700">
                            {' '}
                            • Recebido {maskCurrency(privacyMode, item.valorRecebido)} • Resta{' '}
                            {maskCurrency(privacyMode, item.saldoRestante)}
                          </span>
                        )}
                      {item.source === 'sessao' && ' • Editável na sessão'}
                    </p>
                    {item.source === 'sessao' &&
                      (recibosBySessao.get(item.id)?.length ?? 0) > 0 && (
                        <div className="mt-1 flex flex-wrap gap-1.5">
                          {privacyMode ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-400 ring-1 ring-slate-200 select-none">
                              <Receipt className="h-2.5 w-2.5" />
                              Recibo oculto
                            </span>
                          ) : (
                            (recibosBySessao.get(item.id) ?? []).map((r) => (
                              <span
                                key={r.id}
                                className={cn(
                                  'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ring-1',
                                  r.eh_retificacao
                                    ? 'bg-amber-50 text-amber-800 ring-amber-200'
                                    : 'bg-slate-50 text-slate-600 ring-slate-200',
                                )}
                              >
                                <Receipt className="h-2.5 w-2.5" />
                                {r.numero_recibo}
                                {r.eh_retificacao ? ` (Retif. v${r.versao})` : ''} •{' '}
                                {formatShortDatePtBr(r.emitido_em)}
                              </span>
                            ))
                          )}
                        </div>
                      )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <span
                      className={cn(
                        'font-display text-sm font-bold',
                        privacyMode
                          ? 'text-slate-400 select-none'
                          : item.status === 'isento' || item.valor <= 0
                            ? 'text-slate-500'
                            : item.tipo === 'receita'
                              ? 'text-emerald-700'
                              : 'text-rose-700',
                      )}
                    >
                      {privacyMode
                        ? maskCurrency(true, item.valor)
                        : item.status === 'isento' && item.valor <= 0
                          ? formatCurrency(0)
                          : `${item.tipo === 'receita' ? '+' : '-'} ${formatCurrency(item.valor)}`}
                    </span>

                    <Badge
                      tone={
                        item.status === 'pago'
                          ? 'emerald'
                          : item.status === 'parcial'
                            ? 'blue'
                            : item.status === 'pendente' || item.status === 'atrasado'
                              ? 'amber'
                              : 'slate'
                      }
                    >
                      {item.status === 'pago'
                        ? 'Pago'
                        : item.status === 'parcial'
                          ? 'Parcial'
                          : item.status === 'pendente'
                            ? 'Pendente'
                            : item.status === 'atrasado'
                              ? 'Atrasado'
                              : item.status === 'pacote'
                                ? 'Pacote'
                                : 'Isento'}
                    </Badge>

                    {(item.status === 'pendente' ||
                      item.status === 'atrasado' ||
                      item.status === 'parcial') && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => void handleConfirmPayment(item)}
                        className="border-emerald-200 text-emerald-700 hover:bg-emerald-50"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        {item.status === 'parcial' ? 'Completar' : 'Confirmar'}
                      </Button>
                    )}

                    {!privacyMode &&
                      item.tipo === 'receita' &&
                      (item.status === 'pendente' ||
                        item.status === 'atrasado' ||
                        item.status === 'parcial') &&
                      item.paciente &&
                      (item.paciente.whatsapp || item.paciente.telefone) &&
                      (() => {
                        const phone = item.paciente.whatsapp || item.paciente.telefone
                        if (item.source === 'sessao' && item.sessao) {
                          const evalBilling = evaluateSessionGentleBilling({
                            sessao: item.sessao,
                            paciente: item.paciente,
                            psicologo,
                          })
                          if (!evalBilling.eligible) return null
                          const billingUrl = buildWhatsAppUrl(phone, evalBilling.message)
                          if (!billingUrl) return null
                          return (
                            <button
                              type="button"
                              disabled={!evalBilling.canBillNow}
                              onClick={() => {
                                window.open(billingUrl, '_blank', 'noopener,noreferrer')
                                setPendingLedgerWhatsConfirm({
                                  sessao: item.sessao!,
                                  paciente: item.paciente!,
                                  valorPendente: evalBilling.pendingAmount,
                                  mensagem: evalBilling.message,
                                })
                              }}
                              title={
                                !evalBilling.canBillNow
                                  ? `Cobrança recente: aguarde ${evalBilling.daysUntilNext} dia(s) conforme o intervalo configurado`
                                  : 'Abrir WhatsApp com sua mensagem de cobrança gentil e Chave Pix'
                              }
                              className={cn(
                                'inline-flex h-9 items-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition-colors',
                                !evalBilling.canBillNow
                                  ? 'border border-slate-200 bg-slate-100 text-slate-400 cursor-not-allowed'
                                  : 'border border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100 cursor-pointer',
                              )}
                            >
                              <WhatsAppLogo variant="color" className="h-3.5 w-3.5" />
                              {!evalBilling.canBillNow
                                ? `Aguardar (${evalBilling.daysUntilNext}d)`
                                : 'Cobrar'}
                            </button>
                          )
                        }

                        // Receita avulsa: respeita cobrança gentil ativa, prazo mínimo de dias após vencimento e opt-out por paciente
                        const gentleCfg = getGentleBillingConfig(psicologo)
                        if (!gentleCfg.ativo || item.paciente.receber_cobranca_gentil === false) {
                          return null
                        }
                        if (item.valor <= 0) return null
                        const dueMs = new Date(`${item.data}T12:00:00-03:00`).getTime()
                        const diasAtrasoTx = Number.isFinite(dueMs)
                          ? Math.floor((Date.now() - dueMs) / (24 * 60 * 60 * 1000))
                          : -1
                        if (diasAtrasoTx < gentleCfg.diasAposSessao) {
                          return null
                        }
                        const billingUrl = buildWhatsAppUrl(
                          phone,
                          formatGentleBillingMessage({
                            template: gentleCfg.template,
                            patientName: item.paciente.nome,
                            dataHoraIso: `${item.data}T12:00:00-03:00`,
                            valorPendente: item.valor,
                            chavePix: gentleCfg.chavePix,
                          }),
                        )
                        if (!billingUrl) return null
                        return (
                          <a
                            href={billingUrl}
                            target="_blank"
                            rel="noreferrer"
                            title="Abrir WhatsApp com sua mensagem de cobrança gentil e Chave Pix"
                            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 transition-colors"
                          >
                            <WhatsAppLogo variant="color" className="h-3.5 w-3.5" />
                            Cobrar
                          </a>
                        )
                      })()}

                    {item.source === 'sessao' &&
                      item.sessao &&
                      item.paciente &&
                      canEmitirReciboSessao(item.sessao) && (
                        <Button
                          size="sm"
                          variant="outline"
                          title="Emitir comprovante de pagamento do GimPsique para o paciente (diferente do recibo oficial do Receita Saúde)"
                          onClick={() =>
                            void emitirReciboSessaoComRegistro({
                              psicologo,
                              paciente: item.paciente!,
                              sessao: item.sessao!,
                              privacyMode,
                            }).then((res) => {
                              if (!res.cancelled) void loadFinanceiro()
                            })
                          }
                        >
                          <Receipt className="h-3.5 w-3.5" />
                          {(recibosBySessao.get(item.id)?.length ?? 0) > 0
                            ? 'Reemitir Comprovante'
                            : 'Comprovante'}
                        </Button>
                      )}

                    {item.source === 'sessao' && item.sessao && (
                      <Link
                        to={`/pacientes/${item.sessao.paciente_id}`}
                        className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-600 hover:bg-blue-50 hover:text-blue-800 hover:border-blue-200 transition-colors"
                        title="Receitas vindas de sessão são editadas pelo prontuário/sessão do paciente"
                      >
                        <ExternalLink className="h-3 w-3" />
                        Ver sessão
                      </Link>
                    )}

                    {item.source === 'transacao' && item.transacao && (
                      <>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => openEditTransactionModal(item.transacao!)}
                          title="Editar lançamento"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                          Editar
                        </Button>

                        <button
                          type="button"
                          onClick={() => setPendingDeleteItem(item)}
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                          title="Excluir lançamento"
                          aria-label="Excluir lançamento"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Histórico de Alterações Financeiras (Auditoria) */}
      <Card>
        <CardHeader className="border-b border-slate-100 pb-4">
          <CardTitle className="flex items-center gap-2 text-base">
            <History className="h-5 w-5 text-blue-700" />
            Histórico de Alterações Financeiras{!privacyMode && ` (${auditoria.length})`}
          </CardTitle>
          <CardDescription>
            Registro automático de edições/exclusões de lançamentos pagos, pagamentos parciais,
            estornos e créditos
          </CardDescription>
        </CardHeader>
        <CardContent className="pt-4">
          {auditoria.length === 0 ? (
            <p className="py-6 text-center text-xs text-slate-500">
              Nenhuma alteração em lançamentos confirmados registrada até o momento.
            </p>
          ) : (
            <div className="divide-y divide-slate-100">
              {auditoria.map((entry) => (
                <div
                  key={entry.id}
                  className="flex flex-col gap-1 py-3 text-xs sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="space-y-0.5 min-w-0">
                    <p className="font-semibold text-slate-900">
                      {privacyMode
                        ? 'Registro financeiro auditado (Modo Privacidade ativo)'
                        : entry.descricao_item}
                      <span className="ml-2 inline-flex rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold uppercase text-slate-600">
                        {entry.acao.replace('_', ' ')}
                      </span>
                    </p>
                    <p className="text-slate-500">
                      Por <strong>{entry.usuario_nome}</strong> em{' '}
                      {formatShortDatePtBr(entry.created_at)} às {formatTimePtBr(entry.created_at)}
                      {!privacyMode && entry.detalhes ? ` • ${entry.detalhes}` : ''}
                    </p>
                  </div>
                  <div className="shrink-0 font-semibold text-slate-700">
                    {entry.valor_anterior !== null && (
                      <span>{maskCurrency(privacyMode, Number(entry.valor_anterior))}</span>
                    )}
                    {entry.valor_anterior !== null && entry.valor_novo !== null && ' → '}
                    {entry.valor_novo !== null ? (
                      <span className="text-blue-800">
                        {maskCurrency(privacyMode, Number(entry.valor_novo))}
                      </span>
                    ) : (
                      <span className="text-rose-700"> → Excluído</span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Modal Pagamento Parcial / Integral de Sessão */}
      <ConfirmPaymentModal
        open={Boolean(paymentModalSessao)}
        sessao={paymentModalSessao?.sessao ?? null}
        paciente={paymentModalSessao?.paciente ?? null}
        onClose={() => setPaymentModalSessao(null)}
        onSaved={(msg) => {
          setSuccessMsg(msg)
          void loadFinanceiro()
        }}
      />

      {/* Modal Confirmação de Exclusão */}
      {pendingDeleteItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[2px]">
          <div className="w-full max-w-md overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl">
            <div className="border-b border-slate-100 px-6 py-4">
              <h3 className="font-display text-lg font-bold text-slate-900">
                Excluir este lançamento?
              </h3>
            </div>
            <div className="p-6 space-y-4">
              {pendingDeleteItem.status === 'pago' && (
                <Alert tone="warning" title="Lançamento já confirmado como pago">
                  Este lançamento já estava quitado. A exclusão alterará os totais realizados do mês
                  e ficará registrada permanentemente no histórico de auditoria financeira.
                </Alert>
              )}
              <p className="text-sm text-slate-600">
                Tem certeza que deseja excluir{' '}
                <strong className="text-slate-900">
                  {maskClinicalText(privacyMode, pendingDeleteItem.descricao, 'este lançamento')}
                </strong>{' '}
                (
                <span className={cn('font-semibold', privacyMode && 'text-slate-400 select-none')}>
                  {maskCurrency(privacyMode, pendingDeleteItem.valor)}
                </span>
                )? Esta ação não pode ser desfeita.
              </p>
              {modalError && (
                <p
                  role="alert"
                  className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-800"
                >
                  {modalError}
                </p>
              )}

              <div className="flex justify-end gap-2.5 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setPendingDeleteItem(null)}
                  disabled={deletingTx}
                >
                  Cancelar
                </Button>
                <Button
                  type="button"
                  onClick={() => void confirmDeleteTransaction()}
                  disabled={deletingTx}
                  className="bg-rose-600 text-white hover:bg-rose-700"
                >
                  {deletingTx ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Excluindo...
                    </>
                  ) : (
                    <>
                      <Trash2 className="h-4 w-4" />
                      Sim, excluir
                    </>
                  )}
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal Novo / Editar Lançamento */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[2px]">
          <div className="w-full max-w-lg overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl">
            <div className="flex items-center justify-between bg-gradient-to-r from-blue-950 to-blue-700 px-6 py-4 text-white">
              <div>
                <h3 className="font-display text-lg font-bold">
                  {editingTx ? 'Editar Lançamento Financeiro' : 'Novo Lançamento Financeiro'}
                </h3>
                {!editingTx && (
                  <p className="text-[11px] text-blue-100">
                    Valores padrão iniciais: Pendente • PIX (altere conforme necessário)
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-lg p-1 text-blue-100 hover:bg-white/15 cursor-pointer"
                aria-label="Fechar modal"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveTransaction} className="p-6 space-y-4" noValidate>
              {modalError && (
                <Alert tone="error" title="Confira os dados">
                  {modalError}
                </Alert>
              )}

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setTipo('receita')
                    if (!(CATEGORIAS_RECEITA as readonly string[]).includes(categoria)) {
                      setCategoria(CATEGORIAS_RECEITA[0])
                    }
                  }}
                  className={cn(
                    'rounded-xl border py-2.5 text-sm font-semibold transition-all cursor-pointer',
                    tipo === 'receita'
                      ? 'border-blue-600 bg-blue-50 text-blue-900'
                      : 'border-slate-200 text-slate-600',
                  )}
                >
                  Receita
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setTipo('despesa')
                    if (!(CATEGORIAS_DESPESA as readonly string[]).includes(categoria)) {
                      setCategoria(CATEGORIAS_DESPESA[0])
                    }
                  }}
                  className={cn(
                    'rounded-xl border py-2.5 text-sm font-semibold transition-all cursor-pointer',
                    tipo === 'despesa'
                      ? 'border-rose-500 bg-rose-50 text-rose-900'
                      : 'border-slate-200 text-slate-600',
                  )}
                >
                  Despesa
                </button>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <Label htmlFor="tx-cat">Categoria</Label>
                  <Select
                    id="tx-cat"
                    value={categoria}
                    onChange={(e) => setCategoria(e.target.value)}
                  >
                    {(tipo === 'receita' ? CATEGORIAS_RECEITA : CATEGORIAS_DESPESA).map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </Select>
                </div>

                <div>
                  <Label htmlFor="tx-val">Valor (R$) *</Label>
                  <Input
                    id="tx-val"
                    type="text"
                    inputMode="decimal"
                    placeholder="Ex.: 250,00 ou 1.234,56"
                    value={valor}
                    onChange={(e) => {
                      setValor(e.target.value)
                      setValorRoundingNotice(null)
                    }}
                    onBlur={handleBlurTxValor}
                    required
                  />
                  {valorRoundingNotice && (
                    <p className="mt-1 text-[11px] font-medium text-blue-700">
                      {valorRoundingNotice}
                    </p>
                  )}
                </div>
              </div>

              <div>
                <Label htmlFor="tx-desc">Descrição *</Label>
                <Input
                  id="tx-desc"
                  placeholder={
                    tipo === 'receita'
                      ? 'Ex.: Pacote mensal 4 sessões'
                      : 'Ex.: Sublocação sala consultório'
                  }
                  value={descricao}
                  onChange={(e) => setDescricao(e.target.value)}
                  required
                />
              </div>

              {tipo === 'receita' && pacientes.length > 0 && (
                <div>
                  <Label htmlFor="tx-pac">Vincular a paciente (opcional)</Label>
                  <Select
                    id="tx-pac"
                    value={pacienteId}
                    onChange={(e) => setPacienteId(e.target.value)}
                  >
                    <option value="">Nenhum</option>
                    {pacientes.map((p, idx) => (
                      <option key={p.id} value={p.id}>
                        {privacyMode ? `Paciente oculto #${idx + 1}` : p.nome}
                      </option>
                    ))}
                  </Select>
                </div>
              )}

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div>
                  <Label htmlFor="tx-data">Data *</Label>
                  <Input
                    id="tx-data"
                    type="text"
                    inputMode="numeric"
                    maxLength={10}
                    placeholder="dd/mm/aaaa"
                    value={dataVencimentoText}
                    onChange={(e) => setDataVencimentoText(formatDateBrInput(e.target.value))}
                    onPaste={(e) => {
                      e.preventDefault()
                      setDataVencimentoText(formatDateBrInput(e.clipboardData.getData('text')))
                    }}
                    required
                  />
                </div>

                <div>
                  <Label htmlFor="tx-status">Status</Label>
                  <Select
                    id="tx-status"
                    value={status}
                    onChange={(e) => setStatus(e.target.value as StatusTransacao)}
                  >
                    <option value="pendente">Pendente</option>
                    <option value="pago">Pago</option>
                    <option value="atrasado">Atrasado</option>
                  </Select>
                </div>

                <div>
                  <Label htmlFor="tx-forma">Forma</Label>
                  <Select
                    id="tx-forma"
                    value={formaPagamento}
                    onChange={(e) =>
                      setFormaPagamento(e.target.value as FormaPagamentoTransacao | '')
                    }
                  >
                    <option value="pix">PIX</option>
                    <option value="cartao_credito">Crédito</option>
                    <option value="cartao_debito">Débito</option>
                    <option value="transferencia">Transferência</option>
                    <option value="dinheiro">Dinheiro</option>
                    <option value="boleto">Boleto</option>
                    <option value="convenio">Convênio</option>
                  </Select>
                </div>
              </div>

              {editingTx && editingTx.status === 'pago' && (
                <div className="rounded-2xl border border-amber-300 bg-amber-50 p-3.5 text-xs text-amber-950 space-y-2">
                  <div className="flex items-start gap-2">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                    <p>
                      <strong>Atenção:</strong> este lançamento já estava confirmado como{' '}
                      <strong>Pago</strong> ({formatCurrency(Number(editingTx.valor))}). Qualquer
                      alteração será registrada no histórico de auditoria financeira.
                    </p>
                  </div>
                  <label className="flex items-center gap-2 font-semibold cursor-pointer">
                    <input
                      type="checkbox"
                      checked={confirmPaidEdit}
                      onChange={(e) => setConfirmPaidEdit(e.target.checked)}
                      className="h-4 w-4 rounded border-amber-400 text-blue-700"
                    />
                    <span>Confirmo que desejo alterar este lançamento já pago</span>
                  </label>
                </div>
              )}

              {modalError && (
                <p
                  role="alert"
                  className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-800"
                >
                  {modalError}
                </p>
              )}

              <div className="flex justify-end gap-2.5 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setModalOpen(false)}
                  disabled={savingTx}
                >
                  Cancelar
                </Button>
                <Button type="submit" disabled={savingTx}>
                  {savingTx ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Salvando...
                    </>
                  ) : editingTx ? (
                    'Salvar alterações'
                  ) : (
                    'Salvar Lançamento'
                  )}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* Modal de confirmação de envio da Cobrança Gentil pelo WhatsApp (a partir de Lançamentos) */}
      {pendingLedgerWhatsConfirm && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="ledger-cobranca-whats-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[2px]"
        >
          <div className="w-full max-w-md overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl">
            <div className="border-b border-emerald-100 bg-emerald-50/80 px-6 py-4 flex items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#25D366] text-white">
                <WhatsAppLogo className="h-5 w-5" />
              </div>
              <div>
                <h3
                  id="ledger-cobranca-whats-title"
                  className="font-display text-base font-bold text-slate-900"
                >
                  Você enviou a cobrança?
                </h3>
                <p className="text-xs text-slate-600">
                  {maskPatientName(privacyMode, pendingLedgerWhatsConfirm.paciente.nome)} • Sessão de{' '}
                  {formatShortDatePtBr(pendingLedgerWhatsConfirm.sessao.data_hora)}
                </p>
              </div>
            </div>
            <div className="p-6 space-y-4">
              <p className="text-sm leading-relaxed text-slate-700">
                Só registramos a cobrança de{' '}
                <strong>{maskCurrency(privacyMode, pendingLedgerWhatsConfirm.valorPendente)}</strong>{' '}
                na sessão se você realmente enviou a mensagem no WhatsApp.
              </p>
              <div className="flex flex-wrap justify-end gap-2">
                <Button
                  type="button"
                  variant="outline"
                  disabled={savingLedgerWhatsConfirm}
                  onClick={() => setPendingLedgerWhatsConfirm(null)}
                >
                  Não enviei
                </Button>
                <Button
                  type="button"
                  disabled={savingLedgerWhatsConfirm}
                  onClick={async () => {
                    if (!psicologo || !pendingLedgerWhatsConfirm || savingLedgerWhatsConfirm) return
                    setSavingLedgerWhatsConfirm(true)
                    setError(null)
                    try {
                      const res = await registrarCobrancaEnviada({
                        psicologoId: psicologo.id,
                        pacienteId: pendingLedgerWhatsConfirm.paciente.id,
                        sessao: pendingLedgerWhatsConfirm.sessao,
                        canal: 'whatsapp',
                        valor: pendingLedgerWhatsConfirm.valorPendente,
                        mensagemResumo: pendingLedgerWhatsConfirm.mensagem,
                      })
                      setPendingLedgerWhatsConfirm(null)
                      if (!res.ok) {
                        setError(res.error || 'Não foi possível registrar a cobrança no histórico.')
                      } else {
                        setSuccessMsg('Cobrança gentil registrada na sessão e no histórico!')
                        await loadFinanceiro()
                      }
                    } finally {
                      setSavingLedgerWhatsConfirm(false)
                    }
                  }}
                  className="bg-emerald-600 text-white hover:bg-emerald-700"
                >
                  {savingLedgerWhatsConfirm ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Registrando...
                    </>
                  ) : (
                    'Sim, enviei'
                  )}
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}
        </>
      )}
    </div>
  )
}
