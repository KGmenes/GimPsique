import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  AlertTriangle,
  Calendar,
  ChevronRight,
  MapPin,
  RefreshCw,
  Search,
  ShieldAlert,
  Upload,
  UserPlus,
  Users,
  Video,
} from 'lucide-react'
import { ImportarPacientesModal } from '@/components/paciente/ImportarPacientesModal'
import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Badge, Card, CardContent } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { usePrivacy } from '@/contexts/PrivacyContext'
import { neon } from '@/lib/neon'
import { maskClinicalText, maskInitials, maskPatientName } from '@/lib/privacy'
import { calculateAge, cn, formatShortDatePtBr, normalizeSearchText } from '@/lib/utils'
import type { ModalidadePreferida, Paciente, PacienteStatus, Sessao } from '@/types/database'

type StatusFilter = 'todos' | PacienteStatus

const statusMeta: Record<
  PacienteStatus,
  { label: string; tone: 'emerald' | 'amber' | 'blue' | 'slate' }
> = {
  ativo: { label: 'Ativo', tone: 'emerald' },
  pausa: { label: 'Em pausa', tone: 'amber' },
  alta: { label: 'Alta', tone: 'blue' },
  inativo: { label: 'Inativo', tone: 'slate' },
}

const modalidadeLabel: Record<ModalidadePreferida, string> = {
  online: 'Online',
  presencial: 'Presencial',
  hibrido: 'Híbrido',
}

export function PacientesPage() {
  const { privacyMode } = usePrivacy()

  const [pacientes, setPacientes] = useState<Paciente[]>([])
  const [lastRealizedMap, setLastRealizedMap] = useState<Record<string, string>>({})
  const [nextScheduledMap, setNextScheduledMap] = useState<Record<string, string>>({})
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('todos')
  const [loading, setLoading] = useState(true)
  const [hasLoadedOnce, setHasLoadedOnce] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [importModalOpen, setImportModalOpen] = useState(false)

  const loadPacientes = useCallback(async () => {
    setLoading(true)
    setError(null)

    try {
      const [pacientesRes, sessoesRes] = await Promise.all([
        neon.from('pacientes').select('*').order('nome', { ascending: true }),
        neon
          .from('sessoes')
          .select('paciente_id, data_hora, status')
          .order('data_hora', { ascending: false }),
      ])

      if (pacientesRes.error) throw new Error(pacientesRes.error.message)
      if (sessoesRes.error) throw new Error(sessoesRes.error.message)

      const list = (pacientesRes.data as Paciente[] | null) ?? []
      const sessoes = (sessoesRes.data as Pick<Sessao, 'paciente_id' | 'data_hora' | 'status'>[] | null) ?? []

      const nowMs = Date.now()
      const latestRealizedByPatient: Record<string, string> = {}
      const nextUpcomingByPatient: Record<string, string> = {}

      for (const s of sessoes) {
        const ms = new Date(s.data_hora).getTime()
        if (!Number.isFinite(ms)) continue

        // Última sessão: apenas sessões efetivamente REALIZADAS (nunca data futura)
        if (s.status === 'realizada' && ms <= nowMs) {
          if (!latestRealizedByPatient[s.paciente_id]) {
            latestRealizedByPatient[s.paciente_id] = s.data_hora
          }
        }

        // Próxima sessão: qualquer sessão futura marcada (agendada, confirmada ou aguardando confirmação)
        if (
          (s.status === 'agendada' ||
            s.status === 'confirmada' ||
            s.status === 'aguardando_confirmacao') &&
          ms >= nowMs
        ) {
          const prev = nextUpcomingByPatient[s.paciente_id]
          if (!prev || ms < new Date(prev).getTime()) {
            nextUpcomingByPatient[s.paciente_id] = s.data_hora
          }
        }
      }

      setPacientes(list)
      setLastRealizedMap(latestRealizedByPatient)
      setNextScheduledMap(nextUpcomingByPatient)
      setHasLoadedOnce(true)
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Não foi possível carregar a lista de pacientes.',
      )
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadPacientes()
  }, [loadPacientes])

  const counts = useMemo(() => {
    return {
      todos: pacientes.length,
      ativo: pacientes.filter((p) => p.status === 'ativo').length,
      pausa: pacientes.filter((p) => p.status === 'pausa').length,
      alta: pacientes.filter((p) => p.status === 'alta').length,
      inativo: pacientes.filter((p) => p.status === 'inativo').length,
    }
  }, [pacientes])

  const filteredPacientes = useMemo(() => {
    const query = normalizeSearchText(search)
    return pacientes.filter((p) => {
      if (statusFilter !== 'todos' && p.status !== statusFilter) return false
      if (!query) return true

      const searchable = normalizeSearchText(
        [
          p.nome,
          p.codigo_id ?? '',
          p.queixa_principal ?? '',
          p.objetivo_texto ?? '',
          ...(p.objetivos_terapeuticos ?? []),
          p.telefone ?? '',
          p.whatsapp ?? '',
        ].join(' '),
      )

      return searchable.includes(query)
    })
  }, [pacientes, search, statusFilter])

  const filterButtons: { id: StatusFilter; label: string }[] = [
    { id: 'todos', label: 'Todos' },
    { id: 'ativo', label: 'Ativos' },
    { id: 'pausa', label: 'Em pausa' },
    { id: 'alta', label: 'Alta' },
    { id: 'inativo', label: 'Inativos' },
  ]

  return (
    <div className="space-y-6">
      {error && (
        <Alert tone="error" title="Erro ao carregar pacientes">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span>{error}</span>
            <Button size="sm" variant="outline" onClick={() => void loadPacientes()}>
              <RefreshCw className="h-3.5 w-3.5" />
              Tentar novamente
            </Button>
          </div>
        </Alert>
      )}

      {/* Barra de busca, filtros e CTA Novo Paciente */}
      <Card>
        <CardContent className="p-5 space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="relative w-full sm:flex-1 sm:max-w-xl">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar por nome, queixa ou telefone"
                aria-label="Buscar paciente por nome, queixa ou telefone"
                className="pl-10"
              />
            </div>

            <div data-tour="pacientes-acoes" className="flex flex-col gap-2 sm:flex-row sm:items-center shrink-0">
              <Button
                type="button"
                variant="outline"
                className="w-full sm:w-auto"
                onClick={() => setImportModalOpen(true)}
              >
                <Upload className="h-4 w-4" />
                Importar pacientes
              </Button>
              <Link to="/pacientes/novo" className="shrink-0">
                <Button className="w-full sm:w-auto">
                  <UserPlus className="h-4 w-4" />
                  Novo Paciente
                </Button>
              </Link>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {filterButtons.map((btn) => {
              const active = statusFilter === btn.id
              return (
                <button
                  key={btn.id}
                  type="button"
                  onClick={() => setStatusFilter(btn.id)}
                  className={cn(
                    'inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-all cursor-pointer',
                    active
                      ? 'bg-blue-700 text-white shadow-xs'
                      : 'bg-slate-100 text-slate-600 hover:bg-blue-50 hover:text-blue-800',
                  )}
                >
                  <span>{btn.label}</span>
                  {loading || !hasLoadedOnce ? (
                    <span
                      className={cn(
                        'inline-block h-3.5 w-5 animate-pulse rounded-full',
                        active ? 'bg-white/30' : 'bg-slate-200',
                      )}
                      aria-hidden="true"
                    />
                  ) : (
                    <span
                      className={cn(
                        'rounded-full px-1.5 py-0.2 text-[11px]',
                        active ? 'bg-white/20 text-white' : 'bg-white text-slate-500',
                      )}
                    >
                      {counts[btn.id]}
                    </span>
                  )}
                </button>
              )
            })}
          </div>
        </CardContent>
      </Card>

      {/* Listagem */}
      {loading ? (
        <div className="space-y-3 animate-pulse" aria-busy="true" aria-label="Carregando pacientes">
          {[1, 2, 3, 4].map((item) => (
            <div
              key={item}
              className="flex items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5"
            >
              <div className="flex items-center gap-3.5 flex-1">
                <div className="h-12 w-12 shrink-0 rounded-2xl bg-slate-100" />
                <div className="space-y-2 flex-1 max-w-md">
                  <div className="h-4 w-48 rounded-md bg-slate-200" />
                  <div className="h-3 w-72 rounded-md bg-slate-100" />
                </div>
              </div>
              <div className="hidden sm:block h-4 w-32 rounded-md bg-slate-100" />
            </div>
          ))}
        </div>
      ) : error && !hasLoadedOnce ? null : pacientes.length === 0 ? (
        <Card className="border-dashed border-blue-200 bg-white">
          <CardContent className="flex flex-col items-center justify-center py-16 text-center">
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-blue-50 text-blue-700 ring-1 ring-blue-100">
              <Users className="h-7 w-7" />
            </div>
            <h2 className="mt-4 font-display text-xl font-bold text-slate-900">
              Nenhum paciente cadastrado ainda
            </h2>
            <p className="mt-1.5 max-w-md text-sm text-slate-500">
              Cadastre seu primeiro paciente com a anamnese psicológica completa para iniciar o
              acompanhamento clínico no GimPsique.
            </p>
            <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
              <Link to="/pacientes/novo">
                <Button>
                  <UserPlus className="h-4 w-4" />
                  Cadastrar primeiro paciente
                </Button>
              </Link>
              <Button
                type="button"
                variant="outline"
                onClick={() => setImportModalOpen(true)}
              >
                <Upload className="h-4 w-4" />
                Importar pacientes (CSV/Excel)
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : filteredPacientes.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center justify-center py-14 text-center">
            <Search className="h-9 w-9 text-slate-300" />
            <p className="mt-3 text-sm font-semibold text-slate-800">
              Nenhum paciente encontrado com os filtros atuais
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Tente limpar a busca ou selecionar o filtro &ldquo;Todos&rdquo;.
            </p>
            <Button
              variant="outline"
              size="sm"
              className="mt-4"
              onClick={() => {
                setSearch('')
                setStatusFilter('todos')
              }}
            >
              Limpar filtros
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          {filteredPacientes.map((paciente) => {
            const statusInfo = statusMeta[paciente.status]
            const age = calculateAge(paciente.data_nascimento)
            const lastSessionIso = lastRealizedMap[paciente.id]
            const nextSessionIso = nextScheduledMap[paciente.id]
            const primaryFocus =
              paciente.queixa_principal ||
              paciente.objetivos_terapeuticos?.[0] ||
              paciente.objetivo_texto ||
              'Anamnese inicial em andamento'

            return (
              <Link
                key={paciente.id}
                to={`/pacientes/${paciente.id}`}
                className="group block rounded-2xl border border-slate-200/80 bg-white p-4 sm:p-5 shadow-xs transition-all duration-150 hover:border-blue-300 hover:bg-blue-50/20 hover:shadow-sm"
              >
                <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex items-start gap-3.5 min-w-0">
                    <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-blue-50 to-blue-100 text-sm font-bold text-blue-800 ring-1 ring-blue-200/70">
                      {maskInitials(privacyMode, paciente.nome)}
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3
                          className={cn(
                            'font-display text-base font-bold text-slate-900 group-hover:text-blue-800 transition-colors break-words leading-snug',
                            privacyMode && 'text-slate-500 italic select-none',
                          )}
                        >
                          {maskPatientName(privacyMode, paciente.nome)}
                        </h3>
                        {!privacyMode && paciente.codigo_id && (
                          <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-slate-600">
                            {paciente.codigo_id}
                          </span>
                        )}
                        {!privacyMode && age !== null && (
                          <span className="text-xs font-medium text-slate-400 whitespace-nowrap">
                            {`${age} ${age === 1 ? 'ano' : 'anos'}`}
                          </span>
                        )}
                        <Badge tone={statusInfo.tone}>{statusInfo.label}</Badge>
                        {paciente.origem_agendamento_online && (
                          <Badge tone="blue">Agendamento online</Badge>
                        )}

                        {!privacyMode && paciente.nivel_risco === 'alto' && (
                          <Badge tone="rose">
                            <ShieldAlert className="h-3 w-3" />
                            Risco alto
                          </Badge>
                        )}
                        {!privacyMode && paciente.nivel_risco === 'moderado' && (
                          <Badge tone="amber">
                            <AlertTriangle className="h-3 w-3" />
                            Risco moderado
                          </Badge>
                        )}
                      </div>

                      <p
                        className={cn(
                          'mt-1.5 text-sm text-slate-600 line-clamp-1',
                          privacyMode && 'text-slate-400 italic select-none',
                        )}
                      >
                        {maskClinicalText(
                          privacyMode,
                          primaryFocus,
                          'Queixa e informações clínicas ocultas (Modo Privacidade)',
                        )}
                      </p>

                      {paciente.objetivos_terapeuticos?.length > 0 && (
                        <div className="mt-2 flex flex-wrap gap-1.5">
                          {privacyMode ? (
                            <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-400 select-none">
                              Objetivos ocultos
                            </span>
                          ) : (
                            <>
                              {paciente.objetivos_terapeuticos.slice(0, 3).map((obj) => (
                                <span
                                  key={obj}
                                  className="rounded-md bg-blue-50/80 px-2 py-0.5 text-[11px] font-medium text-blue-800"
                                >
                                  {obj}
                                </span>
                              ))}
                              {paciente.objetivos_terapeuticos.length > 3 && (
                                <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-500">
                                  +{paciente.objetivos_terapeuticos.length - 3}
                                </span>
                              )}
                            </>
                          )}
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-4 border-t border-slate-100 pt-3 sm:border-0 sm:pt-0 sm:justify-end shrink-0">
                    <div className="flex flex-col sm:items-end gap-1 text-xs text-slate-500">
                      <span className="inline-flex items-center gap-1.5 font-medium text-slate-700">
                        <Calendar className="h-3.5 w-3.5 text-emerald-600" />
                        {lastSessionIso
                          ? `Última sessão: ${formatShortDatePtBr(lastSessionIso)}`
                          : 'Última sessão: nenhuma realizada'}
                      </span>
                      <span className="inline-flex items-center gap-1.5 font-medium text-blue-700">
                        <Calendar className="h-3.5 w-3.5 text-blue-600" />
                        {nextSessionIso
                          ? `Próxima sessão: ${formatShortDatePtBr(nextSessionIso)}`
                          : 'Próxima sessão: -'}
                      </span>
                      {paciente.modalidade_preferida && (
                        <span className="inline-flex items-center gap-1 text-slate-500">
                          {paciente.modalidade_preferida === 'presencial' ? (
                            <MapPin className="h-3.5 w-3.5" />
                          ) : (
                            <Video className="h-3.5 w-3.5 text-blue-600" />
                          )}
                          {modalidadeLabel[paciente.modalidade_preferida]}
                        </span>
                      )}
                    </div>

                    <ChevronRight className="h-5 w-5 text-slate-300 transition-transform group-hover:translate-x-0.5 group-hover:text-blue-700" />
                  </div>
                </div>
              </Link>
            )
          })}
        </div>
      )}

      <ImportarPacientesModal
        open={importModalOpen}
        existingPatients={pacientes}
        onClose={() => setImportModalOpen(false)}
        onImported={() => void loadPacientes()}
      />
    </div>
  )
}
