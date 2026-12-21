import { useEffect, useState } from 'react'
import QRCode from 'qrcode'
import {
  AlertTriangle,
  Check,
  Copy,
  Download,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  RefreshCw,
  Shield,
  ShieldCheck,
  Smartphone,
} from 'lucide-react'
import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Badge, Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input, Label, Select } from '@/components/ui/input'
import { useAuth } from '@/contexts/AuthContext'
import {
  alterarSenhaAutenticado,
  confirmarAtivacao2FA,
  desativar2FA,
  DESLOGAR_INATIVIDADE_OPTIONS,
  formatManualSecretDisplay,
  iniciarAtivacao2FA,
  obterSegurancaInatividade,
  salvarSegurancaInatividade,
  TRANCA_INATIVIDADE_OPTIONS,
} from '@/lib/accountSecurity'
import { INATIVIDADE_PREFS_CHANGED_EVENT } from '@/lib/inactivityPolicy'

export function SegurancaContaSection() {
  const { psicologo, user, refreshProfile, twoFactorStatus, refreshTwoFactorStatus } = useAuth()

  const normalizedEmail = (psicologo?.email || user?.email || '').trim().toLowerCase()
  const isSuperAdmin =
    psicologo?.role === 'super_admin' || normalizedEmail === 'gimeneskevin@gmail.com'

  // 1. Tranca automática e deslogar por inatividade (salvos direto no servidor via /api/auth-security)
  const [trancaMinutos, setTrancaMinutos] = useState<number>(() => {
    const raw = Number(psicologo?.tranca_inatividade_minutos ?? 15)
    return [0, 5, 10, 15, 30].includes(raw) ? raw : 15
  })
  const [deslogarMinutos, setDeslogarMinutos] = useState<number>(() => {
    const raw = Number(psicologo?.deslogar_inatividade_minutos ?? 0)
    return [0, 15, 30, 60, 120].includes(raw) ? raw : 0
  })
  const [savingTranca, setSavingTranca] = useState(false)
  const [trancaNotice, setTrancaNotice] = useState<{
    tone: 'success' | 'error'
    text: string
  } | null>(null)

  useEffect(() => {
    if (!psicologo?.id) return
    let cancelled = false
    void obterSegurancaInatividade()
      .then((prefs) => {
        if (cancelled) return
        setTrancaMinutos(prefs.tranca_inatividade_minutos)
        setDeslogarMinutos(prefs.deslogar_inatividade_minutos)
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [psicologo?.id])

  async function handleSaveInatividade(nextLock: number, nextLogout: number) {
    if (!psicologo || savingTranca || isSuperAdmin) return
    // Se ambos ativos e logout <= tranca, ajusta logout para desligado ou avisa com clareza
    let adjustedLogout = nextLogout
    if (nextLock > 0 && adjustedLogout > 0 && adjustedLogout <= nextLock) {
      const nextValid = DESLOGAR_INATIVIDADE_OPTIONS.find((o) => o.value > nextLock)?.value ?? 0
      adjustedLogout = nextValid
    }

    setTrancaMinutos(nextLock)
    setDeslogarMinutos(adjustedLogout)
    setSavingTranca(true)
    setTrancaNotice(null)
    try {
      const saved = await salvarSegurancaInatividade({
        tranca_inatividade_minutos: nextLock,
        deslogar_inatividade_minutos: adjustedLogout,
      })
      setTrancaMinutos(saved.tranca_inatividade_minutos)
      setDeslogarMinutos(saved.deslogar_inatividade_minutos)
      window.dispatchEvent(new CustomEvent(INATIVIDADE_PREFS_CHANGED_EVENT, { detail: saved }))
      await refreshProfile()
      const parts: string[] = []
      parts.push(
        saved.tranca_inatividade_minutos === 0
          ? 'Tranca de tela desligada'
          : `Tranca em ${saved.tranca_inatividade_minutos} min`,
      )
      parts.push(
        saved.deslogar_inatividade_minutos === 0
          ? 'deslogar automático desligado'
          : `deslogar de vez em ${saved.deslogar_inatividade_minutos} min`,
      )
      setTrancaNotice({
        tone: 'success',
        text: `Preferência salva na sua conta: ${parts.join(' • ')}.`,
      })
    } catch (err) {
      setTrancaNotice({
        tone: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'Não foi possível salvar a configuração de inatividade agora.',
      })
    } finally {
      setSavingTranca(false)
    }
  }

  // 2. Verificação em duas etapas (2FA)
  const [setupOpen, setSetupOpen] = useState(false)
  const [setupLoading, setSetupLoading] = useState(false)
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null)
  const [manualSecret, setManualSecret] = useState('')
  const [copiedSecret, setCopiedSecret] = useState(false)
  const [setupCode, setSetupCode] = useState('')
  const [confirmingSetup, setConfirmingSetup] = useState(false)
  const [recoveryCodes, setRecoveryCodes] = useState<string[] | null>(null)
  const [copiedCodes, setCopiedCodes] = useState(false)
  const [disableOpen, setDisableOpen] = useState(false)
  const [disablePassword, setDisablePassword] = useState('')
  const [disabling2fa, setDisabling2fa] = useState(false)
  const [twoFactorNotice, setTwoFactorNotice] = useState<{
    tone: 'success' | 'error'
    text: string
  } | null>(null)

  async function handleStart2FASetup(forcarNovo = false) {
    if (setupLoading) return
    setSetupLoading(true)
    setTwoFactorNotice(null)
    setRecoveryCodes(null)
    try {
      const res = await iniciarAtivacao2FA({ forcarNovo })
      const dataUrl = await QRCode.toDataURL(res.otpauthUrl, {
        scale: 8,
        margin: 4,
        errorCorrectionLevel: 'M',
        color: { dark: '#000000', light: '#ffffff' },
      })
      setQrDataUrl(dataUrl)
      setManualSecret(res.manualSecret)
      if (forcarNovo) {
        setTwoFactorNotice({
          tone: 'success',
          text: 'Novo QR Code gerado! Escaneie o novo código ou copie a nova chave manual no aplicativo autenticador.',
        })
      }
      setSetupOpen(true)
    } catch (err) {
      setTwoFactorNotice({
        tone: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'Não foi possível iniciar a ativação da verificação em duas etapas.',
      })
    } finally {
      setSetupLoading(false)
    }
  }

  async function handleConfirm2FASetup() {
    if (confirmingSetup) return
    const clean = setupCode.replace(/\D/g, '')
    if (clean.length !== 6) {
      setTwoFactorNotice({
        tone: 'error',
        text: 'Digite o código de 6 dígitos exibido no seu aplicativo autenticador.',
      })
      return
    }
    setConfirmingSetup(true)
    setTwoFactorNotice(null)
    try {
      const res = await confirmarAtivacao2FA(clean)
      setRecoveryCodes(res.recoveryCodes)
      setQrDataUrl(null)
      setManualSecret('')
      setSetupCode('')
      setSetupOpen(false)
      await refreshTwoFactorStatus()
      setTwoFactorNotice({
        tone: 'success',
        text: 'Verificação em duas etapas ativada! Guarde seus códigos de recuperação em local seguro.',
      })
    } catch (err) {
      setTwoFactorNotice({
        tone: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'Código inválido. Verifique a hora do celular e tente novamente.',
      })
    } finally {
      setConfirmingSetup(false)
    }
  }

  async function handleDisable2FA() {
    if (disabling2fa || !disablePassword) return
    setDisabling2fa(true)
    setTwoFactorNotice(null)
    try {
      await desativar2FA(disablePassword)
      setDisablePassword('')
      setDisableOpen(false)
      setRecoveryCodes(null)
      await refreshTwoFactorStatus()
      setTwoFactorNotice({
        tone: 'success',
        text: 'Verificação em duas etapas desativada. Você pode reativá-la quando quiser.',
      })
    } catch (err) {
      setTwoFactorNotice({
        tone: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'Não foi possível desativar a verificação em duas etapas.',
      })
    } finally {
      setDisabling2fa(false)
    }
  }

  function handleCopySecret() {
    if (!manualSecret) return
    void navigator.clipboard.writeText(manualSecret).then(() => {
      setCopiedSecret(true)
      window.setTimeout(() => setCopiedSecret(false), 2000)
    })
  }

  function handleCopyRecoveryCodes() {
    if (!recoveryCodes) return
    void navigator.clipboard.writeText(recoveryCodes.join('\n')).then(() => {
      setCopiedCodes(true)
      window.setTimeout(() => setCopiedCodes(false), 2500)
    })
  }

  function handleDownloadRecoveryCodes() {
    if (!recoveryCodes) return
    const text = [
      'GimPsique — Códigos de recuperação (2FA)',
      'Cada código pode ser usado apenas uma vez. Guarde em local seguro.',
      '',
      ...recoveryCodes,
      '',
    ].join('\n')
    const blob = new Blob([text], { type: 'text/plain;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = 'gimpsique-codigos-recuperacao-2fa.txt'
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    URL.revokeObjectURL(url)
  }

  // 3. Alterar senha
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmNewPassword, setConfirmNewPassword] = useState('')
  const [showPasswords, setShowPasswords] = useState(false)
  const [savingPassword, setSavingPassword] = useState(false)
  const [passwordNotice, setPasswordNotice] = useState<{
    tone: 'success' | 'error'
    text: string
  } | null>(null)

  async function handleAlterarSenha() {
    if (savingPassword) return
    setPasswordNotice(null)

    if (!currentPassword) {
      setPasswordNotice({ tone: 'error', text: 'Digite sua senha atual.' })
      return
    }
    const minLen = isSuperAdmin ? 12 : 9
    if (newPassword.length < minLen) {
      setPasswordNotice({
        tone: 'error',
        text: isSuperAdmin
          ? 'Na conta de administrador, a nova senha deve ter pelo menos 12 caracteres, com maiúscula, minúscula, número e símbolo.'
          : 'A nova senha deve ter pelo menos 9 caracteres, misturando letras e números.',
      })
      return
    }
    if (newPassword !== confirmNewPassword) {
      setPasswordNotice({
        tone: 'error',
        text: 'A confirmação da nova senha não confere.',
      })
      return
    }

    setSavingPassword(true)
    try {
      const res = await alterarSenhaAutenticado({
        currentPassword,
        newPassword,
      })
      setCurrentPassword('')
      setNewPassword('')
      setConfirmNewPassword('')
      await Promise.all([refreshProfile(), refreshTwoFactorStatus()])
      setPasswordNotice({
        tone: 'success',
        text: res.message || 'Senha atualizada com sucesso!',
      })
    } catch (err) {
      setPasswordNotice({
        tone: 'error',
        text: err instanceof Error ? err.message : 'Não foi possível alterar sua senha agora.',
      })
    } finally {
      setSavingPassword(false)
    }
  }

  const twoFactorActive = Boolean(twoFactorStatus?.twoFactorAtivo)
  const twoFactorMandatory = Boolean(twoFactorStatus?.twoFactorObrigatorio || isSuperAdmin)

  return (
    <div className="space-y-5">
      {/* 1. Tranca automática por inatividade */}
      <Card className="border-slate-200/90 bg-white">
        <CardHeader className="border-b border-slate-100 pb-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <CardTitle className="flex items-center gap-2 text-base">
              <Lock className="h-4.5 w-4.5 text-blue-700" />
              Proteção por inatividade (tranca e saída automática)
            </CardTitle>
            <Badge tone={isSuperAdmin ? 'blue' : trancaMinutos === 0 && deslogarMinutos === 0 ? 'slate' : 'blue'}>
              {isSuperAdmin
                ? 'Obrigatório: 5 min tranca · 10 min sai'
                : trancaMinutos === 0 && deslogarMinutos === 0
                  ? 'Desligada'
                  : `${trancaMinutos > 0 ? `Tranca ${trancaMinutos}m` : 'Sem tranca'}${deslogarMinutos > 0 ? ` · Sai ${deslogarMinutos}m` : ''}`}
            </Badge>
          </div>
          <CardDescription>
            Protege prontuários e dados na tela se você se afastar do computador ou do celular sem
            sair da conta
          </CardDescription>
        </CardHeader>

        <CardContent className="pt-5 space-y-4">
          {trancaNotice && (
            <Alert
              tone={trancaNotice.tone === 'success' ? 'success' : 'error'}
              title={trancaNotice.tone === 'success' ? 'Configuração salva' : 'Atenção'}
            >
              {trancaNotice.text}
            </Alert>
          )}

          {isSuperAdmin ? (
            <Alert tone="info" title="Proteção obrigatória da conta de administrador">
              Na conta principal de administração, esta proteção fica sempre ativa e não pode ser
              desligada: <strong>5 minutos</strong> sem mexer tranca a tela (pede a senha para
              continuar sem perder o trabalho) e <strong>10 minutos</strong> sem mexer desloga de
              vez (exigindo e-mail, senha e verificação em duas etapas do começo). Fechar e abrir o
              navegador também encerra a sessão administrativa.
            </Alert>
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <Label htmlFor="cfg-tranca-inatividade">Trancar tela automaticamente após</Label>
                <Select
                  id="cfg-tranca-inatividade"
                  value={String(trancaMinutos)}
                  onChange={(e) => void handleSaveInatividade(Number(e.target.value), deslogarMinutos)}
                  disabled={savingTranca}
                  className="bg-white"
                >
                  {TRANCA_INATIVIDADE_OPTIONS.map((opt) => (
                    <option key={opt.value} value={String(opt.value)}>
                      {opt.label}
                    </option>
                  ))}
                </Select>
                <p className="mt-1 text-[11px] text-slate-500">
                  Pede só a senha para voltar sem perder nada do que digitou.
                </p>
              </div>

              <div>
                <Label htmlFor="cfg-deslogar-inatividade">
                  Deslogar de vez após tempo maior parado (opcional)
                </Label>
                <Select
                  id="cfg-deslogar-inatividade"
                  value={String(deslogarMinutos)}
                  onChange={(e) => void handleSaveInatividade(trancaMinutos, Number(e.target.value))}
                  disabled={savingTranca}
                  className="bg-white"
                >
                  {DESLOGAR_INATIVIDADE_OPTIONS.map((opt) => (
                    <option
                      key={opt.value}
                      value={String(opt.value)}
                      disabled={opt.value > 0 && trancaMinutos > 0 && opt.value <= trancaMinutos}
                    >
                      {opt.label}
                    </option>
                  ))}
                </Select>
                <p className="mt-1 text-[11px] text-slate-500">
                  {savingTranca
                    ? 'Salvando preferência na sua conta...'
                    : 'Encerra a sessão completa na máquina e exige novo login.'}
                </p>
              </div>
            </div>
          )}

          <ul className="space-y-1.5 rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5 text-xs text-slate-600">
            <li>
              • <strong>Aviso calmo 1 minuto antes:</strong> qualquer toque, clique ou tecla
              cancela a tranca.
            </li>
            <li>
              • <strong>Nada do que você digitou se perde:</strong> ao digitar sua senha, você
              volta exatamente para a mesma tela e texto.
            </li>
            <li>
              • <strong>Respeita o Cantinho Lúdico:</strong> nunca tranca no meio de um jogo —
              espera você sair do jogo.
            </li>
            <li>
              • <strong>Trocar de aba ou bloquear o celular:</strong> ao voltar depois do tempo
              escolhido, a tela pede sua senha.
            </li>
          </ul>

          {isSuperAdmin && (
            <Alert tone="info" title="Regra da conta de administrador">
              Na área <strong>/admin</strong>, a tranca automática é fixa em{' '}
              <strong>5 minutos</strong> e não pode ser desligada. A opção acima vale para o uso
              comum das telas clínicas.
            </Alert>
          )}
        </CardContent>
      </Card>

      {/* 2. Verificação em duas etapas (2FA) */}
      <Card className="border-slate-200/90 bg-white">
        <CardHeader className="border-b border-slate-100 pb-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <CardTitle className="flex items-center gap-2 text-base">
              <Smartphone className="h-4.5 w-4.5 text-blue-700" />
              Verificação em duas etapas (2FA)
            </CardTitle>
            <div className="flex items-center gap-2">
              {twoFactorMandatory && <Badge tone="blue">Obrigatória no admin</Badge>}
              <Badge tone={twoFactorActive ? 'emerald' : 'slate'}>
                {twoFactorActive ? 'Ativa' : 'Desativada'}
              </Badge>
            </div>
          </div>
          <CardDescription>
            Adiciona um código de 6 dígitos gerado no seu aplicativo autenticador (Google
            Authenticator, Authy, Microsoft Authenticator) a cada login
          </CardDescription>
        </CardHeader>

        <CardContent className="pt-5 space-y-4">
          {twoFactorNotice && (
            <Alert
              tone={twoFactorNotice.tone === 'success' ? 'success' : 'error'}
              title={twoFactorNotice.tone === 'success' ? 'Tudo certo' : 'Atenção'}
            >
              {twoFactorNotice.text}
            </Alert>
          )}

          {twoFactorActive ? (
            <div className="space-y-4">
              <div className="flex flex-col gap-3 rounded-2xl border border-emerald-200/80 bg-emerald-50/50 p-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-start gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700">
                    <ShieldCheck className="h-5 w-5" />
                  </div>
                  <div className="space-y-0.5">
                    <p className="text-sm font-bold text-slate-900">
                      Verificação em duas etapas ativa
                    </p>
                    <p className="text-xs text-slate-600 leading-relaxed">
                      Sua conta pede o código de 6 dígitos do aplicativo autenticador a cada login.
                      Códigos de recuperação restantes:{' '}
                      <strong>{twoFactorStatus?.codigosRecuperacaoRestantes ?? 0}</strong>.
                    </p>
                  </div>
                </div>

                {!twoFactorMandatory && !disableOpen && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setDisableOpen(true)
                      setTwoFactorNotice(null)
                    }}
                    className="shrink-0 bg-white"
                  >
                    Desativar 2FA
                  </Button>
                )}
              </div>

              {twoFactorMandatory && (
                <p className="text-xs text-slate-600 flex items-start gap-1.5">
                  <Shield className="h-3.5 w-3.5 text-blue-700 shrink-0 mt-0.5" />
                  <span>
                    A verificação em duas etapas é obrigatória na conta de administrador e não pode
                    ser desativada por aqui. O segredo do aplicativo nunca é exibido novamente após
                    a ativação.
                  </span>
                </p>
              )}

              {!twoFactorMandatory && disableOpen && (
                <div className="rounded-2xl border border-rose-200 bg-rose-50/50 p-4 space-y-3">
                  <p className="text-xs font-semibold text-rose-900">
                    Confirme sua senha atual para desativar a verificação em duas etapas
                  </p>
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                    <Input
                      type="password"
                      placeholder="Digite sua senha atual"
                      value={disablePassword}
                      onChange={(e) => setDisablePassword(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault()
                          void handleDisable2FA()
                        }
                      }}
                      disabled={disabling2fa}
                      className="bg-white sm:max-w-xs"
                    />
                    <div className="flex items-center gap-2">
                      <Button
                        type="button"
                        size="sm"
                        variant="danger"
                        onClick={() => void handleDisable2FA()}
                        disabled={disabling2fa || !disablePassword}
                      >
                        {disabling2fa ? (
                          <>
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            Desativando...
                          </>
                        ) : (
                          'Confirmar desativação'
                        )}
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={() => {
                          setDisableOpen(false)
                          setDisablePassword('')
                        }}
                        disabled={disabling2fa}
                      >
                        Cancelar
                      </Button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-4">
              {!setupOpen ? (
                <div className="flex flex-col gap-3 rounded-2xl border border-slate-200/80 bg-slate-50/70 p-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="space-y-0.5">
                    <p className="text-sm font-bold text-slate-900">
                      {twoFactorMandatory
                        ? 'Ativação pendente na conta de administrador'
                        : 'Proteção extra opcional para sua conta'}
                    </p>
                    <p className="text-xs text-slate-600 leading-relaxed">
                      {twoFactorMandatory
                        ? 'A ativação só vale depois que você confirmar um código de 6 dígitos do aplicativo autenticador. Até lá, sua sessão permanece aberta normalmente.'
                        : 'Ao ativar, você vincula um aplicativo autenticador no celular e recebe 8 códigos de recuperação de uso único caso troque de aparelho.'}
                    </p>
                  </div>
                  <Button
                    type="button"
                    onClick={() => void handleStart2FASetup(false)}
                    disabled={setupLoading}
                    className="shrink-0"
                  >
                    {setupLoading ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Preparando QR Code...
                      </>
                    ) : (
                      <>
                        <ShieldCheck className="h-4 w-4" />
                        Ativar 2FA
                      </>
                    )}
                  </Button>
                </div>
              ) : (
                <div className="rounded-2xl border border-blue-200 bg-blue-50/40 p-4 sm:p-5 space-y-4">
                  <div className="flex flex-col gap-5 sm:flex-row sm:items-start">
                    <div className="flex flex-col items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4 sm:w-80 w-full shrink-0 self-center sm:self-start">
                      {qrDataUrl && (
                        <div
                          className="inline-flex items-center justify-center rounded-xl border border-slate-200 p-3 shadow-2xs max-w-full"
                          style={{ backgroundColor: '#ffffff' }}
                        >
                          <img
                            src={qrDataUrl}
                            alt="QR Code para aplicativo autenticador"
                            className="block h-56 w-56 sm:h-64 sm:w-64 max-w-full aspect-square"
                            style={{ imageRendering: 'pixelated', backgroundColor: '#ffffff' }}
                          />
                        </div>
                      )}
                      {manualSecret && (
                        <div className="w-full space-y-1.5 border-t border-slate-100 pt-2.5">
                          <p className="text-[11px] font-medium text-slate-600 text-center">
                            Chave manual (mesma do QR):
                          </p>
                          <div className="rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2 text-center">
                            <code className="text-xs font-mono font-bold text-slate-900 break-all select-all">
                              {formatManualSecretDisplay(manualSecret)}
                            </code>
                          </div>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={handleCopySecret}
                            className="w-full justify-center bg-white"
                          >
                            {copiedSecret ? (
                              <>
                                <Check className="h-3.5 w-3.5 text-emerald-600" />
                                Chave copiada!
                              </>
                            ) : (
                              <>
                                <Copy className="h-3.5 w-3.5" />
                                Copiar chave manual
                              </>
                            )}
                          </Button>
                        </div>
                      )}
                      <button
                        type="button"
                        onClick={() => void handleStart2FASetup(true)}
                        disabled={setupLoading || confirmingSetup}
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-700 hover:text-blue-900 disabled:opacity-50 cursor-pointer"
                      >
                        <RefreshCw className={`h-3.5 w-3.5 ${setupLoading ? 'animate-spin' : ''}`} />
                        Gerar novo QR Code
                      </button>
                    </div>
                    <div className="flex-1 space-y-3 min-w-0">
                      <p className="text-sm font-bold text-slate-900">
                        1. Escaneie o QR Code no Google Authenticator
                      </p>
                      <p className="text-xs text-slate-600 leading-relaxed">
                        Abra o Google Authenticator (ou Authy / Microsoft Authenticator), toque em{' '}
                        <strong>+</strong> e escaneie o QR Code. Se a câmera falhar, toque em{' '}
                        <strong>Inserir uma chave de configuração</strong> (tipo{' '}
                        <strong>Baseado no horário</strong>) e cole a chave manual exibida logo
                        embaixo do QR.
                      </p>

                      <div className="space-y-1.5 pt-1">
                        <Label htmlFor="cfg-2fa-code">
                          2. Digite o código de 6 dígitos gerado pelo aplicativo
                        </Label>
                        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                          <Input
                            id="cfg-2fa-code"
                            inputMode="numeric"
                            maxLength={6}
                            placeholder="000000"
                            value={setupCode}
                            onChange={(e) => setSetupCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault()
                                void handleConfirm2FASetup()
                              }
                            }}
                            disabled={confirmingSetup}
                            className="bg-white sm:w-44 text-center font-mono text-base tracking-[0.25em]"
                          />
                          <Button
                            type="button"
                            onClick={() => void handleConfirm2FASetup()}
                            disabled={confirmingSetup || setupCode.length !== 6}
                          >
                            {confirmingSetup ? (
                              <>
                                <Loader2 className="h-4 w-4 animate-spin" />
                                Confirmando...
                              </>
                            ) : (
                              'Confirmar e ativar'
                            )}
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            onClick={() => {
                              setSetupOpen(false)
                              setQrDataUrl(null)
                              setManualSecret('')
                              setSetupCode('')
                            }}
                            disabled={confirmingSetup}
                          >
                            Cancelar
                          </Button>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Exibição única dos códigos de recuperação recém-gerados */}
          {recoveryCodes && recoveryCodes.length > 0 && (
            <div className="rounded-2xl border border-amber-300 bg-amber-50/70 p-4 space-y-3">
              <div className="flex items-start gap-2.5">
                <AlertTriangle className="h-4.5 w-4.5 text-amber-700 shrink-0 mt-0.5" />
                <div className="space-y-0.5">
                  <p className="text-sm font-bold text-amber-950">
                    Guarde seus códigos de recuperação agora
                  </p>
                  <p className="text-xs text-amber-900 leading-relaxed">
                    Estes códigos aparecem <strong>somente esta vez</strong>. Cada código vale para
                    um único acesso caso você perca o celular com o autenticador.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {recoveryCodes.map((code) => (
                  <div
                    key={code}
                    className="rounded-lg border border-amber-200 bg-white px-2.5 py-2 text-center font-mono text-xs font-bold text-slate-900"
                  >
                    {code}
                  </div>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={handleCopyRecoveryCodes}
                  className="bg-white"
                >
                  {copiedCodes ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-600" />
                      Copiados!
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      Copiar códigos
                    </>
                  )}
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={handleDownloadRecoveryCodes}
                  className="bg-white"
                >
                  <Download className="h-3.5 w-3.5" />
                  Baixar (.txt)
                </Button>
                <Button
                  type="button"
                  size="sm"
                  onClick={() => setRecoveryCodes(null)}
                >
                  Já guardei os códigos
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* 3. Alterar senha da conta */}
      <Card className="border-slate-200/90 bg-white">
        <CardHeader className="border-b border-slate-100 pb-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <CardTitle className="flex items-center gap-2 text-base">
              <KeyRound className="h-4.5 w-4.5 text-blue-700" />
              Senha da conta
            </CardTitle>
            {twoFactorStatus?.senhaFracaOuAntiga && (
              <Badge tone="amber">Recomendado atualizar</Badge>
            )}
          </div>
          <CardDescription>
            {isSuperAdmin
              ? 'Na conta de administrador, exigimos senha forte com pelo menos 12 caracteres (maiúscula, minúscula, número e símbolo)'
              : 'Mantenha sua senha forte e pessoal para proteger o acesso aos seus prontuários'}
          </CardDescription>
        </CardHeader>

        <CardContent className="pt-5 space-y-4">
          {twoFactorStatus?.senhaFracaOuAntiga && twoFactorStatus.senhaAvisoMotivo && (
            <Alert tone="warning" title="Atenção à força ou idade da senha">
              {twoFactorStatus.senhaAvisoMotivo}
            </Alert>
          )}

          {passwordNotice && (
            <Alert
              tone={passwordNotice.tone === 'success' ? 'success' : 'error'}
              title={passwordNotice.tone === 'success' ? 'Senha atualizada' : 'Não foi possível alterar'}
            >
              {passwordNotice.text}
            </Alert>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <Label htmlFor="cfg-senha-atual">Senha atual</Label>
              <Input
                id="cfg-senha-atual"
                type={showPasswords ? 'text' : 'password'}
                autoComplete="current-password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                disabled={savingPassword}
              />
            </div>

            <div>
              <Label htmlFor="cfg-senha-nova">Nova senha</Label>
              <Input
                id="cfg-senha-nova"
                type={showPasswords ? 'text' : 'password'}
                autoComplete="new-password"
                placeholder={isSuperAdmin ? 'Mínimo 12 caracteres' : 'Mínimo 9 caracteres'}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                disabled={savingPassword}
              />
            </div>

            <div>
              <Label htmlFor="cfg-senha-confirmar">Confirmar nova senha</Label>
              <Input
                id="cfg-senha-confirmar"
                type={showPasswords ? 'text' : 'password'}
                autoComplete="new-password"
                value={confirmNewPassword}
                onChange={(e) => setConfirmNewPassword(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault()
                    void handleAlterarSenha()
                  }
                }}
                disabled={savingPassword}
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => setShowPasswords((prev) => !prev)}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
            >
              {showPasswords ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
              {showPasswords ? 'Ocultar senhas' : 'Mostrar senhas'}
            </button>

            <Button
              type="button"
              variant="outline"
              onClick={() => void handleAlterarSenha()}
              disabled={savingPassword || !currentPassword || !newPassword || !confirmNewPassword}
            >
              {savingPassword ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Atualizando senha...
                </>
              ) : (
                <>
                  <KeyRound className="h-4 w-4" />
                  Atualizar senha
                </>
              )}
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
