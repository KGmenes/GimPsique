import { useEffect, useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import {
  CalendarClock,
  CheckCircle2,
  Clock,
  Loader2,
  MapPin,
  ShieldCheck,
  Video,
} from 'lucide-react'
import { GimPsiqueLogo } from '@/components/brand/GimPsiqueLogo'
import { WhatsAppLogo } from '@/components/brand/SocialIcons'
import { Alert } from '@/components/ui/alert'
import { Card, CardContent } from '@/components/ui/card'
import { getAccentPalette } from '@/lib/personalizacao'
import { cn, getInitials } from '@/lib/utils'

interface ConfirmProfissionalInfo {
  nome: string
  clinica_nome: string | null
  crp: string | null
  cor_principal: string | null
  logo_url: string | null
  logo_formato: 'quadrado' | 'redondo'
  whatsapp_contato: string | null
}

interface ConfirmSessaoInfo {
  data_br: string
  hora_br: string
  dia_semana: string
  duracao_minutos: number
  modalidade: 'online' | 'presencial'
  local_nome?: string | null
  local_endereco?: string | null
  status_confirmacao: 'confirmada' | 'remarcacao_solicitada' | null
  respondido_em_br: string | null
  expirado: boolean
  cancelada: boolean
}

interface ConfirmApiResponse {
  ok?: boolean
  ja_respondido?: boolean
  error?: string
  profissional?: ConfirmProfissionalInfo
  sessao?: ConfirmSessaoInfo
}

export function ConfirmarPresencaPage() {
  const { codigo } = useParams<{ codigo: string }>()

  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [profissional, setProfissional] = useState<ConfirmProfissionalInfo | null>(null)
  const [sessao, setSessao] = useState<ConfirmSessaoInfo | null>(null)
  const [submittingAction, setSubmittingAction] = useState<'confirmar' | 'remarcar' | null>(null)
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [alreadyRespondedNotice, setAlreadyRespondedNotice] = useState(false)

  useEffect(() => {
    let active = true
    async function load() {
      if (!codigo?.trim()) {
        setLoadError('Link de confirmação inválido.')
        setLoading(false)
        return
      }
      setLoading(true)
      setLoadError(null)
      try {
        const res = await fetch(
          `/api/confirmar-presenca?codigo=${encodeURIComponent(codigo.trim())}`,
          { method: 'GET', headers: { Accept: 'application/json' } },
        )
        const data = (await res.json().catch(() => null)) as ConfirmApiResponse | null
        if (!active) return
        if (!res.ok || !data?.ok || !data.profissional || !data.sessao) {
          setLoadError(data?.error || 'Link de confirmação inválido ou expirado.')
          return
        }
        setProfissional(data.profissional)
        setSessao(data.sessao)
      } catch {
        if (!active) return
        setLoadError('Não foi possível carregar os dados desta confirmação. Verifique sua conexão.')
      } finally {
        if (active) setLoading(false)
      }
    }
    void load()
    return () => {
      active = false
    }
  }, [codigo])

  const palette = useMemo(
    () => getAccentPalette(profissional?.cor_principal),
    [profissional?.cor_principal],
  )

  const displayName =
    (profissional?.clinica_nome ?? '').trim() || profissional?.nome || 'Consultório'
  const showProfSubtitle =
    Boolean((profissional?.clinica_nome ?? '').trim()) &&
    profissional?.clinica_nome?.trim().toLowerCase() !== profissional?.nome?.trim().toLowerCase()

  const whatsappHref = useMemo(() => {
    if (!profissional?.whatsapp_contato) return null
    const msg =
      sessao?.status_confirmacao === 'remarcacao_solicitada'
        ? `Olá, ${profissional.nome}! Solicitei a remarcação da sessão de ${sessao.data_br} às ${sessao.hora_br}. Podemos combinar um novo horário?`
        : sessao
          ? `Olá, ${profissional.nome}! Sobre a sessão do dia ${sessao.data_br} às ${sessao.hora_br}.`
          : `Olá, ${profissional.nome}!`
    return `https://wa.me/55${profissional.whatsapp_contato}?text=${encodeURIComponent(msg)}`
  }, [profissional, sessao])

  async function handleAction(acao: 'confirmar' | 'remarcar') {
    if (!codigo?.trim() || submittingAction) return
    setSubmitError(null)
    setSubmittingAction(acao)
    try {
      const res = await fetch('/api/confirmar-presenca', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ codigo: codigo.trim(), acao }),
      })
      const data = (await res.json().catch(() => null)) as ConfirmApiResponse | null
      if (!res.ok || !data?.ok || !data.sessao) {
        if (data?.sessao) setSessao(data.sessao)
        setSubmitError(
          data?.error || 'Não foi possível registrar sua resposta agora. Tente novamente.',
        )
        return
      }
      if (data.profissional) setProfissional(data.profissional)
      setSessao(data.sessao)
      if (data.ja_respondido) {
        setAlreadyRespondedNotice(true)
      }
    } catch {
      setSubmitError('Falha de conexão. Verifique sua internet e tente novamente.')
    } finally {
      setSubmittingAction(null)
    }
  }

  return (
    <div className="min-h-screen flex flex-col bg-gradient-to-b from-slate-50 via-white to-blue-50/40 text-slate-900">
      {/* Topo fixo com a logo completa do GimPsique */}
      <header className="sticky top-0 z-20 border-b border-slate-200/80 bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-2xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <Link to="/" className="shrink-0" aria-label="GimPsique — Sistema para Psicólogos">
            <GimPsiqueLogo size="sm" showSubtitle />
          </Link>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-[11px] sm:text-xs font-semibold text-slate-600">
            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
            Confirmação de sessão
          </span>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col justify-center px-4 py-8 sm:px-6">
        {loading ? (
          <Card className="border-slate-200/80">
            <CardContent className="flex flex-col items-center justify-center gap-3 py-16 text-center">
              <Loader2 className="h-7 w-7 animate-spin text-blue-700" />
              <p className="text-sm font-medium text-slate-600">Carregando dados da sessão...</p>
            </CardContent>
          </Card>
        ) : loadError || !profissional || !sessao ? (
          <Card className="border-slate-200/80">
            <CardContent className="flex flex-col items-center justify-center gap-4 px-6 py-14 text-center">
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100 text-slate-500">
                <CalendarClock className="h-7 w-7" />
              </div>
              <div className="space-y-1.5 max-w-md">
                <h1 className="font-display text-xl font-bold text-slate-900">
                  Link de confirmação indisponível
                </h1>
                <p className="text-sm text-slate-600 leading-relaxed">
                  {loadError ?? 'Este link de confirmação é inválido ou não está mais ativo.'}
                </p>
              </div>
            </CardContent>
          </Card>
        ) : (
          <Card className="overflow-hidden border-slate-200/90 shadow-sm">
            <div
              className="h-2 w-full"
              style={{
                background: `linear-gradient(90deg, ${palette.primaryDark}, ${palette.primary}, ${palette.primaryLight})`,
              }}
            />

            <CardContent className="p-6 sm:p-8 space-y-6">
              {/* Profissional */}
              <div className="flex items-center gap-4">
                {profissional.logo_url ? (
                  <img
                    src={profissional.logo_url}
                    alt={displayName}
                    className={cn(
                      'h-14 w-14 shrink-0 object-cover border border-slate-200 bg-white shadow-xs',
                      profissional.logo_formato === 'redondo' ? 'rounded-full' : 'rounded-2xl',
                    )}
                  />
                ) : (
                  <div
                    className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl text-base font-bold text-white shadow-xs"
                    style={{ backgroundColor: palette.primary }}
                  >
                    {getInitials(displayName)}
                  </div>
                )}

                <div className="min-w-0">
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Sessão com
                  </p>
                  <h1 className="font-display text-xl sm:text-2xl font-bold text-slate-900 leading-tight">
                    {displayName}
                  </h1>
                  <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-slate-600">
                    {showProfSubtitle && (
                      <span className="font-medium text-slate-700">{profissional.nome}</span>
                    )}
                    {profissional.crp && <span>CRP {profissional.crp}</span>}
                  </div>
                </div>
              </div>

              {/* Dia e horário da sessão — nenhum dado clínico, paciente ou valor */}
              <div className="rounded-2xl border border-slate-200/90 bg-slate-50/80 p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                      Data e horário
                    </p>
                    <p className="mt-1 font-display text-xl sm:text-2xl font-bold text-slate-900">
                      {sessao.data_br} às {sessao.hora_br}
                    </p>
                    <p className="text-sm text-slate-600">{sessao.dia_semana} • Horário de Brasília</p>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-1 text-xs font-semibold text-slate-700">
                      <Clock className="h-3.5 w-3.5 text-slate-500" />
                      {sessao.duracao_minutos} min
                    </span>
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-1 text-xs font-semibold text-slate-700">
                      {sessao.modalidade === 'online' ? (
                        <>
                          <Video className="h-3.5 w-3.5 text-blue-600" />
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

                {sessao.modalidade === 'presencial' &&
                  (sessao.local_nome || sessao.local_endereco) && (
                    <div className="flex items-start gap-2.5 rounded-xl border border-slate-200/80 bg-white px-3.5 py-2.5 text-sm">
                      <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-blue-700" />
                      <div className="min-w-0">
                        <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                          Local do atendimento
                        </p>
                        {sessao.local_nome && (
                          <p className="font-semibold text-slate-900">{sessao.local_nome}</p>
                        )}
                        {sessao.local_endereco && (
                          <p className="text-xs text-slate-600 leading-relaxed">
                            {sessao.local_endereco}
                          </p>
                        )}
                      </div>
                    </div>
                  )}
              </div>

              {submitError && (
                <Alert tone="error" title="Não foi possível concluir">
                  {submitError}
                </Alert>
              )}

              {/* Estado 1: Resposta já registrada */}
              {sessao.status_confirmacao === 'confirmada' ? (
                <div className="rounded-2xl border border-emerald-200 bg-emerald-50/80 p-6 text-center space-y-3">
                  <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
                    <CheckCircle2 className="h-7 w-7" />
                  </div>
                  <h2 className="font-display text-lg sm:text-xl font-bold text-emerald-950">
                    Presença confirmada!
                  </h2>
                  <p className="text-sm text-emerald-900/90 leading-relaxed max-w-md mx-auto">
                    Obrigado(a) por confirmar. {profissional.nome} já foi avisado(a) no sistema.
                    {sessao.respondido_em_br
                      ? ` Resposta registrada em ${sessao.respondido_em_br}.`
                      : ''}
                  </p>
                  {alreadyRespondedNotice && (
                    <p className="text-xs text-emerald-800/80">
                      Sua confirmação já estava registrada anteriormente — nada foi duplicado.
                    </p>
                  )}
                  {whatsappHref && (
                    <div className="pt-2">
                      <a
                        href={whatsappHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-2 rounded-xl bg-[#25D366] px-4 py-2.5 text-xs sm:text-sm font-semibold text-white shadow-xs hover:bg-[#1ebe5d] transition-colors"
                      >
                        <WhatsAppLogo className="h-4 w-4" />
                        Falar no WhatsApp
                      </a>
                    </div>
                  )}
                </div>
              ) : sessao.status_confirmacao === 'remarcacao_solicitada' ? (
                <div className="rounded-2xl border border-amber-200 bg-amber-50/80 p-6 text-center space-y-3">
                  <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-amber-100 text-amber-700">
                    <CalendarClock className="h-7 w-7" />
                  </div>
                  <h2 className="font-display text-lg sm:text-xl font-bold text-amber-950">
                    Pedido de remarcação registrado
                  </h2>
                  <p className="text-sm text-amber-950/85 leading-relaxed max-w-md mx-auto">
                    Avisamos <strong>{profissional.nome}</strong> que você precisa remarcar esta
                    sessão. O horário original continua reservado até combinarem a nova data.
                    {sessao.respondido_em_br
                      ? ` Registrado em ${sessao.respondido_em_br}.`
                      : ''}
                  </p>
                  {alreadyRespondedNotice && (
                    <p className="text-xs text-amber-900/80">
                      Seu pedido de remarcação já estava registrado anteriormente.
                    </p>
                  )}
                  {whatsappHref && (
                    <div className="pt-2">
                      <a
                        href={whatsappHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-2 rounded-xl bg-[#25D366] px-4 py-2.5 text-xs sm:text-sm font-semibold text-white shadow-xs hover:bg-[#1ebe5d] transition-colors"
                      >
                        <WhatsAppLogo className="h-4 w-4" />
                        Combinar novo horário no WhatsApp
                      </a>
                    </div>
                  )}
                </div>
              ) : sessao.expirado || sessao.cancelada ? (
                /* Estado 2: Link expirado após o horário da sessão ou sessão encerrada */
                <div className="rounded-2xl border border-slate-200 bg-slate-50 p-6 text-center space-y-3">
                  <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-slate-200/80 text-slate-600">
                    <Clock className="h-6 w-6" />
                  </div>
                  <h2 className="font-display text-lg font-bold text-slate-900">
                    {sessao.expirado ? 'Este link expirou' : 'Sessão indisponível para confirmação'}
                  </h2>
                  <p className="text-sm text-slate-600 max-w-md mx-auto leading-relaxed">
                    {sessao.expirado
                      ? 'O horário desta sessão já passou. Caso precise agendar ou combinar um novo atendimento, fale diretamente com o(a) profissional.'
                      : 'Esta sessão foi alterada ou encerrada na agenda do(a) profissional.'}
                  </p>
                  {whatsappHref && (
                    <div className="pt-2">
                      <a
                        href={whatsappHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-2 rounded-xl bg-[#25D366] px-4 py-2.5 text-xs sm:text-sm font-semibold text-white shadow-xs hover:bg-[#1ebe5d] transition-colors"
                      >
                        <WhatsAppLogo className="h-4 w-4" />
                        Falar no WhatsApp
                      </a>
                    </div>
                  )}
                </div>
              ) : (
                /* Estado 3: Aguardando resposta — dois botões grandes, sem nada sobrepondo */
                <div className="space-y-4">
                  <p className="text-sm text-slate-700 text-center">
                    Você poderá comparecer a esta sessão? Responda com um clique abaixo:
                  </p>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <button
                      type="button"
                      disabled={Boolean(submittingAction)}
                      onClick={() => void handleAction('confirmar')}
                      className="inline-flex min-h-[56px] w-full items-center justify-center gap-2.5 rounded-2xl bg-emerald-600 px-5 py-3.5 text-base font-bold text-white shadow-sm transition-all hover:bg-emerald-700 active:scale-[0.99] disabled:opacity-60 cursor-pointer"
                    >
                      {submittingAction === 'confirmar' ? (
                        <>
                          <Loader2 className="h-5 w-5 animate-spin" />
                          Confirmando...
                        </>
                      ) : (
                        <>
                          <CheckCircle2 className="h-5 w-5" />
                          Confirmar presença
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      disabled={Boolean(submittingAction)}
                      onClick={() => void handleAction('remarcar')}
                      className="inline-flex min-h-[56px] w-full items-center justify-center gap-2.5 rounded-2xl border-2 border-amber-400 bg-amber-50 px-5 py-3.5 text-base font-bold text-amber-950 transition-all hover:bg-amber-100 active:scale-[0.99] disabled:opacity-60 cursor-pointer"
                    >
                      {submittingAction === 'remarcar' ? (
                        <>
                          <Loader2 className="h-5 w-5 animate-spin" />
                          Enviando aviso...
                        </>
                      ) : (
                        <>
                          <CalendarClock className="h-5 w-5 text-amber-700" />
                          Preciso remarcar
                        </>
                      )}
                    </button>
                  </div>

                  <p className="flex items-center justify-center gap-1.5 text-xs text-slate-500 text-center pt-1">
                    <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                    <span>
                      Página segura e exclusiva para esta sessão. Nenhum dado clínico é exibido aqui.
                    </span>
                  </p>
                </div>
              )}

              {/* Contato opcional por WhatsApp posicionado abaixo dos botões (nunca flutuando por cima no celular) */}
              {whatsappHref && !sessao.status_confirmacao && !sessao.expirado && !sessao.cancelada && (
                <div className="border-t border-slate-100 pt-4 text-center">
                  <a
                    href={whatsappHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50/70 px-4 py-2 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 transition-colors"
                  >
                    <WhatsAppLogo variant="color" className="h-4 w-4" />
                    Dúvidas? Falar com {profissional.nome} no WhatsApp
                  </a>
                </div>
              )}
            </CardContent>
          </Card>
        )}
      </main>

      {/* Rodapé com a logo completa do GimPsique */}
      <footer className="border-t border-slate-200/80 bg-white/90 py-6">
        <div className="mx-auto flex max-w-2xl flex-col items-center justify-between gap-3 px-4 sm:flex-row sm:px-6">
          <Link to="/" aria-label="GimPsique — Sistema para Psicólogos">
            <GimPsiqueLogo size="sm" showSubtitle />
          </Link>
          <p className="text-center text-xs text-slate-500 sm:text-right">
            Confirmação segura de presença • Sigilo clínico protegido
          </p>
        </div>
      </footer>
    </div>
  )
}
