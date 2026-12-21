import { useEffect, useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Check,
  CheckCircle2,
  Copy,
  Lightbulb,
  Loader2,
  Play,
  Puzzle,
  Send,
  ShieldCheck,
} from 'lucide-react'
import { GimPsiqueLogo } from '@/components/brand/GimPsiqueLogo'
import { WhatsAppLogo } from '@/components/brand/SocialIcons'
import { JogoCapaSvg } from '@/components/jogos/GameIllustrations'
import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Badge, Card, CardContent } from '@/components/ui/card'
import { Label, Textarea } from '@/components/ui/input'
import { getSupportWhatsAppUrl } from '@/config/siteConfig'
import { useAuth } from '@/contexts/AuthContext'
import {
  JOGOS_CATALOGO,
  type JogoDificuldade,
  type JogoSlug,
} from '@/data/jogos/catalogo'
import { getAuthBearerToken, neon } from '@/lib/neon'
import { cn, formatShortDatePtBr } from '@/lib/utils'
import type { JogoPersonalizadoPedido } from '@/types/database'

export function CantinhoLudicoPage() {
  const navigate = useNavigate()
  const { user, psicologo } = useAuth()

  const [dificuldadePorJogo, setDificuldadePorJogo] = useState<Record<JogoSlug, JogoDificuldade>>({
    'detetives-das-emocoes': 'facil',
    'minha-rotina-meu-caminho': 'facil',
    'memoria-em-missao': 'facil',
  })
  const [copiedSlug, setCopiedSlug] = useState<JogoSlug | null>(null)
  const [copyError, setCopyError] = useState<string | null>(null)

  const [ideia, setIdeia] = useState('')
  const [submittingIdeia, setSubmittingIdeia] = useState(false)
  const [ideiaSuccess, setIdeiaSuccess] = useState<string | null>(null)
  const [ideiaError, setIdeiaError] = useState<string | null>(null)
  const [meusPedidos, setMeusPedidos] = useState<JogoPersonalizadoPedido[]>([])

  useEffect(() => {
    let active = true
    async function loadMeusPedidos() {
      if (!psicologo?.id) return
      const { data, error } = await neon
        .from('jogos_personalizados_pedidos')
        .select('*')
        .eq('psicologo_id', psicologo.id)
        .order('created_at', { ascending: false })
        .limit(10)

      if (active && !error && Array.isArray(data)) {
        setMeusPedidos(data as JogoPersonalizadoPedido[])
      }
    }
    void loadMeusPedidos()
    return () => {
      active = false
    }
  }, [psicologo?.id])

  function buildPublicGameLink(slug: JogoSlug): string {
    const diff = dificuldadePorJogo[slug] ?? 'facil'
    const origin =
      typeof window !== 'undefined' && window.location?.origin ? window.location.origin : ''
    return `${origin}/jogos/${slug}?dificuldade=${diff}`
  }

  async function handleCopyLink(slug: JogoSlug) {
    setCopyError(null)
    const link = buildPublicGameLink(slug)
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(link)
      } else {
        const input = document.createElement('textarea')
        input.value = link
        input.style.position = 'fixed'
        input.style.opacity = '0'
        document.body.appendChild(input)
        input.focus()
        input.select()
        document.execCommand('copy')
        document.body.removeChild(input)
      }
      setCopiedSlug(slug)
      window.setTimeout(() => {
        setCopiedSlug((curr) => (curr === slug ? null : curr))
      }, 2600)
    } catch {
      setCopyError('Não foi possível copiar automaticamente. Tente abrir o jogo e copiar o endereço.')
    }
  }

  async function handleEnviarIdeia(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setIdeiaError(null)
    setIdeiaSuccess(null)

    const texto = ideia.trim()
    if (texto.length < 5) {
      setIdeiaError('Conte um pouquinho da sua ideia (pelo menos 5 caracteres) antes de enviar.')
      return
    }
    if (!psicologo?.id) {
      setIdeiaError('Não foi possível identificar sua conta. Recarregue a página e tente novamente.')
      return
    }

    const nome = (psicologo.nome || user?.name || 'Psicólogo(a)').trim()
    const email = (psicologo.email || user?.email || '').trim().toLowerCase()

    setSubmittingIdeia(true)
    try {
      await getAuthBearerToken()
      const { data, error } = await neon
        .from('jogos_personalizados_pedidos')
        .insert({
          psicologo_id: psicologo.id,
          nome,
          email,
          ideia: texto,
        })
        .select('*')
        .single()

      if (error) {
        throw new Error('Não foi possível enviar sua ideia agora. Tente novamente em instantes.')
      }

      if (data) {
        setMeusPedidos((prev) => [data as JogoPersonalizadoPedido, ...prev])
      }
      setIdeia('')
      setIdeiaSuccess('Recebido! O Kevin vai te chamar no WhatsApp pra conversar, sem compromisso.')
    } catch (err) {
      setIdeiaError(
        err instanceof Error
          ? err.message
          : 'Não foi possível enviar sua ideia agora. Tente novamente em instantes.',
      )
    } finally {
      setSubmittingIdeia(false)
    }
  }

  const whatsAppIdeaUrl = getSupportWhatsAppUrl(
    'Olá Kevin! Tenho uma ideia de jogo personalizado pro Cantinho Lúdico do GimPsique.',
  )

  return (
    <div className="mx-auto max-w-5xl space-y-6 pb-8">
      {/* Cabeçalho da área */}
      <Card className="border-blue-200/80 bg-gradient-to-br from-[#EFF6FF] via-white to-white">
        <CardContent className="p-6 sm:p-7 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-2 max-w-2xl">
            <div className="inline-flex items-center gap-2 rounded-full border border-blue-200 bg-white px-3 py-1 text-xs font-semibold text-[#132E53]">
              <Puzzle className="h-3.5 w-3.5 text-[#2563EB]" />
              <span>Jogos calmos para sessão e casa</span>
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-[#132E53]">
              Cantinho Lúdico
            </h1>
            <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
              Jogos calmos pra criança e adolescente, incluindo foco em TEA. Mostre na sessão ou
              mande o link pra fazer em casa.
            </p>
          </div>
          <div className="flex items-start gap-2 rounded-2xl border border-blue-100 bg-white/90 px-4 py-3 text-xs text-slate-600 max-w-xs">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#2563EB]" />
            <span>
              Sem cronômetro, sem perder pontos, som desligado por padrão e links públicos sem
              nenhum dado do paciente.
            </span>
          </div>
        </CardContent>
      </Card>

      {copyError && (
        <Alert tone="error" title="Não foi possível copiar o link">
          {copyError}
        </Alert>
      )}

      {/* Os 3 cartões de jogos */}
      <div data-tour="cantinho-jogos" className="grid grid-cols-1 gap-5 md:grid-cols-3">
        {JOGOS_CATALOGO.map((jogo) => {
          const diff = dificuldadePorJogo[jogo.slug] ?? jogo.dificuldadePadrao
          const isCopied = copiedSlug === jogo.slug

          return (
            <Card
              key={jogo.slug}
              className="flex flex-col border-slate-200/90 bg-white overflow-hidden transition-shadow hover:shadow-md"
            >
              <CardContent className="p-5 flex-1 flex flex-col justify-between gap-4">
                <div className="space-y-3.5">
                  <JogoCapaSvg slug={jogo.slug} className="h-32 w-full" />

                  <div className="space-y-1.5">
                    <h2 className="font-display text-lg font-extrabold text-[#132E53]">
                      {jogo.nome}
                    </h2>
                    <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                      {jogo.descricaoCurta}
                    </p>
                  </div>

                  {/* Seletor discreto de dificuldade pelo psicólogo */}
                  <div className="space-y-1.5 pt-1">
                    <span className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                      Nível inicial
                    </span>
                    <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-slate-100 p-1">
                      {(
                        [
                          { id: 'facil', label: 'Fácil' },
                          { id: 'normal', label: 'Normal' },
                        ] as const
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() =>
                            setDificuldadePorJogo((prev) => ({
                              ...prev,
                              [jogo.slug]: opt.id,
                            }))
                          }
                          className={cn(
                            'rounded-lg py-1.5 text-xs font-bold transition-all cursor-pointer',
                            diff === opt.id
                              ? 'bg-white text-[#132E53] shadow-2xs'
                              : 'text-slate-600 hover:text-[#132E53]',
                          )}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="space-y-2 pt-2 border-t border-slate-100">
                  <Button
                    type="button"
                    size="lg"
                    className="w-full"
                    onClick={() =>
                      navigate(`/cantinho-ludico/${jogo.slug}?dificuldade=${diff}`)
                    }
                  >
                    <Play className="h-4 w-4 fill-current" />
                    <span>Jogar</span>
                  </Button>

                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="w-full"
                    onClick={() => void handleCopyLink(jogo.slug)}
                  >
                    {isCopied ? (
                      <>
                        <Check className="h-4 w-4 text-emerald-600" />
                        <span className="text-emerald-700 font-semibold">
                          Link copiado para enviar!
                        </span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-4 w-4" />
                        <span>Copiar link (fazer em casa)</span>
                      </>
                    )}
                  </Button>
                </div>
              </CardContent>
            </Card>
          )
        })}
      </div>

      {/* Adendo discreto: pedido de jogo personalizado */}
      <Card className="border-slate-200/90 bg-slate-50/70">
        <CardContent className="p-5 sm:p-6 space-y-4">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-blue-100 text-[#2563EB]">
              <Lightbulb className="h-5 w-5" />
            </div>
            <div className="space-y-1">
              <h2 className="font-display text-base sm:text-lg font-bold text-[#132E53]">
                Quer um jogo personalizado pro seu paciente? Manda a ideia que a gente desenvolve.
              </h2>
              <p className="text-xs sm:text-sm text-slate-600">
                Descreva o tema, faixa etária ou habilidade que você gostaria de exercitar na
                sessão.
              </p>
            </div>
          </div>

          {ideiaSuccess && (
            <Alert tone="success" title="Ideia enviada">
              {ideiaSuccess}
            </Alert>
          )}

          {ideiaError && (
            <Alert tone="error" title="Verifique sua mensagem">
              {ideiaError}
            </Alert>
          )}

          <form onSubmit={handleEnviarIdeia} className="space-y-3" noValidate>
            <div>
              <Label htmlFor="ideia-jogo-personalizado">Sua ideia de jogo</Label>
              <Textarea
                id="ideia-jogo-personalizado"
                rows={3}
                value={ideia}
                onChange={(e) => setIdeia(e.target.value)}
                placeholder="Ex.: Um jogo calmo para praticar mudanças de rotina na escola ou identificar sinais do corpo quando fica agitado..."
                disabled={submittingIdeia}
                maxLength={1200}
              />
            </div>

            <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
              <Button type="submit" disabled={submittingIdeia || !ideia.trim()}>
                {submittingIdeia ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Enviando ideia...
                  </>
                ) : (
                  <>
                    <Send className="h-4 w-4" />
                    Enviar ideia
                  </>
                )}
              </Button>

              <a
                href={whatsAppIdeaUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-emerald-200 bg-white px-4 text-sm font-semibold text-emerald-800 hover:bg-emerald-50 transition-colors"
              >
                <WhatsAppLogo variant="color" className="h-4.5 w-4.5 shrink-0" />
                <span>Mandar no WhatsApp</span>
              </a>
            </div>
          </form>

          {meusPedidos.length > 0 && (
            <div className="border-t border-slate-200/80 pt-3.5 space-y-2">
              <p className="text-xs font-semibold text-slate-500">Suas ideias já enviadas:</p>
              <div className="space-y-2">
                {meusPedidos.map((p) => (
                  <div
                    key={p.id}
                    className="flex flex-col gap-1 rounded-xl border border-slate-200/80 bg-white px-3.5 py-2.5 text-xs text-slate-700 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <p className="leading-relaxed">{p.ideia}</p>
                    <div className="flex items-center gap-2 shrink-0">
                      <Badge tone="blue">
                        <CheckCircle2 className="h-3 w-3" />
                        Enviada em {formatShortDatePtBr(p.created_at)}
                      </Badge>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Logo discreta no rodapé da área de jogos */}
      <div className="pt-2 flex justify-center">
        <GimPsiqueLogo size="sm" showSubtitle className="opacity-80" />
      </div>
    </div>
  )
}
