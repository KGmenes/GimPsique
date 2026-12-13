import { useEffect, useState } from 'react'
import {
  Bell,
  CheckCircle2,
  Clock,
  ExternalLink,
  Globe,
  Loader2,
  Megaphone,
  ShieldCheck,
  Sprout,
} from 'lucide-react'
import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Badge, Card, CardContent } from '@/components/ui/card'
import { SITE_CONFIG } from '@/config/siteConfig'
import { useAuth } from '@/contexts/AuthContext'
import { getAuthBearerToken, neon } from '@/lib/neon'
import { formatShortDatePtBr } from '@/lib/utils'
import type { SeedMktInteresse } from '@/types/database'

export function SeedMktPage() {
  const { user, psicologo } = useAuth()
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [interest, setInterest] = useState<SeedMktInteresse | null>(null)
  const [error, setError] = useState<string | null>(null)

  const seedMktSiteUrl = SITE_CONFIG.seedMktUrl.trim()

  useEffect(() => {
    let active = true
    async function loadOwnInterest() {
      if (!psicologo?.id) {
        if (active) setLoading(false)
        return
      }
      setLoading(true)
      try {
        const { data, error: fetchErr } = await neon
          .from('seedmkt_interesses')
          .select('*')
          .eq('psicologo_id', psicologo.id)
          .maybeSingle()

        if (!active) return
        if (!fetchErr && data) {
          setInterest(data as SeedMktInteresse)
        }
      } finally {
        if (active) setLoading(false)
      }
    }
    void loadOwnInterest()
    return () => {
      active = false
    }
  }, [psicologo?.id])

  async function handleRegisterInterest() {
    if (submitting || interest) return
    setError(null)

    if (!psicologo?.id) {
      setError('Não foi possível identificar sua conta. Recarregue a página e tente novamente.')
      return
    }

    const nome = (psicologo.nome || user?.name || 'Psicólogo(a)').trim()
    const email = (psicologo.email || user?.email || '').trim().toLowerCase()
    if (!email) {
      setError('Não foi possível localizar o e-mail da sua conta.')
      return
    }

    setSubmitting(true)
    try {
      await getAuthBearerToken()
      const { data, error: insErr } = await neon
        .from('seedmkt_interesses')
        .insert({
          psicologo_id: psicologo.id,
          nome,
          email,
        })
        .select('*')
        .single()

      if (insErr) {
        // Caso já exista registro duplicado, busca o próprio registro salvo
        const { data: existing } = await neon
          .from('seedmkt_interesses')
          .select('*')
          .eq('psicologo_id', psicologo.id)
          .maybeSingle()
        if (existing) {
          setInterest(existing as SeedMktInteresse)
          return
        }
        throw new Error(
          'Não foi possível registrar seu interesse agora. Tente novamente em instantes.',
        )
      }

      if (data) {
        setInterest(data as SeedMktInteresse)
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Não foi possível registrar seu interesse agora. Tente novamente.',
      )
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6 pb-8">
      {/* Aviso claro de preparação */}
      <div className="flex items-start gap-3 rounded-2xl border border-emerald-200/90 bg-emerald-50/70 px-4 py-3.5 text-sm text-emerald-950">
        <Clock className="mt-0.5 h-4.5 w-4.5 shrink-0 text-emerald-700" />
        <p className="font-medium leading-relaxed">
          Em breve — site e atendimento SeedMKT em preparação.
        </p>
      </div>

      {/* Hero SeedMKT (azul + verde harmonizando com GimPsique) */}
      <Card className="overflow-hidden border-blue-200/80 shadow-sm">
        <div className="relative bg-gradient-to-br from-blue-950 via-blue-900 to-emerald-800 px-6 py-8 sm:px-8 sm:py-10 text-white">
          <div className="pointer-events-none absolute -right-12 -top-12 h-52 w-52 rounded-full bg-emerald-400/20 blur-3xl" />
          <div className="pointer-events-none absolute -left-10 bottom-0 h-40 w-40 rounded-full bg-sky-400/15 blur-3xl" />

          <div className="relative z-10 space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-400/20 px-3 py-1 text-xs font-semibold text-emerald-100 ring-1 ring-emerald-300/35">
                <Sprout className="h-3.5 w-3.5" />
                SeedMKT • Anúncios para Psicólogos
              </span>
              <span className="inline-flex items-center rounded-full bg-white/15 px-3 py-1 text-xs font-semibold text-blue-50 ring-1 ring-white/20">
                Em breve
              </span>
            </div>

            <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight leading-snug max-w-2xl">
              SeedMKT — Plantamos estratégias, você colhe resultados.
            </h1>

            <p className="max-w-2xl text-sm sm:text-base text-blue-100/95 leading-relaxed">
              Gestão de anúncios no Google e Instagram para psicólogos que querem mais pacientes,
              feita por quem criou o GimPsique.
            </p>
          </div>
        </div>

        <CardContent className="p-6 sm:p-8 space-y-6">
          {/* O que inclui & Oferta de lançamento */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div className="rounded-2xl border border-blue-100 bg-blue-50/40 p-5 space-y-2.5">
              <div className="flex items-center gap-2.5">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-700 text-white">
                  <Megaphone className="h-4.5 w-4.5" />
                </span>
                <h2 className="font-display text-base font-bold text-slate-900">
                  Google e Instagram sob medida
                </h2>
              </div>
              <p className="text-sm text-slate-600 leading-relaxed">
                Campanhas pensadas especificamente para psicologia clínica, respeitando a ética
                profissional e o perfil de atendimento do seu consultório (online ou presencial).
              </p>
            </div>

            <div className="rounded-2xl border border-emerald-200/90 bg-emerald-50/50 p-5 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-600 text-white">
                    <Sprout className="h-4.5 w-4.5" />
                  </span>
                  <h2 className="font-display text-base font-bold text-slate-900">
                    Oferta de lançamento
                  </h2>
                </div>
                <Badge tone="emerald">Primeiros 3 meses</Badge>
              </div>
              <p className="font-display text-2xl font-bold text-emerald-800">
                R$ 200<span className="text-sm font-medium text-emerald-700">/mês</span>
                <span className="ml-1.5 text-xs font-medium text-slate-500">
                  nos 3 primeiros meses (gestão)
                </span>
              </p>
              <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                Depois dos 3 primeiros meses, valor normal a definir com antecedência e
                transparência. A verba de anúncios paga ao Google/Instagram é à parte e escolhida
                por você.
              </p>
            </div>
          </div>

          {/* Nota de transparência */}
          <div className="flex items-start gap-2.5 rounded-2xl border border-slate-200/80 bg-slate-50/70 px-4 py-3 text-xs text-slate-600 leading-relaxed">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-blue-700" />
            <span>
              Trabalhamos com seriedade e transparência: sem promessas irreais ou resultados
              garantidos. Você acompanha a estratégia e escolhe quanto deseja investir em anúncios.
            </span>
          </div>

          {error && (
            <Alert tone="error" title="Não foi possível registrar">
              {error}
            </Alert>
          )}

          {/* Ações: Quero ser avisado + Espaço reservado para o site SeedMKT */}
          <div className="flex flex-col gap-3 border-t border-slate-100 pt-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap items-center gap-3">
              {loading ? (
                <div className="h-10 w-44 animate-pulse rounded-xl bg-slate-100" />
              ) : interest ? (
                <div className="inline-flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm font-semibold text-emerald-900">
                  <CheckCircle2 className="h-4.5 w-4.5 shrink-0 text-emerald-600" />
                  <span>
                    Interesse registrado em {formatShortDatePtBr(interest.created_at)} — vamos
                    avisar você assim que abrir!
                  </span>
                </div>
              ) : (
                <Button
                  type="button"
                  disabled={submitting}
                  onClick={() => void handleRegisterInterest()}
                  className="bg-emerald-600 text-white hover:bg-emerald-700"
                >
                  {submitting ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Registrando...
                    </>
                  ) : (
                    <>
                      <Bell className="h-4 w-4" />
                      Quero ser avisado
                    </>
                  )}
                </Button>
              )}
            </div>

            {seedMktSiteUrl ? (
              <a
                href={seedMktSiteUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-blue-200 bg-white px-4 text-sm font-semibold text-blue-800 hover:bg-blue-50 transition-colors"
              >
                <Globe className="h-4 w-4" />
                Visitar site SeedMKT
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            ) : (
              <Button
                type="button"
                variant="outline"
                disabled
                title="O site oficial da SeedMKT está em preparação"
                className="border-slate-200 text-slate-400"
              >
                <Globe className="h-4 w-4" />
                Site SeedMKT — Em breve
              </Button>
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
