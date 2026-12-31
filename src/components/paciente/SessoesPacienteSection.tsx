import { useEffect, useMemo, useState } from 'react'
import {
  Activity,
  CalendarClock,
  CalendarPlus,
  Check,
  CheckCircle2,
  Clock,
  Edit3,
  Eye,
  EyeOff,
  FileCheck2,
  FileText,
  History,
  Link2,
  Lock,
  Mail,
  MapPin,
  Receipt,
  Video,
} from 'lucide-react'
import { WhatsAppLogo } from '@/components/brand/SocialIcons'
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { Button } from '@/components/ui/button'
import {
  Badge,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { useAuth } from '@/contexts/AuthContext'
import { usePrivacy } from '@/contexts/PrivacyContext'
import { useThemePreferences } from '@/contexts/ThemeContext'
import { formatShortDayMonthBr } from '@/lib/cobrancaGentil'
import {
  consultarStatusServicoEmail,
  copySessionConfirmationLink,
  getCachedEmailServiceStatus,
  getSessionReminderBadgeInfo,
} from '@/lib/lembreteEmail'
import {
  buildSessionConfirmUrl,
  formatWhatsAppReminderMessage,
  resolveSessionClinicAddress,
} from '@/lib/personalizacao'
import { maskClinicalText, maskCurrency } from '@/lib/privacy'
import { printDeclaracaoComparecimento } from '@/lib/printDocuments'
import { emitirReciboSessaoComRegistro } from '@/lib/recibos'
import {
  canEmitirDeclaracaoSessao,
  canEmitirReciboSessao,
  getEffectivePaymentStatus,
  getSessionPendingAmount,
  getSessionReceivedAmount,
  isAbsenceStatus,
  isSessaoCobravel,
  shouldCountSessionAsPending,
} from '@/lib/sessionBilling'
import {
  isPastSessionAwaitingRegistration,
  isSessionConfirmationLinkAllowed,
} from '@/lib/sessionLifecycle'
import {
  buildWhatsAppUrl,
  cn,
  formatShortDatePtBr,
  formatTimePtBr,
  getSaoPauloDateParts,
  getTodaySaoPauloIso,
} from '@/lib/utils'
import type { ConsultorioEndereco, Paciente, Sessao, SessaoStatus } from '@/types/database'

function parseValidScale(raw: number | null | undefined): number | null {
  if (raw === null || raw === undefined) return null
  const n = Number(raw)
  if (!Number.isFinite(n) || n < 1 || n > 10) return null
  return n
}

function isFutureSessionDay(dataHoraIso: string): boolean {
  const sp = getSaoPauloDateParts(new Date(dataHoraIso))
  if (!sp) return false
  const sessionYmd = `${sp.year}-${String(sp.month + 1).padStart(2, '0')}-${String(sp.day).padStart(2, '0')}`
  return sessionYmd > getTodaySaoPauloIso()
}

interface SessoesPacienteSectionProps {
  paciente: Paciente
  sessoes: Sessao[]
  consultorioEnderecos?: ConsultorioEndereco[]
  onNovaSessao: () => void
  onEditarSessao: (sessao: Sessao) => void
  onMarcarPago: (sessao: Sessao) => void
}

const statusMeta: Record<
  SessaoStatus,
  { label: string; tone: 'blue' | 'emerald' | 'rose' | 'amber' | 'slate' }
> = {
  aguardando_confirmacao: { label: 'Aguardando confirmação', tone: 'amber' },
  agendada: { label: 'Agendada', tone: 'blue' },
  confirmada: { label: 'Confirmada', tone: 'blue' },
  realizada: { label: 'Realizada', tone: 'emerald' },
  falta: { label: 'Falta', tone: 'rose' },
  falta_justificada: { label: 'Falta justificada', tone: 'amber' },
  remarcada: { label: 'Remarcada', tone: 'slate' },
  cancelada: { label: 'Cancelada', tone: 'slate' },
}

export function SessoesPacienteSection({
  paciente,
  sessoes,
  consultorioEnderecos = [],
  onNovaSessao,
  onEditarSessao,
  onMarcarPago,
}: SessoesPacienteSectionProps) {
  const { psicologo } = useAuth()
  const { privacyMode } = usePrivacy()
  const { palette, isDark } = useThemePreferences()
  const chartAccent = isDark ? palette.chartStrokeDark : palette.chartStroke
  const gridStroke = isDark ? '#243249' : '#E2E8F0'
  const axisTickFill = isDark ? '#94A3B8' : '#475569'
  const [revealedPrivateIds, setRevealedPrivateIds] = useState<Record<string, boolean>>({})
  const [copiedConfirmSessaoId, setCopiedConfirmSessaoId] = useState<string | null>(null)
  const [emailServiceConfigured, setEmailServiceConfigured] = useState<boolean | null>(() =>
    getCachedEmailServiceStatus(),
  )

  useEffect(() => {
    let active = true
    void consultarStatusServicoEmail().then((configured) => {
      if (active) setEmailServiceConfigured(configured)
    })
    return () => {
      active = false
    }
  }, [psicologo?.id])
  const [expandedHistoryIds, setExpandedHistoryIds] = useState<Record<string, boolean>>({})

  const chartData = useMemo(() => {
    const filtered = [...sessoes]
      .filter((s) => {
        if (s.status === 'cancelada' || isAbsenceStatus(s.status)) return false
        if (isFutureSessionDay(s.data_hora)) return false
        return parseValidScale(s.humor_escala) !== null || parseValidScale(s.ansiedade_escala) !== null
      })
      .sort((a, b) => new Date(a.data_hora).getTime() - new Date(b.data_hora).getTime())

    const dayCounts = new Map<string, number>()
    for (const s of filtered) {
      const dayKey = formatShortDatePtBr(s.data_hora)
      dayCounts.set(dayKey, (dayCounts.get(dayKey) ?? 0) + 1)
    }

    return filtered.map((s, idx) => {
      const fullDate = formatShortDatePtBr(s.data_hora)
      const shortDate = fullDate.slice(0, 5)
      const timeStr = formatTimePtBr(s.data_hora)
      const hasSameDaySiblings = (dayCounts.get(fullDate) ?? 0) > 1
      return {
        pointKey: `${s.id}-${idx}`,
        xLabel: hasSameDaySiblings ? `${shortDate} ${timeStr}` : shortDate,
        dataCompleta: `${fullDate} às ${timeStr}`,
        humor: parseValidScale(s.humor_escala),
        ansiedade: parseValidScale(s.ansiedade_escala),
      }
    })
  }, [sessoes])

  const chartLabelByKey = useMemo(() => {
    const map = new Map<string, string>()
    for (const p of chartData) map.set(p.pointKey, p.xLabel)
    return map
  }, [chartData])

  function togglePrivateNote(id: string) {
    setRevealedPrivateIds((prev) => ({ ...prev, [id]: !prev[id] }))
  }

  return (
    <div className="space-y-6">
      {/* Gráfico de Evolução Emocional */}
      <Card>
        <CardHeader className="flex flex-col gap-3 border-b border-slate-100 pb-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle className="flex items-center gap-2 text-base sm:text-lg">
              <Activity className="h-5 w-5 text-blue-700" />
              Evolução Emocional ao Longo das Sessões
            </CardTitle>
            <CardDescription>
              Acompanhamento das escalas de Humor (1–10) e Ansiedade (1–10) registradas nas sessões
            </CardDescription>
          </div>
          <Button onClick={onNovaSessao} size="sm">
            <CalendarPlus className="h-4 w-4" />
            Nova Sessão
          </Button>
        </CardHeader>

        <CardContent className="pt-6">
          {privacyMode ? (
            <div className="flex h-48 flex-col items-center justify-center rounded-2xl border border-dashed border-slate-200 bg-slate-50/70 px-6 text-center select-none">
              <p className="text-sm font-semibold text-slate-700">
                Gráfico de evolução emocional oculto no Modo Privacidade
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Desligue o Modo Privacidade (Ctrl + Shift + P) para visualizar o gráfico clínico.
              </p>
            </div>
          ) : chartData.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-200 bg-slate-50/70 px-6 py-10 text-center">
              <Activity className="h-9 w-9 text-blue-300" />
              <p className="mt-3 text-sm font-semibold text-slate-700">
                Nenhuma evolução emocional registrada ainda
              </p>
              <p className="mt-1 max-w-md text-xs text-slate-500">
                Ao registrar uma sessão e preencher as escalas de Humor ou Ansiedade, o gráfico de
                evolução será exibido automaticamente aqui.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={chartData} margin={{ top: 12, right: 24, left: -8, bottom: 8 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} />
                    <XAxis
                      dataKey="pointKey"
                      tickFormatter={(val: string) => chartLabelByKey.get(val) ?? val}
                      axisLine={{ stroke: gridStroke }}
                      tickLine={false}
                      minTickGap={28}
                      interval="preserveStartEnd"
                      padding={{ left: 24, right: 24 }}
                      tick={{ fill: axisTickFill, fontSize: 12 }}
                    />
                    <YAxis
                      domain={[1, 10]}
                      ticks={[1, 2, 4, 6, 8, 10]}
                      axisLine={{ stroke: gridStroke }}
                      tickLine={false}
                      tick={{ fill: axisTickFill, fontSize: 12 }}
                    />
                    <Tooltip
                      contentStyle={{
                        borderRadius: '12px',
                        border: `1px solid ${isDark ? '#334155' : palette.softRing}`,
                        backgroundColor: isDark ? '#0f172a' : '#ffffff',
                        color: isDark ? '#f1f5f9' : '#0f172a',
                        boxShadow: '0 8px 24px -8px rgba(15, 23, 42, 0.2)',
                        fontSize: '13px',
                      }}
                      labelFormatter={(_, payload) =>
                        payload?.[0]?.payload?.dataCompleta
                          ? `Sessão em ${payload[0].payload.dataCompleta}`
                          : ''
                      }
                    />
                    <Legend
                      verticalAlign="top"
                      height={32}
                      iconType="line"
                      wrapperStyle={{ fontSize: '12px', fontWeight: 600 }}
                    />
                    <Line
                      type="linear"
                      dataKey="humor"
                      name="Humor (1–10)"
                      stroke={chartAccent}
                      strokeWidth={3}
                      connectNulls
                      isAnimationActive={false}
                      dot={{ r: 5, fill: chartAccent, stroke: isDark ? '#0f172a' : '#FFFFFF', strokeWidth: 2 }}
                      activeDot={{ r: 7, fill: chartAccent, stroke: palette.softBorder, strokeWidth: 3 }}
                    />
                    <Line
                      type="linear"
                      dataKey="ansiedade"
                      name="Ansiedade (1–10)"
                      stroke="#D97706"
                      strokeWidth={2.75}
                      connectNulls
                      isAnimationActive={false}
                      dot={{ r: 5, fill: '#D97706', stroke: '#FFFFFF', strokeWidth: 2 }}
                      activeDot={{ r: 7, fill: '#D97706', stroke: '#FDE68A', strokeWidth: 3 }}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
              {chartData.length === 1 && (
                <p className="text-center text-xs text-slate-500">
                  Apenas 1 sessão com indicadores registrada até agora. A linha de evolução será
                  conectada automaticamente a partir da 2ª sessão.
                </p>
              )}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Linha do Tempo de Sessões e Prontuário */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="font-display text-base font-bold text-slate-900">
            Histórico de Sessões e Prontuário ({sessoes.length})
          </h3>
        </div>

        {sessoes.length === 0 ? (
          <Card className="border-dashed border-blue-200">
            <CardContent className="flex flex-col items-center justify-center py-12 text-center">
              <FileCheck2 className="h-10 w-10 text-blue-300" />
              <p className="mt-3 text-sm font-semibold text-slate-800">
                Nenhuma sessão registrada ainda
              </p>
              <p className="mt-1 max-w-sm text-xs text-slate-500">
                Clique em &ldquo;Nova Sessão&rdquo; para agendar ou registrar a primeira evolução no
                prontuário deste paciente.
              </p>
              <Button size="sm" className="mt-4" onClick={onNovaSessao}>
                <CalendarPlus className="h-4 w-4" />
                Registrar Primeira Sessão
              </Button>
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-4">
            {sessoes.map((sessao) => {
              const info = statusMeta[sessao.status]
              const privateOpen = Boolean(revealedPrivateIds[sessao.id])
              const effectivePayStatus = getEffectivePaymentStatus(sessao)
              const awaitingPostRegister = isPastSessionAwaitingRegistration(sessao)
              const allowConfirmLink = isSessionConfirmationLinkAllowed(sessao)
              const canWhatsRemind = !privacyMode && allowConfirmLink
              const reminderBadge = getSessionReminderBadgeInfo({
                sessao,
                paciente,
                psicologo,
                emailServiceConfigured,
              })
              const clinicAddr = resolveSessionClinicAddress(sessao, consultorioEnderecos)
              const sessaoWhatsUrl = canWhatsRemind
                ? buildWhatsAppUrl(
                    paciente.whatsapp || paciente.telefone,
                    formatWhatsAppReminderMessage({
                      template: psicologo?.mensagem_whatsapp_padrao,
                      patientName: paciente.nome,
                      dataHoraIso: sessao.data_hora,
                      confirmUrl: buildSessionConfirmUrl(sessao.confirmacao_token),
                      localNome: clinicAddr?.localNome,
                      localEndereco: clinicAddr?.localEndereco,
                    }),
                  )
                : null

              return (
                <Card key={sessao.id} className="overflow-hidden transition-shadow hover:shadow-sm">
                  <CardContent className="p-5 sm:p-6 space-y-4">
                    {/* Cabeçalho da sessão */}
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between border-b border-slate-100 pb-4">
                      <div className="space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-display text-base font-bold text-slate-900">
                            {formatShortDatePtBr(sessao.data_hora)} às{' '}
                            {formatTimePtBr(sessao.data_hora)}
                          </span>
                          {awaitingPostRegister ? (
                            <Badge tone="amber">Aguardando registro</Badge>
                          ) : (
                            <Badge tone={info.tone}>{info.label}</Badge>
                          )}
                          {sessao.confirmacao_paciente_status === 'confirmada' && (
                            <Badge tone="emerald">
                              <CheckCircle2 className="h-3 w-3" />
                              Presença confirmada
                            </Badge>
                          )}
                          {sessao.confirmacao_paciente_status === 'remarcacao_solicitada' &&
                            sessao.status !== 'aguardando_confirmacao' && (
                            <Badge tone="rose">
                              <CalendarClock className="h-3 w-3" />
                              Paciente pediu remarcação
                            </Badge>
                          )}
                          <span className="inline-flex items-center gap-1 text-xs text-slate-500">
                            <Clock className="h-3.5 w-3.5" />
                            {sessao.duracao_minutos} min
                          </span>
                          <span className="inline-flex items-center gap-1 text-xs text-slate-500">
                            {sessao.modalidade === 'online' ? (
                              <>
                                <Video className="h-3.5 w-3.5 text-blue-600" />
                                Online
                              </>
                            ) : (
                              <>
                                <MapPin className="h-3.5 w-3.5" />
                                {clinicAddr ? `Presencial (${clinicAddr.localNome})` : 'Presencial'}
                              </>
                            )}
                          </span>
                          {reminderBadge && (
                            <Badge tone={reminderBadge.tone} title={reminderBadge.tooltip}>
                              <Mail className="h-3 w-3" />
                              {reminderBadge.fullLabel}
                            </Badge>
                          )}
                          {sessao.ultima_cobranca_em && (
                            <Badge tone="amber">
                              Cobrança enviada em {formatShortDayMonthBr(sessao.ultima_cobranca_em)}
                            </Badge>
                          )}
                        </div>

                        {/* Escalas e emoções — nunca mostradas antes do dia da consulta nem em falta/cancelada */}
                        {(() => {
                          if (
                            privacyMode ||
                            isFutureSessionDay(sessao.data_hora) ||
                            sessao.status === 'cancelada' ||
                            isAbsenceStatus(sessao.status)
                          ) {
                            return null
                          }
                          const humorVal = parseValidScale(sessao.humor_escala)
                          const ansiedadeVal = parseValidScale(sessao.ansiedade_escala)
                          const hasEmocoes = Boolean(sessao.emocoes && sessao.emocoes.length > 0)
                          if (humorVal === null && ansiedadeVal === null && !hasEmocoes) {
                            return null
                          }
                          return (
                            <div className="flex flex-wrap items-center gap-1.5">
                              {humorVal !== null && (
                                <Badge tone="blue">Humor: {humorVal}/10</Badge>
                              )}
                              {ansiedadeVal !== null && (
                                <Badge tone="amber">Ansiedade: {ansiedadeVal}/10</Badge>
                              )}
                              {sessao.emocoes?.map((emo) => (
                                <span
                                  key={emo}
                                  className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-medium text-slate-600"
                                >
                                  {emo}
                                </span>
                              ))}
                            </div>
                          )
                        })()}
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        {!isSessaoCobravel(sessao) && sessao.status_pagamento !== 'pago' ? (
                          <Badge tone="slate">
                            {isAbsenceStatus(sessao.status)
                              ? 'Falta não cobrada'
                              : 'Não entra no Financeiro'}
                          </Badge>
                        ) : (
                          <>
                            {isAbsenceStatus(sessao.status) && sessao.cobrar_falta && (
                              <Badge tone="amber">Falta cobrada</Badge>
                            )}
                            {sessao.valor !== null && (
                              <Badge
                                tone={
                                  effectivePayStatus === 'pago'
                                    ? 'emerald'
                                    : effectivePayStatus === 'parcial'
                                      ? 'blue'
                                      : effectivePayStatus === 'pendente'
                                        ? 'amber'
                                        : 'slate'
                                }
                                className={cn(privacyMode && 'select-none')}
                              >
                                {maskCurrency(privacyMode, Number(sessao.valor))} •{' '}
                                {effectivePayStatus === 'pago'
                                  ? 'Pago'
                                  : effectivePayStatus === 'parcial'
                                    ? `Parcial (rec. ${maskCurrency(
                                        privacyMode,
                                        getSessionReceivedAmount(sessao),
                                      )} / resta ${maskCurrency(
                                        privacyMode,
                                        getSessionPendingAmount(sessao),
                                      )})`
                                    : effectivePayStatus === 'pendente'
                                      ? 'Pendente'
                                      : effectivePayStatus === 'pacote'
                                        ? 'Pacote'
                                        : 'Isento'}
                              </Badge>
                            )}
                          </>
                        )}

                        {allowConfirmLink && (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={async () => {
                              const res = await copySessionConfirmationLink(sessao)
                              if (res.ok) {
                                setCopiedConfirmSessaoId(sessao.id)
                                window.setTimeout(
                                  () =>
                                    setCopiedConfirmSessaoId((cur) =>
                                      cur === sessao.id ? null : cur,
                                    ),
                                  2400,
                                )
                              }
                            }}
                            title="Copiar link único de confirmação de presença"
                            className="border-blue-200 text-blue-700 hover:bg-blue-50"
                          >
                            {copiedConfirmSessaoId === sessao.id ? (
                              <>
                                <Check className="h-3.5 w-3.5 text-emerald-600" />
                                Link copiado!
                              </>
                            ) : (
                              <>
                                <Link2 className="h-3.5 w-3.5" />
                                Copiar link de confirmação
                              </>
                            )}
                          </Button>
                        )}

                        {sessaoWhatsUrl ? (
                          <a
                            href={sessaoWhatsUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 transition-colors"
                          >
                            <WhatsAppLogo variant="color" className="h-3.5 w-3.5" />
                            Lembrar no WhatsApp
                          </a>
                        ) : (
                          canWhatsRemind && (
                            <span className="inline-flex flex-wrap items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] text-slate-600">
                              Falta cadastrar WhatsApp para lembrar por lá.{' '}
                              <a
                                href={`/pacientes/${paciente.id}?tab=dados`}
                                className="font-semibold text-blue-700 hover:underline"
                              >
                                Cadastrar WhatsApp
                              </a>
                            </span>
                          )
                        )}

                        {shouldCountSessionAsPending(sessao) && (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => onMarcarPago(sessao)}
                            className="border-emerald-200 text-emerald-700 hover:bg-emerald-50"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            {effectivePayStatus === 'parcial' ? 'Completar' : 'Pago'}
                          </Button>
                        )}

                        {canEmitirDeclaracaoSessao(sessao) && (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() =>
                              printDeclaracaoComparecimento({
                                psicologo,
                                paciente,
                                sessao,
                                dataSessaoIso: sessao.data_hora,
                                horarioInicio: formatTimePtBr(sessao.data_hora),
                                privacyMode,
                              })
                            }
                            title="Imprimir Declaração de Comparecimento"
                          >
                            <FileText className="h-3.5 w-3.5" />
                            Declaração
                          </Button>
                        )}

                        {canEmitirReciboSessao(sessao) && (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() =>
                              void emitirReciboSessaoComRegistro({
                                psicologo,
                                paciente,
                                sessao,
                                privacyMode,
                              })
                            }
                            title="Imprimir Comprovante de Pagamento para o paciente (diferente do recibo oficial Receita Saúde)"
                          >
                            <Receipt className="h-3.5 w-3.5" />
                            Comprovante
                          </Button>
                        )}

                        <Button size="sm" variant="secondary" onClick={() => onEditarSessao(sessao)}>
                          <Edit3 className="h-3.5 w-3.5" />
                          {!isFutureSessionDay(sessao.data_hora) &&
                          sessao.status !== 'cancelada' &&
                          !isAbsenceStatus(sessao.status)
                            ? 'Registro / Editar'
                            : 'Editar'}
                        </Button>
                      </div>
                    </div>

                    {/* Temas */}
                    {sessao.temas_abordados && (
                      <div>
                        <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">
                          Temas abordados
                        </p>
                        <p
                          className={cn(
                            'mt-1 text-sm text-slate-800',
                            privacyMode && 'text-slate-400 italic select-none',
                          )}
                        >
                          {maskClinicalText(privacyMode, sessao.temas_abordados, 'Temas ocultos')}
                        </p>
                      </div>
                    )}

                    {/* Evolução Oficial CFP */}
                    {sessao.evolucao_prontuario && (
                      <div className="rounded-2xl border border-slate-200/80 bg-slate-50/60 p-4 space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-blue-800">
                            <FileCheck2 className="h-3.5 w-3.5" />
                            <span>Evolução de Prontuário (Oficial CFP)</span>
                            {sessao.evolucao_editada_em && (
                              <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-800 ring-1 ring-amber-200">
                                editado em {formatShortDatePtBr(sessao.evolucao_editada_em)} às{' '}
                                {formatTimePtBr(sessao.evolucao_editada_em)}
                              </span>
                            )}
                          </div>
                          {!privacyMode &&
                            Array.isArray(sessao.evolucao_historico) &&
                            sessao.evolucao_historico.length > 0 && (
                              <button
                                type="button"
                                onClick={() =>
                                  setExpandedHistoryIds((prev) => ({
                                    ...prev,
                                    [sessao.id]: !prev[sessao.id],
                                  }))
                                }
                                className="inline-flex items-center gap-1 rounded-lg bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50 cursor-pointer"
                              >
                                <History className="h-3 w-3" />
                                {expandedHistoryIds[sessao.id]
                                  ? 'Ocultar histórico'
                                  : `Histórico (${sessao.evolucao_historico.length})`}
                              </button>
                            )}
                        </div>
                        <p
                          className={cn(
                            'whitespace-pre-wrap text-sm leading-relaxed text-slate-700',
                            privacyMode && 'text-slate-400 italic select-none',
                          )}
                        >
                          {maskClinicalText(
                            privacyMode,
                            sessao.evolucao_prontuario,
                            'Registro clínico oculto (Modo Privacidade ativo)',
                          )}
                        </p>
                        {!privacyMode &&
                          expandedHistoryIds[sessao.id] &&
                          Array.isArray(sessao.evolucao_historico) &&
                          sessao.evolucao_historico.length > 0 && (
                            <div className="mt-2 space-y-2 border-t border-slate-200 pt-2.5">
                              <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                                Versões anteriores preservadas
                              </p>
                              {[...sessao.evolucao_historico].reverse().map((h, hIdx) => (
                                <div
                                  key={`${sessao.id}-hist-${hIdx}`}
                                  className="rounded-xl border border-slate-200 bg-white p-3 text-xs text-slate-600"
                                >
                                  <p className="font-semibold text-slate-500 mb-1">
                                    Substituída em {formatShortDatePtBr(h.editado_em)} às{' '}
                                    {formatTimePtBr(h.editado_em)}
                                  </p>
                                  <p className="whitespace-pre-wrap leading-relaxed">{h.texto}</p>
                                </div>
                              ))}
                            </div>
                          )}
                      </div>
                    )}

                    {/* Anotações Privadas (colapsadas por padrão para privacidade de tela) */}
                    {sessao.anotacoes_privadas && (
                      <div className="rounded-2xl border border-blue-200/80 bg-blue-50/40 p-4">
                        <div className="flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-950">
                            <Lock className="h-3.5 w-3.5 text-blue-700" />
                            Anotações Privadas Sigilosas
                          </span>
                          {!privacyMode && (
                            <button
                              type="button"
                              onClick={() => togglePrivateNote(sessao.id)}
                              className="inline-flex items-center gap-1 rounded-lg bg-white px-2.5 py-1 text-xs font-medium text-blue-800 ring-1 ring-blue-200 hover:bg-blue-50 cursor-pointer"
                            >
                              {privateOpen ? (
                                <>
                                  <EyeOff className="h-3.5 w-3.5" />
                                  Ocultar
                                </>
                              ) : (
                                <>
                                  <Eye className="h-3.5 w-3.5" />
                                  Revelar anotação
                                </>
                              )}
                            </button>
                          )}
                        </div>
                        {!privacyMode && privateOpen && (
                          <p className="mt-2.5 whitespace-pre-wrap text-sm leading-relaxed text-blue-950/90">
                            {sessao.anotacoes_privadas}
                          </p>
                        )}
                      </div>
                    )}

                    {/* Plano de ação para casa */}
                    {sessao.plano_acao_casa && (
                      <div className="rounded-xl border border-emerald-100 bg-emerald-50/40 px-4 py-3 text-sm text-emerald-950">
                        <span className="font-semibold">Plano de ação / Casa: </span>
                        <span className={cn(privacyMode && 'text-slate-400 italic select-none')}>
                          {maskClinicalText(
                            privacyMode,
                            sessao.plano_acao_casa,
                            'Plano oculto (Modo Privacidade)',
                          )}
                        </span>
                      </div>
                    )}
                  </CardContent>
                </Card>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}
