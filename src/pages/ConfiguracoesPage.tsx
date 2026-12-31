import { lazy, Suspense, useEffect, useRef, useState, type FormEvent } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import {
  AlertTriangle,
  Award,
  Bell,
  BookOpen,
  Building2,
  Calendar,
  CalendarCheck2,
  Check,
  Clock,
  Compass,
  Copy,
  CreditCard,
  Database,
  Download,
  ExternalLink,
  FileSpreadsheet,
  FileText,
  Globe,
  KeyRound,
  Loader2,
  Mail,
  PenTool,
  RefreshCw,
  Save,
  Send,
  ShieldCheck,
  Sparkles,
  Stethoscope,
  Trash2,
  Upload,
  User,
} from 'lucide-react'
import { WhatsAppLogo } from '@/components/brand/SocialIcons'
import { isSecretaryProfile } from '@/components/auth/RouteGuards'
import { obterEstadoClinica, type ClinicaEstadoResponse } from '@/lib/clinicaApi'
import { ConsultorioEnderecosSection } from '@/components/configuracoes/ConsultorioEnderecosSection'
import {
  canAccessDocumentacaoSistema,
  isPrincipalAdmin,
} from '@/components/configuracoes/DocumentacaoUpdateBanner'
import { PaginaPublicaSection } from '@/components/configuracoes/PaginaPublicaSection'
import {
  PersonalizacaoSection,
  type PersonalizacaoDraftState,
} from '@/components/configuracoes/PersonalizacaoSection'
import { SegurancaContaSection } from '@/components/configuracoes/SegurancaContaSection'
import { SettingsAccordionSection } from '@/components/configuracoes/SettingsAccordionSection'
import {
  LegalDocumentModal,
  type LegalDocKind,
} from '@/components/legal/LegalDocumentModal'
import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Badge, Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input, Label, Select, Textarea } from '@/components/ui/input'
import { useAuth } from '@/contexts/AuthContext'
import { usePrivacy } from '@/contexts/PrivacyContext'
import { triggerReopenTutorial } from '@/lib/onboarding'
import { useThemePreferences } from '@/contexts/ThemeContext'
import {
  BACKUP_INTERVALO_OPTIONS,
  computeBackupScheduleStatus,
  getBackupIntervalLabel,
} from '@/lib/accountSecurity'
import {
  DEFAULT_GENTLE_BILLING_DAYS_AFTER,
  DEFAULT_GENTLE_BILLING_INTERVAL_DAYS,
  DEFAULT_GENTLE_BILLING_TEMPLATE,
  dispararCobrancaGentilEmail,
  formatGentleBillingMessage,
} from '@/lib/cobrancaGentil'
import {
  DEFAULT_WAITLIST_WHATSAPP_TEMPLATE,
  formatWaitlistOfferMessage,
} from '@/lib/listaEspera'
import {
  consultarStatusServicoEmail,
  getCachedEmailServiceStatus,
} from '@/lib/lembreteEmail'
import { processSignatureImageUpload } from '@/lib/imageUpload'
import { getAuthBearerToken, neon } from '@/lib/neon'
import {
  exportarBackupCompletoExcel,
  exportarPacientesExcel,
} from '@/lib/pacientesImportExport'
import {
  CHAVE_PIX_TIPO_OPTIONS,
  DEFAULT_DIAS_ATENDIMENTO,
  DEFAULT_HORARIO_FIM,
  DEFAULT_HORARIO_INICIO,
  DEFAULT_PERSONALIZACAO_RESET,
  DEFAULT_WHATSAPP_TEMPLATE,
  DIAS_SEMANA_OPTIONS,
  formatWhatsAppReminderMessage,
  normalizeCorPrincipal,
  normalizeLogoFormato,
  normalizeModalidadePadrao,
  normalizeTamanhoFonte,
  normalizeTelaInicial,
  normalizeTemaSistema,
} from '@/lib/personalizacao'
import { confirmPrivacyDocumentExport } from '@/lib/printDocuments'
import {
  criarCheckoutAssinaturaAsaas,
  evaluateSubscriptionAccess,
} from '@/lib/subscriptionAccess'
import {
  cn,
  formatCrp,
  formatCurrency,
  formatDateBrInput,
  formatMonetaryInputBr,
  formatPhoneBr,
  formatShortDatePtBr,
  formatTimeBrInput,
  formatTimePtBr,
  getTodaySaoPauloIso,
  isValidEmail,
  MAX_SESSION_VALUE,
  parseDateBrToIso,
  parseTimeBr,
  toSaoPauloDateIso,
  validateMonetaryValue,
} from '@/lib/utils'
import {
  ABORDAGENS_TERAPEUTICAS,
  type ChavePixTipo,
  type CorPrincipal,
  type LogoFormato,
  type ModalidadeSessao,
  type Paciente,
  type Sessao,
  type TamanhoFonte,
  type TelaInicial,
  type TemaSistema,
  type TransacaoFinanceira,
} from '@/types/database'

type BackupPeriodPreset =
  | 'todo'
  | 'mes_atual'
  | 'mes_anterior'
  | '30d'
  | '90d'
  | 'ano_atual'
  | 'personalizado'

function resolveExportPeriodRange(
  preset: BackupPeriodPreset,
  customStartBr: string,
  customEndBr: string,
): { startIso: string | null; endIso: string | null; label: string; error?: string } {
  const todayIso = getTodaySaoPauloIso()
  const [yearStr, monthStr] = todayIso.split('-')
  const year = Number.parseInt(yearStr, 10)
  const month = Number.parseInt(monthStr, 10)

  if (preset === 'todo') {
    return { startIso: null, endIso: null, label: 'Todo o histórico' }
  }

  if (preset === 'mes_atual') {
    const lastDay = new Date(year, month, 0).getDate()
    const startIso = `${yearStr}-${monthStr}-01`
    const endIso = `${yearStr}-${monthStr}-${String(lastDay).padStart(2, '0')}`
    return { startIso, endIso, label: `Mês atual (${monthStr}/${yearStr})` }
  }

  if (preset === 'mes_anterior') {
    const prevYear = month === 1 ? year - 1 : year
    const prevMonth = month === 1 ? 12 : month - 1
    const pmStr = String(prevMonth).padStart(2, '0')
    const lastDay = new Date(prevYear, prevMonth, 0).getDate()
    const startIso = `${prevYear}-${pmStr}-01`
    const endIso = `${prevYear}-${pmStr}-${String(lastDay).padStart(2, '0')}`
    return { startIso, endIso, label: `Mês anterior (${pmStr}/${prevYear})` }
  }

  if (preset === '30d' || preset === '90d') {
    const days = preset === '30d' ? 30 : 90
    const base = new Date(`${todayIso}T12:00:00-03:00`)
    base.setDate(base.getDate() - days)
    const startIso = toSaoPauloDateIso(base.toISOString())
    return { startIso, endIso: todayIso, label: `Últimos ${days} dias` }
  }

  if (preset === 'ano_atual') {
    return {
      startIso: `${yearStr}-01-01`,
      endIso: `${yearStr}-12-31`,
      label: `Ano de ${yearStr}`,
    }
  }

  const startIso = parseDateBrToIso(customStartBr)
  const endIso = parseDateBrToIso(customEndBr)
  if (!startIso || !endIso) {
    return {
      startIso: null,
      endIso: null,
      label: 'Personalizado',
      error: 'Informe data inicial e data final válidas no formato dd/mm/aaaa.',
    }
  }
  if (startIso > endIso) {
    return {
      startIso: null,
      endIso: null,
      label: 'Personalizado',
      error: 'A data inicial não pode ser maior que a data final.',
    }
  }
  return {
    startIso,
    endIso,
    label: `${customStartBr.trim()} a ${customEndBr.trim()}`,
  }
}

function slugifyBookingAddress(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .replace(/-{2,}/g, '-')
    .slice(0, 60)
}

type SettingsSectionId =
  | 'perfil'
  | 'pagina-publica'
  | 'consultorio'
  | 'agenda'
  | 'financeiro'
  | 'notificacoes'
  | 'assinatura'
  | 'seguranca'
  | 'documentacao'

const LazyDocumentacaoSistemaSection = lazy(
  () => import('@/components/configuracoes/DocumentacaoSistemaSection'),
)

export function ConfiguracoesPage() {
  const navigate = useNavigate()
  const { psicologo, user, refreshProfile, twoFactorStatus } = useAuth()
  const { privacyMode } = usePrivacy()
  const { setLivePreview } = useThemePreferences()
  const canViewDocs = canAccessDocumentacaoSistema(psicologo, user?.email)
  const isAdminPrincipal = isPrincipalAdmin(psicologo, user?.email)
  const signatureInputRef = useRef<HTMLInputElement | null>(null)
  const [searchParams] = useSearchParams()
  const returnedFromCheckout = searchParams.get('checkout') === 'enviado'
  const requestedSectionParam = searchParams.get('secao') as SettingsSectionId | null
  const requestedAssuntoParam = searchParams.get('assunto')
  const validSections: SettingsSectionId[] = canViewDocs
    ? [
        'perfil',
        'pagina-publica',
        'consultorio',
        'agenda',
        'financeiro',
        'notificacoes',
        'assinatura',
        'seguranca',
        'documentacao',
      ]
    : [
        'perfil',
        'pagina-publica',
        'consultorio',
        'agenda',
        'financeiro',
        'notificacoes',
        'assinatura',
        'seguranca',
      ]
  const requestedSection =
    requestedSectionParam && validSections.includes(requestedSectionParam)
      ? requestedSectionParam
      : null
  const [sendingConfirmCode, setSendingConfirmCode] = useState(false)
  const [openSections, setOpenSections] = useState<SettingsSectionId[]>(() => {
    if (requestedSection) return [requestedSection]
    return returnedFromCheckout ? ['assinatura'] : ['perfil']
  })

  useEffect(() => {
    if (!requestedSection) return
    setOpenSections((prev) => (prev.includes(requestedSection) ? prev : [...prev, requestedSection]))
    const timer = window.setTimeout(() => {
      document
        .getElementById(`config-sec-${requestedSection}`)
        ?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }, 120)
    return () => window.clearTimeout(timer)
  }, [requestedSection])

  function isSectionOpen(id: SettingsSectionId): boolean {
    return openSections.includes(id)
  }

  function toggleSection(id: SettingsSectionId) {
    const isMobile = typeof window !== 'undefined' && window.innerWidth < 1024
    setOpenSections((prev) => {
      const alreadyOpen = prev.includes(id)
      if (isMobile) {
        return alreadyOpen ? [] : [id]
      }
      return alreadyOpen ? prev.filter((item) => item !== id) : [...prev, id]
    })
  }

  const [nome, setNome] = useState('')
  const [crp, setCrp] = useState('')
  const [abordagem, setAbordagem] = useState<string>(ABORDAGENS_TERAPEUTICAS[0])
  const [telefone, setTelefone] = useState('')
  const [clinicaNome, setClinicaNome] = useState('')
  const [cidadeUf, setCidadeUf] = useState('')
  const [valorPadrao, setValorPadrao] = useState('')
  const [aplicarValorAosPacientes, setAplicarValorAosPacientes] = useState(true)
  const [duracaoPadrao, setDuracaoPadrao] = useState('50')
  const [modalidadePadrao, setModalidadePadrao] = useState<ModalidadeSessao>('online')
  const [bioAssinatura, setBioAssinatura] = useState('')

  // Personalização visual & conforto (Partes 1 e 3)
  const [logoUrl, setLogoUrl] = useState<string | null>(null)
  const [logoFormato, setLogoFormato] = useState<LogoFormato>('quadrado')
  const [corPrincipal, setCorPrincipal] = useState<CorPrincipal>('azul')
  const [tema, setTema] = useState<TemaSistema>('claro')
  const [fotoUrl, setFotoUrl] = useState<string | null>(null)
  const [tamanhoFonte, setTamanhoFonte] = useState<TamanhoFonte>('normal')
  const [telaInicial, setTelaInicial] = useState<TelaInicial>('dashboard')
  const [resettingPersonalizacao, setResettingPersonalizacao] = useState(false)

  // Identidade profissional nos documentos e cobranças (Parte 4)
  const [assinaturaUrl, setAssinaturaUrl] = useState<string | null>(null)
  const [uploadingAssinatura, setUploadingAssinatura] = useState(false)
  const [assinaturaError, setAssinaturaError] = useState<string | null>(null)
  const [chavePixTipo, setChavePixTipo] = useState<ChavePixTipo>('aleatoria')
  const [chavePix, setChavePix] = useState('')
  const [mensagemWhatsappPadrao, setMensagemWhatsappPadrao] = useState(DEFAULT_WHATSAPP_TEMPLATE)
  const [diasAtendimento, setDiasAtendimento] = useState<number[]>(DEFAULT_DIAS_ATENDIMENTO)
  const [horarioInicio, setHorarioInicio] = useState(DEFAULT_HORARIO_INICIO)
  const [horarioFim, setHorarioFim] = useState(DEFAULT_HORARIO_FIM)
  const [agendamentoOnlineAtivo, setAgendamentoOnlineAtivo] = useState(false)
  const [agendamentoSlug, setAgendamentoSlug] = useState('')
  const [copiedBookingLink, setCopiedBookingLink] = useState(false)
  const [lembreteEmailAtivo, setLembreteEmailAtivo] = useState(false)
  const [emailServiceConfigured, setEmailServiceConfigured] = useState<boolean | null>(() =>
    getCachedEmailServiceStatus(),
  )
  const [sendingRemindersNow, setSendingRemindersNow] = useState(false)
  const [reminderNotice, setReminderNotice] = useState<{
    tone: 'success' | 'error'
    text: string
  } | null>(null)
  const [cobrancaGentilAtivo, setCobrancaGentilAtivo] = useState(true)
  const [cobrancaGentilEmailAtivo, setCobrancaGentilEmailAtivo] = useState(false)
  const [cobrancaDiasApos, setCobrancaDiasApos] = useState(
    String(DEFAULT_GENTLE_BILLING_DAYS_AFTER),
  )
  const [cobrancaIntervaloDias, setCobrancaIntervaloDias] = useState(
    String(DEFAULT_GENTLE_BILLING_INTERVAL_DAYS),
  )
  const [mensagemCobrancaPadrao, setMensagemCobrancaPadrao] = useState(
    DEFAULT_GENTLE_BILLING_TEMPLATE,
  )
  const [mensagemListaEsperaPadrao, setMensagemListaEsperaPadrao] = useState(
    DEFAULT_WAITLIST_WHATSAPP_TEMPLATE,
  )
  const [sendingBillingEmailsNow, setSendingBillingEmailsNow] = useState(false)
  const [billingNotice, setBillingNotice] = useState<{
    tone: 'success' | 'error'
    text: string
  } | null>(null)

  const [saving, setSaving] = useState(false)
  const [exporting, setExporting] = useState(false)
  const [exportingPacientesXlsx, setExportingPacientesXlsx] = useState(false)
  const [exportingFullXlsx, setExportingFullXlsx] = useState(false)
  const [backupPeriod, setBackupPeriod] = useState<BackupPeriodPreset>('todo')
  const [customStartBr, setCustomStartBr] = useState('')
  const [customEndBr, setCustomEndBr] = useState('')

  const [backupIntervaloDias, setBackupIntervaloDias] = useState<number>(7)
  const [savingBackupIntervalo, setSavingBackupIntervalo] = useState(false)
  const [backupEmailAtivo, setBackupEmailAtivo] = useState(false)
  const [backupEmailDestino, setBackupEmailDestino] = useState('')
  const [confirmouOutroEmailBackup, setConfirmouOutroEmailBackup] = useState(false)
  const [savingBackupPrefs, setSavingBackupPrefs] = useState(false)
  const [sendingBackupNow, setSendingBackupNow] = useState(false)
  const [backupNotice, setBackupNotice] = useState<{
    tone: 'success' | 'error'
    text: string
  } | null>(null)

  const [startingCheckout, setStartingCheckout] = useState(false)
  const [checkingSub, setCheckingSub] = useState(false)
  const [legalModal, setLegalModal] = useState<LegalDocKind | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState<string | null>(null)

  const accountEmailNormalized = (psicologo?.email ?? user?.email ?? '').trim().toLowerCase()
  const effectiveBackupEmailNormalized = (backupEmailDestino || accountEmailNormalized)
    .trim()
    .toLowerCase()
  const isDifferentBackupEmail =
    Boolean(effectiveBackupEmailNormalized) &&
    effectiveBackupEmailNormalized !== accountEmailNormalized

  const subscriptionAccess = evaluateSubscriptionAccess(psicologo, user?.email)
  const backupSchedule = computeBackupScheduleStatus(
    psicologo ? { ...psicologo, backup_intervalo_dias: backupIntervaloDias } : psicologo,
  )

  async function handleIniciarAssinatura() {
    if (startingCheckout) return
    setStartingCheckout(true)
    setError(null)
    try {
      const res = await criarCheckoutAssinaturaAsaas()
      window.location.href = res.checkoutUrl
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Não foi possível abrir o checkout no Asaas agora.',
      )
      setStartingCheckout(false)
    }
  }

  async function handleVerificarAssinatura() {
    setCheckingSub(true)
    setError(null)
    try {
      await refreshProfile()
      setSuccess('Status da assinatura atualizado.')
    } finally {
      setCheckingSub(false)
    }
  }

  useEffect(() => {
    if (!psicologo) return
    setNome(psicologo.nome ?? '')
    setCrp(psicologo.crp ?? '')
    setAbordagem(psicologo.abordagem ?? ABORDAGENS_TERAPEUTICAS[0])
    setTelefone(psicologo.telefone ?? '')
    setClinicaNome(psicologo.clinica_nome ?? '')
    setCidadeUf(psicologo.cidade_uf ?? '')
    setValorPadrao(
      psicologo.valor_sessao_padrao !== null && psicologo.valor_sessao_padrao !== undefined
        ? formatMonetaryInputBr(Number(psicologo.valor_sessao_padrao))
        : '',
    )
    setDuracaoPadrao(String(psicologo.duracao_sessao_padrao ?? 50))
    setModalidadePadrao(normalizeModalidadePadrao(psicologo.modalidade_sessao_padrao))
    setBioAssinatura(psicologo.bio_assinatura ?? '')

    setLogoUrl(psicologo.logo_url ?? null)
    setLogoFormato(normalizeLogoFormato(psicologo.logo_formato))
    setCorPrincipal(normalizeCorPrincipal(psicologo.cor_principal))
    setTema(normalizeTemaSistema(psicologo.tema))
    setFotoUrl(psicologo.foto_url ?? null)
    setTamanhoFonte(normalizeTamanhoFonte(psicologo.tamanho_fonte))
    setTelaInicial(normalizeTelaInicial(psicologo.tela_inicial))

    setAssinaturaUrl(psicologo.assinatura_url ?? null)
    setChavePix(psicologo.chave_pix ?? '')
    setChavePixTipo(
      (CHAVE_PIX_TIPO_OPTIONS.some((o) => o.value === psicologo.chave_pix_tipo)
        ? psicologo.chave_pix_tipo
        : 'aleatoria') as ChavePixTipo,
    )
    setMensagemWhatsappPadrao(
      (psicologo.mensagem_whatsapp_padrao ?? '').trim() || DEFAULT_WHATSAPP_TEMPLATE,
    )
    setDiasAtendimento(
      Array.isArray(psicologo.dias_atendimento) && psicologo.dias_atendimento.length > 0
        ? psicologo.dias_atendimento
        : DEFAULT_DIAS_ATENDIMENTO,
    )
    setHorarioInicio(psicologo.horario_atendimento_inicio || DEFAULT_HORARIO_INICIO)
    setHorarioFim(psicologo.horario_atendimento_fim || DEFAULT_HORARIO_FIM)
    setAgendamentoOnlineAtivo(Boolean(psicologo.agendamento_online_ativo))
    setAgendamentoSlug(
      (psicologo.agendamento_slug ?? '').trim() ||
        slugifyBookingAddress(psicologo.clinica_nome || psicologo.nome || ''),
    )
    setLembreteEmailAtivo(Boolean(psicologo.lembrete_email_ativo))
    setCobrancaGentilAtivo(psicologo.cobranca_gentil_ativo !== false)
    setCobrancaGentilEmailAtivo(Boolean(psicologo.cobranca_gentil_email_ativo))
    setCobrancaDiasApos(
      String(psicologo.cobranca_gentil_dias_apos_sessao ?? DEFAULT_GENTLE_BILLING_DAYS_AFTER),
    )
    setCobrancaIntervaloDias(
      String(psicologo.cobranca_gentil_intervalo_dias ?? DEFAULT_GENTLE_BILLING_INTERVAL_DAYS),
    )
    setMensagemCobrancaPadrao(
      (psicologo.mensagem_cobranca_padrao ?? '').trim() || DEFAULT_GENTLE_BILLING_TEMPLATE,
    )
    setMensagemListaEsperaPadrao(
      (psicologo.mensagem_lista_espera_padrao ?? '').trim() || DEFAULT_WAITLIST_WHATSAPP_TEMPLATE,
    )

    const rawBackupInt = Number(psicologo.backup_intervalo_dias ?? 7)
    setBackupIntervaloDias([0, 1, 3, 7, 15, 30].includes(rawBackupInt) ? rawBackupInt : 7)
    setBackupEmailAtivo(Boolean(psicologo.backup_email_ativo))
    const savedDest = (psicologo.backup_email_destino ?? '').trim()
    setBackupEmailDestino(savedDest || psicologo.email || '')
    setConfirmouOutroEmailBackup(
      Boolean(
        savedDest &&
          savedDest.toLowerCase() !== (psicologo.email ?? '').trim().toLowerCase(),
      ),
    )
  }, [psicologo])

  useEffect(() => {
    let active = true
    void consultarStatusServicoEmail(true).then((configured) => {
      if (active) setEmailServiceConfigured(configured)
    })
    return () => {
      active = false
    }
  }, [psicologo?.id])

  const [clinicState, setClinicState] = useState<ClinicaEstadoResponse | null>(null)
  const isSecretaria = isSecretaryProfile(psicologo)

  useEffect(() => {
    if (!psicologo?.id || isSecretaria) return
    let active = true
    void obterEstadoClinica()
      .then((res) => {
        if (active) setClinicState(res)
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [psicologo?.id, isSecretaria])

  // Aplica prévia ao vivo da cor, tema e tamanho da fonte enquanto edita nas Configurações
  useEffect(() => {
    setLivePreview({
      cor_principal: corPrincipal,
      tema,
      tamanho_fonte: tamanhoFonte,
    })
  }, [corPrincipal, tema, tamanhoFonte, setLivePreview])

  useEffect(() => {
    return () => {
      setLivePreview(null)
    }
  }, [setLivePreview])

  function handlePersonalizacaoChange(patch: Partial<PersonalizacaoDraftState>) {
    if ('logoUrl' in patch) setLogoUrl(patch.logoUrl ?? null)
    if (patch.logoFormato) setLogoFormato(patch.logoFormato)
    if (patch.corPrincipal) setCorPrincipal(patch.corPrincipal)
    if (patch.clinicaNome !== undefined) setClinicaNome(patch.clinicaNome)
    if (patch.tema) setTema(patch.tema)
    if ('fotoUrl' in patch) setFotoUrl(patch.fotoUrl ?? null)
    if (patch.tamanhoFonte) setTamanhoFonte(patch.tamanhoFonte)
    if (patch.telaInicial) setTelaInicial(patch.telaInicial)
  }

  async function handleResetPersonalizacao() {
    if (!psicologo || resettingPersonalizacao) return
    setResettingPersonalizacao(true)
    setError(null)
    setSuccess(null)
    try {
      const { error: resetErr } = await neon
        .from('psicologos')
        .update(DEFAULT_PERSONALIZACAO_RESET)
        .eq('id', psicologo.id)
      if (resetErr) throw new Error(resetErr.message)

      setLogoUrl(null)
      setLogoFormato('quadrado')
      setCorPrincipal('azul')
      setClinicaNome('')
      setTema('claro')
      setFotoUrl(null)
      setTamanhoFonte('normal')
      setTelaInicial('dashboard')
      setLivePreview(null)
      await refreshProfile()
      setSuccess(
        'Personalização restaurada para o padrão GimPsique! Cor, tema, letra, logo, foto, nome da clínica e tela inicial voltaram ao padrão.',
      )
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Não foi possível restaurar o padrão GimPsique agora.',
      )
    } finally {
      setResettingPersonalizacao(false)
    }
  }

  async function handleUploadAssinatura(file: File | null | undefined) {
    if (!file) return
    setAssinaturaError(null)
    setUploadingAssinatura(true)
    try {
      const dataUrl = await processSignatureImageUpload(file)
      setAssinaturaUrl(dataUrl)
    } catch (err) {
      setAssinaturaError(
        err instanceof Error ? err.message : 'Não foi possível carregar a imagem da assinatura.',
      )
    } finally {
      setUploadingAssinatura(false)
      if (signatureInputRef.current) signatureInputRef.current.value = ''
    }
  }

  function toggleDiaAtendimento(day: number) {
    setDiasAtendimento((prev) =>
      prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day].sort((a, b) => a - b),
    )
  }

  function appendWhatsappPlaceholder(token: '{nome}' | '{data}' | '{hora}') {
    setMensagemWhatsappPadrao((prev) => {
      const trimmedEnd = prev.trimEnd()
      return trimmedEnd ? `${trimmedEnd} ${token}` : token
    })
  }

  async function handleExportarPacientesExcel() {
    if (!psicologo || exportingPacientesXlsx) return
    if (!confirmPrivacyDocumentExport(privacyMode)) return

    setExportingPacientesXlsx(true)
    setBackupNotice(null)
    try {
      const { data, error: pacErr } = await neon
        .from('pacientes')
        .select('*')
        .order('nome', { ascending: true })
      if (pacErr) throw new Error(pacErr.message)

      const pacientesList = (data as Paciente[] | null) ?? []
      exportarPacientesExcel(pacientesList)
      setBackupNotice({
        tone: 'success',
        text: `Planilha Excel de pacientes baixada (${pacientesList.length} ${pacientesList.length === 1 ? 'paciente' : 'pacientes'}), pronta para reimportar quando precisar.`,
      })
    } catch (err) {
      setBackupNotice({
        tone: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'Não foi possível gerar a planilha de pacientes agora.',
      })
    } finally {
      setExportingPacientesXlsx(false)
    }
  }

  async function handleExportarTudoExcel() {
    if (!psicologo || exportingFullXlsx) return
    if (!confirmPrivacyDocumentExport(privacyMode)) return

    const range = resolveExportPeriodRange(backupPeriod, customStartBr, customEndBr)
    if (range.error) {
      setBackupNotice({ tone: 'error', text: range.error })
      return
    }

    setExportingFullXlsx(true)
    setBackupNotice(null)
    try {
      const [pacRes, sesRes, txRes] = await Promise.all([
        neon.from('pacientes').select('*').order('nome', { ascending: true }),
        neon.from('sessoes').select('*').order('data_hora', { ascending: false }),
        neon
          .from('transacoes_financeiras')
          .select('*')
          .order('data_vencimento', { ascending: false }),
      ])
      if (pacRes.error) throw new Error(pacRes.error.message)
      if (sesRes.error) throw new Error(sesRes.error.message)
      if (txRes.error) throw new Error(txRes.error.message)

      const pacientesList = (pacRes.data as Paciente[] | null) ?? []
      const allSessoes = (sesRes.data as Sessao[] | null) ?? []
      const allTransacoes = (txRes.data as TransacaoFinanceira[] | null) ?? []

      const filteredSessoes =
        range.startIso && range.endIso
          ? allSessoes.filter((s) => {
              const d = toSaoPauloDateIso(s.data_hora)
              return d >= range.startIso! && d <= range.endIso!
            })
          : allSessoes

      const filteredTransacoes =
        range.startIso && range.endIso
          ? allTransacoes.filter((t) => {
              const d = String(t.data_vencimento).slice(0, 10)
              return d >= range.startIso! && d <= range.endIso!
            })
          : allTransacoes

      exportarBackupCompletoExcel({
        psicologo,
        pacientes: pacientesList,
        sessoes: filteredSessoes,
        transacoes: filteredTransacoes,
        periodoLabel: range.label,
      })

      await neon
        .from('psicologos')
        .update({ backup_ultimo_manual_em: new Date().toISOString() })
        .eq('id', psicologo.id)
      await refreshProfile()

      setBackupNotice({
        tone: 'success',
        text: `Backup completo em Excel baixado (${range.label}): ${pacientesList.length} pacientes, ${filteredSessoes.length} sessões/prontuários e ${filteredTransacoes.length} lançamentos manuais.`,
      })
    } catch (err) {
      setBackupNotice({
        tone: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'Não foi possível gerar o backup completo em Excel agora.',
      })
    } finally {
      setExportingFullXlsx(false)
    }
  }

  async function handleAlterarIntervaloBackup(dias: number) {
    if (!psicologo || savingBackupIntervalo) return
    setBackupIntervaloDias(dias)
    setSavingBackupIntervalo(true)
    setBackupNotice(null)
    try {
      const { error: updErr } = await neon
        .from('psicologos')
        .update({ backup_intervalo_dias: dias })
        .eq('id', psicologo.id)
      if (updErr) throw new Error(updErr.message)
      await refreshProfile()
      setBackupNotice({
        tone: 'success',
        text:
          dias === 0
            ? 'Frequência de backup atualizada para Só manual. Você pode baixar ou enviar seu backup quando quiser.'
            : `Frequência de backup atualizada: ${getBackupIntervalLabel(dias).toLowerCase()}.`,
      })
    } catch (err) {
      console.error('[GimPsique Configurações] Erro ao salvar frequência de backup:', err)
      setBackupNotice({
        tone: 'error',
        text: 'Não foi possível salvar a frequência de backup agora. Tente novamente.',
      })
    } finally {
      setSavingBackupIntervalo(false)
    }
  }

  async function saveBackupPreferences(): Promise<boolean> {
    if (!psicologo) return false
    const targetEmail = (backupEmailDestino || accountEmailNormalized).trim().toLowerCase()
    if (!isValidEmail(targetEmail)) {
      setBackupNotice({
        tone: 'error',
        text: 'Informe um endereço de e-mail válido para receber os backups.',
      })
      return false
    }

    if (targetEmail !== accountEmailNormalized && !confirmouOutroEmailBackup) {
      setBackupNotice({
        tone: 'error',
        text: 'Para enviar backups a um e-mail diferente da sua conta, marque a caixa de confirmação de segurança antes de salvar.',
      })
      return false
    }

    const { error: updErr } = await neon
      .from('psicologos')
      .update({
        backup_intervalo_dias: backupIntervaloDias,
        backup_email_ativo: backupEmailAtivo,
        backup_email_destino: targetEmail === accountEmailNormalized ? null : targetEmail,
      })
      .eq('id', psicologo.id)

    if (updErr) {
      console.error('[GimPsique Configurações] Erro ao salvar backup automático:', updErr)
      setBackupNotice({
        tone: 'error',
        text: 'Não foi possível salvar as preferências de backup agora. Recarregue a página e tente novamente.',
      })
      return false
    }

    await refreshProfile()
    return true
  }

  async function handleSalvarPreferenciasBackup() {
    if (savingBackupPrefs) return
    setSavingBackupPrefs(true)
    setBackupNotice(null)
    try {
      const ok = await saveBackupPreferences()
      if (ok) {
        setBackupNotice({
          tone: 'success',
          text:
            backupEmailAtivo && backupIntervaloDias > 0
              ? `Backup automático (${getBackupIntervalLabel(backupIntervaloDias).toLowerCase()}) ativado para ${effectiveBackupEmailNormalized}.`
              : 'Preferências de backup salvas com sucesso.',
        })
      }
    } finally {
      setSavingBackupPrefs(false)
    }
  }

  async function handleEnviarBackupAgora() {
    if (!psicologo || sendingBackupNow) return
    setBackupNotice(null)

    const targetEmail = (backupEmailDestino || accountEmailNormalized).trim().toLowerCase()
    if (!isValidEmail(targetEmail)) {
      setBackupNotice({
        tone: 'error',
        text: 'Informe um endereço de e-mail válido antes de enviar o backup.',
      })
      return
    }
    if (targetEmail !== accountEmailNormalized && !confirmouOutroEmailBackup) {
      setBackupNotice({
        tone: 'error',
        text: 'Confirme na caixa de segurança que você autoriza enviar dados de pacientes para este e-mail diferente da sua conta.',
      })
      return
    }

    setSendingBackupNow(true)
    try {
      // Garante que o e-mail de destino confirmado esteja salvo antes de acionar o servidor
      const savedDestNow = (psicologo.backup_email_destino ?? accountEmailNormalized)
        .trim()
        .toLowerCase()
      if (
        savedDestNow !== targetEmail ||
        Boolean(psicologo.backup_email_ativo) !== backupEmailAtivo
      ) {
        const saved = await saveBackupPreferences()
        if (!saved) return
      }

      const token = await getAuthBearerToken()
      if (!token) {
        throw new Error('Sessão expirada. Faça login novamente para enviar o backup.')
      }

      const response = await fetch('/api/backup-email', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          acao: 'enviar_agora',
          confirmadoOutroEmail:
            targetEmail === accountEmailNormalized ? true : confirmouOutroEmailBackup,
        }),
      })

      const data = (await response.json().catch(() => ({}))) as {
        ok?: boolean
        enviadoPara?: string
        error?: string
      }

      if (!response.ok || !data.ok) {
        throw new Error(data.error || 'Não foi possível enviar o e-mail de backup agora.')
      }

      await refreshProfile()
      setBackupNotice({
        tone: 'success',
        text: `Backup enviado com sucesso para ${data.enviadoPara || targetEmail}! Verifique sua caixa de entrada e guarde o arquivo em local seguro.`,
      })
    } catch (err) {
      setBackupNotice({
        tone: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'Não foi possível enviar o e-mail de backup agora.',
      })
    } finally {
      setSendingBackupNow(false)
    }
  }

  async function handleExportarDadosLgpd() {
    if (!psicologo || exporting) return
    if (!confirmPrivacyDocumentExport(privacyMode)) return

    setExporting(true)
    setError(null)
    setSuccess(null)
    try {
      const [pacRes, sesRes, docRes, txRes, recRes, audRes] = await Promise.all([
        neon.from('pacientes').select('*').order('nome', { ascending: true }),
        neon.from('sessoes').select('*').order('data_hora', { ascending: false }),
        neon.from('documentos_clinicos').select('*').order('created_at', { ascending: false }),
        neon
          .from('transacoes_financeiras')
          .select('*')
          .order('data_vencimento', { ascending: false }),
        neon.from('recibos_emitidos').select('*').order('emitido_em', { ascending: false }),
        neon.from('auditoria_financeira').select('*').order('created_at', { ascending: false }),
      ])

      const backupPayload = {
        sistema: 'GimPsique',
        exportado_em: new Date().toISOString(),
        formato: 'LGPD Portabilidade (JSON)',
        profissional: {
          nome: psicologo.nome,
          email: psicologo.email,
          crp: psicologo.crp,
          abordagem: psicologo.abordagem,
          telefone: psicologo.telefone,
          clinica_nome: psicologo.clinica_nome,
          cidade_uf: psicologo.cidade_uf,
          valor_sessao_padrao: psicologo.valor_sessao_padrao,
          duracao_sessao_padrao: psicologo.duracao_sessao_padrao,
        },
        resumo: {
          total_pacientes: Array.isArray(pacRes.data) ? pacRes.data.length : 0,
          total_sessoes: Array.isArray(sesRes.data) ? sesRes.data.length : 0,
          total_documentos: Array.isArray(docRes.data) ? docRes.data.length : 0,
          total_transacoes: Array.isArray(txRes.data) ? txRes.data.length : 0,
          total_recibos: Array.isArray(recRes.data) ? recRes.data.length : 0,
        },
        pacientes: pacRes.data ?? [],
        sessoes: sesRes.data ?? [],
        documentos_clinicos: docRes.data ?? [],
        transacoes_financeiras: txRes.data ?? [],
        recibos_emitidos: recRes.data ?? [],
        auditoria_financeira: audRes.data ?? [],
      }

      const blob = new Blob([JSON.stringify(backupPayload, null, 2)], {
        type: 'application/json;charset=utf-8',
      })
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = `gimpsique-backup-${getTodaySaoPauloIso()}.json`
      document.body.appendChild(link)
      link.click()
      document.body.removeChild(link)
      URL.revokeObjectURL(url)

      await neon
        .from('psicologos')
        .update({ backup_ultimo_manual_em: new Date().toISOString() })
        .eq('id', psicologo.id)
      await refreshProfile()

      setSuccess(
        'Exportação concluída! O arquivo JSON com todos os seus pacientes, sessões, documentos, recibos e financeiro foi baixado com segurança.',
      )
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Não foi possível concluir a exportação de dados no momento.',
      )
    } finally {
      setExporting(false)
    }
  }

  function appendCobrancaPlaceholder(token: string) {
    setMensagemCobrancaPadrao((prev) =>
      prev.endsWith(' ') || prev.length === 0 ? `${prev}${token}` : `${prev} ${token}`,
    )
  }

  function appendListaEsperaPlaceholder(token: string) {
    setMensagemListaEsperaPadrao((prev) =>
      prev.endsWith(' ') || prev.length === 0 ? `${prev}${token}` : `${prev} ${token}`,
    )
  }

  async function handleEnviarCobrancasEmailAgora() {
    if (sendingBillingEmailsNow) return
    setSendingBillingEmailsNow(true)
    setBillingNotice(null)
    try {
      const data = await dispararCobrancaGentilEmail()
      if (data.enviados === 0) {
        setBillingNotice({
          tone: 'success',
          text:
            data.ignoradosSemEmail > 0
              ? `Nenhuma cobrança com e-mail pendente no momento (${data.ignoradosSemEmail} paciente(s) sem e-mail cadastrado foram ignorados).`
              : 'Nenhuma sessão realizada pendente elegível para cobrança por e-mail no momento.',
        })
      } else {
        setBillingNotice({
          tone: 'success',
          text: `${data.enviados} cobrança(s) gentil(is) enviada(s) por e-mail e registrada(s) no histórico!`,
        })
      }
    } catch (err) {
      setBillingNotice({
        tone: 'error',
        text: err instanceof Error ? err.message : 'Erro ao enviar cobranças por e-mail.',
      })
    } finally {
      setSendingBillingEmailsNow(false)
    }
  }

  async function handleEnviarLembretesAgora() {
    if (sendingRemindersNow) return
    setSendingRemindersNow(true)
    setReminderNotice(null)
    try {
      const token = await getAuthBearerToken()
      if (!token) throw new Error('Sessão expirada. Faça login novamente.')
      const res = await fetch('/api/lembrete-sessoes', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ acao: 'processar_meus_pendentes' }),
      })
      const data = (await res.json().catch(() => null)) as {
        ok?: boolean
        enviados?: number
        ignoradosSemEmail?: number
        error?: string
      } | null
      if (!res.ok || !data?.ok) {
        throw new Error(data?.error || 'Não foi possível enviar os lembretes por e-mail agora.')
      }
      const enviados = Number(data.enviados ?? 0)
      const semEmail = Number(data.ignoradosSemEmail ?? 0)
      if (enviados === 0) {
        setReminderNotice({
          tone: 'success',
          text:
            semEmail > 0
              ? `Nenhuma sessão com e-mail pendente de lembrete para amanhã (${semEmail} paciente(s) sem e-mail cadastrado foram ignorados silenciosamente).`
              : 'Nenhuma sessão agendada pendente de lembrete por e-mail para as próximas 24 horas.',
        })
      } else {
        setReminderNotice({
          tone: 'success',
          text: `${enviados} lembrete(s) enviado(s) por e-mail com sucesso!${semEmail > 0 ? ` (${semEmail} paciente(s) sem e-mail cadastrado não receberam.)` : ''}`,
        })
      }
    } catch (err) {
      setReminderNotice({
        tone: 'error',
        text: err instanceof Error ? err.message : 'Erro ao processar lembretes por e-mail.',
      })
    } finally {
      setSendingRemindersNow(false)
    }
  }

  async function handleConfirmarEmailAgora() {
    if (!psicologo || sendingConfirmCode) return
    setError(null)
    setSuccess(null)
    setSendingConfirmCode(true)
    try {
      const token = await getAuthBearerToken()
      if (!token) {
        setError('Sua sessão expirou. Faça login novamente.')
        return
      }
      const response = await fetch('/api/auth-security', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ acao: 'enviar_codigo_confirmacao' }),
      })
      const data = (await response.json().catch(() => null)) as {
        ok?: boolean
        alreadyConfirmed?: boolean
        emailSent?: boolean
        fallbackPending?: boolean
        message?: string
        error?: string
      } | null

      if (data?.alreadyConfirmed) {
        await refreshProfile()
        setSuccess('Seu e-mail já está confirmado!')
        return
      }

      if (data?.emailSent) {
        await refreshProfile()
        navigate('/confirmar-email')
        return
      }

      if (data?.fallbackPending) {
        setSuccess(
          'O envio automático de e-mail está temporariamente indisponível. Você pode continuar usando o sistema normalmente e confirmar depois.',
        )
        return
      }

      setError(data?.error || 'Não foi possível enviar o código de confirmação agora.')
    } catch {
      setError('Não foi possível conectar ao servidor. Verifique sua internet e tente novamente.')
    } finally {
      setSendingConfirmCode(false)
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!psicologo) return
    setError(null)
    setSuccess(null)

    if (!nome.trim()) {
      setError('O nome profissional é obrigatório.')
      return
    }

    const valorCheck = validateMonetaryValue(valorPadrao, MAX_SESSION_VALUE)
    if (valorCheck.error) {
      setError(valorCheck.error)
      return
    }
    const valorParaSalvar = valorCheck.value

    const parsedDuracaoRaw = Number.parseInt(duracaoPadrao, 10)
    if (!Number.isFinite(parsedDuracaoRaw) || parsedDuracaoRaw < 15) {
      setError('A duração mínima da sessão é 15 minutos.')
      return
    }
    if (parsedDuracaoRaw > 240) {
      setError('A duração máxima da sessão é 240 minutos (4 horas).')
      return
    }
    const parsedDuracao = parsedDuracaoRaw

    if (diasAtendimento.length === 0) {
      setError('Selecione pelo menos um dia da semana nos dias de atendimento.')
      return
    }
    const parsedInicio = parseTimeBr(horarioInicio)
    const parsedFim = parseTimeBr(horarioFim)
    if (!parsedInicio || !parsedFim) {
      setError('Informe horários de atendimento válidos no formato HH:MM (ex.: 08:00 e 19:00).')
      return
    }
    const inicioMins = parsedInicio.hour * 60 + parsedInicio.minute
    const fimMins = parsedFim.hour * 60 + parsedFim.minute
    if (fimMins <= inicioMins) {
      setError('O horário final de atendimento precisa ser maior que o horário inicial.')
      return
    }
    const normInicio = `${String(parsedInicio.hour).padStart(2, '0')}:${String(parsedInicio.minute).padStart(2, '0')}`
    const normFim = `${String(parsedFim.hour).padStart(2, '0')}:${String(parsedFim.minute).padStart(2, '0')}`

    const cleanSlug = slugifyBookingAddress(agendamentoSlug)
    if (agendamentoOnlineAtivo && cleanSlug.length < 3) {
      setError(
        'Para ativar a página pública de agendamento, informe um endereço com pelo menos 3 letras ou números (ex.: dra-clara-silva).',
      )
      return
    }
    if (agendamentoSlug.trim() && cleanSlug.length < 3) {
      setError(
        'O endereço de agendamento online precisa ter pelo menos 3 letras ou números (ou fique vazio enquanto desativado).',
      )
      return
    }
    const slugParaSalvar = cleanSlug.length >= 3 ? cleanSlug : null

    const parsedDiasCobranca = Number.parseInt(cobrancaDiasApos, 10)
    if (!Number.isFinite(parsedDiasCobranca) || parsedDiasCobranca < 1 || parsedDiasCobranca > 90) {
      setError('O prazo após a sessão para cobrança gentil deve ficar entre 1 e 90 dias.')
      return
    }
    const parsedIntervaloCobranca = Number.parseInt(cobrancaIntervaloDias, 10)
    if (
      !Number.isFinite(parsedIntervaloCobranca) ||
      parsedIntervaloCobranca < 1 ||
      parsedIntervaloCobranca > 90
    ) {
      setError('O intervalo mínimo entre cobranças gentis deve ficar entre 1 e 90 dias.')
      return
    }

    const valorAnterior =
      psicologo.valor_sessao_padrao !== null && psicologo.valor_sessao_padrao !== undefined
        ? Number(psicologo.valor_sessao_padrao)
        : null

    setSaving(true)
    try {
      const { error: updateErr } = await neon
        .from('psicologos')
        .update({
          nome: nome.trim(),
          crp: crp.trim() || null,
          abordagem: abordagem || null,
          telefone: telefone.trim() || null,
          clinica_nome: clinicaNome.trim() || null,
          cidade_uf: cidadeUf.trim() || null,
          valor_sessao_padrao: valorParaSalvar,
          duracao_sessao_padrao: parsedDuracao,
          modalidade_sessao_padrao: modalidadePadrao,
          bio_assinatura: bioAssinatura.trim() || null,
          logo_url: logoUrl,
          logo_formato: logoFormato,
          cor_principal: corPrincipal,
          tema,
          foto_url: fotoUrl,
          tamanho_fonte: tamanhoFonte,
          tela_inicial: telaInicial,
          assinatura_url: assinaturaUrl,
          chave_pix: chavePix.trim() || null,
          chave_pix_tipo: chavePix.trim() ? chavePixTipo : null,
          mensagem_whatsapp_padrao: mensagemWhatsappPadrao.trim() || null,
          dias_atendimento: diasAtendimento,
          horario_atendimento_inicio: normInicio,
          horario_atendimento_fim: normFim,
          agendamento_online_ativo: agendamentoOnlineAtivo,
          agendamento_slug: slugParaSalvar,
          lembrete_email_ativo: lembreteEmailAtivo,
          cobranca_gentil_ativo: cobrancaGentilAtivo,
          cobranca_gentil_email_ativo: cobrancaGentilAtivo && cobrancaGentilEmailAtivo,
          cobranca_gentil_dias_apos_sessao: parsedDiasCobranca,
          cobranca_gentil_intervalo_dias: parsedIntervaloCobranca,
          mensagem_cobranca_padrao: mensagemCobrancaPadrao.trim() || null,
          mensagem_lista_espera_padrao: mensagemListaEsperaPadrao.trim() || null,
          backup_intervalo_dias: backupIntervaloDias,
        })
        .eq('id', psicologo.id)

      if (updateErr) {
        const msg = updateErr.message || ''
        if (
          msg.includes('idx_psicologos_agendamento_slug_unique') ||
          msg.includes('agendamento_slug') ||
          msg.toLowerCase().includes('duplicate key')
        ) {
          throw new Error(
            'Este endereço de agendamento (/agendar/...) já está em uso por outro profissional. Escolha outro nome (ex.: adicione sobrenome ou cidade).',
          )
        }
        throw new Error(msg)
      }

      if (
        aplicarValorAosPacientes &&
        valorAnterior !== null &&
        valorParaSalvar !== valorAnterior
      ) {
        // Pacientes que estavam usando exatamente o valor padrão anterior passam a herdar o novo padrão
        await neon
          .from('pacientes')
          .update({ valor_sessao: null })
          .eq('psicologo_id', psicologo.id)
          .eq('valor_sessao', valorAnterior)
      }

      setHorarioInicio(normInicio)
      setHorarioFim(normFim)
      if (slugParaSalvar) setAgendamentoSlug(slugParaSalvar)
      await refreshProfile()
      setSuccess(
        'Configurações salvas! Sua personalização visual, padrões do consultório, recibos, PDFs e mensagens já refletem estas escolhas.',
      )
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao salvar configurações.')
    } finally {
      setSaving(false)
    }
  }

  if (isSecretaria) {
    return (
      <div className="space-y-6 max-w-4xl">
        <SegurancaContaSection />
      </div>
    )
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-6 max-w-4xl" noValidate>
      {success && (
        <Alert tone="success" title="Perfil atualizado">
          {success}
        </Alert>
      )}
      {error && (
        <Alert tone="error" title="Não foi possível salvar">
          {error}
        </Alert>
      )}

      {returnedFromCheckout && (
        <Alert tone="info" title="Pagamento enviado ao Asaas">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span>
              Assim que o Asaas confirmar seu pagamento, o acesso pago será estendido
              automaticamente por 30 dias (sem necessidade de enviar comprovante).
            </span>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => void handleVerificarAssinatura()}
              disabled={checkingSub}
              className="bg-white"
            >
              {checkingSub ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <RefreshCw className="h-3.5 w-3.5" />
              )}
              Verificar agora
            </Button>
          </div>
        </Alert>
      )}

      {/* Atalho discreto para rever o tutorial do primeiro acesso quando quiser */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/80 bg-white px-4 py-3 shadow-xs">
        <div className="flex items-center gap-2.5 min-w-0">
          <Compass className="h-4.5 w-4.5 shrink-0 text-blue-700" />
          <p className="text-xs sm:text-sm text-slate-600">
            Quer rever o passo a passo de configuração do seu consultório no GimPsique?
          </p>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => triggerReopenTutorial(false)}
          className="shrink-0"
        >
          <Compass className="h-3.5 w-3.5" />
          Ver o tutorial de novo
        </Button>
      </div>

      {/* 1. SEÇÃO PERFIL */}
      <SettingsAccordionSection
        id="perfil"
        title="Perfil"
        summary="Nome profissional, CRP, abordagem, telefone, cidade e assinatura nos documentos."
        icon={<User className="h-5 w-5" />}
        open={isSectionOpen('perfil')}
        onToggle={() => toggleSection('perfil')}
      >
        <Card className="border-slate-200/90 bg-white">
          <CardHeader data-tour="cfg-perfil" className="border-b border-slate-100 pb-4">
            <CardTitle className="flex items-center gap-2 text-base">
              <Award className="h-4.5 w-4.5 text-blue-700" />
              Dados do Profissional
            </CardTitle>
            <CardDescription>
              Identificação exibida no sistema, no cabeçalho dos PDFs e na assinatura dos documentos
            </CardDescription>
          </CardHeader>

          <CardContent className="pt-6 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <Label htmlFor="cfg-nome">Nome completo *</Label>
            <Input
              id="cfg-nome"
              value={nome}
              onChange={(e) => setNome(e.target.value)}
              required
              disabled={saving}
            />
          </div>

          <div>
            <Label htmlFor="cfg-email">E-mail da conta</Label>
            <Input id="cfg-email" value={psicologo?.email ?? user?.email ?? ''} disabled />
          </div>

          <div>
            <Label htmlFor="cfg-crp">Registro CRP</Label>
            <Input
              id="cfg-crp"
              placeholder="06/123456"
              value={crp}
              onChange={(e) => setCrp(formatCrp(e.target.value))}
              disabled={saving}
            />
          </div>

          <div>
            <Label htmlFor="cfg-abordagem">Abordagem terapêutica</Label>
            <div className="relative">
              <Stethoscope className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <Select
                id="cfg-abordagem"
                value={abordagem}
                onChange={(e) => setAbordagem(e.target.value)}
                className="pl-10"
                disabled={saving}
              >
                {ABORDAGENS_TERAPEUTICAS.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </Select>
            </div>
          </div>

          <div>
            <Label htmlFor="cfg-tel">Telefone / WhatsApp profissional</Label>
            <Input
              id="cfg-tel"
              placeholder="(11) 99999-9999"
              value={telefone}
              onChange={(e) => setTelefone(formatPhoneBr(e.target.value))}
              disabled={saving}
            />
          </div>

          <div>
            <Label htmlFor="cfg-cidade">Cidade / UF (usado na data dos documentos)</Label>
            <Input
              id="cfg-cidade"
              placeholder="Ex.: São Paulo, SP"
              value={cidadeUf}
              onChange={(e) => setCidadeUf(e.target.value)}
              disabled={saving}
            />
          </div>

          <div className="sm:col-span-2">
            <Label htmlFor="cfg-bio">Texto de assinatura / rodapé para documentos PDF</Label>
            <Textarea
              id="cfg-bio"
              rows={2}
              placeholder="Ex.: Especialista em Terapia Cognitivo-Comportamental • Atendimento presencial e online"
              value={bioAssinatura}
              onChange={(e) => setBioAssinatura(e.target.value)}
              disabled={saving}
            />
          </div>
        </CardContent>
      </Card>

      {/* Assinatura digitalizada */}
      <Card className="border-slate-200/90 bg-white">
        <CardContent className="p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                <PenTool className="h-4 w-4 text-blue-700" />
                Assinatura digitalizada para documentos em PDF
              </p>
              <p className="text-xs text-slate-500">
                Envie uma imagem PNG ou JPG da sua assinatura (fundo transparente ou branco). Ela
                aparece acima do seu nome e CRP em recibos, declarações e relatórios.
              </p>
            </div>
            {assinaturaUrl && (
              <button
                type="button"
                disabled={saving || uploadingAssinatura}
                onClick={() => setAssinaturaUrl(null)}
                className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium text-rose-600 hover:bg-rose-50 cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Remover assinatura
              </button>
            )}
          </div>

          {assinaturaError && (
            <Alert tone="error" title="Assinatura não aceita">
              {assinaturaError}
            </Alert>
          )}

          <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
            <div className="gp-paper-preview flex h-24 w-full sm:w-64 items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white p-3">
              {assinaturaUrl ? (
                <img
                  src={assinaturaUrl}
                  alt="Assinatura digitalizada"
                  className="max-h-16 max-w-full object-contain"
                />
              ) : (
                <span className="text-xs text-slate-400">Nenhuma assinatura enviada</span>
              )}
            </div>

            <div className="space-y-2">
              <input
                ref={signatureInputRef}
                type="file"
                accept=".png,.jpg,.jpeg,image/png,image/jpeg"
                className="hidden"
                onChange={(e) => void handleUploadAssinatura(e.target.files?.[0])}
              />
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={saving || uploadingAssinatura}
                onClick={() => signatureInputRef.current?.click()}
              >
                {uploadingAssinatura ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    Processando...
                  </>
                ) : (
                  <>
                    <Upload className="h-3.5 w-3.5" />
                    {assinaturaUrl ? 'Trocar assinatura' : 'Enviar assinatura (PNG/JPG)'}
                  </>
                )}
              </Button>
              <p className="text-[11px] text-slate-500">
                Até 2 MB. Dica: assine em papel branco com caneta escura ou use PNG sem fundo.
              </p>
            </div>
          </div>
        </CardContent>
      </Card>
      </SettingsAccordionSection>

      {/* 1B. SEÇÃO PÁGINA PÚBLICA DO PSICÓLOGO (OPT-IN) */}
      {psicologo && !isSecretaryProfile(psicologo) && (
        <SettingsAccordionSection
          id="pagina-publica"
          title="Página Pública do Psicólogo"
          summary={
            psicologo.pagina_publica_bloqueada_admin
              ? 'Página pública suspensa pela administração.'
              : psicologo.pagina_publica_ativa && psicologo.pagina_publica_slug
                ? `No ar em gimpsique.com.br/${psicologo.pagina_publica_slug} (foto, nome, CRP, apresentação e botão de agendar).`
                : 'Opcional: crie sua página pública em gimpsique.com.br/seu-nome com foto, CRP, apresentação e botão de agendar.'
          }
          icon={<Globe className="h-5 w-5" />}
          badge={
            psicologo.pagina_publica_bloqueada_admin ? (
              <Badge tone="rose">Suspensa</Badge>
            ) : psicologo.pagina_publica_ativa ? (
              <Badge tone="emerald">No ar</Badge>
            ) : undefined
          }
          open={isSectionOpen('pagina-publica')}
          onToggle={() => toggleSection('pagina-publica')}
        >
          <PaginaPublicaSection
            psicologo={psicologo}
            nomeAtual={nome}
            crpAtual={crp}
            abordagemAtual={abordagem}
            cidadeUfAtual={cidadeUf}
            agendamentoAtivoAtual={agendamentoOnlineAtivo}
            agendamentoSlugAtual={agendamentoSlug}
            onUpdated={refreshProfile}
          />
        </SettingsAccordionSection>
      )}

      {/* 2. SEÇÃO CONSULTÓRIO / ENDEREÇOS */}
      <SettingsAccordionSection
        id="consultorio"
        title="Consultório / Endereços"
        summary="Endereços presenciais do consultório (com principal), logo, cores, tema e aparência."
        icon={<Building2 className="h-5 w-5" />}
        open={isSectionOpen('consultorio')}
        onToggle={() => toggleSection('consultorio')}
      >
        <ConsultorioEnderecosSection />

        {/* Personalização visual e conforto (Partes 1 e 3) */}
        <PersonalizacaoSection
          value={{
            logoUrl,
            logoFormato,
            corPrincipal,
            clinicaNome,
            tema,
            fotoUrl,
            tamanhoFonte,
            telaInicial,
          }}
          profissionalNome={nome || psicologo?.nome || ''}
          profissionalCrp={crp}
          assinaturaUrl={assinaturaUrl}
          chavePix={chavePix}
          chavePixTipo={chavePixTipo}
          disabled={saving}
          resetting={resettingPersonalizacao}
          onChange={handlePersonalizacaoChange}
          onResetToDefault={handleResetPersonalizacao}
        />
      </SettingsAccordionSection>

      {/* 3. SEÇÃO AGENDA */}
      <SettingsAccordionSection
        id="agenda"
        title="Agenda"
        summary="Valor e duração padrão da sessão, dias e horários de atendimento e agendamento online."
        icon={<Calendar className="h-5 w-5" />}
        open={isSectionOpen('agenda')}
        onToggle={() => toggleSection('agenda')}
      >
        <Card className="border-slate-200/90 bg-white">
          <CardContent className="p-5 sm:p-6 space-y-6">
          {/* Padrões da sessão */}
          <div className="space-y-3">
            <p className="text-sm font-bold text-slate-900">Padrões da sessão</p>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div>
                <Label htmlFor="cfg-valor">Valor padrão da sessão (R$)</Label>
                <Input
                  id="cfg-valor"
                  type="text"
                  inputMode="decimal"
                  placeholder="Ex.: 150,00 ou 1.234,56"
                  value={valorPadrao}
                  onChange={(e) => setValorPadrao(e.target.value)}
                  onBlur={() => {
                    const check = validateMonetaryValue(valorPadrao, MAX_SESSION_VALUE)
                    if (!check.error && check.value !== null) {
                      setValorPadrao(formatMonetaryInputBr(check.value))
                    }
                  }}
                  disabled={saving}
                />
                <p className="mt-1 text-[11px] text-slate-500">
                  Pré-preenchido ao criar sessão ou paciente (sempre editável).
                </p>
              </div>

              <div>
                <Label htmlFor="cfg-duracao">Duração padrão (minutos)</Label>
                <Input
                  id="cfg-duracao"
                  type="number"
                  min="15"
                  max="240"
                  step="5"
                  value={duracaoPadrao}
                  onChange={(e) => setDuracaoPadrao(e.target.value)}
                  disabled={saving}
                />
              </div>

              <div>
                <Label htmlFor="cfg-modalidade">Modalidade padrão</Label>
                <Select
                  id="cfg-modalidade"
                  value={modalidadePadrao}
                  onChange={(e) => setModalidadePadrao(e.target.value as ModalidadeSessao)}
                  disabled={saving}
                >
                  <option value="online">Online (Teleconsulta)</option>
                  <option value="presencial">Presencial (Consultório)</option>
                </Select>
              </div>
            </div>

            {psicologo?.valor_sessao_padrao !== null &&
              psicologo?.valor_sessao_padrao !== undefined &&
              valorPadrao.trim() !==
                formatMonetaryInputBr(Number(psicologo.valor_sessao_padrao)) && (
                <label className="flex items-start gap-2.5 rounded-xl border border-blue-100 bg-blue-50/50 px-3.5 py-2.5 text-xs text-blue-950 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={aplicarValorAosPacientes}
                    onChange={(e) => setAplicarValorAosPacientes(e.target.checked)}
                    disabled={saving}
                    className="mt-0.5 h-4 w-4 rounded border-blue-300 text-blue-700 focus:ring-blue-600"
                  />
                  <span>
                    Aplicar o novo valor padrão também aos pacientes que ainda estavam com o padrão
                    anterior (R${' '}
                    {Number(psicologo.valor_sessao_padrao).toFixed(2).replace('.', ',')}). Pacientes
                    com valor diferenciado não são alterados.
                  </span>
                </label>
              )}
          </div>

          {/* Dias e horários de atendimento */}
          <div className="border-t border-slate-100 pt-5 space-y-3">
            <div>
              <p className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                <Clock className="h-4 w-4 text-blue-700" />
                Dias e horários de atendimento
              </p>
              <p className="text-xs text-slate-500">
                A agenda destaca quando uma sessão cai fora desta faixa, e o agendamento online
                oferecerá apenas horários dentro dela.
              </p>
            </div>

            <div className="flex flex-wrap gap-2">
              {DIAS_SEMANA_OPTIONS.map((item) => {
                const active = diasAtendimento.includes(item.day)
                return (
                  <button
                    key={item.day}
                    type="button"
                    disabled={saving}
                    onClick={() => toggleDiaAtendimento(item.day)}
                    className={cn(
                      'rounded-xl border px-3.5 py-2 text-xs font-semibold transition-all cursor-pointer',
                      active
                        ? 'border-blue-600 bg-blue-700 text-white shadow-xs'
                        : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50',
                    )}
                  >
                    {item.label}
                  </button>
                )
              })}
            </div>

            <div className="grid grid-cols-2 gap-4 max-w-sm">
              <div>
                <Label htmlFor="cfg-hora-inicio">Início do expediente</Label>
                <Input
                  id="cfg-hora-inicio"
                  placeholder="08:00"
                  value={horarioInicio}
                  onChange={(e) => setHorarioInicio(formatTimeBrInput(e.target.value))}
                  disabled={saving}
                />
              </div>
              <div>
                <Label htmlFor="cfg-hora-fim">Fim do expediente</Label>
                <Input
                  id="cfg-hora-fim"
                  placeholder="19:00"
                  value={horarioFim}
                  onChange={(e) => setHorarioFim(formatTimeBrInput(e.target.value))}
                  disabled={saving}
                />
              </div>
            </div>
          </div>

          {/* Página Pública de Agendamento Online */}
          {(() => {
            const normalizedPreviewSlug = slugifyBookingAddress(agendamentoSlug)
            const origin =
              typeof window !== 'undefined' && window.location?.origin
                ? window.location.origin
                : 'https://www.gimpsique.com.br'
            const publicBookingUrl = normalizedPreviewSlug
              ? `${origin}/agendar/${normalizedPreviewSlug}`
              : ''
            const isSavedAndActive =
              Boolean(psicologo?.agendamento_online_ativo) &&
              Boolean(psicologo?.agendamento_slug) &&
              psicologo?.agendamento_slug === normalizedPreviewSlug

            return (
              <div data-tour="cfg-agenda-online" className="border-t border-slate-100 pt-5 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                      <CalendarCheck2 className="h-4 w-4 text-blue-700" />
                      Página pública de agendamento online
                    </p>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Compartilhe seu link no Instagram ou WhatsApp para que pacientes escolham um
                      horário livre sozinhos. Os horários seguem seus dias, expediente e duração
                      padrão acima, descontando automaticamente as sessões da sua agenda.
                    </p>
                  </div>
                  <Badge tone={agendamentoOnlineAtivo ? 'emerald' : 'slate'}>
                    {agendamentoOnlineAtivo ? 'Ativada' : 'Desativada'}
                  </Badge>
                </div>

                <label className="flex items-start gap-3 rounded-2xl border border-blue-100 bg-blue-50/40 p-4 cursor-pointer">
                  <input
                    id="cfg-agendamento-ativo"
                    type="checkbox"
                    checked={agendamentoOnlineAtivo}
                    onChange={(e) => {
                      const checked = e.target.checked
                      setAgendamentoOnlineAtivo(checked)
                      if (checked && !agendamentoSlug.trim()) {
                        setAgendamentoSlug(slugifyBookingAddress(clinicaNome || nome))
                      }
                    }}
                    disabled={saving}
                    className="mt-0.5 h-4 w-4 rounded border-blue-300 text-blue-700 focus:ring-blue-600"
                  />
                  <div>
                    <span className="block text-sm font-semibold text-slate-900">
                      Ativar página pública de agendamento online
                    </span>
                    <span className="block text-xs text-slate-600 mt-0.5">
                      Quando ativada, qualquer pessoa com o link vê apenas os horários livres (nunca
                      nomes de pacientes ou motivos) e solicita um horário que chega para você
                      confirmar no Dashboard.
                    </span>
                  </div>
                </label>

                {agendamentoOnlineAtivo &&
                  (diasAtendimento.length === 0 || !horarioInicio || !horarioFim) && (
                    <Alert
                      tone="warning"
                      title="Defina seus dias e horários para o link funcionar"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span>
                          A página de agendamento online precisa de pelo menos 1 dia e um horário de
                          início e fim para mostrar horários livres aos pacientes.
                        </span>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            document
                              .getElementById('config-sec-agenda')
                              ?.scrollIntoView({ behavior: 'smooth', block: 'start' })
                          }}
                          className="bg-white"
                        >
                          Ajustar horários acima
                        </Button>
                      </div>
                    </Alert>
                  )}

                <div className="space-y-2">
                  <Label htmlFor="cfg-agendamento-slug">Seu endereço exclusivo</Label>
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                    <div className="flex flex-1 items-center rounded-xl border border-slate-200 bg-white overflow-hidden focus-within:border-blue-500 focus-within:ring-2 focus-within:ring-blue-100">
                      <span className="bg-slate-50 border-r border-slate-200 px-3 py-2.5 text-xs font-medium text-slate-500 whitespace-nowrap select-none">
                        /agendar/
                      </span>
                      <input
                        id="cfg-agendamento-slug"
                        type="text"
                        placeholder="seu-nome-ou-clinica"
                        value={agendamentoSlug}
                        onChange={(e) => {
                          setCopiedBookingLink(false)
                          setAgendamentoSlug(
                            e.target.value
                              .normalize('NFD')
                              .replace(/[\u0300-\u036f]/g, '')
                              .toLowerCase()
                              .replace(/[^a-z0-9-]+/g, '-')
                              .replace(/-{2,}/g, '-')
                              .slice(0, 60),
                          )
                        }}
                        disabled={saving}
                        className="w-full bg-transparent px-3 py-2 text-sm text-slate-900 outline-none placeholder:text-slate-400"
                      />
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={!publicBookingUrl}
                        onClick={() => {
                          if (!publicBookingUrl) return
                          void navigator.clipboard.writeText(publicBookingUrl).then(() => {
                            setCopiedBookingLink(true)
                            window.setTimeout(() => setCopiedBookingLink(false), 2500)
                          })
                        }}
                      >
                        {copiedBookingLink ? (
                          <>
                            <Check className="h-3.5 w-3.5 text-emerald-600" />
                            Link copiado!
                          </>
                        ) : (
                          <>
                            <Copy className="h-3.5 w-3.5" />
                            Copiar link
                          </>
                        )}
                      </Button>

                      {isSavedAndActive && publicBookingUrl && (
                        <a
                          href={publicBookingUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50/70 px-3 py-2 text-xs font-semibold text-blue-800 hover:bg-blue-100 transition-colors"
                        >
                          <ExternalLink className="h-3.5 w-3.5" />
                          Abrir página
                        </a>
                      )}
                    </div>
                  </div>

                  {publicBookingUrl && (
                    <p className="text-xs text-slate-600 break-all">
                      Link para compartilhar:{' '}
                      <span className="font-mono font-semibold text-blue-800">
                        {publicBookingUrl}
                      </span>
                      {!isSavedAndActive && agendamentoOnlineAtivo && (
                        <span className="ml-1.5 text-amber-700 font-medium">
                          (clique em &ldquo;Salvar alterações&rdquo; abaixo para ativar)
                        </span>
                      )}
                    </p>
                  )}
                </div>
              </div>
            )
          })()}
          </CardContent>
        </Card>
      </SettingsAccordionSection>

      {/* 4. SEÇÃO FINANCEIRO / PIX */}
      <SettingsAccordionSection
        id="financeiro"
        title="Financeiro / Pix"
        summary="Chave Pix para comprovantes e cobranças, além das regras da cobrança gentil."
        icon={<KeyRound className="h-5 w-5" />}
        open={isSectionOpen('financeiro')}
        onToggle={() => toggleSection('financeiro')}
      >
        <Card className="border-slate-200/90 bg-white">
          <CardContent className="p-5 sm:p-6 space-y-6">
          {/* Chave Pix do psicólogo */}
          <div className="space-y-3">
            <div>
              <p className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                <KeyRound className="h-4 w-4 text-blue-700" />
                Chave Pix do psicólogo (para recibos e cobranças)
              </p>
              <p className="text-xs text-slate-500">
                Exibida no recibo/comprovante e na mensagem de cobrança enviada ao paciente. A chave
                é apenas exibida: o GimPsique nunca movimenta dinheiro nem pede senha de banco.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div>
                <Label htmlFor="cfg-pix-tipo">Tipo da chave</Label>
                <Select
                  id="cfg-pix-tipo"
                  value={chavePixTipo}
                  onChange={(e) => setChavePixTipo(e.target.value as ChavePixTipo)}
                  disabled={saving}
                >
                  {CHAVE_PIX_TIPO_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </Select>
              </div>

              <div className="sm:col-span-2">
                <Label htmlFor="cfg-pix-chave">Sua chave Pix (opcional)</Label>
                <Input
                  id="cfg-pix-chave"
                  placeholder="Ex.: chave aleatória, e-mail, telefone ou CPF"
                  value={chavePix}
                  onChange={(e) => setChavePix(e.target.value)}
                  disabled={saving}
                />
              </div>
            </div>
          </div>

          {/* Cobrança gentil automática e assistida */}
          <div className="border-t border-slate-100 pt-5 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <p className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                  <CreditCard className="h-4 w-4 text-blue-700" />
                  Cobrança gentil de sessões pendentes
                </p>
                <p className="text-xs text-slate-500 mt-0.5">
                  Prepara mensagens educadas com o valor e a sua chave Pix acima quando uma sessão
                  realizada ficar em aberto. Nunca cobra sessões canceladas, faltas não cobradas,
                  isentas ou já pagas.
                </p>
              </div>
              <Badge tone={cobrancaGentilAtivo ? 'emerald' : 'slate'}>
                {cobrancaGentilAtivo ? 'Ativada' : 'Desativada'}
              </Badge>
            </div>

            <div className="space-y-2.5">
              <label className="flex items-start gap-3 rounded-2xl border border-blue-100 bg-blue-50/40 p-4 cursor-pointer">
                <input
                  id="cfg-cobranca-gentil-ativo"
                  type="checkbox"
                  checked={cobrancaGentilAtivo}
                  onChange={(e) => setCobrancaGentilAtivo(e.target.checked)}
                  disabled={saving}
                  className="mt-0.5 h-4 w-4 rounded border-blue-300 text-blue-700 focus:ring-blue-600"
                />
                <div>
                  <span className="block text-sm font-semibold text-slate-900">
                    Modo manual assistido no WhatsApp (Dashboard e Financeiro)
                  </span>
                  <span className="block text-xs text-slate-600 mt-0.5">
                    Mostra a lista &ldquo;Pagamentos pendentes para cobrar&rdquo; com o texto pronto
                    e o botão &ldquo;Cobrar no WhatsApp&rdquo;. Nada é enviado pelo WhatsApp sem
                    você conferir e apertar enviar.
                  </span>
                </div>
              </label>

              {cobrancaGentilAtivo && (
                <label className="flex items-start gap-3 rounded-2xl border border-slate-200 bg-slate-50/60 p-4 cursor-pointer">
                  <input
                    id="cfg-cobranca-gentil-email"
                    type="checkbox"
                    checked={cobrancaGentilEmailAtivo}
                    onChange={(e) => setCobrancaGentilEmailAtivo(e.target.checked)}
                    disabled={saving}
                    className="mt-0.5 h-4 w-4 rounded border-slate-300 text-blue-700 focus:ring-blue-600"
                  />
                  <div>
                    <span className="block text-sm font-semibold text-slate-900">
                      Também enviar lembrete automático de cobrança por e-mail
                    </span>
                    <span className="block text-xs text-slate-600 mt-0.5">
                      Usa o mesmo serviço de e-mail dos lembretes de sessão. Envia somente para
                      pacientes com e-mail cadastrado e sem restrição na ficha; para imediatamente ao
                      marcar o pagamento como recebido.
                    </span>
                    {emailServiceConfigured === false && (
                      <span className="mt-1 inline-block rounded-lg bg-amber-100/80 px-2 py-0.5 text-[11px] font-semibold text-amber-900">
                        Serviço de e-mail ainda não ativado no ambiente. Use o WhatsApp enquanto
                        isso.
                      </span>
                    )}
                  </div>
                </label>
              )}
            </div>

            {cobrancaGentilAtivo && (
              <>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 max-w-lg">
                  <div>
                    <Label htmlFor="cfg-cobranca-dias">
                      Cobrar após quantos dias da sessão realizada?
                    </Label>
                    <Input
                      id="cfg-cobranca-dias"
                      type="number"
                      min={1}
                      max={90}
                      value={cobrancaDiasApos}
                      onChange={(e) => setCobrancaDiasApos(e.target.value)}
                      disabled={saving}
                    />
                  </div>
                  <div>
                    <Label htmlFor="cfg-cobranca-intervalo">
                      Intervalo mínimo entre cobranças (dias)
                    </Label>
                    <Input
                      id="cfg-cobranca-intervalo"
                      type="number"
                      min={1}
                      max={90}
                      value={cobrancaIntervaloDias}
                      onChange={(e) => setCobrancaIntervaloDias(e.target.value)}
                      disabled={saving}
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <Label htmlFor="cfg-cobranca-msg" className="mb-0">
                      Texto da mensagem gentil de cobrança
                    </Label>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => setMensagemCobrancaPadrao(DEFAULT_GENTLE_BILLING_TEMPLATE)}
                      className="text-xs font-medium text-blue-700 hover:underline cursor-pointer"
                    >
                      Restaurar texto modelo
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[11px] font-medium text-slate-500">Inserir variável:</span>
                    {(['{nome}', '{data}', '{valor}', '{chave_pix}'] as const).map((token) => (
                      <button
                        key={token}
                        type="button"
                        disabled={saving}
                        onClick={() => appendCobrancaPlaceholder(token)}
                        className="rounded-lg border border-blue-200 bg-blue-50 px-2 py-0.5 font-mono text-[11px] font-semibold text-blue-800 hover:bg-blue-100 cursor-pointer"
                      >
                        {token}
                      </button>
                    ))}
                  </div>

                  <Textarea
                    id="cfg-cobranca-msg"
                    rows={3}
                    value={mensagemCobrancaPadrao}
                    onChange={(e) => setMensagemCobrancaPadrao(e.target.value)}
                    disabled={saving}
                  />

                  <div className="rounded-xl border border-blue-200/80 bg-blue-50/40 px-3.5 py-2.5 text-xs text-blue-950">
                    <p className="text-[10px] font-bold uppercase tracking-wide text-blue-700 mb-1">
                      Prévia da mensagem gentil:
                    </p>
                    <p className="leading-relaxed">
                      {formatGentleBillingMessage({
                        template: mensagemCobrancaPadrao,
                        patientName: 'Maria Silva',
                        dataHoraIso: '2026-12-10T14:00:00-03:00',
                        valorPendente: 180,
                        chavePix,
                      })}
                    </p>
                  </div>
                </div>

                {billingNotice && (
                  <Alert
                    tone={billingNotice.tone === 'success' ? 'success' : 'error'}
                    title={billingNotice.tone === 'success' ? 'Cobrança gentil' : 'Atenção'}
                  >
                    {billingNotice.text}
                  </Alert>
                )}

                {psicologo?.cobranca_gentil_email_ativo && (
                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={sendingBillingEmailsNow || saving}
                      onClick={() => void handleEnviarCobrancasEmailAgora()}
                    >
                      {sendingBillingEmailsNow ? (
                        <>
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          Verificando e enviando...
                        </>
                      ) : (
                        <>
                          <Send className="h-3.5 w-3.5" />
                          Enviar cobranças pendentes por e-mail agora
                        </>
                      )}
                    </Button>
                    <span className="text-[11px] text-slate-500">
                      Respeita o intervalo mínimo de {cobrancaIntervaloDias} dias e registra no
                      histórico do paciente.
                    </span>
                  </div>
                )}
              </>
            )}
          </div>
          </CardContent>
        </Card>
      </SettingsAccordionSection>

      {/* 5. SEÇÃO NOTIFICAÇÕES */}
      <SettingsAccordionSection
        id="notificacoes"
        title="Notificações"
        summary="Lembretes por e-mail 24h antes, mensagem padrão de WhatsApp e lista de espera."
        icon={<Bell className="h-5 w-5" />}
        open={isSectionOpen('notificacoes')}
        onToggle={() => toggleSection('notificacoes')}
      >
        <Card className="border-slate-200/90 bg-white">
          <CardContent className="p-5 sm:p-6 space-y-6">
          {/* Lembrete automático de sessão por e-mail (24h antes) */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <p className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                  <Mail className="h-4 w-4 text-blue-700" />
                  Lembrete automático de sessão por e-mail (24h antes)
                </p>
                <p className="text-xs text-slate-500 mt-0.5">
                  Envia um e-mail curto apenas com dia, horário, modalidade e seu nome (sem nenhum
                  dado clínico) para pacientes com e-mail cadastrado.
                </p>
              </div>
              <Badge
                tone={
                  emailServiceConfigured === false
                    ? 'amber'
                    : lembreteEmailAtivo
                      ? 'emerald'
                      : 'slate'
                }
              >
                {emailServiceConfigured === false
                  ? 'Serviço de e-mail não ativado'
                  : lembreteEmailAtivo
                    ? 'Ativado'
                    : 'Desativado'}
              </Badge>
            </div>

            {emailServiceConfigured === false && (
              <Alert tone="warning" title="Serviço de envio de e-mail ainda não ativado">
                O envio automático de lembretes por e-mail depende da ativação do serviço de e-mail
                pelo administrador do sistema. Enquanto não estiver ativado, nenhum e-mail
                automático será disparado. Use o botão{' '}
                <strong>&ldquo;Lembrar no WhatsApp&rdquo;</strong> ou{' '}
                <strong>&ldquo;Copiar link de confirmação&rdquo;</strong> na Agenda normalmente.
              </Alert>
            )}

            <label className="flex items-start gap-3 rounded-2xl border border-blue-100 bg-blue-50/40 p-4 cursor-pointer">
              <input
                id="cfg-lembrete-email-ativo"
                type="checkbox"
                checked={lembreteEmailAtivo}
                onChange={(e) => setLembreteEmailAtivo(e.target.checked)}
                disabled={saving}
                className="mt-0.5 h-4 w-4 rounded border-blue-300 text-blue-700 focus:ring-blue-600"
              />
              <div>
                <span className="block text-sm font-semibold text-slate-900">
                  Ativar envio automático de lembrete por e-mail 24h antes da sessão
                </span>
                <span className="block text-xs text-slate-600 mt-0.5">
                  Não envia para sessões canceladas, faltas ou já realizadas. Se uma sessão for
                  remarcada, o lembrete vale para a nova data. Pacientes sem e-mail são ignorados
                  silenciosamente e você também pode desligar individualmente na ficha do paciente.
                </span>
              </div>
            </label>

            {reminderNotice && (
              <Alert
                tone={reminderNotice.tone === 'success' ? 'success' : 'error'}
                title={reminderNotice.tone === 'success' ? 'Lembretes por e-mail' : 'Atenção'}
              >
                {reminderNotice.text}
              </Alert>
            )}

            {psicologo?.lembrete_email_ativo && (
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={sendingRemindersNow || saving}
                  onClick={() => void handleEnviarLembretesAgora()}
                >
                  {sendingRemindersNow ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      Verificando e enviando...
                    </>
                  ) : (
                    <>
                      <Send className="h-3.5 w-3.5" />
                      Enviar lembretes pendentes (24h) agora
                    </>
                  )}
                </Button>
                <span className="text-[11px] text-slate-500">
                  Cada lembrete fica registrado na sessão para nunca ser enviado duas vezes.
                </span>
              </div>
            )}
          </div>

          {/* Mensagem padrão de WhatsApp */}
          <div className="border-t border-slate-100 pt-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                  <WhatsAppLogo variant="color" className="h-4 w-4" />
                  Mensagem padrão de WhatsApp (botão &ldquo;Lembrar no WhatsApp&rdquo;)
                </p>
                <p className="text-xs text-slate-500">
                  Abre o WhatsApp do paciente com a mensagem pronta para você conferir e enviar. O
                  sistema não envia mensagens automáticas pelo WhatsApp.
                </p>
              </div>
              <button
                type="button"
                disabled={saving}
                onClick={() => setMensagemWhatsappPadrao(DEFAULT_WHATSAPP_TEMPLATE)}
                className="text-xs font-medium text-blue-700 hover:underline cursor-pointer"
              >
                Restaurar texto modelo
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-medium text-slate-500">Inserir variável:</span>
              {(['{nome}', '{data}', '{hora}'] as const).map((token) => (
                <button
                  key={token}
                  type="button"
                  disabled={saving}
                  onClick={() => appendWhatsappPlaceholder(token)}
                  className="rounded-lg border border-blue-200 bg-blue-50 px-2 py-0.5 font-mono text-[11px] font-semibold text-blue-800 hover:bg-blue-100 cursor-pointer"
                >
                  {token}
                </button>
              ))}
            </div>

            <Textarea
              id="cfg-whatsapp-msg"
              rows={3}
              value={mensagemWhatsappPadrao}
              onChange={(e) => setMensagemWhatsappPadrao(e.target.value)}
              disabled={saving}
            />

            <div className="rounded-xl border border-emerald-200/80 bg-emerald-50/50 px-3.5 py-2.5 text-xs text-emerald-950">
              <p className="text-[10px] font-bold uppercase tracking-wide text-emerald-700 mb-1">
                Exemplo de como sairá no WhatsApp:
              </p>
              <p className="leading-relaxed">
                {formatWhatsAppReminderMessage({
                  template: mensagemWhatsappPadrao,
                  patientName: 'Maria Silva',
                  dataHoraIso: '2026-12-15T14:00:00-03:00',
                })}
              </p>
            </div>
          </div>

          {/* Mensagem padrão da Lista de Espera (WhatsApp) */}
          <div className="border-t border-slate-100 pt-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                  <WhatsAppLogo variant="color" className="h-4 w-4" />
                  Mensagem da Lista de Espera (botão &ldquo;Oferecer no WhatsApp&rdquo;)
                </p>
                <p className="text-xs text-slate-500">
                  Usada quando abre um horário cancelado e você decide oferecer a vaga para alguém
                  da lista de espera, sem nenhum dado clínico.
                </p>
              </div>
              <button
                type="button"
                disabled={saving}
                onClick={() => setMensagemListaEsperaPadrao(DEFAULT_WAITLIST_WHATSAPP_TEMPLATE)}
                className="text-xs font-medium text-blue-700 hover:underline cursor-pointer"
              >
                Restaurar texto modelo
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-medium text-slate-500">Inserir variável:</span>
              {(['{nome}', '{dia}', '{hora}'] as const).map((token) => (
                <button
                  key={token}
                  type="button"
                  disabled={saving}
                  onClick={() => appendListaEsperaPlaceholder(token)}
                  className="rounded-lg border border-blue-200 bg-blue-50 px-2 py-0.5 font-mono text-[11px] font-semibold text-blue-800 hover:bg-blue-100 cursor-pointer"
                >
                  {token}
                </button>
              ))}
            </div>

            <Textarea
              id="cfg-waitlist-msg"
              rows={2}
              value={mensagemListaEsperaPadrao}
              onChange={(e) => setMensagemListaEsperaPadrao(e.target.value)}
              disabled={saving}
            />

            <div className="rounded-xl border border-emerald-200/80 bg-emerald-50/50 px-3.5 py-2.5 text-xs text-emerald-950">
              <p className="text-[10px] font-bold uppercase tracking-wide text-emerald-700 mb-1">
                Prévia da mensagem da lista de espera:
              </p>
              <p className="leading-relaxed">
                {formatWaitlistOfferMessage({
                  template: mensagemListaEsperaPadrao,
                  personName: 'Maria Silva',
                  dia: 'quinta-feira (17/12)',
                  hora: '14:00',
                })}
              </p>
            </div>
          </div>
          </CardContent>
        </Card>
      </SettingsAccordionSection>

      {/* 6. SEÇÃO ASSINATURA */}
      <SettingsAccordionSection
        id="assinatura"
        title="Assinatura"
        summary="Status da sua conta, período de teste, renovação segura via Asaas e desconto ativo."
        icon={<CreditCard className="h-5 w-5" />}
        badge={
          subscriptionAccess.state !== 'owner_or_staff' ? (
            <Badge
              tone={
                subscriptionAccess.state === 'active_paid'
                  ? 'emerald'
                  : subscriptionAccess.state === 'active_trial'
                    ? 'blue'
                    : 'amber'
              }
            >
              {subscriptionAccess.state === 'active_paid'
                ? 'Ativa'
                : subscriptionAccess.state === 'active_trial'
                  ? 'Em teste'
                  : 'Tolerância'}
            </Badge>
          ) : undefined
        }
        open={isSectionOpen('assinatura')}
        onToggle={() => toggleSection('assinatura')}
      >
        {subscriptionAccess.state === 'owner_or_staff' ? (
          <Card className="border-slate-200/90 bg-white">
            <CardContent className="p-5 text-sm text-slate-600">
              Esta conta possui acesso administrativo isento de cobrança mensal.
            </CardContent>
          </Card>
        ) : (
          <Card className="border-blue-200/80 bg-white">
            <CardHeader className="border-b border-slate-100 pb-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <CardTitle className="flex items-center gap-2 text-base">
                    <CreditCard className="h-4.5 w-4.5 text-blue-700" />
                    Assinatura GimPsique
                  </CardTitle>
                  <CardDescription>
                    Status da sua conta, renovação mensal segura via Asaas (Pix, cartão ou boleto)
                  </CardDescription>
                </div>
                <Badge
                  tone={
                    subscriptionAccess.state === 'active_paid'
                      ? 'emerald'
                      : subscriptionAccess.state === 'active_trial'
                        ? 'blue'
                        : 'amber'
                  }
                >
                  {subscriptionAccess.state === 'active_paid'
                    ? 'Assinatura ativa'
                    : subscriptionAccess.state === 'active_trial'
                      ? 'Período de teste'
                      : 'Tolerância'}
                </Badge>
              </div>
            </CardHeader>

            <CardContent className="pt-5 space-y-4">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="space-y-1">
                  <p className="font-display text-lg font-bold text-slate-900">
                    {subscriptionAccess.state === 'active_paid' && subscriptionAccess.paidUntil
                      ? `Assinatura ativa até ${formatShortDatePtBr(subscriptionAccess.paidUntil)}`
                      : subscriptionAccess.state === 'active_paid'
                        ? 'Assinatura ativa (conta isenta)'
                        : subscriptionAccess.state === 'active_trial' &&
                            subscriptionAccess.trialEndsAt
                          ? `Teste grátis até ${formatShortDatePtBr(subscriptionAccess.trialEndsAt)}`
                          : subscriptionAccess.graceUntil
                            ? `Período vencido, tolerância até ${formatShortDatePtBr(
                                subscriptionAccess.graceUntil,
                              )}`
                            : 'Período de teste grátis'}
                  </p>
                  <p className="text-xs text-slate-600">
                    {clinicState?.papel_atual === 'conta_principal' &&
                    clinicState.clinica?.modo_cobranca === 'centralizada' &&
                    clinicState.resumo_cobranca ? (
                      <>
                        Clínica <strong>{clinicState.clinica.nome}</strong> •{' '}
                        <strong>
                          {clinicState.resumo_cobranca.acessos_pagantes ?? 1} acesso(s) ativo(s)
                        </strong>
                        {clinicState.resumo_cobranca.tem_secretaria_gratis
                          ? ' + 1 secretária grátis'
                          : ''}{' '}
                        • Valor mensal total:{' '}
                        <strong className="text-blue-900">
                          {formatCurrency(clinicState.resumo_cobranca.valor_mensal_final ?? 49)}/mês
                        </strong>
                        {clinicState.resumo_cobranca.desconto_clinica_ativo && (
                          <span className="ml-1 font-semibold text-emerald-700">
                            (desconto aplicado: {clinicState.resumo_cobranca.desconto_clinica_motivo})
                          </span>
                        )}
                      </>
                    ) : clinicState?.papel_atual === 'psicologo_afiliado' &&
                      clinicState.clinica?.modo_cobranca === 'centralizada' ? (
                      <>
                        Sua assinatura está coberta pela cobrança centralizada da clínica{' '}
                        <strong>{clinicState.clinica.nome}</strong> (paga pela conta principal).
                      </>
                    ) : clinicState?.meu_membro?.pricing?.descontoAplicado ? (
                      <>
                        Valor padrão {formatCurrency(clinicState.meu_membro.pricing.valorBase)}/mês •{' '}
                        <strong className="text-emerald-700">
                          Valor final com desconto:{' '}
                          {formatCurrency(clinicState.meu_membro.pricing.valorFinal)}/mês
                        </strong>{' '}
                        ({clinicState.meu_membro.pricing.descontoMotivo}
                        {clinicState.meu_membro.pricing.descontoFim
                          ? ` até ${formatShortDatePtBr(clinicState.meu_membro.pricing.descontoFim)}`
                          : ''}
                        )
                      </>
                    ) : clinicState?.meu_preco?.descontoAplicado ? (
                      <>
                        Valor padrão {formatCurrency(clinicState.meu_preco.valorBase)}/mês •{' '}
                        <strong className="text-emerald-700">
                          Valor final com desconto:{' '}
                          {formatCurrency(clinicState.meu_preco.valorFinal)}/mês
                        </strong>{' '}
                        ({clinicState.meu_preco.descontoMotivo}
                        {clinicState.meu_preco.descontoFim
                          ? ` até ${formatShortDatePtBr(clinicState.meu_preco.descontoFim)}`
                          : ''}
                        )
                      </>
                    ) : subscriptionAccess.discountPercent > 0 ? (
                      <>
                        Valor normal {formatCurrency(subscriptionAccess.basePrice)}/mês •{' '}
                        <strong className="text-emerald-700">
                          Próxima fatura com {subscriptionAccess.discountPercent}% de desconto:{' '}
                          {formatCurrency(subscriptionAccess.finalPrice)}
                        </strong>
                      </>
                    ) : (
                      <>
                        Plano mensal:{' '}
                        <strong>{formatCurrency(subscriptionAccess.basePrice)}/mês por acesso</strong> •
                        Pagamento hospedado no Asaas (o GimPsique nunca guarda dados de cartão).
                      </>
                    )}
                  </p>
                </div>

                {!(
                  clinicState?.papel_atual === 'psicologo_afiliado' &&
                  clinicState.clinica?.modo_cobranca === 'centralizada'
                ) && (
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <Button
                    type="button"
                    onClick={() => void handleIniciarAssinatura()}
                    disabled={startingCheckout}
                  >
                    {startingCheckout ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Abrindo Asaas...
                      </>
                    ) : (
                      <>
                        <CreditCard className="h-4 w-4" />
                        {subscriptionAccess.state === 'active_paid'
                          ? 'Renovar / Estender (+30 dias)'
                          : 'Assinar agora'}
                      </>
                    )}
                  </Button>
                </div>
                )}
              </div>

              {subscriptionAccess.discountPercent > 0 && (
                <div className="flex items-start gap-2.5 rounded-2xl border border-emerald-200 bg-emerald-50/70 px-4 py-3 text-xs text-emerald-950">
                  <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
                  <span>
                    <strong>Desconto ativo na sua próxima fatura:</strong>{' '}
                    {subscriptionAccess.discountPercent}% OFF aplicado automaticamente no checkout do
                    Asaas ({formatCurrency(subscriptionAccess.finalPrice)} nesta cobrança). Após o
                    pagamento, as mensalidades seguintes voltam ao preço cheio de{' '}
                    {formatCurrency(subscriptionAccess.basePrice)}/mês.
                  </span>
                </div>
              )}
            </CardContent>
          </Card>
        )}
      </SettingsAccordionSection>

      {/* 7. SEÇÃO SEGURANÇA */}
      <SettingsAccordionSection
        id="seguranca"
        title="Segurança"
        summary="Tranca por inatividade, verificação em duas etapas, senha, backup no seu ritmo e Termos de Uso."
        icon={<ShieldCheck className="h-5 w-5" />}
        badge={
          twoFactorStatus?.senhaFracaOuAntiga ? (
            <Badge tone="amber">Revisar senha</Badge>
          ) : backupSchedule.isOverdue ? (
            <Badge tone="amber">Backup pendente</Badge>
          ) : psicologo &&
            psicologo.email_confirmado === false &&
            psicologo.role !== 'super_admin' ? (
            <Badge tone="amber">E-mail pendente</Badge>
          ) : undefined
        }
        open={isSectionOpen('seguranca')}
        onToggle={() => toggleSection('seguranca')}
      >
        {psicologo &&
          psicologo.email_confirmado === false &&
          psicologo.role !== 'super_admin' && (
            <Card className="border-amber-200 bg-amber-50/50">
              <CardContent className="p-4 sm:p-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-start gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-800">
                    <Mail className="h-5 w-5" />
                  </div>
                  <div className="space-y-0.5">
                    <p className="text-sm font-bold text-slate-900">
                      Seu e-mail está pendente de confirmação
                    </p>
                    <p className="text-xs text-slate-600 leading-relaxed">
                      Você pode continuar usando o GimPsique normalmente. Quando quiser, confirme o
                      endereço <strong>{psicologo.email}</strong> com um código de 6 dígitos.
                    </p>
                  </div>
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => void handleConfirmarEmailAgora()}
                  disabled={sendingConfirmCode}
                  className="shrink-0 bg-white"
                >
                  {sendingConfirmCode ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      Enviando código...
                    </>
                  ) : (
                    <>
                      <Send className="h-3.5 w-3.5" />
                      Confirmar e-mail agora
                    </>
                  )}
                </Button>
              </CardContent>
            </Card>
          )}

        {/* Tranca por inatividade, Verificação em duas etapas (2FA) e Senha */}
        <SegurancaContaSection />

        {/* Meus dados — Exportação, Backup no seu ritmo e Documentos Legais */}
        <Card className="border-slate-200/90 bg-white">
          <CardHeader className="border-b border-slate-100 pb-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <CardTitle className="flex items-center gap-2 text-base">
                <Database className="h-4.5 w-4.5 text-blue-700" />
                Meus dados: Backup no seu ritmo e Exportação
              </CardTitle>
              <Badge tone={backupSchedule.isOverdue ? 'amber' : 'emerald'}>
                {backupSchedule.isOverdue
                  ? 'Backup atrasado'
                  : getBackupIntervalLabel(backupIntervaloDias)}
              </Badge>
            </div>
            <CardDescription>
              Escolha de quanto em quanto tempo quer fazer backup dos seus dados, baixe o arquivo
              completo quando precisar ou receba por e-mail na frequência escolhida
            </CardDescription>
          </CardHeader>
          <CardContent className="pt-6 space-y-5">
          {backupNotice && (
            <Alert
              tone={backupNotice.tone === 'success' ? 'success' : 'error'}
              title={backupNotice.tone === 'success' ? 'Tudo certo' : 'Atenção'}
            >
              {backupNotice.text}
            </Alert>
          )}

          {/* 0. Frequência, Último/Próximo backup e botão Fazer backup agora */}
          <div className="rounded-2xl border border-blue-200/90 bg-blue-50/45 p-4 sm:p-5 space-y-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
              <div className="sm:max-w-xs w-full">
                <Label htmlFor="cfg-backup-intervalo">Frequência do backup</Label>
                <Select
                  id="cfg-backup-intervalo"
                  value={String(backupIntervaloDias)}
                  onChange={(e) => void handleAlterarIntervaloBackup(Number(e.target.value))}
                  disabled={savingBackupIntervalo}
                  className="bg-white"
                >
                  {BACKUP_INTERVALO_OPTIONS.map((opt) => (
                    <option key={opt.value} value={String(opt.value)}>
                      {opt.label}
                    </option>
                  ))}
                </Select>
              </div>

              <Button
                type="button"
                onClick={() => void handleExportarTudoExcel()}
                disabled={exportingFullXlsx}
                className="shrink-0"
              >
                {exportingFullXlsx ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Gerando backup...
                  </>
                ) : (
                  <>
                    <Download className="h-4 w-4" />
                    Fazer backup agora
                  </>
                )}
              </Button>
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <div className="rounded-xl border border-slate-200/80 bg-white px-3.5 py-2.5">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  Último backup
                </p>
                <p className="mt-0.5 text-sm font-semibold text-slate-900">
                  {backupSchedule.ultimoBackupIso
                    ? `${formatShortDatePtBr(backupSchedule.ultimoBackupIso)} às ${formatTimePtBr(backupSchedule.ultimoBackupIso)}`
                    : 'Nenhum backup realizado ainda'}
                </p>
              </div>

              <div className="rounded-xl border border-slate-200/80 bg-white px-3.5 py-2.5">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  Próximo backup
                </p>
                <p className="mt-0.5 text-sm font-semibold text-slate-900 flex flex-wrap items-center gap-2">
                  {backupIntervaloDias === 0 ? (
                    'Somente manual (quando você clicar)'
                  ) : backupSchedule.proximoBackupIso ? (
                    <>
                      <span>{formatShortDatePtBr(backupSchedule.proximoBackupIso)}</span>
                      {backupSchedule.isOverdue && <Badge tone="amber">Atrasado</Badge>}
                    </>
                  ) : (
                    'Hoje'
                  )}
                </p>
              </div>
            </div>

            {backupSchedule.isOverdue && (
              <p className="text-xs text-amber-900 bg-amber-50 border border-amber-200 rounded-xl px-3.5 py-2.5">
                Seu backup passou do prazo escolhido ({getBackupIntervalLabel(backupIntervaloDias).toLowerCase()}).
                Clique em <strong>Fazer backup agora</strong> para baixar uma cópia completa dos
                seus dados. Você pode continuar usando o sistema normalmente.
              </p>
            )}
          </div>

          {/* 1. Exportar pacientes (Excel) */}
          <div className="flex flex-col gap-4 rounded-2xl border border-slate-200/80 bg-slate-50/70 p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-1">
              <p className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <FileSpreadsheet className="h-4 w-4 text-emerald-700 shrink-0" />
                Exportar pacientes (Excel)
              </p>
              <p className="text-xs text-slate-600 leading-relaxed">
                Gera um arquivo <strong>.xlsx</strong> com todos os seus pacientes e dados de
                cadastro usando os mesmos cabeçalhos aceitos pela importação do GimPsique.
              </p>
            </div>
            <Button
              type="button"
              variant="outline"
              onClick={() => void handleExportarPacientesExcel()}
              disabled={exportingPacientesXlsx}
              className="shrink-0 bg-white"
            >
              {exportingPacientesXlsx ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Gerando Excel...
                </>
              ) : (
                <>
                  <FileSpreadsheet className="h-4 w-4" />
                  Exportar pacientes (Excel)
                </>
              )}
            </Button>
          </div>

          {/* 2. Exportar tudo (backup completo em Excel por período) */}
          <div className="rounded-2xl border border-blue-100 bg-blue-50/40 p-4 space-y-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
              <div className="space-y-1">
                <p className="text-sm font-bold text-blue-950 flex items-center gap-2">
                  <Download className="h-4 w-4 text-blue-700 shrink-0" />
                  Exportar tudo (backup completo)
                </p>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Gera um arquivo Excel (.xlsx) completo com abas separadas para{' '}
                  <strong>Pacientes</strong>, <strong>Sessões e Prontuário</strong> e{' '}
                  <strong>Financeiro</strong> do período selecionado.
                </p>
              </div>
              <Button
                type="button"
                onClick={() => void handleExportarTudoExcel()}
                disabled={exportingFullXlsx}
                className="shrink-0"
              >
                {exportingFullXlsx ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Gerando backup...
                  </>
                ) : (
                  <>
                    <Download className="h-4 w-4" />
                    Exportar tudo (backup completo)
                  </>
                )}
              </Button>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 pt-1">
              <div>
                <Label htmlFor="cfg-backup-period" className="text-xs">
                  <Calendar className="inline h-3.5 w-3.5 mr-1 text-blue-700" />
                  Período das sessões e financeiro
                </Label>
                <Select
                  id="cfg-backup-period"
                  value={backupPeriod}
                  onChange={(e) => setBackupPeriod(e.target.value as BackupPeriodPreset)}
                  disabled={exportingFullXlsx}
                  className="bg-white"
                >
                  <option value="todo">Todo o histórico</option>
                  <option value="mes_atual">Mês atual</option>
                  <option value="mes_anterior">Mês anterior</option>
                  <option value="30d">Últimos 30 dias</option>
                  <option value="90d">Últimos 90 dias</option>
                  <option value="ano_atual">Este ano</option>
                  <option value="personalizado">Período personalizado</option>
                </Select>
              </div>

              {backupPeriod === 'personalizado' && (
                <>
                  <div>
                    <Label htmlFor="cfg-backup-start" className="text-xs">
                      Data inicial
                    </Label>
                    <Input
                      id="cfg-backup-start"
                      placeholder="dd/mm/aaaa"
                      value={customStartBr}
                      onChange={(e) => setCustomStartBr(formatDateBrInput(e.target.value))}
                      disabled={exportingFullXlsx}
                      className="bg-white"
                    />
                  </div>
                  <div>
                    <Label htmlFor="cfg-backup-end" className="text-xs">
                      Data final
                    </Label>
                    <Input
                      id="cfg-backup-end"
                      placeholder="dd/mm/aaaa"
                      value={customEndBr}
                      onChange={(e) => setCustomEndBr(formatDateBrInput(e.target.value))}
                      disabled={exportingFullXlsx}
                      className="bg-white"
                    />
                  </div>
                </>
              )}
            </div>
          </div>

          {/* 3. Backup automático por e-mail (no intervalo escolhido) */}
          <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-sm font-bold text-slate-900 flex items-center gap-2">
                    <Mail className="h-4 w-4 text-blue-700 shrink-0" />
                    Backup automático por e-mail ({getBackupIntervalLabel(backupIntervaloDias).toLowerCase()})
                  </p>
                  <Badge tone={backupEmailAtivo && backupIntervaloDias > 0 ? 'emerald' : 'slate'}>
                    {backupIntervaloDias === 0
                      ? 'Só manual'
                      : backupEmailAtivo
                        ? 'Ativo'
                        : 'Desativado'}
                  </Badge>
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">
                  {backupIntervaloDias === 0
                    ? 'Com a frequência em "Só manual", o envio automático fica pausado, mas você ainda pode clicar em "Enviar backup agora" quando quiser.'
                    : `Seguindo a frequência escolhida (${getBackupIntervalLabel(backupIntervaloDias).toLowerCase()}), o GimPsique envia para o seu e-mail uma cópia de segurança em Excel (pacientes + financeiro do mês) como anexo.`}
                </p>
              </div>

              <div className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-3 py-1 text-[11px] font-medium text-slate-700">
                <Clock className="h-3.5 w-3.5 text-slate-500" />
                {psicologo?.ultimo_backup_em
                  ? `Último por e-mail: ${formatShortDatePtBr(psicologo.ultimo_backup_em)} às ${formatTimePtBr(psicologo.ultimo_backup_em)}`
                  : 'Nenhum backup por e-mail enviado ainda'}
              </div>
            </div>

            <label className="flex items-start gap-2.5 rounded-xl border border-slate-200/80 bg-slate-50/70 px-3.5 py-3 text-xs sm:text-sm text-slate-800 cursor-pointer">
              <input
                type="checkbox"
                checked={backupEmailAtivo}
                onChange={(e) => setBackupEmailAtivo(e.target.checked)}
                disabled={savingBackupPrefs || sendingBackupNow}
                className="mt-0.5 h-4 w-4 rounded border-slate-300 text-blue-700 focus:ring-blue-600"
              />
              <span>
                <strong>
                  Ativar envio automático por e-mail (
                  {backupIntervaloDias === 0
                    ? 'escolha uma frequência acima'
                    : getBackupIntervalLabel(backupIntervaloDias).toLowerCase()}
                  )
                </strong>
                : receber cópia de pacientes e financeiro do mês em Excel no seu e-mail.
              </span>
            </label>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:items-end">
              <div>
                <Label htmlFor="cfg-backup-email">E-mail de destino do backup</Label>
                <Input
                  id="cfg-backup-email"
                  type="email"
                  placeholder={psicologo?.email || 'seu@email.com'}
                  value={backupEmailDestino}
                  onChange={(e) => {
                    setBackupEmailDestino(e.target.value)
                    setConfirmouOutroEmailBackup(false)
                  }}
                  disabled={savingBackupPrefs || sendingBackupNow}
                />
                <p className="mt-1 text-[11px] text-slate-500">
                  Padrão: e-mail da sua conta ({psicologo?.email || user?.email}).
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 sm:justify-end">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => void handleSalvarPreferenciasBackup()}
                  disabled={
                    savingBackupPrefs ||
                    sendingBackupNow ||
                    (isDifferentBackupEmail && !confirmouOutroEmailBackup)
                  }
                >
                  {savingBackupPrefs ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Salvando...
                    </>
                  ) : (
                    <>
                      <Save className="h-4 w-4" />
                      Salvar backup
                    </>
                  )}
                </Button>

                <Button
                  type="button"
                  onClick={() => void handleEnviarBackupAgora()}
                  disabled={
                    sendingBackupNow ||
                    savingBackupPrefs ||
                    (isDifferentBackupEmail && !confirmouOutroEmailBackup)
                  }
                >
                  {sendingBackupNow ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Enviando backup...
                    </>
                  ) : (
                    <>
                      <Send className="h-4 w-4" />
                      Enviar backup agora
                    </>
                  )}
                </Button>
              </div>
            </div>

            {isDifferentBackupEmail && (
              <div className="rounded-xl border border-amber-300 bg-amber-50 p-3.5 space-y-2.5">
                <div className="flex items-start gap-2.5 text-xs text-amber-950">
                  <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
                  <p>
                    <strong>Confirmação de segurança obrigatória:</strong> o e-mail informado (
                    <strong>{effectiveBackupEmailNormalized}</strong>) é diferente do e-mail da sua
                    conta. O GimPsique nunca envia dados de pacientes para outro endereço sem a sua
                    autorização expressa.
                  </p>
                </div>
                <label className="flex items-start gap-2 text-xs font-medium text-amber-950 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={confirmouOutroEmailBackup}
                    onChange={(e) => setConfirmouOutroEmailBackup(e.target.checked)}
                    disabled={savingBackupPrefs || sendingBackupNow}
                    className="mt-0.5 h-4 w-4 rounded border-amber-400 text-amber-700 focus:ring-amber-600"
                  />
                  <span>
                    Confirmo que este e-mail me pertence e autorizo receber backups com dados de
                    pacientes neste endereço.
                  </span>
                </label>
              </div>
            )}

            <p className="text-[11px] text-slate-500 flex items-start gap-1.5">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-600 shrink-0 mt-0.5" />
              <span>
                Todo e-mail de backup inclui aviso de sigilo alertando que o anexo contém dados de
                pacientes e deve ser armazenado em local seguro.
              </span>
            </p>
          </div>

          {/* 4. Portabilidade LGPD (JSON) + Documentos Legais */}
          <div className="flex flex-col gap-3 rounded-2xl border border-slate-200/70 bg-slate-50/50 p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-0.5">
              <p className="text-xs font-bold text-slate-800">
                Portabilidade técnica completa (LGPD em JSON)
              </p>
              <p className="text-[11px] text-slate-500">
                Exporta todos os registros brutos (perfil, pacientes, sessões, documentos, recibos e
                auditoria) em formato JSON estruturado.
              </p>
            </div>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => void handleExportarDadosLgpd()}
              disabled={exporting}
              className="shrink-0 bg-white"
            >
              {exporting ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Exportando...
                </>
              ) : (
                <>
                  <Download className="h-3.5 w-3.5" />
                  Exportar JSON (LGPD)
                </>
              )}
            </Button>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => setLegalModal('termos')}
            >
              <FileText className="h-4 w-4" />
              Ler Termos de Uso completos
            </Button>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => setLegalModal('privacidade')}
            >
              <ShieldCheck className="h-4 w-4" />
              Ler Política de Privacidade e Sigilo (LGPD & CFP)
            </Button>
          </div>
        </CardContent>
      </Card>
      </SettingsAccordionSection>

      {/* Documentação do sistema: versão completa técnica só para o admin principal (ADM001); guia de uso simples para psicólogos */}
      {canViewDocs && (
        <SettingsAccordionSection
          id="documentacao"
          title="Documentação do sistema"
          summary={
            isAdminPrincipal
              ? 'Documentação completa e técnica em português simples, busca por palavra, PDF por assunto, PDF completo e Cibersegurança.'
              : 'Guia em português simples de como usar cada recurso do GimPsique no dia a dia, com busca e PDF.'
          }
          icon={<BookOpen className="h-5 w-5" />}
          open={isSectionOpen('documentacao')}
          onToggle={() => toggleSection('documentacao')}
          badge={isAdminPrincipal ? <Badge tone="blue">Admin</Badge> : undefined}
        >
          <Suspense
            fallback={
              <div className="flex items-center justify-center gap-2 py-12 text-sm text-slate-500">
                <Loader2 className="h-4 w-4 animate-spin" />
                Carregando documentação do sistema...
              </div>
            }
          >
            <LazyDocumentacaoSistemaSection
              psicologoId={psicologo?.id}
              isAdminPrincipal={isAdminPrincipal}
              initialAssuntoId={requestedAssuntoParam}
            />
          </Suspense>
        </SettingsAccordionSection>
      )}

      {/* Barra limpa de salvar no rodapé do formulário (persiste dados de todas as seções) */}
      <div className="sticky bottom-3 z-10 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/90 bg-white/95 px-4 py-3 shadow-md backdrop-blur-md">
        <p className="text-xs text-slate-600">
          Suas alterações nas seções acima ficam guardadas ao abrir ou recolher. Clique para salvar
          tudo.
        </p>
        <Button
          type="submit"
          size="lg"
          loading={saving}
          confirmed={Boolean(success)}
          disabled={saving}
        >
          {saving ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Salvando configurações...
            </>
          ) : (
            <>
              <Save className="h-4 w-4" />
              Salvar Configurações
            </>
          )}
        </Button>
      </div>

      <LegalDocumentModal doc={legalModal} onClose={() => setLegalModal(null)} />
    </form>
  )
}
