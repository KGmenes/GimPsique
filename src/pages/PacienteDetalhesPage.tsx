import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useLocation, useParams } from 'react-router-dom'
import {
  AlertTriangle,
  ArrowLeft,
  BookOpen,
  CalendarClock,
  CalendarPlus,
  FileText,
  Printer,
  ShieldAlert,
  Sparkles,
  User,
  Wallet,
  X,
} from 'lucide-react'
import { WhatsAppLogo } from '@/components/brand/SocialIcons'
import { ConfirmPaymentModal } from '@/components/financeiro/ConfirmPaymentModal'
import { DocumentosClinicosSection } from '@/components/paciente/DocumentosClinicosSection'
import { FinanceiroPacienteSection } from '@/components/paciente/FinanceiroPacienteSection'
import { MateriaisPacienteSection } from '@/components/paciente/MateriaisPacienteSection'
import {
  PacienteForm,
  type PacienteFormPayload,
} from '@/components/paciente/PacienteForm'
import { SessoesPacienteSection } from '@/components/paciente/SessoesPacienteSection'
import { SessaoModal } from '@/components/sessao/SessaoModal'
import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Badge, Card, CardContent } from '@/components/ui/card'
import { Input, Label } from '@/components/ui/input'
import { SlidingTabPanel, SlidingTabs } from '@/components/ui/SlidingTabs'
import { useAuth } from '@/contexts/AuthContext'
import { usePrivacy } from '@/contexts/PrivacyContext'
import { emitToast } from '@/contexts/ToastContext'
import { neon } from '@/lib/neon'
import {
  buildSessionConfirmUrl,
  formatWhatsAppReminderMessage,
  resolveSessionClinicAddress,
} from '@/lib/personalizacao'
import {
  maskClinicalText,
  maskCurrency,
  maskInitials,
  maskPatientName,
} from '@/lib/privacy'
import { printDeclaracaoComparecimento } from '@/lib/printDocuments'
import { canEmitirDeclaracaoSessao } from '@/lib/sessionBilling'
import {
  buildWhatsAppUrl,
  calculateAge,
  cn,
  formatShortDatePtBr,
  formatTimePtBr,
} from '@/lib/utils'
import type {
  ConsultorioEndereco,
  DocumentoClinico,
  MaterialPaciente,
  Paciente,
  PacienteStatus,
  Sessao,
} from '@/types/database'

type ProfileTab = 'sessoes' | 'documentos' | 'materiais' | 'dados' | 'financeiro'

const statusMeta: Record<
  PacienteStatus,
  { label: string; tone: 'emerald' | 'amber' | 'blue' | 'slate' }
> = {
  ativo: { label: 'Ativo', tone: 'emerald' },
  pausa: { label: 'Em pausa', tone: 'amber' },
  alta: { label: 'Alta', tone: 'blue' },
  inativo: { label: 'Inativo', tone: 'slate' },
}

export function PacienteDetalhesPage() {
  const { id } = useParams<{ id: string }>()
  const location = useLocation()
  const { psicologo } = useAuth()
  const { privacyMode } = usePrivacy()

  const initialMessage =
    (location.state as { successMessage?: string } | null)?.successMessage ?? null

  const [paciente, setPaciente] = useState<Paciente | null>(null)
  const [sessoes, setSessoes] = useState<Sessao[]>([])
  const [documentos, setDocumentos] = useState<DocumentoClinico[]>([])
  const [materiais, setMateriais] = useState<MaterialPaciente[]>([])
  const [consultorioEnderecos, setConsultorioEnderecos] = useState<ConsultorioEndereco[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [successMessage, setSuccessMessage] = useState<string | null>(initialMessage)
  const [activeTab, setActiveTab] = useState<ProfileTab>(() => {
    const tabParam = new URLSearchParams(location.search).get('tab')
    if (
      tabParam === 'dados' ||
      tabParam === 'sessoes' ||
      tabParam === 'documentos' ||
      tabParam === 'materiais' ||
      tabParam === 'financeiro'
    ) {
      return tabParam
    }
    return 'sessoes'
  })

  // Modal de sessão
  const [modalOpen, setModalOpen] = useState(false)
  const [editingSessao, setEditingSessao] = useState<Sessao | null>(null)
  const [paymentModalSessao, setPaymentModalSessao] = useState<Sessao | null>(null)

  // Modal de Declaração de Comparecimento (escolher sessão realizada)
  const [declaracaoModalOpen, setDeclaracaoModalOpen] = useState(false)
  const [selectedDeclaracaoSessaoId, setSelectedDeclaracaoSessaoId] = useState('')
  const [declaracaoFinalidade, setDeclaracaoFinalidade] = useState(
    'apresentação no trabalho ou instituição de ensino',
  )

  // Modal de confirmação ao inativar paciente com sessões futuras
  const [pendingInactivation, setPendingInactivation] = useState<{
    payload: PacienteFormPayload
    futureSessions: Sessao[]
  } | null>(null)

  const realizedSessions = useMemo(
    () =>
      sessoes
        .filter((s) => canEmitirDeclaracaoSessao(s))
        .sort((a, b) => new Date(b.data_hora).getTime() - new Date(a.data_hora).getTime()),
    [sessoes],
  )

  function openDeclaracaoModal() {
    setSelectedDeclaracaoSessaoId(realizedSessions[0]?.id ?? '')
    setDeclaracaoModalOpen(true)
  }

  function handleEmitirDeclaracaoSelecionada() {
    if (!paciente) return
    const chosen = realizedSessions.find((s) => s.id === selectedDeclaracaoSessaoId)
    if (!chosen) return
    const start = new Date(chosen.data_hora)
    const end = new Date(start.getTime() + (chosen.duracao_minutos || 50) * 60_000)
    printDeclaracaoComparecimento({
      psicologo,
      paciente,
      sessao: chosen,
      dataSessaoIso: chosen.data_hora,
      horarioInicio: formatTimePtBr(start.toISOString()),
      horarioFim: formatTimePtBr(end.toISOString()),
      finalidade: declaracaoFinalidade,
      privacyMode,
    })
    setDeclaracaoModalOpen(false)
  }

  const loadAll = useCallback(async () => {
    if (!id) return
    const isValidUuid =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id.trim())
    if (!isValidUuid) {
      setPaciente(null)
      setSessoes([])
      setDocumentos([])
      setMateriais([])
      setLoading(false)
      setError(null)
      return
    }
    setLoading(true)
    setError(null)

    try {
      const [pacRes, sesRes, docRes, matRes, endRes] = await Promise.all([
        neon.from('pacientes').select('*').eq('id', id).maybeSingle(),
        neon
          .from('sessoes')
          .select('*')
          .eq('paciente_id', id)
          .order('data_hora', { ascending: false }),
        neon
          .from('documentos_clinicos')
          .select('*')
          .eq('paciente_id', id)
          .order('created_at', { ascending: false }),
        neon
          .from('materiais_paciente')
          .select('*')
          .eq('paciente_id', id)
          .order('created_at', { ascending: false }),
        neon
          .from('consultorio_enderecos')
          .select('*')
          .order('is_principal', { ascending: false })
          .order('created_at', { ascending: true }),
      ])

      if (pacRes.error || sesRes.error || docRes.error || matRes.error) {
        throw new Error('Não foi possível carregar os dados deste paciente agora.')
      }

      setPaciente((pacRes.data as Paciente | null) ?? null)
      setSessoes((sesRes.data as Sessao[] | null) ?? [])
      setDocumentos((docRes.data as DocumentoClinico[] | null) ?? [])
      setMateriais((matRes.data as MaterialPaciente[] | null) ?? [])
      setConsultorioEnderecos((endRes.data as ConsultorioEndereco[] | null) ?? [])
    } catch {
      setError('Não foi possível carregar o perfil do paciente no momento.')
    } finally {
      setLoading(false)
    }
  }, [id])

  useEffect(() => {
    void loadAll()
  }, [loadAll])

  const reloadMateriais = useCallback(async () => {
    if (!id) return
    const { data, error: matErr } = await neon
      .from('materiais_paciente')
      .select('*')
      .eq('paciente_id', id)
      .order('created_at', { ascending: false })
    if (!matErr) {
      setMateriais((data as MaterialPaciente[] | null) ?? [])
    }
  }, [id])

  async function applyPacienteUpdate(
    payload: PacienteFormPayload,
    cancelFutureSessionIds: string[] = [],
  ) {
    if (!paciente) return
    setSaving(true)
    setError(null)
    setSuccessMessage(null)

    try {
      const { data, error: updateError } = await neon
        .from('pacientes')
        .update(payload)
        .eq('id', paciente.id)
        .select('*')
        .single()

      if (updateError || !data) {
        throw new Error(updateError?.message || 'Não foi possível atualizar o cadastro.')
      }

      if (cancelFutureSessionIds.length > 0) {
        const { error: cancelErr } = await neon
          .from('sessoes')
          .update({ status: 'cancelada', cobrar_falta: false })
          .in('id', cancelFutureSessionIds)

        if (cancelErr) {
          throw new Error(
            `Paciente inativado, mas houve erro ao cancelar as sessões futuras: ${cancelErr.message}`,
          )
        }
      }

      setPaciente(data as Paciente)
      setPendingInactivation(null)
      if (cancelFutureSessionIds.length > 0) {
        const count = cancelFutureSessionIds.length
        setSuccessMessage(
          `Paciente inativado e ${count} ${
            count === 1 ? 'sessão futura cancelada' : 'sessões futuras canceladas'
          } (valores a receber removidos). O histórico anterior foi preservado.`,
        )
        await loadAll()
      } else {
        setSuccessMessage('Alterações salvas com sucesso!')
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao atualizar dados do paciente.')
    } finally {
      setSaving(false)
    }
  }

  async function handleUpdatePaciente(payload: PacienteFormPayload) {
    if (!paciente) return

    // Ao inativar um paciente que possui sessões futuras agendadas, pergunta o que fazer
    if (paciente.status !== 'inativo' && payload.status === 'inativo') {
      const nowMs = Date.now()
      const futureSessions = sessoes.filter(
        (s) => s.status === 'agendada' && new Date(s.data_hora).getTime() >= nowMs,
      )
      if (futureSessions.length > 0) {
        setPendingInactivation({ payload, futureSessions })
        return
      }
    }

    await applyPacienteUpdate(payload)
  }

  function handleMarcarPago(sessao: Sessao) {
    setError(null)
    setSuccessMessage(null)
    setPaymentModalSessao(sessao)
  }

  if (loading) {
    return (
      <div className="space-y-5 animate-pulse">
        <div className="h-36 rounded-3xl bg-white border border-slate-200" />
        <div className="h-96 rounded-2xl bg-white border border-slate-200" />
      </div>
    )
  }

  if (!paciente) {
    return (
      <Card>
        <CardContent className="py-14 text-center space-y-4">
          <p className="font-display text-lg font-bold text-slate-900">Paciente não encontrado</p>
          <p className="text-sm text-slate-500">
            Este registro pode ter sido removido ou não pertence à sua conta.
          </p>
          <Link to="/pacientes">
            <Button variant="outline">
              <ArrowLeft className="h-4 w-4" />
              Voltar para Pacientes
            </Button>
          </Link>
        </CardContent>
      </Card>
    )
  }

  const age = calculateAge(paciente.data_nascimento)
  const statusInfo = statusMeta[paciente.status]
  const nextUpcomingSession = sessoes
    .filter(
      (s) =>
        (s.status === 'agendada' || s.status === 'confirmada') &&
        new Date(s.data_hora).getTime() >= Date.now(),
    )
    .sort((a, b) => new Date(a.data_hora).getTime() - new Date(b.data_hora).getTime())[0]
  const nextClinicAddr = resolveSessionClinicAddress(nextUpcomingSession, consultorioEnderecos)
  const whatsUrl = privacyMode
    ? null
    : buildWhatsAppUrl(
        paciente.whatsapp || paciente.telefone,
        formatWhatsAppReminderMessage({
          template: psicologo?.mensagem_whatsapp_padrao,
          patientName: paciente.nome,
          dataHoraIso: nextUpcomingSession?.data_hora ?? null,
          confirmUrl: nextUpcomingSession
            ? buildSessionConfirmUrl(nextUpcomingSession.confirmacao_token)
            : null,
          localNome: nextClinicAddr?.localNome,
          localEndereco: nextClinicAddr?.localEndereco,
        }),
      )

  return (
    <div className="space-y-6">
      <div>
        <Link to="/pacientes">
          <Button variant="ghost" size="sm" className="-ml-2 text-slate-600">
            <ArrowLeft className="h-4 w-4" />
            Voltar para Pacientes
          </Button>
        </Link>
      </div>

      {successMessage && (
        <Alert tone="success" title="Tudo certo!">
          {successMessage}
        </Alert>
      )}

      {error && (
        <Alert tone="error" title="Atenção">
          {error}
        </Alert>
      )}

      {/* Alerta clínico se risco moderado/alto ou alertas_clinicos */}
      {(paciente.nivel_risco !== 'baixo' || paciente.alertas_clinicos) && (
        <div
          className={cn(
            'flex items-start gap-3 rounded-2xl border px-5 py-3.5 text-sm',
            paciente.nivel_risco === 'alto'
              ? 'border-rose-200 bg-rose-50 text-rose-900'
              : 'border-amber-200 bg-amber-50 text-amber-950',
          )}
        >
          {paciente.nivel_risco === 'alto' ? (
            <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
          ) : (
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
          )}
          <div>
            <p className="font-semibold">
              {paciente.nivel_risco === 'alto'
                ? 'Alerta Clínico: Nível de Risco Alto'
                : paciente.nivel_risco === 'moderado'
                  ? 'Atenção Clínica: Nível de Risco Moderado'
                  : 'Alerta Clínico Registrado'}
            </p>
            {paciente.alertas_clinicos && (
              <p
                className={cn(
                  'mt-0.5 text-xs sm:text-sm opacity-90',
                  privacyMode && 'italic select-none',
                )}
              >
                {maskClinicalText(privacyMode, paciente.alertas_clinicos, 'Alerta clínico oculto')}
              </p>
            )}
          </div>
        </div>
      )}

      {/* Cabeçalho clínico */}
      <Card className="overflow-hidden">
        <div className="h-2 bg-gradient-to-r from-blue-900 via-blue-700 to-blue-500" />
        <CardContent className="p-6">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-4 min-w-0">
              <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-blue-800 to-blue-600 font-display text-xl font-bold text-white shadow-sm">
                {maskInitials(privacyMode, paciente.nome)}
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h2
                    className={cn(
                      'font-display text-xl sm:text-2xl font-bold text-slate-900 truncate',
                      privacyMode && 'text-slate-500 italic select-none',
                    )}
                  >
                    {maskPatientName(privacyMode, paciente.nome)}
                  </h2>
                  {!privacyMode && paciente.codigo_id && (
                    <span className="rounded bg-blue-50 px-2 py-0.5 font-mono text-xs font-semibold text-blue-800">
                      {paciente.codigo_id}
                    </span>
                  )}
                  <Badge tone={statusInfo.tone}>{statusInfo.label}</Badge>
                  {paciente.origem_agendamento_online && (
                    <Badge tone="blue">Agendamento online</Badge>
                  )}
                </div>
                <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs sm:text-sm text-slate-500">
                  {!privacyMode && age !== null && (
                    <span className="whitespace-nowrap">{`${age} ${age === 1 ? 'ano' : 'anos'}`}</span>
                  )}
                  {paciente.profissao && (
                    <span className={cn(privacyMode && 'text-slate-400 italic select-none')}>
                      {maskClinicalText(privacyMode, paciente.profissao, 'Profissão oculta')}
                    </span>
                  )}
                  {paciente.valor_sessao !== null && (
                    <span
                      className={cn(
                        'font-medium text-blue-800',
                        privacyMode && 'text-slate-400 select-none',
                      )}
                    >
                      Sessão: {maskCurrency(privacyMode, Number(paciente.valor_sessao))}
                    </span>
                  )}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Button
                size="sm"
                onClick={() => {
                  setSuccessMessage(null)
                  setError(null)
                  setEditingSessao(null)
                  setModalOpen(true)
                }}
              >
                <CalendarPlus className="h-4 w-4" />
                Nova Sessão
              </Button>

              <Button
                size="sm"
                variant="outline"
                onClick={openDeclaracaoModal}
              >
                <FileText className="h-4 w-4" />
                Declaração
              </Button>

              {whatsUrl && (
                <a
                  href={whatsUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 transition-colors"
                >
                  <WhatsAppLogo variant="color" className="h-4 w-4" />
                  {nextUpcomingSession ? 'Lembrar no WhatsApp' : 'WhatsApp'}
                </a>
              )}
            </div>
          </div>

          {/* Navegação de abas deslizantes */}
          <div className="mt-6 border-t border-slate-100 pt-4">
            <SlidingTabs
              ariaLabel="Seções do paciente"
              activeTab={activeTab}
              onChange={(next) => setActiveTab(next)}
              tabs={[
                {
                  id: 'sessoes',
                  label: `Evolução & Sessões (${sessoes.length})`,
                  icon: <CalendarClock className="h-4 w-4" />,
                },
                {
                  id: 'documentos',
                  label: `Assistente IA & Documentos (${documentos.length})`,
                  icon: <Sparkles className="h-4 w-4" />,
                },
                {
                  id: 'materiais',
                  label: `Materiais do Paciente (${materiais.length})`,
                  icon: <BookOpen className="h-4 w-4" />,
                },
                {
                  id: 'dados',
                  label: 'Dados & Anamnese',
                  icon: <User className="h-4 w-4" />,
                },
                {
                  id: 'financeiro',
                  label: 'Financeiro do Paciente',
                  icon: <Wallet className="h-4 w-4" />,
                },
              ]}
            />
          </div>
        </CardContent>
      </Card>

      {/* Conteúdo das Abas com entrada calma */}
      <SlidingTabPanel direction="right" panelKey={activeTab}>
      {activeTab === 'sessoes' && (
        <SessoesPacienteSection
          paciente={paciente}
          sessoes={sessoes}
          consultorioEnderecos={consultorioEnderecos}
          onNovaSessao={() => {
            setSuccessMessage(null)
            setError(null)
            setEditingSessao(null)
            setModalOpen(true)
          }}
          onEditarSessao={(sessao) => {
            setSuccessMessage(null)
            setError(null)
            setEditingSessao(sessao)
            setModalOpen(true)
          }}
          onMarcarPago={handleMarcarPago}
        />
      )}

      {activeTab === 'documentos' && (
        <DocumentosClinicosSection
          paciente={paciente}
          sessoes={sessoes}
          documentos={documentos}
          onDocumentSaved={() => {
            setSuccessMessage('Documento clínico salvo no histórico do paciente!')
            emitToast('Documento clínico salvo no histórico.')
            void loadAll()
          }}
        />
      )}

      {activeTab === 'materiais' && (
        <MateriaisPacienteSection
          paciente={paciente}
          materiais={materiais}
          onMaterialsChanged={reloadMateriais}
        />
      )}

      {activeTab === 'dados' && (
        <PacienteForm
          key={paciente.updated_at}
          initialData={paciente}
          submitLabel="Salvar alterações"
          submitting={saving}
          error={error}
          onSubmit={handleUpdatePaciente}
        />
      )}

      {activeTab === 'financeiro' && (
        <FinanceiroPacienteSection
          paciente={paciente}
          sessoes={sessoes}
          onMarcarPago={handleMarcarPago}
        />
      )}
      </SlidingTabPanel>

      {/* Modal de confirmação: Inativar paciente com sessões futuras */}
      {pendingInactivation && (
        <div className="gp-backdrop-in fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[2px]">
          <div className="gp-modal-in w-full max-w-lg overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl">
            <div className="border-b border-amber-100 bg-amber-50/80 px-6 py-4 flex items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-700">
                <AlertTriangle className="h-5 w-5" />
              </div>
              <div>
                <h3 className="font-display text-base font-bold text-slate-900">
                  Inativar paciente com sessões futuras
                </h3>
                <p className="text-xs text-slate-600">
                  Escolha o que fazer com a Agenda e os valores a receber
                </p>
              </div>
            </div>
            <div className="p-6 space-y-4">
              <p className="text-sm leading-relaxed text-slate-700">
                Este paciente tem{' '}
                <strong>
                  {pendingInactivation.futureSessions.length}{' '}
                  {pendingInactivation.futureSessions.length === 1
                    ? 'sessão futura agendada'
                    : 'sessões futuras agendadas'}
                </strong>
                . Cancelar essas sessões e remover os valores a receber do Financeiro?
              </p>
              <p className="text-xs text-slate-500">
                Sessões passadas, evoluções de prontuário e pagamentos já realizados permanecem
                guardados no histórico.
              </p>
              <div className="flex flex-col gap-2 pt-2">
                <Button
                  type="button"
                  disabled={saving}
                  onClick={() =>
                    void applyPacienteUpdate(
                      pendingInactivation.payload,
                      pendingInactivation.futureSessions.map((s) => s.id),
                    )
                  }
                >
                  Cancelar sessões futuras e inativar
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  disabled={saving}
                  onClick={() => void applyPacienteUpdate(pendingInactivation.payload, [])}
                >
                  Apenas inativar (manter sessões futuras)
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  disabled={saving}
                  onClick={() => setPendingInactivation(null)}
                >
                  Voltar sem alterar
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal de Declaração de Comparecimento — exige escolha de uma sessão Realizada */}
      {declaracaoModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[2px]">
          <div className="w-full max-w-lg overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 bg-gradient-to-r from-blue-950 via-blue-800 to-blue-700 px-6 py-4 text-white">
              <div className="flex items-center gap-2.5">
                <FileText className="h-5 w-5" />
                <h3 className="font-display text-base font-bold">
                  Emitir Declaração de Comparecimento
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setDeclaracaoModalOpen(false)}
                className="rounded-lg p-1 text-blue-100 hover:bg-white/15 cursor-pointer"
                aria-label="Fechar modal"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="p-6 space-y-4">
              {realizedSessions.length === 0 ? (
                <>
                  <Alert tone="warning" title="Nenhuma sessão realizada disponível">
                    A Declaração de Comparecimento só pode ser emitida para sessões que já
                    aconteceram e estão marcadas como <strong>Realizada</strong>. Sessões futuras,
                    canceladas ou com falta ficam bloqueadas automaticamente.
                  </Alert>
                  <div className="flex justify-end">
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => setDeclaracaoModalOpen(false)}
                    >
                      Fechar
                    </Button>
                  </div>
                </>
              ) : (
                <>
                  <p className="text-sm text-slate-600">
                    Escolha a sessão <strong>realizada</strong> para a qual deseja emitir a
                    Declaração de Comparecimento:
                  </p>

                  <div className="max-h-60 overflow-y-auto space-y-2 pr-1">
                    {realizedSessions.map((sessao) => {
                      const start = new Date(sessao.data_hora)
                      const end = new Date(
                        start.getTime() + (sessao.duracao_minutos || 50) * 60_000,
                      )
                      const isSelected = selectedDeclaracaoSessaoId === sessao.id
                      return (
                        <label
                          key={sessao.id}
                          className={cn(
                            'flex items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-sm transition-all cursor-pointer',
                            isSelected
                              ? 'border-blue-600 bg-blue-50/70 ring-2 ring-blue-100'
                              : 'border-slate-200 bg-white hover:border-blue-200',
                          )}
                        >
                          <div className="flex items-center gap-2.5">
                            <input
                              type="radio"
                              name="declaracao-sessao"
                              checked={isSelected}
                              onChange={() => setSelectedDeclaracaoSessaoId(sessao.id)}
                              className="h-4 w-4 text-blue-700 focus:ring-blue-600"
                            />
                            <div>
                              <p className="font-semibold text-slate-900">
                                {formatShortDatePtBr(sessao.data_hora)} •{' '}
                                {formatTimePtBr(start.toISOString())} às{' '}
                                {formatTimePtBr(end.toISOString())}
                              </p>
                              <p className="text-xs text-slate-500">
                                {sessao.duracao_minutos} min •{' '}
                                {sessao.modalidade === 'online' ? 'Online' : 'Presencial'}
                              </p>
                            </div>
                          </div>
                          <Badge tone="emerald">Realizada</Badge>
                        </label>
                      )
                    })}
                  </div>

                  <div>
                    <Label htmlFor="modal-decl-fin">Finalidade</Label>
                    <Input
                      id="modal-decl-fin"
                      value={declaracaoFinalidade}
                      onChange={(e) => setDeclaracaoFinalidade(e.target.value)}
                    />
                  </div>

                  <div className="flex justify-end gap-2 pt-2">
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => setDeclaracaoModalOpen(false)}
                    >
                      Cancelar
                    </Button>
                    <Button
                      type="button"
                      disabled={!selectedDeclaracaoSessaoId}
                      onClick={handleEmitirDeclaracaoSelecionada}
                    >
                      <Printer className="h-4 w-4" />
                      Emitir Declaração (PDF)
                    </Button>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Modal de Pagamento Integral / Parcial */}
      <ConfirmPaymentModal
        open={Boolean(paymentModalSessao)}
        sessao={paymentModalSessao}
        paciente={paciente}
        onClose={() => setPaymentModalSessao(null)}
        onSaved={(msg) => {
          setSuccessMessage(msg)
          void loadAll()
        }}
      />

      {/* Modal de Nova / Editar Sessão */}
      <SessaoModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        onSaved={(reason) => {
          setSuccessMessage(
            reason === 'deleted'
              ? 'Sessão excluída com sucesso!'
              : reason === 'updated'
                ? 'Sessão atualizada com sucesso!'
                : 'Sessão registrada com sucesso!',
          )
          void loadAll()
        }}
        pacienteFixo={paciente}
        sessaoInicial={editingSessao}
        allowRecurrence
        context="prontuario"
      />
    </div>
  )
}
