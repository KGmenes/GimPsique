import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  Eye,
  EyeOff,
  Loader2,
  Newspaper,
  RefreshCw,
} from 'lucide-react'
import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Badge, Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import {
  atualizarFontesMundoAdmin,
  fetchMundoAdminPainel,
  ocultarNoticiaMundoAdmin,
  restaurarNoticiaMundoAdmin,
  type MundoFonteAdmin,
  type MundoNoticiaAdmin,
} from '@/lib/mundoPsicologiaApi'
import { cn } from '@/lib/utils'

function formatDateTimeSp(iso: string | null): string {
  if (!iso) return '—'
  const dt = new Date(iso)
  if (Number.isNaN(dt.getTime())) return '—'
  return new Intl.DateTimeFormat('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(dt)
}

export function MundoPsicologiaAdminSection() {
  const [fontes, setFontes] = useState<MundoFonteAdmin[]>([])
  const [noticias, setNoticias] = useState<MundoNoticiaAdmin[]>([])
  const [loading, setLoading] = useState(true)
  const [syncing, setSyncing] = useState(false)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [statusFilter, setStatusFilter] = useState<'todas' | 'ativa' | 'oculta_admin' | 'retirada_fonte'>('todas')
  const [error, setError] = useState<string | null>(null)
  const [feedback, setFeedback] = useState<string | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const data = await fetchMundoAdminPainel()
      setFontes(data.fontes ?? [])
      setNoticias(data.noticias ?? [])
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Não foi possível carregar o painel do jornal.',
      )
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  const fontesParadas = useMemo(
    () => fontes.filter((f) => f.ativa && Boolean(f.parou_desde)),
    [fontes],
  )
  const noticiasAtivas = useMemo(
    () => noticias.filter((n) => n.status === 'ativa').length,
    [noticias],
  )
  const noticiasFiltradas = useMemo(() => {
    if (statusFilter === 'todas') return noticias
    return noticias.filter((n) => n.status === statusFilter)
  }, [noticias, statusFilter])

  async function handleSyncNow() {
    setSyncing(true)
    setError(null)
    setFeedback(null)
    try {
      const res = await atualizarFontesMundoAdmin()
      setFeedback(
        `Atualização concluída: ${res.okCount} fonte(s) responderam bem` +
          (res.failCount > 0 ? ` e ${res.failCount} falharam (veja abaixo).` : '.'),
      )
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha ao atualizar as fontes agora.')
    } finally {
      setSyncing(false)
    }
  }

  async function handleToggleVisibility(item: MundoNoticiaAdmin) {
    setBusyId(item.id)
    setError(null)
    setFeedback(null)
    try {
      if (item.status === 'oculta_admin') {
        await restaurarNoticiaMundoAdmin(item.id)
        setFeedback('Notícia restaurada e visível novamente para todos.')
      } else {
        await ocultarNoticiaMundoAdmin(item.id, 'Retirada manualmente pelo administrador.')
        setFeedback('Notícia retirada do ar na hora para todos os usuários.')
      }
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível alterar essa notícia.')
    } finally {
      setBusyId(null)
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center gap-2 py-16 text-sm text-slate-500">
        <Loader2 className="h-4 w-4 animate-spin" />
        Carregando fontes e notícias...
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {error && <Alert tone="error">{error}</Alert>}
      {feedback && <Alert tone="success">{feedback}</Alert>}

      {fontesParadas.length > 0 && (
        <Alert tone="warning" title={`${fontesParadas.length} fonte(s) com falha de atualização`}>
          <ul className="mt-1 space-y-1 text-xs">
            {fontesParadas.map((f) => (
              <li key={f.id}>
                <strong>{f.nome}</strong> — parou desde{' '}
                <strong>{formatDateTimeSp(f.parou_desde)}</strong>
                {f.ultimo_erro ? ` (${f.ultimo_erro})` : ''}
              </li>
            ))}
          </ul>
        </Alert>
      )}

      {/* Resumo + botão de atualização */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="grid grid-cols-3 gap-3 flex-1 max-w-xl">
          <Card className="p-3.5">
            <p className="text-[11px] font-medium text-slate-500">Fontes ativas</p>
            <p className="text-xl font-bold text-slate-900">{fontes.length}</p>
          </Card>
          <Card className="p-3.5">
            <p className="text-[11px] font-medium text-slate-500">Paradas agora</p>
            <p
              className={cn(
                'text-xl font-bold',
                fontesParadas.length > 0 ? 'text-rose-600' : 'text-emerald-700',
              )}
            >
              {fontesParadas.length}
            </p>
          </Card>
          <Card className="p-3.5">
            <p className="text-[11px] font-medium text-slate-500">No ar (recentes)</p>
            <p className="text-xl font-bold text-slate-900">{noticiasAtivas}</p>
          </Card>
        </div>

        <Button
          type="button"
          onClick={() => void handleSyncNow()}
          disabled={syncing}
          className="shrink-0 self-start sm:self-center"
        >
          {syncing ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <RefreshCw className="h-4 w-4" />
          )}
          Atualizar fontes agora
        </Button>
      </div>

      {/* Lista de fontes */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Newspaper className="h-4.5 w-4.5 text-blue-700" />
            Fontes oficiais monitoradas
          </CardTitle>
          <CardDescription>
            As fontes são atualizadas automaticamente até poucas vezes por dia (sem custo extra e
            sem IA). Se uma parar, as outras continuam normalmente.
          </CardDescription>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-[11px] uppercase tracking-wider text-slate-500">
                <th className="py-2 pr-3 font-semibold">Fonte</th>
                <th className="py-2 px-2 font-semibold">Tipo / Idioma</th>
                <th className="py-2 px-2 font-semibold">Último sucesso</th>
                <th className="py-2 px-2 font-semibold">Status</th>
                <th className="py-2 pl-2 font-semibold text-right">No ar</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {fontes.map((f) => {
                const stopped = Boolean(f.parou_desde)
                return (
                  <tr key={f.id} className="hover:bg-slate-50/60">
                    <td className="py-2.5 pr-3">
                      <a
                        href={f.site_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 font-semibold text-slate-800 hover:text-blue-700"
                      >
                        {f.nome}
                        <ExternalLink className="h-3 w-3 text-slate-400" />
                      </a>
                      {stopped && f.ultimo_erro && (
                        <p className="text-[11px] text-rose-600 mt-0.5">{f.ultimo_erro}</p>
                      )}
                    </td>
                    <td className="py-2.5 px-2 text-slate-600">
                      {f.categoria} · {f.formato.toUpperCase()} · {f.idioma.toUpperCase()}
                    </td>
                    <td className="py-2.5 px-2 text-slate-600">
                      {formatDateTimeSp(f.ultimo_sucesso_em)}
                    </td>
                    <td className="py-2.5 px-2">
                      {stopped ? (
                        <Badge tone="rose" className="gap-1">
                          <AlertTriangle className="h-3 w-3" />
                          Parou {formatDateTimeSp(f.parou_desde)}
                        </Badge>
                      ) : f.ultimo_sucesso_em ? (
                        <Badge tone="emerald" className="gap-1">
                          <CheckCircle2 className="h-3 w-3" />
                          Ativa
                        </Badge>
                      ) : (
                        <Badge tone="slate">Aguardando</Badge>
                      )}
                    </td>
                    <td className="py-2.5 pl-2 text-right font-semibold text-slate-700">
                      {f.itens_ativos}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </CardContent>
      </Card>

      {/* Moderação manual de notícias */}
      <Card>
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle className="text-base">Notícias recentes e moderação</CardTitle>
            <CardDescription>
              Tire do ar manualmente qualquer matéria — ela desaparece na hora para todos os
              psicólogos e não volta nas próximas atualizações.
            </CardDescription>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                ['todas', 'Todas'],
                ['ativa', 'No ar'],
                ['oculta_admin', 'Ocultas'],
                ['retirada_fonte', 'Retiradas pela fonte'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setStatusFilter(key)}
                className={cn(
                  'rounded-full px-3 py-1 text-xs font-semibold transition-colors cursor-pointer',
                  statusFilter === key
                    ? 'bg-blue-700 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200',
                )}
              >
                {label}
              </button>
            ))}
          </div>
        </CardHeader>
        <CardContent className="space-y-2">
          {noticiasFiltradas.length === 0 ? (
            <p className="text-sm text-slate-500 py-4 text-center">
              Nenhuma notícia nesse filtro.
            </p>
          ) : (
            noticiasFiltradas.map((n) => (
              <div
                key={n.id}
                className={cn(
                  'flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border px-3.5 py-3',
                  n.status === 'ativa'
                    ? 'border-slate-200 bg-white'
                    : 'border-slate-200/80 bg-slate-50/80',
                )}
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {n.status === 'ativa' && <Badge tone="emerald">No ar</Badge>}
                    {n.status === 'oculta_admin' && <Badge tone="rose">Oculta por admin</Badge>}
                    {n.status === 'retirada_fonte' && (
                      <Badge tone="amber">Retirada pela fonte</Badge>
                    )}
                    <span className="text-xs font-medium text-slate-600">{n.fonte_nome}</span>
                    <span className="text-xs text-slate-400">•</span>
                    <span className="text-xs text-slate-500">
                      {formatDateTimeSp(n.publicado_em)}
                    </span>
                  </div>
                  <a
                    href={n.link_original}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-sm font-semibold text-slate-900 hover:text-blue-700"
                  >
                    <span className="truncate max-w-2xl">{n.titulo}</span>
                    <ExternalLink className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                  </a>
                </div>

                {n.status !== 'retirada_fonte' && (
                  <Button
                    type="button"
                    size="sm"
                    variant={n.status === 'oculta_admin' ? 'outline' : 'danger'}
                    disabled={busyId === n.id}
                    onClick={() => void handleToggleVisibility(n)}
                    className="shrink-0 self-start sm:self-center"
                  >
                    {busyId === n.id ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : n.status === 'oculta_admin' ? (
                      <Eye className="h-3.5 w-3.5" />
                    ) : (
                      <EyeOff className="h-3.5 w-3.5" />
                    )}
                    {n.status === 'oculta_admin' ? 'Restaurar' : 'Tirar do ar'}
                  </Button>
                )}
              </div>
            ))
          )}
        </CardContent>
      </Card>
    </div>
  )
}
