import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import {
  Calendar,
  Check,
  FileCheck2,
  Loader2,
  Lock,
  Repeat,
  Save,
  ShieldCheck,
  Sparkles,
  Trash2,
  Video,
  Wallet,
  X,
} from 'lucide-react'
import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/card'
import { Input, Label, Select, Textarea } from '@/components/ui/input'
import { useAuth } from '@/contexts/AuthContext'
import { estruturarEvolucaoIA } from '@/lib/assistenteClinico'
import { neon } from '@/lib/neon'
import { isAbsenceStatus, isNonBillableStatus } from '@/lib/sessionBilling'
import { cn, formatShortDatePtBr } from '@/lib/utils'
import {
  EMOCOES_OPTIONS,
  type FormaPagamentoSessao,
  type ModalidadeSessao,
  type Paciente,
  type Sessao,
  type SessaoStatus,
  type StatusPagamentoSessao,
} from '@/types/database'

interface SessaoModalProps {
  open: boolean
  onClose: () => void
  onSaved: () => void
  /** Quando aberto a partir do perfil de um paciente específico */
  pacienteFixo?: Paciente
  /** Lista de pacientes quando aberto a partir da Agenda */
  pacientes?: Paciente[]
  /** Sessão existente para edição */
  sessaoInicial?: Sessao | null
  /** Data/hora padrão ao clicar em um dia na Agenda */
  defaultDateIso?: string
  /** Habilita opção de recorrência semanal (para novos agendamentos) */
  allowRecurrence?: boolean
}

function toLocalDateTimeInput(isoOrDate: string | Date): string {
  const date = typeof isoOrDate === 'string' ? new Date(isoOrDate) : isoOrDate
  if (Number.isNaN(date.getTime())) return ''
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(
    date.getHours(),
  )}:${pad(date.getMinutes())}`
}

function toLocalDateInput(date: Date): string {
  if (Number.isNaN(date.getTime())) return ''
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

function addDays(date: Date, days: number): Date {
  const next = new Date(date)
  next.setDate(next.getDate() + days)
  return next
}

const EMPTY_PACIENTES: Paciente[] = []

export function SessaoModal({
  open,
  onClose,
  onSaved,
  pacienteFixo,
  pacientes = EMPTY_PACIENTES,
  sessaoInicial,
  defaultDateIso,
  allowRecurrence = false,
}: SessaoModalProps) {
  const { psicologo } = useAuth()
  const isEditing = Boolean(sessaoInicial)

  const [pacienteId, setPacienteId] = useState('')
  const [dataHora, setDataHora] = useState('')
  const [duracaoMinutos, setDuracaoMinutos] = useState('50')
  const [modalidade, setModalidade] = useState<ModalidadeSessao>('online')
  const [linkTeleconsulta, setLinkTeleconsulta] = useState('')
  const [status, setStatus] = useState<SessaoStatus>('realizada')

  // Recorrência semanal
  const [recorrente, setRecorrente] = useState(false)
  const [recorrenciaModo, setRecorrenciaModo] = useState<'quantidade' | 'ate_data'>('quantidade')
  const [quantidadeSessoes, setQuantidadeSessoes] = useState('4')
  const [repetirAte, setRepetirAte] = useState('')

  // Evolução Emocional & Prontuário CFP
  const [humorEscala, setHumorEscala] = useState<number | null>(null)
  const [ansiedadeEscala, setAnsiedadeEscala] = useState<number | null>(null)
  const [emocoes, setEmocoes] = useState<string[]>([])
  const [temasAbordados, setTemasAbordados] = useState('')
  const [evolucaoProntuario, setEvolucaoProntuario] = useState('')
  const [anotacoesPrivadas, setAnotacoesPrivadas] = useState('')
  const [planoAcaoCasa, setPlanoAcaoCasa] = useState('')
  const [proximaSessao, setProximaSessao] = useState('')

  // Financeiro da sessão
  const [valor, setValor] = useState('')
  const [cobrarFalta, setCobrarFalta] = useState(false)
  const [statusPagamento, setStatusPagamento] = useState<StatusPagamentoSessao>('pendente')
  const [formaPagamento, setFormaPagamento] = useState<FormaPagamentoSessao | ''>('')
  const [dataPagamento, setDataPagamento] = useState('')

  const [submitting, setSubmitting] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [aiStructuring, setAiStructuring] = useState(false)
  const [aiNotice, setAiNotice] = useState<string | null>(null)
  const [aiError, setAiError] = useState<string | null>(null)
  const initializedKeyRef = useRef<string | null>(null)

  const initKey = open
    ? `${sessaoInicial?.id ?? 'new'}|${pacienteFixo?.id ?? ''}|${defaultDateIso ?? ''}|${allowRecurrence ? '1' : '0'}`
    : null

  useEffect(() => {
    if (!open || !initKey) {
      initializedKeyRef.current = null
      return
    }
    if (initializedKeyRef.current === initKey) {
      return
    }
    initializedKeyRef.current = initKey

    setError(null)
    setAiNotice(null)
    setAiError(null)

    if (sessaoInicial) {
      setPacienteId(sessaoInicial.paciente_id)
      setDataHora(toLocalDateTimeInput(sessaoInicial.data_hora))
      setDuracaoMinutos(String(sessaoInicial.duracao_minutos ?? 50))
      setModalidade(sessaoInicial.modalidade)
      setLinkTeleconsulta(sessaoInicial.link_teleconsulta ?? '')
      setStatus(sessaoInicial.status)
      setRecorrente(false)
      setHumorEscala(sessaoInicial.humor_escala)
      setAnsiedadeEscala(sessaoInicial.ansiedade_escala)
      setEmocoes(sessaoInicial.emocoes ?? [])
      setTemasAbordados(sessaoInicial.temas_abordados ?? '')
      setEvolucaoProntuario(sessaoInicial.evolucao_prontuario ?? '')
      setAnotacoesPrivadas(sessaoInicial.anotacoes_privadas ?? '')
      setPlanoAcaoCasa(sessaoInicial.plano_acao_casa ?? '')
      setProximaSessao(
        sessaoInicial.proxima_sessao ? toLocalDateTimeInput(sessaoInicial.proxima_sessao) : '',
      )
      setValor(sessaoInicial.valor !== null && sessaoInicial.valor !== undefined ? String(sessaoInicial.valor) : '')
      setCobrarFalta(Boolean(sessaoInicial.cobrar_falta))
      setStatusPagamento(sessaoInicial.status_pagamento)
      setFormaPagamento(sessaoInicial.forma_pagamento ?? '')
      setDataPagamento(sessaoInicial.data_pagamento ?? '')
      return
    }

    const selectedPatient = pacienteFixo ?? pacientes[0]
    const initialDate = defaultDateIso ? new Date(defaultDateIso) : new Date()
    setPacienteId(selectedPatient?.id ?? '')
    setDataHora(toLocalDateTimeInput(initialDate))
    setDuracaoMinutos(String(psicologo?.duracao_sessao_padrao ?? 50))
    setModalidade(
      selectedPatient?.modalidade_preferida === 'presencial' ? 'presencial' : 'online',
    )
    setLinkTeleconsulta('')
    setStatus(pacienteFixo ? 'realizada' : 'agendada')
    setRecorrente(false)
    setRecorrenciaModo('quantidade')
    setQuantidadeSessoes('4')
    setRepetirAte(toLocalDateInput(addDays(initialDate, 21)))
    setHumorEscala(null)
    setAnsiedadeEscala(null)
    setEmocoes([])
    setTemasAbordados('')
    setEvolucaoProntuario('')
    setAnotacoesPrivadas('')
    setPlanoAcaoCasa('')
    setProximaSessao('')

    const defaultPrice =
      selectedPatient?.valor_sessao ?? psicologo?.valor_sessao_padrao ?? null
    setValor(defaultPrice !== null && defaultPrice !== undefined ? String(defaultPrice) : '')
    setCobrarFalta(false)
    setStatusPagamento('pendente')
    setFormaPagamento('')
    setDataPagamento('')
  }, [open, initKey, sessaoInicial, pacienteFixo, pacientes, defaultDateIso, psicologo, allowRecurrence])

  const selectedPatientForDisplay = useMemo(() => {
    if (pacienteFixo) return pacienteFixo
    return pacientes.find((p) => p.id === pacienteId) ?? null
  }, [pacienteFixo, pacientes, pacienteId])

  const recurrenceDates = useMemo(() => {
    if (!allowRecurrence || isEditing || !recorrente || !dataHora) return [] as Date[]
    const base = new Date(dataHora)
    if (Number.isNaN(base.getTime())) return [] as Date[]

    if (recorrenciaModo === 'quantidade') {
      const parsed = Number.parseInt(quantidadeSessoes, 10)
      if (!Number.isFinite(parsed) || parsed < 1) return [] as Date[]
      const count = Math.min(52, Math.max(1, parsed))
      return Array.from({ length: count }, (_, idx) => addDays(base, idx * 7))
    }

    if (!repetirAte) return [] as Date[]
    const endLimit = new Date(`${repetirAte}T23:59:59`)
    if (Number.isNaN(endLimit.getTime()) || endLimit < base) return [] as Date[]

    const dates: Date[] = []
    for (let idx = 0; idx < 52; idx += 1) {
      const candidate = addDays(base, idx * 7)
      if (candidate > endLimit) break
      dates.push(candidate)
    }
    return dates
  }, [allowRecurrence, isEditing, recorrente, dataHora, recorrenciaModo, quantidadeSessoes, repetirAte])

  if (!open) return null

  function handleSelectPatientChange(newId: string) {
    setPacienteId(newId)
    const found = pacientes.find((p) => p.id === newId)
    if (found) {
      if (found.valor_sessao !== null && found.valor_sessao !== undefined) {
        setValor(String(found.valor_sessao))
      } else if (
        psicologo?.valor_sessao_padrao !== null &&
        psicologo?.valor_sessao_padrao !== undefined
      ) {
        setValor(String(psicologo.valor_sessao_padrao))
      } else {
        setValor('')
      }
      if (found.modalidade_preferida === 'presencial') {
        setModalidade('presencial')
      } else if (found.modalidade_preferida === 'online') {
        setModalidade('online')
      }
    }
  }

  function handleStatusChange(nextStatus: SessaoStatus) {
    setStatus(nextStatus)
    if (!isAbsenceStatus(nextStatus)) {
      setCobrarFalta(false)
    } else if (!isAbsenceStatus(status)) {
      // Ao marcar como falta, cobrança começa sempre desligada por padrão
      setCobrarFalta(false)
    }
  }

  function toggleEmocao(tag: string) {
    setEmocoes((prev) => (prev.includes(tag) ? prev.filter((item) => item !== tag) : [...prev, tag]))
  }

  async function handleEstruturarEvolucaoIA() {
    if (aiStructuring) return
    setAiError(null)
    setAiNotice(null)

    const rascunho = evolucaoProntuario.trim() || temasAbordados.trim()
    if (!rascunho) {
      setAiError(
        'Digite alguns tópicos rápidos nos temas abordados ou na evolução de prontuário antes de estruturar com IA.',
      )
      return
    }

    setAiStructuring(true)
    try {
      const parsedDuracao = Math.min(240, Math.max(15, Number.parseInt(duracaoMinutos, 10) || 50))
      // Envia estritamente dados anonimizados — nunca inclui nome do paciente nem anotações privadas
      const res = await estruturarEvolucaoIA({
        abordagem_psicologo:
          psicologo?.abordagem?.trim() || 'Terapia Cognitivo-Comportamental (TCC)',
        modalidade,
        duracao_minutos: parsedDuracao,
        humor_escala: humorEscala,
        ansiedade_escala: ansiedadeEscala,
        emocoes,
        temas_abordados: temasAbordados.trim() || null,
        topicos_rascunho: rascunho,
        plano_acao_casa_atual: planoAcaoCasa.trim() || null,
      })

      setEvolucaoProntuario(res.evolucao_prontuario)
      if (!temasAbordados.trim() && res.temas_sugeridos) {
        setTemasAbordados(res.temas_sugeridos)
      }
      if (!planoAcaoCasa.trim() && res.plano_acao_casa_sugerido) {
        setPlanoAcaoCasa(res.plano_acao_casa_sugerido)
      }
      setAiNotice(res.aviso_etico)
    } catch (err) {
      setAiError(
        err instanceof Error
          ? err.message
          : 'Não foi possível estruturar a evolução com IA no momento.',
      )
    } finally {
      setAiStructuring(false)
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)

    const targetPacienteId = pacienteFixo?.id || pacienteId
    if (!targetPacienteId) {
      setError('Selecione um paciente para registrar a sessão.')
      return
    }
    if (!dataHora) {
      setError('Informe a data e o horário da sessão.')
      return
    }

    const baseDate = new Date(dataHora)
    if (Number.isNaN(baseDate.getTime())) {
      setError('Data ou horário inválido.')
      return
    }

    const parsedDuracao = Math.min(480, Math.max(10, Number.parseInt(duracaoMinutos, 10) || 50))
    const parsedValor =
      valor.trim() === '' ? null : Number.parseFloat(valor.replace(',', '.'))

    if (!isEditing && allowRecurrence && recorrente) {
      if (recurrenceDates.length < 2) {
        setError(
          'Para repetir semanalmente, informe ao menos 2 sessões ou uma data final com pelo menos 7 dias após a primeira sessão.',
        )
        return
      }
    }

    const effectiveCobrarFalta = isAbsenceStatus(status) ? cobrarFalta : false

    const baseRecord = {
      ...(psicologo?.id ? { psicologo_id: psicologo.id } : {}),
      paciente_id: targetPacienteId,
      data_hora: baseDate.toISOString(),
      duracao_minutos: parsedDuracao,
      modalidade,
      link_teleconsulta: modalidade === 'online' ? linkTeleconsulta.trim() || null : null,
      status,
      cobrar_falta: effectiveCobrarFalta,
      humor_escala: humorEscala,
      ansiedade_escala: ansiedadeEscala,
      emocoes,
      temas_abordados: temasAbordados.trim() || null,
      evolucao_prontuario: evolucaoProntuario.trim() || null,
      anotacoes_privadas: anotacoesPrivadas.trim() || null,
      plano_acao_casa: planoAcaoCasa.trim() || null,
      proxima_sessao: proximaSessao ? new Date(proximaSessao).toISOString() : null,
      valor: parsedValor !== null && Number.isFinite(parsedValor) ? parsedValor : null,
      status_pagamento: statusPagamento,
      forma_pagamento: formaPagamento || null,
      data_pagamento:
        statusPagamento === 'pago'
          ? dataPagamento || new Date().toISOString().slice(0, 10)
          : dataPagamento || null,
    }

    setSubmitting(true)
    try {
      if (isEditing && sessaoInicial) {
        const { error: updateErr } = await neon
          .from('sessoes')
          .update(baseRecord)
          .eq('id', sessaoInicial.id)
        if (updateErr) throw new Error(updateErr.message)
      } else if (allowRecurrence && recorrente) {
        const rows = recurrenceDates.map((d, idx) => ({
          ...baseRecord,
          data_hora: d.toISOString(),
          status: idx === 0 ? status : 'agendada',
          cobrar_falta: idx === 0 ? effectiveCobrarFalta : false,
          humor_escala: idx === 0 ? humorEscala : null,
          ansiedade_escala: idx === 0 ? ansiedadeEscala : null,
          emocoes: idx === 0 ? emocoes : [],
          evolucao_prontuario: idx === 0 ? baseRecord.evolucao_prontuario : null,
          anotacoes_privadas: idx === 0 ? baseRecord.anotacoes_privadas : null,
          status_pagamento: idx === 0 ? statusPagamento : 'pendente',
          data_pagamento: idx === 0 ? baseRecord.data_pagamento : null,
        }))
        const { error: batchErr } = await neon.from('sessoes').insert(rows)
        if (batchErr) throw new Error(batchErr.message)
      } else {
        const { error: insertErr } = await neon.from('sessoes').insert(baseRecord)
        if (insertErr) throw new Error(insertErr.message)
      }

      onSaved()
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao salvar a sessão.')
    } finally {
      setSubmitting(false)
    }
  }

  async function handleDelete() {
    if (!sessaoInicial) return
    const confirmed = window.confirm('Deseja realmente excluir esta sessão do histórico?')
    if (!confirmed) return

    setDeleting(true)
    setError(null)
    try {
      const { error: delErr } = await neon.from('sessoes').delete().eq('id', sessaoInicial.id)
      if (delErr) throw new Error(delErr.message)
      onSaved()
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível excluir a sessão.')
    } finally {
      setDeleting(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-3 sm:p-5 backdrop-blur-[2px]">
      <div className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-100 bg-gradient-to-r from-blue-950 via-blue-800 to-blue-700 px-6 py-4 text-white">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/15">
              <Calendar className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-display text-lg font-bold leading-tight">
                {isEditing ? 'Editar Sessão e Prontuário' : 'Nova Sessão'}
              </h2>
              <p className="text-xs text-blue-100">
                {pacienteFixo
                  ? `Paciente: ${pacienteFixo.nome}`
                  : 'Agendamento, registro clínico CFP e controle financeiro'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl p-1.5 text-blue-100 hover:bg-white/15 hover:text-white cursor-pointer"
            aria-label="Fechar modal"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <form onSubmit={handleSubmit} className="flex flex-1 flex-col overflow-hidden">
          <div className="flex-1 overflow-y-auto px-6 py-5 space-y-6">
            {error && (
              <Alert tone="error" title="Não foi possível salvar">
                {error}
              </Alert>
            )}

            {/* Dados da Sessão */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {!pacienteFixo && (
                <div className="sm:col-span-2 lg:col-span-3">
                  <Label htmlFor="ses-paciente">Paciente *</Label>
                  <Select
                    id="ses-paciente"
                    value={pacienteId}
                    onChange={(e) => handleSelectPatientChange(e.target.value)}
                    required
                    disabled={submitting}
                  >
                    <option value="">Selecione o paciente...</option>
                    {pacientes.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.nome}
                      </option>
                    ))}
                  </Select>
                </div>
              )}

              <div>
                <Label htmlFor="ses-data">Data e hora *</Label>
                <Input
                  id="ses-data"
                  type="datetime-local"
                  value={dataHora}
                  onChange={(e) => setDataHora(e.target.value)}
                  required
                  disabled={submitting}
                />
              </div>

              <div>
                <Label htmlFor="ses-duracao">Duração (minutos)</Label>
                <Input
                  id="ses-duracao"
                  type="number"
                  min={15}
                  max={240}
                  step={5}
                  value={duracaoMinutos}
                  onChange={(e) => setDuracaoMinutos(e.target.value)}
                  disabled={submitting}
                />
              </div>

              <div>
                <Label htmlFor="ses-status">Status da sessão</Label>
                <Select
                  id="ses-status"
                  value={status}
                  onChange={(e) => handleStatusChange(e.target.value as SessaoStatus)}
                  disabled={submitting}
                >
                  <option value="agendada">Agendada</option>
                  <option value="realizada">Realizada</option>
                  <option value="falta">Falta</option>
                  <option value="falta_justificada">Falta justificada</option>
                  <option value="remarcada">Remarcada</option>
                  <option value="cancelada">Cancelada</option>
                </Select>
              </div>

              <div>
                <Label htmlFor="ses-modalidade">Modalidade</Label>
                <Select
                  id="ses-modalidade"
                  value={modalidade}
                  onChange={(e) => setModalidade(e.target.value as ModalidadeSessao)}
                  disabled={submitting}
                >
                  <option value="online">Online (Teleconsulta)</option>
                  <option value="presencial">Presencial</option>
                </Select>
              </div>

              {modalidade === 'online' && (
                <div className="sm:col-span-2">
                  <Label htmlFor="ses-link">Link da teleconsulta (Meet, Zoom, etc.)</Label>
                  <div className="relative">
                    <Video className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <Input
                      id="ses-link"
                      type="url"
                      placeholder="https://meet.google.com/..."
                      value={linkTeleconsulta}
                      onChange={(e) => setLinkTeleconsulta(e.target.value)}
                      className="pl-10"
                      disabled={submitting}
                    />
                  </div>
                </div>
              )}
            </div>

            {/* Opção explícita de cobrança quando status for Falta */}
            {isAbsenceStatus(status) && (
              <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-4">
                <label className="flex items-start gap-3 cursor-pointer">
                  <input
                    id="ses-cobrar-falta"
                    type="checkbox"
                    checked={cobrarFalta}
                    onChange={(e) => setCobrarFalta(e.target.checked)}
                    disabled={submitting}
                    className="mt-0.5 h-4 w-4 rounded border-amber-400 text-blue-700 focus:ring-blue-600"
                  />
                  <div>
                    <span className="block text-sm font-semibold text-amber-950">
                      Cobrar esta falta
                    </span>
                    <span className="block text-xs text-amber-900/80 mt-0.5">
                      Desligado por padrão. Faltas não cobradas não entram no total &ldquo;A
                      receber&rdquo; do Financeiro.
                    </span>
                  </div>
                </label>
              </div>
            )}

            {/* Recorrência Semanal (apenas novos agendamentos) */}
            {allowRecurrence && !isEditing && (
              <div className="rounded-2xl border border-blue-100 bg-blue-50/50 p-4 space-y-3">
                <label className="flex items-center gap-2.5 cursor-pointer">
                  <input
                    id="ses-recorrente"
                    type="checkbox"
                    checked={recorrente}
                    onChange={(e) => {
                      const checked = e.target.checked
                      setRecorrente(checked)
                      if (checked && !repetirAte && dataHora) {
                        const base = new Date(dataHora)
                        if (!Number.isNaN(base.getTime())) {
                          setRepetirAte(toLocalDateInput(addDays(base, 21)))
                        }
                      }
                    }}
                    disabled={submitting}
                    className="h-4 w-4 rounded border-slate-300 text-blue-700 focus:ring-blue-600"
                  />
                  <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-blue-950">
                    <Repeat className="h-4 w-4 text-blue-700" />
                    Repetir semanalmente no mesmo dia e horário
                  </span>
                </label>

                {recorrente && (
                  <div className="space-y-3 border-t border-blue-100 pt-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <div className="inline-flex rounded-xl bg-white p-1 border border-blue-100">
                        <button
                          type="button"
                          onClick={() => setRecorrenciaModo('quantidade')}
                          className={cn(
                            'rounded-lg px-3 py-1.5 text-xs font-semibold transition-all cursor-pointer',
                            recorrenciaModo === 'quantidade'
                              ? 'bg-blue-700 text-white shadow-xs'
                              : 'text-slate-600 hover:text-blue-900',
                          )}
                        >
                          Quantidade de sessões
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setRecorrenciaModo('ate_data')
                            if (!repetirAte && dataHora) {
                              const base = new Date(dataHora)
                              if (!Number.isNaN(base.getTime())) {
                                const qtd = Math.max(2, Number.parseInt(quantidadeSessoes, 10) || 4)
                                setRepetirAte(toLocalDateInput(addDays(base, (qtd - 1) * 7)))
                              }
                            }
                          }}
                          className={cn(
                            'rounded-lg px-3 py-1.5 text-xs font-semibold transition-all cursor-pointer',
                            recorrenciaModo === 'ate_data'
                              ? 'bg-blue-700 text-white shadow-xs'
                              : 'text-slate-600 hover:text-blue-900',
                          )}
                        >
                          Repetir até
                        </button>
                      </div>

                      {recorrenciaModo === 'quantidade' ? (
                        <div className="flex flex-wrap items-center gap-2">
                          <label
                            htmlFor="ses-recorrencia-qtd"
                            className="text-xs font-medium text-slate-700"
                          >
                            Quantidade:
                          </label>
                          <Input
                            id="ses-recorrencia-qtd"
                            type="number"
                            min={2}
                            max={52}
                            value={quantidadeSessoes}
                            onChange={(e) => setQuantidadeSessoes(e.target.value)}
                            disabled={submitting}
                            className="h-9 w-24 text-xs bg-white"
                          />
                          <div className="flex items-center gap-1">
                            {[4, 8, 12].map((preset) => (
                              <button
                                key={preset}
                                type="button"
                                onClick={() => setQuantidadeSessoes(String(preset))}
                                className={cn(
                                  'rounded-lg px-2 py-1 text-[11px] font-semibold transition-colors cursor-pointer',
                                  quantidadeSessoes === String(preset)
                                    ? 'bg-blue-700 text-white'
                                    : 'bg-white text-blue-800 ring-1 ring-blue-200 hover:bg-blue-100',
                                )}
                              >
                                {preset}x
                              </button>
                            ))}
                          </div>
                        </div>
                      ) : (
                        <div className="flex items-center gap-2">
                          <label
                            htmlFor="ses-recorrencia-ate"
                            className="text-xs font-medium text-slate-700"
                          >
                            Data final:
                          </label>
                          <Input
                            id="ses-recorrencia-ate"
                            type="date"
                            min={dataHora ? dataHora.slice(0, 10) : undefined}
                            value={repetirAte}
                            onChange={(e) => setRepetirAte(e.target.value)}
                            disabled={submitting}
                            className="h-9 w-40 text-xs bg-white"
                          />
                        </div>
                      )}
                    </div>

                    {recurrenceDates.length >= 2 ? (
                      <div className="rounded-xl border border-blue-200 bg-white/90 px-3.5 py-2.5 text-xs font-medium text-blue-950">
                        Serão criadas <strong>{recurrenceDates.length} sessões</strong>, de{' '}
                        <strong>
                          {formatShortDatePtBr(recurrenceDates[0].toISOString())}
                        </strong>{' '}
                        a{' '}
                        <strong>
                          {formatShortDatePtBr(
                            recurrenceDates[recurrenceDates.length - 1].toISOString(),
                          )}
                        </strong>
                        .
                      </div>
                    ) : (
                      <div className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2 text-xs text-amber-900">
                        Informe ao menos 2 sessões ou uma data final pelo menos 7 dias após a
                        primeira sessão.
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Indicadores Emocionais */}
            <div className="rounded-2xl border border-slate-200/80 bg-slate-50/60 p-4 sm:p-5 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="font-display text-sm font-bold text-slate-900">
                    Indicadores Emocionais da Sessão
                  </h3>
                  <p className="text-xs text-slate-500">
                    Alimentam automaticamente o gráfico de evolução emocional do paciente.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <Label className="mb-0">
                      Escala de Humor (1 a 10)
                      {humorEscala !== null && (
                        <span className="ml-1.5 font-bold text-blue-700">({humorEscala}/10)</span>
                      )}
                    </Label>
                    {humorEscala !== null && (
                      <button
                        type="button"
                        onClick={() => setHumorEscala(null)}
                        className="text-[11px] font-medium text-slate-400 hover:text-slate-700 cursor-pointer"
                      >
                        Limpar
                      </button>
                    )}
                  </div>
                  <div className="grid grid-cols-10 gap-1">
                    {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((val) => (
                      <button
                        key={val}
                        type="button"
                        aria-pressed={humorEscala === val}
                        onClick={() => setHumorEscala((prev) => (prev === val ? null : val))}
                        className={cn(
                          'h-8 rounded-lg text-xs font-semibold transition-all cursor-pointer',
                          humorEscala === val
                            ? 'bg-blue-700 text-white shadow-xs ring-2 ring-blue-300'
                            : 'border border-slate-200 bg-white text-slate-600 hover:border-blue-300 hover:bg-blue-50/50',
                        )}
                      >
                        {val}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <Label className="mb-0">
                      Escala de Ansiedade (1 a 10)
                      {ansiedadeEscala !== null && (
                        <span className="ml-1.5 font-bold text-amber-700">
                          ({ansiedadeEscala}/10)
                        </span>
                      )}
                    </Label>
                    {ansiedadeEscala !== null && (
                      <button
                        type="button"
                        onClick={() => setAnsiedadeEscala(null)}
                        className="text-[11px] font-medium text-slate-400 hover:text-slate-700 cursor-pointer"
                      >
                        Limpar
                      </button>
                    )}
                  </div>
                  <div className="grid grid-cols-10 gap-1">
                    {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((val) => (
                      <button
                        key={val}
                        type="button"
                        aria-pressed={ansiedadeEscala === val}
                        onClick={() => setAnsiedadeEscala((prev) => (prev === val ? null : val))}
                        className={cn(
                          'h-8 rounded-lg text-xs font-semibold transition-all cursor-pointer',
                          ansiedadeEscala === val
                            ? 'bg-amber-600 text-white shadow-xs ring-2 ring-amber-300'
                            : 'border border-slate-200 bg-white text-slate-600 hover:border-amber-300 hover:bg-amber-50/50',
                        )}
                      >
                        {val}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div>
                <Label>Emoções predominantes</Label>
                <div className="flex flex-wrap gap-1.5">
                  {EMOCOES_OPTIONS.map((tag) => {
                    const selected = emocoes.includes(tag)
                    return (
                      <button
                        key={tag}
                        type="button"
                        onClick={() => toggleEmocao(tag)}
                        className={cn(
                          'inline-flex items-center gap-1 rounded-full border px-3 py-1 text-xs font-medium transition-all cursor-pointer',
                          selected
                            ? 'border-blue-600 bg-blue-700 text-white'
                            : 'border-slate-200 bg-white text-slate-600 hover:border-blue-300',
                        )}
                      >
                        {selected && <Check className="h-3 w-3" />}
                        {tag}
                      </button>
                    )
                  })}
                </div>
              </div>
            </div>

            {/* Prontuário Oficial CFP vs. Anotações Privadas */}
            <div className="space-y-4">
              <div>
                <Label htmlFor="ses-temas">Temas abordados na sessão</Label>
                <Input
                  id="ses-temas"
                  placeholder="Ex.: Sobrecarga no trabalho, limites familiares, higiene do sono..."
                  value={temasAbordados}
                  onChange={(e) => setTemasAbordados(e.target.value)}
                  disabled={submitting}
                />
              </div>

              {/* Registro Oficial CFP */}
              <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <Label htmlFor="ses-evolucao" className="mb-0 font-semibold text-slate-900">
                      Evolução de Prontuário
                    </Label>
                    <Badge tone="blue">
                      <FileCheck2 className="h-3 w-3" />
                      Registro Oficial — CFP nº 001/2009
                    </Badge>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={submitting || aiStructuring}
                    onClick={() => void handleEstruturarEvolucaoIA()}
                    className="h-8 text-xs border-blue-200 bg-blue-50/70 text-blue-800 hover:bg-blue-100"
                  >
                    {aiStructuring ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        Estruturando CFP...
                      </>
                    ) : (
                      <>
                        <Sparkles className="h-3.5 w-3.5 text-blue-700" />
                        Estruturar com IA (Rascunho CFP)
                      </>
                    )}
                  </Button>
                </div>

                {aiError && (
                  <Alert tone="error" title="Assistente IA indisponível">
                    {aiError} Você pode continuar redigindo a evolução manualmente abaixo.
                  </Alert>
                )}

                {aiNotice && (
                  <div className="flex items-start gap-2 rounded-xl border border-blue-200 bg-blue-50/60 px-3 py-2 text-[11px] text-blue-950">
                    <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-blue-700" />
                    <span>{aiNotice}</span>
                  </div>
                )}

                <Textarea
                  id="ses-evolucao"
                  rows={4}
                  placeholder="Digite tópicos rápidos para estruturar com IA ou redija diretamente o registro técnico da evolução clínica, intervenções realizadas e encaminhamentos..."
                  value={evolucaoProntuario}
                  onChange={(e) => setEvolucaoProntuario(e.target.value)}
                  disabled={submitting || aiStructuring}
                />
              </div>

              {/* Anotações Privadas Sigilosas */}
              <div className="rounded-2xl border border-blue-200/80 bg-blue-50/50 p-4 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Label
                    htmlFor="ses-privadas"
                    className="mb-0 inline-flex items-center gap-1.5 font-semibold text-blue-950"
                  >
                    <Lock className="h-3.5 w-3.5 text-blue-700" />
                    Anotações Privadas Sigilosas
                  </Label>
                  <span className="text-[11px] font-medium text-blue-800">
                    Uso exclusivo do psicólogo — nunca exportado em prontuário
                  </span>
                </div>
                <Textarea
                  id="ses-privadas"
                  rows={3}
                  placeholder="Impressões clínicas pessoais, hipóteses em elaboração ou pontos para supervisão..."
                  value={anotacoesPrivadas}
                  onChange={(e) => setAnotacoesPrivadas(e.target.value)}
                  className="bg-white/90"
                  disabled={submitting}
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <Label htmlFor="ses-casa">Plano de ação / Atividade para casa</Label>
                  <Input
                    id="ses-casa"
                    placeholder="Ex.: Diário de pensamentos 3x na semana"
                    value={planoAcaoCasa}
                    onChange={(e) => setPlanoAcaoCasa(e.target.value)}
                    disabled={submitting}
                  />
                </div>

                <div>
                  <Label htmlFor="ses-proxima">Próxima sessão (opcional)</Label>
                  <Input
                    id="ses-proxima"
                    type="datetime-local"
                    value={proximaSessao}
                    onChange={(e) => setProximaSessao(e.target.value)}
                    disabled={submitting}
                  />
                </div>
              </div>
            </div>

            {/* Financeiro da Sessão */}
            <div className="rounded-2xl border border-slate-200/80 bg-slate-50/60 p-4 sm:p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Wallet className="h-4 w-4 text-blue-700" />
                  <h3 className="font-display text-sm font-bold text-slate-900">
                    Pagamento da Sessão
                  </h3>
                </div>
                {isNonBillableStatus(status) && (
                  <Badge tone="slate">Não entra no &ldquo;A receber&rdquo;</Badge>
                )}
                {isAbsenceStatus(status) && !cobrarFalta && (
                  <Badge tone="slate">Falta não cobrada</Badge>
                )}
                {isAbsenceStatus(status) && cobrarFalta && (
                  <Badge tone="amber">Falta com cobrança ativa</Badge>
                )}
              </div>

              {isNonBillableStatus(status) && (
                <p className="text-xs text-slate-600">
                  Sessões marcadas como canceladas ou remarcadas não geram lançamento a receber no
                  Financeiro.
                </p>
              )}

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <div>
                  <Label htmlFor="ses-valor">Valor (R$)</Label>
                  <Input
                    id="ses-valor"
                    type="number"
                    step="0.01"
                    min="0"
                    placeholder="Ex.: 150,00"
                    value={valor}
                    onChange={(e) => setValor(e.target.value)}
                    disabled={submitting}
                  />
                  {!isEditing && (
                    <p className="mt-1 text-[11px] text-slate-500">
                      {selectedPatientForDisplay?.valor_sessao !== null &&
                      selectedPatientForDisplay?.valor_sessao !== undefined
                        ? 'Valor do cadastro do paciente'
                        : psicologo?.valor_sessao_padrao !== null &&
                            psicologo?.valor_sessao_padrao !== undefined
                          ? 'Valor padrão das Configurações'
                          : 'Defina aqui ou nas Configurações'}
                    </p>
                  )}
                </div>

                <div>
                  <Label htmlFor="ses-pag-status">Status</Label>
                  <Select
                    id="ses-pag-status"
                    value={statusPagamento}
                    onChange={(e) => setStatusPagamento(e.target.value as StatusPagamentoSessao)}
                    disabled={submitting}
                  >
                    <option value="pendente">Pendente</option>
                    <option value="pago">Pago</option>
                    <option value="pacote">Pacote mensal</option>
                    <option value="isento">Isento / Social</option>
                  </Select>
                </div>

                <div>
                  <Label htmlFor="ses-forma">Forma de pagamento</Label>
                  <Select
                    id="ses-forma"
                    value={formaPagamento}
                    onChange={(e) =>
                      setFormaPagamento(e.target.value as FormaPagamentoSessao | '')
                    }
                    disabled={submitting}
                  >
                    <option value="">Selecione...</option>
                    <option value="pix">PIX</option>
                    <option value="cartao_credito">Cartão de Crédito</option>
                    <option value="cartao_debito">Cartão de Débito</option>
                    <option value="dinheiro">Dinheiro</option>
                    <option value="transferencia">Transferência</option>
                    <option value="convenio">Convênio</option>
                  </Select>
                </div>

                <div>
                  <Label htmlFor="ses-data-pag">Data do pagamento</Label>
                  <Input
                    id="ses-data-pag"
                    type="date"
                    value={dataPagamento}
                    onChange={(e) => setDataPagamento(e.target.value)}
                    disabled={submitting}
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Footer */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 bg-slate-50/70 px-6 py-4">
            <div>
              {isEditing && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => void handleDelete()}
                  disabled={deleting || submitting}
                  className="text-rose-600 hover:bg-rose-50 hover:text-rose-700"
                >
                  {deleting ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Trash2 className="h-4 w-4" />
                  )}
                  Excluir sessão
                </Button>
              )}
            </div>

            <div className="flex items-center gap-2.5">
              <Button type="button" variant="outline" onClick={onClose} disabled={submitting}>
                Cancelar
              </Button>
              <Button type="submit" disabled={submitting}>
                {submitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Salvando...
                  </>
                ) : (
                  <>
                    <Save className="h-4 w-4" />
                    {isEditing
                      ? 'Salvar alterações'
                      : allowRecurrence && recorrente && recurrenceDates.length >= 2
                        ? `Salvar ${recurrenceDates.length} sessões`
                        : 'Salvar sessão'}
                  </>
                )}
              </Button>
            </div>
          </div>
        </form>
      </div>
    </div>
  )
}
