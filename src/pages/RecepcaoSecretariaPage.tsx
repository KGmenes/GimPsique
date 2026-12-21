import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import {
  CalendarCheck2,
  CalendarClock,
  CalendarPlus,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Phone,
  RefreshCw,
  ShieldCheck,
  UserPlus,
  Wallet,
  X,
} from 'lucide-react'
import { WhatsAppLogo } from '@/components/brand/SocialIcons'
import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Badge, Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input, Label, Select } from '@/components/ui/input'
import {
  executarAcaoSecretariaAgenda,
  obterAgendaEquipe,
  obterPagamentosSecretaria,
  marcarPagamentoSecretaria,
  type AgendaEquipeResponse,
  type AgendaEquipeSessao,
  type SecretariaPagamentoItem,
} from '@/lib/clinicaApi'
import { buildWhatsAppUrl, cn, formatCurrency, formatShortDatePtBr, formatTimePtBr } from '@/lib/utils'

interface Props {
  initialTab?: 'agenda' | 'pagamentos'
}

export function RecepcaoSecretariaPage({ initialTab = 'agenda' }: Props) {
  const [tab, setTab] = useState<'agenda' | 'pagamentos'>(initialTab)
  const [weekOffset, setWeekOffset] = useState(0)
  const [psychFilter, setPsychFilter] = useState('todos')
  const [agendaData, setAgendaData] = useState<AgendaEquipeResponse | null>(null)
  const [loadingAgenda, setLoadingAgenda] = useState(true)

  const [mesPagamentos, setMesPagamentos] = useState(() => new Date().toISOString().slice(0, 7))
  const [pagamentos, setPagamentos] = useState<SecretariaPagamentoItem[]>([])
  const [loadingPag, setLoadingPag] = useState(false)

  const [notice, setNotice] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busyId, setBusyId] = useState<string | null>(null)

  // Modal: Agendar sessão
  const [showNewSession, setShowNewSession] = useState(false)
  const [newPsychId, setNewPsychId] = useState('')
  const [newPacienteId, setNewPacienteId] = useState('')
  const [newData, setNewData] = useState(() => new Date().toISOString().slice(0, 10))
  const [newHora, setNewHora] = useState('09:00')
  const [newModalidade, setNewModalidade] = useState<'presencial' | 'online'>('presencial')

  // Modal: Novo paciente básico (SOMENTE nome e telefone)
  const [showNewPatient, setShowNewPatient] = useState(false)
  const [pacPsychId, setPacPsychId] = useState('')
  const [pacNome, setPacNome] = useState('')
  const [pacTelefone, setPacTelefone] = useState('')

  // Modal: Remarcar sessão
  const [rescheduleTarget, setRescheduleTarget] = useState<AgendaEquipeSessao | null>(null)
  const [rescheduleDate, setRescheduleDate] = useState('')
  const [rescheduleTime, setRescheduleTime] = useState('09:00')

  // Modal: Marcar pago
  const [payTarget, setPayTarget] = useState<SecretariaPagamentoItem | null>(null)
  const [payForma, setPayForma] = useState('pix')

  useEffect(() => {
    setTab(initialTab)
  }, [initialTab])

  const range = useMemo(() => {
    const now = new Date()
    const day = now.getDay()
    const mondayDiff = day === 0 ? -6 : 1 - day
    const start = new Date(now)
    start.setDate(now.getDate() + mondayDiff + weekOffset * 7)
    start.setHours(0, 0, 0, 0)
    const end = new Date(start)
    end.setDate(start.getDate() + 6)
    end.setHours(23, 59, 59, 999)
    return { start, end }
  }, [weekOffset])

  const loadAgenda = useCallback(async () => {
    setLoadingAgenda(true)
    setError(null)
    try {
      const res = await obterAgendaEquipe({
        inicioIso: range.start.toISOString(),
        fimIso: range.end.toISOString(),
      })
      setAgendaData(res)
      if (!newPsychId && res.profissionais[0]) {
        setNewPsychId(res.profissionais[0].psicologo_id)
        setPacPsychId(res.profissionais[0].psicologo_id)
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível carregar a agenda da clínica.')
    } finally {
      setLoadingAgenda(false)
    }
  }, [newPsychId, range.end, range.start])

  const loadPagamentos = useCallback(async () => {
    setLoadingPag(true)
    setError(null)
    try {
      const res = await obterPagamentosSecretaria(mesPagamentos)
      setPagamentos(res.itens)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível carregar os pagamentos.')
    } finally {
      setLoadingPag(false)
    }
  }, [mesPagamentos])

  useEffect(() => {
    void loadAgenda()
  }, [loadAgenda])

  useEffect(() => {
    if (tab === 'pagamentos') {
      void loadPagamentos()
    }
  }, [tab, loadPagamentos])

  const filteredSessions = useMemo(() => {
    if (!agendaData) return []
    return agendaData.sessoes.filter(
      (s) => psychFilter === 'todos' || s.psicologo_id === psychFilter,
    )
  }, [agendaData, psychFilter])

  const patientsForSelectedPsych = useMemo(() => {
    if (!agendaData || !newPsychId) return []
    return agendaData.pacientes_recepcao.filter((p) => p.psicologo_id === newPsychId)
  }, [agendaData, newPsychId])

  const pagamentosSummary = useMemo(() => {
    let pagos = 0
    let pendentes = 0
    let totalPago = 0
    let totalPendente = 0
    for (const item of pagamentos) {
      if (item.status_pagamento === 'pago') {
        pagos += 1
        totalPago += item.valor_pago || item.valor
      } else if (item.status_pagamento === 'pendente' || item.status_pagamento === 'parcial') {
        pendentes += 1
        totalPendente += Math.max(0, item.valor - item.valor_pago)
      }
    }
    return { pagos, pendentes, totalPago, totalPendente }
  }, [pagamentos])

  async function handleConfirmPresence(sessaoId: string) {
    setBusyId(sessaoId)
    setError(null)
    setNotice(null)
    try {
      await executarAcaoSecretariaAgenda({ subacao: 'confirmar_presenca', sessaoId })
      setNotice('Presença confirmada na agenda!')
      await loadAgenda()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível confirmar presença.')
    } finally {
      setBusyId(null)
    }
  }

  async function handleCreateSession(e: FormEvent) {
    e.preventDefault()
    if (!newPsychId || !newPacienteId || !newData || !newHora) {
      setError('Escolha o profissional, o paciente, a data e o horário.')
      return
    }
    setBusyId('create_session')
    setError(null)
    setNotice(null)
    try {
      const isoDateTime = `${newData}T${newHora}:00-03:00`
      await executarAcaoSecretariaAgenda({
        subacao: 'criar_sessao',
        psicologoId: newPsychId,
        pacienteId: newPacienteId,
        dataHora: isoDateTime,
        modalidade: newModalidade,
      })
      setShowNewSession(false)
      setNewPacienteId('')
      setNotice('Sessão agendada com sucesso!')
      await loadAgenda()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível agendar a sessão.')
    } finally {
      setBusyId(null)
    }
  }

  async function handleCreateBasicPatient(e: FormEvent) {
    e.preventDefault()
    if (!pacPsychId || !pacNome.trim()) {
      setError('Informe o profissional e o nome do paciente.')
      return
    }
    setBusyId('create_patient')
    setError(null)
    setNotice(null)
    try {
      const res = await executarAcaoSecretariaAgenda({
        subacao: 'cadastrar_paciente_basico',
        psicologoId: pacPsychId,
        nome: pacNome.trim(),
        telefone: pacTelefone.trim(),
      })
      setShowNewPatient(false)
      setPacNome('')
      setPacTelefone('')
      setNotice(`Contato de ${res.paciente?.nome || 'paciente'} cadastrado para agendamento!`)
      await loadAgenda()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível cadastrar o contato.')
    } finally {
      setBusyId(null)
    }
  }

  async function handleReschedule(e: FormEvent) {
    e.preventDefault()
    if (!rescheduleTarget || !rescheduleDate || !rescheduleTime) return
    setBusyId(rescheduleTarget.id)
    setError(null)
    setNotice(null)
    try {
      await executarAcaoSecretariaAgenda({
        subacao: 'remarcar_sessao',
        sessaoId: rescheduleTarget.id,
        dataHora: `${rescheduleDate}T${rescheduleTime}:00-03:00`,
      })
      setRescheduleTarget(null)
      setNotice('Sessão remarcada com sucesso!')
      await loadAgenda()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível remarcar a sessão.')
    } finally {
      setBusyId(null)
    }
  }

  async function handleConfirmPayment(e: FormEvent) {
    e.preventDefault()
    if (!payTarget) return
    setBusyId(payTarget.sessao_id)
    setError(null)
    setNotice(null)
    try {
      await marcarPagamentoSecretaria({ sessaoId: payTarget.sessao_id, formaPagamento: payForma })
      setPayTarget(null)
      setNotice('Pagamento marcado como recebido!')
      await loadPagamentos()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível registrar o pagamento.')
    } finally {
      setBusyId(null)
    }
  }

  return (
    <div className="space-y-5">
      <Card className="border-blue-100 bg-blue-50/40">
        <CardContent className="p-4 flex items-start gap-3">
          <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-blue-700" />
          <div className="space-y-1">
            <p className="font-display text-sm sm:text-base font-bold text-slate-900">
              Recepção e Secretária da Clínica
            </p>
            <p className="text-xs text-slate-600 leading-relaxed">
              Aqui você organiza a agenda da equipe (marcar, remarcar e confirmar presença), fala
              com pacientes pelo WhatsApp e acompanha pagamentos e cobranças prontas. Por sigilo
              profissional, prontuários, anotações clínicas, indicadores emocionais e configurações
              de assinatura não aparecem neste acesso.
            </p>
          </div>
        </CardContent>
      </Card>

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setTab('agenda')}
          className={cn(
            'inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs sm:text-sm font-semibold cursor-pointer transition-colors',
            tab === 'agenda'
              ? 'bg-blue-700 text-white shadow-xs'
              : 'bg-white border border-slate-200 text-slate-600 hover:border-blue-300',
          )}
        >
          <CalendarClock className="h-4 w-4" />
          Agenda da Clínica
        </button>
        <button
          type="button"
          onClick={() => setTab('pagamentos')}
          className={cn(
            'inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs sm:text-sm font-semibold cursor-pointer transition-colors',
            tab === 'pagamentos'
              ? 'bg-blue-700 text-white shadow-xs'
              : 'bg-white border border-slate-200 text-slate-600 hover:border-blue-300',
          )}
        >
          <Wallet className="h-4 w-4" />
          Pagamentos e Cobranças
        </button>
      </div>

      {notice && <Alert tone="success">{notice}</Alert>}
      {error && <Alert tone="error">{error}</Alert>}

      {tab === 'agenda' ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <Button variant="outline" size="sm" onClick={() => setWeekOffset((w) => w - 1)}>
                <ChevronLeft className="h-4 w-4" />
              </Button>
              <span className="text-xs sm:text-sm font-semibold text-slate-800">
                {formatShortDatePtBr(range.start.toISOString())} —{' '}
                {formatShortDatePtBr(range.end.toISOString())}
              </span>
              <Button variant="outline" size="sm" onClick={() => setWeekOffset((w) => w + 1)}>
                <ChevronRight className="h-4 w-4" />
              </Button>
              <Select
                value={psychFilter}
                onChange={(e) => setPsychFilter(e.target.value)}
                className="h-9 text-xs w-44"
              >
                <option value="todos">Todos os psicólogos</option>
                {(agendaData?.profissionais ?? []).map((p) => (
                  <option key={p.psicologo_id} value={p.psicologo_id}>
                    {p.nome}
                  </option>
                ))}
              </Select>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Button size="sm" variant="outline" onClick={() => setShowNewPatient(true)}>
                <UserPlus className="h-4 w-4" />
                Novo contato
              </Button>
              <Button size="sm" onClick={() => setShowNewSession(true)}>
                <CalendarPlus className="h-4 w-4" />
                Agendar sessão
              </Button>
              <Button size="sm" variant="outline" onClick={() => void loadAgenda()} disabled={loadingAgenda}>
                <RefreshCw className={`h-4 w-4 ${loadingAgenda ? 'animate-spin' : ''}`} />
              </Button>
            </div>
          </div>

          {loadingAgenda ? (
            <div className="py-10 text-center text-sm text-slate-500">Carregando agenda da clínica...</div>
          ) : filteredSessions.length === 0 ? (
            <Card>
              <CardContent className="p-8 text-center text-sm text-slate-500">
                Nenhuma sessão agendada nesta semana.
              </CardContent>
            </Card>
          ) : (
            <div className="space-y-2.5">
              {filteredSessions.map((s) => {
                const whatsMsg = `Olá, ${s.paciente_nome?.split(' ')[0] || ''}! Passando para confirmar sua sessão com ${s.psicologo_nome} em ${formatShortDatePtBr(s.data_hora)} às ${formatTimePtBr(s.data_hora)}. Qualquer imprevisto, pode nos avisar por aqui.`
                const whatsUrl = s.paciente_telefone
                  ? buildWhatsAppUrl(s.paciente_telefone, whatsMsg)
                  : null
                return (
                  <Card key={s.id} className="border-slate-200/80">
                    <CardContent className="p-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge tone="blue">{s.psicologo_nome}</Badge>
                          <span className="font-semibold text-sm text-slate-900">
                            {s.paciente_nome}
                          </span>
                          <Badge
                            tone={
                              s.confirmacao_status === 'confirmada' || s.status === 'confirmada'
                                ? 'emerald'
                                : s.status === 'realizada'
                                  ? 'emerald'
                                  : 'amber'
                            }
                          >
                            {s.confirmacao_status === 'confirmada' ? 'Presença confirmada' : s.status}
                          </Badge>
                        </div>
                        <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600">
                          <span className="inline-flex items-center gap-1">
                            <Clock className="h-3.5 w-3.5 text-slate-400" />
                            {formatShortDatePtBr(s.data_hora)} às {formatTimePtBr(s.data_hora)} ({s.duracao_minutos} min)
                          </span>
                          {s.paciente_telefone && (
                            <span className="inline-flex items-center gap-1">
                              <Phone className="h-3.5 w-3.5 text-slate-400" />
                              {s.paciente_telefone}
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        {s.confirmacao_status !== 'confirmada' && s.status !== 'realizada' && (
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={busyId === s.id}
                            onClick={() => void handleConfirmPresence(s.id)}
                          >
                            <CalendarCheck2 className="h-3.5 w-3.5" />
                            Confirmar presença
                          </Button>
                        )}
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            setRescheduleTarget(s)
                            setRescheduleDate(s.data_hora.slice(0, 10))
                            setRescheduleTime(formatTimePtBr(s.data_hora))
                          }}
                        >
                          Remarcar
                        </Button>
                        {whatsUrl && (
                          <a
                            href={whatsUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100"
                          >
                            <WhatsAppLogo className="h-3.5 w-3.5" />
                            WhatsApp
                          </a>
                        )}
                      </div>
                    </CardContent>
                  </Card>
                )
              })}
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Label htmlFor="sec-mes" className="mb-0 text-xs">
                Mês:
              </Label>
              <Input
                id="sec-mes"
                type="month"
                value={mesPagamentos}
                onChange={(e) => setMesPagamentos(e.target.value)}
                className="h-9 w-44 text-xs"
              />
            </div>
            <Button size="sm" variant="outline" onClick={() => void loadPagamentos()} disabled={loadingPag}>
              <RefreshCw className={`h-4 w-4 ${loadingPag ? 'animate-spin' : ''}`} />
              Atualizar
            </Button>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <Card className="border-emerald-200/70 bg-emerald-50/40">
              <CardContent className="p-4">
                <p className="text-xs font-semibold text-emerald-800">Pagos no mês</p>
                <p className="font-display text-xl font-bold text-emerald-950">
                  {formatCurrency(pagamentosSummary.totalPago)}
                </p>
                <p className="text-[11px] text-emerald-700">{pagamentosSummary.pagos} sessão(ões)</p>
              </CardContent>
            </Card>
            <Card className="border-amber-200/70 bg-amber-50/40">
              <CardContent className="p-4">
                <p className="text-xs font-semibold text-amber-800">Pendentes</p>
                <p className="font-display text-xl font-bold text-amber-950">
                  {formatCurrency(pagamentosSummary.totalPendente)}
                </p>
                <p className="text-[11px] text-amber-700">{pagamentosSummary.pendentes} sessão(ões)</p>
              </CardContent>
            </Card>
          </div>

          {loadingPag ? (
            <div className="py-8 text-center text-sm text-slate-500">Carregando pagamentos...</div>
          ) : pagamentos.length === 0 ? (
            <Card>
              <CardContent className="p-8 text-center text-sm text-slate-500">
                Nenhum atendimento realizado ou pagamento registrado neste mês.
              </CardContent>
            </Card>
          ) : (
            <div className="space-y-2.5">
              {pagamentos.map((item) => {
                const isPaid = item.status_pagamento === 'pago'
                const cobrancaUrl = item.paciente_telefone
                  ? buildWhatsAppUrl(item.paciente_telefone, item.mensagem_cobranca)
                  : null
                return (
                  <Card key={item.sessao_id}>
                    <CardContent className="p-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge tone="blue">{item.psicologo_nome}</Badge>
                          <span className="font-semibold text-sm text-slate-900">
                            {item.paciente_nome}
                          </span>
                          <Badge tone={isPaid ? 'emerald' : 'amber'}>
                            {isPaid ? 'Pago' : 'Pendente'}
                          </Badge>
                        </div>
                        <p className="text-xs text-slate-600">
                          Sessão em {formatShortDatePtBr(item.data_hora)} •{' '}
                          <strong>{formatCurrency(item.valor)}</strong>
                          {item.forma_pagamento && isPaid && ` • ${item.forma_pagamento}`}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        {!isPaid && cobrancaUrl && (
                          <a
                            href={cobrancaUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100"
                          >
                            <WhatsAppLogo className="h-3.5 w-3.5" />
                            Enviar cobrança no WhatsApp
                          </a>
                        )}
                        {!isPaid && (
                          <Button
                            size="sm"
                            onClick={() => {
                              setPayTarget(item)
                              setPayForma('pix')
                            }}
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Marcar pago
                          </Button>
                        )}
                      </div>
                    </CardContent>
                  </Card>
                )
              })}
            </div>
          )}
        </div>
      )}

      {/* Modal: Agendar sessão */}
      {showNewSession && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <Card className="w-full max-w-md bg-white">
            <CardHeader className="flex flex-row items-center justify-between">
              <div>
                <CardTitle className="text-base">Agendar sessão</CardTitle>
                <CardDescription>Usa o valor padrão definido pelo profissional.</CardDescription>
              </div>
              <button type="button" onClick={() => setShowNewSession(false)} className="cursor-pointer p-1 text-slate-400">
                <X className="h-4 w-4" />
              </button>
            </CardHeader>
            <CardContent>
              <form onSubmit={(e) => void handleCreateSession(e)} className="space-y-3">
                <div>
                  <Label>Psicólogo(a)</Label>
                  <Select
                    value={newPsychId}
                    onChange={(e) => {
                      setNewPsychId(e.target.value)
                      setNewPacienteId('')
                    }}
                  >
                    {(agendaData?.profissionais ?? []).map((p) => (
                      <option key={p.psicologo_id} value={p.psicologo_id}>
                        {p.nome}
                      </option>
                    ))}
                  </Select>
                </div>
                <div>
                  <Label>Paciente</Label>
                  <Select value={newPacienteId} onChange={(e) => setNewPacienteId(e.target.value)} required>
                    <option value="">Selecione o paciente...</option>
                    {patientsForSelectedPsych.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.nome} {p.telefone ? `(${p.telefone})` : ''}
                      </option>
                    ))}
                  </Select>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <Label>Data</Label>
                    <Input type="date" value={newData} onChange={(e) => setNewData(e.target.value)} required />
                  </div>
                  <div>
                    <Label>Horário</Label>
                    <Input type="time" value={newHora} onChange={(e) => setNewHora(e.target.value)} required />
                  </div>
                </div>
                <div>
                  <Label>Modalidade</Label>
                  <Select
                    value={newModalidade}
                    onChange={(e) => setNewModalidade(e.target.value as 'presencial' | 'online')}
                  >
                    <option value="presencial">Presencial</option>
                    <option value="online">Online</option>
                  </Select>
                </div>
                <div className="flex justify-end gap-2 pt-2">
                  <Button type="button" variant="outline" onClick={() => setShowNewSession(false)}>
                    Cancelar
                  </Button>
                  <Button type="submit" disabled={busyId === 'create_session'}>
                    Confirmar agendamento
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Modal: Novo contato básico */}
      {showNewPatient && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <Card className="w-full max-w-md bg-white">
            <CardHeader className="flex flex-row items-center justify-between">
              <div>
                <CardTitle className="text-base">Novo contato para agendamento</CardTitle>
                <CardDescription>Somente nome e telefone — sem dados clínicos.</CardDescription>
              </div>
              <button type="button" onClick={() => setShowNewPatient(false)} className="cursor-pointer p-1 text-slate-400">
                <X className="h-4 w-4" />
              </button>
            </CardHeader>
            <CardContent>
              <form onSubmit={(e) => void handleCreateBasicPatient(e)} className="space-y-3">
                <div>
                  <Label>Psicólogo(a)</Label>
                  <Select value={pacPsychId} onChange={(e) => setPacPsychId(e.target.value)}>
                    {(agendaData?.profissionais ?? []).map((p) => (
                      <option key={p.psicologo_id} value={p.psicologo_id}>
                        {p.nome}
                      </option>
                    ))}
                  </Select>
                </div>
                <div>
                  <Label>Nome do paciente</Label>
                  <Input value={pacNome} onChange={(e) => setPacNome(e.target.value)} required />
                </div>
                <div>
                  <Label>WhatsApp / Telefone</Label>
                  <Input
                    value={pacTelefone}
                    onChange={(e) => setPacTelefone(e.target.value)}
                    placeholder="(11) 99999-9999"
                  />
                </div>
                <div className="flex justify-end gap-2 pt-2">
                  <Button type="button" variant="outline" onClick={() => setShowNewPatient(false)}>
                    Cancelar
                  </Button>
                  <Button type="submit" disabled={busyId === 'create_patient'}>
                    Salvar contato
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Modal: Remarcar */}
      {rescheduleTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <Card className="w-full max-w-sm bg-white">
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle className="text-base">Remarcar sessão</CardTitle>
              <button type="button" onClick={() => setRescheduleTarget(null)} className="cursor-pointer p-1 text-slate-400">
                <X className="h-4 w-4" />
              </button>
            </CardHeader>
            <CardContent>
              <form onSubmit={(e) => void handleReschedule(e)} className="space-y-3">
                <p className="text-xs text-slate-600">
                  Paciente: <strong>{rescheduleTarget.paciente_nome}</strong> ({rescheduleTarget.psicologo_nome})
                </p>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <Label>Nova data</Label>
                    <Input type="date" value={rescheduleDate} onChange={(e) => setRescheduleDate(e.target.value)} required />
                  </div>
                  <div>
                    <Label>Novo horário</Label>
                    <Input type="time" value={rescheduleTime} onChange={(e) => setRescheduleTime(e.target.value)} required />
                  </div>
                </div>
                <div className="flex justify-end gap-2 pt-2">
                  <Button type="button" variant="outline" onClick={() => setRescheduleTarget(null)}>
                    Cancelar
                  </Button>
                  <Button type="submit" disabled={busyId === rescheduleTarget.id}>
                    Salvar remarcação
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Modal: Marcar pago */}
      {payTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <Card className="w-full max-w-sm bg-white">
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle className="text-base">Confirmar pagamento</CardTitle>
              <button type="button" onClick={() => setPayTarget(null)} className="cursor-pointer p-1 text-slate-400">
                <X className="h-4 w-4" />
              </button>
            </CardHeader>
            <CardContent>
              <form onSubmit={(e) => void handleConfirmPayment(e)} className="space-y-3">
                <p className="text-xs text-slate-600">
                  {payTarget.paciente_nome} • <strong>{formatCurrency(payTarget.valor)}</strong> (valor
                  definido pelo profissional)
                </p>
                <div>
                  <Label>Forma de pagamento</Label>
                  <Select value={payForma} onChange={(e) => setPayForma(e.target.value)}>
                    <option value="pix">Pix</option>
                    <option value="cartao_credito">Cartão de crédito</option>
                    <option value="cartao_debito">Cartão de débito</option>
                    <option value="dinheiro">Dinheiro</option>
                    <option value="transferencia">Transferência</option>
                    <option value="convenio">Convênio</option>
                  </Select>
                </div>
                <div className="flex justify-end gap-2 pt-2">
                  <Button type="button" variant="outline" onClick={() => setPayTarget(null)}>
                    Cancelar
                  </Button>
                  <Button type="submit" disabled={busyId === payTarget.sessao_id}>
                    Confirmar recebimento
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  )
}
