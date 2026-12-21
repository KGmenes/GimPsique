import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Clock,
  Lock,
  RefreshCw,
  ShieldCheck,
  Users,
  Video,
} from 'lucide-react'
import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Badge, Card, CardContent } from '@/components/ui/card'
import { Select } from '@/components/ui/input'
import {
  atualizarCompartilhamentoAgenda,
  obterAgendaEquipe,
  obterEstadoClinica,
  type AgendaEquipeResponse,
  type ClinicSharingLevel,
} from '@/lib/clinicaApi'
import { usePrivacy } from '@/contexts/PrivacyContext'
import { maskPatientName } from '@/lib/privacy'
import { formatShortDatePtBr, formatTimePtBr } from '@/lib/utils'

const SHARING_LABELS: Record<ClinicSharingLevel, string> = {
  nao_compartilhar: 'Não compartilhar minha agenda',
  ocupado_livre: 'Mostrar só horários ocupados e livres',
  agenda_completa: 'Mostrar agenda completa (sem prontuário)',
}

export function AgendaEquipePanel() {
  const { privacyMode } = usePrivacy()
  const [weekOffset, setWeekOffset] = useState(0)
  const [psychFilter, setPsychFilter] = useState('todos')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [data, setData] = useState<AgendaEquipeResponse | null>(null)
  const [mySharing, setMySharing] = useState<ClinicSharingLevel>('nao_compartilhar')
  const [savingSharing, setSavingSharing] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)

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

  const loadData = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const [agendaRes, estadoRes] = await Promise.all([
        obterAgendaEquipe({
          inicioIso: range.start.toISOString(),
          fimIso: range.end.toISOString(),
        }),
        obterEstadoClinica(),
      ])
      setData(agendaRes)
      if (estadoRes.meu_membro?.compartilhar_agenda_nivel) {
        setMySharing(estadoRes.meu_membro.compartilhar_agenda_nivel)
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível carregar a agenda da equipe.')
    } finally {
      setLoading(false)
    }
  }, [range.end, range.start])

  useEffect(() => {
    void loadData()
  }, [loadData])

  async function handleChangeMySharing(next: ClinicSharingLevel) {
    setMySharing(next)
    setSavingSharing(true)
    setNotice(null)
    try {
      await atualizarCompartilhamentoAgenda(next)
      setNotice(`Sua preferência foi salva: ${SHARING_LABELS[next]}.`)
      await loadData()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível salvar sua escolha.')
    } finally {
      setSavingSharing(false)
    }
  }

  const filteredSessions = useMemo(() => {
    if (!data) return []
    return data.sessoes.filter(
      (s) => psychFilter === 'todos' || s.psicologo_id === psychFilter,
    )
  }, [data, psychFilter])

  return (
    <div className="space-y-4">
      <Card className="border-blue-100 bg-blue-50/40">
        <CardContent className="p-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-2.5 text-xs sm:text-sm text-slate-700">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-blue-700" />
            <div>
              <p className="font-semibold text-slate-900">Agenda compartilhada com sigilo clínico</p>
              <p className="text-xs text-slate-600">
                Só aparece quem liberou a agenda (e dentro do nível permitido pela clínica). Nenhum
                prontuário, anotação ou indicador emocional é compartilhado.
              </p>
            </div>
          </div>

          <div className="w-full sm:w-72 shrink-0">
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
              Como minha agenda aparece para colegas
            </label>
            <Select
              value={mySharing}
              disabled={savingSharing}
              onChange={(e) => void handleChangeMySharing(e.target.value as ClinicSharingLevel)}
              className="h-9 text-xs bg-white"
            >
              <option value="nao_compartilhar">Não compartilhar minha agenda</option>
              <option value="ocupado_livre">Só horários ocupados e livres</option>
              <option value="agenda_completa">Agenda completa (sem prontuário)</option>
            </Select>
          </div>
        </CardContent>
      </Card>

      {notice && <Alert tone="success">{notice}</Alert>}
      {error && <Alert tone="error">{error}</Alert>}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => setWeekOffset((w) => w - 1)}>
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <span className="text-xs sm:text-sm font-semibold text-slate-800">
            {formatShortDatePtBr(range.start.toISOString())} — {formatShortDatePtBr(range.end.toISOString())}
          </span>
          <Button variant="outline" size="sm" onClick={() => setWeekOffset((w) => w + 1)}>
            <ChevronRight className="h-4 w-4" />
          </Button>
          {weekOffset !== 0 && (
            <Button variant="ghost" size="sm" onClick={() => setWeekOffset(0)}>
              Esta semana
            </Button>
          )}
        </div>

        <div className="flex items-center gap-2">
          <Select
            value={psychFilter}
            onChange={(e) => setPsychFilter(e.target.value)}
            className="h-9 text-xs w-48"
          >
            <option value="todos">Todos os colegas liberados</option>
            {(data?.profissionais ?? []).map((p) => (
              <option key={p.psicologo_id} value={p.psicologo_id}>
                {p.nome} {p.nivel_visivel === 'nao_compartilhar' ? '(agenda privada)' : ''}
              </option>
            ))}
          </Select>
          <Button variant="outline" size="sm" onClick={() => void loadData()} disabled={loading}>
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          </Button>
        </div>
      </div>

      {/* Resumo dos colegas e nível de compartilhamento */}
      {data && data.profissionais.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {data.profissionais.map((p) => (
            <Badge
              key={p.psicologo_id}
              tone={
                p.nivel_visivel === 'agenda_completa'
                  ? 'blue'
                  : p.nivel_visivel === 'ocupado_livre'
                    ? 'amber'
                    : 'slate'
              }
            >
              <Users className="h-3 w-3" />
              {p.nome}:{' '}
              {p.nivel_visivel === 'agenda_completa'
                ? 'Agenda completa'
                : p.nivel_visivel === 'ocupado_livre'
                  ? 'Só ocupado/livre'
                  : 'Privada'}
            </Badge>
          ))}
        </div>
      )}

      {loading ? (
        <div className="py-10 text-center text-sm text-slate-500">Carregando agenda da equipe...</div>
      ) : filteredSessions.length === 0 ? (
        <Card>
          <CardContent className="p-8 text-center space-y-2">
            <CalendarDays className="mx-auto h-8 w-8 text-slate-300" />
            <p className="text-sm font-semibold text-slate-700">
              Nenhum horário compartilhado nesta semana
            </p>
            <p className="text-xs text-slate-500">
              Sem liberação da clínica e de cada psicólogo, ninguém vê a agenda de ninguém.
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-2">
          {filteredSessions.map((s) => (
            <Card key={s.id} className="border-slate-200/80">
              <CardContent className="p-3.5 flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone="blue">{s.psicologo_nome}</Badge>
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-800">
                      <Clock className="h-3.5 w-3.5 text-slate-400" />
                      {formatShortDatePtBr(s.data_hora)} às {formatTimePtBr(s.data_hora)} ({s.duracao_minutos} min)
                    </span>
                  </div>
                  {s.nivel === 'ocupado_livre' ? (
                    <p className="inline-flex items-center gap-1.5 text-xs text-slate-500">
                      <Lock className="h-3.5 w-3.5 text-amber-600" />
                      Horário ocupado (detalhes ocultos conforme escolha do profissional)
                    </p>
                  ) : (
                    <p className="text-xs text-slate-700">
                      Paciente:{' '}
                      <strong>
                        {maskPatientName(privacyMode, s.paciente_nome || 'Paciente')}
                      </strong>
                      {s.modalidade && (
                        <span className="ml-2 inline-flex items-center gap-1 text-slate-500">
                          {s.modalidade === 'online' && <Video className="h-3 w-3" />}
                          {s.modalidade === 'online' ? 'Online' : 'Presencial'}
                        </span>
                      )}
                    </p>
                  )}
                </div>
                <Badge tone={s.nivel === 'ocupado_livre' ? 'amber' : 'slate'}>
                  {s.nivel === 'ocupado_livre' ? 'Ocupado' : s.status}
                </Badge>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  )
}
