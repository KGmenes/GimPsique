import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { Link, useParams } from 'react-router-dom'
import {
  Calendar,
  CalendarCheck2,
  CheckCircle2,
  Clock,
  Loader2,
  MapPin,
  ShieldCheck,
  User,
  Video,
} from 'lucide-react'
import { GimPsiqueLogo } from '@/components/brand/GimPsiqueLogo'
import { WhatsAppLogo } from '@/components/brand/SocialIcons'
import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Input, Label } from '@/components/ui/input'
import { getSupportWhatsAppUrl } from '@/config/siteConfig'
import { getAccentPalette } from '@/lib/personalizacao'
import { cn, getInitials } from '@/lib/utils'

interface PublicClinicAddress {
  id: string
  nome_local: string
  endereco_completo: string
  is_principal: boolean
}

interface PublicProfissionalInfo {
  slug: string
  nome: string
  clinica_nome: string | null
  crp: string | null
  abordagem: string | null
  cidade_uf: string | null
  logo_url: string | null
  logo_formato: 'quadrado' | 'redondo'
  foto_url: string | null
  cor_principal: string | null
  duracao_sessao_padrao: number
  modalidade_sessao_padrao: 'online' | 'presencial'
  dias_atendimento: number[]
  horario_atendimento_inicio: string
  horario_atendimento_fim: string
  whatsapp_contato: string | null
  enderecos?: PublicClinicAddress[]
}

interface PublicSlot {
  hora: string
  livre: boolean
}

interface PublicDayAvailability {
  data: string // YYYY-MM-DD
  dia_semana: number // 0..6
  horarios: PublicSlot[]
}

interface PublicAvailabilityResponse {
  ok: true
  limite_dias: number
  profissional: PublicProfissionalInfo
  dias: PublicDayAvailability[]
}

interface ConfirmedBookingSummary {
  data: string
  hora: string
  duracao_minutos: number
  modalidade: 'online' | 'presencial'
  nomePaciente: string
  localNome?: string | null
  localEndereco?: string | null
}

const WEEKDAY_SHORT = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb']
const WEEKDAY_FULL = [
  'Domingo',
  'Segunda-feira',
  'Terça-feira',
  'Quarta-feira',
  'Quinta-feira',
  'Sexta-feira',
  'Sábado',
]
const MONTH_SHORT = [
  'jan',
  'fev',
  'mar',
  'abr',
  'mai',
  'jun',
  'jul',
  'ago',
  'set',
  'out',
  'nov',
  'dez',
]
const MONTH_FULL = [
  'Janeiro',
  'Fevereiro',
  'Março',
  'Abril',
  'Maio',
  'Junho',
  'Julho',
  'Agosto',
  'Setembro',
  'Outubro',
  'Novembro',
  'Dezembro',
]

function formatPhoneBrInput(value: string): string {
  const digits = value.replace(/\D/g, '').slice(0, 11)
  if (digits.length <= 2) return digits
  if (digits.length <= 6) return `(${digits.slice(0, 2)}) ${digits.slice(2)}`
  if (digits.length <= 10) {
    return `(${digits.slice(0, 2)}) ${digits.slice(2, 6)}-${digits.slice(6)}`
  }
  return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7)}`
}

function formatYmdBr(ymd: string): string {
  const parts = ymd.split('-')
  if (parts.length !== 3) return ymd
  return `${parts[2]}/${parts[1]}/${parts[0]}`
}

function formatYmdHuman(ymd: string, weekday: number): string {
  const parts = ymd.split('-')
  if (parts.length !== 3) return ymd
  const dayNum = Number(parts[2])
  const monthIdx = Math.max(0, Math.min(11, Number(parts[1]) - 1))
  return `${WEEKDAY_FULL[weekday] ?? ''}, ${dayNum} de ${MONTH_FULL[monthIdx]}`
}

function formatMonthKeyLabel(ym: string): string {
  const parts = ym.split('-')
  if (parts.length !== 2) return ym
  const monthIdx = Math.max(0, Math.min(11, Number(parts[1]) - 1))
  return `${MONTH_FULL[monthIdx]} ${parts[0]}`
}

export function AgendamentoPublicoPage() {
  const { slug } = useParams<{ slug: string }>()

  const [loading, setLoading] = useState(true)
  const [notFoundError, setNotFoundError] = useState<string | null>(null)
  const [profissional, setProfissional] = useState<PublicProfissionalInfo | null>(null)
  const [dias, setDias] = useState<PublicDayAvailability[]>([])
  const [limiteDias, setLimiteDias] = useState(60)

  const [selectedMonth, setSelectedMonth] = useState<string>('')
  const [selectedDate, setSelectedDate] = useState<string>('')
  const [selectedHora, setSelectedHora] = useState<string>('')
  const [selectedEnderecoId, setSelectedEnderecoId] = useState<string>('')

  const [nomePaciente, setNomePaciente] = useState('')
  const [telefonePaciente, setTelefonePaciente] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [confirmed, setConfirmed] = useState<ConfirmedBookingSummary | null>(null)
  const [scrolledDown, setScrolledDown] = useState(false)

  const formCardRef = useRef<HTMLDivElement | null>(null)

  const loadAvailability = useCallback(
    async (preserveSelection = false) => {
      if (!slug) {
        setNotFoundError('Link de agendamento inválido.')
        setLoading(false)
        return
      }
      if (!preserveSelection) {
        setLoading(true)
        setNotFoundError(null)
      }
      try {
        const res = await fetch(
          `/api/agendamento-publico?slug=${encodeURIComponent(slug.trim().toLowerCase())}`,
          { method: 'GET', headers: { Accept: 'application/json' } },
        )
        const data = (await res.json().catch(() => null)) as
          | PublicAvailabilityResponse
          | { error?: string }
          | null

        if (!res.ok || !data || !('ok' in data)) {
          const msg =
            data && 'error' in data && typeof data.error === 'string'
              ? data.error
              : 'Página de agendamento não encontrada ou desativada.'
          setNotFoundError(msg)
          setProfissional(null)
          setDias([])
          return
        }

        setProfissional(data.profissional)
        setDias(data.dias ?? [])
        setLimiteDias(data.limite_dias ?? 60)

        const endList = data.profissional.enderecos ?? []
        const defaultEndId =
          endList.find((e) => e.is_principal)?.id ?? endList[0]?.id ?? ''
        setSelectedEnderecoId((prev) =>
          prev && endList.some((e) => e.id === prev) ? prev : defaultEndId,
        )

        const firstDayWithFreeSlot =
          data.dias.find((d) => d.horarios.some((h) => h.livre)) ?? data.dias[0] ?? null

        if (!preserveSelection) {
          if (firstDayWithFreeSlot) {
            setSelectedMonth(firstDayWithFreeSlot.data.slice(0, 7))
            setSelectedDate(firstDayWithFreeSlot.data)
          } else {
            setSelectedMonth('')
            setSelectedDate('')
          }
          setSelectedHora('')
        } else {
          // Se o horário selecionado deixou de estar livre, limpa a seleção
          setSelectedHora((prevHora) => {
            if (!prevHora) return ''
            const curDay = data.dias.find((d) => d.data === selectedDate)
            const stillFree = curDay?.horarios.some((h) => h.hora === prevHora && h.livre)
            return stillFree ? prevHora : ''
          })
        }
      } catch {
        setNotFoundError(
          'Não foi possível carregar os horários disponíveis agora. Verifique sua conexão e tente novamente.',
        )
      } finally {
        setLoading(false)
      }
    },
    [slug, selectedDate],
  )

  useEffect(() => {
    void loadAvailability(false)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slug])

  useEffect(() => {
    function onScroll() {
      setScrolledDown(window.scrollY > 80)
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  const palette = useMemo(
    () => getAccentPalette(profissional?.cor_principal),
    [profissional?.cor_principal],
  )

  const availableMonths = useMemo(() => {
    const seen = new Set<string>()
    const result: string[] = []
    for (const d of dias) {
      const ym = d.data.slice(0, 7)
      if (!seen.has(ym)) {
        seen.add(ym)
        result.push(ym)
      }
    }
    return result
  }, [dias])

  const daysInSelectedMonth = useMemo(() => {
    if (!selectedMonth) return dias
    return dias.filter((d) => d.data.startsWith(selectedMonth))
  }, [dias, selectedMonth])

  const activeDay = useMemo(
    () => dias.find((d) => d.data === selectedDate) ?? daysInSelectedMonth[0] ?? null,
    [dias, selectedDate, daysInSelectedMonth],
  )

  const totalFreeSlots = useMemo(
    () =>
      dias.reduce((sum, d) => sum + d.horarios.filter((h) => h.livre).length, 0),
    [dias],
  )

  const displayName =
    (profissional?.clinica_nome ?? '').trim() || profissional?.nome || 'Consultório'
  const showProfSubtitle =
    Boolean((profissional?.clinica_nome ?? '').trim()) &&
    profissional?.clinica_nome?.trim().toLowerCase() !== profissional?.nome?.trim().toLowerCase()

  const whatsappHref = useMemo(() => {
    if (profissional?.whatsapp_contato) {
      const msg = confirmed
        ? `Olá ${profissional.nome}! Acabei de solicitar um agendamento online para ${formatYmdBr(confirmed.data)} às ${confirmed.hora} (${confirmed.nomePaciente}).`
        : `Olá ${profissional.nome}! Gostaria de tirar uma dúvida sobre o agendamento de sessão.`
      return `https://wa.me/55${profissional.whatsapp_contato}?text=${encodeURIComponent(msg)}`
    }
    return getSupportWhatsAppUrl('Olá! Preciso de ajuda com o agendamento online no GimPsique.')
  }, [profissional, confirmed])

  function handleSelectDay(day: PublicDayAvailability) {
    setSelectedDate(day.data)
    setSelectedHora('')
    setSubmitError(null)
  }

  function handleSelectHora(hora: string) {
    setSelectedHora(hora)
    setSubmitError(null)
    window.setTimeout(() => {
      formCardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
    }, 60)
  }

  async function handleConfirmBooking(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!profissional || !activeDay || !selectedHora || submitting) return

    setSubmitError(null)
    const trimmedName = nomePaciente.trim()
    const digits = telefonePaciente.replace(/\D/g, '')

    if (trimmedName.length < 3) {
      setSubmitError('Informe seu nome completo (pelo menos 3 letras).')
      return
    }
    if (digits.length !== 10 && digits.length !== 11) {
      setSubmitError('Informe um telefone/WhatsApp válido com DDD (ex.: (11) 99999-9999).')
      return
    }

    setSubmitting(true)
    try {
      const res = await fetch('/api/agendamento-publico', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          slug: profissional.slug,
          data: activeDay.data,
          hora: selectedHora,
          nome: trimmedName,
          telefone: telefonePaciente,
          consultorio_endereco_id:
            profissional.modalidade_sessao_padrao === 'presencial' && selectedEnderecoId
              ? selectedEnderecoId
              : undefined,
        }),
      })
      const data = (await res.json().catch(() => null)) as {
        ok?: boolean
        code?: string
        error?: string
        agendamento?: {
          data: string
          hora: string
          duracao_minutos: number
          modalidade: 'online' | 'presencial'
          local_nome?: string | null
          local_endereco?: string | null
        }
      } | null

      if (!res.ok || !data?.ok || !data.agendamento) {
        if (res.status === 409 || data?.code === 'SLOT_ALREADY_TAKEN') {
          // Atualiza imediatamente os horários livres para refletir a indisponibilidade
          void loadAvailability(true)
        }
        setSubmitError(
          data?.error || 'Não foi possível concluir o agendamento agora. Tente novamente.',
        )
        return
      }

      // Retira imediatamente o horário da lista de livres em memória e recarrega do servidor
      const bookedData = data.agendamento.data
      const bookedHora = data.agendamento.hora
      setDias((prev) =>
        prev.map((d) =>
          d.data !== bookedData
            ? d
            : {
                ...d,
                horarios: d.horarios.map((h) =>
                  h.hora === bookedHora ? { ...h, livre: false } : h,
                ),
              },
        ),
      )

      setConfirmed({
        data: bookedData,
        hora: bookedHora,
        duracao_minutos: data.agendamento.duracao_minutos,
        modalidade: data.agendamento.modalidade,
        nomePaciente: trimmedName,
        localNome: data.agendamento.local_nome ?? null,
        localEndereco: data.agendamento.local_endereco ?? null,
      })
      setSelectedHora('')
      setNomePaciente('')
      setTelefonePaciente('')
      void loadAvailability(true)
    } catch {
      setSubmitError('Falha de conexão. Verifique sua internet e tente novamente.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="min-h-screen flex flex-col bg-gradient-to-b from-slate-50 via-white to-blue-50/40 text-slate-900">
      {/* Cabeçalho fixo com a logo completa do GimPsique */}
      <header className="sticky top-0 z-20 border-b border-slate-200/80 bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-4xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <Link to="/" className="shrink-0" aria-label="GimPsique — Página inicial">
            <GimPsiqueLogo size="sm" showSubtitle />
          </Link>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-[11px] sm:text-xs font-semibold text-slate-600">
            <CalendarCheck2 className="h-3.5 w-3.5 text-blue-700" />
            Agendamento online
          </span>
        </div>
      </header>

      <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-6 pb-28 sm:px-6 sm:py-8 sm:pb-20 space-y-6">
        {loading ? (
          <Card className="border-slate-200/80">
            <CardContent className="flex flex-col items-center justify-center gap-3 py-16 text-center">
              <Loader2 className="h-7 w-7 animate-spin text-blue-700" />
              <p className="text-sm font-medium text-slate-600">
                Carregando horários disponíveis...
              </p>
            </CardContent>
          </Card>
        ) : notFoundError || !profissional ? (
          <Card className="border-slate-200/80">
            <CardContent className="flex flex-col items-center justify-center gap-4 py-14 px-6 text-center">
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100 text-slate-500">
                <Calendar className="h-7 w-7" />
              </div>
              <div className="space-y-1.5 max-w-md">
                <h1 className="font-display text-xl font-bold text-slate-900">
                  Página de agendamento indisponível
                </h1>
                <p className="text-sm text-slate-600 leading-relaxed">
                  {notFoundError ??
                    'Este link de agendamento não foi encontrado ou está temporariamente desativado pelo profissional.'}
                </p>
              </div>
              <Link to="/">
                <Button variant="outline">Conhecer o GimPsique</Button>
              </Link>
            </CardContent>
          </Card>
        ) : (
          <>
            {/* Cartão do Profissional / Consultório com identidade personalizada */}
            <Card className="overflow-hidden border-slate-200/80 shadow-xs">
              <div
                className="h-2 w-full"
                style={{
                  background: `linear-gradient(90deg, ${palette.primaryDark}, ${palette.primary}, ${palette.primaryLight})`,
                }}
              />
              <CardContent className="p-5 sm:p-6">
                <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex items-center gap-4 min-w-0">
                    {profissional.logo_url ? (
                      <img
                        src={profissional.logo_url}
                        alt={displayName}
                        className={cn(
                          'h-16 w-16 shrink-0 object-cover border border-slate-200 bg-white shadow-xs',
                          profissional.logo_formato === 'redondo'
                            ? 'rounded-full'
                            : 'rounded-2xl',
                        )}
                      />
                    ) : profissional.foto_url ? (
                      <img
                        src={profissional.foto_url}
                        alt={profissional.nome}
                        className="h-16 w-16 shrink-0 rounded-full object-cover border border-slate-200 bg-white shadow-xs"
                      />
                    ) : (
                      <div
                        className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl text-lg font-bold text-white shadow-xs"
                        style={{ backgroundColor: palette.primary }}
                      >
                        {getInitials(displayName)}
                      </div>
                    )}

                    <div className="min-w-0 space-y-1">
                      <h1 className="font-display text-xl sm:text-2xl font-bold text-slate-900 leading-tight">
                        {displayName}
                      </h1>
                      {showProfSubtitle && (
                        <p className="text-sm font-medium text-slate-700">{profissional.nome}</p>
                      )}
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600">
                        {profissional.crp && (
                          <span className="font-semibold text-slate-700">
                            CRP {profissional.crp}
                          </span>
                        )}
                        {profissional.abordagem && <span>• {profissional.abordagem}</span>}
                        {profissional.cidade_uf && (
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="h-3.5 w-3.5 text-slate-400" />
                            {profissional.cidade_uf}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <span
                      className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold"
                      style={{
                        backgroundColor: palette.softBg,
                        color: palette.primaryDark,
                        border: `1px solid ${palette.softBorder}`,
                      }}
                    >
                      <Clock className="h-3.5 w-3.5" />
                      {profissional.duracao_sessao_padrao} min
                    </span>
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700">
                      {profissional.modalidade_sessao_padrao === 'online' ? (
                        <>
                          <Video className="h-3.5 w-3.5 text-slate-500" />
                          Online
                        </>
                      ) : (
                        <>
                          <MapPin className="h-3.5 w-3.5 text-slate-500" />
                          Presencial
                        </>
                      )}
                    </span>
                  </div>
                </div>

                {profissional.modalidade_sessao_padrao === 'presencial' &&
                  profissional.enderecos &&
                  profissional.enderecos.length > 0 && (
                    <div className="mt-4 rounded-xl border border-slate-200/80 bg-slate-50/75 px-3.5 py-2.5 text-xs text-slate-700">
                      <div className="flex items-start gap-2">
                        <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-500" />
                        <div className="min-w-0">
                          {profissional.enderecos.length === 1 ? (
                            <>
                              <span className="font-semibold text-slate-900">
                                {profissional.enderecos[0].nome_local}
                              </span>
                              <span className="text-slate-600">
                                {' '}
                                — {profissional.enderecos[0].endereco_completo}
                              </span>
                            </>
                          ) : (
                            <span>
                              <strong className="text-slate-900">
                                {profissional.enderecos.length} endereços de atendimento
                              </strong>{' '}
                              — você poderá escolher o local na confirmação do horário.
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  )}
              </CardContent>
            </Card>

            {/* Tela de Confirmação após agendar */}
            {confirmed ? (
              <Card className="border-emerald-200 bg-emerald-50/40 shadow-xs">
                <CardContent className="p-6 sm:p-8 text-center space-y-5">
                  <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
                    <CheckCircle2 className="h-8 w-8" />
                  </div>
                  <div className="space-y-2 max-w-lg mx-auto">
                    <h2 className="font-display text-xl sm:text-2xl font-bold text-slate-900">
                      Solicitação de agendamento enviada!
                    </h2>
                    <p className="text-sm text-slate-600 leading-relaxed">
                      Seu horário foi reservado provisoriamente e enviado para{' '}
                      <strong>{profissional.nome}</strong>. O status atual é{' '}
                      <strong>Aguardando confirmação</strong> — em breve você receberá o retorno
                      pelo WhatsApp informado.
                    </p>
                  </div>

                  <div className="mx-auto max-w-md rounded-2xl border border-emerald-200/90 bg-white p-4 text-left space-y-2 text-sm">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-slate-500">Data</span>
                      <span className="font-semibold text-slate-900">
                        {formatYmdBr(confirmed.data)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-slate-500">Horário</span>
                      <span className="font-semibold text-slate-900">
                        {confirmed.hora} ({confirmed.duracao_minutos} min)
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-slate-500">Modalidade</span>
                      <span className="font-semibold text-slate-900">
                        {confirmed.modalidade === 'online' ? 'Online' : 'Presencial'}
                      </span>
                    </div>
                    {confirmed.modalidade === 'presencial' &&
                      (confirmed.localNome || confirmed.localEndereco) && (
                        <div className="flex items-start justify-between gap-4 border-t border-slate-100 pt-2">
                          <span className="text-slate-500 shrink-0">Local</span>
                          <span className="text-right font-semibold text-slate-900">
                            {confirmed.localNome}
                            {confirmed.localEndereco && (
                              <span className="block text-xs font-normal text-slate-600">
                                {confirmed.localEndereco}
                              </span>
                            )}
                          </span>
                        </div>
                      )}
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-slate-500">Nome</span>
                      <span className="font-semibold text-slate-900">{confirmed.nomePaciente}</span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
                    {profissional.whatsapp_contato && (
                      <a
                        href={whatsappHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-2 rounded-xl bg-[#25D366] px-5 py-2.5 text-sm font-semibold text-white shadow-xs hover:bg-[#1ebe5d] transition-colors"
                      >
                        <WhatsAppLogo className="h-4 w-4" />
                        Avisar no WhatsApp
                      </a>
                    )}
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => setConfirmed(null)}
                    >
                      Ver outros horários
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ) : totalFreeSlots === 0 ? (
              <Card className="border-slate-200/80">
                <CardContent className="p-8 text-center space-y-3">
                  <Calendar className="mx-auto h-10 w-10 text-slate-400" />
                  <h2 className="font-display text-lg font-bold text-slate-900">
                    Sem horários livres nos próximos {limiteDias} dias
                  </h2>
                  <p className="text-sm text-slate-600 max-w-md mx-auto">
                    Todos os horários disponíveis no momento já estão preenchidos. Caso deseje
                    entrar na lista de espera, fale diretamente pelo WhatsApp.
                  </p>
                  {profissional.whatsapp_contato && (
                    <div className="pt-2">
                      <a
                        href={whatsappHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-2 rounded-xl bg-[#25D366] px-5 py-2.5 text-sm font-semibold text-white shadow-xs hover:bg-[#1ebe5d] transition-colors"
                      >
                        <WhatsAppLogo className="h-4 w-4" />
                        Falar no WhatsApp
                      </a>
                    </div>
                  )}
                </CardContent>
              </Card>
            ) : (
              <div className="space-y-6">
                {/* Passo 1: Escolha o dia */}
                <Card className="border-slate-200/80 shadow-xs">
                  <CardContent className="p-5 sm:p-6 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p
                          className="text-xs font-bold uppercase tracking-wide"
                          style={{ color: palette.primary }}
                        >
                          Passo 1 de 3
                        </p>
                        <h2 className="font-display text-lg font-bold text-slate-900">
                          Escolha um dia disponível
                        </h2>
                      </div>
                      <span className="text-xs text-slate-500">
                        Próximos {limiteDias} dias • Horário de Brasília
                      </span>
                    </div>

                    {availableMonths.length > 1 && (
                      <div className="flex flex-wrap gap-1.5">
                        {availableMonths.map((ym) => {
                          const active = (selectedMonth || availableMonths[0]) === ym
                          return (
                            <button
                              key={ym}
                              type="button"
                              onClick={() => {
                                setSelectedMonth(ym)
                                const firstInMonth =
                                  dias.find(
                                    (d) => d.data.startsWith(ym) && d.horarios.some((h) => h.livre),
                                  ) ?? dias.find((d) => d.data.startsWith(ym))
                                if (firstInMonth) {
                                  setSelectedDate(firstInMonth.data)
                                  setSelectedHora('')
                                }
                              }}
                              className={cn(
                                'rounded-full px-3.5 py-1.5 text-xs font-semibold transition-all cursor-pointer',
                                active
                                  ? 'text-white shadow-xs'
                                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200/80',
                              )}
                              style={active ? { backgroundColor: palette.primary } : undefined}
                            >
                              {formatMonthKeyLabel(ym)}
                            </button>
                          )
                        })}
                      </div>
                    )}

                    <div className="grid grid-cols-3 gap-2 sm:grid-cols-5 md:grid-cols-7">
                      {daysInSelectedMonth.map((day) => {
                        const freeCount = day.horarios.filter((h) => h.livre).length
                        const isSelected = activeDay?.data === day.data
                        const dayNum = day.data.slice(8, 10)
                        const monthIdx = Math.max(
                          0,
                          Math.min(11, Number(day.data.slice(5, 7)) - 1),
                        )

                        return (
                          <button
                            key={day.data}
                            type="button"
                            disabled={freeCount === 0}
                            onClick={() => handleSelectDay(day)}
                            className={cn(
                              'flex flex-col items-center justify-center rounded-2xl border px-2 py-2.5 text-center transition-all',
                              freeCount === 0
                                ? 'border-slate-100 bg-slate-50 text-slate-400 cursor-not-allowed opacity-60'
                                : isSelected
                                  ? 'text-white shadow-sm cursor-pointer'
                                  : 'border-slate-200 bg-white text-slate-800 hover:border-slate-300 hover:bg-slate-50 cursor-pointer',
                            )}
                            style={
                              isSelected && freeCount > 0
                                ? {
                                    backgroundColor: palette.primary,
                                    borderColor: palette.primary,
                                  }
                                : undefined
                            }
                          >
                            <span
                              className={cn(
                                'text-[11px] font-medium',
                                isSelected ? 'text-white/90' : 'text-slate-500',
                              )}
                            >
                              {WEEKDAY_SHORT[day.dia_semana]}
                            </span>
                            <span className="mt-0.5 font-display text-lg font-bold leading-tight">
                              {dayNum}
                            </span>
                            <span
                              className={cn(
                                'text-[10px] uppercase tracking-wide',
                                isSelected ? 'text-white/85' : 'text-slate-400',
                              )}
                            >
                              {MONTH_SHORT[monthIdx]}
                            </span>
                            <span
                              className={cn(
                                'mt-1 rounded-full px-1.5 py-0.5 text-[10px] font-semibold',
                                freeCount === 0
                                  ? 'bg-slate-200/70 text-slate-500'
                                  : isSelected
                                    ? 'bg-white/20 text-white'
                                    : 'bg-emerald-50 text-emerald-700',
                              )}
                            >
                              {freeCount === 0
                                ? 'Ocupado'
                                : `${freeCount} ${freeCount === 1 ? 'livre' : 'livres'}`}
                            </span>
                          </button>
                        )
                      })}
                    </div>
                  </CardContent>
                </Card>

                {/* Passo 2: Escolha o horário */}
                {activeDay && (
                  <Card className="border-slate-200/80 shadow-xs">
                    <CardContent className="p-5 sm:p-6 space-y-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <p
                            className="text-xs font-bold uppercase tracking-wide"
                            style={{ color: palette.primary }}
                          >
                            Passo 2 de 3
                          </p>
                          <h2 className="font-display text-lg font-bold text-slate-900">
                            Horários para {formatYmdHuman(activeDay.data, activeDay.dia_semana)}
                          </h2>
                        </div>
                        <div className="flex items-center gap-3 text-[11px] text-slate-500">
                          <span className="inline-flex items-center gap-1.5">
                            <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" />
                            Livre
                          </span>
                          <span className="inline-flex items-center gap-1.5">
                            <span className="h-2.5 w-2.5 rounded-full bg-slate-300" />
                            Ocupado
                          </span>
                        </div>
                      </div>

                      <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-4 md:grid-cols-6">
                        {activeDay.horarios.map((slot) => {
                          const isPicked = selectedHora === slot.hora
                          return (
                            <button
                              key={slot.hora}
                              type="button"
                              disabled={!slot.livre}
                              onClick={() => handleSelectHora(slot.hora)}
                              className={cn(
                                'flex flex-col items-center justify-center rounded-xl border px-3 py-2.5 text-center transition-all',
                                !slot.livre
                                  ? 'border-slate-100 bg-slate-100/70 text-slate-400 cursor-not-allowed'
                                  : isPicked
                                    ? 'text-white shadow-sm cursor-pointer'
                                    : 'border-slate-200 bg-white text-slate-900 hover:border-slate-400 hover:bg-slate-50 cursor-pointer',
                              )}
                              style={
                                isPicked && slot.livre
                                  ? {
                                      backgroundColor: palette.primary,
                                      borderColor: palette.primary,
                                    }
                                  : undefined
                              }
                            >
                              <span
                                className={cn(
                                  'text-sm font-bold',
                                  !slot.livre && 'line-through',
                                )}
                              >
                                {slot.hora}
                              </span>
                              <span
                                className={cn(
                                  'text-[10px] font-medium mt-0.5',
                                  !slot.livre
                                    ? 'text-slate-400'
                                    : isPicked
                                      ? 'text-white/90'
                                      : 'text-emerald-700',
                                )}
                              >
                                {slot.livre ? 'Livre' : 'Ocupado'}
                              </span>
                            </button>
                          )
                        })}
                      </div>
                    </CardContent>
                  </Card>
                )}

                {/* Passo 3: Confirmar apenas com Nome e WhatsApp */}
                {activeDay && selectedHora && (
                  <div ref={formCardRef}>
                    <Card
                      className="shadow-sm"
                      style={{ borderColor: palette.softBorder }}
                    >
                      <CardContent className="p-5 sm:p-6 space-y-4">
                        <div>
                          <p
                            className="text-xs font-bold uppercase tracking-wide"
                            style={{ color: palette.primary }}
                          >
                            Passo 3 de 3
                          </p>
                          <h2 className="font-display text-lg font-bold text-slate-900">
                            Confirmar solicitação de horário
                          </h2>
                          <p className="text-xs text-slate-600 mt-0.5">
                            Horário escolhido:{' '}
                            <strong>
                              {formatYmdHuman(activeDay.data, activeDay.dia_semana)} às{' '}
                              {selectedHora}
                            </strong>{' '}
                            ({profissional.duracao_sessao_padrao} min •{' '}
                            {profissional.modalidade_sessao_padrao === 'online'
                              ? 'Online'
                              : 'Presencial'}
                            )
                          </p>
                        </div>

                        {submitError && (
                          <Alert tone="error" title="Não foi possível agendar">
                            {submitError}
                          </Alert>
                        )}

                        <form onSubmit={(e) => void handleConfirmBooking(e)} className="space-y-4">
                          {profissional.modalidade_sessao_padrao === 'presencial' &&
                            profissional.enderecos &&
                            profissional.enderecos.length > 1 && (
                              <div className="space-y-2">
                                <Label>Escolha o endereço do consultório *</Label>
                                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                                  {profissional.enderecos.map((end) => {
                                    const active = selectedEnderecoId === end.id
                                    return (
                                      <button
                                        key={end.id}
                                        type="button"
                                        onClick={() => setSelectedEnderecoId(end.id)}
                                        className={cn(
                                          'rounded-xl border p-3 text-left transition-all cursor-pointer',
                                          active
                                            ? 'shadow-xs'
                                            : 'border-slate-200 bg-white hover:border-slate-300',
                                        )}
                                        style={
                                          active
                                            ? {
                                                borderColor: palette.primary,
                                                backgroundColor: palette.softBg,
                                              }
                                            : undefined
                                        }
                                      >
                                        <div className="flex items-center gap-1.5">
                                          <MapPin
                                            className="h-3.5 w-3.5 shrink-0"
                                            style={{
                                              color: active ? palette.primary : '#64748B',
                                            }}
                                          />
                                          <span className="text-xs font-bold text-slate-900">
                                            {end.nome_local}
                                          </span>
                                          {end.is_principal && (
                                            <span className="rounded-full bg-white/80 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600">
                                              Principal
                                            </span>
                                          )}
                                        </div>
                                        <p className="mt-1 text-[11px] text-slate-600 leading-relaxed">
                                          {end.endereco_completo}
                                        </p>
                                      </button>
                                    )
                                  })}
                                </div>
                              </div>
                            )}

                          {profissional.modalidade_sessao_padrao === 'presencial' &&
                            profissional.enderecos &&
                            profissional.enderecos.length === 1 && (
                              <div className="flex items-start gap-2 rounded-xl border border-slate-200/80 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-700">
                                <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-slate-500" />
                                <span>
                                  <strong>Local:</strong> {profissional.enderecos[0].nome_local} —{' '}
                                  {profissional.enderecos[0].endereco_completo}
                                </span>
                              </div>
                            )}

                          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                            <div>
                              <Label htmlFor="pub-nome">Seu nome completo *</Label>
                              <div className="relative">
                                <User className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                                <Input
                                  id="pub-nome"
                                  type="text"
                                  autoComplete="name"
                                  required
                                  placeholder="Como gostaria de ser chamado(a)"
                                  value={nomePaciente}
                                  onChange={(e) => setNomePaciente(e.target.value)}
                                  disabled={submitting}
                                  className="pl-9"
                                />
                              </div>
                            </div>

                            <div>
                              <Label htmlFor="pub-whatsapp">Seu WhatsApp (com DDD) *</Label>
                              <Input
                                id="pub-whatsapp"
                                type="tel"
                                autoComplete="tel"
                                required
                                placeholder="(11) 99999-9999"
                                value={telefonePaciente}
                                onChange={(e) =>
                                  setTelefonePaciente(formatPhoneBrInput(e.target.value))
                                }
                                disabled={submitting}
                              />
                            </div>
                          </div>

                          <div className="flex items-start gap-2 rounded-xl border border-slate-200/80 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-600">
                            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                            <span>
                              Solicitamos apenas seu nome e WhatsApp para confirmação do horário.
                              Nenhuma informação clínica, queixa ou documento é pedida nesta página.
                            </span>
                          </div>

                          <div className="flex flex-wrap items-center justify-end gap-2.5">
                            <Button
                              type="button"
                              variant="ghost"
                              disabled={submitting}
                              onClick={() => setSelectedHora('')}
                            >
                              Trocar horário
                            </Button>
                            <button
                              type="submit"
                              disabled={submitting}
                              className="inline-flex items-center justify-center gap-2 rounded-xl px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition-all hover:opacity-95 disabled:opacity-60 cursor-pointer"
                              style={{ backgroundColor: palette.primary }}
                            >
                              {submitting ? (
                                <>
                                  <Loader2 className="h-4 w-4 animate-spin" />
                                  Confirmando...
                                </>
                              ) : (
                                <>
                                  <CalendarCheck2 className="h-4 w-4" />
                                  Solicitar agendamento
                                </>
                              )}
                            </button>
                          </div>
                        </form>
                      </CardContent>
                    </Card>
                  </div>
                )}
              </div>
            )}
          </>
        )}
      </main>

      {/* Rodapé com marca GimPsique completa e respiro inferior para nunca colidir com o botão flutuante */}
      <footer className="border-t border-slate-200/80 bg-white/90 py-6 pb-24 sm:pb-16">
        <div className="mx-auto flex max-w-4xl flex-col items-center justify-between gap-4 px-4 sm:flex-row sm:px-6">
          <div className="flex flex-col items-center gap-1.5 sm:items-start">
            <span className="text-[11px] font-medium text-slate-500">Agendamento por</span>
            <Link to="/" aria-label="GimPsique — Sistema para Psicólogos">
              <GimPsiqueLogo size="sm" showSubtitle />
            </Link>
          </div>
          <p className="text-center text-xs text-slate-500 sm:text-right max-w-xs">
            Agenda protegida: apenas horários livres e ocupados são exibidos, preservando o sigilo
            de todos os pacientes.
          </p>
        </div>
      </footer>

      {/* Botão flutuante oficial do WhatsApp — compacto na borda, encolhe ao rolar e fica atrás de modais */}
      <a
        href={whatsappHref}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={
          profissional?.whatsapp_contato
            ? `Falar com ${profissional.nome} no WhatsApp`
            : 'Falar no WhatsApp'
        }
        className={cn(
          'fixed bottom-2.5 right-2.5 sm:bottom-5 sm:right-5 z-20 inline-flex items-center justify-center rounded-full bg-[#25D366] text-white shadow-md shadow-emerald-900/20 ring-2 ring-white/90 transition-all duration-200 hover:bg-[#1ebe5d] hover:opacity-100 hover:scale-105',
          scrolledDown || Boolean(selectedHora)
            ? 'h-9 w-9 p-0 opacity-80 sm:h-10 sm:w-10 sm:opacity-90'
            : 'h-10 w-10 p-0 opacity-95 sm:h-11 sm:w-auto sm:px-4 sm:gap-2',
        )}
      >
        <WhatsAppLogo className="h-4.5 w-4.5 sm:h-5 sm:w-5 shrink-0" />
        <span
          className={cn(
            'text-xs font-semibold whitespace-nowrap',
            scrolledDown || Boolean(selectedHora) ? 'hidden' : 'hidden sm:inline',
          )}
        >
          WhatsApp
        </span>
      </a>
    </div>
  )
}
