import { useEffect, useMemo, useRef, useState } from 'react'
import {
  CheckCircle2,
  ClipboardList,
  EyeOff,
  FileText,
  Layers,
  Loader2,
  Plus,
  Printer,
  Save,
  ShieldCheck,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react'
import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/card'
import { Input, Label, Select, Textarea } from '@/components/ui/input'
import { useAuth } from '@/contexts/AuthContext'
import { usePrivacy } from '@/contexts/PrivacyContext'
import {
  createEmptyAtividadeTerapeutica,
  createEmptyPlanoTerapeutico,
} from '@/lib/assistenteClinico'
import { neon } from '@/lib/neon'
import {
  printAtividadeTerapeutica,
  printDocumentoClinicoTexto,
  printPlanoTerapeutico,
} from '@/lib/printDocuments'
import { maskPatientName } from '@/lib/privacy'
import { cn } from '@/lib/utils'
import type {
  AtividadeTerapeuticaConteudo,
  PlanoTerapeuticoConteudo,
} from '@/types/assistente'
import type { Paciente, TipoDocumentoClinico } from '@/types/database'

export type EditorDraftState =
  | {
      mode: 'plano_terapeutico'
      geradoPorIa: boolean
      plano: PlanoTerapeuticoConteudo
    }
  | {
      mode: 'atividade_terapeutica'
      geradoPorIa: boolean
      atividade: AtividadeTerapeuticaConteudo
    }
  | {
      mode: 'manual_texto'
      geradoPorIa: false
      tipo: Exclude<TipoDocumentoClinico, 'plano_terapeutico' | 'atividade_terapeutica'>
      titulo: string
      texto: string
    }

interface DocumentoEditorModalProps {
  open: boolean
  paciente: Paciente
  initialDraft: EditorDraftState | null
  onClose: () => void
  onSaved: () => void
}

type PlanoTab = 'visao_geral' | 'fases' | 'atividades'

const manualTipoLabels: Record<
  Exclude<TipoDocumentoClinico, 'plano_terapeutico' | 'atividade_terapeutica'>,
  string
> = {
  relatorio_psicologico: 'Relatório Psicológico',
  resumo_evolutivo: 'Resumo Evolutivo',
  atestado_psicologico: 'Atestado Psicológico',
  declaracao_comparecimento: 'Declaração de Comparecimento',
}

export function DocumentoEditorModal({
  open,
  paciente,
  initialDraft,
  onClose,
  onSaved,
}: DocumentoEditorModalProps) {
  const { psicologo } = useAuth()
  const { privacyMode, setPrivacyMode } = usePrivacy()

  const [mode, setMode] = useState<'plano_terapeutico' | 'atividade_terapeutica' | 'manual_texto'>(
    'plano_terapeutico',
  )
  const [geradoPorIa, setGeradoPorIa] = useState(false)
  const [planoTab, setPlanoTab] = useState<PlanoTab>('visao_geral')

  const [plano, setPlano] = useState<PlanoTerapeuticoConteudo>(() =>
    createEmptyPlanoTerapeutico(psicologo?.abordagem),
  )
  const [atividade, setAtividade] = useState<AtividadeTerapeuticaConteudo>(() =>
    createEmptyAtividadeTerapeutica(psicologo?.abordagem),
  )
  const [manualTipo, setManualTipo] =
    useState<Exclude<TipoDocumentoClinico, 'plano_terapeutico' | 'atividade_terapeutica'>>(
      'relatorio_psicologico',
    )
  const [manualTitulo, setManualTitulo] = useState('')
  const [manualTexto, setManualTexto] = useState('')

  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [confirmDiscardOpen, setConfirmDiscardOpen] = useState(false)
  const initialSnapshotRef = useRef<string>('')

  useEffect(() => {
    if (!open || !initialDraft) return
    setError(null)
    setConfirmDiscardOpen(false)
    setPlanoTab('visao_geral')
    setMode(initialDraft.mode)
    setGeradoPorIa(initialDraft.geradoPorIa)

    if (initialDraft.mode === 'plano_terapeutico') {
      setPlano(initialDraft.plano)
      initialSnapshotRef.current = JSON.stringify({
        mode: initialDraft.mode,
        plano: initialDraft.plano,
      })
    } else if (initialDraft.mode === 'atividade_terapeutica') {
      setAtividade(initialDraft.atividade)
      initialSnapshotRef.current = JSON.stringify({
        mode: initialDraft.mode,
        atividade: initialDraft.atividade,
      })
    } else {
      setManualTipo(initialDraft.tipo)
      setManualTitulo(initialDraft.titulo)
      setManualTexto(initialDraft.texto)
      initialSnapshotRef.current = JSON.stringify({
        mode: initialDraft.mode,
        manualTipo: initialDraft.tipo,
        manualTitulo: initialDraft.titulo,
        manualTexto: initialDraft.texto,
      })
    }
  }, [open, initialDraft])

  const isDirty = useMemo(() => {
    if (!open || !initialSnapshotRef.current) return false
    const current =
      mode === 'plano_terapeutico'
        ? JSON.stringify({ mode, plano })
        : mode === 'atividade_terapeutica'
          ? JSON.stringify({ mode, atividade })
          : JSON.stringify({ mode, manualTipo, manualTitulo, manualTexto })
    return current !== initialSnapshotRef.current
  }, [open, mode, plano, atividade, manualTipo, manualTitulo, manualTexto])

  function handleRequestClose() {
    if (isDirty && !saving) {
      setConfirmDiscardOpen(true)
      return
    }
    onClose()
  }

  if (!open || !initialDraft) return null

  function updateObjetivoList(
    horizon: 'curto_prazo' | 'medio_prazo' | 'longo_prazo',
    index: number,
    value: string,
  ) {
    setPlano((prev) => ({
      ...prev,
      objetivos: {
        ...prev.objetivos,
        [horizon]: prev.objetivos[horizon].map((item, idx) => (idx === index ? value : item)),
      },
    }))
  }

  function addObjetivo(horizon: 'curto_prazo' | 'medio_prazo' | 'longo_prazo') {
    setPlano((prev) => ({
      ...prev,
      objetivos: {
        ...prev.objetivos,
        [horizon]: [...prev.objetivos[horizon], ''],
      },
    }))
  }

  function removeObjetivo(horizon: 'curto_prazo' | 'medio_prazo' | 'longo_prazo', index: number) {
    setPlano((prev) => ({
      ...prev,
      objetivos: {
        ...prev.objetivos,
        [horizon]: prev.objetivos[horizon].filter((_, idx) => idx !== index),
      },
    }))
  }

  function handlePrintPreview() {
    if (mode === 'plano_terapeutico') {
      printPlanoTerapeutico({ psicologo, paciente, plano, privacyMode })
      return
    }
    if (mode === 'atividade_terapeutica') {
      printAtividadeTerapeutica({ psicologo, paciente, atividade, privacyMode })
      return
    }
    printDocumentoClinicoTexto({
      psicologo,
      paciente,
      tipoLabel: manualTipoLabels[manualTipo],
      titulo: manualTitulo || manualTipoLabels[manualTipo],
      texto: manualTexto,
      privacyMode,
    })
  }

  async function handleSave() {
    setError(null)

    let tipo: TipoDocumentoClinico
    let titulo: string
    let conteudo: Record<string, unknown>

    if (mode === 'plano_terapeutico') {
      const cleanPlano: PlanoTerapeuticoConteudo = {
        ...plano,
        titulo: plano.titulo.trim() || 'Plano Terapêutico',
        abordagem_utilizada:
          plano.abordagem_utilizada.trim() || psicologo?.abordagem || 'Psicologia Clínica',
        resumo_clinico: plano.resumo_clinico.trim(),
        objetivos: {
          curto_prazo: plano.objetivos.curto_prazo.map((s) => s.trim()).filter(Boolean),
          medio_prazo: plano.objetivos.medio_prazo.map((s) => s.trim()).filter(Boolean),
          longo_prazo: plano.objetivos.longo_prazo.map((s) => s.trim()).filter(Boolean),
        },
        fases: plano.fases
          .map((f) => ({
            fase: f.fase.trim(),
            foco: f.foco.trim(),
            intervencoes: f.intervencoes.map((i) => i.trim()).filter(Boolean),
          }))
          .filter((f) => f.fase || f.foco || f.intervencoes.length > 0),
        atividades_entre_sessoes: plano.atividades_entre_sessoes
          .map((a) => ({
            titulo: a.titulo.trim(),
            objetivo: a.objetivo.trim(),
            instrucoes: a.instrucoes.trim(),
          }))
          .filter((a) => a.titulo || a.instrucoes),
        indicadores_progresso: plano.indicadores_progresso.map((s) => s.trim()).filter(Boolean),
      }
      tipo = 'plano_terapeutico'
      titulo = cleanPlano.titulo
      conteudo = cleanPlano as unknown as Record<string, unknown>
    } else if (mode === 'atividade_terapeutica') {
      const cleanAtividade: AtividadeTerapeuticaConteudo = {
        ...atividade,
        titulo: atividade.titulo.trim() || 'Atividade Terapêutica',
        abordagem_utilizada:
          atividade.abordagem_utilizada.trim() || psicologo?.abordagem || 'Psicologia Clínica',
        objetivo_clinico: atividade.objetivo_clinico.trim(),
        orientacoes_paciente: atividade.orientacoes_paciente.trim(),
        passos: atividade.passos.map((s) => s.trim()).filter(Boolean),
        perguntas_reflexao: atividade.perguntas_reflexao.map((s) => s.trim()).filter(Boolean),
        frequencia_sugerida: atividade.frequencia_sugerida.trim(),
        observacoes_psicologo: atividade.observacoes_psicologo.trim(),
      }
      tipo = 'atividade_terapeutica'
      titulo = cleanAtividade.titulo
      conteudo = cleanAtividade as unknown as Record<string, unknown>
    } else {
      if (!manualTitulo.trim() || !manualTexto.trim()) {
        setError('Preencha o título e o conteúdo do documento antes de salvar.')
        return
      }
      tipo = manualTipo
      titulo = manualTitulo.trim()
      conteudo = {
        titulo: manualTitulo.trim(),
        texto: manualTexto.trim(),
        abordagem_utilizada: psicologo?.abordagem || 'Psicologia Clínica',
      }
    }

    setSaving(true)
    try {
      const { error: insertErr } = await neon.from('documentos_clinicos').insert({
        ...(psicologo?.id ? { psicologo_id: psicologo.id } : {}),
        paciente_id: paciente.id,
        tipo,
        titulo,
        conteudo,
        gerado_por_ia: geradoPorIa,
      })

      if (insertErr) throw new Error(insertErr.message)
      onSaved()
      onClose()
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Não foi possível salvar o documento no prontuário.',
      )
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-3 sm:p-5 backdrop-blur-[2px]">
      <div className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between gap-4 border-b border-slate-100 bg-gradient-to-r from-blue-950 via-blue-800 to-blue-700 px-6 py-4 text-white">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/15">
              {geradoPorIa ? <Sparkles className="h-5 w-5" /> : <FileText className="h-5 w-5" />}
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-display text-lg font-bold leading-tight truncate">
                  {mode === 'plano_terapeutico'
                    ? 'Editor de Plano Terapêutico'
                    : mode === 'atividade_terapeutica'
                      ? 'Editor de Atividade para o Paciente'
                      : 'Novo Documento Clínico Manual'}
                </h2>
                {geradoPorIa && (
                  <Badge className="bg-emerald-400/20 text-emerald-100 ring-emerald-300/30">
                    <Sparkles className="h-3 w-3" />
                    Rascunho IA
                  </Badge>
                )}
              </div>
              <p className="text-xs text-blue-100 truncate">
                Revise, edite livremente e salve no histórico de{' '}
                {maskPatientName(privacyMode, paciente.nome)}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleRequestClose}
            className="rounded-xl p-1.5 text-blue-100 hover:bg-white/15 hover:text-white cursor-pointer"
            aria-label="Fechar editor"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {confirmDiscardOpen && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-200 bg-amber-50 px-6 py-3 text-xs text-amber-950">
            <span className="font-semibold">
              Você tem alterações não salvas neste documento. Descartar e fechar?
            </span>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => setConfirmDiscardOpen(false)}
                className="bg-white"
              >
                Continuar editando
              </Button>
              <Button
                type="button"
                size="sm"
                onClick={() => {
                  setConfirmDiscardOpen(false)
                  onClose()
                }}
                className="bg-rose-600 text-white hover:bg-rose-700"
              >
                Descartar e fechar
              </Button>
            </div>
          </div>
        )}

        {privacyMode ? (
          <div className="flex flex-1 flex-col items-center justify-center p-8 text-center space-y-4">
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-blue-50 text-blue-700">
              <EyeOff className="h-7 w-7" />
            </div>
            <div className="max-w-md space-y-1.5">
              <h3 className="font-display text-base font-bold text-slate-900">
                Editor de documento protegido pelo Modo Privacidade
              </h3>
              <p className="text-sm text-slate-600">
                Para evitar exposição acidental de dados clínicos na tela, o conteúdo do documento
                não é renderizado enquanto o Modo Privacidade estiver ligado.
              </p>
            </div>
            <div className="flex flex-wrap justify-center gap-2">
              <Button type="button" variant="outline" onClick={handleRequestClose}>
                Fechar
              </Button>
              <Button type="button" onClick={() => setPrivacyMode(false)}>
                Desligar Modo Privacidade para editar
              </Button>
            </div>
          </div>
        ) : (
        <>

        {/* Seletor de tipo quando criado manualmente */}
        {!geradoPorIa && (
          <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 bg-slate-50 px-6 py-3">
            <span className="text-xs font-semibold text-slate-600 mr-1">Modelo do documento:</span>
            {(
              [
                { id: 'plano_terapeutico', label: 'Plano Terapêutico' },
                { id: 'atividade_terapeutica', label: 'Atividade para Paciente' },
                { id: 'manual_texto', label: 'Relatório / Atestado / Resumo' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setMode(opt.id)}
                className={cn(
                  'rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer',
                  mode === opt.id
                    ? 'bg-blue-700 text-white'
                    : 'bg-white border border-slate-200 text-slate-600 hover:border-blue-300',
                )}
              >
                {opt.label}
              </button>
            ))}
          </div>
        )}

        {/* Abas do Editor de Plano Terapêutico */}
        {mode === 'plano_terapeutico' && (
          <div className="flex flex-wrap gap-2 border-b border-slate-100 bg-white px-6 py-3">
            {(
              [
                { id: 'visao_geral', label: 'Visão Geral & Metas', icon: CheckCircle2 },
                {
                  id: 'fases',
                  label: `Fases & Intervenções (${plano.fases.length})`,
                  icon: Layers,
                },
                {
                  id: 'atividades',
                  label: `Atividades para o Paciente (${plano.atividades_entre_sessoes.length})`,
                  icon: ClipboardList,
                },
              ] as const
            ).map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => setPlanoTab(id)}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition-all cursor-pointer',
                  planoTab === id
                    ? 'bg-blue-700 text-white shadow-xs'
                    : 'bg-slate-100 text-slate-600 hover:bg-blue-50 hover:text-blue-800',
                )}
              >
                <Icon className="h-3.5 w-3.5" />
                {label}
              </button>
            ))}
          </div>
        )}

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
          {/* Aviso ético obrigatório */}
          <div className="flex items-start gap-2.5 rounded-2xl border border-blue-200 bg-blue-50/70 px-4 py-3 text-xs text-blue-950">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-blue-700" />
            <p>
              <strong>Aviso ético (CFP / LGPD):</strong> A IA atua apenas como apoio à organização
              clínica. Todo conteúdo gerado deve ser revisado e validado pelo(a) psicólogo(a)
              responsável.
            </p>
          </div>

          {error && (
            <Alert tone="error" title="Não foi possível salvar">
              {error}
            </Alert>
          )}

          {/* MODO 1: PLANO TERAPÊUTICO */}
          {mode === 'plano_terapeutico' && planoTab === 'visao_geral' && (
            <div className="space-y-5">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <Label htmlFor="plano-titulo">Título do Plano</Label>
                  <Input
                    id="plano-titulo"
                    value={plano.titulo}
                    onChange={(e) => setPlano((prev) => ({ ...prev, titulo: e.target.value }))}
                  />
                </div>
                <div>
                  <Label htmlFor="plano-abordagem">Abordagem Utilizada</Label>
                  <Input
                    id="plano-abordagem"
                    value={plano.abordagem_utilizada}
                    onChange={(e) =>
                      setPlano((prev) => ({ ...prev, abordagem_utilizada: e.target.value }))
                    }
                  />
                </div>
              </div>

              <div>
                <Label htmlFor="plano-resumo">Resumo Clínico</Label>
                <Textarea
                  id="plano-resumo"
                  rows={3}
                  value={plano.resumo_clinico}
                  onChange={(e) =>
                    setPlano((prev) => ({ ...prev, resumo_clinico: e.target.value }))
                  }
                  placeholder="Síntese objetiva do foco terapêutico inicial..."
                />
              </div>

              <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
                {(
                  [
                    { key: 'curto_prazo', label: 'Metas de Curto Prazo' },
                    { key: 'medio_prazo', label: 'Metas de Médio Prazo' },
                    { key: 'longo_prazo', label: 'Metas de Longo Prazo' },
                  ] as const
                ).map(({ key, label }) => (
                  <div
                    key={key}
                    className="rounded-2xl border border-slate-200 bg-slate-50/60 p-4 space-y-2.5"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold uppercase tracking-wide text-blue-900">
                        {label}
                      </span>
                      <button
                        type="button"
                        onClick={() => addObjetivo(key)}
                        className="inline-flex items-center gap-1 rounded-lg bg-white border border-blue-200 px-2 py-1 text-[11px] font-semibold text-blue-700 hover:bg-blue-50 cursor-pointer"
                      >
                        <Plus className="h-3 w-3" />
                        Item
                      </button>
                    </div>
                    <div className="space-y-2">
                      {plano.objetivos[key].map((item, idx) => (
                        <div key={`${key}-${idx}`} className="flex items-start gap-1.5">
                          <Textarea
                            rows={2}
                            value={item}
                            onChange={(e) => updateObjetivoList(key, idx, e.target.value)}
                            className="bg-white text-xs min-h-[54px]"
                          />
                          <button
                            type="button"
                            onClick={() => removeObjetivo(key, idx)}
                            className="mt-1 rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                            aria-label="Remover meta"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>

              {/* Indicadores de progresso */}
              <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-2.5">
                <div className="flex items-center justify-between">
                  <Label className="mb-0">Indicadores de Progresso</Label>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      setPlano((prev) => ({
                        ...prev,
                        indicadores_progresso: [...prev.indicadores_progresso, ''],
                      }))
                    }
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Adicionar indicador
                  </Button>
                </div>
                <div className="space-y-2">
                  {plano.indicadores_progresso.map((ind, idx) => (
                    <div key={`ind-${idx}`} className="flex items-center gap-2">
                      <Input
                        value={ind}
                        onChange={(e) =>
                          setPlano((prev) => ({
                            ...prev,
                            indicadores_progresso: prev.indicadores_progresso.map((v, i) =>
                              i === idx ? e.target.value : v,
                            ),
                          }))
                        }
                        placeholder="Ex.: Redução da frequência de crises de ansiedade"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setPlano((prev) => ({
                            ...prev,
                            indicadores_progresso: prev.indicadores_progresso.filter(
                              (_, i) => i !== idx,
                            ),
                          }))
                        }
                        className="rounded-lg p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                        aria-label="Remover indicador"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {mode === 'plano_terapeutico' && planoTab === 'fases' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <p className="text-xs text-slate-500">
                  Edite as etapas do processo terapêutico e suas intervenções técnicas.
                </p>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    setPlano((prev) => ({
                      ...prev,
                      fases: [
                        ...prev.fases,
                        {
                          fase: `Fase ${prev.fases.length + 1} — Nova Etapa`,
                          foco: '',
                          intervencoes: [''],
                        },
                      ],
                    }))
                  }
                >
                  <Plus className="h-3.5 w-3.5" />
                  Adicionar Fase
                </Button>
              </div>

              {plano.fases.map((fase, fIdx) => (
                <div
                  key={`fase-${fIdx}`}
                  className="rounded-2xl border border-blue-100 bg-slate-50/70 p-4 space-y-3"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex-1 grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div>
                        <Label>Nome da Fase</Label>
                        <Input
                          value={fase.fase}
                          className="bg-white"
                          onChange={(e) =>
                            setPlano((prev) => ({
                              ...prev,
                              fases: prev.fases.map((item, idx) =>
                                idx === fIdx ? { ...item, fase: e.target.value } : item,
                              ),
                            }))
                          }
                        />
                      </div>
                      <div>
                        <Label>Foco Clínico</Label>
                        <Input
                          value={fase.foco}
                          className="bg-white"
                          onChange={(e) =>
                            setPlano((prev) => ({
                              ...prev,
                              fases: prev.fases.map((item, idx) =>
                                idx === fIdx ? { ...item, foco: e.target.value } : item,
                              ),
                            }))
                          }
                        />
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setPlano((prev) => ({
                          ...prev,
                          fases: prev.fases.filter((_, idx) => idx !== fIdx),
                        }))
                      }
                      className="mt-6 rounded-lg p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                      aria-label="Remover fase"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>

                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-slate-700">Intervenções</span>
                      <button
                        type="button"
                        onClick={() =>
                          setPlano((prev) => ({
                            ...prev,
                            fases: prev.fases.map((item, idx) =>
                              idx === fIdx
                                ? { ...item, intervencoes: [...item.intervencoes, ''] }
                                : item,
                            ),
                          }))
                        }
                        className="inline-flex items-center gap-1 text-xs font-semibold text-blue-700 hover:underline cursor-pointer"
                      >
                        <Plus className="h-3 w-3" />
                        Adicionar intervenção
                      </button>
                    </div>
                    {fase.intervencoes.map((interv, iIdx) => (
                      <div key={`interv-${fIdx}-${iIdx}`} className="flex items-center gap-2">
                        <Input
                          value={interv}
                          className="bg-white text-xs"
                          onChange={(e) =>
                            setPlano((prev) => ({
                              ...prev,
                              fases: prev.fases.map((item, idx) =>
                                idx === fIdx
                                  ? {
                                      ...item,
                                      intervencoes: item.intervencoes.map((v, j) =>
                                        j === iIdx ? e.target.value : v,
                                      ),
                                    }
                                  : item,
                              ),
                            }))
                          }
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setPlano((prev) => ({
                              ...prev,
                              fases: prev.fases.map((item, idx) =>
                                idx === fIdx
                                  ? {
                                      ...item,
                                      intervencoes: item.intervencoes.filter((_, j) => j !== iIdx),
                                    }
                                  : item,
                              ),
                            }))
                          }
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                          aria-label="Remover intervenção"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}

          {mode === 'plano_terapeutico' && planoTab === 'atividades' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <p className="text-xs text-slate-500">
                  Exercícios práticos entre sessões que também constarão na exportação em PDF.
                </p>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    setPlano((prev) => ({
                      ...prev,
                      atividades_entre_sessoes: [
                        ...prev.atividades_entre_sessoes,
                        { titulo: '', objetivo: '', instrucoes: '' },
                      ],
                    }))
                  }
                >
                  <Plus className="h-3.5 w-3.5" />
                  Adicionar Atividade
                </Button>
              </div>

              {plano.atividades_entre_sessoes.map((ativ, aIdx) => (
                <div
                  key={`ativ-${aIdx}`}
                  className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 space-y-3"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex-1 grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div>
                        <Label>Título da Atividade</Label>
                        <Input
                          value={ativ.titulo}
                          className="bg-white"
                          onChange={(e) =>
                            setPlano((prev) => ({
                              ...prev,
                              atividades_entre_sessoes: prev.atividades_entre_sessoes.map(
                                (item, idx) =>
                                  idx === aIdx ? { ...item, titulo: e.target.value } : item,
                              ),
                            }))
                          }
                        />
                      </div>
                      <div>
                        <Label>Objetivo</Label>
                        <Input
                          value={ativ.objetivo}
                          className="bg-white"
                          onChange={(e) =>
                            setPlano((prev) => ({
                              ...prev,
                              atividades_entre_sessoes: prev.atividades_entre_sessoes.map(
                                (item, idx) =>
                                  idx === aIdx ? { ...item, objetivo: e.target.value } : item,
                              ),
                            }))
                          }
                        />
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setPlano((prev) => ({
                          ...prev,
                          atividades_entre_sessoes: prev.atividades_entre_sessoes.filter(
                            (_, idx) => idx !== aIdx,
                          ),
                        }))
                      }
                      className="mt-6 rounded-lg p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                      aria-label="Remover atividade"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                  <div>
                    <Label>Instruções para o Paciente</Label>
                    <Textarea
                      rows={3}
                      value={ativ.instrucoes}
                      className="bg-white"
                      onChange={(e) =>
                        setPlano((prev) => ({
                          ...prev,
                          atividades_entre_sessoes: prev.atividades_entre_sessoes.map((item, idx) =>
                            idx === aIdx ? { ...item, instrucoes: e.target.value } : item,
                          ),
                        }))
                      }
                    />
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* MODO 2: ATIVIDADE TERAPÊUTICA PERSONALIZADA */}
          {mode === 'atividade_terapeutica' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <Label htmlFor="ativ-titulo">Título da Atividade</Label>
                  <Input
                    id="ativ-titulo"
                    value={atividade.titulo}
                    onChange={(e) => setAtividade((prev) => ({ ...prev, titulo: e.target.value }))}
                  />
                </div>
                <div>
                  <Label htmlFor="ativ-freq">Frequência Sugerida</Label>
                  <Input
                    id="ativ-freq"
                    value={atividade.frequencia_sugerida}
                    onChange={(e) =>
                      setAtividade((prev) => ({ ...prev, frequencia_sugerida: e.target.value }))
                    }
                  />
                </div>
              </div>

              <div>
                <Label htmlFor="ativ-obj">Objetivo Clínico</Label>
                <Input
                  id="ativ-obj"
                  value={atividade.objetivo_clinico}
                  onChange={(e) =>
                    setAtividade((prev) => ({ ...prev, objetivo_clinico: e.target.value }))
                  }
                />
              </div>

              <div>
                <Label htmlFor="ativ-orient">Orientações para o Paciente</Label>
                <Textarea
                  id="ativ-orient"
                  rows={3}
                  value={atividade.orientacoes_paciente}
                  onChange={(e) =>
                    setAtividade((prev) => ({ ...prev, orientacoes_paciente: e.target.value }))
                  }
                />
              </div>

              <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 space-y-2.5">
                <div className="flex items-center justify-between">
                  <Label className="mb-0">Passo a Passo</Label>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      setAtividade((prev) => ({ ...prev, passos: [...prev.passos, ''] }))
                    }
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Passo
                  </Button>
                </div>
                {atividade.passos.map((passo, idx) => (
                  <div key={`passo-${idx}`} className="flex items-center gap-2">
                    <span className="text-xs font-bold text-blue-700 w-5">{idx + 1}.</span>
                    <Input
                      value={passo}
                      className="bg-white"
                      onChange={(e) =>
                        setAtividade((prev) => ({
                          ...prev,
                          passos: prev.passos.map((v, i) => (i === idx ? e.target.value : v)),
                        }))
                      }
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setAtividade((prev) => ({
                          ...prev,
                          passos: prev.passos.filter((_, i) => i !== idx),
                        }))
                      }
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                ))}
              </div>

              <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 space-y-2.5">
                <div className="flex items-center justify-between">
                  <Label className="mb-0">Perguntas de Reflexão (para o PDF do paciente)</Label>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      setAtividade((prev) => ({
                        ...prev,
                        perguntas_reflexao: [...prev.perguntas_reflexao, ''],
                      }))
                    }
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Pergunta
                  </Button>
                </div>
                {atividade.perguntas_reflexao.map((perg, idx) => (
                  <div key={`perg-${idx}`} className="flex items-center gap-2">
                    <Input
                      value={perg}
                      className="bg-white"
                      onChange={(e) =>
                        setAtividade((prev) => ({
                          ...prev,
                          perguntas_reflexao: prev.perguntas_reflexao.map((v, i) =>
                            i === idx ? e.target.value : v,
                          ),
                        }))
                      }
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setAtividade((prev) => ({
                          ...prev,
                          perguntas_reflexao: prev.perguntas_reflexao.filter((_, i) => i !== idx),
                        }))
                      }
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                ))}
              </div>

              <div>
                <Label htmlFor="ativ-obs">Observações para o Psicólogo (não impresso no PDF)</Label>
                <Textarea
                  id="ativ-obs"
                  rows={2}
                  value={atividade.observacoes_psicologo}
                  onChange={(e) =>
                    setAtividade((prev) => ({ ...prev, observacoes_psicologo: e.target.value }))
                  }
                />
              </div>
            </div>
          )}

          {/* MODO 3: DOCUMENTO MANUAL LIVRE */}
          {mode === 'manual_texto' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <Label htmlFor="man-tipo">Tipo de Documento</Label>
                  <Select
                    id="man-tipo"
                    value={manualTipo}
                    onChange={(e) =>
                      setManualTipo(
                        e.target.value as Exclude<
                          TipoDocumentoClinico,
                          'plano_terapeutico' | 'atividade_terapeutica'
                        >,
                      )
                    }
                  >
                    <option value="relatorio_psicologico">Relatório Psicológico</option>
                    <option value="resumo_evolutivo">Resumo Evolutivo</option>
                    <option value="atestado_psicologico">Atestado Psicológico</option>
                  </Select>
                </div>
                <div>
                  <Label htmlFor="man-titulo">Título</Label>
                  <Input
                    id="man-titulo"
                    placeholder="Ex.: Resumo Evolutivo — 1º Trimestre"
                    value={manualTitulo}
                    onChange={(e) => setManualTitulo(e.target.value)}
                  />
                </div>
              </div>
              <div>
                <Label htmlFor="man-texto">Conteúdo do Documento</Label>
                <Textarea
                  id="man-texto"
                  rows={10}
                  placeholder="Redija o documento clínico conforme as orientações do CFP..."
                  value={manualTexto}
                  onChange={(e) => setManualTexto(e.target.value)}
                />
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 bg-slate-50/70 px-6 py-4">
          <Button type="button" variant="outline" onClick={handlePrintPreview} disabled={saving}>
            <Printer className="h-4 w-4" />
            Visualizar / Imprimir PDF
          </Button>

          <div className="flex items-center gap-2.5">
            <Button type="button" variant="ghost" onClick={handleRequestClose} disabled={saving}>
              Cancelar
            </Button>
            <Button type="button" onClick={() => void handleSave()} disabled={saving}>
              {saving ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Salvando...
                </>
              ) : (
                <>
                  <Save className="h-4 w-4" />
                  Salvar Documento
                </>
              )}
            </Button>
          </div>
        </div>
        </>
        )}
      </div>
    </div>
  )
}
