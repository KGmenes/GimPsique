import { useRef, useState } from 'react'
import {
  Camera,
  Check,
  Home,
  Image as ImageIcon,
  Loader2,
  Moon,
  Palette,
  RotateCcw,
  Sun,
  Trash2,
  Type,
  Upload,
} from 'lucide-react'
import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Badge, Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input, Label } from '@/components/ui/input'
import { processSquareImageUpload } from '@/lib/imageUpload'
import {
  ACCENT_PALETTE_LIST,
  formatChavePixTipoLabel,
  getAccentPalette,
} from '@/lib/personalizacao'
import { cn, getInitials } from '@/lib/utils'
import type {
  CorPrincipal,
  LogoFormato,
  TamanhoFonte,
  TelaInicial,
  TemaSistema,
} from '@/types/database'

export interface PersonalizacaoDraftState {
  logoUrl: string | null
  logoFormato: LogoFormato
  corPrincipal: CorPrincipal
  clinicaNome: string
  tema: TemaSistema
  fotoUrl: string | null
  tamanhoFonte: TamanhoFonte
  telaInicial: TelaInicial
}

interface PersonalizacaoSectionProps {
  value: PersonalizacaoDraftState
  profissionalNome: string
  profissionalCrp: string
  assinaturaUrl: string | null
  chavePix: string
  chavePixTipo: string
  disabled?: boolean
  resetting?: boolean
  onChange: (patch: Partial<PersonalizacaoDraftState>) => void
  onResetToDefault: () => Promise<void>
}

export function PersonalizacaoSection({
  value,
  profissionalNome,
  profissionalCrp,
  assinaturaUrl,
  chavePix,
  chavePixTipo,
  disabled = false,
  resetting = false,
  onChange,
  onResetToDefault,
}: PersonalizacaoSectionProps) {
  const logoInputRef = useRef<HTMLInputElement | null>(null)
  const fotoInputRef = useRef<HTMLInputElement | null>(null)

  const [uploadingLogo, setUploadingLogo] = useState(false)
  const [uploadingFoto, setUploadingFoto] = useState(false)
  const [uploadError, setUploadError] = useState<string | null>(null)
  const [confirmResetOpen, setConfirmResetOpen] = useState(false)

  const palette = getAccentPalette(value.corPrincipal)
  const previewBrandTitle = value.clinicaNome.trim() || profissionalNome.trim() || 'Seu Consultório'
  const profDisplay = profissionalNome.trim() || 'Psicólogo(a)'
  const initials = getInitials(profDisplay)
  const isDarkPreview = value.tema === 'escuro'

  async function handleUploadLogo(file: File | null | undefined) {
    if (!file) return
    setUploadError(null)
    setUploadingLogo(true)
    try {
      const dataUrl = await processSquareImageUpload(file, {
        size: 256,
        preserveTransparency: true,
      })
      onChange({ logoUrl: dataUrl })
    } catch (err) {
      setUploadError(
        err instanceof Error ? err.message : 'Não foi possível carregar o logo selecionado.',
      )
    } finally {
      setUploadingLogo(false)
      if (logoInputRef.current) logoInputRef.current.value = ''
    }
  }

  async function handleUploadFoto(file: File | null | undefined) {
    if (!file) return
    setUploadError(null)
    setUploadingFoto(true)
    try {
      const dataUrl = await processSquareImageUpload(file, {
        size: 256,
        preserveTransparency: false,
      })
      onChange({ fotoUrl: dataUrl })
    } catch (err) {
      setUploadError(
        err instanceof Error ? err.message : 'Não foi possível carregar a foto selecionada.',
      )
    } finally {
      setUploadingFoto(false)
      if (fotoInputRef.current) fotoInputRef.current.value = ''
    }
  }

  async function handleConfirmReset() {
    setConfirmResetOpen(false)
    await onResetToDefault()
  }

  return (
    <Card>
      <CardHeader className="border-b border-slate-100 pb-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <CardTitle className="flex items-center gap-2 text-base sm:text-lg">
              <Palette className="h-5 w-5 text-blue-700" />
              Personalização e Conforto Visual
            </CardTitle>
            <CardDescription>
              Personalize logo, cor principal, tema, foto de perfil, tamanho da letra e tela
              inicial — exclusivo da sua conta, mantendo a marca GimPsique sempre presente
            </CardDescription>
          </div>

          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={disabled || resetting}
            onClick={() => setConfirmResetOpen(true)}
          >
            {resetting ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                Restaurando...
              </>
            ) : (
              <>
                <RotateCcw className="h-3.5 w-3.5" />
                Voltar ao padrão GimPsique
              </>
            )}
          </Button>
        </div>
      </CardHeader>

      <CardContent className="pt-6 space-y-6">
        {uploadError && (
          <Alert tone="error" title="Imagem não aceita">
            {uploadError}
          </Alert>
        )}

        {confirmResetOpen && (
          <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4 space-y-3">
            <p className="text-sm font-bold text-amber-950">
              Restaurar toda a personalização para o padrão GimPsique?
            </p>
            <p className="text-xs text-amber-900/90">
              Isso vai remover logo, nome da clínica, foto de perfil e voltar a cor para Azul
              GimPsique, tema claro, letra normal e tela inicial no Dashboard. Seus pacientes,
              prontuários, agenda e financeiro não serão alterados.
            </p>
            <div className="flex flex-wrap justify-end gap-2">
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => setConfirmResetOpen(false)}
              >
                Cancelar
              </Button>
              <Button
                type="button"
                size="sm"
                variant="danger"
                onClick={() => void handleConfirmReset()}
              >
                Sim, voltar ao padrão
              </Button>
            </div>
          </div>
        )}

        {/* Linha 1: Logo + Nome da Clínica + Foto do Psicólogo */}
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          {/* Logo do psicólogo / clínica */}
          <div className="rounded-2xl border border-slate-200/80 bg-slate-50/50 p-4 space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <div>
                <p className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                  <ImageIcon className="h-4 w-4 text-blue-700" />
                  Logo do psicólogo / clínica
                </p>
                <p className="text-[11px] text-slate-500">
                  PNG ou JPG (até 2 MB) • aparece no menu, recibos e PDFs
                </p>
              </div>
              {value.logoUrl && (
                <button
                  type="button"
                  disabled={disabled || uploadingLogo}
                  onClick={() => onChange({ logoUrl: null })}
                  className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-rose-600 hover:bg-rose-50 cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Remover
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-4">
              <div
                className={cn(
                  'flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden border border-slate-200 bg-white shadow-xs',
                  value.logoFormato === 'redondo' ? 'rounded-full' : 'rounded-2xl',
                )}
              >
                {value.logoUrl ? (
                  <img
                    src={value.logoUrl}
                    alt="Logo do consultório"
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <img
                    src="/brand/logo-icon.png"
                    alt="Logo padrão GimPsique"
                    className="h-10 w-10 object-contain opacity-80"
                  />
                )}
              </div>

              <div className="space-y-2 flex-1 min-w-[180px]">
                <input
                  ref={logoInputRef}
                  type="file"
                  accept=".png,.jpg,.jpeg,image/png,image/jpeg"
                  className="hidden"
                  onChange={(e) => void handleUploadLogo(e.target.files?.[0])}
                />
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={disabled || uploadingLogo}
                  onClick={() => logoInputRef.current?.click()}
                >
                  {uploadingLogo ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      Processando...
                    </>
                  ) : (
                    <>
                      <Upload className="h-3.5 w-3.5" />
                      {value.logoUrl ? 'Trocar logo' : 'Enviar logo'}
                    </>
                  )}
                </Button>

                <div className="flex items-center gap-1.5">
                  <span className="text-[11px] font-medium text-slate-500">Corte:</span>
                  {(
                    [
                      { id: 'quadrado', label: 'Quadrado' },
                      { id: 'redondo', label: 'Redondo' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      disabled={disabled}
                      onClick={() => onChange({ logoFormato: opt.id })}
                      className={cn(
                        'rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer',
                        value.logoFormato === opt.id
                          ? 'bg-blue-700 text-white'
                          : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-100',
                      )}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="pt-1">
              <Label htmlFor="cfg-pers-clinica">Nome da clínica / consultório (opcional)</Label>
              <Input
                id="cfg-pers-clinica"
                placeholder="Ex.: Clínica Mente Leve (vazio = usa seu nome)"
                value={value.clinicaNome}
                onChange={(e) => onChange({ clinicaNome: e.target.value })}
                disabled={disabled}
              />
            </div>
          </div>

          {/* Foto do psicólogo + Conforto visual (Tema, Letra, Tela inicial) */}
          <div className="rounded-2xl border border-slate-200/80 bg-slate-50/50 p-4 space-y-4">
            {/* Foto do psicólogo */}
            <div className="flex items-center justify-between gap-2">
              <div>
                <p className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                  <Camera className="h-4 w-4 text-blue-700" />
                  Foto do psicólogo
                </p>
                <p className="text-[11px] text-slate-500">
                  PNG ou JPG (até 2 MB) • aparece redonda no menu e no seu perfil
                </p>
              </div>
              {value.fotoUrl && (
                <button
                  type="button"
                  disabled={disabled || uploadingFoto}
                  onClick={() => onChange({ fotoUrl: null })}
                  className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-rose-600 hover:bg-rose-50 cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Remover
                </button>
              )}
            </div>

            <div className="flex items-center gap-4">
              <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-full border-2 border-white shadow-sm bg-blue-700 text-white text-sm font-bold">
                {value.fotoUrl ? (
                  <img
                    src={value.fotoUrl}
                    alt="Foto de perfil"
                    className="h-full w-full object-cover"
                  />
                ) : (
                  initials
                )}
              </div>

              <div>
                <input
                  ref={fotoInputRef}
                  type="file"
                  accept=".png,.jpg,.jpeg,image/png,image/jpeg"
                  className="hidden"
                  onChange={(e) => void handleUploadFoto(e.target.files?.[0])}
                />
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={disabled || uploadingFoto}
                  onClick={() => fotoInputRef.current?.click()}
                >
                  {uploadingFoto ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      Processando...
                    </>
                  ) : (
                    <>
                      <Camera className="h-3.5 w-3.5" />
                      {value.fotoUrl ? 'Trocar foto' : 'Enviar foto'}
                    </>
                  )}
                </Button>
              </div>
            </div>

            {/* Tema claro / escuro */}
            <div className="border-t border-slate-200/70 pt-3.5 space-y-2">
              <p className="text-xs font-bold text-slate-800">Tema do sistema</p>
              <div className="grid grid-cols-2 gap-2">
                {(
                  [
                    { id: 'claro', label: 'Tema claro', icon: Sun },
                    { id: 'escuro', label: 'Tema escuro', icon: Moon },
                  ] as const
                ).map((item) => {
                  const Icon = item.icon
                  const active = value.tema === item.id
                  return (
                    <button
                      key={item.id}
                      type="button"
                      disabled={disabled}
                      onClick={() => onChange({ tema: item.id })}
                      className={cn(
                        'flex items-center justify-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold transition-all cursor-pointer',
                        active
                          ? 'border-blue-600 bg-blue-700 text-white shadow-xs'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50',
                      )}
                    >
                      <Icon className="h-4 w-4" />
                      {item.label}
                    </button>
                  )
                })}
              </div>
            </div>

            {/* Tamanho da letra + Tela inicial */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 pt-1">
              <div className="space-y-1.5">
                <p className="text-xs font-bold text-slate-800 flex items-center gap-1">
                  <Type className="h-3.5 w-3.5 text-blue-700" />
                  Tamanho da letra
                </p>
                <div className="grid grid-cols-3 gap-1.5">
                  {(
                    [
                      { id: 'pequeno', label: 'Pequeno' },
                      { id: 'normal', label: 'Normal' },
                      { id: 'grande', label: 'Grande' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      disabled={disabled}
                      onClick={() => onChange({ tamanhoFonte: opt.id })}
                      className={cn(
                        'rounded-lg border px-2 py-1.5 text-[11px] font-semibold transition-colors cursor-pointer',
                        value.tamanhoFonte === opt.id
                          ? 'border-blue-600 bg-blue-700 text-white'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50',
                      )}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <p className="text-xs font-bold text-slate-800 flex items-center gap-1">
                  <Home className="h-3.5 w-3.5 text-blue-700" />
                  Tela inicial ao entrar
                </p>
                <div className="grid grid-cols-3 gap-1.5">
                  {(
                    [
                      { id: 'dashboard', label: 'Dashboard' },
                      { id: 'agenda', label: 'Agenda' },
                      { id: 'pacientes', label: 'Pacientes' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      disabled={disabled}
                      onClick={() => onChange({ telaInicial: opt.id })}
                      className={cn(
                        'rounded-lg border px-2 py-1.5 text-[11px] font-semibold transition-colors cursor-pointer',
                        value.telaInicial === opt.id
                          ? 'border-blue-600 bg-blue-700 text-white'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50',
                      )}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Paleta de cores principal (6 opções curadas) */}
        <div className="space-y-2.5">
          <div>
            <p className="text-sm font-bold text-slate-900">Cor principal do sistema</p>
            <p className="text-xs text-slate-500">
              Cores testadas para manter leitura confortável em botões, menus, gráficos e documentos
            </p>
          </div>

          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
            {ACCENT_PALETTE_LIST.map((item) => {
              const selected = value.corPrincipal === item.id
              return (
                <button
                  key={item.id}
                  type="button"
                  disabled={disabled}
                  onClick={() => onChange({ corPrincipal: item.id })}
                  className={cn(
                    'flex flex-col items-start gap-2 rounded-2xl border p-3 text-left transition-all cursor-pointer',
                    selected
                      ? 'border-slate-900 bg-white ring-2 ring-slate-300 shadow-xs'
                      : 'border-slate-200 bg-white hover:border-slate-300',
                  )}
                >
                  <div className="flex w-full items-center justify-between">
                    <span
                      className="flex h-7 w-7 items-center justify-center rounded-full shadow-xs"
                      style={{ backgroundColor: item.swatch }}
                    >
                      {selected && <Check className="h-4 w-4 text-white" />}
                    </span>
                    {selected && <Badge tone="blue">Ativa</Badge>}
                  </div>
                  <div>
                    <p className="text-xs font-bold text-slate-900 leading-tight">{item.label}</p>
                    <p className="text-[10px] text-slate-500 mt-0.5 leading-snug">
                      {item.description}
                    </p>
                  </div>
                </button>
              )
            })}
          </div>
        </div>

        {/* Prévia ao vivo: Topo do Sistema + Recibo de Exemplo */}
        <div className="space-y-3 border-t border-slate-100 pt-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-sm font-bold text-slate-900">Prévia ao vivo (antes de salvar)</p>
              <p className="text-xs text-slate-500">
                Veja como ficam o topo do sistema e um recibo de exemplo com suas escolhas
              </p>
            </div>
            <Badge tone="slate">
              {value.tema === 'escuro' ? 'Tema escuro' : 'Tema claro'} • Fonte {value.tamanhoFonte}
            </Badge>
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {/* Prévia 1: Topo e Menu do Sistema */}
            <div
              className="rounded-2xl border overflow-hidden shadow-xs"
              style={{
                backgroundColor: isDarkPreview ? '#0b1120' : '#f8fafc',
                borderColor: isDarkPreview ? '#243249' : '#e2e8f0',
              }}
            >
              <div
                className="flex items-center justify-between gap-3 px-4 py-3 border-b"
                style={{
                  backgroundColor: isDarkPreview ? '#111a2e' : '#ffffff',
                  borderColor: isDarkPreview ? '#243249' : '#e2e8f0',
                }}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  {value.logoUrl ? (
                    <img
                      src={value.logoUrl}
                      alt="Prévia do logo"
                      className={cn(
                        'h-9 w-9 shrink-0 object-cover border border-slate-200',
                        value.logoFormato === 'redondo' ? 'rounded-full' : 'rounded-xl',
                      )}
                    />
                  ) : (
                    <img
                      src="/brand/logo-icon.png"
                      alt="GimPsique"
                      className="h-8 w-8 shrink-0 object-contain"
                    />
                  )}
                  <div className="min-w-0">
                    <p
                      className="text-xs font-bold truncate"
                      style={{ color: isDarkPreview ? '#f1f5f9' : '#0f172a' }}
                    >
                      {previewBrandTitle}
                    </p>
                    <p
                      className="text-[10px] truncate"
                      style={{ color: isDarkPreview ? '#94a3b8' : '#64748b' }}
                    >
                      por GimPsique
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <span
                    className="rounded-lg px-2.5 py-1 text-[10px] font-semibold text-white"
                    style={{ backgroundColor: palette.primary }}
                  >
                    + Nova Sessão
                  </span>
                  <div
                    className="flex h-7 w-7 items-center justify-center overflow-hidden rounded-full text-[10px] font-bold text-white"
                    style={{ backgroundColor: palette.primary }}
                  >
                    {value.fotoUrl ? (
                      <img
                        src={value.fotoUrl}
                        alt="Foto perfil"
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      initials
                    )}
                  </div>
                </div>
              </div>

              <div className="p-4 space-y-2.5">
                <div className="flex items-center gap-2">
                  <span
                    className="rounded-lg px-2.5 py-1 text-[11px] font-semibold text-white"
                    style={{ backgroundColor: palette.primary }}
                  >
                    {value.telaInicial === 'agenda'
                      ? 'Agenda'
                      : value.telaInicial === 'pacientes'
                        ? 'Pacientes'
                        : 'Dashboard'}
                  </span>
                  <span
                    className="rounded-lg px-2.5 py-1 text-[11px] font-medium"
                    style={{ color: isDarkPreview ? '#94a3b8' : '#475569' }}
                  >
                    Financeiro
                  </span>
                  <span
                    className="rounded-lg px-2.5 py-1 text-[11px] font-medium"
                    style={{ color: isDarkPreview ? '#94a3b8' : '#475569' }}
                  >
                    Configurações
                  </span>
                </div>

                <div
                  className="rounded-xl border p-3 flex items-center justify-between gap-2"
                  style={{
                    backgroundColor: isDarkPreview ? '#111a2e' : '#ffffff',
                    borderColor: isDarkPreview ? '#243249' : '#e2e8f0',
                  }}
                >
                  <div>
                    <p
                      className="text-[11px] font-semibold"
                      style={{ color: isDarkPreview ? '#e2e8f0' : '#0f172a' }}
                    >
                      Próximo atendimento — 14:00
                    </p>
                    <p
                      className="text-[10px]"
                      style={{ color: isDarkPreview ? '#94a3b8' : '#64748b' }}
                    >
                      Sessão online • 50 min
                    </p>
                  </div>
                  <span
                    className="rounded-full px-2 py-0.5 text-[10px] font-semibold"
                    style={{
                      backgroundColor: isDarkPreview ? 'rgba(255,255,255,0.08)' : palette.softBg,
                      color: isDarkPreview ? palette.chartStrokeDark : palette.primary,
                    }}
                  >
                    Confirmada
                  </span>
                </div>

                <div className="flex items-center justify-between pt-1 text-[10px] text-slate-400">
                  <span>Prévia do topo e navegação</span>
                  <span className="font-semibold">GimPsique • sempre visível</span>
                </div>
              </div>
            </div>

            {/* Prévia 2: Recibo em PDF de Exemplo (sempre folha branca) */}
            <div className="gp-paper-preview rounded-2xl border border-slate-200 bg-white overflow-hidden shadow-xs text-slate-900">
              <div
                className="h-2 w-full"
                style={{
                  background: `linear-gradient(90deg, ${palette.primaryDark}, ${palette.primary}, ${palette.primaryLight})`,
                }}
              />
              <div className="p-4 space-y-3">
                <div className="flex items-center justify-between gap-2 border-b border-slate-200 pb-2.5">
                  <div className="flex items-center gap-2 min-w-0">
                    {value.logoUrl ? (
                      <img
                        src={value.logoUrl}
                        alt="Logo recibo"
                        className={cn(
                          'h-8 w-8 shrink-0 object-cover border border-slate-200',
                          value.logoFormato === 'redondo' ? 'rounded-full' : 'rounded-lg',
                        )}
                      />
                    ) : (
                      <img
                        src="/brand/logo-icon.png"
                        alt="GimPsique"
                        className="h-7 w-7 shrink-0 object-contain"
                      />
                    )}
                    <div className="min-w-0">
                      <p
                        className="text-xs font-bold truncate"
                        style={{ color: palette.primaryDark }}
                      >
                        {previewBrandTitle}
                      </p>
                      <p className="text-[10px] text-slate-500 truncate">
                        {profDisplay}
                        {profissionalCrp ? ` • CRP ${profissionalCrp}` : ''}
                      </p>
                    </div>
                  </div>
                  <span
                    className="rounded-full px-2 py-0.5 text-[10px] font-semibold shrink-0"
                    style={{
                      backgroundColor: palette.softBg,
                      color: palette.primary,
                      border: `1px solid ${palette.softBorder}`,
                    }}
                  >
                    Recibo
                  </span>
                </div>

                <div className="flex items-center justify-between rounded-xl bg-slate-50 border border-slate-200 px-3 py-2">
                  <div>
                    <p className="text-[9px] uppercase tracking-wider text-slate-500">
                      Valor Recebido
                    </p>
                    <p className="text-base font-extrabold" style={{ color: palette.primary }}>
                      R$ 180,00
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-[9px] uppercase tracking-wider text-slate-500">Paciente</p>
                    <p className="text-[11px] font-semibold text-slate-800">Maria Exemplo</p>
                  </div>
                </div>

                {chavePix.trim() && (
                  <div className="rounded-lg bg-slate-50 border border-slate-200 px-2.5 py-1.5 text-[10px] text-slate-700">
                    <strong>Chave Pix ({formatChavePixTipoLabel(chavePixTipo)}):</strong>{' '}
                    <span className="font-mono">{chavePix.trim()}</span>
                  </div>
                )}

                <div className="pt-1 text-center">
                  {assinaturaUrl && (
                    <img
                      src={assinaturaUrl}
                      alt="Prévia assinatura"
                      className="mx-auto mb-1 max-h-10 object-contain"
                    />
                  )}
                  <div className="mx-auto w-36 border-t border-slate-300 pt-1">
                    <p className="text-[10px] font-bold text-slate-800">{profDisplay}</p>
                    {profissionalCrp && (
                      <p className="text-[9px] text-slate-500">CRP {profissionalCrp}</p>
                    )}
                  </div>
                </div>

                <div className="flex items-center justify-between border-t border-slate-100 pt-2 text-[9px] text-slate-400">
                  <span>Gerado pelo GimPsique</span>
                  <span>Sigilo profissional — CFP</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  )
}
