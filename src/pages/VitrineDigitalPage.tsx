import { useEffect, useState } from 'react'
import {
  CheckCircle2,
  Clock,
  Globe,
  LayoutTemplate,
  Loader2,
  ShieldCheck,
  Smartphone,
} from 'lucide-react'
import { WhatsAppLogo } from '@/components/brand/SocialIcons'
import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Badge, Card, CardContent } from '@/components/ui/card'
import { getSupportWhatsAppUrl } from '@/config/siteConfig'
import { useAuth } from '@/contexts/AuthContext'
import { getAuthBearerToken, neon } from '@/lib/neon'
import { formatShortDatePtBr } from '@/lib/utils'
import type { TipoVitrineDigital, VitrineDigitalInteresse } from '@/types/database'

interface VitrineOption {
  tipo: TipoVitrineDigital
  titulo: string
  subtitulo: string
  descricao: string
  pontos: string[]
  icon: typeof Globe
}

const VITRINE_OPTIONS: VitrineOption[] = [
  {
    tipo: 'site_proprio',
    titulo: 'Site próprio',
    subtitulo: 'Seu consultório com endereço próprio na internet',
    descricao:
      'Um site institucional pensado para apresentar sua formação, abordagem, formas de atendimento e contato — com a sua identidade visual e integrado ao seu link de agendamento.',
    pontos: [
      'Apresentação clara da sua trajetória, CRP e forma de trabalho',
      'Botão direto para WhatsApp e página de agendamento',
      'Leitura limpa no celular e no computador',
    ],
    icon: Globe,
  },
  {
    tipo: 'landing_page',
    titulo: 'Landing page',
    subtitulo: 'Página objetiva para um serviço, grupo ou atendimento específico',
    descricao:
      'Uma página única e direta ao ponto para divulgar um tema ou formato de atendimento (como psicoterapia online, atendimento infantil ou orientação de pais), pronta para receber visitas.',
    pontos: [
      'Estrutura direta para quem chega pelo Instagram ou Google',
      'Texto acolhedor, ético e sem promessas irreais',
      'Acesso rápido para o interessado tirar dúvidas no WhatsApp',
    ],
    icon: LayoutTemplate,
  },
  {
    tipo: 'sistema_sob_medida',
    titulo: 'Aplicativo / sistema sob medida',
    subtitulo: 'Ferramenta criada para a necessidade específica da sua clínica',
    descricao:
      'Para quem precisa de um recurso exclusivo fora do padrão do consultório — como um portal de equipe, fluxo próprio para clínica com vários profissionais ou aplicativo dedicado.',
    pontos: [
      'Conversa inicial para entender a sua rotina antes de qualquer proposta',
      'Desenvolvimento planejado junto com quem já criou o GimPsique',
      'Foco em simplicidade, privacidade e uso real no dia a dia',
    ],
    icon: Smartphone,
  },
]

const TIPO_LABEL: Record<TipoVitrineDigital, string> = {
  site_proprio: 'Site próprio',
  landing_page: 'Landing page',
  sistema_sob_medida: 'Aplicativo / sistema sob medida',
}

export function VitrineDigitalPage() {
  const { user, psicologo } = useAuth()
  const [loading, setLoading] = useState(true)
  const [submittingTipo, setSubmittingTipo] = useState<TipoVitrineDigital | null>(null)
  const [interessesByTipo, setInteressesByTipo] = useState<
    Partial<Record<TipoVitrineDigital, VitrineDigitalInteresse>>
  >({})
  const [lastConfirmedTipo, setLastConfirmedTipo] = useState<TipoVitrineDigital | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let active = true
    async function loadOwnInteresses() {
      if (!psicologo?.id) {
        if (active) setLoading(false)
        return
      }
      setLoading(true)
      try {
        const { data, error: fetchErr } = await neon
          .from('vitrine_digital_interesses')
          .select('*')
          .eq('psicologo_id', psicologo.id)
          .order('created_at', { ascending: false })

        if (!active) return
        if (!fetchErr && Array.isArray(data)) {
          const map: Partial<Record<TipoVitrineDigital, VitrineDigitalInteresse>> = {}
          for (const row of data as VitrineDigitalInteresse[]) {
            map[row.tipo] = row
          }
          setInteressesByTipo(map)
        }
      } finally {
        if (active) setLoading(false)
      }
    }
    void loadOwnInteresses()
    return () => {
      active = false
    }
  }, [psicologo?.id])

  async function handleQueroSaberMais(option: VitrineOption) {
    if (submittingTipo) return
    setError(null)

    if (!psicologo?.id) {
      setError('Não foi possível identificar sua conta. Recarregue a página e tente novamente.')
      return
    }

    const nome = (psicologo.nome || user?.name || 'Profissional').trim()
    const email = (psicologo.email || user?.email || '').trim().toLowerCase()
    if (!email) {
      setError('Não foi possível localizar o e-mail da sua conta.')
      return
    }

    // Abre o WhatsApp oficial apenas com nome do profissional e tipo escolhido (zero dado de paciente)
    const whatsMsg = `Olá! Sou ${nome} (usuário do GimPsique) e tenho interesse em saber mais sobre: ${TIPO_LABEL[option.tipo]} (Vitrine Digital).`
    const whatsUrl = getSupportWhatsAppUrl(whatsMsg)

    // Se já estava registrado, não duplica no banco — confirma na tela e abre o WhatsApp
    if (interessesByTipo[option.tipo]) {
      setLastConfirmedTipo(option.tipo)
      window.open(whatsUrl, '_blank', 'noopener,noreferrer')
      return
    }

    setSubmittingTipo(option.tipo)
    try {
      await getAuthBearerToken()
      const { data, error: insErr } = await neon
        .from('vitrine_digital_interesses')
        .insert({
          psicologo_id: psicologo.id,
          nome,
          email,
          tipo: option.tipo,
        })
        .select('*')
        .single()

      if (insErr) {
        // Deduplicação segura caso o registro já exista (constraint UNIQUE psicologo_id + tipo)
        const { data: existing } = await neon
          .from('vitrine_digital_interesses')
          .select('*')
          .eq('psicologo_id', psicologo.id)
          .eq('tipo', option.tipo)
          .maybeSingle()
        if (existing) {
          setInteressesByTipo((prev) => ({
            ...prev,
            [option.tipo]: existing as VitrineDigitalInteresse,
          }))
          setLastConfirmedTipo(option.tipo)
          window.open(whatsUrl, '_blank', 'noopener,noreferrer')
          return
        }
        throw new Error(
          'Não foi possível registrar seu interesse agora. Tente novamente em instantes.',
        )
      }

      if (data) {
        setInteressesByTipo((prev) => ({
          ...prev,
          [option.tipo]: data as VitrineDigitalInteresse,
        }))
      }
      setLastConfirmedTipo(option.tipo)
      window.open(whatsUrl, '_blank', 'noopener,noreferrer')
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Não foi possível registrar seu interesse agora. Tente novamente.',
      )
    } finally {
      setSubmittingTipo(null)
    }
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6 pb-8">
      {/* Aviso claro de preparação */}
      <div className="flex items-start gap-3 rounded-2xl border border-blue-200/90 bg-blue-50/70 px-4 py-3.5 text-sm text-blue-950">
        <Clock className="mt-0.5 h-4.5 w-4.5 shrink-0 text-blue-700" />
        <p className="font-medium leading-relaxed">
          Em breve — a <strong>Vitrine Digital</strong> está em preparação para profissionais do
          GimPsique. Você já pode registrar interesse em qualquer opção abaixo sem compromisso.
        </p>
      </div>

      {/* Cabeçalho da página */}
      <Card className="overflow-hidden border-slate-200/90 shadow-xs">
        <CardContent className="p-6 sm:p-8 space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="blue">Vitrine Digital</Badge>
            <Badge tone="slate">Em breve</Badge>
          </div>
          <h2 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 leading-tight">
            Sua presença digital feita sob medida, aqui mesmo no GimPsique.
          </h2>
          <p className="text-sm sm:text-base text-slate-600 leading-relaxed max-w-3xl">
            Se você quiser ir além da gestão clínica e ter um site próprio, uma landing page ou um
            aplicativo/sistema sob medida, escolha abaixo o que faz sentido para o seu momento.
            Conversamos sem compromisso para entender a sua necessidade antes de qualquer proposta.
          </p>
        </CardContent>
      </Card>

      {error && (
        <Alert tone="error" title="Não foi possível concluir">
          {error}
        </Alert>
      )}

      {lastConfirmedTipo && (
        <Alert tone="success" title="Interesse registrado!">
          Registramos seu interesse em <strong>{TIPO_LABEL[lastConfirmedTipo]}</strong>. Mesmo que
          você feche a janela do WhatsApp, seu pedido já ficou salvo com a equipe do GimPsique para
          entrarmos em contato com calma.
        </Alert>
      )}

      {/* 3 opções */}
      <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
        {VITRINE_OPTIONS.map((option) => {
          const Icon = option.icon
          const saved = interessesByTipo[option.tipo]
          const isBusy = submittingTipo === option.tipo

          return (
            <Card
              key={option.tipo}
              className="flex flex-col justify-between border-slate-200/90 bg-white shadow-2xs"
            >
              <CardContent className="flex flex-1 flex-col justify-between p-5 sm:p-6 space-y-5">
                <div className="space-y-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-blue-50 text-blue-700 ring-1 ring-blue-100">
                      <Icon className="h-5 w-5" />
                    </div>
                    {saved && (
                      <Badge tone="emerald">
                        <CheckCircle2 className="h-3 w-3" />
                        Registrado
                      </Badge>
                    )}
                  </div>

                  <div>
                    <h3 className="font-display text-lg font-bold text-slate-900">
                      {option.titulo}
                    </h3>
                    <p className="mt-1 text-xs font-semibold text-blue-700">{option.subtitulo}</p>
                  </div>

                  <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                    {option.descricao}
                  </p>

                  <ul className="space-y-2 pt-1 text-xs text-slate-700">
                    {option.pontos.map((ponto) => (
                      <li key={ponto} className="flex items-start gap-2 leading-relaxed">
                        <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-blue-600" />
                        <span>{ponto}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="space-y-2 border-t border-slate-100 pt-4">
                  <Button
                    type="button"
                    disabled={loading || Boolean(submittingTipo)}
                    onClick={() => void handleQueroSaberMais(option)}
                    className="w-full justify-center bg-[#25D366] text-white hover:bg-[#1ebe5d]"
                  >
                    {isBusy ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Registrando...
                      </>
                    ) : (
                      <>
                        <WhatsAppLogo className="h-4 w-4 text-white" />
                        Quero saber mais
                      </>
                    )}
                  </Button>
                  {saved && (
                    <p className="text-center text-[11px] text-emerald-700 font-medium">
                      Interesse salvo em {formatShortDatePtBr(saved.created_at)} — clique novamente
                      se quiser abrir o WhatsApp.
                    </p>
                  )}
                </div>
              </CardContent>
            </Card>
          )
        })}
      </div>

      {/* Nota de transparência */}
      <div className="flex items-start gap-2.5 rounded-2xl border border-slate-200/80 bg-white px-4 py-3.5 text-xs text-slate-600 leading-relaxed">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
        <p>
          Ao clicar em <strong>Quero saber mais</strong>, enviamos apenas o seu nome e o tipo de
          projeto escolhido — nenhum dado de paciente ou prontuário é compartilhado. Conversa
          inicial sem compromisso, sem promessa de prazo, preço ou resultado fixo.
        </p>
      </div>
    </div>
  )
}
