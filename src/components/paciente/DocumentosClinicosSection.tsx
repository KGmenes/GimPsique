import { useEffect, useMemo, useRef, useState } from 'react'
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ClipboardList,
  FileCheck2,
  FilePenLine,
  FileText,
  Loader2,
  Printer,
  RotateCcw,
  ShieldCheck,
  Sparkles,
} from 'lucide-react'
import {
  DocumentoEditorModal,
  type EditorDraftState,
} from '@/components/paciente/DocumentoEditorModal'
import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import {
  Badge,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { Input, Label, Select } from '@/components/ui/input'
import { useAuth } from '@/contexts/AuthContext'
import { usePrivacy } from '@/contexts/PrivacyContext'
import {
  AiLimitReachedError,
  buildContextoClinicoAnonimizado,
  consultarUsoMensalIA,
  createEmptyPlanoTerapeutico,
  gerarAtividadeTerapeuticaIA,
  gerarPlanoTerapeuticoIA,
  getCachedUsoMensalIA,
  parseAtividadeTerapeutica,
  parsePlanoTerapeutico,
  subscribeUsoMensalIA,
  type UsoMensalIA,
} from '@/lib/assistenteClinico'
import {
  printAtividadeTerapeutica,
  printDeclaracaoComparecimento,
  printDocumentoClinicoTexto,
  printPlanoTerapeutico,
} from '@/lib/printDocuments'
import { maskClinicalText } from '@/lib/privacy'
import { canEmitirDeclaracaoSessao } from '@/lib/sessionBilling'
import { cn, formatShortDatePtBr, formatTimePtBr } from '@/lib/utils'
import type {
  DocumentoClinico,
  Paciente,
  Sessao,
  TipoDocumentoClinico,
} from '@/types/database'

interface DocumentosClinicosSectionProps {
  paciente: Paciente
  sessoes: Sessao[]
  documentos: DocumentoClinico[]
  onDocumentSaved: () => void
}

const tipoLabels: Record<TipoDocumentoClinico, string> = {
  plano_terapeutico: 'Plano Terapêutico',
  atividade_terapeutica: 'Atividade Terapêutica',
  declaracao_comparecimento: 'Declaração de Comparecimento',
  atestado_psicologico: 'Atestado Psicológico',
  relatorio_psicologico: 'Relatório Psicológico',
  resumo_evolutivo: 'Resumo Evolutivo',
}

const LOADING_MESSAGES = [
  'Analisando contexto clínico anonimizado...',
  'Estruturando intervenções na sua abordagem...',
  'Organizando metas e atividades práticas...',
]

export function DocumentosClinicosSection({
  paciente,
  sessoes,
  documentos,
  onDocumentSaved,
}: DocumentosClinicosSectionProps) {
  const { psicologo } = useAuth()
  const { privacyMode } = usePrivacy()
  const [expandedId, setExpandedId] = useState<string | null>(null)
  const [showDeclaracaoBox, setShowDeclaracaoBox] = useState(false)
  const [declSessaoId, setDeclSessaoId] = useState('')
  const [declFinalidade, setDeclFinalidade] = useState(
    'apresentação no trabalho ou instituição de ensino',
  )

  const realizedSessions = useMemo(
    () =>
      sessoes
        .filter((s) => canEmitirDeclaracaoSessao(s))
        .sort((a, b) => new Date(b.data_hora).getTime() - new Date(a.data_hora).getTime()),
    [sessoes],
  )

  // Assistente Clínico com IA
  const [focoAdicional, setFocoAdicional] = useState('')
  const [generatingAction, setGeneratingAction] = useState<
    'plano_terapeutico' | 'atividade_terapeutica' | null
  >(null)
  const [lastFailedAction, setLastFailedAction] = useState<
    'plano_terapeutico' | 'atividade_terapeutica' | null
  >(null)
  const [loadingMsgIndex, setLoadingMsgIndex] = useState(0)
  const [aiError, setAiError] = useState<string | null>(null)
  const [usoIA, setUsoIA] = useState<UsoMensalIA | null>(() => getCachedUsoMensalIA())
  const [loadingUsoIA, setLoadingUsoIA] = useState(() => !getCachedUsoMensalIA())
  const [aiLimitMessage, setAiLimitMessage] = useState<string | null>(null)
  const generatingLockRef = useRef(false)

  const isAiLimitReached = usoIA !== null && usoIA.restantes <= 0

  // Editor modal
  const [editorOpen, setEditorOpen] = useState(false)
  const [editorDraft, setEditorDraft] = useState<EditorDraftState | null>(null)

  useEffect(() => {
    let active = true
    const unsubscribe = subscribeUsoMensalIA((nextUso) => {
      if (!active) return
      setUsoIA(nextUso)
      setLoadingUsoIA(false)
      if (nextUso.restantes > 0) {
        setAiLimitMessage(null)
      }
    })

    void consultarUsoMensalIA().then((res) => {
      if (!active) return
      if (res) {
        setUsoIA(res)
        if (res.restantes > 0) setAiLimitMessage(null)
      }
      setLoadingUsoIA(false)
    })

    return () => {
      active = false
      unsubscribe()
    }
  }, [psicologo?.id])

  useEffect(() => {
    if (!generatingAction) {
      setLoadingMsgIndex(0)
      return
    }
    setLoadingMsgIndex(0)
    const step2Timer = window.setTimeout(() => {
      setLoadingMsgIndex(1)
    }, 2800)
    const step3Timer = window.setTimeout(() => {
      setLoadingMsgIndex(2)
    }, 6500)
    return () => {
      window.clearTimeout(step2Timer)
      window.clearTimeout(step3Timer)
    }
  }, [generatingAction])

  function handleEmitirDeclaracao() {
    const chosen = realizedSessions.find((s) => s.id === (declSessaoId || realizedSessions[0]?.id))
    if (!chosen) return
    const start = new Date(chosen.data_hora)
    const end = new Date(start.getTime() + (chosen.duracao_minutos || 50) * 60_000)
    printDeclaracaoComparecimento({
      psicologo,
      paciente,
      dataSessaoIso: chosen.data_hora,
      horarioInicio: formatTimePtBr(start.toISOString()),
      horarioFim: formatTimePtBr(end.toISOString()),
      finalidade: declFinalidade,
      privacyMode,
    })
  }

  async function handleGenerateWithAI(action: 'plano_terapeutico' | 'atividade_terapeutica') {
    if (generatingLockRef.current || generatingAction) return
    if (isAiLimitReached && usoIA) {
      setAiError(null)
      setAiLimitMessage(
        usoIA.limite <= 0
          ? 'O uso do Assistente Clínico com IA está temporariamente desativado para esta conta. Fale com o administrador se precisar liberar novas gerações.'
          : `Você atingiu o limite de ${usoIA.limite} gerações do Assistente IA neste mês. Seu contador renova automaticamente no dia 1º (${usoIA.proximaRenovacao}).`,
      )
      return
    }
    generatingLockRef.current = true
    setAiError(null)
    setAiLimitMessage(null)
    setLastFailedAction(null)
    setGeneratingAction(action)

    try {
      const contexto = buildContextoClinicoAnonimizado({
        paciente,
        psicologo,
        sessoes,
        focoAdicional,
      })

      if (action === 'plano_terapeutico') {
        const plano = await gerarPlanoTerapeuticoIA(contexto)
        setEditorDraft({
          mode: 'plano_terapeutico',
          geradoPorIa: true,
          plano,
        })
      } else {
        const atividade = await gerarAtividadeTerapeuticaIA(contexto)
        setEditorDraft({
          mode: 'atividade_terapeutica',
          geradoPorIa: true,
          atividade,
        })
      }
      setEditorOpen(true)
    } catch (err) {
      if (err instanceof AiLimitReachedError) {
        if (err.uso) setUsoIA(err.uso)
        setAiLimitMessage(err.message)
        setAiError(null)
        setLastFailedAction(null)
      } else {
        setLastFailedAction(action)
        setAiError(
          err instanceof Error
            ? err.message
            : 'Não foi possível gerar com IA no momento.',
        )
      }
    } finally {
      generatingLockRef.current = false
      setGeneratingAction(null)
    }
  }

  function handleOpenManualEditor() {
    setAiError(null)
    setEditorDraft({
      mode: 'plano_terapeutico',
      geradoPorIa: false,
      plano: createEmptyPlanoTerapeutico(psicologo?.abordagem),
    })
    setEditorOpen(true)
  }

  function handlePrintSavedDocument(doc: DocumentoClinico) {
    if (doc.tipo === 'plano_terapeutico') {
      const plano = parsePlanoTerapeutico(doc.conteudo)
      if (plano) {
        printPlanoTerapeutico({ psicologo, paciente, plano, privacyMode })
        return
      }
    }
    if (doc.tipo === 'atividade_terapeutica') {
      const atividade = parseAtividadeTerapeutica(doc.conteudo)
      if (atividade) {
        printAtividadeTerapeutica({ psicologo, paciente, atividade, privacyMode })
        return
      }
    }

    const texto =
      typeof doc.conteudo?.texto === 'string'
        ? doc.conteudo.texto
        : JSON.stringify(doc.conteudo, null, 2)
    printDocumentoClinicoTexto({
      psicologo,
      paciente,
      tipoLabel: tipoLabels[doc.tipo] ?? doc.tipo,
      titulo: doc.titulo,
      texto,
      privacyMode,
    })
  }

  function renderSavedDocumentBody(doc: DocumentoClinico) {
    if (privacyMode) {
      return (
        <p className="text-xs italic text-slate-500 select-none">
          Conteúdo clínico oculto enquanto o Modo Privacidade estiver ligado.
        </p>
      )
    }
    if (doc.tipo === 'plano_terapeutico') {
      const plano = parsePlanoTerapeutico(doc.conteudo)
      if (plano) {
        return (
          <div className="space-y-4 text-xs text-slate-700">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone="blue">{plano.abordagem_utilizada}</Badge>
            </div>
            {plano.resumo_clinico && (
              <p className="leading-relaxed text-slate-700">{plano.resumo_clinico}</p>
            )}
            <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
              {[
                { label: 'Curto Prazo', items: plano.objetivos.curto_prazo },
                { label: 'Médio Prazo', items: plano.objetivos.medio_prazo },
                { label: 'Longo Prazo', items: plano.objetivos.longo_prazo },
              ].map((group) => (
                <div
                  key={group.label}
                  className="rounded-xl border border-slate-200/80 bg-white p-3"
                >
                  <p className="font-bold text-blue-900 mb-1.5">{group.label}</p>
                  <ul className="list-disc pl-4 space-y-1">
                    {group.items.map((item, idx) => (
                      <li key={idx}>{item}</li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
            {plano.fases.length > 0 && (
              <div className="space-y-2">
                <p className="font-bold text-slate-900">Fases e Intervenções</p>
                <div className="space-y-2">
                  {plano.fases.map((fase, idx) => (
                    <div
                      key={idx}
                      className="rounded-xl border border-blue-100 bg-white p-3 space-y-1"
                    >
                      <p className="font-semibold text-blue-950">{fase.fase}</p>
                      {fase.foco && <p className="text-slate-600">{fase.foco}</p>}
                      <ul className="list-disc pl-4 space-y-0.5 text-slate-700">
                        {fase.intervencoes.map((interv, j) => (
                          <li key={j}>{interv}</li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>
              </div>
            )}
            {plano.atividades_entre_sessoes.length > 0 && (
              <div className="space-y-2">
                <p className="font-bold text-slate-900">Atividades Entre Sessões</p>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {plano.atividades_entre_sessoes.map((ativ, idx) => (
                    <div
                      key={idx}
                      className="rounded-xl border border-slate-200/80 bg-white p-3 space-y-1"
                    >
                      <p className="font-semibold text-slate-900">{ativ.titulo}</p>
                      {ativ.objetivo && (
                        <p className="text-blue-800 font-medium">{ativ.objetivo}</p>
                      )}
                      <p className="text-slate-600 whitespace-pre-wrap">{ativ.instrucoes}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )
      }
    }

    if (doc.tipo === 'atividade_terapeutica') {
      const atividade = parseAtividadeTerapeutica(doc.conteudo)
      if (atividade) {
        return (
          <div className="space-y-3 text-xs text-slate-700">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone="blue">{atividade.abordagem_utilizada}</Badge>
              {atividade.frequencia_sugerida && (
                <Badge tone="slate">{atividade.frequencia_sugerida}</Badge>
              )}
            </div>
            {atividade.objetivo_clinico && (
              <p>
                <strong>Objetivo clínico:</strong> {atividade.objetivo_clinico}
              </p>
            )}
            {atividade.orientacoes_paciente && (
              <div className="rounded-xl border border-blue-100 bg-white p-3">
                <p className="font-semibold text-blue-900 mb-1">Orientações ao Paciente</p>
                <p className="whitespace-pre-wrap">{atividade.orientacoes_paciente}</p>
              </div>
            )}
            {atividade.passos.length > 0 && (
              <div className="rounded-xl border border-slate-200/80 bg-white p-3">
                <p className="font-semibold text-slate-900 mb-1">Passo a Passo</p>
                <ol className="list-decimal pl-4 space-y-1">
                  {atividade.passos.map((passo, idx) => (
                    <li key={idx}>{passo}</li>
                  ))}
                </ol>
              </div>
            )}
            {atividade.perguntas_reflexao.length > 0 && (
              <div className="rounded-xl border border-slate-200/80 bg-white p-3">
                <p className="font-semibold text-slate-900 mb-1">Perguntas de Reflexão</p>
                <ul className="list-disc pl-4 space-y-1">
                  {atividade.perguntas_reflexao.map((perg, idx) => (
                    <li key={idx}>{perg}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )
      }
    }

    if (typeof doc.conteudo?.texto === 'string') {
      return (
        <p className="whitespace-pre-wrap text-xs leading-relaxed text-slate-700">
          {doc.conteudo.texto}
        </p>
      )
    }

    return (
      <pre className="whitespace-pre-wrap break-words font-sans text-xs leading-relaxed text-slate-700">
        {JSON.stringify(doc.conteudo, null, 2)}
      </pre>
    )
  }

  return (
    <div className="space-y-6">
      {/* Banner de Ações: Assistente IA + Declaração PDF */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2 border-blue-200/80 bg-gradient-to-br from-blue-950 via-blue-800 to-blue-700 text-white">
          <CardContent className="p-6 flex flex-col justify-between h-full gap-5">
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Badge className="bg-white/15 text-blue-50 ring-white/25">
                  <Sparkles className="h-3.5 w-3.5" />
                  Gemini Clínico Anonimizado • LGPD & CFP
                </Badge>
                {usoIA ? (
                  <span
                    className={cn(
                      'inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ring-1',
                      isAiLimitReached
                        ? 'bg-amber-400/20 text-amber-100 ring-amber-300/50'
                        : usoIA.restantes <= 5
                          ? 'bg-amber-400/15 text-amber-100 ring-amber-300/35'
                          : 'bg-white/15 text-blue-50 ring-white/25',
                    )}
                    data-testid="ai-usage-counter"
                  >
                    Você usou {usoIA.usadas} de {usoIA.limite} gerações este mês
                  </span>
                ) : loadingUsoIA ? (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-xs text-blue-100/80 ring-1 ring-white/15">
                    <Loader2 className="h-3 w-3 animate-spin" />
                    Carregando limite mensal...
                  </span>
                ) : null}
              </div>
              <h3 className="font-display text-xl font-bold">Assistente Clínico com IA</h3>
              <p className="text-sm text-blue-100/90 leading-relaxed">
                Gere planos terapêuticos estruturados e atividades personalizadas alinhadas à sua
                abordagem sem enviar nome, CPF, telefone ou e-mail do paciente.
              </p>

              <div className="pt-1">
                <label
                  htmlFor="ai-foco-adicional"
                  className="block text-xs font-medium text-blue-100 mb-1.5"
                >
                  Foco ou instrução adicional para a IA (opcional, sem dados pessoais)
                </label>
                <Input
                  id="ai-foco-adicional"
                  value={focoAdicional}
                  onChange={(e) => setFocoAdicional(e.target.value)}
                  placeholder="Ex.: Foco em higiene do sono, manejo de crises de ansiedade no trabalho..."
                  className="border-white/20 bg-white/10 text-white placeholder:text-blue-200/70 focus-visible:border-white/60"
                />
              </div>
            </div>

            {generatingAction && (
              <div
                className="rounded-2xl border border-white/20 bg-white/10 px-4 py-3.5 text-sm text-white space-y-2.5"
                role="status"
                aria-live="polite"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold uppercase tracking-wide text-blue-100">
                    {generatingAction === 'plano_terapeutico'
                      ? 'Gerando Plano Terapêutico'
                      : 'Gerando Atividade para o Paciente'}
                  </span>
                  <span className="text-xs text-blue-100/90">
                    Isso pode levar até 2 minutos
                  </span>
                </div>
                <ol className="space-y-1.5 text-xs sm:text-sm">
                  {LOADING_MESSAGES.map((msg, idx) => {
                    const isDone = idx < loadingMsgIndex
                    const isCurrent = idx === loadingMsgIndex
                    return (
                      <li
                        key={msg}
                        className={
                          isCurrent
                            ? 'flex items-center gap-2 font-semibold text-white'
                            : isDone
                              ? 'flex items-center gap-2 text-emerald-200'
                              : 'flex items-center gap-2 text-blue-200/60'
                        }
                      >
                        {isDone ? (
                          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-300" />
                        ) : isCurrent ? (
                          <Loader2 className="h-4 w-4 shrink-0 animate-spin text-blue-200" />
                        ) : (
                          <span className="h-2 w-2 mx-1 shrink-0 rounded-full bg-blue-200/50" />
                        )}
                        <span>{msg}</span>
                      </li>
                    )
                  })}
                </ol>
              </div>
            )}

            {(isAiLimitReached || aiLimitMessage) && (
              <div
                className="rounded-2xl border border-amber-300/50 bg-amber-400/15 px-4 py-3.5 text-sm text-amber-50 space-y-1.5"
                role="status"
                aria-live="polite"
              >
                <p className="font-semibold text-amber-100">
                  Limite mensal do Assistente IA atingido
                </p>
                <p className="text-xs sm:text-sm text-amber-50/95 leading-relaxed">
                  {aiLimitMessage ??
                    (usoIA && usoIA.limite <= 0
                      ? 'O uso do Assistente Clínico com IA está temporariamente desativado para esta conta.'
                      : `Você usou todas as ${usoIA?.limite ?? 30} gerações disponíveis neste mês. O contador renova automaticamente no dia 1º${usoIA?.proximaRenovacao ? ` (${usoIA.proximaRenovacao})` : ''}.`)}
                </p>
                <p className="text-xs text-amber-100/85">
                  O texto que você digitou foi mantido. Você também pode usar &ldquo;Criar Documento
                  Manual&rdquo; normalmente.
                </p>
              </div>
            )}

            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-2.5">
                <Button
                  variant="secondary"
                  loading={generatingAction === 'plano_terapeutico'}
                  disabled={generatingAction === 'plano_terapeutico' || isAiLimitReached}
                  onClick={() => void handleGenerateWithAI('plano_terapeutico')}
                  className="bg-white text-blue-950 hover:bg-blue-50 font-semibold"
                >
                  {generatingAction === 'plano_terapeutico' ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Gerando...
                    </>
                  ) : (
                    <>
                      <Sparkles className="h-4 w-4 text-blue-700" />
                      Gerar Plano Terapêutico com IA
                    </>
                  )}
                </Button>

                <Button
                  variant="secondary"
                  loading={generatingAction === 'atividade_terapeutica'}
                  disabled={generatingAction === 'atividade_terapeutica' || isAiLimitReached}
                  onClick={() => void handleGenerateWithAI('atividade_terapeutica')}
                  className="bg-blue-600/80 text-white border border-white/20 hover:bg-blue-600 font-semibold"
                >
                  {generatingAction === 'atividade_terapeutica' ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Gerando...
                    </>
                  ) : (
                    <>
                      <ClipboardList className="h-4 w-4" />
                      Gerar Atividade para o Paciente
                    </>
                  )}
                </Button>

                <Button
                  variant="ghost"
                  onClick={handleOpenManualEditor}
                  className="text-blue-100 hover:bg-white/15 hover:text-white"
                >
                  <FilePenLine className="h-4 w-4" />
                  Criar Documento Manual
                </Button>
              </div>

              <p className="flex items-start gap-1.5 text-[11px] text-blue-100/85">
                <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-blue-200" />
                <span>
                  A IA atua apenas como apoio à organização clínica. Todo conteúdo gerado deve ser
                  revisado e validado pelo(a) psicólogo(a) responsável.
                </span>
              </p>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <FileCheck2 className="h-5 w-5 text-blue-700" />
              Declaração de Comparecimento (PDF)
            </CardTitle>
            <CardDescription>
              Emissão imediata em papel timbrado azul e branco com seu nome e CRP
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {realizedSessions.length === 0 ? (
              <Alert tone="warning" title="Sem sessão realizada">
                A Declaração de Comparecimento só pode ser emitida após ao menos uma sessão ser
                marcada como <strong>Realizada</strong>.
              </Alert>
            ) : !showDeclaracaoBox ? (
              <Button
                variant="outline"
                onClick={() => {
                  setDeclSessaoId(realizedSessions[0]?.id ?? '')
                  setShowDeclaracaoBox(true)
                }}
              >
                <Printer className="h-4 w-4" />
                Emitir Declaração de Comparecimento
              </Button>
            ) : (
              <div className="space-y-3 rounded-2xl border border-blue-100 bg-blue-50/40 p-4">
                <div>
                  <Label htmlFor="decl-sessao">Sessão realizada *</Label>
                  <Select
                    id="decl-sessao"
                    value={declSessaoId || realizedSessions[0]?.id || ''}
                    onChange={(e) => setDeclSessaoId(e.target.value)}
                    className="h-9 text-xs bg-white"
                  >
                    {realizedSessions.map((s) => {
                      const start = new Date(s.data_hora)
                      const end = new Date(start.getTime() + (s.duracao_minutos || 50) * 60_000)
                      return (
                        <option key={s.id} value={s.id}>
                          {formatShortDatePtBr(s.data_hora)} • {formatTimePtBr(start.toISOString())}{' '}
                          às {formatTimePtBr(end.toISOString())}
                        </option>
                      )
                    })}
                  </Select>
                </div>
                <div>
                  <Label htmlFor="decl-fin">Finalidade</Label>
                  <Input
                    id="decl-fin"
                    value={declFinalidade}
                    onChange={(e) => setDeclFinalidade(e.target.value)}
                    className="h-9 text-xs"
                  />
                </div>
                <div className="flex justify-end gap-2">
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => setShowDeclaracaoBox(false)}
                  >
                    Cancelar
                  </Button>
                  <Button size="sm" onClick={handleEmitirDeclaracao}>
                    <Printer className="h-4 w-4" />
                    Abrir PDF para Impressão
                  </Button>
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Fallback amigável em caso de falha da IA */}
      {aiError && (
        <Alert tone="error" title="Não foi possível gerar com IA no momento">
          <div className="space-y-3">
            <p>
              Não foi possível gerar com IA no momento. Deseja tentar novamente ou criar um documento
              manualmente?
            </p>
            <p className="text-xs opacity-80">Detalhe técnico: {aiError}</p>
            <div className="flex flex-wrap items-center gap-2 pt-1">
              {lastFailedAction && (
                <Button
                  size="sm"
                  variant="outline"
                  disabled={generatingAction === lastFailedAction}
                  onClick={() => void handleGenerateWithAI(lastFailedAction)}
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Tentar novamente
                </Button>
              )}
              <Button size="sm" onClick={handleOpenManualEditor}>
                <FilePenLine className="h-3.5 w-3.5" />
                Criar Manualmente
              </Button>
            </div>
          </div>
        </Alert>
      )}

      {/* Histórico de Documentos Salvos */}
      <Card>
        <CardHeader className="border-b border-slate-100 pb-4">
          <CardTitle className="flex items-center gap-2 text-base sm:text-lg">
            <FileText className="h-5 w-5 text-blue-700" />
            Histórico de Documentos e Planos ({documentos.length})
          </CardTitle>
          <CardDescription>
            Todos os planos terapêuticos, atividades e relatórios salvos no prontuário deste
            paciente
          </CardDescription>
        </CardHeader>

        <CardContent className="pt-5">
          {documentos.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-200 bg-slate-50/70 px-6 py-10 text-center">
              <FileText className="h-9 w-9 text-blue-300" />
              <p className="mt-3 text-sm font-semibold text-slate-700">
                Nenhum documento ou plano terapêutico registrado ainda
              </p>
              <p className="mt-1 max-w-md text-xs text-slate-500">
                Planos gerados manualmente ou pelo Assistente Clínico com IA ficarão organizados aqui
                por ordem cronológica.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {documentos.map((doc) => {
                const isExpanded = expandedId === doc.id
                return (
                  <div
                    key={doc.id}
                    className="rounded-2xl border border-slate-200/80 bg-white overflow-hidden"
                  >
                    <div className="flex items-center justify-between gap-3 p-4 hover:bg-blue-50/30 transition-colors">
                      <button
                        type="button"
                        onClick={() => setExpandedId(isExpanded ? null : doc.id)}
                        className="flex flex-1 min-w-0 items-center justify-between gap-3 text-left cursor-pointer"
                      >
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span
                              className={cn(
                                'font-semibold text-sm text-slate-900 truncate',
                                privacyMode && 'text-slate-400 italic select-none',
                              )}
                            >
                              {maskClinicalText(privacyMode, doc.titulo, 'Documento clínico oculto')}
                            </span>
                            <Badge tone="blue">{tipoLabels[doc.tipo] ?? doc.tipo}</Badge>
                            {doc.gerado_por_ia && (
                              <Badge tone="emerald">
                                <Sparkles className="h-3 w-3" />
                                IA
                              </Badge>
                            )}
                          </div>
                          <p className="mt-1 text-xs text-slate-500">
                            Criado em {formatShortDatePtBr(doc.created_at)}
                          </p>
                        </div>
                        {isExpanded ? (
                          <ChevronUp className="h-4 w-4 shrink-0 text-slate-400" />
                        ) : (
                          <ChevronDown className="h-4 w-4 shrink-0 text-slate-400" />
                        )}
                      </button>

                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => handlePrintSavedDocument(doc)}
                        className="shrink-0"
                      >
                        <Printer className="h-3.5 w-3.5" />
                        PDF
                      </Button>
                    </div>

                    {isExpanded && (
                      <div className="border-t border-slate-100 bg-slate-50/60 p-4">
                        {privacyMode ? (
                          <p className="text-xs italic text-slate-400 select-none">
                            Conteúdo do documento oculto (Modo Privacidade ativo). Desligue para
                            visualizar.
                          </p>
                        ) : (
                          renderSavedDocumentBody(doc)
                        )}
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Editor Interativo por Abas */}
      <DocumentoEditorModal
        open={editorOpen}
        paciente={paciente}
        initialDraft={editorDraft}
        onClose={() => setEditorOpen(false)}
        onSaved={onDocumentSaved}
      />
    </div>
  )
}
