import { useEffect, useMemo, useRef, useState } from 'react'
import {
  BookOpen,
  CheckCircle2,
  ClipboardCheck,
  Cloud,
  Download,
  Edit3,
  FileDown,
  FilePlus2,
  Heart,
  Home,
  ImageDown,
  Loader2,
  Moon,
  Network,
  Palette,
  Plus,
  Printer,
  Save,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Star,
  Target,
  Trash2,
  Wind,
  X,
} from 'lucide-react'
import { WhatsAppLogo } from '@/components/brand/SocialIcons'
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
import { Input, Label, Textarea } from '@/components/ui/input'
import { useAuth } from '@/contexts/AuthContext'
import { usePrivacy } from '@/contexts/PrivacyContext'
import {
  AiLimitReachedError,
  consultarUsoMensalIA,
  gerarFolhaExercicioIA,
  gerarMapaMentalIA,
  getCachedUsoMensalIA,
  subscribeUsoMensalIA,
  type UsoMensalIA,
} from '@/lib/assistenteClinico'
import {
  createBlankFolhaExercicio,
  createBlankMapaMental,
  downloadMaterialPacientePdf,
  downloadMaterialPacientePng,
  FAIXA_ETARIA_OPTIONS,
  getBranchIconKey,
  getTopicIconKey,
  MATERIAL_DISCLAIMER_FOOTER,
  MATERIAL_TEMPLATES,
  parseFolhaExercicio,
  parseMapaMental,
  printMaterialPacientePdf,
  type MaterialIconKey,
} from '@/lib/materiaisPaciente'
import { getAuthBearerToken, neon } from '@/lib/neon'
import {
  ACCENT_PALETTE_LIST,
  getAccentPalette,
  getClinicDisplayName,
  normalizeCorPrincipal,
  normalizeLogoFormato,
} from '@/lib/personalizacao'
import { maskClinicalText } from '@/lib/privacy'
import { buildWhatsAppUrl, cn, formatShortDatePtBr } from '@/lib/utils'
import type {
  CorPrincipal,
  FaixaEtariaMaterial,
  FolhaExercicioConteudo,
  MapaMentalConteudo,
  MaterialPaciente,
  Paciente,
  TipoMaterialPaciente,
} from '@/types/database'

interface MateriaisPacienteSectionProps {
  paciente: Paciente
  materiais: MaterialPaciente[]
  onMaterialsChanged: () => Promise<void> | void
}

const BRANCH_PREVIEW_STYLES = [
  { card: 'border-blue-200 bg-blue-50/75 text-blue-950', icon: 'border-blue-200 text-blue-600', dot: '#2563eb' },
  { card: 'border-emerald-200 bg-emerald-50/75 text-emerald-950', icon: 'border-emerald-200 text-emerald-600', dot: '#059669' },
  { card: 'border-violet-200 bg-violet-50/75 text-violet-950', icon: 'border-violet-200 text-violet-600', dot: '#7c3aed' },
  { card: 'border-amber-200 bg-amber-50/75 text-amber-950', icon: 'border-amber-200 text-amber-600', dot: '#ea580c' },
  { card: 'border-pink-200 bg-pink-50/75 text-pink-950', icon: 'border-pink-200 text-pink-600', dot: '#db2777' },
  { card: 'border-sky-200 bg-sky-50/75 text-sky-950', icon: 'border-sky-200 text-sky-600', dot: '#0284c7' },
]

function renderMaterialIcon(key: MaterialIconKey, className = 'h-3.5 w-3.5') {
  switch (key) {
    case 'heart':
      return <Heart className={className} />
    case 'cloud':
      return <Cloud className={className} />
    case 'moon':
      return <Moon className={className} />
    case 'screen':
      return <Smartphone className={className} />
    case 'wind':
      return <Wind className={className} />
    case 'book':
      return <BookOpen className={className} />
    case 'home':
      return <Home className={className} />
    case 'target':
      return <Target className={className} />
    case 'star':
      return <Star className={className} />
    case 'sparkle':
    default:
      return <Sparkles className={className} />
  }
}

function extractRealFirstName(fullName: string | null | undefined): string {
  const cleaned = (fullName ?? '').trim().replace(/^[^A-Za-zÀ-ÿ]+/, '')
  const token = cleaned.split(/\s+/).find((part) => /[A-Za-zÀ-ÿ]{2,}/.test(part))
  return token ? token.replace(/[^A-Za-zÀ-ÿ'-]/g, '') : ''
}

function friendlySaveErrorMessage(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err ?? '')
  const lower = raw.toLowerCase()
  if (lower.includes('jwt') || lower.includes('unauthorized') || lower.includes('401') || lower.includes('session')) {
    return 'Sua sessão precisou ser renovada. Clique em "Salvar material" novamente — seu rascunho foi mantido.'
  }
  if (lower.includes('row-level security') || lower.includes('permission') || lower.includes('403')) {
    return 'Não foi possível validar a permissão para salvar neste paciente. Atualize a página ou tente novamente — seu rascunho não foi perdido.'
  }
  if (lower.includes('fetch') || lower.includes('network') || lower.includes('failed to fetch')) {
    return 'Falha de conexão ao salvar o material. Verifique sua internet e clique em salvar novamente — seu rascunho foi mantido.'
  }
  return 'Não foi possível salvar o material agora. Seu rascunho foi mantido — clique em tentar novamente.'
}

const FAIXA_LABELS: Record<FaixaEtariaMaterial, string> = {
  crianca: 'Criança',
  adolescente: 'Adolescente',
  adulto: 'Adulto',
}

export function MateriaisPacienteSection({
  paciente,
  materiais,
  onMaterialsChanged,
}: MateriaisPacienteSectionProps) {
  const { psicologo } = useAuth()
  const { privacyMode } = usePrivacy()

  // Criador / Gerador IA
  const [selectedTipo, setSelectedTipo] = useState<TipoMaterialPaciente>('mapa_mental')
  const [faixaEtaria, setFaixaEtaria] = useState<FaixaEtariaMaterial>('adolescente')
  const [temaInput, setTemaInput] = useState('')
  const [instrucaoExtra, setInstrucaoExtra] = useState('')
  const [generating, setGenerating] = useState(false)
  const [aiError, setAiError] = useState<string | null>(null)
  const [aiLimitMessage, setAiLimitMessage] = useState<string | null>(null)
  const [usoIA, setUsoIA] = useState<UsoMensalIA | null>(() => getCachedUsoMensalIA())
  const generatingLockRef = useRef(false)

  // Editor ativo (sempre revisado pelo psicólogo antes de salvar/entregar)
  const [editorOpen, setEditorOpen] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [draftTipo, setDraftTipo] = useState<TipoMaterialPaciente>('mapa_mental')
  const [draftTema, setDraftTema] = useState('')
  const [draftFaixa, setDraftFaixa] = useState<FaixaEtariaMaterial>('adolescente')
  const [draftCor, setDraftCor] = useState<CorPrincipal>(() =>
    normalizeCorPrincipal(psicologo?.cor_principal),
  )
  const [draftGeradoPorIa, setDraftGeradoPorIa] = useState(false)
  const [draftMapa, setDraftMapa] = useState<MapaMentalConteudo | null>(null)
  const [draftFolha, setDraftFolha] = useState<FolhaExercicioConteudo | null>(null)

  const [saving, setSaving] = useState(false)
  const [exportingPngId, setExportingPngId] = useState<string | null>(null)
  const [exportingPdfId, setExportingPdfId] = useState<string | null>(null)
  const [whatsRecipient, setWhatsRecipient] = useState<'paciente' | 'responsavel'>('paciente')
  const [feedback, setFeedback] = useState<{ tone: 'success' | 'error'; text: string } | null>(null)
  const [editorError, setEditorError] = useState<string | null>(null)

  const editorRef = useRef<HTMLDivElement | null>(null)
  const feedbackRef = useRef<HTMLDivElement | null>(null)
  const isAiLimitReached = usoIA !== null && usoIA.restantes <= 0

  useEffect(() => {
    let active = true
    const unsubscribe = subscribeUsoMensalIA((nextUso) => {
      if (!active) return
      setUsoIA(nextUso)
      if (nextUso.restantes > 0) setAiLimitMessage(null)
    })
    void consultarUsoMensalIA().then((res) => {
      if (!active || !res) return
      setUsoIA(res)
      if (res.restantes > 0) setAiLimitMessage(null)
    })
    return () => {
      active = false
      unsubscribe()
    }
  }, [psicologo?.id])

  const patientPhone = (paciente.whatsapp || paciente.telefone || '').trim()
  const guardianPhone = (paciente.contato_emergencia_telefone || '').trim()
  const effectiveRecipient =
    whatsRecipient === 'responsavel' && guardianPhone
      ? 'responsavel'
      : patientPhone
        ? 'paciente'
        : guardianPhone
          ? 'responsavel'
          : 'paciente'

  const previewPalette = useMemo(
    () => getAccentPalette(draftCor || psicologo?.cor_principal),
    [draftCor, psicologo?.cor_principal],
  )
  const clinicDisplayName = getClinicDisplayName(psicologo)

  function scrollToEditor() {
    window.setTimeout(() => {
      editorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }, 60)
  }

  function openDraftInEditor(params: {
    id?: string | null
    tipo: TipoMaterialPaciente
    tema: string
    faixa: FaixaEtariaMaterial
    cor?: CorPrincipal | string | null
    geradoPorIa: boolean
    mapa?: MapaMentalConteudo | null
    folha?: FolhaExercicioConteudo | null
  }) {
    setEditingId(params.id ?? null)
    setDraftTipo(params.tipo)
    setDraftTema(params.tema)
    setDraftFaixa(params.faixa)
    setDraftCor(normalizeCorPrincipal(params.cor ?? psicologo?.cor_principal))
    setDraftGeradoPorIa(params.geradoPorIa)
    setDraftMapa(params.mapa ? structuredClone(params.mapa) : null)
    setDraftFolha(params.folha ? structuredClone(params.folha) : null)
    setFeedback(null)
    setEditorError(null)
    setEditorOpen(true)
    scrollToEditor()
  }

  function handleApplyTemplate(templateId: string) {
    const tpl = MATERIAL_TEMPLATES.find((t) => t.id === templateId)
    if (!tpl) return
    setAiError(null)
    if (selectedTipo === 'mapa_mental') {
      openDraftInEditor({
        tipo: 'mapa_mental',
        tema: tpl.tema,
        faixa: faixaEtaria,
        geradoPorIa: false,
        mapa: tpl.mapaMental,
      })
    } else {
      openDraftInEditor({
        tipo: 'folha_exercicio',
        tema: tpl.tema,
        faixa: faixaEtaria,
        geradoPorIa: false,
        folha: tpl.folhaExercicio,
      })
    }
  }

  function handleStartBlank() {
    setAiError(null)
    setEditorError(null)
    // Sempre inicia totalmente em branco, sem herdar tema/título do material anterior
    if (selectedTipo === 'mapa_mental') {
      openDraftInEditor({
        tipo: 'mapa_mental',
        tema: '',
        faixa: faixaEtaria,
        geradoPorIa: false,
        mapa: createBlankMapaMental(''),
      })
    } else {
      openDraftInEditor({
        tipo: 'folha_exercicio',
        tema: '',
        faixa: faixaEtaria,
        geradoPorIa: false,
        folha: createBlankFolhaExercicio(''),
      })
    }
  }

  async function handleGenerateWithAI() {
    if (generatingLockRef.current || generating) return
    if (isAiLimitReached && usoIA) {
      setAiError(null)
      setAiLimitMessage(
        usoIA.limite <= 0
          ? 'O uso do Assistente IA está temporariamente desativado para esta conta.'
          : `Você atingiu o limite de ${usoIA.limite} gerações do Assistente IA neste mês. O contador renova automaticamente no dia 1º (${usoIA.proximaRenovacao}).`,
      )
      return
    }
    const cleanTema = temaInput.trim()
    if (cleanTema.length < 2) {
      setAiError('Informe um tema (ex.: ansiedade antes de provas, sono, autoestima) ou escolha um modelo pronto abaixo.')
      return
    }

    generatingLockRef.current = true
    setGenerating(true)
    setAiError(null)
    setAiLimitMessage(null)

    try {
      if (selectedTipo === 'mapa_mental') {
        const mapa = await gerarMapaMentalIA({
          tema: cleanTema,
          faixa_etaria: faixaEtaria,
          abordagem_psicologo: psicologo?.abordagem,
          instrucao_extra: instrucaoExtra.trim() || null,
        })
        openDraftInEditor({
          tipo: 'mapa_mental',
          tema: cleanTema,
          faixa: faixaEtaria,
          geradoPorIa: true,
          mapa,
        })
      } else {
        const folha = await gerarFolhaExercicioIA({
          tema: cleanTema,
          faixa_etaria: faixaEtaria,
          abordagem_psicologo: psicologo?.abordagem,
          instrucao_extra: instrucaoExtra.trim() || null,
        })
        openDraftInEditor({
          tipo: 'folha_exercicio',
          tema: cleanTema,
          faixa: faixaEtaria,
          geradoPorIa: true,
          folha,
        })
      }
    } catch (err) {
      if (err instanceof AiLimitReachedError) {
        if (err.uso) setUsoIA(err.uso)
        setAiLimitMessage(err.message)
        setAiError(null)
      } else {
        setAiError(
          err instanceof Error
            ? err.message
            : 'Não foi possível gerar o rascunho com IA agora. Seu texto foi mantido e esta tentativa não foi descontada.',
        )
      }
    } finally {
      generatingLockRef.current = false
      setGenerating(false)
    }
  }

  async function handleSaveMaterial(): Promise<string | null> {
    if (saving) return null
    setFeedback(null)
    setEditorError(null)

    if (!psicologo?.id) {
      setEditorError(
        'Não foi possível identificar sua conta profissional. Atualize a página e tente salvar novamente.',
      )
      return null
    }

    const cleanTema =
      draftTema.trim() ||
      (draftTipo === 'mapa_mental' ? draftMapa?.titulo?.trim() : draftFolha?.titulo?.trim()) ||
      'Material de apoio'

    let titulo = ''
    let conteudo: Record<string, unknown> = {}

    if (draftTipo === 'mapa_mental' && draftMapa) {
      const rawBranches = Array.isArray(draftMapa.ramificacoes) ? draftMapa.ramificacoes : []
      const cleanedBranches = rawBranches
        .map((r) => ({
          titulo: String(r?.titulo ?? '').trim(),
          itens: (Array.isArray(r?.itens) ? r.itens : [])
            .map((i) => String(i ?? '').trim())
            .filter(Boolean),
        }))
        .filter((r) => r.titulo || r.itens.length > 0)

      const cleanTitle = String(draftMapa.titulo ?? '').trim()
      if (!cleanTitle || cleanedBranches.length === 0) {
        setEditorError(
          'Informe um título e pelo menos uma ramificação com itens para salvar o mapa mental.',
        )
        return null
      }
      titulo = cleanTitle
      conteudo = {
        titulo,
        centro: String(draftMapa.centro ?? '').trim() || titulo,
        subtitulo_acolhedor: String(draftMapa.subtitulo_acolhedor ?? '').trim(),
        ramificacoes: cleanedBranches,
      }
    } else if (draftTipo === 'folha_exercicio' && draftFolha) {
      const cleanTitle = String(draftFolha.titulo ?? '').trim()
      const cleanInstr = String(draftFolha.instrucao_simples ?? '').trim()
      if (!cleanTitle || !cleanInstr) {
        setEditorError(
          'Informe o título e a instrução simples antes de salvar a folha de exercício.',
        )
        return null
      }
      const dias = (Array.isArray(draftFolha.dias_checklist) ? draftFolha.dias_checklist : [])
        .map((d) => String(d ?? '').trim())
        .filter(Boolean)
      titulo = cleanTitle
      conteudo = {
        titulo,
        subtitulo_acolhedor: String(draftFolha.subtitulo_acolhedor ?? '').trim(),
        instrucao_simples: cleanInstr,
        passos_praticos: (Array.isArray(draftFolha.passos_praticos)
          ? draftFolha.passos_praticos
          : []
        )
          .map((p) => String(p ?? '').trim())
          .filter(Boolean),
        dias_checklist: dias.length > 0 ? dias : ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'],
        espaco_reflexao_titulo:
          String(draftFolha.espaco_reflexao_titulo ?? '').trim() ||
          'Como foi praticar nesta semana?',
        perguntas_como_foi: (Array.isArray(draftFolha.perguntas_como_foi)
          ? draftFolha.perguntas_como_foi
          : []
        )
          .map((q) => String(q ?? '').trim())
          .filter(Boolean),
        frase_incentivo: String(draftFolha.frase_incentivo ?? '').trim(),
      }
    } else {
      setEditorError(
        'O rascunho atual não está carregado corretamente. Tente abrir novamente um modelo ou gerar o rascunho.',
      )
      return null
    }

    const safeFaixa: FaixaEtariaMaterial =
      draftFaixa === 'crianca' || draftFaixa === 'adulto' ? draftFaixa : 'adolescente'
    const safeCor = normalizeCorPrincipal(draftCor || psicologo.cor_principal)

    setSaving(true)
    try {
      // Garante sessão/JWT renovado antes de gravar (especialmente após gerações mais longas de IA)
      await getAuthBearerToken()

      const payload = {
        tipo: draftTipo,
        tema: cleanTema,
        titulo,
        faixa_etaria: safeFaixa,
        cor_tema: safeCor,
        conteudo,
        gerado_por_ia: Boolean(draftGeradoPorIa),
        updated_at: new Date().toISOString(),
      }

      const executeWrite = async (): Promise<{ id: string | null; errorMsg: string | null }> => {
        if (editingId) {
          const { error: updErr } = await neon
            .from('materiais_paciente')
            .update(payload)
            .eq('id', editingId)
            .eq('psicologo_id', psicologo.id)
          if (updErr) return { id: null, errorMsg: updErr.message || 'Erro ao atualizar material.' }
          return { id: editingId, errorMsg: null }
        }

        const { data: inserted, error: insErr } = await neon
          .from('materiais_paciente')
          .insert({
            psicologo_id: psicologo.id,
            paciente_id: paciente.id,
            ...payload,
          })
          .select('id')
          .single()

        if (insErr) {
          return { id: null, errorMsg: insErr.message || 'Erro ao salvar material.' }
        }
        const insertedId =
          inserted && typeof inserted === 'object' && 'id' in inserted
            ? String((inserted as { id: string }).id)
            : null
        if (!insertedId) {
          return { id: null, errorMsg: 'O banco não confirmou a gravação do material.' }
        }
        return { id: insertedId, errorMsg: null }
      }

      let result = await executeWrite()
      // Retry único se o token JWT tiver expirado durante o tempo de espera da IA
      if (result.errorMsg && /jwt|token|401|unauthor/i.test(result.errorMsg)) {
        await neon.auth.getSession().catch(() => null)
        await getAuthBearerToken()
        result = await executeWrite()
      }

      if (result.errorMsg || !result.id) {
        console.error('[GimPsique Materiais] Falha ao salvar material:', result.errorMsg)
        throw new Error(result.errorMsg || 'Erro desconhecido ao salvar material.')
      }

      const wasEditing = Boolean(editingId)
      await onMaterialsChanged()
      setEditorOpen(false)
      setEditingId(null)
      setEditorError(null)
      setFeedback({
        tone: 'success',
        text: wasEditing
          ? 'Material atualizado com sucesso no histórico do paciente!'
          : 'Material salvo com sucesso no histórico do paciente! Você já pode baixar em PDF/PNG ou enviar no WhatsApp.',
      })
      window.setTimeout(() => {
        feedbackRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })
      }, 60)
      return result.id
    } catch (err) {
      console.error('[GimPsique Materiais] Erro ao salvar:', err)
      setEditorError(friendlySaveErrorMessage(err))
      return null
    } finally {
      setSaving(false)
    }
  }

  async function markMaterialDelivered(materialId: string) {
    if (!psicologo) return
    try {
      await neon
        .from('materiais_paciente')
        .update({
          entregue_em: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        })
        .eq('id', materialId)
        .eq('psicologo_id', psicologo.id)
      await onMaterialsChanged()
    } catch {
      // ignora erro silencioso ao registrar entrega
    }
  }

  async function handleSendWhatsApp(params: {
    materialId?: string | null
    tipo: TipoMaterialPaciente
    tema: string
    recipient: 'paciente' | 'responsavel'
  }) {
    const phone = params.recipient === 'responsavel' ? guardianPhone : patientPhone
    if (!phone) {
      setFeedback({
        tone: 'error',
        text: 'Nenhum telefone/WhatsApp cadastrado para este destinatário na ficha do paciente.',
      })
      return
    }
    const tipoLabel = params.tipo === 'mapa_mental' ? 'Mapa Mental' : 'Folha de Exercício'
    const patientFirstName = extractRealFirstName(paciente.nome)
    const guardianCustomName =
      paciente.responsavel_legal?.trim() || paciente.contato_emergencia_nome?.trim() || ''
    const guardianFirstName = extractRealFirstName(guardianCustomName)

    // Mensagem acolhedora usando sempre o primeiro nome real do paciente, sem dado clínico sensível
    const msg =
      params.recipient === 'responsavel'
        ? `${guardianFirstName ? `Olá, ${guardianFirstName}!` : 'Olá!'} Preparei um material de apoio (${tipoLabel}) sobre "${params.tema}"${patientFirstName ? ` para ${patientFirstName}` : ''} acompanhar nesta semana. Vou enviar o arquivo logo abaixo!`
        : `${patientFirstName ? `Olá, ${patientFirstName}!` : 'Olá!'} Preparei um material de apoio (${tipoLabel}) sobre "${params.tema}" para acompanhar nesta semana. Vou enviar o arquivo logo abaixo!`
    const url = buildWhatsAppUrl(phone, msg)
    if (!url) {
      setFeedback({
        tone: 'error',
        text: 'Número de WhatsApp inválido na ficha do paciente.',
      })
      return
    }

    window.open(url, '_blank', 'noopener,noreferrer')
    if (params.materialId) {
      await markMaterialDelivered(params.materialId)
    }
    setFeedback({
      tone: 'success',
      text: 'WhatsApp aberto com a mensagem pronta! Basta anexar o PDF ou imagem PNG baixada e apertar enviar.',
    })
  }

  async function handleExportPng(params: {
    idKey: string
    materialId?: string | null
    tipo: TipoMaterialPaciente
    tema?: string | null
    corTema: CorPrincipal | string | null | undefined
    mapa?: MapaMentalConteudo | null
    folha?: FolhaExercicioConteudo | null
  }) {
    setExportingPngId(params.idKey)
    try {
      const ok = await downloadMaterialPacientePng({
        psicologo,
        tipo: params.tipo,
        tema: params.tema,
        corTema: params.corTema,
        mapa: params.mapa,
        folha: params.folha,
      })
      if (ok && params.materialId) {
        await markMaterialDelivered(params.materialId)
      }
      if (ok) {
        setFeedback({
          tone: 'success',
          text: 'Imagem PNG baixada! Você já pode enviá-la no WhatsApp ou imprimir.',
        })
      }
    } finally {
      setExportingPngId(null)
    }
  }

  async function handleExportPdf(params: {
    idKey: string
    materialId?: string | null
    tipo: TipoMaterialPaciente
    tema?: string | null
    corTema: CorPrincipal | string | null | undefined
    mapa?: MapaMentalConteudo | null
    folha?: FolhaExercicioConteudo | null
  }) {
    setExportingPdfId(params.idKey)
    try {
      const ok = await downloadMaterialPacientePdf({
        psicologo,
        tipo: params.tipo,
        tema: params.tema,
        corTema: params.corTema,
        mapa: params.mapa,
        folha: params.folha,
      })
      if (ok && params.materialId) {
        await markMaterialDelivered(params.materialId)
      }
      if (ok) {
        setFeedback({
          tone: 'success',
          text: 'Arquivo PDF baixado! Você já pode enviá-lo no WhatsApp ou imprimir.',
        })
      } else {
        setFeedback({
          tone: 'error',
          text: 'Não foi possível gerar o PDF agora. Tente novamente ou use o botão Imprimir.',
        })
      }
    } finally {
      setExportingPdfId(null)
    }
  }

  async function handlePrintMaterial(params: {
    materialId?: string | null
    tipo: TipoMaterialPaciente
    tema?: string | null
    corTema: CorPrincipal | string | null | undefined
    mapa?: MapaMentalConteudo | null
    folha?: FolhaExercicioConteudo | null
  }) {
    const ok = printMaterialPacientePdf({
      psicologo,
      tipo: params.tipo,
      tema: params.tema,
      corTema: params.corTema,
      mapa: params.mapa,
      folha: params.folha,
    })
    if (ok && params.materialId) {
      await markMaterialDelivered(params.materialId)
    }
  }

  function handleEditSaved(mat: MaterialPaciente) {
    if (mat.tipo === 'mapa_mental') {
      const parsed = parseMapaMental(mat.conteudo) ?? createBlankMapaMental(mat.tema)
      openDraftInEditor({
        id: mat.id,
        tipo: 'mapa_mental',
        tema: mat.tema,
        faixa: mat.faixa_etaria,
        cor: mat.cor_tema,
        geradoPorIa: mat.gerado_por_ia,
        mapa: parsed,
      })
    } else {
      const parsed = parseFolhaExercicio(mat.conteudo) ?? createBlankFolhaExercicio(mat.tema)
      openDraftInEditor({
        id: mat.id,
        tipo: 'folha_exercicio',
        tema: mat.tema,
        faixa: mat.faixa_etaria,
        cor: mat.cor_tema,
        geradoPorIa: mat.gerado_por_ia,
        folha: parsed,
      })
    }
  }

  async function handleDeleteSaved(mat: MaterialPaciente) {
    if (!psicologo) return
    const ok = window.confirm(`Excluir o material "${mat.titulo}" do histórico?`)
    if (!ok) return
    const { error: delErr } = await neon
      .from('materiais_paciente')
      .delete()
      .eq('id', mat.id)
      .eq('psicologo_id', psicologo.id)
    if (delErr) {
      setFeedback({ tone: 'error', text: delErr.message })
      return
    }
    if (editingId === mat.id) {
      setEditorOpen(false)
      setEditingId(null)
    }
    await onMaterialsChanged()
  }

  return (
    <div className="space-y-6 pb-20 sm:pb-6">
      {/* Painel de criação: Tipo + Biblioteca de Modelos + Assistente IA */}
      <Card className="border-blue-200/80 overflow-hidden">
        <CardHeader className="border-b border-slate-100 bg-gradient-to-r from-blue-50/80 via-white to-sky-50/50 pb-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <CardTitle className="flex items-center gap-2 text-base sm:text-lg text-slate-900">
                <BookOpen className="h-5 w-5 text-blue-700" />
                Materiais Lúdicos para o Paciente
              </CardTitle>
              <CardDescription className="mt-1">
                Crie mapas mentais e folhas de exercício para casa em linguagem leve e acolhedora.
                Você sempre revisa e edita antes de salvar ou entregar.
              </CardDescription>
            </div>
            {usoIA && (
              <span
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ring-1',
                  isAiLimitReached
                    ? 'bg-amber-50 text-amber-900 ring-amber-200'
                    : 'bg-blue-50 text-blue-800 ring-blue-200',
                )}
              >
                <Sparkles className="h-3.5 w-3.5" />
                Você usou {usoIA.usadas} de {usoIA.limite} gerações este mês
              </span>
            )}
          </div>
        </CardHeader>

        <CardContent className="pt-5 space-y-5">
          {/* 1. Escolha o tipo */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => setSelectedTipo('mapa_mental')}
              className={cn(
                'flex items-start gap-3 rounded-2xl border p-4 text-left transition-all cursor-pointer',
                selectedTipo === 'mapa_mental'
                  ? 'border-blue-600 bg-blue-50/70 ring-2 ring-blue-100'
                  : 'border-slate-200 bg-white hover:border-blue-300',
              )}
            >
              <div
                className={cn(
                  'flex h-10 w-10 shrink-0 items-center justify-center rounded-xl',
                  selectedTipo === 'mapa_mental'
                    ? 'bg-blue-700 text-white'
                    : 'bg-slate-100 text-slate-600',
                )}
              >
                <Network className="h-5 w-5" />
              </div>
              <div>
                <p className="font-display text-sm font-bold text-slate-900">Mapa Mental</p>
                <p className="mt-0.5 text-xs text-slate-600">
                  Centro + ramificações visuais (sinais no corpo, pensamentos, o que me ajuda, o que
                  fazer em casa).
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => setSelectedTipo('folha_exercicio')}
              className={cn(
                'flex items-start gap-3 rounded-2xl border p-4 text-left transition-all cursor-pointer',
                selectedTipo === 'folha_exercicio'
                  ? 'border-blue-600 bg-blue-50/70 ring-2 ring-blue-100'
                  : 'border-slate-200 bg-white hover:border-blue-300',
              )}
            >
              <div
                className={cn(
                  'flex h-10 w-10 shrink-0 items-center justify-center rounded-xl',
                  selectedTipo === 'folha_exercicio'
                    ? 'bg-blue-700 text-white'
                    : 'bg-slate-100 text-slate-600',
                )}
              >
                <ClipboardCheck className="h-5 w-5" />
              </div>
              <div>
                <p className="font-display text-sm font-bold text-slate-900">
                  Folha de Exercício para Casa
                </p>
                <p className="mt-0.5 text-xs text-slate-600">
                  &ldquo;Minha tarefa da semana&rdquo; com instrução simples, dias para marcar e
                  espaço para anotar como foi.
                </p>
              </div>
            </button>
          </div>

          {/* 2. Biblioteca de modelos prontos */}
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-bold uppercase tracking-wide text-slate-600">
                Biblioteca de modelos prontos (clique para abrir e editar)
              </p>
              <button
                type="button"
                onClick={handleStartBlank}
                className="inline-flex items-center gap-1 text-xs font-semibold text-blue-700 hover:underline cursor-pointer"
              >
                <FilePlus2 className="h-3.5 w-3.5" />
                Começar em branco
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
              {MATERIAL_TEMPLATES.map((tpl) => (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => handleApplyTemplate(tpl.id)}
                  className="rounded-xl border border-slate-200/90 bg-white p-3 text-left transition-all hover:border-blue-400 hover:bg-blue-50/40 cursor-pointer"
                >
                  <p className="text-xs sm:text-sm font-bold text-slate-900">{tpl.label}</p>
                  <p className="mt-0.5 text-[11px] text-slate-500 leading-snug">
                    {tpl.descricaoCurta}
                  </p>
                </button>
              ))}
            </div>
          </div>

          {/* 3. Geração assistida por IA */}
          <div className="rounded-2xl border border-blue-200/80 bg-blue-50/40 p-4 space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm font-bold text-blue-950 flex items-center gap-1.5">
                <Sparkles className="h-4 w-4 text-blue-700" />
                Ou gere um rascunho personalizado com IA
              </p>
              <span className="text-[11px] text-blue-800/80">
                Não envia prontuário nem dados do paciente — apenas tema e linguagem
              </span>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <Label htmlFor="mat-faixa">Faixa etária / linguagem</Label>
                <div className="flex flex-wrap gap-1.5">
                  {FAIXA_ETARIA_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      disabled={generating}
                      onClick={() => setFaixaEtaria(opt.id)}
                      className={cn(
                        'rounded-xl border px-2.5 py-1.5 text-xs font-semibold transition-all cursor-pointer',
                        faixaEtaria === opt.id
                          ? 'border-blue-600 bg-blue-700 text-white'
                          : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50',
                      )}
                    >
                      {opt.label.split(' ')[0]}
                    </button>
                  ))}
                </div>
              </div>

              <div className="sm:col-span-2">
                <Label htmlFor="mat-tema">Tema do material</Label>
                <Input
                  id="mat-tema"
                  placeholder="Ex.: Medo de falar em público, ansiedade antes de provas, lidar com frustração..."
                  value={temaInput}
                  onChange={(e) => setTemaInput(e.target.value)}
                  disabled={generating}
                />
              </div>
            </div>

            <div>
              <Label htmlFor="mat-extra">
                Orientação adicional para a IA (opcional — sem nome ou dado sigiloso)
              </Label>
              <Input
                id="mat-extra"
                placeholder="Ex.: Usar exemplos de escola, incluir respiração guiada curta..."
                value={instrucaoExtra}
                onChange={(e) => setInstrucaoExtra(e.target.value)}
                disabled={generating}
              />
            </div>

            {(isAiLimitReached || aiLimitMessage) && (
              <Alert tone="warning" title="Limite mensal do Assistente IA atingido">
                {aiLimitMessage ??
                  `Você atingiu o limite de ${usoIA?.limite ?? 30} gerações deste mês. O contador renova automaticamente no dia 1º${usoIA?.proximaRenovacao ? ` (${usoIA.proximaRenovacao})` : ''}.`}{' '}
                Seu texto foi mantido — você pode usar os modelos prontos ou criar manualmente sem
                limite.
              </Alert>
            )}

            {aiError && (
              <Alert tone="error" title="Não foi possível gerar com IA">
                {aiError}
              </Alert>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="flex items-center gap-1.5 text-[11px] text-slate-600">
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                A IA cria apenas o rascunho — você revisa e edita tudo antes de salvar ou entregar.
              </p>
              <Button
                type="button"
                size="sm"
                disabled={generating || isAiLimitReached}
                onClick={() => void handleGenerateWithAI()}
              >
                {generating ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Montando rascunho...
                  </>
                ) : (
                  <>
                    <Sparkles className="h-4 w-4" />
                    Gerar rascunho com IA
                  </>
                )}
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      {feedback && (
        <div ref={feedbackRef}>
          <Alert
            tone={feedback.tone === 'success' ? 'success' : 'error'}
            title={feedback.tone === 'success' ? 'Materiais do Paciente' : 'Atenção'}
          >
            {feedback.text}
          </Alert>
        </div>
      )}

      {/* Editor Visual + Prévia ao Vivo */}
      {editorOpen && (draftMapa || draftFolha) && (
        <div ref={editorRef}>
          <Card className="border-blue-300 shadow-sm">
            <CardHeader className="border-b border-slate-100 pb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <CardTitle className="text-base sm:text-lg">
                    {editingId ? 'Editando Material' : 'Revisar e Personalizar Rascunho'}
                  </CardTitle>
                  <Badge tone="blue">
                    {draftTipo === 'mapa_mental' ? 'Mapa Mental' : 'Folha de Exercício'}
                  </Badge>
                  {draftGeradoPorIa && (
                    <Badge tone="emerald">
                      <Sparkles className="h-3 w-3" />
                      Rascunho IA (revisável)
                    </Badge>
                  )}
                </div>
                <CardDescription className="mt-0.5">
                  Ajuste textos, ramificações e cores. Nada vai para o paciente sem sua aprovação.
                </CardDescription>
              </div>
              <button
                type="button"
                onClick={() => setEditorOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 self-end sm:self-auto cursor-pointer"
                aria-label="Fechar editor"
              >
                <X className="h-4 w-4" />
              </button>
            </CardHeader>

            <CardContent className="pt-5 space-y-6">
              {/* Metadados + seletor de cor */}
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
                <div>
                  <Label htmlFor="ed-tema">Tema (para o histórico)</Label>
                  <Input
                    id="ed-tema"
                    value={draftTema}
                    onChange={(e) => setDraftTema(e.target.value)}
                    disabled={saving}
                  />
                </div>
                <div>
                  <Label>Faixa etária</Label>
                  <div className="flex flex-wrap gap-1.5">
                    {FAIXA_ETARIA_OPTIONS.map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setDraftFaixa(opt.id)}
                        className={cn(
                          'rounded-xl border px-2.5 py-1.5 text-xs font-semibold cursor-pointer',
                          draftFaixa === opt.id
                            ? 'border-blue-600 bg-blue-700 text-white'
                            : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50',
                        )}
                      >
                        {opt.label.split(' ')[0]}
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <Label className="flex items-center gap-1.5">
                    <Palette className="h-3.5 w-3.5 text-blue-700" />
                    Cor do material
                  </Label>
                  <div className="flex flex-wrap items-center gap-2">
                    {ACCENT_PALETTE_LIST.map((pal) => (
                      <button
                        key={pal.id}
                        type="button"
                        title={pal.label}
                        onClick={() => setDraftCor(pal.id)}
                        className={cn(
                          'h-8 w-8 rounded-full transition-all cursor-pointer flex items-center justify-center',
                          draftCor === pal.id
                            ? 'ring-2 ring-offset-2 ring-slate-800 scale-105'
                            : 'opacity-80 hover:opacity-100',
                        )}
                        style={{ backgroundColor: pal.swatch }}
                      >
                        {draftCor === pal.id && (
                          <span className="h-2.5 w-2.5 rounded-full bg-white" />
                        )}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Editor + Prévia lado a lado em telas grandes */}
              <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
                {/* Coluna Esquerda: Campos editáveis */}
                <div className="space-y-4">
                  {draftTipo === 'mapa_mental' && draftMapa && (
                    <>
                      <div>
                        <Label htmlFor="mm-titulo">Título do Mapa Mental</Label>
                        <Input
                          id="mm-titulo"
                          value={draftMapa.titulo}
                          onChange={(e) =>
                            setDraftMapa({ ...draftMapa, titulo: e.target.value })
                          }
                        />
                      </div>
                      <div>
                        <Label htmlFor="mm-centro">Texto central do mapa</Label>
                        <Input
                          id="mm-centro"
                          value={draftMapa.centro}
                          onChange={(e) =>
                            setDraftMapa({ ...draftMapa, centro: e.target.value })
                          }
                        />
                      </div>
                      <div>
                        <Label htmlFor="mm-sub">Frase acolhedora de abertura</Label>
                        <Textarea
                          id="mm-sub"
                          rows={2}
                          value={draftMapa.subtitulo_acolhedor}
                          onChange={(e) =>
                            setDraftMapa({ ...draftMapa, subtitulo_acolhedor: e.target.value })
                          }
                        />
                      </div>

                      <div className="space-y-3">
                        <div className="flex items-center justify-between">
                          <Label className="mb-0">Ramificações ({draftMapa.ramificacoes.length})</Label>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() =>
                              setDraftMapa({
                                ...draftMapa,
                                ramificacoes: [
                                  ...draftMapa.ramificacoes,
                                  { titulo: 'Nova ramificação', itens: [''] },
                                ],
                              })
                            }
                          >
                            <Plus className="h-3.5 w-3.5" />
                            Adicionar ramificação
                          </Button>
                        </div>

                        {draftMapa.ramificacoes.map((ram, rIdx) => (
                          <div
                            key={rIdx}
                            className="rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-2.5"
                          >
                            <div className="flex items-center gap-2">
                              <Input
                                value={ram.titulo}
                                placeholder="Título da ramificação"
                                onChange={(e) => {
                                  const next = [...draftMapa.ramificacoes]
                                  next[rIdx] = { ...next[rIdx], titulo: e.target.value }
                                  setDraftMapa({ ...draftMapa, ramificacoes: next })
                                }}
                                className="h-9 text-xs font-semibold bg-white"
                              />
                              {draftMapa.ramificacoes.length > 1 && (
                                <button
                                  type="button"
                                  title="Remover ramificação"
                                  onClick={() =>
                                    setDraftMapa({
                                      ...draftMapa,
                                      ramificacoes: draftMapa.ramificacoes.filter(
                                        (_, i) => i !== rIdx,
                                      ),
                                    })
                                  }
                                  className="rounded-lg p-1.5 text-rose-600 hover:bg-rose-50 cursor-pointer"
                                >
                                  <Trash2 className="h-4 w-4" />
                                </button>
                              )}
                            </div>

                            <div className="space-y-1.5">
                              {ram.itens.map((itemText, iIdx) => (
                                <div key={iIdx} className="flex items-center gap-1.5">
                                  <Input
                                    value={itemText}
                                    placeholder="Item curto e simples..."
                                    onChange={(e) => {
                                      const next = [...draftMapa.ramificacoes]
                                      const nextItems = [...next[rIdx].itens]
                                      nextItems[iIdx] = e.target.value
                                      next[rIdx] = { ...next[rIdx], itens: nextItems }
                                      setDraftMapa({ ...draftMapa, ramificacoes: next })
                                    }}
                                    className="h-8 text-xs bg-white"
                                  />
                                  {ram.itens.length > 1 && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        const next = [...draftMapa.ramificacoes]
                                        next[rIdx] = {
                                          ...next[rIdx],
                                          itens: next[rIdx].itens.filter((_, j) => j !== iIdx),
                                        }
                                        setDraftMapa({ ...draftMapa, ramificacoes: next })
                                      }}
                                      className="rounded p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                                    >
                                      <X className="h-3.5 w-3.5" />
                                    </button>
                                  )}
                                </div>
                              ))}
                              <button
                                type="button"
                                onClick={() => {
                                  const next = [...draftMapa.ramificacoes]
                                  next[rIdx] = { ...next[rIdx], itens: [...next[rIdx].itens, ''] }
                                  setDraftMapa({ ...draftMapa, ramificacoes: next })
                                }}
                                className="text-[11px] font-semibold text-blue-700 hover:underline cursor-pointer"
                              >
                                + Adicionar item
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    </>
                  )}

                  {draftTipo === 'folha_exercicio' && draftFolha && (
                    <>
                      <div>
                        <Label htmlFor="fe-titulo">Título da folha</Label>
                        <Input
                          id="fe-titulo"
                          value={draftFolha.titulo}
                          onChange={(e) =>
                            setDraftFolha({ ...draftFolha, titulo: e.target.value })
                          }
                        />
                      </div>
                      <div>
                        <Label htmlFor="fe-sub">Subtítulo acolhedor</Label>
                        <Input
                          id="fe-sub"
                          value={draftFolha.subtitulo_acolhedor}
                          onChange={(e) =>
                            setDraftFolha({ ...draftFolha, subtitulo_acolhedor: e.target.value })
                          }
                        />
                      </div>
                      <div>
                        <Label htmlFor="fe-instr">Instrução simples</Label>
                        <Textarea
                          id="fe-instr"
                          rows={3}
                          value={draftFolha.instrucao_simples}
                          onChange={(e) =>
                            setDraftFolha({ ...draftFolha, instrucao_simples: e.target.value })
                          }
                        />
                      </div>

                      <div className="space-y-2">
                        <Label>Passo a passo prático</Label>
                        {draftFolha.passos_praticos.map((passo, idx) => (
                          <div key={idx} className="flex items-center gap-1.5">
                            <Input
                              value={passo}
                              onChange={(e) => {
                                const next = [...draftFolha.passos_praticos]
                                next[idx] = e.target.value
                                setDraftFolha({ ...draftFolha, passos_praticos: next })
                              }}
                              className="h-9 text-xs"
                            />
                            {draftFolha.passos_praticos.length > 1 && (
                              <button
                                type="button"
                                onClick={() =>
                                  setDraftFolha({
                                    ...draftFolha,
                                    passos_praticos: draftFolha.passos_praticos.filter(
                                      (_, i) => i !== idx,
                                    ),
                                  })
                                }
                                className="rounded p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                              >
                                <X className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>
                        ))}
                        <button
                          type="button"
                          onClick={() =>
                            setDraftFolha({
                              ...draftFolha,
                              passos_praticos: [...draftFolha.passos_praticos, ''],
                            })
                          }
                          className="text-xs font-semibold text-blue-700 hover:underline cursor-pointer"
                        >
                          + Adicionar passo
                        </button>
                      </div>

                      <div className="space-y-2">
                        <Label htmlFor="fe-ref-title">Espaço para anotar como foi</Label>
                        <Input
                          id="fe-ref-title"
                          value={draftFolha.espaco_reflexao_titulo}
                          onChange={(e) =>
                            setDraftFolha({
                              ...draftFolha,
                              espaco_reflexao_titulo: e.target.value,
                            })
                          }
                          className="h-9 text-xs font-semibold"
                        />
                        {draftFolha.perguntas_como_foi.map((q, idx) => (
                          <div key={idx} className="flex items-center gap-1.5">
                            <Input
                              value={q}
                              onChange={(e) => {
                                const next = [...draftFolha.perguntas_como_foi]
                                next[idx] = e.target.value
                                setDraftFolha({ ...draftFolha, perguntas_como_foi: next })
                              }}
                              className="h-9 text-xs"
                            />
                            {draftFolha.perguntas_como_foi.length > 1 && (
                              <button
                                type="button"
                                onClick={() =>
                                  setDraftFolha({
                                    ...draftFolha,
                                    perguntas_como_foi: draftFolha.perguntas_como_foi.filter(
                                      (_, i) => i !== idx,
                                    ),
                                  })
                                }
                                className="rounded p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                              >
                                <X className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>
                        ))}
                        <button
                          type="button"
                          onClick={() =>
                            setDraftFolha({
                              ...draftFolha,
                              perguntas_como_foi: [...draftFolha.perguntas_como_foi, ''],
                            })
                          }
                          className="text-xs font-semibold text-blue-700 hover:underline cursor-pointer"
                        >
                          + Adicionar pergunta
                        </button>
                      </div>

                      <div>
                        <Label htmlFor="fe-inc">Frase de incentivo final</Label>
                        <Input
                          id="fe-inc"
                          value={draftFolha.frase_incentivo}
                          onChange={(e) =>
                            setDraftFolha({ ...draftFolha, frase_incentivo: e.target.value })
                          }
                        />
                      </div>
                    </>
                  )}
                </div>

                {/* Coluna Direita: Prévia Visual ao Vivo (como o paciente vai receber) */}
                <div className="space-y-2">
                  <p className="text-xs font-bold uppercase tracking-wide text-slate-500">
                    Prévia visual de como o paciente vai receber
                  </p>
                  <div className="gp-paper-preview rounded-2xl border border-slate-200 bg-white overflow-hidden shadow-xs">
                    <div className="h-2 w-full" style={{ backgroundColor: previewPalette.primary }} />
                    <div className="p-5 space-y-4 text-slate-900">
                      {/* Cabeçalho com personalização do psicólogo */}
                      <div
                        className="flex items-center justify-between gap-3 border-b pb-3"
                        style={{ borderColor: previewPalette.softBorder }}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          {psicologo?.logo_url && (
                            <img
                              src={psicologo.logo_url}
                              alt=""
                              className={cn(
                                'h-9 w-9 object-cover border border-slate-200 shrink-0',
                                normalizeLogoFormato(psicologo.logo_formato) === 'redondo'
                                  ? 'rounded-full'
                                  : 'rounded-lg',
                              )}
                            />
                          )}
                          <div className="min-w-0">
                            <p
                              className="text-xs font-bold truncate"
                              style={{ color: previewPalette.primaryDark }}
                            >
                              {clinicDisplayName}
                            </p>
                            <p className="text-[10px] text-slate-500 truncate">
                              {psicologo?.crp ? `CRP ${psicologo.crp}` : 'Psicologia Clínica'}
                            </p>
                          </div>
                        </div>
                        <span
                          className="rounded-full px-2.5 py-0.5 text-[10px] font-bold shrink-0"
                          style={{
                            backgroundColor: previewPalette.softBg,
                            color: previewPalette.primaryDark,
                            border: `1px solid ${previewPalette.softBorder}`,
                          }}
                        >
                          {draftTipo === 'mapa_mental' ? 'Mapa Mental' : 'Exercício para Casa'}
                        </span>
                      </div>

                      {/* Corpo da prévia: Mapa Mental lúdico com centro, ícones e ramificações ligadas */}
                      {draftTipo === 'mapa_mental' && draftMapa && (() => {
                        const topicIcon = getTopicIconKey(draftTema || draftMapa.titulo)
                        const hasRadialFour = draftMapa.ramificacoes.length >= 3
                        const topBranches = hasRadialFour ? draftMapa.ramificacoes.slice(0, 2) : []
                        const bottomBranches = hasRadialFour
                          ? draftMapa.ramificacoes.slice(2)
                          : draftMapa.ramificacoes

                        const renderBranchCard = (
                          ram: { titulo: string; itens: string[] },
                          idx: number,
                        ) => {
                          const st = BRANCH_PREVIEW_STYLES[idx % BRANCH_PREVIEW_STYLES.length]
                          const iconKey = getBranchIconKey(ram.titulo, idx)
                          return (
                            <div
                              key={idx}
                              className={cn('rounded-2xl border p-3 space-y-1.5 shadow-2xs', st.card)}
                            >
                              <div className="flex items-center gap-2">
                                <span
                                  className={cn(
                                    'flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border bg-white',
                                    st.icon,
                                  )}
                                >
                                  {renderMaterialIcon(iconKey, 'h-3.5 w-3.5')}
                                </span>
                                <p className="text-xs font-bold leading-snug">
                                  {ram.titulo || 'Ramificação'}
                                </p>
                              </div>
                              <ul className="list-disc pl-5 space-y-0.5 text-[11px] leading-snug">
                                {ram.itens
                                  .filter((i) => i.trim())
                                  .map((it, j) => (
                                    <li key={j}>{it}</li>
                                  ))}
                              </ul>
                            </div>
                          )
                        }

                        return (
                          <div className="space-y-2">
                            <div className="text-center space-y-1 pb-1">
                              <h4
                                className="font-display text-base sm:text-lg font-bold leading-snug"
                                style={{ color: previewPalette.primaryDark }}
                              >
                                {draftMapa.titulo || 'Título do Mapa'}
                              </h4>
                              {draftMapa.subtitulo_acolhedor && (
                                <p className="text-[11px] text-slate-600 leading-relaxed">
                                  {draftMapa.subtitulo_acolhedor}
                                </p>
                              )}
                            </div>

                            {/* Desktop / Tablet: desenho radial (2 ramos acima -> conectores -> centro -> conectores -> ramos abaixo) */}
                            {hasRadialFour && (
                              <div className="hidden sm:block">
                                <div className="grid grid-cols-2 gap-3">
                                  {topBranches.map((ram, idx) => renderBranchCard(ram, idx))}
                                </div>
                                <svg
                                  viewBox="0 0 400 34"
                                  className="block w-full h-7 overflow-visible"
                                  aria-hidden="true"
                                >
                                  <path
                                    d="M 100 0 C 100 22, 165 14, 182 34"
                                    fill="none"
                                    stroke={BRANCH_PREVIEW_STYLES[0].dot}
                                    strokeWidth="2.5"
                                    strokeLinecap="round"
                                    opacity="0.7"
                                  />
                                  <path
                                    d="M 300 0 C 300 22, 235 14, 218 34"
                                    fill="none"
                                    stroke={BRANCH_PREVIEW_STYLES[1].dot}
                                    strokeWidth="2.5"
                                    strokeLinecap="round"
                                    opacity="0.7"
                                  />
                                  <circle cx="100" cy="3" r="3.5" fill={BRANCH_PREVIEW_STYLES[0].dot} />
                                  <circle cx="300" cy="3" r="3.5" fill={BRANCH_PREVIEW_STYLES[1].dot} />
                                </svg>
                              </div>
                            )}

                            {/* Nó central destacado com ícone do tema */}
                            <div className="flex justify-center">
                              <div
                                className="rounded-full p-1"
                                style={{
                                  backgroundColor: previewPalette.softBg,
                                  border: `1.5px solid ${previewPalette.softBorder}`,
                                }}
                              >
                                <div
                                  className="inline-flex items-center gap-2 rounded-full px-4 py-2 text-center text-xs sm:text-sm font-bold text-white shadow-xs"
                                  style={{ backgroundColor: previewPalette.primary }}
                                >
                                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-white/20">
                                    {renderMaterialIcon(topicIcon, 'h-3.5 w-3.5 text-white')}
                                  </span>
                                  <span>{draftMapa.centro || 'Tema central'}</span>
                                </div>
                              </div>
                            </div>

                            {/* Conectores para os ramos inferiores (desktop/tablet) */}
                            <div className="hidden sm:block">
                              <svg
                                viewBox="0 0 400 34"
                                className="block w-full h-7 overflow-visible"
                                aria-hidden="true"
                              >
                                <path
                                  d={
                                    bottomBranches.length === 1
                                      ? 'M 200 0 L 200 34'
                                      : 'M 182 0 C 165 20, 100 12, 100 34'
                                  }
                                  fill="none"
                                  stroke={BRANCH_PREVIEW_STYLES[hasRadialFour ? 2 : 0].dot}
                                  strokeWidth="2.5"
                                  strokeLinecap="round"
                                  opacity="0.7"
                                />
                                {bottomBranches.length > 1 && (
                                  <>
                                    <path
                                      d="M 218 0 C 235 20, 300 12, 300 34"
                                      fill="none"
                                      stroke={BRANCH_PREVIEW_STYLES[hasRadialFour ? 3 : 1].dot}
                                      strokeWidth="2.5"
                                      strokeLinecap="round"
                                      opacity="0.7"
                                    />
                                    <circle
                                      cx="300"
                                      cy="31"
                                      r="3.5"
                                      fill={BRANCH_PREVIEW_STYLES[hasRadialFour ? 3 : 1].dot}
                                    />
                                  </>
                                )}
                                <circle
                                  cx={bottomBranches.length === 1 ? '200' : '100'}
                                  cy="31"
                                  r="3.5"
                                  fill={BRANCH_PREVIEW_STYLES[hasRadialFour ? 2 : 0].dot}
                                />
                              </svg>
                              <div
                                className={cn(
                                  'grid gap-3',
                                  bottomBranches.length === 1 ? 'grid-cols-1' : 'grid-cols-2',
                                )}
                              >
                                {bottomBranches.map((ram, idx) =>
                                  renderBranchCard(ram, hasRadialFour ? idx + 2 : idx),
                                )}
                              </div>
                            </div>

                            {/* Celular: fluxo vertical legível com linha tronco conectando todos os ramos */}
                            <div className="sm:hidden relative pl-5 space-y-2.5 pt-2">
                              <span
                                aria-hidden="true"
                                className="absolute left-2 top-0 bottom-3 w-0.5 rounded-full"
                                style={{ backgroundColor: previewPalette.softBorder }}
                              />
                              {draftMapa.ramificacoes.map((ram, idx) => {
                                const st = BRANCH_PREVIEW_STYLES[idx % BRANCH_PREVIEW_STYLES.length]
                                return (
                                  <div key={idx} className="relative">
                                    <span
                                      aria-hidden="true"
                                      className="absolute -left-3.5 top-5 h-2.5 w-2.5 rounded-full ring-2 ring-white"
                                      style={{ backgroundColor: st.dot }}
                                    />
                                    {renderBranchCard(ram, idx)}
                                  </div>
                                )
                              })}
                            </div>
                          </div>
                        )
                      })()}

                      {/* Corpo da prévia: Folha de Exercício */}
                      {draftTipo === 'folha_exercicio' && draftFolha && (
                        <div className="space-y-3.5">
                          <div>
                            <h4
                              className="font-display text-base sm:text-lg font-bold leading-snug"
                              style={{ color: previewPalette.primaryDark }}
                            >
                              {draftFolha.titulo || 'Minha tarefa da semana'}
                            </h4>
                            {draftFolha.subtitulo_acolhedor && (
                              <p className="mt-0.5 text-[11px] text-slate-600">
                                {draftFolha.subtitulo_acolhedor}
                              </p>
                            )}
                          </div>

                          <div
                            className="rounded-xl p-3 text-xs leading-relaxed"
                            style={{
                              backgroundColor: previewPalette.softBg,
                              border: `1px solid ${previewPalette.softBorder}`,
                            }}
                          >
                            <p
                              className="text-[10px] font-bold uppercase tracking-wide mb-1"
                              style={{ color: previewPalette.primary }}
                            >
                              Como fazer
                            </p>
                            <p className="text-slate-800">{draftFolha.instrucao_simples}</p>
                          </div>

                          {draftFolha.passos_praticos.some((p) => p.trim()) && (
                            <div className="rounded-xl border border-slate-200 p-3 text-xs">
                              <p className="text-[10px] font-bold uppercase tracking-wide text-slate-500 mb-1.5">
                                Passo a passo
                              </p>
                              <ol className="list-decimal pl-4 space-y-1 text-[11px] text-slate-700">
                                {draftFolha.passos_praticos
                                  .filter((p) => p.trim())
                                  .map((p, idx) => (
                                    <li key={idx}>{p}</li>
                                  ))}
                              </ol>
                            </div>
                          )}

                          <div
                            className="rounded-xl p-3"
                            style={{ border: `1px solid ${previewPalette.softBorder}` }}
                          >
                            <p
                              className="text-[10px] font-bold uppercase tracking-wide mb-2"
                              style={{ color: previewPalette.primaryDark }}
                            >
                              Marque os dias feitos
                            </p>
                            <div className="grid grid-cols-7 gap-1 text-center">
                              {draftFolha.dias_checklist.map((dia) => (
                                <div
                                  key={dia}
                                  className="rounded-lg border border-slate-200 bg-slate-50 py-1.5"
                                >
                                  <span className="block text-[10px] font-bold text-slate-600">
                                    {dia}
                                  </span>
                                  <span
                                    className="mx-auto mt-1 block h-4 w-4 rounded-full border-2 bg-white"
                                    style={{ borderColor: previewPalette.primary }}
                                  />
                                </div>
                              ))}
                            </div>
                          </div>

                          <div className="rounded-xl border border-slate-200 p-3 space-y-2">
                            <p className="text-xs font-bold text-slate-800">
                              {draftFolha.espaco_reflexao_titulo}
                            </p>
                            {draftFolha.perguntas_como_foi
                              .filter((q) => q.trim())
                              .map((q, idx) => (
                                <div key={idx} className="space-y-1.5">
                                  <p className="text-[11px] font-medium text-slate-600">{q}</p>
                                  <div className="border-b border-dashed border-slate-300 h-3.5" />
                                </div>
                              ))}
                          </div>

                          {draftFolha.frase_incentivo && (
                            <p
                              className="rounded-lg border-l-4 px-3 py-2 text-[11px] italic"
                              style={{
                                backgroundColor: previewPalette.softBg,
                                borderColor: previewPalette.primary,
                                color: previewPalette.primaryDark,
                              }}
                            >
                              &ldquo;{draftFolha.frase_incentivo}&rdquo;
                            </p>
                          )}
                        </div>
                      )}

                      {/* Rodapé obrigatório discreto + marca GimPsique */}
                      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 text-[10px] text-slate-500">
                        <span>{MATERIAL_DISCLAIMER_FOOTER}</span>
                        <span className="font-semibold text-slate-400">Gerado pelo GimPsique</span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {editorError && (
                <Alert tone="error" title="Não foi possível salvar o material">
                  {editorError}
                </Alert>
              )}

              {/* Barra de ações: Salvar, Baixar PDF, Imprimir, Baixar PNG, Enviar no WhatsApp */}
              <div className="flex flex-col gap-3 border-t border-slate-100 pt-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    type="button"
                    disabled={saving}
                    onClick={() => void handleSaveMaterial()}
                  >
                    {saving ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Salvando...
                      </>
                    ) : (
                      <>
                        <Save className="h-4 w-4" />
                        {editingId ? 'Salvar alterações' : 'Salvar material'}
                      </>
                    )}
                  </Button>

                  <Button
                    type="button"
                    variant="outline"
                    disabled={exportingPdfId === 'editor'}
                    onClick={() =>
                      void handleExportPdf({
                        idKey: 'editor',
                        materialId: editingId,
                        tipo: draftTipo,
                        tema: draftTema,
                        corTema: draftCor,
                        mapa: draftMapa,
                        folha: draftFolha,
                      })
                    }
                  >
                    {exportingPdfId === 'editor' ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <FileDown className="h-4 w-4" />
                    )}
                    Baixar PDF
                  </Button>

                  <Button
                    type="button"
                    variant="outline"
                    disabled={exportingPngId === 'editor'}
                    onClick={() =>
                      void handleExportPng({
                        idKey: 'editor',
                        materialId: editingId,
                        tipo: draftTipo,
                        tema: draftTema,
                        corTema: draftCor,
                        mapa: draftMapa,
                        folha: draftFolha,
                      })
                    }
                  >
                    {exportingPngId === 'editor' ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <ImageDown className="h-4 w-4" />
                    )}
                    Baixar PNG
                  </Button>

                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() =>
                      void handlePrintMaterial({
                        materialId: editingId,
                        tipo: draftTipo,
                        tema: draftTema,
                        corTema: draftCor,
                        mapa: draftMapa,
                        folha: draftFolha,
                      })
                    }
                    title="Abrir visualização pronta para imprimir em A4"
                  >
                    <Printer className="h-4 w-4" />
                    Imprimir
                  </Button>
                </div>

                {!privacyMode && (patientPhone || guardianPhone) && (
                  <div className="flex flex-wrap items-center gap-2">
                    {patientPhone && guardianPhone && (
                      <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-0.5 text-[11px]">
                        <button
                          type="button"
                          onClick={() => setWhatsRecipient('paciente')}
                          className={cn(
                            'rounded-lg px-2 py-1 font-semibold cursor-pointer',
                            effectiveRecipient === 'paciente'
                              ? 'bg-white text-slate-900 shadow-xs'
                              : 'text-slate-500',
                          )}
                        >
                          Paciente
                        </button>
                        <button
                          type="button"
                          onClick={() => setWhatsRecipient('responsavel')}
                          className={cn(
                            'rounded-lg px-2 py-1 font-semibold cursor-pointer',
                            effectiveRecipient === 'responsavel'
                              ? 'bg-white text-slate-900 shadow-xs'
                              : 'text-slate-500',
                          )}
                        >
                          Responsável
                        </button>
                      </div>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        void handleSendWhatsApp({
                          materialId: editingId,
                          tipo: draftTipo,
                          tema: draftTema || 'material de apoio',
                          recipient: effectiveRecipient,
                        })
                      }
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#25D366] px-3.5 py-2 text-xs font-semibold text-white shadow-xs hover:bg-[#1ebe5d] transition-colors cursor-pointer"
                    >
                      <WhatsAppLogo className="h-4 w-4" />
                      Enviar no WhatsApp
                    </button>
                  </div>
                )}
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Histórico de Materiais Salvos / Entregues por Paciente */}
      <Card>
        <CardHeader className="border-b border-slate-100 pb-4">
          <CardTitle className="flex items-center gap-2 text-base sm:text-lg">
            <BookOpen className="h-5 w-5 text-blue-700" />
            Histórico de Materiais do Paciente ({materiais.length})
          </CardTitle>
          <CardDescription>
            Acompanhe os mapas mentais e folhas de exercício preparados e entregues para este
            paciente.
          </CardDescription>
        </CardHeader>

        <CardContent className="pt-5">
          {materiais.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50/70 py-10 px-4 text-center space-y-2">
              <BookOpen className="mx-auto h-9 w-9 text-blue-300" />
              <p className="text-sm font-semibold text-slate-700">
                Nenhum material criado para este paciente ainda
              </p>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                Escolha um modelo pronto acima ou gere um rascunho com IA para criar o primeiro mapa
                mental ou folha de exercício.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {materiais.map((mat) => {
                const parsedMapa = mat.tipo === 'mapa_mental' ? parseMapaMental(mat.conteudo) : null
                const parsedFolha =
                  mat.tipo === 'folha_exercicio' ? parseFolhaExercicio(mat.conteudo) : null

                return (
                  <div
                    key={mat.id}
                    className="rounded-2xl border border-slate-200/80 bg-white p-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between"
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={cn(
                            'font-display text-sm sm:text-base font-bold text-slate-900 truncate',
                            privacyMode && 'text-slate-400 italic select-none',
                          )}
                        >
                          {maskClinicalText(privacyMode, mat.titulo, 'Material de apoio oculto')}
                        </span>
                        <Badge tone="blue">
                          {mat.tipo === 'mapa_mental' ? 'Mapa Mental' : 'Folha de Exercício'}
                        </Badge>
                        <Badge tone="slate">{FAIXA_LABELS[mat.faixa_etaria] ?? mat.faixa_etaria}</Badge>
                        {mat.gerado_por_ia && (
                          <Badge tone="emerald">
                            <Sparkles className="h-3 w-3" />
                            IA
                          </Badge>
                        )}
                        {mat.entregue_em && (
                          <Badge tone="emerald">
                            <CheckCircle2 className="h-3 w-3" />
                            Entregue em {formatShortDatePtBr(mat.entregue_em)}
                          </Badge>
                        )}
                      </div>
                      <p className="text-xs text-slate-500">
                        Tema:{' '}
                        <strong className={cn('text-slate-700', privacyMode && 'italic select-none')}>
                          {maskClinicalText(privacyMode, mat.tema, 'Tema oculto')}
                        </strong>{' '}
                        • Criado em {formatShortDatePtBr(mat.created_at)}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={exportingPdfId === mat.id}
                        onClick={() =>
                          void handleExportPdf({
                            idKey: mat.id,
                            materialId: mat.id,
                            tipo: mat.tipo,
                            tema: mat.tema,
                            corTema: mat.cor_tema,
                            mapa: parsedMapa,
                            folha: parsedFolha,
                          })
                        }
                      >
                        {exportingPdfId === mat.id ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <FileDown className="h-3.5 w-3.5" />
                        )}
                        PDF
                      </Button>

                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={exportingPngId === mat.id}
                        onClick={() =>
                          void handleExportPng({
                            idKey: mat.id,
                            materialId: mat.id,
                            tipo: mat.tipo,
                            tema: mat.tema,
                            corTema: mat.cor_tema,
                            mapa: parsedMapa,
                            folha: parsedFolha,
                          })
                        }
                      >
                        {exportingPngId === mat.id ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Download className="h-3.5 w-3.5" />
                        )}
                        PNG
                      </Button>

                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        title="Abrir tela de impressão"
                        onClick={() =>
                          void handlePrintMaterial({
                            materialId: mat.id,
                            tipo: mat.tipo,
                            tema: mat.tema,
                            corTema: mat.cor_tema,
                            mapa: parsedMapa,
                            folha: parsedFolha,
                          })
                        }
                      >
                        <Printer className="h-3.5 w-3.5" />
                      </Button>

                      {!privacyMode && (patientPhone || guardianPhone) && (
                        <button
                          type="button"
                          onClick={() =>
                            void handleSendWhatsApp({
                              materialId: mat.id,
                              tipo: mat.tipo,
                              tema: mat.tema,
                              recipient: effectiveRecipient,
                            })
                          }
                          className="inline-flex items-center gap-1 rounded-xl bg-emerald-50 border border-emerald-200 px-2.5 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 transition-colors cursor-pointer"
                        >
                          <WhatsAppLogo variant="color" className="h-3.5 w-3.5" />
                          WhatsApp
                        </button>
                      )}

                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={() => handleEditSaved(mat)}
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                        Editar
                      </Button>

                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={() => void handleDeleteSaved(mat)}
                        className="text-rose-600 hover:bg-rose-50 hover:text-rose-700"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
