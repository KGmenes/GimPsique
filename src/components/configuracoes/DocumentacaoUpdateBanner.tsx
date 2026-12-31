import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, BookOpen, X } from 'lucide-react'
import { DOC_HISTORICO, DOC_VERSION } from '@/data/documentacaoSistema'
import { neon } from '@/lib/neon'
import type { Psicologo } from '@/types/database'

/**
 * Retorna true SOMENTE para o administrador principal (ID ADM001 / super_admin).
 * Assuntos de bastidor (Asaas, Financeiro SaaS, Painel Admin, Arquitetura técnica e
 * Cibersegurança interna) só aparecem quando esta função retorna true.
 */
export function isPrincipalAdmin(
  psicologo: Psicologo | null | undefined,
  emailFallback?: string | null,
): boolean {
  if (!psicologo) return false
  const email = (psicologo.email || emailFallback || '').trim().toLowerCase()
  const isOwnerIdentity =
    psicologo.codigo_id === 'ADM001' || email === 'gimeneskevin@gmail.com'
  return psicologo.role === 'super_admin' && isOwnerIdentity
}

/**
 * Todo usuário logado pode consultar o guia de uso do sistema nas Configurações.
 * Somente o administrador principal vê os assuntos de bastidor e texto técnico completo.
 */
export function canAccessDocumentacaoSistema(
  psicologo: Psicologo | null | undefined,
  emailFallback?: string | null,
): boolean {
  if (!psicologo) return false
  if (isPrincipalAdmin(psicologo, emailFallback)) return true
  return true
}

export function DocumentacaoUpdateBanner({
  psicologo,
  userEmail,
}: {
  psicologo: Psicologo | null | undefined
  userEmail?: string | null
}) {
  // Aviso técnico de alteração na documentação interna aparece somente para o administrador principal
  const allowed = isPrincipalAdmin(psicologo, userEmail)
  const [visible, setVisible] = useState(false)

  useEffect(() => {
    if (!allowed || !psicologo?.id) {
      setVisible(false)
      return
    }
    let cancelled = false
    void neon
      .from('documentacao_leitura_admin')
      .select('ultima_versao_lida')
      .eq('psicologo_id', psicologo.id)
      .maybeSingle()
      .then(({ data }) => {
        if (cancelled) return
        if (!data || data.ultima_versao_lida !== DOC_VERSION) {
          setVisible(true)
        }
      })
    return () => {
      cancelled = true
    }
  }, [allowed, psicologo?.id])

  if (!allowed || !visible) return null

  const latest = DOC_HISTORICO[0]
  if (!latest) return null

  function handleDismiss() {
    setVisible(false)
    if (!psicologo?.id) return
    void neon.from('documentacao_leitura_admin').upsert(
      {
        psicologo_id: psicologo.id,
        ultima_versao_lida: DOC_VERSION,
        lida_em: new Date().toISOString(),
      },
      { onConflict: 'psicologo_id' },
    )
  }

  return (
    <div className="mb-4 rounded-xl border border-blue-200 bg-blue-50/90 px-4 py-3 text-sm text-blue-950 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
      <div className="flex items-start gap-2.5 min-w-0">
        <BookOpen className="h-4.5 w-4.5 shrink-0 text-blue-700 mt-0.5" />
        <div className="min-w-0">
          <p className="font-semibold text-blue-900">
            Documentação atualizada: v{latest.versao} ({latest.data})
          </p>
          <p className="text-xs text-blue-800/90 leading-relaxed">
            {latest.titulo}: {latest.resumo}
          </p>
        </div>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        <Link
          to={`/configuracoes?secao=documentacao&assunto=${encodeURIComponent(latest.assuntoId)}`}
          className="inline-flex items-center gap-1 rounded-lg bg-blue-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-800 transition-colors"
        >
          Ver assunto alterado
          <ArrowRight className="h-3.5 w-3.5" />
        </Link>
        <button
          type="button"
          onClick={handleDismiss}
          aria-label="Dispensar aviso da documentação"
          className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-blue-700 hover:bg-blue-100 cursor-pointer"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  )
}
