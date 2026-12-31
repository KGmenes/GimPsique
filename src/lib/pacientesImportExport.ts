import * as XLSX from 'xlsx'
import { validarArquivoUploadServidor } from '@/lib/accountSecurity'
import {
  formatCpf,
  formatCurrency,
  formatPhoneBr,
  formatShortDatePtBr,
  formatTimePtBr,
  getTodaySaoPauloIso,
  isoDateToBr,
  isValidCpf,
  isValidEmail,
  MAX_SESSION_VALUE,
  normalizeSearchText,
  parseDateBrToIso,
  toSaoPauloDateIso,
  validateMonetaryValue,
} from '@/lib/utils'
import {
  getEffectivePaymentStatus,
  getSessionReceivedAmount,
  shouldIncludeSessionInFinanceiro,
} from '@/lib/sessionBilling'
import type {
  ModalidadePreferida,
  Paciente,
  PacienteStatus,
  Psicologo,
  Sessao,
  TransacaoFinanceira,
} from '@/types/database'

export const MAX_IMPORT_FILE_BYTES = 5 * 1024 * 1024 // 5 MB
export const MAX_IMPORT_ROWS = 2000

export type ImportFieldKey =
  | '__ignore__'
  | 'nome'
  | 'telefone'
  | 'whatsapp'
  | 'email'
  | 'cpf'
  | 'data_nascimento'
  | 'valor_sessao'
  | 'endereco'
  | 'responsavel_legal'
  | 'observacoes'
  | 'profissao'
  | 'genero'
  | 'estado_civil'
  | 'modalidade_preferida'
  | 'status'
  | 'queixa_principal'

export const IMPORT_FIELD_OPTIONS: { key: ImportFieldKey; label: string }[] = [
  { key: '__ignore__', label: 'Ignorar esta coluna' },
  { key: 'nome', label: 'Nome completo *' },
  { key: 'telefone', label: 'Telefone' },
  { key: 'whatsapp', label: 'WhatsApp / Celular' },
  { key: 'email', label: 'E-mail' },
  { key: 'cpf', label: 'CPF' },
  { key: 'data_nascimento', label: 'Data de nascimento' },
  { key: 'valor_sessao', label: 'Valor da sessão (R$)' },
  { key: 'endereco', label: 'Endereço' },
  { key: 'responsavel_legal', label: 'Responsável legal' },
  { key: 'observacoes', label: 'Observações / Notas' },
  { key: 'profissao', label: 'Profissão' },
  { key: 'genero', label: 'Gênero' },
  { key: 'estado_civil', label: 'Estado civil' },
  { key: 'modalidade_preferida', label: 'Modalidade preferida' },
  { key: 'status', label: 'Status (Ativo / Pausa / Alta / Inativo)' },
  { key: 'queixa_principal', label: 'Queixa principal' },
]

/**
 * Cabeçalhos canônicos usados tanto no modelo CSV quanto na exportação Excel,
 * garantindo reimportação 100% compatível.
 */
export const CANONICAL_EXPORT_HEADERS = [
  'Nome completo',
  'Telefone',
  'WhatsApp',
  'E-mail',
  'CPF',
  'Data de nascimento',
  'Valor da sessão',
  'Endereço',
  'Responsável',
  'Profissão',
  'Gênero',
  'Estado civil',
  'Modalidade',
  'Status',
  'Queixa principal',
  'Observações',
] as const

const HEADER_SYNONYMS: Record<Exclude<ImportFieldKey, '__ignore__'>, string[]> = {
  nome: [
    'nome',
    'nome completo',
    'paciente',
    'nome do paciente',
    'nome paciente',
    'cliente',
    'nome do cliente',
    'nome cliente',
    'full name',
    'name',
    'pessoa',
  ],
  whatsapp: [
    'whatsapp',
    'whats',
    'zap',
    'wpp',
    'celular',
    'cel',
    'telefone celular',
    'fone celular',
    'mobile',
  ],
  telefone: [
    'telefone',
    'fone',
    'tel',
    'contato',
    'telefone fixo',
    'telefone principal',
    'numero',
    'phone',
  ],
  email: ['email', 'e-mail', 'correio eletronico', 'mail', 'endereco de email'],
  cpf: ['cpf', 'documento', 'doc', 'cpf/cnpj', 'cpf paciente', 'cpf do paciente', 'num cpf'],
  data_nascimento: [
    'data de nascimento',
    'data nascimento',
    'nascimento',
    'aniversario',
    'dt nascimento',
    'dt nasc',
    'data nasc',
    'nasc',
    'dn',
    'birth',
    'birthday',
  ],
  valor_sessao: [
    'valor da sessao',
    'valor sessao',
    'valor',
    'preco',
    'valor consulta',
    'valor da consulta',
    'honorario',
    'honorarios',
    'tarifa',
    'mensalidade',
    'valor combinado',
  ],
  endereco: [
    'endereco',
    'logradouro',
    'rua',
    'morada',
    'residencia',
    'endereco completo',
    'address',
  ],
  responsavel_legal: [
    'responsavel',
    'responsavel legal',
    'responsavel financeiro',
    'nome do responsavel',
    'tutor',
    'mae',
    'pai',
    'guardian',
  ],
  observacoes: [
    'observacoes',
    'observacao',
    'obs',
    'notas',
    'nota',
    'anotacoes',
    'comentarios',
    'comentario',
    'detalhes',
  ],
  profissao: ['profissao', 'ocupacao', 'cargo', 'trabalho', 'atividade profissional'],
  genero: ['genero', 'sexo', 'identidade de genero'],
  estado_civil: ['estado civil', 'est civil'],
  modalidade_preferida: ['modalidade', 'modalidade preferida', 'tipo atendimento', 'atendimento'],
  status: ['status', 'situacao', 'ativo'],
  queixa_principal: ['queixa', 'queixa principal', 'demanda', 'motivo', 'motivo consulta'],
}

/**
 * Neutraliza caracteres de controle e prefixos de fórmula ao importar texto.
 */
export function sanitizeImportedText(raw: unknown, maxLen = 1000): string {
  if (raw === null || raw === undefined) return ''
  const rawStr = String(raw).replace(/\r\n/g, '\n')
  let cleaned = ''
  for (let i = 0; i < rawStr.length; i += 1) {
    const code = rawStr.charCodeAt(i)
    if (code === 9 || code === 10 || (code >= 32 && code !== 127)) {
      cleaned += rawStr[i]
    }
  }
  let str = cleaned.trim()

  // Impede que células iniciadas por fórmula sejam interpretadas como fórmula
  while (str.startsWith('=') || str.startsWith('\t') || str.startsWith('\r')) {
    str = str.slice(1).trimStart()
  }
  return str.slice(0, maxLen)
}

/**
 * Protege células de texto exportadas contra CSV/Excel Formula Injection (=, +, -, @).
 */
export function neutralizeFormulaForExport(raw: string | null | undefined): string {
  if (!raw) return ''
  const str = String(raw).trim()
  if (!str) return ''
  if (/^[=@\t\r]/.test(str)) {
    return `'${str}`
  }
  if (/^[+-]/.test(str) && !/^[+-]?\d/.test(str)) {
    return `'${str}`
  }
  return str
}

function normalizeHeaderKey(header: string): string {
  return normalizeSearchText(header)
    .replace(/[_/\\().:-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

export function autoMapHeaders(headers: string[]): ImportFieldKey[] {
  const used = new Set<ImportFieldKey>()

  return headers.map((rawHeader) => {
    const norm = normalizeHeaderKey(rawHeader)
    if (!norm) return '__ignore__'

    // 1. Match exato primeiro
    for (const [field, synonyms] of Object.entries(HEADER_SYNONYMS) as [
      Exclude<ImportFieldKey, '__ignore__'>,
      string[],
    ][]) {
      if (used.has(field)) continue
      if (synonyms.some((syn) => normalizeHeaderKey(syn) === norm)) {
        used.add(field)
        return field
      }
    }

    // 2. Match parcial seguro (cabeçalho contém sinônimo ou vice-versa)
    for (const [field, synonyms] of Object.entries(HEADER_SYNONYMS) as [
      Exclude<ImportFieldKey, '__ignore__'>,
      string[],
    ][]) {
      if (used.has(field)) continue
      if (
        synonyms.some((syn) => {
          const normSyn = normalizeHeaderKey(syn)
          return normSyn.length >= 3 && (norm.includes(normSyn) || normSyn.includes(norm))
        })
      ) {
        used.add(field)
        return field
      }
    }

    return '__ignore__'
  })
}

export interface ParsedSpreadsheet {
  fileName: string
  headers: string[]
  rows: string[][]
  suggestedMapping: ImportFieldKey[]
}

function hasPrefix(bytes: Uint8Array, prefix: number[]): boolean {
  if (bytes.length < prefix.length) return false
  for (let i = 0; i < prefix.length; i += 1) {
    if (bytes[i] !== prefix[i]) return false
  }
  return true
}

function decodeCsvBytes(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer)
  // Tenta UTF-8 rigoroso; se falhar (acentos Windows-1252 / Latin-1 do Excel antigo), faz fallback
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  } catch {
    return new TextDecoder('windows-1252').decode(bytes)
  }
}

function parseCsvTextToMatrix(text: string): string[][] {
  const cleanText = text.replace(/^\uFEFF/, '')
  const firstLine = cleanText.split(/\r?\n/).find((line) => line.trim().length > 0) ?? ''
  const semicolons = (firstLine.match(/;/g) ?? []).length
  const commas = (firstLine.match(/,/g) ?? []).length
  const tabs = (firstLine.match(/\t/g) ?? []).length

  const delimiter = tabs > semicolons && tabs > commas ? '\t' : semicolons >= commas && semicolons > 0 ? ';' : ','

  const rows: string[][] = []
  let currentRow: string[] = []
  let currentField = ''
  let inQuotes = false

  for (let i = 0; i < cleanText.length; i += 1) {
    const ch = cleanText[i]
    const next = cleanText[i + 1]

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        currentField += '"'
        i += 1
      } else if (ch === '"') {
        inQuotes = false
      } else {
        currentField += ch
      }
    } else if (ch === '"') {
      inQuotes = true
    } else if (ch === delimiter) {
      currentRow.push(sanitizeImportedText(currentField))
      currentField = ''
    } else if (ch === '\r' && next === '\n') {
      currentRow.push(sanitizeImportedText(currentField))
      rows.push(currentRow)
      currentRow = []
      currentField = ''
      i += 1
    } else if (ch === '\n' || ch === '\r') {
      currentRow.push(sanitizeImportedText(currentField))
      rows.push(currentRow)
      currentRow = []
      currentField = ''
    } else {
      currentField += ch
    }
  }

  if (currentField.length > 0 || currentRow.length > 0) {
    currentRow.push(sanitizeImportedText(currentField))
    rows.push(currentRow)
  }

  return rows.filter((r) => r.some((cell) => cell.trim().length > 0))
}

/**
 * Valida extensão, tamanho e assinatura binária (magic bytes) e lê CSV / XLSX / XLS
 * exclusivamente no navegador (nenhum arquivo vai para o servidor; nenhuma fórmula é executada).
 */
export async function parseSpreadsheetFile(file: File): Promise<ParsedSpreadsheet> {
  const lowerName = file.name.toLowerCase()
  const isCsv = lowerName.endsWith('.csv')
  const isXlsx = lowerName.endsWith('.xlsx')
  const isXls = lowerName.endsWith('.xls')

  if (!isCsv && !isXlsx && !isXls) {
    throw new Error(
      'Formato não suportado. Envie uma planilha .csv, .xlsx ou .xls (Excel).',
    )
  }

  if (file.size === 0) {
    throw new Error('O arquivo selecionado está vazio.')
  }

  if (file.size > MAX_IMPORT_FILE_BYTES) {
    throw new Error('O arquivo ultrapassa o limite de 5 MB. Divida em arquivos menores.')
  }

  // Valida tipo real (magic bytes) e tamanho também no servidor, sem jamais executar o arquivo
  await validarArquivoUploadServidor(file, 'importacao_pacientes')

  const buffer = await file.arrayBuffer()
  const bytes = new Uint8Array(buffer)

  // Valida assinatura real do arquivo (bloqueia arquivos renomeados como .csv/.xlsx)
  if (isXlsx) {
    const isZip =
      hasPrefix(bytes, [0x50, 0x4b, 0x03, 0x04]) || hasPrefix(bytes, [0x50, 0x4b, 0x05, 0x06])
    if (!isZip) {
      throw new Error('Este arquivo .xlsx não parece ser uma planilha Excel válida.')
    }
  } else if (isXls) {
    const isOle2 = hasPrefix(bytes, [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1])
    if (!isOle2) {
      throw new Error('Este arquivo .xls não parece ser uma planilha Excel válida.')
    }
  } else if (isCsv) {
    const isBinarySignature =
      hasPrefix(bytes, [0x25, 0x50, 0x44, 0x46]) || // %PDF
      hasPrefix(bytes, [0x89, 0x50, 0x4e, 0x47]) || // PNG
      hasPrefix(bytes, [0xff, 0xd8, 0xff]) || // JPEG
      hasPrefix(bytes, [0x4d, 0x5a]) || // EXE/DLL
      hasPrefix(bytes, [0x50, 0x4b, 0x03, 0x04]) // ZIP
    const sampleLen = Math.min(bytes.length, 4096)
    let hasNulByte = false
    for (let i = 0; i < sampleLen; i += 1) {
      if (bytes[i] === 0) {
        hasNulByte = true
        break
      }
    }
    if (isBinarySignature || hasNulByte) {
      throw new Error('O arquivo selecionado não é um CSV de texto válido.')
    }
  }

  let matrix: string[][]
  if (isCsv) {
    const text = decodeCsvBytes(buffer)
    matrix = parseCsvTextToMatrix(text)
  } else {
    const workbook = XLSX.read(buffer, {
      type: 'array',
      cellFormula: false,
      cellHTML: false,
      cellDates: false,
      cellNF: false,
    })
    const firstSheetName = workbook.SheetNames[0]
    if (!firstSheetName) {
      throw new Error('A planilha não contém nenhuma aba com dados.')
    }
    const sheet = workbook.Sheets[firstSheetName]
    const rawMatrix = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
      header: 1,
      raw: false,
      defval: '',
      blankrows: false,
    })
    matrix = rawMatrix
      .map((row) => (Array.isArray(row) ? row.map((cell) => sanitizeImportedText(cell)) : []))
      .filter((r) => r.some((cell) => cell.length > 0))
  }

  if (matrix.length < 2) {
    throw new Error(
      'A planilha precisa ter pelo menos 1 linha de cabeçalho e 1 linha de dados de paciente.',
    )
  }

  const headers = matrix[0].map((h, idx) => h || `Coluna ${idx + 1}`)
  const dataRows = matrix.slice(1, MAX_IMPORT_ROWS + 1).map((row) => {
    const padded = [...row]
    while (padded.length < headers.length) padded.push('')
    return padded.slice(0, headers.length)
  })

  return {
    fileName: file.name,
    headers,
    rows: dataRows,
    suggestedMapping: autoMapHeaders(headers),
  }
}

function parseFlexibleBirthDate(raw: string): string | null {
  const trimmed = raw.trim()
  if (!trimmed) return null

  // 1. Formatos BR/ISO comuns (dd/mm/aaaa, d/m/aaaa, dd-mm-aaaa, yyyy-mm-dd)
  const normalizedSlashes = trimmed.replace(/\./g, '/').replace(/-/g, '/')
  const brFlexible = normalizedSlashes.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/)
  if (brFlexible) {
    const d = brFlexible[1].padStart(2, '0')
    const m = brFlexible[2].padStart(2, '0')
    const y = brFlexible[3]
    return parseDateBrToIso(`${d}/${m}/${y}`)
  }

  const isoFlexible = normalizedSlashes.match(/^(\d{4})\/(\d{1,2})\/(\d{1,2})$/)
  if (isoFlexible) {
    const y = isoFlexible[1]
    const m = isoFlexible[2].padStart(2, '0')
    const d = isoFlexible[3].padStart(2, '0')
    return parseDateBrToIso(`${y}-${m}-${d}`)
  }

  // 2. Número serial de data do Excel (ex.: 32947 = 15/03/1990)
  if (/^\d{4,5}(\.\d+)?$/.test(trimmed)) {
    const serial = Math.floor(Number.parseFloat(trimmed))
    if (serial >= 1 && serial <= 80000) {
      const epoch = new Date(Date.UTC(1899, 11, 30))
      epoch.setUTCDate(epoch.getUTCDate() + serial)
      const iso = epoch.toISOString().slice(0, 10)
      return parseDateBrToIso(iso)
    }
  }

  return parseDateBrToIso(trimmed)
}

function normalizeImportedStatus(raw: string): PacienteStatus {
  const norm = normalizeSearchText(raw)
  if (norm.includes('inativ')) return 'inativo'
  if (norm.includes('pausa')) return 'pausa'
  if (norm.includes('alta')) return 'alta'
  return 'ativo'
}

function normalizeImportedModalidade(raw: string): ModalidadePreferida {
  const norm = normalizeSearchText(raw)
  if (norm.includes('presenc')) return 'presencial'
  if (norm.includes('hibrid')) return 'hibrido'
  return 'online'
}

export interface InterpretedPatientPayload {
  nome: string
  status: PacienteStatus
  data_nascimento: string | null
  genero: string | null
  cpf: string | null
  estado_civil: string | null
  profissao: string | null
  telefone: string | null
  whatsapp: string | null
  email: string | null
  endereco: string | null
  responsavel_legal: string | null
  valor_sessao: number | null
  modalidade_preferida: ModalidadePreferida
  queixa_principal: string | null
  observacoes: string | null
}

export interface AnalyzedImportRow {
  rowNumber: number // número real na planilha (cabeçalho = linha 1, dados começam em 2)
  status: 'new' | 'duplicate' | 'invalid'
  reason?: string
  matchedPacienteId?: string
  matchedPacienteName?: string
  duplicateMatchBy?: 'cpf' | 'nome_telefone' | 'planilha'
  payload?: InterpretedPatientPayload
  displaySummary: {
    nome: string
    telefone: string
    cpf: string
    dataNascimento: string
    valorSessao: string
  }
}

export interface ImportAnalysisResult {
  rows: AnalyzedImportRow[]
  newCount: number
  duplicateCount: number
  invalidCount: number
}

function phoneDigits(raw: string | null | undefined): string {
  return (raw ?? '').replace(/\D/g, '')
}

export function analyzeImportRows(
  rawRows: string[][],
  mapping: ImportFieldKey[],
  existingPatients: Paciente[],
): ImportAnalysisResult {
  const todayIso = getTodaySaoPauloIso()

  // Índices de pacientes já cadastrados
  const existingByCpf = new Map<string, Paciente>()
  const existingByNamePhone = new Map<string, Paciente>()

  for (const p of existingPatients) {
    const cpfDig = (p.cpf ?? '').replace(/\D/g, '')
    if (cpfDig.length === 11) existingByCpf.set(cpfDig, p)

    const normName = normalizeSearchText(p.nome)
    const phones = [phoneDigits(p.telefone), phoneDigits(p.whatsapp)].filter((d) => d.length >= 8)
    for (const ph of phones) {
      existingByNamePhone.set(`${normName}|${ph}`, p)
    }
  }

  // Controle de duplicatas dentro da própria planilha
  const seenInFileCpf = new Set<string>()
  const seenInFileNamePhone = new Set<string>()

  const analyzed: AnalyzedImportRow[] = []
  let newCount = 0
  let duplicateCount = 0
  let invalidCount = 0

  for (let i = 0; i < rawRows.length; i += 1) {
    const row = rawRows[i]
    const rowNumber = i + 2

    const values: Partial<Record<Exclude<ImportFieldKey, '__ignore__'>, string>> = {}
    for (let colIdx = 0; colIdx < mapping.length; colIdx += 1) {
      const target = mapping[colIdx]
      if (!target || target === '__ignore__') continue
      const cell = sanitizeImportedText(row[colIdx] ?? '')
      if (!cell) continue
      if (target === 'observacoes' && values.observacoes) {
        values.observacoes = `${values.observacoes} | ${cell}`
      } else if (!values[target]) {
        values[target] = cell
      }
    }

    const rawNome = (values.nome ?? '').trim()
    const rawCpf = (values.cpf ?? '').trim()
    const rawBirth = (values.data_nascimento ?? '').trim()
    const rawEmail = (values.email ?? '').trim()
    const rawTel = (values.telefone ?? '').trim()
    const rawWpp = (values.whatsapp ?? '').trim()
    const rawValor = (values.valor_sessao ?? '').trim()

    const formattedCpf = rawCpf ? formatCpf(rawCpf) : ''
    const formattedTel = rawTel ? formatPhoneBr(rawTel) : ''
    const formattedWpp = rawWpp ? formatPhoneBr(rawWpp) : ''
    const previewValorCheck = rawValor
      ? validateMonetaryValue(rawValor, MAX_SESSION_VALUE)
      : { value: null, error: null }
    const formattedValorPreview =
      previewValorCheck.value !== null
        ? formatCurrency(previewValorCheck.value)
        : rawValor || '-'

    const baseDisplay = {
      nome: rawNome || '(sem nome)',
      telefone: formattedWpp || formattedTel || '-',
      cpf: formattedCpf || '-',
      dataNascimento: rawBirth || '-',
      valorSessao: formattedValorPreview,
    }

    // 1. Nome obrigatório (mínimo 3 letras)
    const letterCount = rawNome.replace(/[^A-Za-zÀ-ÿ]/g, '').length
    if (!rawNome || letterCount < 3) {
      invalidCount += 1
      analyzed.push({
        rowNumber,
        status: 'invalid',
        reason: 'Nome ausente ou muito curto (mínimo 3 letras).',
        displaySummary: baseDisplay,
      })
      continue
    }

    // 2. CPF (quando preenchido, precisa ser válido)
    let validCpf: string | null = null
    if (rawCpf) {
      if (!isValidCpf(rawCpf)) {
        invalidCount += 1
        analyzed.push({
          rowNumber,
          status: 'invalid',
          reason: `CPF inválido ("${rawCpf}").`,
          displaySummary: baseDisplay,
        })
        continue
      }
      validCpf = formatCpf(rawCpf)
    }

    // 3. Data de nascimento (quando preenchida, precisa ser real e não futura)
    let validBirthIso: string | null = null
    if (rawBirth) {
      const parsed = parseFlexibleBirthDate(rawBirth)
      if (!parsed || parsed > todayIso) {
        invalidCount += 1
        analyzed.push({
          rowNumber,
          status: 'invalid',
          reason: `Data de nascimento impossível ou no futuro ("${rawBirth}").`,
          displaySummary: baseDisplay,
        })
        continue
      }
      validBirthIso = parsed
    }

    // 4. E-mail (quando preenchido, formato válido)
    let validEmail: string | null = null
    if (rawEmail) {
      if (!isValidEmail(rawEmail)) {
        invalidCount += 1
        analyzed.push({
          rowNumber,
          status: 'invalid',
          reason: `E-mail inválido ("${rawEmail}").`,
          displaySummary: baseDisplay,
        })
        continue
      }
      validEmail = rawEmail.toLowerCase()
    }

    // 5. Valor da sessão (quando preenchido, número válido)
    let validValor: number | null = null
    if (rawValor) {
      const check = validateMonetaryValue(rawValor, MAX_SESSION_VALUE)
      if (check.error) {
        invalidCount += 1
        analyzed.push({
          rowNumber,
          status: 'invalid',
          reason: `Valor da sessão inválido ("${rawValor}").`,
          displaySummary: baseDisplay,
        })
        continue
      }
      validValor = check.value
    }

    const payload: InterpretedPatientPayload = {
      nome: rawNome,
      status: values.status ? normalizeImportedStatus(values.status) : 'ativo',
      data_nascimento: validBirthIso,
      genero: values.genero?.trim() || null,
      cpf: validCpf,
      estado_civil: values.estado_civil?.trim() || null,
      profissao: values.profissao?.trim() || null,
      telefone: formattedTel || null,
      whatsapp: formattedWpp || null,
      email: validEmail,
      endereco: values.endereco?.trim() || null,
      responsavel_legal: values.responsavel_legal?.trim() || null,
      valor_sessao: validValor,
      modalidade_preferida: values.modalidade_preferida
        ? normalizeImportedModalidade(values.modalidade_preferida)
        : 'online',
      queixa_principal: values.queixa_principal?.trim() || null,
      observacoes: values.observacoes?.trim() || null,
    }

    const displaySummary = {
      nome: payload.nome,
      telefone: payload.whatsapp || payload.telefone || '-',
      cpf: payload.cpf || '-',
      dataNascimento: payload.data_nascimento ? isoDateToBr(payload.data_nascimento) : '-',
      valorSessao:
        payload.valor_sessao !== null ? formatCurrency(payload.valor_sessao) : '-',
    }

    // 6. Detecção de repetidos (mesmo CPF ou mesmo nome + telefone)
    const myCpfDigits = (validCpf ?? '').replace(/\D/g, '')
    const myNormName = normalizeSearchText(payload.nome)
    const myPhones = [phoneDigits(payload.telefone), phoneDigits(payload.whatsapp)].filter(
      (d) => d.length >= 8,
    )

    let matchedExisting: Paciente | undefined
    let matchBy: 'cpf' | 'nome_telefone' | 'planilha' | undefined

    if (myCpfDigits.length === 11 && existingByCpf.has(myCpfDigits)) {
      matchedExisting = existingByCpf.get(myCpfDigits)
      matchBy = 'cpf'
    } else {
      for (const ph of myPhones) {
        const found = existingByNamePhone.get(`${myNormName}|${ph}`)
        if (found) {
          matchedExisting = found
          matchBy = 'nome_telefone'
          break
        }
      }
    }

    if (matchedExisting) {
      duplicateCount += 1
      analyzed.push({
        rowNumber,
        status: 'duplicate',
        matchedPacienteId: matchedExisting.id,
        matchedPacienteName: matchedExisting.nome,
        duplicateMatchBy: matchBy,
        reason:
          matchBy === 'cpf'
            ? 'Paciente já cadastrado com o mesmo CPF.'
            : 'Paciente já cadastrado com o mesmo nome e telefone.',
        payload,
        displaySummary,
      })
      continue
    }

    // Verifica duplicata repetida dentro da própria planilha
    const dupInsideFile =
      (myCpfDigits.length === 11 && seenInFileCpf.has(myCpfDigits)) ||
      myPhones.some((ph) => seenInFileNamePhone.has(`${myNormName}|${ph}`))

    if (dupInsideFile) {
      invalidCount += 1
      analyzed.push({
        rowNumber,
        status: 'invalid',
        duplicateMatchBy: 'planilha',
        reason: 'Linha repetida dentro do próprio arquivo enviado.',
        displaySummary,
      })
      continue
    }

    if (myCpfDigits.length === 11) seenInFileCpf.add(myCpfDigits)
    for (const ph of myPhones) seenInFileNamePhone.add(`${myNormName}|${ph}`)

    newCount += 1
    analyzed.push({
      rowNumber,
      status: 'new',
      payload,
      displaySummary,
    })
  }

  return { rows: analyzed, newCount, duplicateCount, invalidCount }
}

/**
 * Baixa modelo CSV pronto para preencher e reimportar no GimPsique.
 */
export function downloadModeloImportacaoCsv() {
  const headers = [
    'Nome completo',
    'Telefone',
    'WhatsApp',
    'E-mail',
    'CPF',
    'Data de nascimento',
    'Valor da sessão',
    'Endereço',
    'Responsável',
    'Observações',
  ]
  const exampleRow = [
    'Maria Exemplo Silva',
    '(11) 3333-4444',
    '(11) 99999-8888',
    'maria.exemplo@email.com',
    '',
    '15/03/1990',
    '180,00',
    'Rua das Flores, 123, São Paulo/SP',
    '',
    'Linha de exemplo fictícia (você pode apagar e preencher seus pacientes)',
  ]

  const csvContent = `\uFEFF${headers.join(';')}\r\n${exampleRow.join(';')}\r\n`
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = 'modelo-importacao-pacientes-gimpsique.csv'
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
}

function mapPacientesToExportRows(pacientes: Paciente[]): Record<string, string | number>[] {
  return pacientes.map((p) => ({
    'Nome completo': neutralizeFormulaForExport(p.nome),
    Telefone: neutralizeFormulaForExport(p.telefone),
    WhatsApp: neutralizeFormulaForExport(p.whatsapp),
    'E-mail': neutralizeFormulaForExport(p.email),
    CPF: neutralizeFormulaForExport(p.cpf),
    'Data de nascimento': p.data_nascimento ? isoDateToBr(p.data_nascimento) : '',
    'Valor da sessão':
      p.valor_sessao !== null && p.valor_sessao !== undefined ? Number(p.valor_sessao) : '',
    Endereço: neutralizeFormulaForExport(p.endereco),
    Responsável: neutralizeFormulaForExport(p.responsavel_legal),
    Profissão: neutralizeFormulaForExport(p.profissao),
    Gênero: neutralizeFormulaForExport(p.genero),
    'Estado civil': neutralizeFormulaForExport(p.estado_civil),
    Modalidade:
      p.modalidade_preferida === 'presencial'
        ? 'Presencial'
        : p.modalidade_preferida === 'hibrido'
          ? 'Híbrido'
          : 'Online',
    Status:
      p.status === 'inativo'
        ? 'Inativo'
        : p.status === 'pausa'
          ? 'Em pausa'
          : p.status === 'alta'
            ? 'Alta'
            : 'Ativo',
    'Queixa principal': neutralizeFormulaForExport(p.queixa_principal),
    Observações: neutralizeFormulaForExport(p.observacoes),
  }))
}

function downloadWorkbook(wb: XLSX.WorkBook, filename: string) {
  const arrayBuffer = XLSX.write(wb, { bookType: 'xlsx', type: 'array' }) as ArrayBuffer
  const blob = new Blob([arrayBuffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
}

/**
 * Exporta todos os pacientes em Excel (.xlsx) usando cabeçalhos 100% reimportáveis.
 */
export function exportarPacientesExcel(pacientes: Paciente[]) {
  const wb = XLSX.utils.book_new()
  const rows = mapPacientesToExportRows(pacientes)
  const ws =
    rows.length > 0
      ? XLSX.utils.json_to_sheet(rows, { header: [...CANONICAL_EXPORT_HEADERS] })
      : XLSX.utils.aoa_to_sheet([[...CANONICAL_EXPORT_HEADERS]])

  ws['!cols'] = [
    { wch: 28 },
    { wch: 16 },
    { wch: 16 },
    { wch: 26 },
    { wch: 15 },
    { wch: 16 },
    { wch: 15 },
    { wch: 30 },
    { wch: 22 },
    { wch: 18 },
    { wch: 14 },
    { wch: 14 },
    { wch: 14 },
    { wch: 12 },
    { wch: 32 },
    { wch: 36 },
  ]

  XLSX.utils.book_append_sheet(wb, ws, 'Pacientes')
  downloadWorkbook(wb, `gimpsique-pacientes-${getTodaySaoPauloIso()}.xlsx`)
}

/**
 * Exporta backup completo em Excel (.xlsx) com 4 abas:
 * Pacientes, Sessões e Prontuário, Financeiro e Resumo.
 */
export function exportarBackupCompletoExcel(params: {
  psicologo: Psicologo | null
  pacientes: Paciente[]
  sessoes: Sessao[]
  transacoes: TransacaoFinanceira[]
  periodoLabel: string
}) {
  const { psicologo, pacientes, sessoes, transacoes, periodoLabel } = params
  const wb = XLSX.utils.book_new()
  const pacById = new Map<string, Paciente>()
  for (const p of pacientes) pacById.set(p.id, p)

  // Aba 1: Pacientes (reimportável)
  const pacRows = mapPacientesToExportRows(pacientes)
  const wsPac =
    pacRows.length > 0
      ? XLSX.utils.json_to_sheet(pacRows, { header: [...CANONICAL_EXPORT_HEADERS] })
      : XLSX.utils.aoa_to_sheet([[...CANONICAL_EXPORT_HEADERS]])
  XLSX.utils.book_append_sheet(wb, wsPac, 'Pacientes')

  // Aba 2: Sessões e Prontuário
  const sesHeaders = [
    'Data',
    'Horário',
    'Paciente',
    'Status',
    'Modalidade',
    'Duração (min)',
    'Humor (1-10)',
    'Ansiedade (1-10)',
    'Temas abordados',
    'Evolução de Prontuário (CFP)',
    'Anotações privadas',
    'Plano de ação / Casa',
    'Valor (R$)',
    'Status pagamento',
  ]
  const sesRows = sessoes.map((s) => ({
    Data: formatShortDatePtBr(s.data_hora),
    Horário: formatTimePtBr(s.data_hora),
    Paciente: neutralizeFormulaForExport(pacById.get(s.paciente_id)?.nome ?? 'Paciente'),
    Status: s.status,
    Modalidade: s.modalidade === 'online' ? 'Online' : 'Presencial',
    'Duração (min)': s.duracao_minutos,
    'Humor (1-10)': s.humor_escala ?? '',
    'Ansiedade (1-10)': s.ansiedade_escala ?? '',
    'Temas abordados': neutralizeFormulaForExport(s.temas_abordados),
    'Evolução de Prontuário (CFP)': neutralizeFormulaForExport(s.evolucao_prontuario),
    'Anotações privadas': neutralizeFormulaForExport(s.anotacoes_privadas),
    'Plano de ação / Casa': neutralizeFormulaForExport(s.plano_acao_casa),
    'Valor (R$)': s.valor !== null && s.valor !== undefined ? Number(s.valor) : '',
    'Status pagamento': getEffectivePaymentStatus(s),
  }))
  const wsSes =
    sesRows.length > 0
      ? XLSX.utils.json_to_sheet(sesRows, { header: sesHeaders })
      : XLSX.utils.aoa_to_sheet([sesHeaders])
  XLSX.utils.book_append_sheet(wb, wsSes, 'Sessões e Prontuário')

  // Aba 3: Financeiro (sessões faturáveis + transações avulsas)
  const finHeaders = [
    'Data',
    'Tipo',
    'Origem',
    'Categoria',
    'Descrição',
    'Paciente',
    'Valor (R$)',
    'Valor recebido (R$)',
    'Status',
    'Forma de pagamento',
  ]
  const linkedSessionIds = new Set(
    transacoes.filter((t) => t.sessao_id).map((t) => t.sessao_id as string),
  )
  const finRows: Record<string, string | number>[] = []

  for (const s of sessoes) {
    if (linkedSessionIds.has(s.id) || !shouldIncludeSessionInFinanceiro(s)) continue
    finRows.push({
      Data: isoDateToBr(toSaoPauloDateIso(s.data_hora)),
      Tipo: 'Receita',
      Origem: 'Sessão',
      Categoria: s.cobrar_falta ? 'Falta cobrada' : 'Sessão',
      Descrição: 'Sessão de psicoterapia',
      Paciente: neutralizeFormulaForExport(pacById.get(s.paciente_id)?.nome ?? 'Paciente'),
      'Valor (R$)': Number(s.valor ?? 0),
      'Valor recebido (R$)': getSessionReceivedAmount(s),
      Status: getEffectivePaymentStatus(s),
      'Forma de pagamento': s.forma_pagamento ?? '',
    })
  }

  for (const t of transacoes) {
    if (t.status === 'cancelado') continue
    finRows.push({
      Data: isoDateToBr(t.data_vencimento),
      Tipo: t.tipo === 'receita' ? 'Receita' : 'Despesa',
      Origem: 'Lançamento manual',
      Categoria: neutralizeFormulaForExport(t.categoria),
      Descrição: neutralizeFormulaForExport(t.descricao),
      Paciente: t.paciente_id
        ? neutralizeFormulaForExport(pacById.get(t.paciente_id)?.nome ?? '')
        : '',
      'Valor (R$)': Number(t.valor ?? 0),
      'Valor recebido (R$)': t.status === 'pago' ? Number(t.valor ?? 0) : 0,
      Status: t.status,
      'Forma de pagamento': t.forma_pagamento ?? '',
    })
  }

  const wsFin =
    finRows.length > 0
      ? XLSX.utils.json_to_sheet(finRows, { header: finHeaders })
      : XLSX.utils.aoa_to_sheet([finHeaders])
  XLSX.utils.book_append_sheet(wb, wsFin, 'Financeiro')

  // Aba 4: Resumo
  const wsResumo = XLSX.utils.aoa_to_sheet([
    ['Backup Completo GimPsique'],
    ['Profissional', neutralizeFormulaForExport(psicologo?.nome ?? '')],
    ['E-mail', neutralizeFormulaForExport(psicologo?.email ?? '')],
    ['CRP', neutralizeFormulaForExport(psicologo?.crp ?? '')],
    ['Período selecionado', periodoLabel],
    ['Exportado em', `${formatShortDatePtBr(new Date().toISOString())} às ${formatTimePtBr(new Date().toISOString())}`],
    ['Total de pacientes', pacientes.length],
    ['Total de sessões no período', sessoes.length],
    ['Total de lançamentos financeiros no período', finRows.length],
  ])
  XLSX.utils.book_append_sheet(wb, wsResumo, 'Resumo')

  downloadWorkbook(wb, `gimpsique-backup-completo-${getTodaySaoPauloIso()}.xlsx`)
}
