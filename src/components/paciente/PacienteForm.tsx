import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Brain,
  Check,
  Copy,
  EyeOff,
  Loader2,
  Plus,
  Save,
  ShieldAlert,
  User,
  X,
} from 'lucide-react'
import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Badge, Card, CardContent } from '@/components/ui/card'
import { Input, Label, Select, Textarea } from '@/components/ui/input'
import { usePrivacy } from '@/contexts/PrivacyContext'
import { neon } from '@/lib/neon'
import {
  calculateAge,
  cn,
  formatCpf,
  formatDateBrInput,
  formatMonetaryInputBr,
  formatPhoneBr,
  formatTimeShortcut,
  getTodaySaoPauloIso,
  isoDateToBr,
  isValidCpf,
  isValidEmail,
  isValidPhoneBr,
  MAX_SESSION_VALUE,
  normalizeSearchText,
  parseDateBrToIso,
  validateMonetaryValue,
} from '@/lib/utils'
import {
  ESTADO_CIVIL_OPTIONS,
  GENERO_OPTIONS,
  OBJETIVOS_TERAPEUTICOS_OPTIONS,
  QUALIDADE_SONO_OPTIONS,
  type ModalidadePreferida,
  type NivelRisco,
  type Paciente,
  type PacienteStatus,
} from '@/types/database'

export type PacienteFormPayload = Omit<
  Paciente,
  'id' | 'psicologo_id' | 'created_at' | 'updated_at'
>

interface PacienteFormProps {
  initialData?: Partial<Paciente>
  defaultValorSessao?: number | null
  defaultModalidade?: ModalidadePreferida | null
  draftKey?: string
  submitLabel?: string
  submitting?: boolean
  error?: string | null
  onSubmit: (payload: PacienteFormPayload) => Promise<void>
  onCancel?: () => void
}

type FormTab = 'pessoal' | 'clinico' | 'rotina'

const tabs: { id: FormTab; label: string; description: string; icon: typeof User }[] = [
  { id: 'pessoal', label: 'Pessoal', description: 'Identificação, contatos e emergência', icon: User },
  {
    id: 'clinico',
    label: 'Clínico / Anamnese',
    description: 'Queixa, histórico, psiquiatria e risco',
    icon: Brain,
  },
  {
    id: 'rotina',
    label: 'Rotina & Contexto',
    description: 'Sono, rede de apoio e hábitos',
    icon: Activity,
  },
]

export function PacienteForm({
  initialData,
  defaultValorSessao,
  defaultModalidade,
  draftKey,
  submitLabel = 'Salvar Paciente',
  submitting = false,
  error,
  onSubmit,
  onCancel,
}: PacienteFormProps) {
  const savedDraft = useMemo<Record<string, unknown> | null>(() => {
    if (!draftKey || initialData) return null
    try {
      const raw = window.sessionStorage.getItem(draftKey)
      if (!raw) return null
      const parsed = JSON.parse(raw) as unknown
      return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : null
    } catch {
      return null
    }
  }, [draftKey, initialData])

  const readDraftStr = (key: string, fallback: string) =>
    savedDraft && typeof savedDraft[key] === 'string' ? (savedDraft[key] as string) : fallback

  const readDraftBool = (key: string, fallback: boolean) =>
    savedDraft && typeof savedDraft[key] === 'boolean' ? (savedDraft[key] as boolean) : fallback

  const readDraftArr = (key: string, fallback: string[]) =>
    savedDraft && Array.isArray(savedDraft[key]) ? (savedDraft[key] as string[]) : fallback

  const { privacyMode, setPrivacyMode } = usePrivacy()

  const [activeTab, setActiveTab] = useState<FormTab>('pessoal')
  const [localError, setLocalError] = useState<string | null>(null)
  const [draftRestored, setDraftRestored] = useState<boolean>(() => Boolean(savedDraft))
  const [confirmOldAgeWarning, setConfirmOldAgeWarning] = useState<number | null>(null)
  const [duplicateWarnings, setDuplicateWarnings] = useState<string[]>([])
  const [checkingDuplicates, setCheckingDuplicates] = useState(false)
  const [customObjetivo, setCustomObjetivo] = useState('')
  const isDirtyRef = useRef(false)

  // Aba 1 — Pessoal
  const [nome, setNome] = useState(() => readDraftStr('nome', initialData?.nome ?? ''))
  const [status, setStatus] = useState<PacienteStatus>(
    () => (readDraftStr('status', initialData?.status ?? 'ativo') as PacienteStatus),
  )
  const [dataNascimentoText, setDataNascimentoText] = useState(() =>
    readDraftStr('dataNascimentoText', isoDateToBr(initialData?.data_nascimento)),
  )
  const [genero, setGenero] = useState(() => readDraftStr('genero', initialData?.genero ?? ''))
  const [cpf, setCpf] = useState(() => readDraftStr('cpf', initialData?.cpf ?? ''))
  const [estadoCivil, setEstadoCivil] = useState(() =>
    readDraftStr('estadoCivil', initialData?.estado_civil ?? ''),
  )
  const [profissao, setProfissao] = useState(() =>
    readDraftStr('profissao', initialData?.profissao ?? ''),
  )
  const [telefone, setTelefone] = useState(() =>
    readDraftStr('telefone', initialData?.telefone ?? ''),
  )
  const [whatsapp, setWhatsapp] = useState(() =>
    readDraftStr('whatsapp', initialData?.whatsapp ?? ''),
  )
  const [email, setEmail] = useState(() => readDraftStr('email', initialData?.email ?? ''))
  const [receberLembreteEmail, setReceberLembreteEmail] = useState(() =>
    readDraftBool('receberLembreteEmail', initialData?.receber_lembrete_email ?? true),
  )
  const [receberCobrancaGentil, setReceberCobrancaGentil] = useState(() =>
    readDraftBool('receberCobrancaGentil', initialData?.receber_cobranca_gentil ?? true),
  )
  const [endereco, setEndereco] = useState(() =>
    readDraftStr('endereco', initialData?.endereco ?? ''),
  )
  const [contatoEmergenciaNome, setContatoEmergenciaNome] = useState(() =>
    readDraftStr('contatoEmergenciaNome', initialData?.contato_emergencia_nome ?? ''),
  )
  const [contatoEmergenciaTelefone, setContatoEmergenciaTelefone] = useState(() =>
    readDraftStr('contatoEmergenciaTelefone', initialData?.contato_emergencia_telefone ?? ''),
  )
  const [contatoEmergenciaParentesco, setContatoEmergenciaParentesco] = useState(() =>
    readDraftStr('contatoEmergenciaParentesco', initialData?.contato_emergencia_parentesco ?? ''),
  )
  const [responsavelLegal, setResponsavelLegal] = useState(() =>
    readDraftStr('responsavelLegal', initialData?.responsavel_legal ?? ''),
  )
  const [modalidadePreferida, setModalidadePreferida] = useState<ModalidadePreferida>(
    () =>
      readDraftStr(
        'modalidadePreferida',
        initialData?.modalidade_preferida ?? defaultModalidade ?? 'online',
      ) as ModalidadePreferida,
  )
  const [valorSessao, setValorSessao] = useState<string>(() => {
    const val = initialData?.valor_sessao
    const base =
      val !== null && val !== undefined ? formatMonetaryInputBr(Number(val)) : ''
    return readDraftStr('valorSessao', base)
  })
  const [dataInicioTratamentoText, setDataInicioTratamentoText] = useState(() =>
    readDraftStr('dataInicioTratamentoText', isoDateToBr(initialData?.data_inicio_tratamento)),
  )

  // Aba 2 — Clínico / Anamnese
  const [queixaPrincipal, setQueixaPrincipal] = useState(() =>
    readDraftStr('queixaPrincipal', initialData?.queixa_principal ?? ''),
  )
  const [demandaInicial, setDemandaInicial] = useState(() =>
    readDraftStr('demandaInicial', initialData?.demanda_inicial ?? ''),
  )
  const [objetivosTerapeuticos, setObjetivosTerapeuticos] = useState<string[]>(() =>
    readDraftArr('objetivosTerapeuticos', initialData?.objetivos_terapeuticos ?? []),
  )
  const [objetivoTexto, setObjetivoTexto] = useState(() =>
    readDraftStr('objetivoTexto', initialData?.objetivo_texto ?? ''),
  )
  const [historicoClinico, setHistoricoClinico] = useState(() =>
    readDraftStr('historicoClinico', initialData?.historico_clinico ?? ''),
  )
  const [historicoFamiliar, setHistoricoFamiliar] = useState(() =>
    readDraftStr('historicoFamiliar', initialData?.historico_familiar ?? ''),
  )
  const [acompanhamentoPsiquiatrico, setAcompanhamentoPsiquiatrico] = useState<boolean>(() =>
    readDraftBool('acompanhamentoPsiquiatrico', initialData?.acompanhamento_psiquiatrico ?? false),
  )
  const [psiquiatraContato, setPsiquiatraContato] = useState(() =>
    readDraftStr('psiquiatraContato', initialData?.psiquiatra_contato ?? ''),
  )
  const [medicamentos, setMedicamentos] = useState(() =>
    readDraftStr('medicamentos', initialData?.medicamentos ?? ''),
  )
  const [hipoteseDiagnostica, setHipoteseDiagnostica] = useState(() =>
    readDraftStr('hipoteseDiagnostica', initialData?.hipotese_diagnostica ?? ''),
  )
  const [nivelRisco, setNivelRisco] = useState<NivelRisco>(
    () => readDraftStr('nivelRisco', initialData?.nivel_risco ?? 'baixo') as NivelRisco,
  )
  const [alertasClinicos, setAlertasClinicos] = useState(() =>
    readDraftStr('alertasClinicos', initialData?.alertas_clinicos ?? ''),
  )

  // Aba 3 — Rotina & Contexto
  const [qualidadeSono, setQualidadeSono] = useState(() =>
    readDraftStr('qualidadeSono', initialData?.qualidade_sono ?? ''),
  )
  const [horarioAcorda, setHorarioAcorda] = useState(() =>
    readDraftStr('horarioAcorda', initialData?.horario_acorda ?? ''),
  )
  const [horarioDorme, setHorarioDorme] = useState(() =>
    readDraftStr('horarioDorme', initialData?.horario_dorme ?? ''),
  )
  const [redeApoio, setRedeApoio] = useState(() =>
    readDraftStr('redeApoio', initialData?.rede_apoio ?? ''),
  )
  const [atividadeFisica, setAtividadeFisica] = useState<boolean>(() =>
    readDraftBool('atividadeFisica', initialData?.atividade_fisica ?? false),
  )
  const [atividadeFisicaDescricao, setAtividadeFisicaDescricao] = useState(() =>
    readDraftStr('atividadeFisicaDescricao', initialData?.atividade_fisica_descricao ?? ''),
  )
  const [habitosLazer, setHabitosLazer] = useState(() =>
    readDraftStr('habitosLazer', initialData?.habitos_lazer ?? ''),
  )
  const [observacoes, setObservacoes] = useState(() =>
    readDraftStr('observacoes', initialData?.observacoes ?? ''),
  )

  const dataNascimentoIso = useMemo(
    () => parseDateBrToIso(dataNascimentoText),
    [dataNascimentoText],
  )
  const dataInicioTratamentoIso = useMemo(
    () => parseDateBrToIso(dataInicioTratamentoText),
    [dataInicioTratamentoText],
  )
  const isBirthDateFuture = useMemo(() => {
    if (!dataNascimentoIso) return false
    const todayIso = getTodaySaoPauloIso()
    return dataNascimentoIso > todayIso
  }, [dataNascimentoIso])
  const cpfDigitsCount = cpf.replace(/\D/g, '').length
  const cpfInvalidInline = cpfDigitsCount === 11 && !isValidCpf(cpf)
  const calculatedAge = useMemo(
    () => (isBirthDateFuture ? null : calculateAge(dataNascimentoIso)),
    [dataNascimentoIso, isBirthDateFuture],
  )

  // Limpa confirmações sempre que os campos relevantes mudarem
  useEffect(() => {
    setConfirmOldAgeWarning(null)
  }, [dataNascimentoText])

  useEffect(() => {
    setDuplicateWarnings([])
  }, [nome, cpf, dataNascimentoText])

  // Detecta alterações não salvas e guarda rascunho automático (quando draftKey informado)
  const currentSnapshot = useMemo(
    () => ({
      nome,
      status,
      dataNascimentoText,
      genero,
      cpf,
      estadoCivil,
      profissao,
      telefone,
      whatsapp,
      email,
      endereco,
      contatoEmergenciaNome,
      contatoEmergenciaTelefone,
      contatoEmergenciaParentesco,
      responsavelLegal,
      modalidadePreferida,
      valorSessao,
      dataInicioTratamentoText,
      queixaPrincipal,
      demandaInicial,
      objetivosTerapeuticos,
      objetivoTexto,
      historicoClinico,
      historicoFamiliar,
      acompanhamentoPsiquiatrico,
      psiquiatraContato,
      medicamentos,
      hipoteseDiagnostica,
      nivelRisco,
      alertasClinicos,
      qualidadeSono,
      horarioAcorda,
      horarioDorme,
      redeApoio,
      atividadeFisica,
      atividadeFisicaDescricao,
      habitosLazer,
      observacoes,
    }),
    [
      nome,
      status,
      dataNascimentoText,
      genero,
      cpf,
      estadoCivil,
      profissao,
      telefone,
      whatsapp,
      email,
      endereco,
      contatoEmergenciaNome,
      contatoEmergenciaTelefone,
      contatoEmergenciaParentesco,
      responsavelLegal,
      modalidadePreferida,
      valorSessao,
      dataInicioTratamentoText,
      queixaPrincipal,
      demandaInicial,
      objetivosTerapeuticos,
      objetivoTexto,
      historicoClinico,
      historicoFamiliar,
      acompanhamentoPsiquiatrico,
      psiquiatraContato,
      medicamentos,
      hipoteseDiagnostica,
      nivelRisco,
      alertasClinicos,
      qualidadeSono,
      horarioAcorda,
      horarioDorme,
      redeApoio,
      atividadeFisica,
      atividadeFisicaDescricao,
      habitosLazer,
      observacoes,
    ],
  )

  const initialSnapshotJson = useRef<string | null>(null)
  if (initialSnapshotJson.current === null) {
    initialSnapshotJson.current = JSON.stringify({
      nome: initialData?.nome ?? '',
      status: initialData?.status ?? 'ativo',
      dataNascimentoText: isoDateToBr(initialData?.data_nascimento),
      genero: initialData?.genero ?? '',
      cpf: initialData?.cpf ?? '',
      estadoCivil: initialData?.estado_civil ?? '',
      profissao: initialData?.profissao ?? '',
      telefone: initialData?.telefone ?? '',
      whatsapp: initialData?.whatsapp ?? '',
      email: initialData?.email ?? '',
      endereco: initialData?.endereco ?? '',
      contatoEmergenciaNome: initialData?.contato_emergencia_nome ?? '',
      contatoEmergenciaTelefone: initialData?.contato_emergencia_telefone ?? '',
      contatoEmergenciaParentesco: initialData?.contato_emergencia_parentesco ?? '',
      responsavelLegal: initialData?.responsavel_legal ?? '',
      modalidadePreferida: initialData?.modalidade_preferida ?? defaultModalidade ?? 'online',
      valorSessao:
        initialData?.valor_sessao !== null && initialData?.valor_sessao !== undefined
          ? formatMonetaryInputBr(Number(initialData.valor_sessao))
          : '',
      dataInicioTratamentoText: isoDateToBr(initialData?.data_inicio_tratamento),
      queixaPrincipal: initialData?.queixa_principal ?? '',
      demandaInicial: initialData?.demanda_inicial ?? '',
      objetivosTerapeuticos: initialData?.objetivos_terapeuticos ?? [],
      objetivoTexto: initialData?.objetivo_texto ?? '',
      historicoClinico: initialData?.historico_clinico ?? '',
      historicoFamiliar: initialData?.historico_familiar ?? '',
      acompanhamentoPsiquiatrico: initialData?.acompanhamento_psiquiatrico ?? false,
      psiquiatraContato: initialData?.psiquiatra_contato ?? '',
      medicamentos: initialData?.medicamentos ?? '',
      hipoteseDiagnostica: initialData?.hipotese_diagnostica ?? '',
      nivelRisco: initialData?.nivel_risco ?? 'baixo',
      alertasClinicos: initialData?.alertas_clinicos ?? '',
      qualidadeSono: initialData?.qualidade_sono ?? '',
      horarioAcorda: initialData?.horario_acorda ?? '',
      horarioDorme: initialData?.horario_dorme ?? '',
      redeApoio: initialData?.rede_apoio ?? '',
      atividadeFisica: initialData?.atividade_fisica ?? false,
      atividadeFisicaDescricao: initialData?.atividade_fisica_descricao ?? '',
      habitosLazer: initialData?.habitos_lazer ?? '',
      observacoes: initialData?.observacoes ?? '',
    })
  }

  const hasUnsavedChanges = useMemo(
    () => JSON.stringify(currentSnapshot) !== initialSnapshotJson.current,
    [currentSnapshot],
  )

  useEffect(() => {
    isDirtyRef.current = hasUnsavedChanges && !submitting
  }, [hasUnsavedChanges, submitting])

  useEffect(() => {
    function handleBeforeUnload(event: BeforeUnloadEvent) {
      if (!isDirtyRef.current) return
      event.preventDefault()
      event.returnValue = ''
    }
    window.addEventListener('beforeunload', handleBeforeUnload)
    return () => window.removeEventListener('beforeunload', handleBeforeUnload)
  }, [])

  useEffect(() => {
    if (!draftKey || initialData) return
    try {
      if (hasUnsavedChanges) {
        window.sessionStorage.setItem(draftKey, JSON.stringify(currentSnapshot))
      } else {
        window.sessionStorage.removeItem(draftKey)
      }
    } catch {
      // ignore storage errors
    }
  }, [draftKey, initialData, hasUnsavedChanges, currentSnapshot])

  function handleClearDraft() {
    if (draftKey) {
      try {
        window.sessionStorage.removeItem(draftKey)
      } catch {
        // ignore
      }
    }
    setDraftRestored(false)
    setNome('')
    setStatus('ativo')
    setDataNascimentoText('')
    setGenero('')
    setCpf('')
    setEstadoCivil('')
    setProfissao('')
    setTelefone('')
    setWhatsapp('')
    setEmail('')
    setEndereco('')
    setContatoEmergenciaNome('')
    setContatoEmergenciaTelefone('')
    setContatoEmergenciaParentesco('')
    setResponsavelLegal('')
    setModalidadePreferida('online')
    setValorSessao('')
    setDataInicioTratamentoText('')
    setQueixaPrincipal('')
    setDemandaInicial('')
    setObjetivosTerapeuticos([])
    setObjetivoTexto('')
    setHistoricoClinico('')
    setHistoricoFamiliar('')
    setAcompanhamentoPsiquiatrico(false)
    setPsiquiatraContato('')
    setMedicamentos('')
    setHipoteseDiagnostica('')
    setNivelRisco('baixo')
    setAlertasClinicos('')
    setQualidadeSono('')
    setHorarioAcorda('')
    setHorarioDorme('')
    setRedeApoio('')
    setAtividadeFisica(false)
    setAtividadeFisicaDescricao('')
    setHabitosLazer('')
    setObservacoes('')
  }

  const allObjetivosOptions = useMemo(() => {
    const base = [...OBJETIVOS_TERAPEUTICOS_OPTIONS] as string[]
    for (const item of objetivosTerapeuticos) {
      if (!base.includes(item)) base.push(item)
    }
    return base
  }, [objetivosTerapeuticos])

  const tabFilledCount = useMemo(() => {
    const pessoal = [
      nome,
      dataNascimentoText,
      genero,
      cpf,
      telefone,
      whatsapp,
      email,
      endereco,
      contatoEmergenciaNome,
    ].filter((v) => v.trim().length > 0).length

    const clinico = [
      queixaPrincipal,
      demandaInicial,
      objetivosTerapeuticos.length > 0 ? 'ok' : '',
      historicoClinico,
      medicamentos,
      hipoteseDiagnostica,
    ].filter((v) => v.trim().length > 0).length

    const rotina = [
      qualidadeSono,
      horarioAcorda,
      horarioDorme,
      redeApoio,
      habitosLazer,
      observacoes,
    ].filter((v) => v.trim().length > 0).length

    return { pessoal, clinico, rotina }
  }, [
    nome,
    dataNascimentoText,
    genero,
    cpf,
    telefone,
    whatsapp,
    email,
    endereco,
    contatoEmergenciaNome,
    queixaPrincipal,
    demandaInicial,
    objetivosTerapeuticos,
    historicoClinico,
    medicamentos,
    hipoteseDiagnostica,
    qualidadeSono,
    horarioAcorda,
    horarioDorme,
    redeApoio,
    habitosLazer,
    observacoes,
  ])

  function toggleObjetivo(option: string) {
    setObjetivosTerapeuticos((prev) =>
      prev.includes(option) ? prev.filter((item) => item !== option) : [...prev, option],
    )
  }

  function handleAddCustomObjetivo() {
    const trimmed = customObjetivo.trim()
    if (!trimmed) return
    if (!objetivosTerapeuticos.includes(trimmed)) {
      setObjetivosTerapeuticos((prev) => [...prev, trimmed])
    }
    setCustomObjetivo('')
  }

  async function executeSubmit(options?: {
    allowOldBirthDate?: boolean
    allowDuplicates?: boolean
  }) {
    const allowOldBirthDate = Boolean(options?.allowOldBirthDate)
    const allowDuplicates = Boolean(options?.allowDuplicates)
    setLocalError(null)

    const trimmedNome = nome.trim()
    const letterCount = trimmedNome.replace(/[^A-Za-zÀ-ÿ]/g, '').length
    if (!trimmedNome || letterCount < 3) {
      setLocalError('Informe o nome completo do paciente (pelo menos 3 letras).')
      setActiveTab('pessoal')
      return
    }

    if (dataNascimentoText.trim() !== '' && !dataNascimentoIso) {
      setLocalError(
        'Data de nascimento inválida. Informe ou cole no formato dd/mm/aaaa (ex.: 15/03/1990).',
      )
      setActiveTab('pessoal')
      return
    }

    if (isBirthDateFuture) {
      setLocalError('A data de nascimento não pode estar no futuro. Confira o ano digitado.')
      setActiveTab('pessoal')
      return
    }

    if (calculatedAge !== null && calculatedAge > 110 && !allowOldBirthDate) {
      setConfirmOldAgeWarning(calculatedAge)
      setActiveTab('pessoal')
      return
    }

    if (cpf.trim() !== '' && !isValidCpf(cpf)) {
      setLocalError(
        'Este CPF parece inválido. Confira os números ou deixe o campo vazio.',
      )
      setActiveTab('pessoal')
      return
    }

    if (email.trim() !== '' && !isValidEmail(email)) {
      setLocalError(
        'Este e-mail parece inválido. Informe um endereço válido (ex.: nome@dominio.com) ou deixe vazio.',
      )
      setActiveTab('pessoal')
      return
    }

    if (telefone.trim() !== '' && !isValidPhoneBr(telefone)) {
      setLocalError(
        'Telefone inválido. Informe com DDD e 8 ou 9 dígitos (ex.: (11) 99999-9999) ou deixe vazio.',
      )
      setActiveTab('pessoal')
      return
    }

    if (whatsapp.trim() !== '' && !isValidPhoneBr(whatsapp)) {
      setLocalError(
        'WhatsApp inválido. Informe com DDD e 8 ou 9 dígitos (ex.: (11) 99999-9999) ou deixe vazio.',
      )
      setActiveTab('pessoal')
      return
    }

    if (contatoEmergenciaTelefone.trim() !== '' && !isValidPhoneBr(contatoEmergenciaTelefone)) {
      setLocalError(
        'Telefone de emergência inválido. Informe com DDD e 8 ou 9 dígitos ou deixe vazio.',
      )
      setActiveTab('pessoal')
      return
    }

    if (dataInicioTratamentoText.trim() !== '' && !dataInicioTratamentoIso) {
      setLocalError(
        'Data de início do tratamento inválida. Informe ou cole no formato dd/mm/aaaa.',
      )
      setActiveTab('pessoal')
      return
    }

    const valorCheck = validateMonetaryValue(valorSessao, MAX_SESSION_VALUE)
    if (valorCheck.error) {
      setLocalError(valorCheck.error)
      setActiveTab('pessoal')
      return
    }

    // Verifica CPF duplicado e possível paciente duplicado (mesmo nome + nascimento)
    if (!allowDuplicates) {
      setCheckingDuplicates(true)
      try {
        const { data: existingList } = await neon
          .from('pacientes')
          .select('id, nome, cpf, data_nascimento')
        if (Array.isArray(existingList)) {
          const warnings: string[] = []
          const myCpfDigits = cpf.replace(/\D/g, '')
          const myNormName = normalizeSearchText(trimmedNome)

          for (const row of existingList as Pick<
            Paciente,
            'id' | 'nome' | 'cpf' | 'data_nascimento'
          >[]) {
            if (initialData?.id && row.id === initialData.id) continue

            const rowCpfDigits = (row.cpf ?? '').replace(/\D/g, '')
            if (myCpfDigits.length === 11 && rowCpfDigits === myCpfDigits) {
              warnings.push(
                privacyMode
                  ? 'Este CPF já está cadastrado em outro paciente da sua conta.'
                  : `Este CPF já está cadastrado para o paciente "${row.nome}".`,
              )
            }

            if (normalizeSearchText(row.nome) === myNormName) {
              const sameBirth =
                dataNascimentoIso && row.data_nascimento
                  ? row.data_nascimento.slice(0, 10) === dataNascimentoIso
                  : !dataNascimentoIso && !row.data_nascimento
              if (sameBirth) {
                warnings.push(
                  privacyMode
                    ? 'Já existe um paciente cadastrado com o mesmo nome e data de nascimento.'
                    : `Possível duplicidade: já existe um paciente "${row.nome}"${
                        row.data_nascimento
                          ? ` (nasc. ${isoDateToBr(row.data_nascimento)})`
                          : ''
                      } na sua conta.`,
                )
              }
            }
          }

          if (warnings.length > 0) {
            setDuplicateWarnings(warnings)
            setActiveTab('pessoal')
            window.scrollTo({ top: 0, behavior: 'smooth' })
            return
          }
        }
      } catch {
        // segue se consulta auxiliar falhar
      } finally {
        setCheckingDuplicates(false)
      }
    }

    const payload: PacienteFormPayload = {
      nome: trimmedNome,
      status,
      data_nascimento: dataNascimentoIso,
      genero: genero || null,
      cpf: cpf.trim() || null,
      estado_civil: estadoCivil || null,
      profissao: profissao.trim() || null,
      telefone: telefone.trim() || null,
      whatsapp: whatsapp.trim() || null,
      email: email.trim() || null,
      receber_lembrete_email: receberLembreteEmail,
      receber_cobranca_gentil: receberCobrancaGentil,
      endereco: endereco.trim() || null,
      contato_emergencia_nome: contatoEmergenciaNome.trim() || null,
      contato_emergencia_telefone: contatoEmergenciaTelefone.trim() || null,
      contato_emergencia_parentesco: contatoEmergenciaParentesco.trim() || null,
      responsavel_legal: responsavelLegal.trim() || null,
      valor_sessao: valorCheck.value,
      modalidade_preferida: modalidadePreferida,
      data_inicio_tratamento: dataInicioTratamentoIso,
      queixa_principal: queixaPrincipal.trim() || null,
      demanda_inicial: demandaInicial.trim() || null,
      objetivos_terapeuticos: objetivosTerapeuticos,
      objetivo_texto: objetivoTexto.trim() || null,
      historico_clinico: historicoClinico.trim() || null,
      historico_familiar: historicoFamiliar.trim() || null,
      acompanhamento_psiquiatrico: acompanhamentoPsiquiatrico,
      psiquiatra_contato: acompanhamentoPsiquiatrico ? psiquiatraContato.trim() || null : null,
      medicamentos: medicamentos.trim() || null,
      hipotese_diagnostica: hipoteseDiagnostica.trim() || null,
      nivel_risco: nivelRisco,
      alertas_clinicos: alertasClinicos.trim() || null,
      qualidade_sono: qualidadeSono || null,
      horario_acorda: formatTimeShortcut(horarioAcorda) || null,
      horario_dorme: formatTimeShortcut(horarioDorme) || null,
      rede_apoio: redeApoio.trim() || null,
      atividade_fisica: atividadeFisica,
      atividade_fisica_descricao: atividadeFisica ? atividadeFisicaDescricao.trim() || null : null,
      habitos_lazer: habitosLazer.trim() || null,
      observacoes: observacoes.trim() || null,
    }

    setConfirmOldAgeWarning(null)
    setDuplicateWarnings([])
    isDirtyRef.current = false
    await onSubmit(payload)
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    await executeSubmit()
  }

  function handleCancelClick() {
    if (!onCancel) return
    if (hasUnsavedChanges) {
      const ok = window.confirm('Você tem alterações não salvas. Deseja sair e descartá-las?')
      if (!ok) return
    }
    isDirtyRef.current = false
    onCancel()
  }

  const displayError = localError || error

  if (privacyMode) {
    return (
      <Card className="border-blue-200/80 bg-blue-50/40">
        <CardContent className="flex flex-col items-center justify-center py-12 px-6 text-center space-y-4">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-blue-100 text-blue-800">
            <EyeOff className="h-7 w-7" />
          </div>
          <div className="max-w-md space-y-1.5">
            <h3 className="font-display text-lg font-bold text-slate-900">
              Dados & Anamnese ocultos no Modo Privacidade
            </h3>
            <p className="text-sm text-slate-600">
              Para proteger o sigilo do paciente, nome completo, CPF, data de nascimento, contatos e
              campos de anamnese não são exibidos na tela enquanto o Modo Privacidade estiver
              ligado.
            </p>
          </div>
          <Button type="button" onClick={() => setPrivacyMode(false)}>
            Desligar Modo Privacidade para visualizar / editar
          </Button>
        </CardContent>
      </Card>
    )
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-6" noValidate>
      {draftRestored && (
        <Alert tone="info" title="Rascunho recuperado automaticamente">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span>Seus dados preenchidos antes de atualizar a página foram mantidos.</span>
            <Button type="button" size="sm" variant="outline" onClick={handleClearDraft}>
              Limpar rascunho
            </Button>
          </div>
        </Alert>
      )}

      {confirmOldAgeWarning !== null && (
        <div
          role="alert"
          className="rounded-2xl border border-amber-300 bg-amber-50 p-4 text-amber-950 space-y-3"
        >
          <div className="flex items-start gap-3">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
            <div className="text-sm">
              <p className="font-bold">
                Esta data de nascimento indica {confirmOldAgeWarning} anos (mais de 110 anos). É
                isso mesmo?
              </p>
              <p className="mt-0.5 text-xs text-amber-900/90">
                Confira se o ano digitado ({dataNascimentoText}) está correto antes de salvar.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap justify-end gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => {
                setConfirmOldAgeWarning(null)
                document.getElementById('pac-nasc')?.focus()
              }}
              className="border-amber-300 bg-white text-amber-950 hover:bg-amber-100"
            >
              Voltar e corrigir
            </Button>
            <Button
              type="button"
              size="sm"
              disabled={submitting}
              onClick={() => void executeSubmit({ allowOldBirthDate: true })}
              className="bg-amber-600 text-white hover:bg-amber-700"
            >
              Sim, confirmar data
            </Button>
          </div>
        </div>
      )}

      {duplicateWarnings.length > 0 && (
        <div
          role="alert"
          className="rounded-2xl border border-amber-300 bg-amber-50 p-4 text-amber-950 space-y-3"
        >
          <div className="flex items-start gap-3">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
            <div className="text-sm space-y-1">
              <p className="font-bold">Possível cadastro duplicado encontrado</p>
              <ul className="list-disc pl-4 text-xs text-amber-900/95 space-y-1">
                {duplicateWarnings.map((w, idx) => (
                  <li key={idx}>{w}</li>
                ))}
              </ul>
            </div>
          </div>
          <div className="flex flex-wrap justify-end gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => setDuplicateWarnings([])}
              className="border-amber-300 bg-white text-amber-950 hover:bg-amber-100"
            >
              Voltar e conferir
            </Button>
            <Button
              type="button"
              size="sm"
              disabled={submitting || checkingDuplicates}
              onClick={() =>
                void executeSubmit({ allowOldBirthDate: true, allowDuplicates: true })
              }
              className="bg-amber-600 text-white hover:bg-amber-700"
            >
              Salvar mesmo assim
            </Button>
          </div>
        </div>
      )}

      {displayError && (
        <Alert tone="error" title="Não foi possível salvar">
          {displayError}
        </Alert>
      )}

      {/* Barra de 3 abas */}
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
        {tabs.map((tab) => {
          const Icon = tab.icon
          const isActive = activeTab === tab.id
          const count = tabFilledCount[tab.id]

          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={cn(
                'flex items-center gap-3.5 rounded-2xl border p-4 text-left transition-all cursor-pointer',
                isActive
                  ? 'border-blue-600 bg-blue-50/70 ring-2 ring-blue-100 shadow-xs'
                  : 'border-slate-200/80 bg-white hover:border-blue-200 hover:bg-slate-50/70',
              )}
            >
              <div
                className={cn(
                  'flex h-10 w-10 shrink-0 items-center justify-center rounded-xl transition-colors',
                  isActive ? 'bg-blue-700 text-white' : 'bg-slate-100 text-slate-500',
                )}
              >
                <Icon className="h-5 w-5" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={cn(
                      'font-display text-sm font-bold',
                      isActive ? 'text-blue-950' : 'text-slate-800',
                    )}
                  >
                    {tab.label}
                  </span>
                  {count > 0 && (
                    <span
                      className={cn(
                        'rounded-full px-2 py-0.5 text-[11px] font-semibold',
                        isActive ? 'bg-blue-700 text-white' : 'bg-slate-100 text-slate-600',
                      )}
                    >
                      {count}
                    </span>
                  )}
                </div>
                <p className="mt-0.5 truncate text-xs text-slate-500">{tab.description}</p>
              </div>
            </button>
          )
        })}
      </div>

      {/* Conteúdo das Abas */}
      <Card>
        <CardContent className="p-6 sm:p-7">
          {/* ABA 1 — PESSOAL */}
          {activeTab === 'pessoal' && (
            <div className="space-y-7">
              <div>
                <h3 className="font-display text-base font-bold text-slate-900">
                  Identificação e Contato
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Apenas o nome completo é obrigatório para iniciar o prontuário.
                </p>

                <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  <div className="sm:col-span-2">
                    <Label htmlFor="pac-nome">Nome completo *</Label>
                    <Input
                      id="pac-nome"
                      value={nome}
                      onChange={(e) => setNome(e.target.value)}
                      placeholder="Ex.: Mariana Souza Oliveira"
                      required
                      disabled={submitting}
                    />
                  </div>

                  <div>
                    <Label htmlFor="pac-status">Status do acompanhamento</Label>
                    <Select
                      id="pac-status"
                      value={status}
                      onChange={(e) => setStatus(e.target.value as PacienteStatus)}
                      disabled={submitting}
                    >
                      <option value="ativo">Ativo</option>
                      <option value="pausa">Em pausa</option>
                      <option value="alta">Alta clínica</option>
                      <option value="inativo">Inativo</option>
                    </Select>
                  </div>

                  <div>
                    <div className="flex items-center justify-between">
                      <Label htmlFor="pac-nasc">Data de nascimento</Label>
                      {calculatedAge !== null && (
                        <Badge tone="blue" className="mb-1.5 whitespace-nowrap">
                          {`${calculatedAge} ${calculatedAge === 1 ? 'ano' : 'anos'}`}
                        </Badge>
                      )}
                    </div>
                    <Input
                      id="pac-nasc"
                      type="text"
                      inputMode="numeric"
                      maxLength={10}
                      placeholder="dd/mm/aaaa"
                      value={dataNascimentoText}
                      onChange={(e) => setDataNascimentoText(formatDateBrInput(e.target.value))}
                      onPaste={(e) => {
                        e.preventDefault()
                        const pasted = e.clipboardData.getData('text')
                        setDataNascimentoText(formatDateBrInput(pasted))
                      }}
                      className={cn(
                        isBirthDateFuture && 'border-rose-400 focus-visible:border-rose-500',
                      )}
                      disabled={submitting}
                    />
                    {isBirthDateFuture && (
                      <p className="mt-1 text-[11px] font-medium text-rose-600">
                        A data de nascimento não pode estar no futuro.
                      </p>
                    )}
                    {!isBirthDateFuture && dataNascimentoText.length === 10 && !dataNascimentoIso && (
                      <p className="mt-1 text-[11px] text-rose-600">
                        Data inválida. Use dd/mm/aaaa (ex.: 15/03/1990).
                      </p>
                    )}
                  </div>

                  <div>
                    <Label htmlFor="pac-genero">Gênero</Label>
                    <Select
                      id="pac-genero"
                      value={genero}
                      onChange={(e) => setGenero(e.target.value)}
                      disabled={submitting}
                    >
                      <option value="">Selecione...</option>
                      {GENERO_OPTIONS.map((opt) => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                    </Select>
                  </div>

                  <div>
                    <Label htmlFor="pac-cpf">CPF (para recibos, opcional)</Label>
                    <Input
                      id="pac-cpf"
                      inputMode="numeric"
                      placeholder="000.000.000-00"
                      value={cpf}
                      onChange={(e) => setCpf(formatCpf(e.target.value))}
                      onPaste={(e) => {
                        e.preventDefault()
                        setCpf(formatCpf(e.clipboardData.getData('text')))
                      }}
                      className={cn(
                        cpfInvalidInline && 'border-rose-400 focus-visible:border-rose-500',
                      )}
                      disabled={submitting}
                    />
                    {cpfInvalidInline && (
                      <p className="mt-1 text-[11px] font-medium text-rose-600">
                        Este CPF parece inválido. Confira os números ou deixe o campo vazio.
                      </p>
                    )}
                  </div>

                  <div>
                    <Label htmlFor="pac-estado-civil">Estado civil</Label>
                    <Select
                      id="pac-estado-civil"
                      value={estadoCivil}
                      onChange={(e) => setEstadoCivil(e.target.value)}
                      disabled={submitting}
                    >
                      <option value="">Selecione...</option>
                      {ESTADO_CIVIL_OPTIONS.map((opt) => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                    </Select>
                  </div>

                  <div>
                    <Label htmlFor="pac-profissao">Profissão / Ocupação</Label>
                    <Input
                      id="pac-profissao"
                      placeholder="Ex.: Engenheira, Estudante..."
                      value={profissao}
                      onChange={(e) => setProfissao(e.target.value)}
                      disabled={submitting}
                    />
                  </div>

                  <div>
                    <Label htmlFor="pac-email">E-mail</Label>
                    <Input
                      id="pac-email"
                      type="email"
                      placeholder="paciente@email.com"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      disabled={submitting}
                    />
                    <label className="mt-2 flex items-start gap-2 text-xs text-slate-600 cursor-pointer">
                      <input
                        id="pac-receber-lembrete-email"
                        type="checkbox"
                        checked={receberLembreteEmail}
                        onChange={(e) => setReceberLembreteEmail(e.target.checked)}
                        disabled={submitting}
                        className="mt-0.5 h-3.5 w-3.5 rounded border-slate-300 text-blue-700 focus:ring-blue-600"
                      />
                      <span>
                        Receber lembrete de sessão por e-mail (24h antes)
                      </span>
                    </label>
                    <label className="mt-1.5 flex items-start gap-2 text-xs text-slate-600 cursor-pointer">
                      <input
                        id="pac-receber-cobranca-gentil"
                        type="checkbox"
                        checked={receberCobrancaGentil}
                        onChange={(e) => setReceberCobrancaGentil(e.target.checked)}
                        disabled={submitting}
                        className="mt-0.5 h-3.5 w-3.5 rounded border-slate-300 text-blue-700 focus:ring-blue-600"
                      />
                      <span>
                        Permitir cobrança gentil de sessões pendentes (desmarque se combinar pagamento mensal)
                      </span>
                    </label>
                  </div>

                  <div>
                    <Label htmlFor="pac-telefone">Telefone</Label>
                    <Input
                      id="pac-telefone"
                      inputMode="tel"
                      placeholder="(11) 99999-9999"
                      value={telefone}
                      onChange={(e) => setTelefone(formatPhoneBr(e.target.value))}
                      disabled={submitting}
                    />
                  </div>

                  <div className="sm:col-span-2 lg:col-span-1">
                    <div className="flex items-center justify-between">
                      <Label htmlFor="pac-whatsapp">WhatsApp</Label>
                      {telefone && whatsapp !== telefone && (
                        <button
                          type="button"
                          onClick={() => setWhatsapp(telefone)}
                          className="mb-1.5 inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:text-blue-800 cursor-pointer"
                        >
                          <Copy className="h-3 w-3" />
                          Usar telefone
                        </button>
                      )}
                    </div>
                    <Input
                      id="pac-whatsapp"
                      inputMode="tel"
                      placeholder="(11) 99999-9999"
                      value={whatsapp}
                      onChange={(e) => setWhatsapp(formatPhoneBr(e.target.value))}
                      disabled={submitting}
                    />
                  </div>

                  <div className="sm:col-span-2 lg:col-span-3">
                    <Label htmlFor="pac-endereco">Endereço</Label>
                    <Input
                      id="pac-endereco"
                      placeholder="Ex.: Rua das Flores, 123, Bairro, Cidade/UF"
                      value={endereco}
                      onChange={(e) => setEndereco(e.target.value)}
                      disabled={submitting}
                    />
                  </div>
                </div>
              </div>

              {/* Contato de Emergência e Responsável */}
              <div className="border-t border-slate-100 pt-6">
                <h3 className="font-display text-base font-bold text-slate-900">
                  Contato de Emergência e Responsável
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Importante para segurança clínica e atendimento de menores de idade.
                </p>

                <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  <div>
                    <Label htmlFor="pac-emerg-nome">Nome do contato</Label>
                    <Input
                      id="pac-emerg-nome"
                      placeholder="Ex.: Carlos Oliveira"
                      value={contatoEmergenciaNome}
                      onChange={(e) => setContatoEmergenciaNome(e.target.value)}
                      disabled={submitting}
                    />
                  </div>

                  <div>
                    <Label htmlFor="pac-emerg-tel">Telefone de emergência</Label>
                    <Input
                      id="pac-emerg-tel"
                      inputMode="tel"
                      placeholder="(11) 98888-7777"
                      value={contatoEmergenciaTelefone}
                      onChange={(e) => setContatoEmergenciaTelefone(formatPhoneBr(e.target.value))}
                      disabled={submitting}
                    />
                  </div>

                  <div>
                    <Label htmlFor="pac-emerg-rel">Parentesco / Vínculo</Label>
                    <Input
                      id="pac-emerg-rel"
                      placeholder="Ex.: Mãe, Cônjuge, Irmão"
                      value={contatoEmergenciaParentesco}
                      onChange={(e) => setContatoEmergenciaParentesco(e.target.value)}
                      disabled={submitting}
                    />
                  </div>

                  <div>
                    <Label htmlFor="pac-resp">Responsável legal (se menor)</Label>
                    <Input
                      id="pac-resp"
                      placeholder="Nome completo do responsável"
                      value={responsavelLegal}
                      onChange={(e) => setResponsavelLegal(e.target.value)}
                      disabled={submitting}
                    />
                  </div>
                </div>
              </div>

              {/* Configuração de Atendimento */}
              <div className="border-t border-slate-100 pt-6">
                <h3 className="font-display text-base font-bold text-slate-900">
                  Configuração do Acompanhamento
                </h3>

                <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
                  <div>
                    <Label htmlFor="pac-modalidade">Modalidade preferida</Label>
                    <Select
                      id="pac-modalidade"
                      value={modalidadePreferida}
                      onChange={(e) =>
                        setModalidadePreferida(e.target.value as ModalidadePreferida)
                      }
                      disabled={submitting}
                    >
                      <option value="online">Online (Teleconsulta)</option>
                      <option value="presencial">Presencial</option>
                      <option value="hibrido">Híbrido</option>
                    </Select>
                  </div>

                  <div>
                    <Label htmlFor="pac-valor">Valor personalizado da sessão (R$)</Label>
                    <Input
                      id="pac-valor"
                      type="text"
                      inputMode="decimal"
                      placeholder={
                        defaultValorSessao !== null && defaultValorSessao !== undefined
                          ? `Padrão: R$ ${formatMonetaryInputBr(Number(defaultValorSessao))}`
                          : 'Opcional (ex.: 180,00 ou 1.234,56)'
                      }
                      value={valorSessao}
                      onChange={(e) => setValorSessao(e.target.value)}
                      onBlur={() => {
                        const check = validateMonetaryValue(valorSessao, MAX_SESSION_VALUE)
                        if (!check.error && check.value !== null) {
                          setValorSessao(formatMonetaryInputBr(check.value))
                        }
                      }}
                      disabled={submitting}
                    />
                  </div>

                  <div>
                    <Label htmlFor="pac-inicio">Data de início do tratamento</Label>
                    <Input
                      id="pac-inicio"
                      type="text"
                      inputMode="numeric"
                      maxLength={10}
                      placeholder="dd/mm/aaaa"
                      value={dataInicioTratamentoText}
                      onChange={(e) =>
                        setDataInicioTratamentoText(formatDateBrInput(e.target.value))
                      }
                      onPaste={(e) => {
                        e.preventDefault()
                        setDataInicioTratamentoText(
                          formatDateBrInput(e.clipboardData.getData('text')),
                        )
                      }}
                      disabled={submitting}
                    />
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ABA 2 — CLÍNICO / ANAMNESE */}
          {activeTab === 'clinico' && (
            <div className="space-y-6">
              <div>
                <h3 className="font-display text-base font-bold text-slate-900">
                  Anamnese Psicológica
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Informações clínicas protegidas por sigilo profissional e RLS no Neon.
                </p>
              </div>

              <div className="grid grid-cols-1 gap-4">
                <div>
                  <Label htmlFor="pac-queixa">Queixa principal</Label>
                  <Input
                    id="pac-queixa"
                    placeholder="Ex.: Crises frequentes de ansiedade e dificuldade de concentração no trabalho"
                    value={queixaPrincipal}
                    onChange={(e) => setQueixaPrincipal(e.target.value)}
                    disabled={submitting}
                  />
                </div>

                <div>
                  <Label htmlFor="pac-demanda">Demanda inicial / Motivo da busca</Label>
                  <Textarea
                    id="pac-demanda"
                    placeholder="Descreva o contexto que levou o paciente a buscar psicoterapia neste momento..."
                    value={demandaInicial}
                    onChange={(e) => setDemandaInicial(e.target.value)}
                    disabled={submitting}
                  />
                </div>
              </div>

              {/* Objetivos Terapêuticos */}
              <div className="space-y-3">
                <Label>Objetivos terapêuticos (múltipla escolha)</Label>
                <div className="flex flex-wrap gap-2">
                  {allObjetivosOptions.map((option) => {
                    const selected = objetivosTerapeuticos.includes(option)
                    return (
                      <button
                        key={option}
                        type="button"
                        onClick={() => toggleObjetivo(option)}
                        disabled={submitting}
                        className={cn(
                          'inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-medium transition-all cursor-pointer',
                          selected
                            ? 'border-blue-600 bg-blue-700 text-white shadow-xs'
                            : 'border-slate-200 bg-white text-slate-700 hover:border-blue-300 hover:bg-blue-50/70',
                        )}
                      >
                        {selected && <Check className="h-3.5 w-3.5" />}
                        {option}
                      </button>
                    )
                  })}
                </div>

                <div className="flex gap-2 max-w-md pt-1">
                  <Input
                    placeholder="Adicionar outro objetivo..."
                    value={customObjetivo}
                    onChange={(e) => setCustomObjetivo(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault()
                        handleAddCustomObjetivo()
                      }
                    }}
                    className="h-9 text-xs"
                    disabled={submitting}
                  />
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={handleAddCustomObjetivo}
                    disabled={submitting || !customObjetivo.trim()}
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Adicionar
                  </Button>
                </div>

                <div className="pt-1">
                  <Label htmlFor="pac-obj-texto">Detalhamento adicional dos objetivos</Label>
                  <Input
                    id="pac-obj-texto"
                    placeholder="Metas específicas combinadas com o paciente..."
                    value={objetivoTexto}
                    onChange={(e) => setObjetivoTexto(e.target.value)}
                    disabled={submitting}
                  />
                </div>
              </div>

              {/* Históricos */}
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                <div>
                  <Label htmlFor="pac-hist-clinico">Histórico clínico e psicoterapias anteriores</Label>
                  <Textarea
                    id="pac-hist-clinico"
                    placeholder="Já realizou terapia antes? Diagnósticos prévios, internações ou eventos marcantes..."
                    value={historicoClinico}
                    onChange={(e) => setHistoricoClinico(e.target.value)}
                    disabled={submitting}
                  />
                </div>

                <div>
                  <Label htmlFor="pac-hist-familiar">Histórico familiar relevante</Label>
                  <Textarea
                    id="pac-hist-familiar"
                    placeholder="Dinâmica familiar, vínculos principais, histórico de saúde mental na família..."
                    value={historicoFamiliar}
                    onChange={(e) => setHistoricoFamiliar(e.target.value)}
                    disabled={submitting}
                  />
                </div>
              </div>

              {/* Psiquiatria e Medicações */}
              <div className="rounded-2xl border border-blue-100 bg-blue-50/40 p-5 space-y-4">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <p className="text-sm font-semibold text-slate-900">
                      Faz acompanhamento psiquiátrico?
                    </p>
                    <p className="text-xs text-slate-500">
                      Habilita o registro de contato do psiquiatra para eventual articulação clínica.
                    </p>
                  </div>
                  <div className="inline-flex rounded-xl bg-white p-1 border border-slate-200 self-start">
                    <button
                      type="button"
                      onClick={() => setAcompanhamentoPsiquiatrico(true)}
                      className={cn(
                        'rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-all cursor-pointer',
                        acompanhamentoPsiquiatrico
                          ? 'bg-blue-700 text-white'
                          : 'text-slate-600 hover:text-slate-900',
                      )}
                    >
                      Sim
                    </button>
                    <button
                      type="button"
                      onClick={() => setAcompanhamentoPsiquiatrico(false)}
                      className={cn(
                        'rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-all cursor-pointer',
                        !acompanhamentoPsiquiatrico
                          ? 'bg-slate-800 text-white'
                          : 'text-slate-600 hover:text-slate-900',
                      )}
                    >
                      Não
                    </button>
                  </div>
                </div>

                {acompanhamentoPsiquiatrico && (
                  <div>
                    <Label htmlFor="pac-psiquiatra">Nome e contato do psiquiatra</Label>
                    <Input
                      id="pac-psiquiatra"
                      placeholder="Ex.: Dr. Roberto Lima, CRM 123456 · (11) 99999-0000"
                      value={psiquiatraContato}
                      onChange={(e) => setPsiquiatraContato(e.target.value)}
                      disabled={submitting}
                    />
                  </div>
                )}

                <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                  <div>
                    <Label htmlFor="pac-medicamentos">Medicamentos em uso (psiquiátricos ou contínuos)</Label>
                    <Input
                      id="pac-medicamentos"
                      placeholder="Ex.: Sertralina 50mg (manhã), ou Nenhum"
                      value={medicamentos}
                      onChange={(e) => setMedicamentos(e.target.value)}
                      disabled={submitting}
                    />
                  </div>

                  <div>
                    <Label htmlFor="pac-hipotese">Hipótese diagnóstica / CID-DSM (opcional)</Label>
                    <Input
                      id="pac-hipotese"
                      placeholder="Ex.: F41.1: Transtorno de Ansiedade Generalizada"
                      value={hipoteseDiagnostica}
                      onChange={(e) => setHipoteseDiagnostica(e.target.value)}
                      disabled={submitting}
                    />
                  </div>
                </div>
              </div>

              {/* Nível de Risco e Alertas Clínicos */}
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
                <div>
                  <Label>Nível de risco clínico</Label>
                  <div className="grid grid-cols-3 gap-2">
                    {(
                      [
                        {
                          value: 'baixo',
                          label: 'Baixo',
                          activeClass: 'border-emerald-500 bg-emerald-50 text-emerald-800',
                        },
                        {
                          value: 'moderado',
                          label: 'Moderado',
                          activeClass: 'border-amber-500 bg-amber-50 text-amber-900',
                        },
                        {
                          value: 'alto',
                          label: 'Alto',
                          activeClass: 'border-rose-500 bg-rose-50 text-rose-800',
                        },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => setNivelRisco(opt.value)}
                        className={cn(
                          'flex items-center justify-center gap-1 rounded-xl border py-2.5 text-xs font-semibold transition-all cursor-pointer',
                          nivelRisco === opt.value
                            ? opt.activeClass
                            : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50',
                        )}
                      >
                        {opt.value === 'alto' && <ShieldAlert className="h-3.5 w-3.5" />}
                        {opt.value === 'moderado' && <AlertTriangle className="h-3.5 w-3.5" />}
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="lg:col-span-2">
                  <Label htmlFor="pac-alertas">Alertas clínicos importantes (destaque no perfil)</Label>
                  <Input
                    id="pac-alertas"
                    placeholder="Ex.: Atenção a gatilhos familiares, monitorar adesão medicamentosa..."
                    value={alertasClinicos}
                    onChange={(e) => setAlertasClinicos(e.target.value)}
                    disabled={submitting}
                  />
                </div>
              </div>
            </div>
          )}

          {/* ABA 3 — ROTINA & CONTEXTO */}
          {activeTab === 'rotina' && (
            <div className="space-y-6">
              <div>
                <h3 className="font-display text-base font-bold text-slate-900">
                  Rotina, Sono e Rede de Apoio
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Nos campos de horário, você pode digitar apenas números (ex.: 6 → 06:00 ou 2230 →
                  22:30).
                </p>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div>
                  <Label htmlFor="pac-sono">Qualidade do sono</Label>
                  <Select
                    id="pac-sono"
                    value={qualidadeSono}
                    onChange={(e) => setQualidadeSono(e.target.value)}
                    disabled={submitting}
                  >
                    <option value="">Selecione...</option>
                    {QUALIDADE_SONO_OPTIONS.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </Select>
                </div>

                <div>
                  <Label htmlFor="pac-acorda">Horário que acorda</Label>
                  <Input
                    id="pac-acorda"
                    placeholder="Ex.: 630 → 06:30"
                    value={horarioAcorda}
                    onChange={(e) => setHorarioAcorda(e.target.value)}
                    onBlur={() => setHorarioAcorda((prev) => formatTimeShortcut(prev))}
                    disabled={submitting}
                  />
                </div>

                <div>
                  <Label htmlFor="pac-dorme">Horário que dorme</Label>
                  <Input
                    id="pac-dorme"
                    placeholder="Ex.: 23 → 23:00"
                    value={horarioDorme}
                    onChange={(e) => setHorarioDorme(e.target.value)}
                    onBlur={() => setHorarioDorme((prev) => formatTimeShortcut(prev))}
                    disabled={submitting}
                  />
                </div>
              </div>

              <div>
                <Label htmlFor="pac-rede-apoio">Rede de apoio (família, amigos, comunidade)</Label>
                <Input
                  id="pac-rede-apoio"
                  placeholder="Com quem o paciente pode contar no dia a dia?"
                  value={redeApoio}
                  onChange={(e) => setRedeApoio(e.target.value)}
                  disabled={submitting}
                />
              </div>

              {/* Atividade Física */}
              <div className="rounded-2xl border border-slate-200/80 bg-slate-50/60 p-5 space-y-4">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <p className="text-sm font-semibold text-slate-900">Pratica atividade física?</p>
                    <p className="text-xs text-slate-500">
                      Se sim, registre a modalidade e a frequência semanal.
                    </p>
                  </div>
                  <div className="inline-flex rounded-xl bg-white p-1 border border-slate-200 self-start">
                    <button
                      type="button"
                      onClick={() => setAtividadeFisica(true)}
                      className={cn(
                        'rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-all cursor-pointer',
                        atividadeFisica
                          ? 'bg-blue-700 text-white'
                          : 'text-slate-600 hover:text-slate-900',
                      )}
                    >
                      Sim
                    </button>
                    <button
                      type="button"
                      onClick={() => setAtividadeFisica(false)}
                      className={cn(
                        'rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-all cursor-pointer',
                        !atividadeFisica
                          ? 'bg-slate-800 text-white'
                          : 'text-slate-600 hover:text-slate-900',
                      )}
                    >
                      Não
                    </button>
                  </div>
                </div>

                {atividadeFisica && (
                  <div>
                    <Label htmlFor="pac-ativ-desc">Qual atividade e frequência semanal?</Label>
                    <Input
                      id="pac-ativ-desc"
                      placeholder="Ex.: Caminhada 3x por semana, musculação 4x por semana..."
                      value={atividadeFisicaDescricao}
                      onChange={(e) => setAtividadeFisicaDescricao(e.target.value)}
                      disabled={submitting}
                    />
                  </div>
                )}
              </div>

              <div>
                <Label htmlFor="pac-lazer">Hábitos de lazer e autocuidado</Label>
                <Input
                  id="pac-lazer"
                  placeholder="Ex.: Leitura, música, caminhadas ao ar livre, meditação..."
                  value={habitosLazer}
                  onChange={(e) => setHabitosLazer(e.target.value)}
                  disabled={submitting}
                />
              </div>

              <div>
                <Label htmlFor="pac-obs">Observações gerais</Label>
                <Textarea
                  id="pac-obs"
                  placeholder="Outras observações relevantes sobre a rotina ou contexto do paciente..."
                  value={observacoes}
                  onChange={(e) => setObservacoes(e.target.value)}
                  disabled={submitting}
                />
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Rodapé de navegação entre abas + salvar */}
      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2">
          {onCancel && (
            <Button type="button" variant="ghost" onClick={handleCancelClick} disabled={submitting}>
              <X className="h-4 w-4" />
              Cancelar
            </Button>
          )}
          {activeTab !== 'pessoal' && (
            <Button
              type="button"
              variant="outline"
              onClick={() => setActiveTab(activeTab === 'rotina' ? 'clinico' : 'pessoal')}
              disabled={submitting}
            >
              <ArrowLeft className="h-4 w-4" />
              Aba anterior
            </Button>
          )}
        </div>

        <div className="flex items-center justify-end gap-2.5">
          {activeTab !== 'rotina' && (
            <Button
              type="button"
              variant="secondary"
              onClick={() => setActiveTab(activeTab === 'pessoal' ? 'clinico' : 'rotina')}
              disabled={submitting}
            >
              Próxima aba
              <ArrowRight className="h-4 w-4" />
            </Button>
          )}

          <Button type="submit" loading={submitting} disabled={submitting}>
            {submitting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Salvando...
              </>
            ) : (
              <>
                <Save className="h-4 w-4" />
                {submitLabel}
              </>
            )}
          </Button>
        </div>
      </div>
    </form>
  )
}
