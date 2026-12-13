import { useMemo, useRef, useState } from 'react'
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Download,
  EyeOff,
  FileSpreadsheet,
  Loader2,
  ShieldCheck,
  Upload,
  X,
} from 'lucide-react'
import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/card'
import { Select } from '@/components/ui/input'
import { useAuth } from '@/contexts/AuthContext'
import { usePrivacy } from '@/contexts/PrivacyContext'
import { neon } from '@/lib/neon'
import {
  analyzeImportRows,
  downloadModeloImportacaoCsv,
  IMPORT_FIELD_OPTIONS,
  parseSpreadsheetFile,
  type ImportFieldKey,
  type ParsedSpreadsheet,
} from '@/lib/pacientesImportExport'
import { maskPatientName } from '@/lib/privacy'
import { cn } from '@/lib/utils'
import type { Paciente } from '@/types/database'

interface ImportarPacientesModalProps {
  open: boolean
  existingPatients: Paciente[]
  onClose: () => void
  onImported: () => void
}

type DuplicateStrategy = 'skip' | 'update'
type ModalStep = 'upload' | 'review' | 'report'

interface SkippedReportItem {
  rowNumber: number
  label: string
  reason: string
}

interface ImportReport {
  created: number
  updated: number
  skipped: SkippedReportItem[]
}

export function ImportarPacientesModal({
  open,
  existingPatients,
  onClose,
  onImported,
}: ImportarPacientesModalProps) {
  const { psicologo } = useAuth()
  const { privacyMode, setPrivacyMode } = usePrivacy()
  const fileInputRef = useRef<HTMLInputElement | null>(null)

  const [step, setStep] = useState<ModalStep>('upload')
  const [parsing, setParsing] = useState(false)
  const [importing, setImporting] = useState(false)
  const [progressText, setProgressText] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [dragOver, setDragOver] = useState(false)

  const [parsed, setParsed] = useState<ParsedSpreadsheet | null>(null)
  const [mapping, setMapping] = useState<ImportFieldKey[]>([])
  const [duplicateStrategy, setDuplicateStrategy] = useState<DuplicateStrategy>('skip')
  const [report, setReport] = useState<ImportReport | null>(null)

  const analysis = useMemo(() => {
    if (!parsed) return null
    return analyzeImportRows(parsed.rows, mapping, existingPatients)
  }, [parsed, mapping, existingPatients])

  const hasNameMapped = useMemo(() => mapping.includes('nome'), [mapping])

  if (!open) return null

  function resetAll() {
    setStep('upload')
    setParsing(false)
    setImporting(false)
    setProgressText('')
    setError(null)
    setDragOver(false)
    setParsed(null)
    setMapping([])
    setDuplicateStrategy('skip')
    setReport(null)
    if (fileInputRef.current) fileInputRef.current.value = ''
  }

  function handleClose() {
    if (importing) return
    const shouldRefresh = Boolean(report && (report.created > 0 || report.updated > 0))
    resetAll()
    onClose()
    if (shouldRefresh) onImported()
  }

  async function handleFileSelected(file: File | null | undefined) {
    if (!file) return
    setError(null)
    setParsing(true)
    try {
      const result = await parseSpreadsheetFile(file)
      setParsed(result)
      setMapping(result.suggestedMapping)
      setDuplicateStrategy('skip')
      setStep('review')
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Não foi possível ler o arquivo selecionado. Envie uma planilha .csv, .xlsx ou .xls válida.',
      )
    } finally {
      setParsing(false)
      if (fileInputRef.current) fileInputRef.current.value = ''
    }
  }

  function handleChangeMapping(colIndex: number, nextField: ImportFieldKey) {
    setMapping((prev) =>
      prev.map((current, idx) => {
        if (idx === colIndex) return nextField
        // Evita mapear duas colunas para o mesmo campo único (exceto "observacoes" e "__ignore__")
        if (
          nextField !== '__ignore__' &&
          nextField !== 'observacoes' &&
          current === nextField
        ) {
          return '__ignore__'
        }
        return current
      }),
    )
  }

  async function handleConfirmImport() {
    if (!psicologo || !analysis || importing) return
    if (!hasNameMapped) {
      setError('Selecione qual coluna representa o "Nome completo" antes de importar.')
      return
    }

    const toCreate = analysis.rows.filter((r) => r.status === 'new' && r.payload)
    const toUpdate =
      duplicateStrategy === 'update'
        ? analysis.rows.filter((r) => r.status === 'duplicate' && r.matchedPacienteId && r.payload)
        : []

    if (toCreate.length === 0 && toUpdate.length === 0) {
      setError(
        'Não há pacientes válidos para importar com as opções atuais. Revise o mapeamento ou a opção para repetidos.',
      )
      return
    }

    setImporting(true)
    setError(null)

    let created = 0
    let updated = 0
    const skipped: SkippedReportItem[] = []

    // Linhas já marcadas como inválidas na análise
    for (const row of analysis.rows) {
      if (row.status === 'invalid') {
        skipped.push({
          rowNumber: row.rowNumber,
          label: row.displaySummary.nome,
          reason: row.reason ?? 'Dados inválidos na linha.',
        })
      } else if (row.status === 'duplicate' && duplicateStrategy === 'skip') {
        skipped.push({
          rowNumber: row.rowNumber,
          label: row.displaySummary.nome,
          reason: `${row.reason ?? 'Paciente já existe'} (pulado conforme sua escolha).`,
        })
      }
    }

    try {
      // 1. Inserção em lotes dos novos pacientes (RLS: sempre vinculado ao psicologo.id logado)
      const BATCH_SIZE = 25
      for (let i = 0; i < toCreate.length; i += BATCH_SIZE) {
        const chunk = toCreate.slice(i, i + BATCH_SIZE)
        setProgressText(
          `Importando novos pacientes (${Math.min(i + chunk.length, toCreate.length)} de ${toCreate.length})...`,
        )

        const records = chunk.map((row) => ({
          psicologo_id: psicologo.id,
          nome: row.payload!.nome,
          status: row.payload!.status,
          data_nascimento: row.payload!.data_nascimento,
          genero: row.payload!.genero,
          cpf: row.payload!.cpf,
          estado_civil: row.payload!.estado_civil,
          profissao: row.payload!.profissao,
          telefone: row.payload!.telefone,
          whatsapp: row.payload!.whatsapp,
          email: row.payload!.email,
          endereco: row.payload!.endereco,
          responsavel_legal: row.payload!.responsavel_legal,
          valor_sessao: row.payload!.valor_sessao,
          modalidade_preferida: row.payload!.modalidade_preferida,
          queixa_principal: row.payload!.queixa_principal,
          observacoes: row.payload!.observacoes,
          objetivos_terapeuticos: [],
          acompanhamento_psiquiatrico: false,
          nivel_risco: 'baixo' as const,
          atividade_fisica: false,
        }))

        const { error: batchErr } = await neon.from('pacientes').insert(records)
        if (!batchErr) {
          created += chunk.length
          continue
        }

        if (batchErr) {
          console.error('[GimPsique Importação] Falha no lote, tentando linha a linha:', batchErr)
        }

        // Fallback linha a linha se o lote falhar por alguma restrição pontual
        for (let j = 0; j < chunk.length; j += 1) {
          const singleRow = chunk[j]
          const { error: singleErr } = await neon.from('pacientes').insert(records[j])
          if (singleErr) {
            console.error(
              `[GimPsique Importação] Erro ao salvar linha ${singleRow.rowNumber}:`,
              singleErr,
            )
            skipped.push({
              rowNumber: singleRow.rowNumber,
              label: singleRow.displaySummary.nome,
              reason: 'Não foi possível importar esta linha. Tente de novo ou fale com o suporte.',
            })
          } else {
            created += 1
          }
        }
      }

      // 2. Atualização dos pacientes existentes (apenas quando escolhido pelo psicólogo)
      for (let i = 0; i < toUpdate.length; i += 1) {
        const row = toUpdate[i]
        setProgressText(`Atualizando pacientes existentes (${i + 1} de ${toUpdate.length})...`)
        const p = row.payload!

        // Atualiza apenas os campos presentes na planilha, sem apagar anamnese/prontuário existente
        const patch: Record<string, unknown> = { nome: p.nome }
        if (mapping.includes('telefone') && p.telefone) patch.telefone = p.telefone
        if (mapping.includes('whatsapp') && p.whatsapp) patch.whatsapp = p.whatsapp
        if (mapping.includes('email') && p.email) patch.email = p.email
        if (mapping.includes('cpf') && p.cpf) patch.cpf = p.cpf
        if (mapping.includes('data_nascimento') && p.data_nascimento) {
          patch.data_nascimento = p.data_nascimento
        }
        if (mapping.includes('valor_sessao') && p.valor_sessao !== null) {
          patch.valor_sessao = p.valor_sessao
        }
        if (mapping.includes('endereco') && p.endereco) patch.endereco = p.endereco
        if (mapping.includes('responsavel_legal') && p.responsavel_legal) {
          patch.responsavel_legal = p.responsavel_legal
        }
        if (mapping.includes('observacoes') && p.observacoes) patch.observacoes = p.observacoes
        if (mapping.includes('profissao') && p.profissao) patch.profissao = p.profissao
        if (mapping.includes('genero') && p.genero) patch.genero = p.genero
        if (mapping.includes('estado_civil') && p.estado_civil) patch.estado_civil = p.estado_civil
        if (mapping.includes('modalidade_preferida')) {
          patch.modalidade_preferida = p.modalidade_preferida
        }
        if (mapping.includes('status')) patch.status = p.status
        if (mapping.includes('queixa_principal') && p.queixa_principal) {
          patch.queixa_principal = p.queixa_principal
        }

        const { error: updErr } = await neon
          .from('pacientes')
          .update(patch)
          .eq('id', row.matchedPacienteId!)
          .eq('psicologo_id', psicologo.id)

        if (updErr) {
          console.error(
            `[GimPsique Importação] Erro ao atualizar linha ${row.rowNumber}:`,
            updErr,
          )
          skipped.push({
            rowNumber: row.rowNumber,
            label: row.displaySummary.nome,
            reason:
              'Não foi possível atualizar esta linha. Tente de novo ou fale com o suporte.',
          })
        } else {
          updated += 1
        }
      }

      skipped.sort((a, b) => a.rowNumber - b.rowNumber)
      setReport({ created, updated, skipped })
      setStep('report')
    } catch (err) {
      console.error('[GimPsique Importação] Erro inesperado:', err)
      setError(
        'Não foi possível concluir a importação agora. Tente novamente ou fale com o suporte.',
      )
    } finally {
      setImporting(false)
      setProgressText('')
    }
  }

  const actionableCount = analysis
    ? analysis.newCount + (duplicateStrategy === 'update' ? analysis.duplicateCount : 0)
    : 0

  const previewRows = analysis ? analysis.rows.slice(0, 6) : []

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Importar pacientes de planilha"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-3 sm:p-4 backdrop-blur-[2px]"
    >
      <div className="max-h-[92vh] w-full max-w-4xl overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl flex flex-col">
        {/* Cabeçalho */}
        <div className="flex items-center justify-between border-b border-slate-100 bg-blue-950 px-5 py-4 sm:px-6 text-white">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/15 text-sky-200">
              <FileSpreadsheet className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-base sm:text-lg font-bold leading-tight truncate">
                Importar pacientes (CSV ou Excel)
              </h2>
              <p className="text-[11px] sm:text-xs text-blue-200">
                {step === 'upload' && 'Passo 1 de 3 — Envie sua planilha de pacientes'}
                {step === 'review' && 'Passo 2 de 3 — Confira as colunas e a prévia antes de importar'}
                {step === 'report' && 'Passo 3 de 3 — Resultado da importação'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleClose}
            disabled={importing}
            aria-label="Fechar"
            className="rounded-lg p-1.5 text-blue-100 hover:bg-white/15 cursor-pointer disabled:opacity-50"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Corpo */}
        <div className="overflow-y-auto p-5 sm:p-6 space-y-5 flex-1">
          {error && (
            <Alert tone="error" title="Atenção">
              {error}
            </Alert>
          )}

          {privacyMode && step === 'review' && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-blue-200 bg-blue-50/70 px-4 py-3 text-xs text-blue-950">
              <div className="flex items-center gap-2">
                <EyeOff className="h-4 w-4 shrink-0 text-blue-700" />
                <span>
                  <strong>Modo Privacidade ligado:</strong> nomes, telefones e CPFs estão ocultos na
                  prévia abaixo.
                </span>
              </div>
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="bg-white"
                onClick={() => setPrivacyMode(false)}
              >
                Desligar para conferir
              </Button>
            </div>
          )}

          {/* PASSO 1 — UPLOAD */}
          {step === 'upload' && (
            <div className="space-y-5">
              <div
                onDragOver={(e) => {
                  e.preventDefault()
                  setDragOver(true)
                }}
                onDragLeave={() => setDragOver(false)}
                onDrop={(e) => {
                  e.preventDefault()
                  setDragOver(false)
                  void handleFileSelected(e.dataTransfer.files?.[0])
                }}
                className={cn(
                  'flex flex-col items-center justify-center rounded-2xl border-2 border-dashed px-6 py-10 text-center transition-colors',
                  dragOver
                    ? 'border-blue-600 bg-blue-50/70'
                    : 'border-slate-300 bg-slate-50/60 hover:border-blue-400 hover:bg-blue-50/30',
                )}
              >
                <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-blue-100 text-blue-700">
                  {parsing ? (
                    <Loader2 className="h-7 w-7 animate-spin" />
                  ) : (
                    <Upload className="h-7 w-7" />
                  )}
                </div>
                <h3 className="mt-4 font-display text-base font-bold text-slate-900">
                  {parsing
                    ? 'Lendo planilha...'
                    : 'Arraste sua planilha aqui ou selecione no computador'}
                </h3>
                <p className="mt-1.5 max-w-md text-xs sm:text-sm text-slate-500">
                  Aceita arquivos <strong>.csv</strong>, <strong>.xlsx</strong> e{' '}
                  <strong>.xls</strong> (até 5 MB). O GimPsique identifica as colunas
                  automaticamente, mesmo fora de ordem.
                </p>

                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".csv,.xlsx,.xls,text/csv,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                  className="hidden"
                  onChange={(e) => void handleFileSelected(e.target.files?.[0])}
                />

                <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
                  <Button
                    type="button"
                    disabled={parsing}
                    onClick={() => fileInputRef.current?.click()}
                  >
                    <Upload className="h-4 w-4" />
                    Escolher arquivo
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    disabled={parsing}
                    onClick={() => downloadModeloImportacaoCsv()}
                  >
                    <Download className="h-4 w-4" />
                    Baixar modelo de planilha (CSV)
                  </Button>
                </div>
              </div>

              <div className="rounded-2xl border border-emerald-200/80 bg-emerald-50/60 p-4 flex items-start gap-3">
                <ShieldCheck className="h-5 w-5 text-emerald-700 shrink-0 mt-0.5" />
                <div className="text-xs text-emerald-950 space-y-1">
                  <p className="font-bold">Privacidade e segurança da importação</p>
                  <p className="leading-relaxed text-emerald-900/90">
                    Seu arquivo é lido localmente no navegador e <strong>nunca fica guardado</strong>{' '}
                    no servidor. Todos os campos são tratados apenas como texto, número ou data (sem
                    fórmulas ou código), e os pacientes importados ficam vinculados exclusivamente à
                    sua conta.
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* PASSO 2 — CONFERÊNCIA */}
          {step === 'review' && parsed && analysis && (
            <div className="space-y-5">
              {/* Resumo do arquivo + contadores */}
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-slate-50/80 p-4">
                <div className="min-w-0">
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Arquivo carregado
                  </p>
                  <p className="text-sm font-bold text-slate-900 truncate">
                    {parsed.fileName} ({parsed.rows.length}{' '}
                    {parsed.rows.length === 1 ? 'linha' : 'linhas'})
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone="emerald">
                    {analysis.newCount} {analysis.newCount === 1 ? 'novo' : 'novos'}
                  </Badge>
                  <Badge tone={analysis.duplicateCount > 0 ? 'amber' : 'slate'}>
                    {analysis.duplicateCount}{' '}
                    {analysis.duplicateCount === 1 ? 'já existe' : 'já existem'}
                  </Badge>
                  <Badge tone={analysis.invalidCount > 0 ? 'rose' : 'slate'}>
                    {analysis.invalidCount}{' '}
                    {analysis.invalidCount === 1 ? 'com problema' : 'com problema'}
                  </Badge>
                </div>
              </div>

              {!hasNameMapped && (
                <Alert tone="warning" title="Coluna de Nome não identificada">
                  Escolha abaixo qual coluna da sua planilha corresponde ao{' '}
                  <strong>Nome completo</strong> do paciente para liberar a importação.
                </Alert>
              )}

              {/* Mapeamento de colunas */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-display text-sm font-bold text-slate-900">
                    1. Conferir correspondência das colunas
                  </h3>
                  <span className="text-xs text-slate-500">
                    Você pode alterar qualquer coluna manualmente
                  </span>
                </div>

                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                  {parsed.headers.map((header, idx) => {
                    const current = mapping[idx] ?? '__ignore__'
                    const sampleVal = parsed.rows.find((r) => (r[idx] ?? '').trim())?.[idx] ?? ''
                    return (
                      <div
                        key={`${header}-${idx}`}
                        className={cn(
                          'rounded-xl border p-3 space-y-2 transition-colors',
                          current === '__ignore__'
                            ? 'border-slate-200 bg-slate-50/70'
                            : 'border-blue-200 bg-blue-50/30',
                        )}
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-slate-900 truncate" title={header}>
                            {header}
                          </p>
                          <p className="text-[11px] text-slate-500 truncate">
                            Exemplo:{' '}
                            {privacyMode
                              ? 'Oculto (privacidade)'
                              : sampleVal || '(vazio)'}
                          </p>
                        </div>
                        <Select
                          value={current}
                          onChange={(e) =>
                            handleChangeMapping(idx, e.target.value as ImportFieldKey)
                          }
                          disabled={importing}
                          className="h-9 text-xs"
                        >
                          {IMPORT_FIELD_OPTIONS.map((opt) => (
                            <option key={opt.key} value={opt.key}>
                              {opt.label}
                            </option>
                          ))}
                        </Select>
                      </div>
                    )
                  })}
                </div>
              </div>

              {/* Tratamento de repetidos */}
              {analysis.duplicateCount > 0 && (
                <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-4 space-y-3">
                  <div className="flex items-start gap-2.5">
                    <AlertTriangle className="h-5 w-5 text-amber-600 shrink-0 mt-0.5" />
                    <div className="text-xs sm:text-sm text-amber-950">
                      <p className="font-bold">
                        {analysis.duplicateCount}{' '}
                        {analysis.duplicateCount === 1
                          ? 'paciente já existe na sua conta'
                          : 'pacientes já existem na sua conta'}{' '}
                        (mesmo CPF ou mesmo nome e telefone)
                      </p>
                      <p className="text-xs text-amber-900/90 mt-0.5">
                        Escolha o que fazer com os registros repetidos. O GimPsique nunca duplica
                        pacientes automaticamente.
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    <label
                      className={cn(
                        'flex items-start gap-2.5 rounded-xl border p-3 cursor-pointer text-xs transition-colors',
                        duplicateStrategy === 'skip'
                          ? 'border-blue-600 bg-white ring-1 ring-blue-200'
                          : 'border-amber-200 bg-white/70 hover:bg-white',
                      )}
                    >
                      <input
                        type="radio"
                        name="dup-strategy"
                        checked={duplicateStrategy === 'skip'}
                        onChange={() => setDuplicateStrategy('skip')}
                        disabled={importing}
                        className="mt-0.5 h-4 w-4 text-blue-700"
                      />
                      <div>
                        <p className="font-bold text-slate-900">Pular repetidos (recomendado)</p>
                        <p className="text-slate-600 mt-0.5">
                          Mantém o cadastro atual intacto e importa apenas os {analysis.newCount}{' '}
                          pacientes novos.
                        </p>
                      </div>
                    </label>

                    <label
                      className={cn(
                        'flex items-start gap-2.5 rounded-xl border p-3 cursor-pointer text-xs transition-colors',
                        duplicateStrategy === 'update'
                          ? 'border-blue-600 bg-white ring-1 ring-blue-200'
                          : 'border-amber-200 bg-white/70 hover:bg-white',
                      )}
                    >
                      <input
                        type="radio"
                        name="dup-strategy"
                        checked={duplicateStrategy === 'update'}
                        onChange={() => setDuplicateStrategy('update')}
                        disabled={importing}
                        className="mt-0.5 h-4 w-4 text-blue-700"
                      />
                      <div>
                        <p className="font-bold text-slate-900">Atualizar dados dos existentes</p>
                        <p className="text-slate-600 mt-0.5">
                          Atualiza apenas os campos preenchidos na planilha, preservando prontuários
                          e sessões já salvas.
                        </p>
                      </div>
                    </label>
                  </div>
                </div>
              )}

              {/* Prévia das primeiras linhas */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-display text-sm font-bold text-slate-900">
                    2. Prévia das primeiras linhas interpretadas
                  </h3>
                  <span className="text-xs text-slate-500">
                    Mostrando {previewRows.length} de {analysis.rows.length}
                  </span>
                </div>

                <div className="overflow-x-auto rounded-2xl border border-slate-200">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                      <tr>
                        <th className="px-3 py-2.5 font-semibold">Linha</th>
                        <th className="px-3 py-2.5 font-semibold">Nome</th>
                        <th className="px-3 py-2.5 font-semibold">Telefone / WhatsApp</th>
                        <th className="px-3 py-2.5 font-semibold">CPF</th>
                        <th className="px-3 py-2.5 font-semibold">Nascimento</th>
                        <th className="px-3 py-2.5 font-semibold">Valor</th>
                        <th className="px-3 py-2.5 font-semibold">Situação</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {previewRows.map((row) => (
                        <tr key={row.rowNumber} className="bg-white">
                          <td className="px-3 py-2.5 text-slate-500 whitespace-nowrap">
                            #{row.rowNumber}
                          </td>
                          <td className="px-3 py-2.5 font-semibold text-slate-900 max-w-[180px] truncate">
                            {maskPatientName(privacyMode, row.displaySummary.nome)}
                          </td>
                          <td className="px-3 py-2.5 text-slate-600 whitespace-nowrap">
                            {privacyMode ? 'Oculto' : row.displaySummary.telefone}
                          </td>
                          <td className="px-3 py-2.5 text-slate-600 whitespace-nowrap">
                            {privacyMode ? 'Oculto' : row.displaySummary.cpf}
                          </td>
                          <td className="px-3 py-2.5 text-slate-600 whitespace-nowrap">
                            {privacyMode ? 'Oculto' : row.displaySummary.dataNascimento}
                          </td>
                          <td className="px-3 py-2.5 text-slate-600 whitespace-nowrap">
                            {privacyMode ? 'Oculto' : row.displaySummary.valorSessao}
                          </td>
                          <td className="px-3 py-2.5">
                            {row.status === 'new' && <Badge tone="emerald">Novo</Badge>}
                            {row.status === 'duplicate' && (
                              <Badge tone="amber">
                                {duplicateStrategy === 'update' ? 'Atualizar' : 'Repetido (pular)'}
                              </Badge>
                            )}
                            {row.status === 'invalid' && (
                              <span
                                className="inline-flex items-center gap-1 text-[11px] font-medium text-rose-700"
                                title={row.reason}
                              >
                                <Badge tone="rose">Pular</Badge>
                                <span className="max-w-[170px] truncate">{row.reason}</span>
                              </span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* PASSO 3 — RELATÓRIO FINAL */}
          {step === 'report' && report && (
            <div className="space-y-5">
              <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-5 flex items-start gap-3.5">
                <CheckCircle2 className="h-6 w-6 text-emerald-700 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <h3 className="font-display text-base font-bold text-emerald-950">
                    Importação concluída!
                  </h3>
                  <p className="text-sm text-emerald-900">
                    <strong>
                      {report.created} {report.created === 1 ? 'importado' : 'importados'}
                    </strong>
                    {report.updated > 0 && (
                      <>
                        {' • '}
                        <strong>
                          {report.updated} {report.updated === 1 ? 'atualizado' : 'atualizados'}
                        </strong>
                      </>
                    )}
                    {' • '}
                    <strong>
                      {report.skipped.length}{' '}
                      {report.skipped.length === 1 ? 'pulado' : 'pulados'}
                    </strong>
                    .
                  </p>
                </div>
              </div>

              {report.skipped.length > 0 && (
                <div className="space-y-2">
                  <h4 className="font-display text-sm font-bold text-slate-900">
                    Linhas puladas ({report.skipped.length})
                  </h4>
                  <div className="max-h-64 overflow-y-auto rounded-2xl border border-slate-200 divide-y divide-slate-100">
                    {report.skipped.map((item, idx) => (
                      <div
                        key={`${item.rowNumber}-${idx}`}
                        className="flex flex-col gap-0.5 px-4 py-2.5 text-xs sm:flex-row sm:items-center sm:justify-between"
                      >
                        <span className="font-semibold text-slate-800">
                          Linha {item.rowNumber} — {maskPatientName(privacyMode, item.label)}
                        </span>
                        <span className="text-slate-600">{item.reason}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Rodapé */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 bg-slate-50/80 px-5 py-4 sm:px-6">
          {step === 'upload' && (
            <>
              <span className="text-xs text-slate-500">
                Formatos suportados: .csv, .xlsx e .xls
              </span>
              <Button type="button" variant="outline" onClick={handleClose}>
                Fechar
              </Button>
            </>
          )}

          {step === 'review' && (
            <>
              <Button
                type="button"
                variant="outline"
                disabled={importing}
                onClick={() => {
                  setStep('upload')
                  setError(null)
                }}
              >
                <ArrowLeft className="h-4 w-4" />
                Trocar arquivo
              </Button>

              <div className="flex items-center gap-2.5">
                {importing && progressText && (
                  <span className="text-xs font-medium text-blue-800">{progressText}</span>
                )}
                <Button
                  type="button"
                  disabled={importing || !hasNameMapped || actionableCount === 0}
                  onClick={() => void handleConfirmImport()}
                >
                  {importing ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Importando...
                    </>
                  ) : (
                    <>
                      <Upload className="h-4 w-4" />
                      {duplicateStrategy === 'update' && (analysis?.duplicateCount ?? 0) > 0
                        ? `Importar e atualizar (${actionableCount})`
                        : `Importar ${actionableCount} ${actionableCount === 1 ? 'paciente' : 'pacientes'}`}
                    </>
                  )}
                </Button>
              </div>
            </>
          )}

          {step === 'report' && (
            <>
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  onImported()
                  resetAll()
                }}
              >
                Importar outra planilha
              </Button>
              <Button type="button" onClick={handleClose}>
                <CheckCircle2 className="h-4 w-4" />
                Concluir e ver pacientes
              </Button>
            </>
          )}
        </div>
      </div>
    </div>
  )
}
