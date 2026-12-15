import { useEffect, useState } from 'react'
import { Check, Loader2, Sparkles } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge, Card, CardContent } from '@/components/ui/card'
import { useAuth } from '@/contexts/AuthContext'
import { neon } from '@/lib/neon'
import type { SistemaVersaoNovidade } from '@/types/database'

function normalizeItens(raw: unknown): string[] {
  if (!Array.isArray(raw)) return []
  return raw
    .map((item) => (typeof item === 'string' ? item.trim() : ''))
    .filter((item) => item.length > 0)
    .slice(0, 6)
}

export function NovidadesVersaoCard() {
  const { psicologo, refreshProfile } = useAuth()
  const [release, setRelease] = useState<SistemaVersaoNovidade | null>(null)
  const [dismissedLocally, setDismissedLocally] = useState(false)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    let active = true
    async function loadActiveRelease() {
      if (!psicologo?.id) return
      const { data, error } = await neon
        .from('sistema_versoes_novidades')
        .select('versao, titulo, itens, ativa, publicada_em, updated_at')
        .eq('ativa', true)
        .order('publicada_em', { ascending: false })
        .limit(1)
        .maybeSingle()

      if (!active || error || !data) return
      const row = data as Partial<SistemaVersaoNovidade>
      if (!row.versao || !row.titulo) return
      const itens = normalizeItens(row.itens)
      if (itens.length === 0) return

      setRelease({
        versao: row.versao,
        titulo: row.titulo,
        itens,
        ativa: true,
        publicada_em: row.publicada_em ?? new Date().toISOString(),
        updated_at: row.updated_at ?? new Date().toISOString(),
      })
    }
    void loadActiveRelease()
    return () => {
      active = false
    }
  }, [psicologo?.id])

  if (!psicologo || !release || dismissedLocally) return null
  if (psicologo.ultima_versao_novidades_vista === release.versao) return null

  async function handleEntendi() {
    if (!psicologo || !release || saving) return
    setSaving(true)
    try {
      const { error } = await neon
        .from('psicologos')
        .update({ ultima_versao_novidades_vista: release.versao })
        .eq('id', psicologo.id)

      if (!error) {
        setDismissedLocally(true)
        await refreshProfile()
      }
    } finally {
      setSaving(false)
    }
  }

  return (
    <Card className="border-blue-200/90 bg-blue-50/55 shadow-xs">
      <CardContent className="p-5 sm:p-6 space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-blue-700 text-white shadow-xs">
              <Sparkles className="h-5 w-5" />
            </div>
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-display text-base sm:text-lg font-bold text-slate-900">
                  {release.titulo}
                </h2>
                <Badge tone="blue">Versão {release.versao}</Badge>
              </div>
              <p className="text-xs sm:text-sm text-slate-600">
                Resumo rápido do que ficou mais prático no GimPsique:
              </p>
            </div>
          </div>

          <Button
            type="button"
            size="sm"
            onClick={() => void handleEntendi()}
            disabled={saving}
            className="shrink-0 self-start"
          >
            {saving ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                Salvando...
              </>
            ) : (
              <>
                <Check className="h-3.5 w-3.5" />
                Entendi
              </>
            )}
          </Button>
        </div>

        <ul className="space-y-2 pl-1">
          {release.itens.map((item) => (
            <li
              key={item}
              className="flex items-start gap-2.5 text-xs sm:text-sm text-slate-700 leading-relaxed"
            >
              <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-blue-600" />
              <span>{item}</span>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  )
}
