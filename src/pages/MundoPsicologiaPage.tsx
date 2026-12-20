import { useCallback, useEffect, useMemo, useRef, useState, type TouchEvent } from 'react'
import {
  ChevronLeft,
  ChevronRight,
  Clock,
  ExternalLink,
  Globe,
  Loader2,
  Newspaper,
  RefreshCw,
  X,
} from 'lucide-react'
import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import {
  fetchMundoNoticias,
  marcarMundoPsicologiaVisto,
  type MundoFontePublica,
  type MundoNoticia,
} from '@/lib/mundoPsicologiaApi'
import { cn } from '@/lib/utils'

const CAROUSEL_AUTO_MS = 7000

function formatDataCurta(iso: string): string {
  const dt = new Date(iso)
  if (Number.isNaN(dt.getTime())) return ''
  return new Intl.DateTimeFormat('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  })
    .format(dt)
    .replace(/\./g, '')
}

function formatDataHoraAtualizacao(iso: string | null): string {
  if (!iso) return ''
  const dt = new Date(iso)
  if (Number.isNaN(dt.getTime())) return ''
  return new Intl.DateTimeFormat('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).format(dt)
}

function formatHojePorExtenso(): string {
  return new Intl.DateTimeFormat('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(new Date())
}

function getSourceMonogram(name: string): string {
  const clean = name
    .replace(/^(SciELO|Agência|Jornal da|Portal)\s*[—-]?\s*/i, '')
    .trim()
  const words = clean.split(/\s+/).filter((w) => w.length >= 2)
  if (words.length >= 2) {
    return `${words[0][0]}${words[1][0]}`.toUpperCase()
  }
  return clean.slice(0, 2).toUpperCase() || 'MP'
}

function getAssuntoTone(assunto: string): string {
  switch (assunto) {
    case 'Conselhos':
      return 'bg-blue-50 text-blue-700 ring-blue-200/80'
    case 'Universidades':
      return 'bg-indigo-50 text-indigo-700 ring-indigo-200/80'
    case 'Saúde Mental':
      return 'bg-emerald-50 text-emerald-700 ring-emerald-200/80'
    case 'Pesquisa':
      return 'bg-amber-50 text-amber-800 ring-amber-200/80'
    case 'Internacional':
      return 'bg-slate-100 text-slate-700 ring-slate-200'
    default:
      return 'bg-slate-100 text-slate-700 ring-slate-200'
  }
}

export function MundoPsicologiaPage() {
  const [noticias, setNoticias] = useState<MundoNoticia[]>([])
  const [assuntos, setAssuntos] = useState<string[]>([])
  const [fontes, setFontes] = useState<MundoFontePublica[]>([])
  const [ultimaAtualizacao, setUltimaAtualizacao] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [assuntoAtivo, setAssuntoAtivo] = useState<string>('Todos')
  const [slideIndex, setSlideIndex] = useState(0)
  const [carouselPaused, setCarouselPaused] = useState(false)
  const [brokenImages, setBrokenImages] = useState<Record<string, boolean>>({})
  const [selectedNoticia, setSelectedNoticia] = useState<MundoNoticia | null>(null)

  const touchStartRef = useRef<{ x: number; y: number; axis: 'none' | 'h' | 'v' } | null>(null)

  const loadNoticias = useCallback(async (isManual = false) => {
    if (isManual) setRefreshing(true)
    else setLoading(true)
    setError(null)
    try {
      const data = await fetchMundoNoticias()
      setNoticias(data.noticias ?? [])
      setAssuntos(data.assuntos ?? [])
      setFontes(data.fontes ?? [])
      setUltimaAtualizacao(data.ultimaAtualizacaoEm ?? null)
      // Abrir a aba marca as notícias atuais como vistas (apaga o pontinho vermelho para este psicólogo)
      await marcarMundoPsicologiaVisto().catch(() => {})
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Não foi possível carregar as notícias agora. Tente novamente.',
      )
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [])

  useEffect(() => {
    void loadNoticias(false)
  }, [loadNoticias])

  // Fecha leitor com Escape
  useEffect(() => {
    if (!selectedNoticia) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSelectedNoticia(null)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [selectedNoticia])

  // Principais do carrossel: prioriza matérias recentes com imagem válida entregue pela fonte
  const destaques = useMemo(() => {
    const withImg = noticias.filter((n) => Boolean(n.imagem_url) && !brokenImages[n.id])
    const withoutImg = noticias.filter((n) => !n.imagem_url || brokenImages[n.id])
    return [...withImg.slice(0, 5), ...withoutImg].slice(0, 5)
  }, [noticias, brokenImages])

  useEffect(() => {
    if (slideIndex >= destaques.length) {
      setSlideIndex(0)
    }
  }, [destaques.length, slideIndex])

  // Passa devagar no topo, pausa no hover/toque/leitor aberto e respeita prefers-reduced-motion
  useEffect(() => {
    if (destaques.length <= 1 || carouselPaused || selectedNoticia) return
    if (
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    ) {
      return
    }
    const timer = window.setInterval(() => {
      setSlideIndex((prev) => (prev + 1) % destaques.length)
    }, CAROUSEL_AUTO_MS)
    return () => window.clearInterval(timer)
  }, [destaques.length, carouselPaused, selectedNoticia])

  const noticiasFiltradas = useMemo(() => {
    const base =
      assuntoAtivo === 'Todos'
        ? noticias
        : noticias.filter((n) => n.assunto === assuntoAtivo)
    if (assuntoAtivo === 'Todos') {
      const heroIds = new Set(destaques.map((d) => d.id))
      const rest = base.filter((n) => !heroIds.has(n.id))
      return rest.length > 0 ? rest : base
    }
    return base
  }, [noticias, assuntoAtivo, destaques])

  // Só mostra filtros que realmente têm notícia
  const filtrosDisponiveis = useMemo(() => {
    return assuntos.filter((a) => noticias.some((n) => n.assunto === a))
  }, [assuntos, noticias])

  function markImageBroken(id: string) {
    setBrokenImages((prev) => (prev[id] ? prev : { ...prev, [id]: true }))
  }

  function goPrev() {
    if (destaques.length === 0) return
    setSlideIndex((prev) => (prev - 1 + destaques.length) % destaques.length)
  }

  function goNext() {
    if (destaques.length === 0) return
    setSlideIndex((prev) => (prev + 1) % destaques.length)
  }

  // Arraste horizontal no carrossel sem brigar com a rolagem vertical nem com o drawer do menu
  function handleCarouselTouchStart(e: TouchEvent<HTMLDivElement>) {
    if (e.touches.length !== 1) return
    const t = e.touches[0]
    setCarouselPaused(true)
    touchStartRef.current = { x: t.clientX, y: t.clientY, axis: 'none' }
  }

  function handleCarouselTouchMove(e: TouchEvent<HTMLDivElement>) {
    const start = touchStartRef.current
    if (!start || start.axis !== 'none') return
    const t = e.touches[0]
    const dx = Math.abs(t.clientX - start.x)
    const dy = Math.abs(t.clientY - start.y)
    if (dx < 10 && dy < 10) return
    start.axis = dx > dy * 1.5 ? 'h' : 'v'
  }

  function handleCarouselTouchEnd(e: TouchEvent<HTMLDivElement>) {
    const start = touchStartRef.current
    touchStartRef.current = null
    window.setTimeout(() => setCarouselPaused(false), 3500)
    if (!start || start.axis !== 'h') return
    const t = e.changedTouches[0]
    const delta = t.clientX - start.x
    if (delta <= -45) goNext()
    else if (delta >= 45) goPrev()
  }

  const activeSlide = destaques[slideIndex] ?? null
  const activeSlideHasImg = Boolean(activeSlide?.imagem_url && !brokenImages[activeSlide.id])

  return (
    <div className="mx-auto max-w-6xl space-y-6 pb-24 lg:pb-10">
      {/* Cabeçalho estilo capa de jornal */}
      <header className="rounded-2xl border border-slate-200/80 bg-white px-5 py-5 sm:px-7 shadow-xs">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div className="space-y-1.5 min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-slate-500 capitalize">
              <Newspaper className="h-3.5 w-3.5 text-blue-700" />
              <span>{formatHojePorExtenso()}</span>
              {ultimaAtualizacao && (
                <>
                  <span className="text-slate-300">•</span>
                  <span className="inline-flex items-center gap-1 normal-case">
                    <Clock className="h-3 w-3" />
                    Atualizado {formatDataHoraAtualizacao(ultimaAtualizacao)}
                  </span>
                </>
              )}
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
              Mundo da Psicologia
            </h1>
            <p className="text-sm text-slate-600 max-w-2xl">
              Notícias, notas oficiais e pesquisas recentes direto das fontes públicas e científicas
              — sem resumo por IA e sempre com o link da matéria original.
            </p>
          </div>

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void loadNoticias(true)}
            disabled={loading || refreshing}
            className="shrink-0 self-start sm:self-auto"
          >
            {refreshing ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <RefreshCw className="h-4 w-4" />
            )}
            Atualizar
          </Button>
        </div>

        {fontes.length > 0 && (
          <div className="mt-4 pt-3 border-t border-slate-100 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
            <span className="font-semibold text-slate-700">
              {fontes.length} {fontes.length === 1 ? 'fonte ativa' : 'fontes ativas'}
            </span>
            <span className="text-slate-300">|</span>
            <span className="leading-relaxed">
              CFP, Conselhos Regionais, universidades, agências públicas, revistas SciELO e APA
            </span>
          </div>
        )}
      </header>

      {error && (
        <Alert tone="error" title="Não foi possível atualizar agora">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span>{error}</span>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => void loadNoticias(true)}
            >
              Tentar novamente
            </Button>
          </div>
        </Alert>
      )}

      {loading ? (
        <div className="space-y-6">
          <div className="h-72 sm:h-96 rounded-2xl border border-slate-200 bg-slate-100 animate-pulse" />
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {Array.from({ length: 6 }).map((_, idx) => (
              <div
                key={idx}
                className="h-72 rounded-2xl border border-slate-200 bg-slate-100 animate-pulse"
              />
            ))}
          </div>
        </div>
      ) : noticias.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white px-6 py-12 text-center space-y-2">
          <Newspaper className="h-9 w-9 mx-auto text-slate-400" />
          <h2 className="text-base font-semibold text-slate-800">
            Nenhuma notícia disponível neste momento
          </h2>
          <p className="text-sm text-slate-500 max-w-md mx-auto">
            As fontes oficiais são consultadas algumas vezes por dia. Tente atualizar em alguns
            instantes.
          </p>
        </div>
      ) : (
        <>
          {/* Carrossel de destaques (capa) */}
          {activeSlide && (
            <section
              aria-label="Principais notícias"
              data-no-drawer-swipe="true"
              onMouseEnter={() => setCarouselPaused(true)}
              onMouseLeave={() => setCarouselPaused(false)}
              onFocus={() => setCarouselPaused(true)}
              onBlur={() => setCarouselPaused(false)}
              onTouchStart={handleCarouselTouchStart}
              onTouchMove={handleCarouselTouchMove}
              onTouchEnd={handleCarouselTouchEnd}
              className="relative overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm"
            >
              <button
                type="button"
                onClick={() => setSelectedNoticia(activeSlide)}
                className="group block w-full text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 cursor-pointer"
              >
                {activeSlideHasImg ? (
                  <div className="relative h-80 sm:h-96 lg:h-[420px] w-full overflow-hidden bg-slate-900">
                    <img
                      src={activeSlide.imagem_url ?? undefined}
                      alt={activeSlide.titulo}
                      onError={() => markImageBroken(activeSlide.id)}
                      className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-[1.02]"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/45 to-slate-950/10" />
                    <div className="absolute inset-x-0 bottom-0 p-5 sm:p-8 space-y-2.5 text-white">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="inline-flex items-center rounded-full bg-white/20 backdrop-blur-sm px-2.5 py-0.5 text-[11px] font-semibold">
                          {activeSlide.assunto}
                        </span>
                        {activeSlide.idioma === 'en' && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-amber-400/25 backdrop-blur-sm px-2.5 py-0.5 text-[11px] font-semibold text-amber-100">
                            <Globe className="h-3 w-3" />
                            Original em inglês
                          </span>
                        )}
                      </div>
                      <h2 className="text-xl sm:text-3xl font-bold leading-tight tracking-tight max-w-4xl">
                        {activeSlide.titulo}
                      </h2>
                      {activeSlide.resumo && (
                        <p className="hidden sm:block text-sm text-slate-200 line-clamp-2 max-w-3xl">
                          {activeSlide.resumo}
                        </p>
                      )}
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-200 pt-1">
                        <span className="font-semibold text-white">{activeSlide.fonte_nome}</span>
                        <span>•</span>
                        <span>{formatDataCurta(activeSlide.publicado_em)}</span>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="flex min-h-64 sm:min-h-80 flex-col justify-between bg-slate-50 p-6 sm:p-10 border-l-4 border-blue-700">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={cn(
                          'inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold ring-1',
                          getAssuntoTone(activeSlide.assunto),
                        )}
                      >
                        {activeSlide.assunto}
                      </span>
                      {activeSlide.idioma === 'en' && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-slate-200/80 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700">
                          <Globe className="h-3 w-3" />
                          Original em inglês
                        </span>
                      )}
                    </div>
                    <div className="space-y-3 py-4">
                      <h2 className="text-xl sm:text-3xl font-bold leading-tight tracking-tight text-slate-900 max-w-4xl">
                        {activeSlide.titulo}
                      </h2>
                      {activeSlide.resumo && (
                        <p className="text-sm sm:text-base text-slate-600 line-clamp-3 max-w-3xl">
                          {activeSlide.resumo}
                        </p>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
                      <span className="font-semibold text-slate-800">{activeSlide.fonte_nome}</span>
                      <span>•</span>
                      <span>{formatDataCurta(activeSlide.publicado_em)}</span>
                    </div>
                  </div>
                )}
              </button>

              {destaques.length > 1 && (
                <>
                  <button
                    type="button"
                    onClick={goPrev}
                    aria-label="Notícia anterior"
                    className="absolute left-3 top-1/2 -translate-y-1/2 inline-flex h-9 w-9 items-center justify-center rounded-full bg-white/90 text-slate-800 shadow-sm hover:bg-white transition-colors cursor-pointer"
                  >
                    <ChevronLeft className="h-5 w-5" />
                  </button>
                  <button
                    type="button"
                    onClick={goNext}
                    aria-label="Próxima notícia"
                    className="absolute right-3 top-1/2 -translate-y-1/2 inline-flex h-9 w-9 items-center justify-center rounded-full bg-white/90 text-slate-800 shadow-sm hover:bg-white transition-colors cursor-pointer"
                  >
                    <ChevronRight className="h-5 w-5" />
                  </button>
                  <div className="flex items-center justify-center gap-2 border-t border-slate-100 bg-white py-2.5">
                    {destaques.map((item, idx) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setSlideIndex(idx)}
                        aria-label={`Ver destaque ${idx + 1}: ${item.titulo}`}
                        className={cn(
                          'h-2 rounded-full transition-all cursor-pointer',
                          idx === slideIndex
                            ? 'w-7 bg-blue-700'
                            : 'w-2 bg-slate-300 hover:bg-slate-400',
                        )}
                      />
                    ))}
                  </div>
                </>
              )}
            </section>
          )}

          {/* Filtros simples por assunto (só aparecem os que têm notícia) */}
          {filtrosDisponiveis.length > 1 && (
            <div
              role="tablist"
              aria-label="Filtrar por assunto"
              className="flex flex-wrap items-center gap-2"
            >
              {['Todos', ...filtrosDisponiveis].map((cat) => {
                const active = assuntoAtivo === cat
                return (
                  <button
                    key={cat}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setAssuntoAtivo(cat)}
                    className={cn(
                      'rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer',
                      active
                        ? 'bg-blue-700 text-white shadow-xs'
                        : 'bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50 hover:text-slate-900',
                    )}
                  >
                    {cat}
                  </button>
                )
              })}
            </div>
          )}

          {/* Grade de notícias */}
          <section aria-label="Mais notícias" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {noticiasFiltradas.map((item) => {
              const hasImg = Boolean(item.imagem_url && !brokenImages[item.id])
              return (
                <article
                  key={item.id}
                  className="group flex flex-col overflow-hidden rounded-2xl border border-slate-200/80 bg-white transition-all hover:border-blue-200 hover:shadow-md"
                >
                  <button
                    type="button"
                    onClick={() => setSelectedNoticia(item)}
                    className="flex h-full flex-col text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 cursor-pointer"
                  >
                    {hasImg ? (
                      <div className="aspect-[16/10] w-full overflow-hidden bg-slate-100">
                        <img
                          src={item.imagem_url ?? undefined}
                          alt={item.titulo}
                          loading="lazy"
                          onError={() => markImageBroken(item.id)}
                          className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
                        />
                      </div>
                    ) : (
                      <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50/80 px-4 py-3">
                        <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-blue-700/10 text-[11px] font-bold text-blue-700">
                          {getSourceMonogram(item.fonte_nome)}
                        </span>
                        <span
                          className={cn(
                            'inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold ring-1',
                            getAssuntoTone(item.assunto),
                          )}
                        >
                          {item.assunto}
                        </span>
                      </div>
                    )}

                    <div className="flex flex-1 flex-col p-4 sm:p-5 gap-2.5">
                      {hasImg && (
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={cn(
                              'inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-semibold ring-1',
                              getAssuntoTone(item.assunto),
                            )}
                          >
                            {item.assunto}
                          </span>
                          {item.idioma === 'en' && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
                              <Globe className="h-2.5 w-2.5" />
                              Inglês
                            </span>
                          )}
                        </div>
                      )}

                      {!hasImg && item.idioma === 'en' && (
                        <span className="inline-flex w-fit items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
                          <Globe className="h-2.5 w-2.5" />
                          Original em inglês
                        </span>
                      )}

                      <h3 className="text-base font-bold leading-snug text-slate-900 group-hover:text-blue-700 transition-colors line-clamp-3">
                        {item.titulo}
                      </h3>

                      {item.resumo && (
                        <p className="text-sm leading-relaxed text-slate-600 line-clamp-3">
                          {item.resumo}
                        </p>
                      )}

                      <div className="mt-auto pt-3 border-t border-slate-100 flex items-center justify-between gap-2 text-xs text-slate-500">
                        <span className="truncate font-medium text-slate-700">
                          {item.fonte_nome}
                        </span>
                        <span className="shrink-0">{formatDataCurta(item.publicado_em)}</span>
                      </div>
                    </div>
                  </button>
                </article>
              )
            })}
          </section>

          <p className="text-center text-xs text-slate-400 pt-2">
            Conteúdo reproduzido apenas em formato de manchete, resumo curto e link oficial para a
            matéria completa. O GimPsique não resume nem traduz notícias com IA.
          </p>
        </>
      )}

      {/* Leitura rápida dentro do sistema */}
      {selectedNoticia && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-[2px] p-0 sm:p-4"
          onClick={() => setSelectedNoticia(null)}
          role="dialog"
          aria-modal="true"
          aria-labelledby="mundo-modal-titulo"
        >
          <div
            className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-t-2xl sm:rounded-2xl bg-white shadow-2xl border border-slate-200"
            onClick={(e) => e.stopPropagation()}
          >
            {selectedNoticia.imagem_url && !brokenImages[selectedNoticia.id] && (
              <div className="relative aspect-[16/9] w-full overflow-hidden bg-slate-100">
                <img
                  src={selectedNoticia.imagem_url}
                  alt={selectedNoticia.titulo}
                  onError={() => markImageBroken(selectedNoticia.id)}
                  className="h-full w-full object-cover"
                />
                <button
                  type="button"
                  onClick={() => setSelectedNoticia(null)}
                  aria-label="Fechar leitura"
                  className="absolute right-3 top-3 inline-flex h-9 w-9 items-center justify-center rounded-full bg-white/95 text-slate-700 shadow-sm hover:bg-white cursor-pointer"
                >
                  <X className="h-4.5 w-4.5" />
                </button>
              </div>
            )}

            <div className="p-5 sm:p-7 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={cn(
                      'inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold ring-1',
                      getAssuntoTone(selectedNoticia.assunto),
                    )}
                  >
                    {selectedNoticia.assunto}
                  </span>
                  <span className="text-xs font-semibold text-slate-700">
                    {selectedNoticia.fonte_nome}
                  </span>
                  <span className="text-xs text-slate-400">•</span>
                  <span className="text-xs text-slate-500">
                    {formatDataCurta(selectedNoticia.publicado_em)}
                  </span>
                </div>

                {(!selectedNoticia.imagem_url || brokenImages[selectedNoticia.id]) && (
                  <button
                    type="button"
                    onClick={() => setSelectedNoticia(null)}
                    aria-label="Fechar leitura"
                    className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-slate-500 hover:bg-slate-100 hover:text-slate-800 cursor-pointer"
                  >
                    <X className="h-4.5 w-4.5" />
                  </button>
                )}
              </div>

              <h2
                id="mundo-modal-titulo"
                className="text-xl sm:text-2xl font-bold leading-snug text-slate-900"
              >
                {selectedNoticia.titulo}
              </h2>

              {selectedNoticia.idioma === 'en' && (
                <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900">
                  <Globe className="h-4 w-4 shrink-0 mt-0.5 text-amber-700" />
                  <span>
                    Este título e resumo foram mantidos como entregues pela fonte oficial. A matéria
                    completa está no <strong>idioma original (inglês)</strong>.
                  </span>
                </div>
              )}

              {selectedNoticia.resumo ? (
                <p className="text-sm sm:text-base leading-relaxed text-slate-700">
                  {selectedNoticia.resumo}
                </p>
              ) : (
                <p className="text-sm text-slate-500">
                  A fonte oficial disponibilizou apenas o título e o link desta publicação.
                </p>
              )}

              <div className="pt-4 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                <a
                  href={selectedNoticia.link_original}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-800 transition-colors"
                >
                  Ler matéria completa na fonte
                  <ExternalLink className="h-4 w-4" />
                </a>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setSelectedNoticia(null)}
                >
                  Fechar
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default MundoPsicologiaPage
