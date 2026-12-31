import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import {
  ArrowRight,
  Building2,
  CalendarPlus,
  MapPin,
  ShieldCheck,
  Sparkles,
  UserCheck,
  Video,
} from 'lucide-react'
import { GimPsiqueLogo } from '@/components/brand/GimPsiqueLogo'
import { Button } from '@/components/ui/button'
import { SkeletonBlock } from '@/components/ui/SkeletonShimmer'
import { RESERVED_PUBLIC_PROFILE_SLUGS } from '@/lib/paginaPublica'
import { getAccentPalette } from '@/lib/personalizacao'
import { usePageSeo } from '@/lib/seo'
import { getInitials } from '@/lib/utils'

interface PublicPsychologistProfile {
  slug: string
  nome: string
  crp: string
  foto_url: string | null
  cor_principal: string | null
  abordagem: string | null
  especialidades: string[]
  bio: string | null
  cidade: string | null
  atendimento_online: boolean
  atendimento_presencial: boolean
  endereco_consultorio: {
    nome_local: string
    endereco_completo: string
  } | null
  agendamento_ativo: boolean
  agendamento_slug: string | null
}

export function PaginaPublicaPsicologoPage() {
  const { slug } = useParams<{ slug: string }>()
  const cleanSlug = (slug || '').trim().toLowerCase()
  const isReserved = !cleanSlug || RESERVED_PUBLIC_PROFILE_SLUGS.has(cleanSlug)

  const [loading, setLoading] = useState(!isReserved)
  const [perfil, setPerfil] = useState<PublicPsychologistProfile | null>(null)
  const [notFound, setNotFound] = useState(isReserved)

  // Página pública sempre abre clara, independente do tema salvo no aparelho
  useEffect(() => {
    const html = document.documentElement
    const prevApp = html.getAttribute('data-gp-app')
    const prevTheme = html.getAttribute('data-gp-theme')
    html.removeAttribute('data-gp-app')
    html.removeAttribute('data-gp-theme')
    return () => {
      if (prevApp) html.setAttribute('data-gp-app', prevApp)
      if (prevTheme) html.setAttribute('data-gp-theme', prevTheme)
    }
  }, [])

  useEffect(() => {
    if (isReserved) {
      setLoading(false)
      setPerfil(null)
      setNotFound(true)
      return
    }

    let cancelled = false
    setLoading(true)
    setNotFound(false)

    void fetch(`/api/agendamento-publico?mode=perfil&slug=${encodeURIComponent(cleanSlug)}`, {
      method: 'GET',
      headers: { Accept: 'application/json' },
    })
      .then(async (res) => {
        if (cancelled) return
        if (!res.ok) {
          setPerfil(null)
          setNotFound(true)
          return
        }
        const data = (await res.json()) as { ok?: boolean; perfil?: PublicPsychologistProfile }
        if (!data.ok || !data.perfil) {
          setPerfil(null)
          setNotFound(true)
          return
        }
        setPerfil(data.perfil)
        setNotFound(false)
      })
      .catch(() => {
        if (!cancelled) {
          setPerfil(null)
          setNotFound(true)
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [cleanSlug, isReserved])

  usePageSeo({
    title: perfil
      ? `${perfil.nome} | Psicologia (CRP ${perfil.crp}) | GimPsique`
      : 'Página não disponível | GimPsique',
    description: perfil?.bio
      ? perfil.bio.slice(0, 155)
      : perfil
        ? `Atendimento psicológico com ${perfil.nome}, CRP ${perfil.crp}.`
        : 'Esta página pública não está disponível no momento.',
    canonicalPath: perfil ? `/${perfil.slug}` : `/${cleanSlug}`,
    robots: perfil ? 'index, follow' : 'noindex, nofollow',
  })

  const palette = getAccentPalette(perfil?.cor_principal)

  return (
    <div className="min-h-screen flex flex-col bg-[#F8FAFC] text-slate-900">
      <main className="flex-1 mx-auto w-full max-w-2xl px-4 py-8 sm:px-6 sm:py-14">
        {loading ? (
          <div
            className="rounded-3xl border border-slate-200/80 bg-white p-6 sm:p-10 shadow-sm space-y-6"
            aria-busy="true"
            aria-label="Carregando página profissional"
          >
            <div className="flex flex-col items-center text-center gap-4 sm:flex-row sm:text-left">
              <SkeletonBlock className="h-24 w-24 rounded-3xl shrink-0" />
              <div className="w-full space-y-2.5">
                <SkeletonBlock className="h-6 w-56 mx-auto sm:mx-0" />
                <SkeletonBlock className="h-4 w-36 mx-auto sm:mx-0" />
                <SkeletonBlock className="h-4 w-48 mx-auto sm:mx-0" />
              </div>
            </div>
            <SkeletonBlock className="h-24 w-full" />
            <SkeletonBlock className="h-12 w-full rounded-xl" />
          </div>
        ) : notFound || !perfil ? (
          <div className="gp-content-reveal rounded-3xl border border-slate-200/80 bg-white p-8 sm:p-10 text-center shadow-sm space-y-5">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100 text-slate-500">
              <UserCheck className="h-7 w-7" />
            </div>
            <div className="space-y-2">
              <h1 className="font-display text-xl sm:text-2xl font-bold text-slate-900">
                Página pública indisponível
              </h1>
              <p className="mx-auto max-w-md text-sm leading-relaxed text-slate-600">
                Este endereço não está ativo no momento ou foi desativado pelo profissional.
              </p>
            </div>
            <div className="pt-2">
              <Link to="/">
                <Button variant="outline">
                  Ir para a página inicial do GimPsique
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </Link>
            </div>
          </div>
        ) : (
          <article className="gp-content-reveal overflow-hidden rounded-3xl border border-slate-200/90 bg-white shadow-sm">
            {/* Faixa superior discreta na cor escolhida pelo profissional */}
            <div className="h-2.5 w-full" style={{ backgroundColor: palette.primary }} />

            <div className="p-6 sm:p-10 space-y-7">
              {/* Cabeçalho: foto, nome, CRP e modalidades */}
              <header className="flex flex-col items-center text-center gap-5 sm:flex-row sm:items-center sm:text-left">
                {perfil.foto_url ? (
                  <img
                    src={perfil.foto_url}
                    alt={`Foto profissional de ${perfil.nome}`}
                    className="h-24 w-24 sm:h-28 sm:w-28 shrink-0 rounded-3xl object-cover object-top border border-slate-200 bg-slate-50 shadow-xs"
                  />
                ) : (
                  <div
                    className="flex h-24 w-24 sm:h-28 sm:w-28 shrink-0 items-center justify-center rounded-3xl text-2xl font-bold shadow-xs"
                    style={{
                      backgroundColor: palette.softBg,
                      color: palette.primaryDark,
                      border: `1px solid ${palette.softBorder}`,
                    }}
                    aria-hidden="true"
                  >
                    {getInitials(perfil.nome)}
                  </div>
                )}

                <div className="min-w-0 flex-1 space-y-2">
                  <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 break-words">
                    {perfil.nome}
                  </h1>

                  <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
                    <span
                      className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold"
                      style={{
                        backgroundColor: palette.softBg,
                        color: palette.primaryDark,
                        border: `1px solid ${palette.softBorder}`,
                      }}
                    >
                      <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
                      CRP {perfil.crp}
                    </span>

                    {perfil.abordagem && (
                      <span className="inline-flex items-center rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-medium text-slate-700">
                        {perfil.abordagem}
                      </span>
                    )}
                  </div>

                  {/* Modalidades e cidade / bairro */}
                  <div className="flex flex-wrap items-center justify-center sm:justify-start gap-x-4 gap-y-1.5 pt-1 text-sm text-slate-600">
                    {perfil.atendimento_online && (
                      <span className="inline-flex items-center gap-1.5">
                        <Video className="h-4 w-4 text-blue-700 shrink-0" />
                        Atendimento online
                      </span>
                    )}
                    {perfil.atendimento_presencial && (
                      <span className="inline-flex items-center gap-1.5">
                        <Building2 className="h-4 w-4 text-slate-500 shrink-0" />
                        Atendimento presencial
                      </span>
                    )}
                    {perfil.cidade && (
                      <span className="inline-flex items-center gap-1.5">
                        <MapPin className="h-4 w-4 text-slate-500 shrink-0" />
                        {perfil.cidade}
                      </span>
                    )}
                  </div>
                </div>
              </header>

              {/* Apresentação curta escrita pelo psicólogo */}
              {perfil.bio && (
                <section aria-labelledby="sobre-titulo" className="space-y-2 border-t border-slate-100 pt-6">
                  <h2
                    id="sobre-titulo"
                    className="text-xs font-semibold uppercase tracking-wider text-slate-500"
                  >
                    Apresentação
                  </h2>
                  <p className="text-sm sm:text-base leading-relaxed text-slate-700 whitespace-pre-line break-words">
                    {perfil.bio}
                  </p>
                </section>
              )}

              {/* Especialidades e áreas de atuação */}
              {perfil.especialidades.length > 0 && (
                <section
                  aria-labelledby="especialidades-titulo"
                  className="space-y-3 border-t border-slate-100 pt-6"
                >
                  <h2
                    id="especialidades-titulo"
                    className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-500"
                  >
                    <Sparkles className="h-3.5 w-3.5 text-blue-600" />
                    Áreas de atuação e temas atendidos
                  </h2>
                  <div className="flex flex-wrap gap-2">
                    {perfil.especialidades.map((esp) => (
                      <span
                        key={esp}
                        className="rounded-xl border border-slate-200/90 bg-slate-50/80 px-3 py-1.5 text-xs sm:text-sm font-medium text-slate-700"
                      >
                        {esp}
                      </span>
                    ))}
                  </div>
                </section>
              )}

              {/* Endereço do consultório (somente quando escolhido explicitamente pelo profissional) */}
              {perfil.endereco_consultorio && (
                <section
                  aria-labelledby="local-titulo"
                  className="rounded-2xl border border-slate-200/80 bg-slate-50/70 p-4 space-y-1"
                >
                  <h2
                    id="local-titulo"
                    className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-500"
                  >
                    <MapPin className="h-3.5 w-3.5 text-slate-500" />
                    Consultório
                  </h2>
                  <p className="text-sm font-semibold text-slate-900">
                    {perfil.endereco_consultorio.nome_local}
                  </p>
                  <p className="text-sm text-slate-600 break-words">
                    {perfil.endereco_consultorio.endereco_completo}
                  </p>
                </section>
              )}

              {/* Botão de agendar (leva para o agendamento online que já existe) */}
              <div className="border-t border-slate-100 pt-6">
                {perfil.agendamento_ativo && perfil.agendamento_slug ? (
                  <div className="space-y-2.5">
                    <Link to={`/agendar/${encodeURIComponent(perfil.agendamento_slug)}`} className="block">
                      <Button
                        size="lg"
                        className="w-full h-12 text-base font-semibold"
                        style={{ backgroundColor: palette.primary }}
                      >
                        <CalendarPlus className="h-5 w-5" />
                        Agendar consulta
                      </Button>
                    </Link>
                    <p className="text-center text-xs text-slate-500">
                      Escolha um horário disponível diretamente na agenda online deste profissional.
                    </p>
                  </div>
                ) : (
                  <div className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3.5 text-center text-xs sm:text-sm text-slate-600">
                    O agendamento online deste profissional está temporariamente pausado.
                  </div>
                )}
              </div>
            </div>
          </article>
        )}
      </main>

      {/* Rodapé discreto com logo completa GimPsique e convite simples para outros psicólogos */}
      <footer className="border-t border-slate-200/80 bg-white/80 py-7 px-4">
        <div className="mx-auto flex max-w-2xl flex-col items-center justify-between gap-4 sm:flex-row">
          <Link to="/" className="inline-flex items-center" aria-label="GimPsique, sistema para psicólogos">
            <GimPsiqueLogo size="sm" showSubtitle />
          </Link>

          <Link
            to="/"
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-600 transition-colors hover:border-blue-200 hover:bg-blue-50/60 hover:text-blue-800"
          >
            <span>Você é psicólogo(a)? Conheça o GimPsique</span>
            <ArrowRight className="h-3.5 w-3.5 shrink-0" />
          </Link>
        </div>
      </footer>
    </div>
  )
}
