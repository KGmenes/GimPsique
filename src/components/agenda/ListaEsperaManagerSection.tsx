import { useMemo, useState, type FormEvent } from 'react'
import {
  ArrowDown,
  ArrowDownToLine,
  ArrowUp,
  CalendarCheck2,
  Clock,
  Edit3,
  Loader2,
  Plus,
  Trash2,
  UserPlus,
  Users,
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
import { Input, Label, Select, Textarea } from '@/components/ui/input'
import {
  formatWaitingTimeLabel,
  formatWaitlistPreferencesSummary,
  PERIODO_OPTIONS,
  sortWaitlistEntries,
} from '@/lib/listaEspera'
import { neon } from '@/lib/neon'
import { DIAS_SEMANA_OPTIONS, normalizeModalidadePadrao } from '@/lib/personalizacao'
import { maskClinicalText, maskPatientName } from '@/lib/privacy'
import {
  cn,
  formatDateBrInput,
  formatPhoneBr,
  formatShortDatePtBr,
  formatTimeBrInput,
  getTodaySaoPauloIso,
  isoDateToBr,
  isValidPhoneBr,
  parseDateBrToIso,
  parseTimeBr,
} from '@/lib/utils'
import type {
  ListaEsperaItem,
  ModalidadeSessao,
  Paciente,
  PeriodoListaEspera,
  Psicologo,
} from '@/types/database'

interface ListaEsperaManagerSectionProps {
  waitlist: ListaEsperaItem[]
  pacientes: Paciente[]
  psicologo: Psicologo | null
  privacyMode: boolean
  loading?: boolean
  onUpdated: () => Promise<void> | void
}

const DEFAULT_DAYS = [1, 2, 3, 4, 5]
const DEFAULT_PERIODS: PeriodoListaEspera[] = ['manha', 'tarde', 'noite']

export function ListaEsperaManagerSection({
  waitlist,
  pacientes,
  psicologo,
  privacyMode,
  loading = false,
  onUpdated,
}: ListaEsperaManagerSectionProps) {
  const orderedList = useMemo(
    () => sortWaitlistEntries(waitlist.filter((w) => w.status === 'aguardando')),
    [waitlist],
  )

  const [formOpen, setFormOpen] = useState(false)
  const [editingItem, setEditingItem] = useState<ListaEsperaItem | null>(null)
  const [sourceMode, setSourceMode] = useState<'interessado' | 'paciente'>('interessado')
  const [selectedPacienteId, setSelectedPacienteId] = useState('')
  const [nome, setNome] = useState('')
  const [telefone, setTelefone] = useState('')
  const [diasPreferidos, setDiasPreferidos] = useState<number[]>(DEFAULT_DAYS)
  const [periodosPreferidos, setPeriodosPreferidos] =
    useState<PeriodoListaEspera[]>(DEFAULT_PERIODS)
  const [preferenciaTexto, setPreferenciaTexto] = useState('')
  const [observacao, setObservacao] = useState('')
  const [saving, setSaving] = useState(false)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [pendingRemoveItem, setPendingRemoveItem] = useState<ListaEsperaItem | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState<string | null>(null)

  // Modal de agendamento manual para pessoa da lista
  const [scheduleTarget, setScheduleTarget] = useState<ListaEsperaItem | null>(null)
  const [schedDateText, setSchedDateText] = useState('')
  const [schedTimeText, setSchedTimeText] = useState('14:00')
  const [schedModalidade, setSchedModalidade] = useState<ModalidadeSessao>('online')
  const [schedPostAction, setSchedPostAction] = useState<'remover' | 'fim_da_lista'>('remover')
  const [scheduling, setScheduling] = useState(false)

  function openNewForm() {
    setEditingItem(null)
    setSourceMode('interessado')
    setSelectedPacienteId('')
    setNome('')
    setTelefone('')
    setDiasPreferidos(DEFAULT_DAYS)
    setPeriodosPreferidos(DEFAULT_PERIODS)
    setPreferenciaTexto('')
    setObservacao('')
    setError(null)
    setFormOpen(true)
  }

  function openEditForm(item: ListaEsperaItem) {
    setEditingItem(item)
    setSourceMode(item.paciente_id ? 'paciente' : 'interessado')
    setSelectedPacienteId(item.paciente_id ?? '')
    setNome(item.nome)
    setTelefone(formatPhoneBr(item.telefone))
    setDiasPreferidos(
      Array.isArray(item.dias_preferidos) && item.dias_preferidos.length > 0
        ? item.dias_preferidos
        : DEFAULT_DAYS,
    )
    setPeriodosPreferidos(
      Array.isArray(item.periodos_preferidos) && item.periodos_preferidos.length > 0
        ? item.periodos_preferidos
        : DEFAULT_PERIODS,
    )
    setPreferenciaTexto(item.preferencia_texto ?? '')
    setObservacao(item.observacao ?? '')
    setError(null)
    setFormOpen(true)
  }

  function handleSelectExistingPatient(patientId: string) {
    setSelectedPacienteId(patientId)
    const found = pacientes.find((p) => p.id === patientId)
    if (found) {
      setNome(found.nome)
      setTelefone(formatPhoneBr(found.whatsapp || found.telefone || ''))
    }
  }

  function toggleDay(day: number) {
    setDiasPreferidos((prev) =>
      prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day],
    )
  }

  function togglePeriod(period: PeriodoListaEspera) {
    setPeriodosPreferidos((prev) =>
      prev.includes(period) ? prev.filter((p) => p !== period) : [...prev, period],
    )
  }

  async function handleSaveEntry(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!psicologo || saving) return
    setError(null)
    setSuccess(null)

    const cleanNome = nome.trim()
    const letterCount = cleanNome.replace(/[^A-Za-zÀ-ÿ]/g, '').length
    if (letterCount < 3) {
      setError('Informe o nome da pessoa (pelo menos 3 letras).')
      return
    }
    if (!telefone.trim() || !isValidPhoneBr(telefone)) {
      setError('Informe um telefone/WhatsApp válido com DDD (ex.: (11) 99999-9999).')
      return
    }
    if (diasPreferidos.length === 0) {
      setError('Selecione pelo menos um dia da semana de preferência.')
      return
    }
    if (periodosPreferidos.length === 0) {
      setError('Selecione pelo menos um período (Manhã, Tarde ou Noite).')
      return
    }

    setSaving(true)
    try {
      const payload = {
        paciente_id: sourceMode === 'paciente' && selectedPacienteId ? selectedPacienteId : null,
        nome: cleanNome,
        telefone: formatPhoneBr(telefone),
        dias_preferidos: diasPreferidos,
        periodos_preferidos: periodosPreferidos,
        preferencia_texto: preferenciaTexto.trim() || null,
        observacao: observacao.trim() || null,
        updated_at: new Date().toISOString(),
      }

      if (editingItem) {
        const { error: updErr } = await neon
          .from('lista_espera')
          .update(payload)
          .eq('id', editingItem.id)
          .eq('psicologo_id', psicologo.id)
        if (updErr) throw new Error(updErr.message)
        setSuccess('Cadastro da lista de espera atualizado!')
      } else {
        const maxOrdem = orderedList.reduce(
          (acc, item) => Math.max(acc, Number(item.ordem ?? 0)),
          0,
        )
        const { error: insErr } = await neon.from('lista_espera').insert({
          psicologo_id: psicologo.id,
          ...payload,
          ordem: maxOrdem + 1,
          status: 'aguardando',
        })
        if (insErr) throw new Error(insErr.message)
        setSuccess(`${cleanNome} adicionado(a) à lista de espera!`)
      }

      setFormOpen(false)
      setEditingItem(null)
      await onUpdated()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível salvar na lista de espera.')
    } finally {
      setSaving(false)
    }
  }

  async function persistNewOrder(reordered: ListaEsperaItem[]) {
    if (!psicologo) return
    setError(null)
    try {
      await Promise.all(
        reordered.map((entry, idx) =>
          neon
            .from('lista_espera')
            .update({ ordem: idx + 1, updated_at: new Date().toISOString() })
            .eq('id', entry.id)
            .eq('psicologo_id', psicologo.id),
        ),
      )
      await onUpdated()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível salvar a nova ordem.')
    }
  }

  async function handleMove(index: number, direction: 'up' | 'down' | 'bottom') {
    if (busyId) return
    const current = orderedList[index]
    if (!current) return
    const next = [...orderedList]

    if (direction === 'up' && index > 0) {
      ;[next[index - 1], next[index]] = [next[index], next[index - 1]]
    } else if (direction === 'down' && index < next.length - 1) {
      ;[next[index], next[index + 1]] = [next[index + 1], next[index]]
    } else if (direction === 'bottom' && index < next.length - 1) {
      next.splice(index, 1)
      next.push(current)
    } else {
      return
    }

    setBusyId(current.id)
    try {
      await persistNewOrder(next)
    } finally {
      setBusyId(null)
    }
  }

  async function confirmRemoveItem() {
    if (!psicologo || !pendingRemoveItem || busyId) return
    const item = pendingRemoveItem

    setBusyId(item.id)
    setError(null)
    setSuccess(null)
    try {
      const { error: delErr } = await neon
        .from('lista_espera')
        .delete()
        .eq('id', item.id)
        .eq('psicologo_id', psicologo.id)
      if (delErr) throw new Error(delErr.message)
      setPendingRemoveItem(null)
      setSuccess(`${item.nome} removido(a) da lista de espera.`)
      await onUpdated()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível remover da lista de espera.')
    } finally {
      setBusyId(null)
    }
  }

  function openQuickScheduleModal(item: ListaEsperaItem) {
    setScheduleTarget(item)
    setSchedDateText(isoDateToBr(getTodaySaoPauloIso()))
    setSchedTimeText('14:00')
    setSchedModalidade(normalizeModalidadePadrao(psicologo?.modalidade_sessao_padrao))
    setSchedPostAction('remover')
    setError(null)
  }

  async function handleConfirmManualSchedule(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!scheduleTarget || !psicologo || scheduling) return
    setError(null)
    setSuccess(null)

    const ymd = parseDateBrToIso(schedDateText)
    const parsedTime = parseTimeBr(schedTimeText)
    if (!ymd || !parsedTime) {
      setError('Informe data (dd/mm/aaaa) e horário (hh:mm) válidos para agendar.')
      return
    }

    const hh = String(parsedTime.hour).padStart(2, '0')
    const mm = String(parsedTime.minute).padStart(2, '0')
    const dateObj = new Date(`${ymd}T${hh}:${mm}:00-03:00`)
    if (Number.isNaN(dateObj.getTime())) {
      setError('Data ou horário inválido.')
      return
    }

    setScheduling(true)
    try {
      let targetPacienteId = scheduleTarget.paciente_id
      if (!targetPacienteId) {
        const cleanDigits = scheduleTarget.telefone.replace(/\D/g, '')
        const existingMatch = pacientes.find((p) => {
          const d1 = (p.whatsapp ?? '').replace(/\D/g, '')
          const d2 = (p.telefone ?? '').replace(/\D/g, '')
          return Boolean(cleanDigits) && (d1.endsWith(cleanDigits) || d2.endsWith(cleanDigits))
        })
        if (existingMatch) {
          targetPacienteId = existingMatch.id
        } else {
          const { data: createdPac, error: pacErr } = await neon
            .from('pacientes')
            .insert({
              psicologo_id: psicologo.id,
              nome: scheduleTarget.nome.trim(),
              telefone: scheduleTarget.telefone.trim(),
              whatsapp: scheduleTarget.telefone.trim(),
              status: 'ativo',
            })
            .select('id')
            .single()
          if (pacErr || !createdPac) {
            throw new Error(pacErr?.message || 'Não foi possível criar o cadastro do paciente.')
          }
          targetPacienteId = (createdPac as { id: string }).id
        }
      }

      const dur = psicologo.duracao_sessao_padrao ?? 50
      const defaultValor =
        psicologo.valor_sessao_padrao !== null && psicologo.valor_sessao_padrao !== undefined
          ? Number(psicologo.valor_sessao_padrao)
          : null

      const { error: sessErr } = await neon.from('sessoes').insert({
        psicologo_id: psicologo.id,
        paciente_id: targetPacienteId,
        data_hora: dateObj.toISOString(),
        duracao_minutos: dur,
        modalidade: schedModalidade,
        status: 'confirmada',
        valor: defaultValor,
        status_pagamento: defaultValor !== null && defaultValor <= 0 ? 'isento' : 'pendente',
      })
      if (sessErr) throw new Error(sessErr.message)

      if (schedPostAction === 'remover') {
        await neon
          .from('lista_espera')
          .update({
            status: 'atendido',
            paciente_id: targetPacienteId,
            updated_at: new Date().toISOString(),
          })
          .eq('id', scheduleTarget.id)
          .eq('psicologo_id', psicologo.id)
      } else {
        const maxOrdem = orderedList.reduce(
          (acc, entry) => Math.max(acc, Number(entry.ordem ?? 0)),
          0,
        )
        await neon
          .from('lista_espera')
          .update({
            ordem: maxOrdem + 1,
            paciente_id: targetPacienteId,
            updated_at: new Date().toISOString(),
          })
          .eq('id', scheduleTarget.id)
          .eq('psicologo_id', psicologo.id)
      }

      setSuccess(
        schedPostAction === 'remover'
          ? `Sessão marcada para ${schedDateText} às ${hh}:${mm} e ${scheduleTarget.nome} saiu da lista de espera.`
          : `Sessão marcada para ${schedDateText} às ${hh}:${mm} e ${scheduleTarget.nome} voltou para o fim da lista.`,
      )
      setScheduleTarget(null)
      await onUpdated()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível agendar a sessão.')
    } finally {
      setScheduling(false)
    }
  }

  return (
    <div className="space-y-5 pb-20 sm:pb-6">
      {success && (
        <Alert tone="success" title="Lista de espera">
          {success}
        </Alert>
      )}
      {error && (
        <Alert tone="error" title="Atenção">
          {error}
        </Alert>
      )}

      <Card>
        <CardHeader className="border-b border-slate-100 pb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle className="flex items-center gap-2 text-base sm:text-lg">
              <Users className="h-5 w-5 text-blue-700" />
              Lista de Espera Inteligente {!loading && `(${orderedList.length})`}
            </CardTitle>
            <CardDescription>
              Cadastre pacientes ou interessados com seus dias e períodos preferidos. Quando um
              horário cancelar ou abrir, o GimPsique avisa quem combina para você oferecer no
              WhatsApp.
            </CardDescription>
          </div>
          <Button type="button" size="sm" onClick={openNewForm}>
            <Plus className="h-4 w-4" />
            Adicionar à lista
          </Button>
        </CardHeader>

        <CardContent className="pt-5 space-y-4">
          {formOpen && (
            <form
              onSubmit={(e) => void handleSaveEntry(e)}
              className="rounded-2xl border border-blue-200 bg-blue-50/40 p-4 sm:p-5 space-y-4"
            >
              <div className="flex items-center justify-between gap-2">
                <p className="font-display text-sm sm:text-base font-bold text-slate-900 flex items-center gap-2">
                  <UserPlus className="h-4 w-4 text-blue-700" />
                  {editingItem ? 'Editar pessoa na lista de espera' : 'Nova pessoa na lista de espera'}
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setFormOpen(false)
                    setEditingItem(null)
                  }}
                  className="rounded-lg p-1 text-slate-400 hover:bg-white hover:text-slate-600 cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {!editingItem && pacientes.length > 0 && (
                <div className="inline-flex rounded-xl border border-blue-200 bg-white p-1">
                  <button
                    type="button"
                    onClick={() => {
                      setSourceMode('interessado')
                      setSelectedPacienteId('')
                    }}
                    className={cn(
                      'rounded-lg px-3 py-1.5 text-xs font-semibold transition-all cursor-pointer',
                      sourceMode === 'interessado'
                        ? 'bg-blue-700 text-white'
                        : 'text-slate-600 hover:text-blue-900',
                    )}
                  >
                    Pessoa interessada (nome e telefone)
                  </button>
                  <button
                    type="button"
                    onClick={() => setSourceMode('paciente')}
                    className={cn(
                      'rounded-lg px-3 py-1.5 text-xs font-semibold transition-all cursor-pointer',
                      sourceMode === 'paciente'
                        ? 'bg-blue-700 text-white'
                        : 'text-slate-600 hover:text-blue-900',
                    )}
                  >
                    Paciente já cadastrado
                  </button>
                </div>
              )}

              {sourceMode === 'paciente' && !editingItem && (
                <div>
                  <Label htmlFor="wl-paciente">Selecionar paciente</Label>
                  <Select
                    id="wl-paciente"
                    value={selectedPacienteId}
                    onChange={(e) => handleSelectExistingPatient(e.target.value)}
                    disabled={saving}
                  >
                    <option value="">Escolha um paciente...</option>
                    {pacientes.map((p) => (
                      <option key={p.id} value={p.id}>
                        {privacyMode ? 'Paciente oculto' : p.nome}
                      </option>
                    ))}
                  </Select>
                </div>
              )}

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <Label htmlFor="wl-nome">Nome *</Label>
                  <Input
                    id="wl-nome"
                    placeholder="Nome completo"
                    value={nome}
                    onChange={(e) => setNome(e.target.value)}
                    disabled={saving}
                  />
                </div>
                <div>
                  <Label htmlFor="wl-tel">Telefone / WhatsApp *</Label>
                  <Input
                    id="wl-tel"
                    inputMode="tel"
                    placeholder="(11) 99999-9999"
                    value={telefone}
                    onChange={(e) => setTelefone(formatPhoneBr(e.target.value))}
                    disabled={saving}
                  />
                </div>
              </div>

              <div className="space-y-2">
                <Label>Dias de preferência *</Label>
                <div className="flex flex-wrap gap-1.5">
                  {DIAS_SEMANA_OPTIONS.map((opt) => {
                    const active = diasPreferidos.includes(opt.day)
                    return (
                      <button
                        key={opt.day}
                        type="button"
                        disabled={saving}
                        onClick={() => toggleDay(opt.day)}
                        className={cn(
                          'rounded-xl border px-3 py-1.5 text-xs font-semibold transition-all cursor-pointer',
                          active
                            ? 'border-blue-600 bg-blue-700 text-white'
                            : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50',
                        )}
                      >
                        {opt.short}
                      </button>
                    )
                  })}
                </div>
              </div>

              <div className="space-y-2">
                <Label>Períodos de preferência *</Label>
                <div className="flex flex-wrap gap-2">
                  {PERIODO_OPTIONS.map((opt) => {
                    const active = periodosPreferidos.includes(opt.id)
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        disabled={saving}
                        onClick={() => togglePeriod(opt.id)}
                        className={cn(
                          'rounded-xl border px-3 py-1.5 text-xs font-semibold transition-all cursor-pointer',
                          active
                            ? 'border-blue-600 bg-blue-700 text-white'
                            : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50',
                        )}
                      >
                        {opt.label} <span className="opacity-80">({opt.rangeLabel})</span>
                      </button>
                    )
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <Label htmlFor="wl-pref">Detalhe de preferência (opcional)</Label>
                  <Input
                    id="wl-pref"
                    placeholder='Ex.: "só consigo de manhã", "terça ou quinta após 15h"'
                    value={preferenciaTexto}
                    onChange={(e) => setPreferenciaTexto(e.target.value)}
                    disabled={saving}
                  />
                </div>
                <div>
                  <Label htmlFor="wl-obs">Observação interna (opcional — nunca enviada)</Label>
                  <Textarea
                    id="wl-obs"
                    rows={2}
                    placeholder="Ex.: Indicação, prioridade ou horário fixo desejado..."
                    value={observacao}
                    onChange={(e) => setObservacao(e.target.value)}
                    disabled={saving}
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2">
                <Button
                  type="button"
                  variant="ghost"
                  disabled={saving}
                  onClick={() => {
                    setFormOpen(false)
                    setEditingItem(null)
                  }}
                >
                  Cancelar
                </Button>
                <Button type="submit" disabled={saving}>
                  {saving ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Salvando...
                    </>
                  ) : editingItem ? (
                    'Salvar alterações'
                  ) : (
                    'Adicionar à lista'
                  )}
                </Button>
              </div>
            </form>
          )}

          {loading ? (
            <div className="space-y-3 animate-pulse py-2" aria-label="Carregando lista de espera">
              {[1, 2, 3].map((n) => (
                <div key={n} className="h-24 rounded-2xl border border-slate-200 bg-slate-50" />
              ))}
            </div>
          ) : orderedList.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50/70 py-12 px-4 text-center space-y-3">
              <Users className="mx-auto h-9 w-9 text-blue-300" />
              <div className="space-y-1">
                <p className="text-sm font-semibold text-slate-800">
                  Nenhuma pessoa na lista de espera ainda
                </p>
                <p className="text-xs text-slate-500 max-w-md mx-auto">
                  Adicione pacientes que desejam trocar de horário ou pessoas interessadas em iniciar
                  atendimento. Se surgir um cancelamento, o sistema avisará quem combina.
                </p>
              </div>
              <Button type="button" size="sm" variant="outline" onClick={openNewForm}>
                <Plus className="h-4 w-4" />
                Adicionar primeira pessoa
              </Button>
            </div>
          ) : (
            <div className="space-y-3">
              {orderedList.map((item, idx) => {
                const isBusy = busyId === item.id

                return (
                  <div
                    key={item.id}
                    className="rounded-2xl border border-slate-200/80 bg-white p-4 space-y-3"
                  >
                    <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                      <div className="space-y-1.5 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="inline-flex h-6 min-w-[24px] items-center justify-center rounded-full bg-blue-100 px-1.5 text-xs font-bold text-blue-800">
                            #{idx + 1}
                          </span>
                          <span
                            className={cn(
                              'font-display text-sm sm:text-base font-bold text-slate-900',
                              privacyMode && 'text-slate-500 italic select-none',
                            )}
                          >
                            {maskPatientName(privacyMode, item.nome)}
                          </span>
                          <Badge tone={item.paciente_id ? 'blue' : 'slate'}>
                            {item.paciente_id ? 'Paciente' : 'Interessado(a)'}
                          </Badge>
                          <Badge tone="amber">
                            <Clock className="h-3 w-3" />
                            {formatWaitingTimeLabel(item.created_at)}
                          </Badge>
                          {item.ultima_oferta_em && (
                            <Badge tone="emerald">
                              Última oferta: {formatShortDatePtBr(item.ultima_oferta_em)}
                            </Badge>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600">
                          <span className="font-medium text-slate-700">
                            {formatWaitlistPreferencesSummary(item)}
                          </span>
                          {!privacyMode && <span>• WhatsApp: {item.telefone}</span>}
                          <span>• Entrou em {formatShortDatePtBr(item.created_at)}</span>
                        </div>

                        {item.preferencia_texto && (
                          <p
                            className={cn(
                              'text-xs text-blue-900 bg-blue-50/60 border border-blue-100 rounded-lg px-2.5 py-1 inline-block',
                              privacyMode && 'text-slate-400 italic select-none',
                            )}
                          >
                            {maskClinicalText(
                              privacyMode,
                              item.preferencia_texto,
                              'Preferência oculta',
                            )}
                          </p>
                        )}

                        {item.observacao && (
                          <p
                            className={cn(
                              'text-xs text-slate-500',
                              privacyMode && 'italic select-none',
                            )}
                          >
                            <strong>Obs.:</strong>{' '}
                            {maskClinicalText(privacyMode, item.observacao, 'Observação oculta')}
                          </p>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                        {/* Reordenação manual */}
                        <div className="inline-flex items-center rounded-xl border border-slate-200 bg-slate-50 p-0.5">
                          <button
                            type="button"
                            disabled={idx === 0 || isBusy}
                            onClick={() => void handleMove(idx, 'up')}
                            title="Subir prioridade"
                            className="rounded-lg p-1.5 text-slate-600 hover:bg-white hover:text-blue-700 disabled:opacity-35 cursor-pointer"
                          >
                            <ArrowUp className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === orderedList.length - 1 || isBusy}
                            onClick={() => void handleMove(idx, 'down')}
                            title="Descer prioridade"
                            className="rounded-lg p-1.5 text-slate-600 hover:bg-white hover:text-blue-700 disabled:opacity-35 cursor-pointer"
                          >
                            <ArrowDown className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === orderedList.length - 1 || isBusy}
                            onClick={() => void handleMove(idx, 'bottom')}
                            title="Mover para o fim da lista"
                            className="rounded-lg p-1.5 text-slate-600 hover:bg-white hover:text-blue-700 disabled:opacity-35 cursor-pointer"
                          >
                            <ArrowDownToLine className="h-3.5 w-3.5" />
                          </button>
                        </div>

                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={isBusy}
                          onClick={() => openQuickScheduleModal(item)}
                        >
                          <CalendarCheck2 className="h-3.5 w-3.5" />
                          Agendar
                        </Button>

                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          disabled={isBusy}
                          onClick={() => openEditForm(item)}
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                          Editar
                        </Button>

                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          disabled={isBusy}
                          aria-label={`Remover ${privacyMode ? 'pessoa' : item.nome} da lista de espera`}
                          title="Remover da lista de espera"
                          onClick={() => setPendingRemoveItem(item)}
                          className="text-rose-600 hover:bg-rose-50 hover:text-rose-700"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          <span className="sr-only">Remover</span>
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

      {/* Modal de confirmação para remover pessoa da lista de espera */}
      {pendingRemoveItem && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="wl-remove-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[2px]"
        >
          <div className="w-full max-w-md overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl">
            <div className="border-b border-rose-100 bg-rose-50/80 px-6 py-4 flex items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-rose-100 text-rose-700">
                <Trash2 className="h-5 w-5" />
              </div>
              <div>
                <h3 id="wl-remove-title" className="font-display text-base font-bold text-slate-900">
                  Remover da lista de espera?
                </h3>
                <p className="text-xs text-slate-600">
                  {maskPatientName(privacyMode, pendingRemoveItem.nome)}
                </p>
              </div>
            </div>
            <div className="p-6 space-y-4">
              <p className="text-sm leading-relaxed text-slate-700">
                Esta pessoa sairá da lista de espera (se já for paciente cadastrado, a ficha clínica
                e o histórico continuam intactos).
              </p>
              <div className="flex flex-wrap justify-end gap-2">
                <Button
                  type="button"
                  variant="outline"
                  disabled={Boolean(busyId)}
                  onClick={() => setPendingRemoveItem(null)}
                >
                  Cancelar
                </Button>
                <Button
                  type="button"
                  disabled={Boolean(busyId)}
                  onClick={() => void confirmRemoveItem()}
                  className="bg-rose-600 text-white hover:bg-rose-700"
                >
                  {busyId ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Removendo...
                    </>
                  ) : (
                    'Sim, remover'
                  )}
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal para agendar vaga para pessoa da lista */}
      {scheduleTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[2px]">
          <form
            onSubmit={(e) => void handleConfirmManualSchedule(e)}
            className="w-full max-w-md overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-blue-100 bg-blue-50/70 px-5 py-4">
              <div>
                <h3 className="font-display text-base font-bold text-slate-900">
                  Agendar horário da lista de espera
                </h3>
                <p className="text-xs text-slate-600">
                  {maskPatientName(privacyMode, scheduleTarget.nome)}
                </p>
              </div>
              <button
                type="button"
                disabled={scheduling}
                onClick={() => setScheduleTarget(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-white hover:text-slate-600 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label htmlFor="wl-sched-date">Data *</Label>
                  <Input
                    id="wl-sched-date"
                    placeholder="dd/mm/aaaa"
                    value={schedDateText}
                    onChange={(e) => setSchedDateText(formatDateBrInput(e.target.value))}
                    disabled={scheduling}
                  />
                </div>
                <div>
                  <Label htmlFor="wl-sched-time">Horário *</Label>
                  <Input
                    id="wl-sched-time"
                    placeholder="14:00"
                    value={schedTimeText}
                    onChange={(e) => setSchedTimeText(formatTimeBrInput(e.target.value))}
                    disabled={scheduling}
                  />
                </div>
              </div>

              <div>
                <Label htmlFor="wl-sched-mod">Modalidade</Label>
                <Select
                  id="wl-sched-mod"
                  value={schedModalidade}
                  onChange={(e) => setSchedModalidade(e.target.value as ModalidadeSessao)}
                  disabled={scheduling}
                >
                  <option value="online">Online</option>
                  <option value="presencial">Presencial</option>
                </Select>
              </div>

              <div className="space-y-2">
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Após agendar:
                </p>
                <label className="flex items-start gap-2.5 rounded-xl border border-slate-200 p-3 cursor-pointer">
                  <input
                    type="radio"
                    name="wl-manual-post"
                    checked={schedPostAction === 'remover'}
                    onChange={() => setSchedPostAction('remover')}
                    disabled={scheduling}
                    className="mt-0.5 h-4 w-4 text-blue-700"
                  />
                  <span className="text-xs text-slate-700">
                    <strong className="block text-slate-900">Retirar da lista de espera</strong>
                    Atendimento confirmado — sai da lista automaticamente.
                  </span>
                </label>
                <label className="flex items-start gap-2.5 rounded-xl border border-slate-200 p-3 cursor-pointer">
                  <input
                    type="radio"
                    name="wl-manual-post"
                    checked={schedPostAction === 'fim_da_lista'}
                    onChange={() => setSchedPostAction('fim_da_lista')}
                    disabled={scheduling}
                    className="mt-0.5 h-4 w-4 text-blue-700"
                  />
                  <span className="text-xs text-slate-700">
                    <strong className="block text-slate-900">Voltar para o fim da lista</strong>
                    Continua esperando outro horário fixo melhor.
                  </span>
                </label>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <Button
                  type="button"
                  variant="ghost"
                  disabled={scheduling}
                  onClick={() => setScheduleTarget(null)}
                >
                  Cancelar
                </Button>
                <Button type="submit" disabled={scheduling}>
                  {scheduling ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Agendando...
                    </>
                  ) : (
                    <>
                      <CalendarCheck2 className="h-4 w-4" />
                      Confirmar sessão
                    </>
                  )}
                </Button>
              </div>
            </div>
          </form>
        </div>
      )}
    </div>
  )
}
