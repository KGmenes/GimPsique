import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Download,
  ExternalLink,
  FileSpreadsheet,
  Info,
  Loader2,
  ShieldCheck,
  UserCheck,
} from 'lucide-react'
import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Badge, Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Select } from '@/components/ui/input'
import { useAuth } from '@/contexts/AuthContext'
import { usePrivacy } from '@/contexts/PrivacyContext'
import { neon } from '@/lib/neon'
import { confirmPrivacyDocumentExport } from '@/lib/printDocuments'
import { maskCurrency, maskPatientName } from '@/lib/privacy'
import {
  buildReceitaSaudeCsvFiles,
  buildReceitaSaudeResumoMes,
  downloadReceitaSaudeCsvFiles,
  getPendingReceitaSaudeMonths,
  RECEITA_SAUDE_CODIGO_RENDIMENTO,
  RECEITA_SAUDE_MAX_ROWS_PER_FILE,
  RECEITA_SAUDE_OCUPACAO_PSICOLOGO,
} from '@/lib/receitaSaude'
import { cn, formatCurrency, formatShortDatePtBr, isoDateToBr } from '@/lib/utils'
import type { Paciente, ReceitaSaudeCompetencia, Sessao } from '@/types/database'

const MESES_PT = [
  { value: 1, label: 'Janeiro' },
  { value: 2, label: 'Fevereiro' },
  { value: 3, label: 'Março' },
  { value: 4, label: 'Abril' },
  { value: 5, label: 'Maio' },
  { value: 6, label: 'Junho' },
  { value: 7, label: 'Julho' },
  { value: 8, label: 'Agosto' },
  { value: 9, label: 'Setembro' },
  { value: 10, label: 'Outubro' },
  { value: 11, label: 'Novembro' },
  { value: 12, label: 'Dezembro' },
] as const

interface ReceitaSaudeSectionProps {
  sessoes: Sessao[]
  pacientesById: Map<string, Paciente>
  competencias: ReceitaSaudeCompetencia[]
  selectedMonth0: number
  selectedYear: number
  loading: boolean
  onSelectPeriod: (year: number, month0: number) => void
  onCompetenciasUpdated: () => Promise<void>
}

export function ReceitaSaudeSection({
  sessoes,
  pacientesById,
  competencias,
  selectedMonth0,
  selectedYear,
  loading,
  onSelectPeriod,
  onCompetenciasUpdated,
}: ReceitaSaudeSectionProps) {
  const { psicologo } = useAuth()
  const { privacyMode } = usePrivacy()

  const [savingStatus, setSavingStatus] = useState(false)
  const [showLayoutDetails, setShowLayoutDetails] = useState(false)
  const [notice, setNotice] = useState<{ tone: 'success' | 'error'; text: string } | null>(null)

  const mes1Based = selectedMonth0 + 1
  const currentYear = new Date().getFullYear()
  const yearOptions = useMemo(() => {
    const years = new Set<number>([selectedYear, currentYear, currentYear - 1, currentYear + 1])
    for (const s of sessoes) {
      const y = Number.parseInt((s.data_pagamento || s.data_hora).slice(0, 4), 10)
      if (y >= 2020 && y <= 2100) years.add(y)
    }
    return Array.from(years).sort((a, b) => b - a)
  }, [sessoes, selectedYear, currentYear])

  const resumo = useMemo(
    () => buildReceitaSaudeResumoMes(sessoes, pacientesById, selectedYear, mes1Based),
    [sessoes, pacientesById, selectedYear, mes1Based],
  )

  const competenciaAtual = useMemo(
    () => competencias.find((c) => c.ano === selectedYear && c.mes === mes1Based) ?? null,
    [competencias, selectedYear, mes1Based],
  )
  const isMesEmitido = Boolean(competenciaAtual?.emitido)

  const mesesPendentes = useMemo(
    () => getPendingReceitaSaudeMonths(sessoes, competencias),
    [sessoes, competencias],
  )

  const mesNome = MESES_PT.find((m) => m.value === mes1Based)?.label ?? String(mes1Based)

  function handleGerarCsv() {
    if (resumo.aptos.length === 0) return
    if (!confirmPrivacyDocumentExport(privacyMode)) return

    setNotice(null)
    const files = buildReceitaSaudeCsvFiles(resumo.aptos, selectedYear, mes1Based)
    if (files.length === 0) return

    downloadReceitaSaudeCsvFiles(files)

    const fileListText =
      files.length === 1
        ? `Arquivo "${files[0].filename}" baixado com ${files[0].rowCount} ${files[0].rowCount === 1 ? 'pagamento' : 'pagamentos'}.`
        : `${files.length} arquivos CSV baixados (limite oficial de ${RECEITA_SAUDE_MAX_ROWS_PER_FILE} linhas por arquivo), totalizando ${resumo.aptos.length} pagamentos.`

    setNotice({
      tone: 'success',
      text: `${fileListText} Agora importe no Carnê-Leão Web (e-CAC) e volte aqui para marcar ${mesNome}/${selectedYear} como emitido.`,
    })
  }

  async function handleToggleEmitido(nextEmitido: boolean) {
    if (!psicologo || savingStatus) return
    setSavingStatus(true)
    setNotice(null)

    try {
      if (competenciaAtual) {
        const { error: updErr } = await neon
          .from('receita_saude_competencias')
          .update({
            emitido: nextEmitido,
            emitido_em: new Date().toISOString(),
            quantidade_recibos: resumo.aptos.length,
            valor_total: resumo.totalValorAptos,
            updated_at: new Date().toISOString(),
          })
          .eq('id', competenciaAtual.id)
          .eq('psicologo_id', psicologo.id)

        if (updErr) throw new Error(updErr.message)
      } else {
        const { error: insErr } = await neon.from('receita_saude_competencias').insert({
          psicologo_id: psicologo.id,
          ano: selectedYear,
          mes: mes1Based,
          emitido: nextEmitido,
          emitido_em: new Date().toISOString(),
          quantidade_recibos: resumo.aptos.length,
          valor_total: resumo.totalValorAptos,
        })
        if (insErr) throw new Error(insErr.message)
      }

      await onCompetenciasUpdated()
      setNotice({
        tone: 'success',
        text: nextEmitido
          ? `${mesNome}/${selectedYear} marcado como recibos emitidos! O sistema não vai mais sugerir este mês.`
          : `Marcação de ${mesNome}/${selectedYear} removida. Você pode gerar e importar novamente quando quiser.`,
      })
    } catch (err) {
      console.error('[GimPsique Receita Saúde] Erro ao salvar status do mês:', err)
      setNotice({
        tone: 'error',
        text: 'Não foi possível salvar o status deste mês agora. Tente novamente em instantes.',
      })
    } finally {
      setSavingStatus(false)
    }
  }

  return (
    <div className="space-y-6">
      {notice && (
        <Alert
          tone={notice.tone === 'success' ? 'success' : 'error'}
          title={notice.tone === 'success' ? 'Receita Saúde' : 'Atenção'}
        >
          {notice.text}
        </Alert>
      )}

      {/* Aviso de segurança gov.br + diferença entre Receita Saúde e Comprovante */}
      <Card className="border-emerald-200/80 bg-emerald-50/40">
        <CardContent className="p-5 space-y-3">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div className="space-y-1">
              <h2 className="font-display text-base font-bold text-emerald-950">
                O GimPsique nunca pede nem guarda a sua senha gov.br
              </h2>
              <p className="text-xs sm:text-sm text-emerald-900/90 leading-relaxed">
                A Receita Federal não disponibiliza API para emitir o Receita Saúde fora do portal
                oficial. Por isso, o GimPsique prepara o arquivo CSV oficial em lote para você
                importar diretamente no <strong>Carnê-Leão Web (e-CAC)</strong> usando o seu
                próprio acesso <strong>gov.br</strong>, sem digitar recibo por recibo.
              </p>
            </div>
          </div>

          <div className="flex items-start gap-2 rounded-xl border border-blue-200/80 bg-white/80 px-3.5 py-2.5 text-xs text-slate-700">
            <Info className="h-4 w-4 text-blue-700 shrink-0 mt-0.5" />
            <span>
              <strong>Importante:</strong> o arquivo desta aba gera os{' '}
              <strong>recibos oficiais obrigatórios do Receita Saúde</strong> na Receita Federal.
              Ele é separado do <strong>Comprovante de pagamento</strong> que o GimPsique gera para
              entregar ao paciente na aba de Movimentações.
            </span>
          </div>
        </CardContent>
      </Card>

      {/* Passo a passo curto em 4 etapas */}
      <Card>
        <CardContent className="p-5">
          <p className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-3">
            Como emitir em 4 passos simples
          </p>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {[
              { step: '1', text: 'Baixe o arquivo aqui.' },
              { step: '2', text: 'Entre no Carnê-Leão Web com seu gov.br.' },
              { step: '3', text: 'Importe o arquivo na área do Receita Saúde.' },
              { step: '4', text: 'Volte aqui e marque como emitido.' },
            ].map((item) => (
              <div
                key={item.step}
                className="flex items-start gap-2.5 rounded-xl border border-slate-200/80 bg-slate-50/70 p-3"
              >
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-blue-700 text-xs font-bold text-white">
                  {item.step}
                </span>
                <p className="text-xs font-medium text-slate-800 leading-snug pt-0.5">
                  {item.text}
                </p>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* Sugestão de meses pendentes (exclui automaticamente meses já marcados como emitidos) */}
      {!loading && mesesPendentes.length > 0 && (
        <div className="rounded-2xl border border-blue-200/80 bg-blue-50/50 p-4 space-y-2.5">
          <p className="text-xs font-bold text-blue-950">
            Meses com pagamentos recebidos ainda não marcados como emitidos:
          </p>
          <div className="flex flex-wrap gap-2">
            {mesesPendentes.slice(0, 6).map((m) => {
              const labelMes = MESES_PT.find((x) => x.value === m.mes)?.label ?? String(m.mes)
              const active = m.ano === selectedYear && m.mes === mes1Based
              return (
                <button
                  key={`${m.ano}-${m.mes}`}
                  type="button"
                  onClick={() => onSelectPeriod(m.ano, m.mes - 1)}
                  className={cn(
                    'inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer',
                    active
                      ? 'bg-blue-700 text-white shadow-xs'
                      : 'bg-white border border-blue-200 text-blue-900 hover:bg-blue-100',
                  )}
                >
                  <span>
                    {labelMes}/{m.ano}
                  </span>
                  <span
                    className={cn(
                      'rounded-full px-1.5 py-0.2 text-[10px]',
                      active ? 'bg-white/20 text-white' : 'bg-blue-50 text-blue-700',
                    )}
                  >
                    {m.quantidadePagamentos}
                  </span>
                </button>
              )
            })}
          </div>
        </div>
      )}

      {/* Seletor de Mês/Ano + Ações principais */}
      <Card>
        <CardContent className="p-5 space-y-4">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex flex-wrap items-center gap-3">
              <div className="w-40">
                <label
                  htmlFor="rs-mes"
                  className="block text-[11px] font-semibold uppercase tracking-wide text-slate-500 mb-1"
                >
                  Mês
                </label>
                <Select
                  id="rs-mes"
                  value={String(mes1Based)}
                  onChange={(e) =>
                    onSelectPeriod(selectedYear, Number.parseInt(e.target.value, 10) - 1)
                  }
                >
                  {MESES_PT.map((m) => (
                    <option key={m.value} value={m.value}>
                      {m.label}
                    </option>
                  ))}
                </Select>
              </div>

              <div className="w-28">
                <label
                  htmlFor="rs-ano"
                  className="block text-[11px] font-semibold uppercase tracking-wide text-slate-500 mb-1"
                >
                  Ano
                </label>
                <Select
                  id="rs-ano"
                  value={String(selectedYear)}
                  onChange={(e) =>
                    onSelectPeriod(Number.parseInt(e.target.value, 10), selectedMonth0)
                  }
                >
                  {yearOptions.map((y) => (
                    <option key={y} value={y}>
                      {y}
                    </option>
                  ))}
                </Select>
              </div>

              <div className="pt-4">
                {isMesEmitido ? (
                  <Badge tone="emerald">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Recibos emitidos
                    {competenciaAtual?.emitido_em
                      ? ` em ${formatShortDatePtBr(competenciaAtual.emitido_em)}`
                      : ''}
                  </Badge>
                ) : (
                  <Badge tone={resumo.aptos.length > 0 ? 'amber' : 'slate'}>
                    {resumo.aptos.length > 0 ? 'Pendente de emissão' : 'Sem pagamentos prontos'}
                  </Badge>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <Button
                type="button"
                disabled={loading || resumo.aptos.length === 0}
                onClick={handleGerarCsv}
              >
                <Download className="h-4 w-4" />
                {resumo.quantidadeArquivos > 1
                  ? `Gerar ${resumo.quantidadeArquivos} arquivos para importar`
                  : 'Gerar arquivo para importar'}
              </Button>

              {isMesEmitido ? (
                <Button
                  type="button"
                  variant="outline"
                  disabled={savingStatus}
                  onClick={() => void handleToggleEmitido(false)}
                >
                  {savingStatus ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    'Desmarcar emitido'
                  )}
                </Button>
              ) : (
                <Button
                  type="button"
                  variant="outline"
                  disabled={savingStatus || (resumo.aptos.length === 0 && resumo.semCpf.length === 0)}
                  onClick={() => void handleToggleEmitido(true)}
                  className="border-emerald-300 text-emerald-800 hover:bg-emerald-50"
                >
                  {savingStatus ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Salvando...
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="h-4 w-4" />
                      Marcar mês como recibos emitidos
                    </>
                  )}
                </Button>
              )}

              <a
                href="https://cav.receita.fazenda.gov.br/"
                target="_blank"
                rel="noreferrer"
                className="inline-flex h-11 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                Abrir e-CAC
              </a>
            </div>
          </div>

          {resumo.quantidadeArquivos > 1 && (
            <p className="text-xs text-blue-800 bg-blue-50/60 border border-blue-200 rounded-xl px-3.5 py-2">
              Este mês tem <strong>{resumo.aptos.length}</strong> pagamentos prontos — como o limite
              oficial da Receita Federal é de <strong>{RECEITA_SAUDE_MAX_ROWS_PER_FILE}</strong>{' '}
              linhas por arquivo, o GimPsique dividirá automaticamente em{' '}
              <strong>{resumo.quantidadeArquivos} arquivos CSV</strong>.
            </p>
          )}
        </CardContent>
      </Card>

      {/* Alerta separado: Pagamentos que ficaram de fora porque o paciente está sem CPF */}
      {!loading && resumo.semCpf.length > 0 && (
        <Card className="border-amber-300 bg-amber-50/50">
          <CardHeader className="border-b border-amber-200/80 pb-3.5">
            <CardTitle className="flex items-center gap-2 text-sm sm:text-base text-amber-950">
              <AlertTriangle className="h-5 w-5 text-amber-600 shrink-0" />
              Estes pagamentos ficaram de fora porque o paciente está sem CPF ({resumo.semCpf.length})
            </CardTitle>
            <CardDescription className="text-amber-900/90">
              O Receita Saúde exige CPF válido do paciente. Complete o cadastro abaixo para que
              eles entrem no arquivo ({maskCurrency(privacyMode, resumo.totalValorSemCpf)} de fora).
            </CardDescription>
          </CardHeader>
          <CardContent className="p-0">
            <div className="divide-y divide-amber-200/60">
              {resumo.semCpf.map((item) => (
                <div
                  key={item.sessaoId}
                  className="flex flex-col gap-2 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0">
                    <p
                      className={cn(
                        'text-sm font-semibold text-slate-900 truncate',
                        privacyMode && 'text-slate-500 italic select-none',
                      )}
                    >
                      {maskPatientName(privacyMode, item.pacienteNome)}
                    </p>
                    <p className="text-xs text-amber-900/85">
                      Pago em {isoDateToBr(item.dataPagamentoIso)} •{' '}
                      <strong>{maskCurrency(privacyMode, item.valor)}</strong> •{' '}
                      {item.motivo === 'cpf_invalido'
                        ? 'CPF cadastrado parece inválido'
                        : 'CPF não cadastrado'}
                    </p>
                  </div>
                  <Link
                    to={`/pacientes/${item.pacienteId}?tab=dados`}
                    className="inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-lg border border-amber-300 bg-white px-3 text-xs font-semibold text-amber-950 hover:bg-amber-100 transition-colors"
                  >
                    <UserCheck className="h-3.5 w-3.5" />
                    Completar cadastro
                  </Link>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Aviso separado: Pagamentos com data futura (fora do arquivo até a data chegar) */}
      {!loading && resumo.futuros.length > 0 && (
        <Card className="border-sky-200 bg-sky-50/50">
          <CardHeader className="border-b border-sky-200/80 pb-3.5">
            <CardTitle className="flex items-center gap-2 text-sm sm:text-base text-slate-900">
              <CalendarClock className="h-5 w-5 text-blue-700 shrink-0" />
              Estes pagamentos têm data futura e entrarão quando a data chegar (
              {resumo.futuros.length})
            </CardTitle>
            <CardDescription>
              Recibos oficiais do Receita Saúde não podem ter data futura. Estes pagamentos (
              {maskCurrency(privacyMode, resumo.totalValorFuturos)}) ficam de fora por enquanto sem
              impedir a geração do arquivo dos demais.
            </CardDescription>
          </CardHeader>
          <CardContent className="p-0">
            <div className="divide-y divide-slate-200/70">
              {resumo.futuros.map((item) => (
                <div
                  key={item.sessaoId}
                  className="flex flex-col gap-1 px-5 py-3 sm:flex-row sm:items-center sm:justify-between"
                >
                  <p
                    className={cn(
                      'text-sm font-semibold text-slate-900 truncate',
                      privacyMode && 'text-slate-500 italic select-none',
                    )}
                  >
                    {maskPatientName(privacyMode, item.pacienteNome)}
                  </p>
                  <p className="text-xs text-slate-600 whitespace-nowrap">
                    Data do pagamento: <strong>{isoDateToBr(item.dataPagamentoIso)}</strong> •{' '}
                    <strong>{maskCurrency(privacyMode, item.valor)}</strong>
                  </p>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Lista de pagamentos prontos para o arquivo CSV */}
      <Card>
        <CardHeader className="border-b border-slate-100 pb-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle className="flex items-center gap-2 text-base sm:text-lg">
              <FileSpreadsheet className="h-5 w-5 text-blue-700" />
              Pagamentos recebidos prontos para o Receita Saúde — {mesNome}/{selectedYear}
            </CardTitle>
            <CardDescription>
              Somente sessões efetivamente pagas (status Pago) com data de recebimento até hoje em{' '}
              {mesNome}/{selectedYear} e CPF válido
            </CardDescription>
          </div>
          {!loading && (
            <div className="text-right shrink-0">
              <p className="text-xs text-slate-500">
                {resumo.aptos.length} {resumo.aptos.length === 1 ? 'pagamento' : 'pagamentos'}
              </p>
              <p className="font-display text-base font-bold text-emerald-700">
                {privacyMode
                  ? maskCurrency(true, resumo.totalValorAptos)
                  : formatCurrency(resumo.totalValorAptos)}
              </p>
            </div>
          )}
        </CardHeader>

        <CardContent className="p-0">
          {loading ? (
            <div className="p-6 space-y-3 animate-pulse">
              {[1, 2, 3].map((i) => (
                <div key={i} className="h-12 rounded-xl bg-slate-100" />
              ))}
            </div>
          ) : resumo.aptos.length === 0 ? (
            <div className="py-12 px-6 text-center space-y-2">
              <FileSpreadsheet className="mx-auto h-9 w-9 text-slate-300" />
              <p className="text-sm font-semibold text-slate-800">
                Nenhum pagamento pronto para importar em {mesNome}/{selectedYear}
              </p>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                Apenas sessões marcadas como <strong>Pagas</strong> com data de pagamento neste mês
                e paciente com CPF válido aparecem aqui.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs sm:text-sm">
                <thead className="bg-slate-50/90 text-slate-600 border-b border-slate-200 text-xs">
                  <tr>
                    <th className="px-5 py-3 font-semibold">Paciente</th>
                    <th className="px-4 py-3 font-semibold">CPF</th>
                    <th className="px-4 py-3 font-semibold">Data do pagamento</th>
                    <th className="px-5 py-3 font-semibold text-right">Valor recebido</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {resumo.aptos.map((item) => (
                    <tr key={item.sessaoId} className="hover:bg-slate-50/70">
                      <td className="px-5 py-3 font-semibold text-slate-900">
                        <Link
                          to={`/pacientes/${item.pacienteId}`}
                          className={cn(
                            'hover:text-blue-700 hover:underline',
                            privacyMode && 'text-slate-500 italic select-none',
                          )}
                        >
                          {maskPatientName(privacyMode, item.pacienteNome)}
                        </Link>
                      </td>
                      <td className="px-4 py-3 font-mono text-xs text-slate-600 whitespace-nowrap">
                        {privacyMode ? '•••.•••.•••-••' : item.cpfFormatado}
                      </td>
                      <td className="px-4 py-3 text-slate-600 whitespace-nowrap">
                        {isoDateToBr(item.dataPagamentoIso)}
                      </td>
                      <td className="px-5 py-3 text-right font-semibold text-emerald-700 whitespace-nowrap">
                        {privacyMode
                          ? maskCurrency(true, item.valor)
                          : formatCurrency(item.valor)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Detalhes técnicos do layout oficial (colapsável) */}
      <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
        <button
          type="button"
          onClick={() => setShowLayoutDetails((prev) => !prev)}
          className="flex w-full items-center justify-between px-5 py-3.5 text-left text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
        >
          <span>
            Ver especificações do layout oficial CSV (Carnê-Leão Web / Receita Saúde — Psicólogo)
          </span>
          {showLayoutDetails ? (
            <ChevronUp className="h-4 w-4 text-slate-400" />
          ) : (
            <ChevronDown className="h-4 w-4 text-slate-400" />
          )}
        </button>

        {showLayoutDetails && (
          <div className="border-t border-slate-100 px-5 py-4 text-xs text-slate-600 space-y-2 leading-relaxed">
            <p>
              O arquivo gerado segue o layout de importação em lote do{' '}
              <strong>Carnê-Leão Web / Receita Saúde</strong> da Receita Federal:
            </p>
            <ul className="list-disc pl-5 space-y-1">
              <li>
                Separado por ponto e vírgula (<code>;</code>), sem linha de cabeçalho, até{' '}
                <strong>{RECEITA_SAUDE_MAX_ROWS_PER_FILE} linhas por arquivo</strong> (divisão
                automática quando ultrapassar).
              </li>
              <li>
                Ordem das 12 posições: <code>Data do pagamento (DD/MM/AAAA)</code>;{' '}
                <code>{RECEITA_SAUDE_CODIGO_RENDIMENTO}</code> (rendimento não assalariado);{' '}
                <code>{RECEITA_SAUDE_OCUPACAO_PSICOLOGO}</code> (Psicólogo);{' '}
                <code>Valor com vírgula sem milhar</code>; <code>Dedução (vazio)</code>;{' '}
                <code>Descrição</code>; <code>PF</code>; <code>CPF pagador (11 dígitos)</code>;{' '}
                <code>CPF beneficiário (11 dígitos)</code>; campos finais vazios preservados.
              </li>
              <li>
                No e-CAC, acesse <strong>Carnê-Leão Web &gt; Escrituração &gt; Importar Escrituração</strong>{' '}
                e clique em <strong>Analisar Arquivo</strong> antes de confirmar.
              </li>
            </ul>
          </div>
        )}
      </div>
    </div>
  )
}
