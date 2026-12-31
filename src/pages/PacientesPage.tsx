import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  AlertTriangle,
  Calendar,
  ChevronDown,
  ChevronRight,
  MapPin,
  MoreHorizontal,
  Phone,
  RefreshCw,
  Search,
  ShieldAlert,
  Upload,
  UserPlus,
  Users,
  Video,
  X,
} from 'lucide-react'
import { ImportarPacientesModal } from '@/components/paciente/ImportarPacientesModal'
import { ActionMenu } from '@/components/ui/ActionMenu'
import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Badge, Card, CardContent } from '@/components/ui/card'
import { SkeletonList } from '@/components/ui/SkeletonShimmer'
import { usePrivacy } from '@/contexts/PrivacyContext'
import { neon } from '@/lib/neon'
import { maskClinicalText, maskInitials, maskPatientName } from '@/lib/privacy'
import { useScrollRestoration } from '@/lib/useScrollRestoration'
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
  const navigate = useNavigate()

  const [pacientes, setPacientes] = useState<Paciente[]>([])
  const [lastRealizedMap, setLastRealizedMap] = useState<Record<string, string>>({})
  const [nextScheduledMap, setNextScheduledMap] = useState<Record<string, string>>({})
  const [search, setSearch] = useState('')
  const [searchOpen, setSearchOpen] = useState(false)
  const searchInputRef = useRef<HTMLInputElement | null>(null)
  const [expandedPatientId, setExpandedPatientId] = useState<string | null>(null)
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('todos')
  const [loading, setLoading] = useState(true)
  const [hasLoadedOnce, setHasLoadedOnce] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [importModalOpen, setImportModalOpen] = useState(false)

  useScrollRestoration('pacientes', hasLoadedOnce)

  const handleOpenSearch = () => {
    setSearchOpen(true)
    window.setTimeout(() => {
      searchInputRef.current?.focus()
    }, 60)
  }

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
            {/* Busca que abre da lupa com transição suave (240ms) e não apaga o texto ao recolher */}
            <div className="flex items-center gap-2 w-full sm:flex-1 sm:max-w-xl">
              {!searchOpen ? (
                <button
                  type="button"
                  onClick={handleOpenSearch}
                  aria-label="Abrir busca de pacientes"
                  className={cn(
                    'inline-flex h-11 items-center gap-2 rounded-xl border px-3.5 text-sm font-medium transition-all duration-200 cursor-pointer',
                    'active:scale-[0.985] motion-reduce:active:scale-100',
                    search.trim()
                      ? 'border-blue-300 bg-blue-50/70 text-blue-800 hover:bg-blue-50'
                      : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-50',
                  )}
                >
                  <Search className="h-4 w-4 shrink-0 text-blue-700" />
                  <span>{search.trim() ? `Busca: "${search.trim()}"` : 'Buscar paciente'}</span>
                  {search.trim() && (
                    <span className="ml-0.5 h-2 w-2 rounded-full bg-blue-600" aria-hidden="true" />
                  )}
                </button>
              ) : (
                <div className="gp-expand-panel relative flex w-full items-center">
                  <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-blue-600" />
                  <input
                    ref={searchInputRef}
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Escape') setSearchOpen(false)
                    }}
                    placeholder="Buscar por nome, queixa ou telefone"
                    aria-label="Buscar paciente por nome, queixa ou telefone"
                    className={cn(
                      'flex h-11 w-full rounded-xl border border-blue-400 bg-white pl-10 pr-20 py-2 text-sm text-slate-900',
                      'placeholder:text-slate-400 shadow-xs transition-all duration-200',
                      'focus:border-blue-600 focus:outline-none focus:ring-4 focus:ring-blue-100',
                    )}
                  />
                  <div className="absolute right-2 flex items-center gap-1">
                    {search.trim() && (
                      <button
                        type="button"
                        onClick={() => {
                          setSearch('')
                          searchInputRef.current?.focus()
                        }}
                        aria-label="Limpar texto da busca"
                        className="rounded-lg px-2 py-1 text-xs font-medium text-slate-500 hover:bg-slate-100 hover:text-slate-800 cursor-pointer"
                      >
                        Limpar
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setSearchOpen(false)}
                      aria-label="Recolher campo de busca"
                      title="Recolher busca (mantém o texto digitado)"
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              )}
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
        <SkeletonList rows={4} />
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
        <div className="gp-content-reveal space-y-3">
          {filteredPacientes.map((paciente) => {
            const statusInfo = statusMeta[paciente.status]
            const age = calculateAge(paciente.data_nascimento)
            const lastSessionIso = lastRealizedMap[paciente.id]
            const nextSessionIso = nextScheduledMap[paciente.id]
            const isExpanded = expandedPatientId === paciente.id
            const phoneDisplay = paciente.whatsapp || paciente.telefone || null
            const primaryFocus =
              paciente.queixa_principal ||
              paciente.objetivos_terapeuticos?.[0] ||
              paciente.objetivo_texto ||
              'Anamnese inicial em andamento'

            return (
              <div
                key={paciente.id}
                className="group rounded-2xl border border-slate-200/80 bg-white shadow-xs transition-all duration-150 hover:border-blue-300 hover:shadow-sm"
              >
                <div className="p-4 sm:p-5">
                  <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                    <Link
                      to={`/pacientes/${paciente.id}`}
                      className="flex items-start gap-3.5 min-w-0 flex-1"
                    >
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
                    </Link>

                    <div className="flex items-center justify-between gap-3 border-t border-slate-100 pt-3 sm:border-0 sm:pt-0 sm:justify-end shrink-0">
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

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedPatientId((prev) => (prev === paciente.id ? null : paciente.id))
                          }
                          aria-expanded={isExpanded}
                          aria-label={isExpanded ? 'Recolher resumo do paciente' : 'Expandir resumo do paciente'}
                          className="inline-flex h-9 items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-600 transition-all duration-150 hover:border-blue-200 hover:bg-blue-50/60 hover:text-blue-800 active:scale-[0.98] cursor-pointer"
                        >
                          <span>Resumo</span>
                          <ChevronDown
                            className={cn(
                              'h-3.5 w-3.5 transition-transform duration-200',
                              isExpanded && 'rotate-180 text-blue-600',
                            )}
                          />
                        </button>

                        <ActionMenu
                          ariaLabel={`Ações para ${paciente.nome}`}
                          trigger={({ open, toggle }) => (
                            <button
                              type="button"
                              onClick={toggle}
                              aria-expanded={open}
                              aria-label="Mais ações do paciente"
                              className={cn(
                                'inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-500 transition-all duration-150 hover:border-blue-200 hover:bg-blue-50/60 hover:text-blue-800 active:scale-[0.97] cursor-pointer',
                                open && 'border-blue-400 bg-blue-50 text-blue-800',
                              )}
                            >
                              <MoreHorizontal className="h-4 w-4" />
                            </button>
                          )}
                          items={[
                            {
                              id: 'prontuario',
                              label: 'Abrir prontuário',
                              tone: 'primary',
                              icon: <ChevronRight className="h-4 w-4 shrink-0" />,
                              onClick: () => navigate(`/pacientes/${paciente.id}`),
                            },
                            {
                              id: 'resumo',
                              label: isExpanded ? 'Recolher resumo' : 'Ver resumo rápido',
                              icon: <ChevronDown className="h-4 w-4 shrink-0" />,
                              onClick: () =>
                                setExpandedPatientId((prev) =>
                                  prev === paciente.id ? null : paciente.id,
                                ),
                            },
                            ...(phoneDisplay && !privacyMode
                              ? [
                                  {
                                    id: 'contato',
                                    label: `Contato: ${phoneDisplay}`,
                                    icon: <Phone className="h-4 w-4 shrink-0 text-emerald-600" />,
                                    onClick: () => navigate(`/pacientes/${paciente.id}`),
                                  },
                                ]
                              : []),
                          ]}
                        />
                      </div>
                    </div>
                  </div>

                  {/* Resumo expandido no lugar (220ms) sem sair da lista */}
                  {isExpanded && (
                    <div className="gp-expand-panel mt-4 border-t border-slate-100 pt-3.5 text-xs text-slate-600">
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                        <div>
                          <p className="font-semibold text-slate-500">Contato</p>
                          <p className="mt-0.5 text-sm text-slate-800">
                            {privacyMode
                              ? 'Oculto no Modo Privacidade'
                              : phoneDisplay || 'Telefone não cadastrado'}
                          </p>
                        </div>
                        <div>
                          <p className="font-semibold text-slate-500">E-mail</p>
                          <p className="mt-0.5 text-sm text-slate-800 break-words">
                            {privacyMode
                              ? 'Oculto no Modo Privacidade'
                              : paciente.email || 'Não cadastrado'}
                          </p>
                        </div>
                        <div>
                          <p className="font-semibold text-slate-500">Modalidade preferida</p>
                          <p className="mt-0.5 text-sm text-slate-800">
                            {paciente.modalidade_preferida
                              ? modalidadeLabel[paciente.modalidade_preferida]
                              : 'Não definida'}
                          </p>
                        </div>
                      </div>
                      <div className="mt-3 flex flex-wrap items-center justify-end gap-2">
                        <Link to={`/pacientes/${paciente.id}`}>
                          <Button size="sm">
                            Abrir prontuário completo
                            <ChevronRight className="h-3.5 w-3.5" />
                          </Button>
                        </Link>
                      </div>
                    </div>
                  )}
                </div>
              </div>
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
