import { useEffect, useState } from 'react'
import {
  AlertTriangle,
  Building2,
  CalendarCheck2,
  Check,
  Copy,
  ExternalLink,
  Globe,
  MapPin,
  Plus,
  Save,
  ShieldAlert,
  Video,
  X,
} from 'lucide-react'
import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Badge, Card, CardContent } from '@/components/ui/card'
import { Input, Label, Select, Textarea } from '@/components/ui/input'
import { emitToast } from '@/contexts/ToastContext'
import { humanizeErrorMessage } from '@/lib/errorMessages'
import { neon } from '@/lib/neon'
import {
  buildPublicProfileDisplayUrl,
  buildPublicProfileUrl,
  ESPECIALIDADES_SUGERIDAS,
  sanitizePublicProfileSlug,
} from '@/lib/paginaPublica'
import { cn } from '@/lib/utils'
import type { ConsultorioEndereco, Psicologo } from '@/types/database'

interface PaginaPublicaSectionProps {
  psicologo: Psicologo
  nomeAtual: string
  crpAtual: string
  abordagemAtual: string
  cidadeUfAtual: string
  agendamentoAtivoAtual: boolean
  agendamentoSlugAtual: string
  onUpdated: () => Promise<void> | void
}

const MAX_BIO_CHARS = 600
const MAX_ESPECIALIDADES = 10

export function PaginaPublicaSection({
  psicologo,
  nomeAtual,
  crpAtual,
  abordagemAtual,
  cidadeUfAtual,
  agendamentoAtivoAtual,
  agendamentoSlugAtual,
  onUpdated,
}: PaginaPublicaSectionProps) {
  const [consultorioEnderecos, setConsultorioEnderecos] = useState<ConsultorioEndereco[]>([])
  const [ativa, setAtiva] = useState<boolean>(Boolean(psicologo.pagina_publica_ativa))
  const [slugInput, setSlugInput] = useState<string>(
    psicologo.pagina_publica_slug ||
      sanitizePublicProfileSlug(psicologo.agendamento_slug || psicologo.nome || '') ||
      '',
  )
  const [bio, setBio] = useState<string>(psicologo.pagina_publica_bio ?? '')
  const [especialidades, setEspecialidades] = useState<string[]>(
    Array.isArray(psicologo.pagina_publica_especialidades)
      ? psicologo.pagina_publica_especialidades
      : [],
  )
  const [novaEspecialidade, setNovaEspecialidade] = useState('')
  const [mostrarAbordagem, setMostrarAbordagem] = useState<boolean>(
    psicologo.pagina_publica_mostrar_abordagem !== false,
  )
  const [cidade, setCidade] = useState<string>(
    psicologo.pagina_publica_cidade ?? psicologo.cidade_uf ?? '',
  )
  const [atendimentoOnline, setAtendimentoOnline] = useState<boolean>(
    psicologo.pagina_publica_atendimento_online !== false,
  )
  const [atendimentoPresencial, setAtendimentoPresencial] = useState<boolean>(
    Boolean(psicologo.pagina_publica_atendimento_presencial),
  )
  const [mostrarEnderecoConsultorio, setMostrarEnderecoConsultorio] = useState<boolean>(
    Boolean(psicologo.pagina_publica_mostrar_endereco_consultorio),
  )
  const [enderecoConsultorioId, setEnderecoConsultorioId] = useState<string>(
    psicologo.pagina_publica_endereco_consultorio_id ?? '',
  )

  const [saving, setSaving] = useState(false)
  const [toggling, setToggling] = useState(false)
  const [savedPulse, setSavedPulse] = useState(false)
  const [copied, setCopied] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [infoMsg, setInfoMsg] = useState<string | null>(null)

  const bloqueadaAdmin = Boolean(psicologo.pagina_publica_bloqueada_admin)
  const enderecosAtivos = consultorioEnderecos

  useEffect(() => {
    let active = true
    async function loadEnderecos() {
      const { data } = await neon
        .from('consultorio_enderecos')
        .select('*')
        .eq('psicologo_id', psicologo.id)
        .order('is_principal', { ascending: false })
      if (active && Array.isArray(data)) {
        setConsultorioEnderecos(data as ConsultorioEndereco[])
      }
    }
    void loadEnderecos()
    return () => {
      active = false
    }
  }, [psicologo.id])

  useEffect(() => {
    setAtiva(Boolean(psicologo.pagina_publica_ativa) && !psicologo.pagina_publica_bloqueada_admin)
    setSlugInput(
      psicologo.pagina_publica_slug ||
        sanitizePublicProfileSlug(psicologo.agendamento_slug || psicologo.nome || '') ||
        '',
    )
    setBio(psicologo.pagina_publica_bio ?? '')
    setEspecialidades(
      Array.isArray(psicologo.pagina_publica_especialidades)
        ? psicologo.pagina_publica_especialidades
        : [],
    )
    setMostrarAbordagem(psicologo.pagina_publica_mostrar_abordagem !== false)
    setCidade(psicologo.pagina_publica_cidade ?? psicologo.cidade_uf ?? '')
    setAtendimentoOnline(psicologo.pagina_publica_atendimento_online !== false)
    setAtendimentoPresencial(Boolean(psicologo.pagina_publica_atendimento_presencial))
    setMostrarEnderecoConsultorio(Boolean(psicologo.pagina_publica_mostrar_endereco_consultorio))
    setEnderecoConsultorioId(psicologo.pagina_publica_endereco_consultorio_id ?? '')
  }, [
    psicologo.id,
    psicologo.pagina_publica_ativa,
    psicologo.pagina_publica_bloqueada_admin,
    psicologo.pagina_publica_slug,
    psicologo.pagina_publica_bio,
    psicologo.pagina_publica_especialidades,
    psicologo.pagina_publica_mostrar_abordagem,
    psicologo.pagina_publica_cidade,
    psicologo.pagina_publica_atendimento_online,
    psicologo.pagina_publica_atendimento_presencial,
    psicologo.pagina_publica_mostrar_endereco_consultorio,
    psicologo.pagina_publica_endereco_consultorio_id,
    psicologo.agendamento_slug,
    psicologo.nome,
    psicologo.cidade_uf,
  ])

  const nomeEfetivo = (nomeAtual || psicologo.nome || '').trim()
  const crpEfetivo = (crpAtual || psicologo.crp || '').trim()
  const faltandoObrigatorios = !nomeEfetivo || !crpEfetivo

  function toggleEspecialidade(label: string) {
    setEspecialidades((prev) => {
      if (prev.includes(label)) {
        return prev.filter((item) => item !== label)
      }
      if (prev.length >= MAX_ESPECIALIDADES) return prev
      return [...prev, label]
    })
  }

  function handleAddCustomEspecialidade() {
    const clean = novaEspecialidade.trim().slice(0, 60)
    if (!clean) return
    if (especialidades.some((e) => e.toLowerCase() === clean.toLowerCase())) {
      setNovaEspecialidade('')
      return
    }
    if (especialidades.length >= MAX_ESPECIALIDADES) {
      setError(`Você pode listar até ${MAX_ESPECIALIDADES} especialidades ou áreas de atuação.`)
      return
    }
    setEspecialidades((prev) => [...prev, clean])
    setNovaEspecialidade('')
    setError(null)
  }

  async function resolveUniqueSlug(desiredRaw: string): Promise<string> {
    const base = desiredRaw.trim() || nomeEfetivo || 'psicologia'
    const { data, error: rpcErr } = await neon.rpc('resolver_slug_pagina_publica', {
      p_slug_desejado: base,
    })
    if (rpcErr || typeof data !== 'string' || !data.trim()) {
      if (rpcErr) console.error('[GimPsique PaginaPublica] Erro ao reservar endereço:', rpcErr)
      throw new Error(
        'Não consegui validar o endereço da sua página agora. Tente de novo em instantes. Se continuar, fale com o suporte.',
      )
    }
    return data.trim().toLowerCase()
  }

  async function persistPublicPage(nextAtiva: boolean, isQuickToggle = false) {
    if (bloqueadaAdmin && nextAtiva) {
      setError(
        'Sua página pública foi suspensa pela administração. Fale com o suporte para mais detalhes.',
      )
      return
    }

    if (nextAtiva && faltandoObrigatorios) {
      setError(
        'Para ligar sua página pública, preencha seu Nome completo e seu número de CRP na seção Perfil e salve suas configurações.',
      )
      return
    }

    if (nextAtiva && !atendimentoOnline && !atendimentoPresencial) {
      setError('Escolha pelo menos uma modalidade para mostrar na página (online ou presencial).')
      return
    }

    if (isQuickToggle) setToggling(true)
    else setSaving(true)

    setError(null)
    setInfoMsg(null)

    try {
      let resolvedSlug = psicologo.pagina_publica_slug || ''
      const desiredInput = slugInput.trim() || psicologo.agendamento_slug || nomeEfetivo
      if (nextAtiva || desiredInput) {
        resolvedSlug = await resolveUniqueSlug(desiredInput)
      }

      const selectedOfficeId =
        mostrarEnderecoConsultorio &&
        enderecoConsultorioId &&
        enderecosAtivos.some((e) => e.id === enderecoConsultorioId)
          ? enderecoConsultorioId
          : null

      const { error: updateErr } = await neon
        .from('psicologos')
        .update({
          pagina_publica_ativa: nextAtiva,
          pagina_publica_slug: resolvedSlug || null,
          pagina_publica_bio: bio.trim().slice(0, MAX_BIO_CHARS) || null,
          pagina_publica_especialidades: especialidades,
          pagina_publica_mostrar_abordagem: mostrarAbordagem,
          pagina_publica_cidade: (cidade.trim() || cidadeUfAtual.trim()).slice(0, 100) || null,
          pagina_publica_atendimento_online: atendimentoOnline,
          pagina_publica_atendimento_presencial: atendimentoPresencial,
          pagina_publica_mostrar_endereco_consultorio:
            mostrarEnderecoConsultorio && Boolean(selectedOfficeId),
          pagina_publica_endereco_consultorio_id: selectedOfficeId,
        })
        .eq('id', psicologo.id)

      if (updateErr) {
        console.error('[GimPsique PaginaPublica] Erro ao salvar página pública:', updateErr)
        throw new Error(
          'Não consegui salvar sua página pública agora. Tente de novo em instantes. Se continuar, fale com o suporte.',
        )
      }

      setAtiva(nextAtiva)
      if (resolvedSlug) {
        if (
          slugInput.trim() &&
          sanitizePublicProfileSlug(slugInput.trim()) !== resolvedSlug &&
          nextAtiva
        ) {
          setInfoMsg(
            `Esse nome já estava em uso por outro profissional, então reservamos ${buildPublicProfileDisplayUrl(resolvedSlug)} para você.`,
          )
        }
        setSlugInput(resolvedSlug)
      }

      setSavedPulse(true)
      window.setTimeout(() => setSavedPulse(false), 600)

      if (isQuickToggle) {
        emitToast(
          nextAtiva
            ? 'Página pública ativada e no ar.'
            : 'Página pública desligada. Ela já saiu do ar.',
          nextAtiva ? 'success' : 'info',
        )
      } else {
        emitToast('Página pública salva com sucesso.')
      }

      await onUpdated()
    } catch (err) {
      setError(
        humanizeErrorMessage(
          err,
          'Não consegui salvar sua página pública agora. Tente de novo em instantes. Se continuar, fale com o suporte.',
        ),
      )
    } finally {
      setSaving(false)
      setToggling(false)
    }
  }

  async function handleCopyUrl() {
    const activeSlug = psicologo.pagina_publica_slug || sanitizePublicProfileSlug(slugInput)
    if (!activeSlug) return
    try {
      await navigator.clipboard.writeText(buildPublicProfileUrl(activeSlug))
      setCopied(true)
      emitToast('Link da página pública copiado.')
      window.setTimeout(() => setCopied(false), 2200)
    } catch {
      setError('Não foi possível copiar o link automaticamente.')
    }
  }

  const slugExibicao = psicologo.pagina_publica_slug || sanitizePublicProfileSlug(slugInput)
  const linkCompleto = slugExibicao ? buildPublicProfileUrl(slugExibicao) : ''
  const linkBonito = slugExibicao ? buildPublicProfileDisplayUrl(slugExibicao) : ''

  return (
    <div className="space-y-4">
      {bloqueadaAdmin && (
        <Alert tone="error" title="Página pública suspensa pela administração">
          <p className="text-xs sm:text-sm">
            Sua página pública foi retirada do ar pela equipe do GimPsique.
            {psicologo.pagina_publica_bloqueio_motivo
              ? ` Motivo informado: ${psicologo.pagina_publica_bloqueio_motivo}`
              : ' Entre em contato com o suporte caso precise regularizar e reativar.'}
          </p>
        </Alert>
      )}

      {error && (
        <Alert tone="error" title="Atenção">
          {error}
        </Alert>
      )}

      {infoMsg && (
        <Alert tone="info" title="Endereço ajustado automaticamente">
          {infoMsg}
        </Alert>
      )}

      {/* Cartão principal: ligar/desligar + endereço da página */}
      <Card className="border-slate-200/90 bg-white">
        <CardContent className="p-5 space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-sm font-bold text-slate-900">
                  Publicar minha página no GimPsique
                </p>
                {ativa && !bloqueadaAdmin ? (
                  <Badge tone="emerald">No ar</Badge>
                ) : (
                  <Badge tone="slate">Desligada</Badge>
                )}
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">
                Mostra apenas sua foto, nome, CRP, especialidades, apresentação curta, cidade ou
                atendimento online e botão para agendar. Nenhum dado de paciente, agenda interna,
                prontuário ou financeiro aparece aqui. Desligou, sai do ar na hora.
              </p>
            </div>

            <button
              type="button"
              role="switch"
              aria-checked={ativa && !bloqueadaAdmin}
              aria-label="Ligar ou desligar página pública do psicólogo"
              disabled={toggling || saving || bloqueadaAdmin}
              onClick={() => void persistPublicPage(!ativa, true)}
              className={cn(
                'relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors duration-200 cursor-pointer',
                'disabled:cursor-not-allowed disabled:opacity-50',
                ativa && !bloqueadaAdmin ? 'bg-blue-700' : 'bg-slate-300',
              )}
            >
              <span
                className={cn(
                  'inline-block h-5 w-5 rounded-full bg-white shadow-sm transition-transform duration-200',
                  ativa && !bloqueadaAdmin ? 'translate-x-6' : 'translate-x-1',
                )}
              />
            </button>
          </div>

          {faltandoObrigatorios && (
            <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50/80 p-3 text-xs text-amber-900">
              <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-amber-700" />
              <span>
                Nome completo e CRP são obrigatórios na página pública. Preencha ambos na seção{' '}
                <strong>Perfil</strong> acima e salve suas configurações antes de ligar a página.
              </span>
            </div>
          )}

          {/* Endereço da página */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-12 sm:items-end pt-1 border-t border-slate-100">
            <div className="sm:col-span-7">
              <Label htmlFor="cfg-pagina-slug">Endereço da sua página</Label>
              <div className="flex items-center rounded-xl border border-slate-200 bg-slate-50/70 focus-within:border-blue-600 focus-within:bg-white focus-within:ring-4 focus-within:ring-blue-100 transition-all">
                <span className="pl-3.5 pr-1 text-xs sm:text-sm font-medium text-slate-500 select-none shrink-0">
                  gimpsique.com.br/
                </span>
                <input
                  id="cfg-pagina-slug"
                  type="text"
                  value={slugInput}
                  disabled={saving || bloqueadaAdmin}
                  onChange={(e) => setSlugInput(e.target.value)}
                  placeholder="seu-nome"
                  className="h-11 w-full min-w-0 bg-transparent pr-3.5 text-sm font-medium text-slate-900 focus:outline-none"
                />
              </div>
              <p className="mt-1 text-[11px] text-slate-500">
                Se outro profissional já usar o mesmo nome, o sistema coloca um número no final
                automaticamente, sem quebrar o endereço de ninguém.
              </p>
            </div>

            <div className="sm:col-span-5 flex flex-wrap items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={!slugExibicao}
                onClick={() => void handleCopyUrl()}
                className="flex-1 sm:flex-none"
              >
                {copied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                {copied ? 'Copiado' : 'Copiar link'}
              </Button>
              {ativa && !bloqueadaAdmin && linkCompleto && (
                <a
                  href={`/${encodeURIComponent(slugExibicao)}`}
                  target="_blank"
                  rel="noreferrer"
                  className="flex-1 sm:flex-none"
                >
                  <Button type="button" variant="secondary" size="sm" className="w-full">
                    <ExternalLink className="h-3.5 w-3.5" />
                    Abrir página
                  </Button>
                </a>
              )}
            </div>
          </div>

          {ativa && !bloqueadaAdmin && linkBonito && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50/70 px-3.5 py-2.5 text-xs text-emerald-900">
              <span className="inline-flex items-center gap-1.5 font-medium break-all">
                <Globe className="h-3.5 w-3.5 shrink-0 text-emerald-700" />
                Sua página está no ar em <strong>{linkBonito}</strong>
              </span>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Conteúdo exibido na página pública */}
      <Card className="border-slate-200/90 bg-white">
        <CardContent className="p-5 space-y-5">
          <div>
            <Label htmlFor="cfg-pagina-bio">Apresentação curta</Label>
            <Textarea
              id="cfg-pagina-bio"
              rows={4}
              maxLength={MAX_BIO_CHARS}
              disabled={saving || bloqueadaAdmin}
              value={bio}
              onChange={(e) => setBio(e.target.value.slice(0, MAX_BIO_CHARS))}
              placeholder="Escreva em poucas linhas sobre sua formação, como funciona seu atendimento e quem você costuma atender."
            />
            <div className="mt-1 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
              <span>
                Dica: mantenha uma apresentação ética e acolhedora, sem prometer cura, resultados ou
                colocar promoções.
              </span>
              <span>
                {bio.length}/{MAX_BIO_CHARS}
              </span>
            </div>
          </div>

          {/* Abordagem e especialidades */}
          <div className="space-y-3 border-t border-slate-100 pt-4">
            <label className="flex items-center gap-2.5 text-sm text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={mostrarAbordagem}
                disabled={saving || bloqueadaAdmin}
                onChange={(e) => setMostrarAbordagem(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-blue-700 focus:ring-blue-600"
              />
              <span>
                Mostrar minha abordagem terapêutica
                {abordagemAtual ? ` (${abordagemAtual})` : ''}
              </span>
            </label>

            <div>
              <Label>Especialidades e áreas de atuação (opcional, até {MAX_ESPECIALIDADES})</Label>
              <div className="flex flex-wrap gap-1.5 mb-2.5">
                {ESPECIALIDADES_SUGERIDAS.map((esp) => {
                  const selected = especialidades.includes(esp)
                  return (
                    <button
                      key={esp}
                      type="button"
                      disabled={saving || bloqueadaAdmin}
                      onClick={() => toggleEspecialidade(esp)}
                      className={cn(
                        'rounded-xl border px-3 py-1.5 text-xs font-medium transition-all duration-150 cursor-pointer',
                        selected
                          ? 'border-blue-600 bg-blue-50 text-blue-800'
                          : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-50',
                      )}
                    >
                      {selected ? '✓ ' : '+ '}
                      {esp}
                    </button>
                  )
                })}
              </div>

              {especialidades.some(
                (item) => !(ESPECIALIDADES_SUGERIDAS as readonly string[]).includes(item),
              ) && (
                <div className="flex flex-wrap gap-1.5 mb-2.5">
                  {especialidades
                    .filter(
                      (item) => !(ESPECIALIDADES_SUGERIDAS as readonly string[]).includes(item),
                    )
                    .map((custom) => (
                      <span
                        key={custom}
                        className="inline-flex items-center gap-1 rounded-xl border border-blue-200 bg-blue-50 px-2.5 py-1 text-xs font-medium text-blue-800"
                      >
                        {custom}
                        <button
                          type="button"
                          onClick={() => toggleEspecialidade(custom)}
                          aria-label={`Remover ${custom}`}
                          className="rounded p-0.5 hover:bg-blue-100 cursor-pointer"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </span>
                    ))}
                </div>
              )}

              <div className="flex gap-2">
                <Input
                  value={novaEspecialidade}
                  disabled={saving || bloqueadaAdmin || especialidades.length >= MAX_ESPECIALIDADES}
                  onChange={(e) => setNovaEspecialidade(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault()
                      handleAddCustomEspecialidade()
                    }
                  }}
                  placeholder="Adicionar outra área (ex.: Psicologia perinatal)"
                />
                <Button
                  type="button"
                  variant="outline"
                  disabled={
                    saving ||
                    bloqueadaAdmin ||
                    !novaEspecialidade.trim() ||
                    especialidades.length >= MAX_ESPECIALIDADES
                  }
                  onClick={handleAddCustomEspecialidade}
                >
                  <Plus className="h-4 w-4" />
                  Adicionar
                </Button>
              </div>
            </div>
          </div>

          {/* Modalidade e localização segura */}
          <div className="space-y-4 border-t border-slate-100 pt-4">
            <div className="space-y-2">
              <p className="text-sm font-medium text-slate-700">Modalidades exibidas na página</p>
              <div className="flex flex-wrap gap-4">
                <label className="inline-flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={atendimentoOnline}
                    disabled={saving || bloqueadaAdmin}
                    onChange={(e) => setAtendimentoOnline(e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300 text-blue-700 focus:ring-blue-600"
                  />
                  <Video className="h-4 w-4 text-blue-600" />
                  Atendimento online
                </label>

                <label className="inline-flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={atendimentoPresencial}
                    disabled={saving || bloqueadaAdmin}
                    onChange={(e) => setAtendimentoPresencial(e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300 text-blue-700 focus:ring-blue-600"
                  />
                  <Building2 className="h-4 w-4 text-slate-500" />
                  Atendimento presencial
                </label>
              </div>
            </div>

            <div>
              <Label htmlFor="cfg-pagina-cidade">
                Cidade ou bairro para exibir (opcional)
              </Label>
              <div className="relative">
                <MapPin className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <Input
                  id="cfg-pagina-cidade"
                  value={cidade}
                  disabled={saving || bloqueadaAdmin}
                  onChange={(e) => setCidade(e.target.value.slice(0, 100))}
                  placeholder="Ex.: São Paulo, SP ou Pinheiros, São Paulo"
                  className="pl-10"
                />
              </div>
              <p className="mt-1 text-[11px] text-slate-500">
                Para sua segurança, nunca informe endereço residencial aqui. Cidade, bairro ou
                atendimento online já bastam.
              </p>
            </div>

            {enderecosAtivos.length > 0 && (
              <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5 space-y-3">
                <label className="flex items-start gap-2.5 text-xs sm:text-sm text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={mostrarEnderecoConsultorio}
                    disabled={saving || bloqueadaAdmin}
                    onChange={(e) => {
                      const next = e.target.checked
                      setMostrarEnderecoConsultorio(next)
                      if (next && !enderecoConsultorioId && enderecosAtivos[0]) {
                        setEnderecoConsultorioId(enderecosAtivos[0].id)
                      }
                    }}
                    className="mt-0.5 h-4 w-4 rounded border-slate-300 text-blue-700 focus:ring-blue-600"
                  />
                  <span>
                    <strong>Quero mostrar o endereço completo do meu consultório</strong> (opcional,
                    só aparece se você marcar esta opção)
                  </span>
                </label>

                {mostrarEnderecoConsultorio && (
                  <div>
                    <Label htmlFor="cfg-pagina-consultorio">Consultório exibido na página</Label>
                    <Select
                      id="cfg-pagina-consultorio"
                      value={enderecoConsultorioId}
                      disabled={saving || bloqueadaAdmin}
                      onChange={(e) => setEnderecoConsultorioId(e.target.value)}
                    >
                      <option value="">Selecione um consultório cadastrado</option>
                      {enderecosAtivos.map((end) => (
                        <option key={end.id} value={end.id}>
                          {end.nome_local} ({end.endereco_completo})
                        </option>
                      ))}
                    </Select>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Integração com botão de agendar */}
          <div className="rounded-xl border border-blue-100 bg-blue-50/50 p-3.5 text-xs text-slate-700 flex items-start gap-2.5">
            {agendamentoAtivoAtual && agendamentoSlugAtual ? (
              <>
                <CalendarCheck2 className="h-4 w-4 shrink-0 mt-0.5 text-blue-700" />
                <span>
                  O botão <strong>Agendar consulta</strong> na sua página pública já leva direto
                  para seu agendamento online ativo (<code>/agendar/{agendamentoSlugAtual}</code>).
                </span>
              </>
            ) : (
              <>
                <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5 text-amber-600" />
                <span>
                  Seu agendamento online está desligado no momento. Ligue-o na seção{' '}
                  <strong>Agenda</strong> para ativar o botão <strong>Agendar consulta</strong> na
                  sua página pública.
                </span>
              </>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-slate-100">
            <Button
              type="button"
              loading={saving}
              confirmed={savedPulse}
              disabled={saving || toggling || bloqueadaAdmin}
              onClick={() => void persistPublicPage(ativa, false)}
            >
              <Save className="h-4 w-4" />
              Salvar página pública
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
