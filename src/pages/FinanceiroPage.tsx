import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowDownRight,
  ArrowUpRight,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Edit3,
  ExternalLink,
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
import { neon } from '@/lib/neon'
import { maskClinicalText, maskCurrency, maskPatientName } from '@/lib/privacy'
import { printReciboSessao } from '@/lib/printDocuments'
import {
  canEmitirReciboSessao,
  getEffectivePaymentStatus,
  isAbsenceStatus,
  shouldCountSessionAsPending,
  shouldCountSessionAsRecebido,
  shouldIncludeSessionInFinanceiro,
} from '@/lib/sessionBilling'
import {
  cn,
  formatCurrency,
  formatDateBrInput,
  formatShortDatePtBr,
  isoDateToBr,
  MAX_TRANSACTION_VALUE,
  parseDateBrToIso,
  validateMonetaryValue,
} from '@/lib/utils'
import type {
  FormaPagamentoTransacao,
  Paciente,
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
  status: 'pago' | 'pendente' | 'atrasado' | 'pacote' | 'isento'
  data: string
  formaPagamento: string | null
  sessao?: Sessao
  paciente?: Paciente
  transacao?: TransacaoFinanceira
}

const CATEGORIAS_RECEITA = ['Sessão avulsa', 'Pacote mensal', 'Avaliação psicológica', 'Palestra / Supervisão', 'Outros']
const CATEGORIAS_DESPESA = ['Aluguel / Sublocação', 'Supervisão clínica', 'Anuidade CRP', 'Softwares e Plataformas', 'Impostos / Contabilidade', 'Marketing', 'Outros']

export function FinanceiroPage() {
  const { psicologo } = useAuth()
  const { privacyMode } = usePrivacy()

  const now = new Date()
  const [selectedMonth, setSelectedMonth] = useState(now.getMonth())
  const [selectedYear, setSelectedYear] = useState(now.getFullYear())
  const [filter, setFilter] = useState<LedgerFilter>('todos')

  const [pacientes, setPacientes] = useState<Paciente[]>([])
  const [sessoes, setSessoes] = useState<Sessao[]>([])
  const [transacoes, setTransacoes] = useState<TransacaoFinanceira[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [successMsg, setSuccessMsg] = useState<string | null>(null)

  // Modal Novo / Editar Lançamento
  const [modalOpen, setModalOpen] = useState(false)
  const [editingTxId, setEditingTxId] = useState<string | null>(null)
  const [tipo, setTipo] = useState<TipoTransacao>('despesa')
  const [categoria, setCategoria] = useState(CATEGORIAS_DESPESA[0])
  const [descricao, setDescricao] = useState('')
  const [valor, setValor] = useState('')
  const [status, setStatus] = useState<StatusTransacao>('pendente')
  const [formaPagamento, setFormaPagamento] = useState<FormaPagamentoTransacao | ''>('pix')
  const [dataVencimentoText, setDataVencimentoText] = useState(() =>
    isoDateToBr(new Date().toISOString().slice(0, 10)),
  )
  const [pacienteId, setPacienteId] = useState('')
  const [modalError, setModalError] = useState<string | null>(null)
  const [savingTx, setSavingTx] = useState(false)

  // Modal Confirmação de Exclusão
  const [pendingDeleteItem, setPendingDeleteItem] = useState<LedgerItem | null>(null)
  const [deletingTx, setDeletingTx] = useState(false)

  const loadFinanceiro = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const [pacRes, sesRes, txRes] = await Promise.all([
        neon.from('pacientes').select('*').order('nome', { ascending: true }),
        neon.from('sessoes').select('*').order('data_hora', { ascending: false }),
        neon
          .from('transacoes_financeiras')
          .select('*')
          .order('data_vencimento', { ascending: false }),
      ])

      if (pacRes.error) throw new Error(pacRes.error.message)
      if (sesRes.error) throw new Error(sesRes.error.message)
      if (txRes.error) throw new Error(txRes.error.message)

      setPacientes((pacRes.data as Paciente[] | null) ?? [])
      setSessoes((sesRes.data as Sessao[] | null) ?? [])
      setTransacoes((txRes.data as TransacaoFinanceira[] | null) ?? [])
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

  const monthData = useMemo(() => {
    const items: LedgerItem[] = []
    let recebido = 0
    let aReceber = 0
    let despesasPagas = 0
    let aPagar = 0

    for (const s of sessoes) {
      if (linkedSessionIds.has(s.id) || !shouldIncludeSessionInFinanceiro(s)) continue
      const dt = new Date(s.data_hora)
      if (dt.getMonth() !== selectedMonth || dt.getFullYear() !== selectedYear) continue

      const val = Number(s.valor ?? 0)
      const pac = pacientesById.get(s.paciente_id)
      if (shouldCountSessionAsRecebido(s)) recebido += val
      if (shouldCountSessionAsPending(s)) aReceber += val

      const isChargedAbsence = isAbsenceStatus(s.status) && Boolean(s.cobrar_falta)
      const effectiveStatus = getEffectivePaymentStatus(s)

      items.push({
        id: s.id,
        source: 'sessao',
        tipo: 'receita',
        descricao: isChargedAbsence
          ? 'Sessão de psicoterapia (Falta cobrada)'
          : 'Sessão de psicoterapia',
        categoria: isChargedAbsence ? 'Falta cobrada' : 'Sessão',
        pacienteNome: pac?.nome ?? 'Paciente',
        valor: val,
        status: effectiveStatus,
        data: s.data_hora.slice(0, 10),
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
      aReceber,
      despesasPagas,
      aPagar,
      saldoLiquido: recebido - despesasPagas,
    }
  }, [sessoes, transacoes, selectedMonth, selectedYear, pacientesById, linkedSessionIds])

  const filteredItems = useMemo(() => {
    return monthData.items.filter((item) => {
      if (filter === 'receitas') return item.tipo === 'receita'
      if (filter === 'despesas') return item.tipo === 'despesa'
      if (filter === 'pendentes') return item.status === 'pendente' || item.status === 'atrasado'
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

      for (const s of sessoes) {
        if (linkedSessionIds.has(s.id) || !shouldCountSessionAsRecebido(s)) {
          continue
        }
        const dt = new Date(s.data_hora)
        if (dt.getMonth() === m && dt.getFullYear() === y) rec += Number(s.valor ?? 0)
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
    const today = new Date().toISOString().slice(0, 10)

    if (item.source === 'sessao') {
      const { error: err } = await neon
        .from('sessoes')
        .update({ status_pagamento: 'pago', data_pagamento: today })
        .eq('id', item.id)
      if (err) {
        setError(err.message)
        return
      }
    } else {
      const { error: err } = await neon
        .from('transacoes_financeiras')
        .update({ status: 'pago', data_pagamento: today })
        .eq('id', item.id)
      if (err) {
        setError(err.message)
        return
      }
    }

    setSuccessMsg('Pagamento confirmado!')
    await loadFinanceiro()
  }

  function openNewTransactionModal() {
    setEditingTxId(null)
    setTipo('despesa')
    setCategoria(CATEGORIAS_DESPESA[0])
    setDescricao('')
    setValor('')
    setStatus('pendente')
    setFormaPagamento('pix')
    setDataVencimentoText(isoDateToBr(new Date().toISOString().slice(0, 10)))
    setPacienteId('')
    setModalError(null)
    setModalOpen(true)
  }

  function openEditTransactionModal(tx: TransacaoFinanceira) {
    setEditingTxId(tx.id)
    setTipo(tx.tipo)
    setCategoria(tx.categoria)
    setDescricao(tx.descricao)
    setValor(String(tx.valor))
    setStatus(tx.status === 'cancelado' ? 'pendente' : tx.status)
    setFormaPagamento(tx.forma_pagamento ?? 'pix')
    setDataVencimentoText(isoDateToBr(tx.data_vencimento))
    setPacienteId(tx.paciente_id ?? '')
    setModalError(null)
    setModalOpen(true)
  }

  async function confirmDeleteTransaction() {
    if (!pendingDeleteItem || deletingTx) return
    setDeletingTx(true)
    setError(null)
    setSuccessMsg(null)

    try {
      const { data, error: err } = await neon
        .from('transacoes_financeiras')
        .delete()
        .eq('id', pendingDeleteItem.id)
        .select('id')

      if (err) throw new Error(err.message)
      if (!data || data.length === 0) {
        throw new Error('Não foi possível excluir este lançamento. Tente atualizar a página.')
      }

      const deletedId = pendingDeleteItem.id
      setPendingDeleteItem(null)
      setTransacoes((prev) => prev.filter((t) => t.id !== deletedId))
      setSuccessMsg('Lançamento excluído com sucesso!')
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

    const valorCheck = validateMonetaryValue(valor, MAX_TRANSACTION_VALUE)
    if (valorCheck.error) {
      setModalError(valorCheck.error)
      return
    }
    if (!descricao.trim() || valorCheck.value === null) {
      setModalError('Informe uma descrição e um valor válido.')
      return
    }
    const parsedValor = valorCheck.value

    const parsedDateIso = parseDateBrToIso(dataVencimentoText)
    if (!parsedDateIso) {
      setModalError('Data inválida. Informe ou cole no formato dd/mm/aaaa (ex.: 15/12/2026).')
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
      if (editingTxId) {
        const { error: updateErr } = await neon
          .from('transacoes_financeiras')
          .update(record)
          .eq('id', editingTxId)

        if (updateErr) throw new Error(updateErr.message)

        setModalOpen(false)
        setEditingTxId(null)
        setSuccessMsg('Lançamento atualizado com sucesso!')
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

      {/* 5 KPIs financeiros (Realizado vs. Pendente) */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
        <Card>
          <CardContent className="p-5">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Recebido
              </p>
              <ArrowUpRight className="h-4.5 w-4.5 text-emerald-600" />
            </div>
            {loading ? (
              <div
                className="mt-2.5 h-8 w-28 animate-pulse rounded-lg bg-slate-200/80"
                aria-label="Carregando"
              />
            ) : (
              <p
                className={cn(
                  'mt-2 font-display text-2xl font-bold text-emerald-700',
                  privacyMode && 'text-slate-400 select-none',
                )}
              >
                {maskCurrency(privacyMode, monthData.recebido)}
              </p>
            )}
            <p className="mt-1 text-[11px] text-slate-500">Pagamentos confirmados</p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-5">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                A Receber
              </p>
              <Wallet className="h-4.5 w-4.5 text-amber-600" />
            </div>
            {loading ? (
              <div
                className="mt-2.5 h-8 w-28 animate-pulse rounded-lg bg-slate-200/80"
                aria-label="Carregando"
              />
            ) : (
              <p
                className={cn(
                  'mt-2 font-display text-2xl font-bold text-amber-700',
                  privacyMode && 'text-slate-400 select-none',
                )}
              >
                {maskCurrency(privacyMode, monthData.aReceber)}
              </p>
            )}
            <p className="mt-1 text-[11px] text-slate-500">Receitas pendentes</p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-5">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Despesas Pagas
              </p>
              <ArrowDownRight className="h-4.5 w-4.5 text-rose-600" />
            </div>
            {loading ? (
              <div
                className="mt-2.5 h-8 w-28 animate-pulse rounded-lg bg-slate-200/80"
                aria-label="Carregando"
              />
            ) : (
              <p
                className={cn(
                  'mt-2 font-display text-2xl font-bold text-rose-700',
                  privacyMode && 'text-slate-400 select-none',
                )}
              >
                {maskCurrency(privacyMode, monthData.despesasPagas)}
              </p>
            )}
            <p className="mt-1 text-[11px] text-slate-500">Saídas já quitadas</p>
          </CardContent>
        </Card>

        <Card className="border-orange-200/70 bg-orange-50/30">
          <CardContent className="p-5">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold uppercase tracking-wide text-orange-800">
                A Pagar
              </p>
              <Clock className="h-4.5 w-4.5 text-orange-600" />
            </div>
            {loading ? (
              <div
                className="mt-2.5 h-8 w-28 animate-pulse rounded-lg bg-orange-200/60"
                aria-label="Carregando"
              />
            ) : (
              <p
                className={cn(
                  'mt-2 font-display text-2xl font-bold text-orange-700',
                  privacyMode && 'text-slate-400 select-none',
                )}
              >
                {maskCurrency(privacyMode, monthData.aPagar)}
              </p>
            )}
            <p className="mt-1 text-[11px] text-slate-500">Despesas pendentes</p>
          </CardContent>
        </Card>

        <Card className="border-blue-200/80 bg-blue-50/40 sm:col-span-2 lg:col-span-1">
          <CardContent className="p-5">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold uppercase tracking-wide text-blue-800">
                Saldo do Mês
              </p>
              <TrendingUp className="h-4.5 w-4.5 text-blue-700" />
            </div>
            {loading ? (
              <div
                className="mt-2.5 h-8 w-28 animate-pulse rounded-lg bg-blue-200/70"
                aria-label="Carregando"
              />
            ) : (
              <p
                className={cn(
                  'mt-2 font-display text-2xl font-bold',
                  monthData.saldoLiquido >= 0 ? 'text-blue-900' : 'text-rose-700',
                  privacyMode && 'text-slate-400 select-none',
                )}
              >
                {maskCurrency(privacyMode, monthData.saldoLiquido)}
              </p>
            )}
            <p className="mt-1 text-[11px] text-blue-900/70">Recebido − Despesas pagas</p>
          </CardContent>
        </Card>
      </div>

      {/* Gráfico 6 meses */}
      <Card>
        <CardHeader className="border-b border-slate-100 pb-4">
          <CardTitle className="text-base sm:text-lg">Receitas vs. Despesas (Últimos 6 meses)</CardTitle>
          <CardDescription>Comparativo mensal do fluxo de caixa do consultório</CardDescription>
        </CardHeader>
        <CardContent className="pt-6">
          {loading ? (
            <div className="h-64 w-full animate-pulse rounded-2xl bg-slate-100" />
          ) : privacyMode ? (
            <div className="flex h-64 flex-col items-center justify-center rounded-2xl border border-dashed border-slate-200 bg-slate-50/70 px-6 text-center select-none">
              <p className="text-sm font-semibold text-slate-700">
                Gráfico financeiro oculto no Modo Privacidade
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Desligue o Modo Privacidade (Ctrl + Shift + P) para visualizar receitas e despesas.
              </p>
            </div>
          ) : (
            <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartSeries} margin={{ top: 10, right: 16, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E2E8F0" />
                <XAxis
                  dataKey="mes"
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: '#64748B', fontSize: 12 }}
                />
                <YAxis
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: '#64748B', fontSize: 12 }}
                  width={76}
                  tickFormatter={(v: number) => `R$ ${v}`}
                />
                <Tooltip
                  contentStyle={{
                    borderRadius: '12px',
                    border: '1px solid #DBEAFE',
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
                <Bar dataKey="receitas" fill="#1D4ED8" radius={[8, 8, 0, 0]} maxBarSize={36} />
                <Bar dataKey="despesas" fill="#94A3B8" radius={[8, 8, 0, 0]} maxBarSize={36} />
              </BarChart>
            </ResponsiveContainer>
          </div>
          )}
        </CardContent>
      </Card>

      {/* Extrato Consolidado */}
      <Card>
        <CardHeader className="flex flex-col gap-3 border-b border-slate-100 pb-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle className="text-base sm:text-lg">
              Lançamentos de {monthTitle}
              {!loading && ` (${filteredItems.length})`}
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
                          privacyMode &&
                            item.tipo === 'receita' &&
                            item.source === 'transacao' &&
                            'text-slate-500 italic select-none',
                        )}
                      >
                        {item.tipo === 'receita' && item.source === 'transacao'
                          ? maskClinicalText(privacyMode, item.descricao, 'Receita oculta')
                          : item.descricao}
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
                        {item.categoria}
                      </Badge>
                    </div>
                    <p className="mt-0.5 text-xs text-slate-500">
                      {formatShortDatePtBr(item.data)}
                      {item.formaPagamento ? ` • ${item.formaPagamento.toUpperCase()}` : ''}
                      {item.source === 'sessao' && ' • Editável na sessão'}
                    </p>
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
                          : item.status === 'pendente' || item.status === 'atrasado'
                            ? 'amber'
                            : 'slate'
                      }
                    >
                      {item.status === 'pago'
                        ? 'Pago'
                        : item.status === 'pendente'
                          ? 'Pendente'
                          : item.status === 'atrasado'
                            ? 'Atrasado'
                            : item.status === 'pacote'
                              ? 'Pacote'
                              : 'Isento'}
                    </Badge>

                    {(item.status === 'pendente' || item.status === 'atrasado') && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => void handleConfirmPayment(item)}
                        className="border-emerald-200 text-emerald-700 hover:bg-emerald-50"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Confirmar
                      </Button>
                    )}

                    {item.source === 'sessao' &&
                      item.sessao &&
                      item.paciente &&
                      canEmitirReciboSessao(item.sessao) && (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() =>
                            printReciboSessao({
                              psicologo,
                              paciente: item.paciente!,
                              sessao: item.sessao!,
                            })
                          }
                        >
                          <Receipt className="h-3.5 w-3.5" />
                          Recibo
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
              <p className="text-sm text-slate-600">
                Tem certeza que deseja excluir{' '}
                <strong className="text-slate-900">
                  {pendingDeleteItem.tipo === 'receita' && pendingDeleteItem.source === 'transacao'
                    ? maskClinicalText(privacyMode, pendingDeleteItem.descricao, 'este lançamento')
                    : pendingDeleteItem.descricao}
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
                  {editingTxId ? 'Editar Lançamento Financeiro' : 'Novo Lançamento Financeiro'}
                </h3>
                {!editingTxId && (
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
                    type="number"
                    step="0.01"
                    min="0"
                    placeholder="250.00"
                    value={valor}
                    onChange={(e) => setValor(e.target.value)}
                    required
                  />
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
                  ) : editingTxId ? (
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
    </div>
  )
}
