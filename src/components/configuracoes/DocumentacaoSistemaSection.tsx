import { useEffect, useMemo, useState } from 'react'
import {
  BookOpen,
  CheckCircle2,
  ChevronDown,
  Download,
  FileDown,
  History,
  Search,
  ShieldCheck,
} from 'lucide-react'
import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Badge, Card, CardContent } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import {
  DOC_ASSUNTOS_PSICOLOGO,
  DOC_HISTORICO_PSICOLOGO,
} from '@/data/documentacaoPsicologo'
import {
  DOC_ASSUNTOS_SISTEMA,
  DOC_CIBERSEGURANCA,
  DOC_DATE,
  DOC_HISTORICO,
  DOC_VERSION,
  type DocAssunto,
} from '@/data/documentacaoSistema'
import {
  exportarPdfAssunto,
  exportarPdfCiberseguranca,
  exportarPdfCompleto,
} from '@/lib/printDocumentacao'
import { neon } from '@/lib/neon'
import { cn } from '@/lib/utils'

interface DocumentacaoSistemaSectionProps {
  psicologoId: string | null | undefined
  /** Somente true para o administrador principal (ID ADM001 / super_admin) */
  isAdminPrincipal: boolean
  initialAssuntoId?: string | null
  onMarkedRead?: () => void
}

function normalize(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
}

function topicMatchesQuery(a: DocAssunto, normQ: string): boolean {
  if (!normQ) return true
  const hay = normalize(
    [
      a.numero,
      a.categoria,
      a.titulo,
      a.resumo,
      a.oQueE,
      a.logicaPorTras,
      ...a.comoFunciona,
      ...a.nuncaPodeAcontecer,
      ...(a.pendenciasOuLimites ?? []),
      ...a.palavrasChave,
    ].join(' '),
  )
  return hay.includes(normQ)
}

export function DocumentacaoSistemaSection({
  psicologoId,
  isAdminPrincipal,
  initialAssuntoId,
  onMarkedRead,
}: DocumentacaoSistemaSectionProps) {
  const baseAssuntos = isAdminPrincipal ? DOC_ASSUNTOS_SISTEMA : DOC_ASSUNTOS_PSICOLOGO
  const baseHistorico = isAdminPrincipal ? DOC_HISTORICO : DOC_HISTORICO_PSICOLOGO

  const [search, setSearch] = useState('')
  const [openId, setOpenId] = useState<string | null>(() => {
    if (initialAssuntoId && baseAssuntos.some((a) => a.id === initialAssuntoId)) {
      return initialAssuntoId
    }
    return 'visao-geral'
  })
  const [showHistory, setShowHistory] = useState(false)
  const [markedRead, setMarkedRead] = useState(false)

  useEffect(() => {
    if (
      initialAssuntoId &&
      (baseAssuntos.some((a) => a.id === initialAssuntoId) ||
        (isAdminPrincipal && initialAssuntoId === DOC_CIBERSEGURANCA.id))
    ) {
      setOpenId(initialAssuntoId)
      const t = window.setTimeout(() => {
        document
          .getElementById(`doc-assunto-${initialAssuntoId}`)
          ?.scrollIntoView({ behavior: 'smooth', block: 'center' })
      }, 180)
      return () => window.clearTimeout(t)
    }
    return undefined
  }, [initialAssuntoId, baseAssuntos, isAdminPrincipal])

  // Registro de leitura da documentação interna apenas para o administrador principal
  useEffect(() => {
    if (!isAdminPrincipal || !psicologoId) return
    void neon
      .from('documentacao_leitura_admin')
      .upsert(
        {
          psicologo_id: psicologoId,
          ultima_versao_lida: DOC_VERSION,
          lida_em: new Date().toISOString(),
        },
        { onConflict: 'psicologo_id' },
      )
      .then(({ error }) => {
        if (!error) {
          setMarkedRead(true)
          onMarkedRead?.()
        }
      })
  }, [isAdminPrincipal, psicologoId, onMarkedRead])

  const normQuery = normalize(search.trim())
  const filteredSistema = useMemo(
    () => baseAssuntos.filter((a) => topicMatchesQuery(a, normQuery)),
    [baseAssuntos, normQuery],
  )
  const showSecurityDoc = useMemo(
    () => isAdminPrincipal && topicMatchesQuery(DOC_CIBERSEGURANCA, normQuery),
    [isAdminPrincipal, normQuery],
  )

  function renderTopicCard(assunto: DocAssunto, isSecurity = false) {
    const isOpen = openId === assunto.id || Boolean(normQuery)
    return (
      <Card
        key={assunto.id}
        id={`doc-assunto-${assunto.id}`}
        className={cn(
          'overflow-hidden transition-colors',
          isSecurity ? 'border-blue-300 bg-blue-50/20' : 'border-slate-200',
        )}
      >
        <button
          type="button"
          onClick={() => setOpenId(isOpen && !normQuery ? null : assunto.id)}
          className="flex w-full items-start justify-between gap-3 px-4 py-3.5 sm:px-5 text-left hover:bg-slate-50/80 transition-colors cursor-pointer"
        >
          <div className="flex items-start gap-3 min-w-0">
            <span
              className={cn(
                'inline-flex h-8 min-w-8 shrink-0 items-center justify-center rounded-lg px-2 text-xs font-bold',
                isSecurity ? 'bg-slate-900 text-white' : 'bg-blue-700 text-white',
              )}
            >
              {assunto.numero}
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5 mb-0.5">
                <Badge tone={isSecurity ? 'blue' : 'slate'}>{assunto.categoria}</Badge>
                {isAdminPrincipal &&
                  assunto.pendenciasOuLimites &&
                  assunto.pendenciasOuLimites.length > 0 && (
                    <Badge tone="amber">Tem pendência/limite</Badge>
                  )}
              </div>
              <h3 className="text-sm sm:text-base font-bold text-slate-900 leading-snug">
                {assunto.titulo}
              </h3>
              <p className="text-xs text-slate-600 mt-0.5">{assunto.resumo}</p>
            </div>
          </div>
          <ChevronDown
            className={cn(
              'h-4.5 w-4.5 shrink-0 text-slate-400 transition-transform mt-1',
              isOpen && 'rotate-180',
            )}
          />
        </button>

        {isOpen && (
          <CardContent className="border-t border-slate-100 bg-white space-y-4 pt-4">
            <div className="flex flex-wrap justify-end gap-2">
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() =>
                  isSecurity && isAdminPrincipal
                    ? exportarPdfCiberseguranca()
                    : exportarPdfAssunto(assunto, isAdminPrincipal)
                }
              >
                <FileDown className="h-3.5 w-3.5" />
                {isSecurity && isAdminPrincipal
                  ? 'Baixar PDF de Cibersegurança'
                  : 'Baixar PDF deste assunto'}
              </Button>
            </div>

            <div className="space-y-1">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                O que é
              </h4>
              <p className="text-sm text-slate-700 leading-relaxed">{assunto.oQueE}</p>
            </div>

            <div className="space-y-1.5">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Como funciona (passo a passo)
              </h4>
              <ol className="list-decimal pl-5 space-y-1 text-sm text-slate-700 leading-relaxed">
                {assunto.comoFunciona.map((step, i) => (
                  <li key={i}>{step}</li>
                ))}
              </ol>
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3.5 space-y-1">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-600">
                Por que funciona assim
              </h4>
              <p className="text-sm text-slate-700 leading-relaxed">{assunto.logicaPorTras}</p>
            </div>

            <div className="rounded-xl border border-rose-200 bg-rose-50/70 p-3.5 space-y-1">
              <h4 className="text-xs font-bold uppercase tracking-wider text-rose-800">
                Regras importantes
              </h4>
              <ul className="list-disc pl-5 space-y-1 text-sm text-rose-900">
                {assunto.nuncaPodeAcontecer.map((item, i) => (
                  <li key={i}>{item}</li>
                ))}
              </ul>
            </div>

            {isAdminPrincipal &&
              assunto.pendenciasOuLimites &&
              assunto.pendenciasOuLimites.length > 0 && (
                <div className="rounded-xl border border-amber-200 bg-amber-50/80 p-3.5 space-y-1">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-amber-900">
                    Pendências conhecidas e o que ainda não existe
                  </h4>
                  <ul className="list-disc pl-5 space-y-1 text-sm text-amber-950">
                    {assunto.pendenciasOuLimites.map((item, i) => (
                      <li key={i}>{item}</li>
                    ))}
                  </ul>
                </div>
              )}
          </CardContent>
        )}
      </Card>
    )
  }

  return (
    <div className="space-y-5">
      {/* Cabeçalho com versão, data e downloads */}
      <div className="rounded-2xl border border-slate-200 bg-slate-50/80 p-4 sm:p-5 space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone="blue" className="gap-1">
                <BookOpen className="h-3 w-3" />
                Versão {DOC_VERSION}
              </Badge>
              <span className="text-xs text-slate-500">Atualizada em {DOC_DATE}</span>
              {isAdminPrincipal && markedRead && (
                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700">
                  <CheckCircle2 className="h-3 w-3" />
                  Versão atual lida
                </span>
              )}
            </div>
            <p className="text-sm text-slate-600">
              {isAdminPrincipal
                ? 'Documentação completa e técnica exclusiva do administrador principal. Sem senhas, chaves, tokens, códigos de recuperação ou dados pessoais.'
                : 'Guia simples de como usar cada recurso do GimPsique no seu dia a dia. Sem dados de pacientes.'}
            </p>
          </div>

          <div className="flex flex-wrap gap-2 shrink-0">
            <Button
              type="button"
              size="sm"
              onClick={() =>
                exportarPdfCompleto({
                  assuntos: baseAssuntos,
                  historico: baseHistorico,
                  isAdmin: isAdminPrincipal,
                })
              }
            >
              <Download className="h-4 w-4" />
              {isAdminPrincipal ? 'PDF Completo' : 'Baixar Guia em PDF'}
            </Button>
            {isAdminPrincipal && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={exportarPdfCiberseguranca}
              >
                <ShieldCheck className="h-4 w-4" />
                PDF Cibersegurança
              </Button>
            )}
          </div>
        </div>

        {/* Busca + Histórico */}
        <div className="flex flex-col sm:flex-row gap-2">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={
                isAdminPrincipal
                  ? 'Buscar assunto por palavra (ex.: Receita Saúde, Thami, 2FA, backup...)'
                  : 'Buscar assunto por palavra (ex.: Agenda, Receita Saúde, Página Pública, backup...)'
              }
              className="pl-9"
            />
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setShowHistory((v) => !v)}
            className="shrink-0 h-11"
          >
            <History className="h-4 w-4" />
            Novidades ({baseHistorico.length})
          </Button>
        </div>

        {showHistory && (
          <div className="rounded-xl border border-slate-200 bg-white p-3.5 space-y-2">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
              O que mudou nas últimas versões
            </h4>
            <ul className="space-y-2 text-xs text-slate-700">
              {baseHistorico.map((h) => (
                <li
                  key={h.versao}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 border-b border-slate-100 pb-2 last:border-0 last:pb-0"
                >
                  <div>
                    <strong className="text-slate-900">
                      v{h.versao} ({h.data}), {h.titulo}:
                    </strong>{' '}
                    {h.resumo}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setSearch('')
                      setOpenId(h.assuntoId)
                      setShowHistory(false)
                      document
                        .getElementById(`doc-assunto-${h.assuntoId}`)
                        ?.scrollIntoView({ behavior: 'smooth', block: 'center' })
                    }}
                    className="shrink-0 text-blue-700 font-semibold hover:underline cursor-pointer text-left"
                  >
                    Ir ao assunto →
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>

      {/* Documento separado de Cibersegurança em destaque (somente administrador principal) */}
      {showSecurityDoc && (
        <div className="space-y-2">
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 px-1">
            Documento separado: Cibersegurança (com PDF próprio)
          </p>
          {renderTopicCard(DOC_CIBERSEGURANCA, true)}
        </div>
      )}

      {/* Assuntos visíveis para este perfil */}
      <div className="space-y-2">
        <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 px-1">
          {isAdminPrincipal
            ? `Assuntos do sistema (${filteredSistema.length} de ${baseAssuntos.length})`
            : `Guias de uso (${filteredSistema.length} de ${baseAssuntos.length})`}
        </p>
        {filteredSistema.length === 0 && !showSecurityDoc ? (
          <Alert tone="info">
            Nenhum assunto encontrado para <strong>{search}</strong>. Tente outra palavra.
          </Alert>
        ) : (
          <div className="space-y-2.5">
            {filteredSistema.map((a) => renderTopicCard(a, false))}
          </div>
        )}
      </div>
    </div>
  )
}

export default DocumentacaoSistemaSection
