import {
  getSessionReceivedAmount,
  shouldCountSessionAsRecebido,
} from '@/lib/sessionBilling'
import {
  formatCpf,
  getTodaySaoPauloIso,
  isoDateToBr,
  isValidCpf,
  toSaoPauloDateIso,
} from '@/lib/utils'
import type {
  Paciente,
  ReceitaSaudeCompetencia,
  Sessao,
} from '@/types/database'

export const RECEITA_SAUDE_MAX_ROWS_PER_FILE = 1000
export const RECEITA_SAUDE_CODIGO_RENDIMENTO = 'R01.001.001'
export const RECEITA_SAUDE_OCUPACAO_PSICOLOGO = '255'

export interface ReceitaSaudeItemApto {
  sessaoId: string
  pacienteId: string
  pacienteNome: string
  cpfDigits: string
  cpfFormatado: string
  dataPagamentoIso: string
  dataSessaoIso: string
  valor: number
  descricao: string
}

export interface ReceitaSaudeItemSemCpf {
  sessaoId: string
  pacienteId: string
  pacienteNome: string
  cpfAtual: string | null
  motivo: 'sem_cpf' | 'cpf_invalido'
  dataPagamentoIso: string
  valor: number
}

export interface ReceitaSaudeItemFuturo {
  sessaoId: string
  pacienteId: string
  pacienteNome: string
  dataPagamentoIso: string
  valor: number
}

export interface ReceitaSaudeResumoMes {
  ano: number
  mes: number // 1..12
  aptos: ReceitaSaudeItemApto[]
  semCpf: ReceitaSaudeItemSemCpf[]
  futuros: ReceitaSaudeItemFuturo[]
  totalValorAptos: number
  totalValorSemCpf: number
  totalValorFuturos: number
  quantidadeArquivos: number
}

export interface ReceitaSaudeCsvFile {
  filename: string
  content: string
  rowCount: number
  partIndex: number
  totalParts: number
}

export interface ReceitaSaudeMesPendente {
  ano: number
  mes: number // 1..12
  quantidadePagamentos: number
  valorTotal: number
}

/**
 * Retorna a data efetiva do pagamento em formato YYYY-MM-DD (America/Sao_Paulo).
 */
export function getSessaoPaymentDateIso(sessao: Sessao): string {
  const raw = (sessao.data_pagamento ?? '').trim().slice(0, 10)
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
    return raw
  }
  return toSaoPauloDateIso(sessao.data_hora)
}

/**
 * Higieniza descrição para CSV do Carnê-Leão Web / Receita Saúde:
 * remove ponto e vírgula, quebras de linha e prefixos de fórmula; limita a 255 caracteres.
 */
function sanitizeReceitaSaudeDescription(text: string): string {
  let clean = text
    .replace(/[;\r\n\t]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  while (/^[=+\-@]/.test(clean)) {
    clean = clean.slice(1).trimStart()
  }
  return clean.slice(0, 255)
}

/**
 * Extrai somente pagamentos efetivamente recebidos (status pago) no mês/ano escolhido,
 * separando os prontos para o CSV oficial dos que ficaram de fora por ausência/erro de CPF.
 */
export function buildReceitaSaudeResumoMes(
  sessoes: Sessao[],
  pacientesById: Map<string, Paciente>,
  ano: number,
  mes1Based: number,
): ReceitaSaudeResumoMes {
  const targetPrefix = `${ano}-${String(mes1Based).padStart(2, '0')}`
  const todayIso = getTodaySaoPauloIso()
  const aptos: ReceitaSaudeItemApto[] = []
  const semCpf: ReceitaSaudeItemSemCpf[] = []
  const futuros: ReceitaSaudeItemFuturo[] = []

  for (const s of sessoes) {
    // Regra obrigatória: apenas sessões efetivamente pagas e recebidas
    if (s.status_pagamento !== 'pago') continue
    if (!shouldCountSessionAsRecebido(s)) continue

    const valor = Math.round(getSessionReceivedAmount(s) * 100) / 100
    if (valor <= 0) continue

    const dataPagamentoIso = getSessaoPaymentDateIso(s)
    if (!dataPagamentoIso.startsWith(targetPrefix)) continue

    const paciente = pacientesById.get(s.paciente_id)
    const pacienteNome = paciente?.nome ?? 'Paciente'

    // Recibo oficial não pode ter data futura: separa antes de entrar no arquivo ou na lista de pendência de CPF
    if (dataPagamentoIso > todayIso) {
      futuros.push({
        sessaoId: s.id,
        pacienteId: s.paciente_id,
        pacienteNome,
        dataPagamentoIso,
        valor,
      })
      continue
    }

    const rawCpf = (paciente?.cpf ?? '').trim()
    const cpfDigits = rawCpf.replace(/\D/g, '')

    if (!rawCpf || cpfDigits.length === 0) {
      semCpf.push({
        sessaoId: s.id,
        pacienteId: s.paciente_id,
        pacienteNome,
        cpfAtual: null,
        motivo: 'sem_cpf',
        dataPagamentoIso,
        valor,
      })
      continue
    }

    if (!isValidCpf(cpfDigits)) {
      semCpf.push({
        sessaoId: s.id,
        pacienteId: s.paciente_id,
        pacienteNome,
        cpfAtual: rawCpf,
        motivo: 'cpf_invalido',
        dataPagamentoIso,
        valor,
      })
      continue
    }

    const dataSessaoIso = toSaoPauloDateIso(s.data_hora)
    const descricao = sanitizeReceitaSaudeDescription(
      `Sessao de psicoterapia - atendimento em ${isoDateToBr(dataSessaoIso)}`,
    )

    aptos.push({
      sessaoId: s.id,
      pacienteId: s.paciente_id,
      pacienteNome,
      cpfDigits,
      cpfFormatado: formatCpf(cpfDigits),
      dataPagamentoIso,
      dataSessaoIso,
      valor,
      descricao,
    })
  }

  aptos.sort((a, b) => a.dataPagamentoIso.localeCompare(b.dataPagamentoIso))
  semCpf.sort((a, b) => a.dataPagamentoIso.localeCompare(b.dataPagamentoIso))
  futuros.sort((a, b) => a.dataPagamentoIso.localeCompare(b.dataPagamentoIso))

  const totalValorAptos =
    Math.round(aptos.reduce((acc, item) => acc + item.valor, 0) * 100) / 100
  const totalValorSemCpf =
    Math.round(semCpf.reduce((acc, item) => acc + item.valor, 0) * 100) / 100
  const totalValorFuturos =
    Math.round(futuros.reduce((acc, item) => acc + item.valor, 0) * 100) / 100
  const quantidadeArquivos =
    aptos.length === 0 ? 0 : Math.ceil(aptos.length / RECEITA_SAUDE_MAX_ROWS_PER_FILE)

  return {
    ano,
    mes: mes1Based,
    aptos,
    semCpf,
    futuros,
    totalValorAptos,
    totalValorSemCpf,
    totalValorFuturos,
    quantidadeArquivos,
  }
}

/**
 * Formata uma linha no layout oficial do Carnê-Leão Web / Receita Saúde (separado por ';', 12 campos posicionais):
 * 1. Data do pagamento (DD/MM/AAAA)
 * 2. Código do rendimento (R01.001.001)
 * 3. Código da ocupação (255 = Psicólogo)
 * 4. Valor recebido (vírgula decimal, sem separador de milhar)
 * 5. Valor da dedução (vazio)
 * 6. Descrição / Histórico (até 255 caracteres)
 * 7. Recebido de (PF)
 * 8. CPF do pagador (11 dígitos sem máscara)
 * 9. CPF do beneficiário (11 dígitos sem máscara)
 * 10. Indicador CPF não informado (vazio)
 * 11. CNPJ (vazio)
 * 12. Indicador de IRRF (vazio)
 */
export function formatReceitaSaudeCsvLine(item: ReceitaSaudeItemApto): string {
  const cols = [
    isoDateToBr(item.dataPagamentoIso),
    RECEITA_SAUDE_CODIGO_RENDIMENTO,
    RECEITA_SAUDE_OCUPACAO_PSICOLOGO,
    item.valor.toFixed(2).replace('.', ','),
    '',
    sanitizeReceitaSaudeDescription(item.descricao),
    'PF',
    item.cpfDigits,
    item.cpfDigits,
    '',
    '',
    '',
  ]
  return cols.join(';')
}

/**
 * Gera um ou mais arquivos CSV (respeitando o limite oficial de 1.000 linhas por arquivo).
 * O layout oficial do Carnê-Leão Web / Receita Saúde não leva linha de cabeçalho.
 */
export function buildReceitaSaudeCsvFiles(
  aptos: ReceitaSaudeItemApto[],
  ano: number,
  mes1Based: number,
): ReceitaSaudeCsvFile[] {
  if (aptos.length === 0) return []

  const ym = `${ano}-${String(mes1Based).padStart(2, '0')}`
  const totalParts = Math.ceil(aptos.length / RECEITA_SAUDE_MAX_ROWS_PER_FILE)
  const files: ReceitaSaudeCsvFile[] = []

  for (let part = 0; part < totalParts; part += 1) {
    const start = part * RECEITA_SAUDE_MAX_ROWS_PER_FILE
    const slice = aptos.slice(start, start + RECEITA_SAUDE_MAX_ROWS_PER_FILE)
    const lines = slice.map(formatReceitaSaudeCsvLine)
    const filename =
      totalParts === 1
        ? `receita-saude-${ym}.csv`
        : `receita-saude-${ym}-parte-${part + 1}-de-${totalParts}.csv`

    files.push({
      filename,
      content: `${lines.join('\r\n')}\r\n`,
      rowCount: slice.length,
      partIndex: part + 1,
      totalParts,
    })
  }

  return files
}

/**
 * Baixa todos os arquivos CSV gerados (com leve espaçamento quando há mais de 1 arquivo).
 */
export function downloadReceitaSaudeCsvFiles(files: ReceitaSaudeCsvFile[]) {
  files.forEach((file, idx) => {
    window.setTimeout(() => {
      const blob = new Blob([file.content], { type: 'text/csv;charset=utf-8' })
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = file.filename
      document.body.appendChild(link)
      link.click()
      document.body.removeChild(link)
      URL.revokeObjectURL(url)
    }, idx * 250)
  })
}

/**
 * Lista competências (mês/ano) que possuem pagamentos recebidos e ainda NÃO foram marcadas como emitidas.
 */
export function getPendingReceitaSaudeMonths(
  sessoes: Sessao[],
  competencias: ReceitaSaudeCompetencia[],
): ReceitaSaudeMesPendente[] {
  const emittedSet = new Set(
    competencias.filter((c) => c.emitido).map((c) => `${c.ano}-${String(c.mes).padStart(2, '0')}`),
  )

  const todayIso = getTodaySaoPauloIso()
  const bucket = new Map<string, ReceitaSaudeMesPendente>()

  for (const s of sessoes) {
    if (s.status_pagamento !== 'pago') continue
    if (!shouldCountSessionAsRecebido(s)) continue
    const valor = Math.round(getSessionReceivedAmount(s) * 100) / 100
    if (valor <= 0) continue

    const payIso = getSessaoPaymentDateIso(s)
    if (payIso > todayIso) continue
    const key = payIso.slice(0, 7) // YYYY-MM
    if (emittedSet.has(key)) continue

    const [anoStr, mesStr] = key.split('-')
    const ano = Number.parseInt(anoStr, 10)
    const mes = Number.parseInt(mesStr, 10)
    if (!ano || !mes) continue

    const existing = bucket.get(key)
    if (existing) {
      existing.quantidadePagamentos += 1
      existing.valorTotal = Math.round((existing.valorTotal + valor) * 100) / 100
    } else {
      bucket.set(key, { ano, mes, quantidadePagamentos: 1, valorTotal: valor })
    }
  }

  return Array.from(bucket.values()).sort((a, b) =>
    a.ano !== b.ano ? b.ano - a.ano : b.mes - a.mes,
  )
}
