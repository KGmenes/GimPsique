import { useEffect, useState, type FormEvent } from 'react'
import QRCode from 'qrcode'
import {
  AlertTriangle,
  Check,
  Copy,
  Download,
  KeyRound,
  Loader2,
  LogOut,
  RefreshCw,
  ShieldCheck,
  Smartphone,
} from 'lucide-react'
import { GimPsiqueLogo } from '@/components/brand/GimPsiqueLogo'
import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Input, Label } from '@/components/ui/input'
import {
  confirmarAtivacao2FA,
  formatManualSecretDisplay,
  iniciarAtivacao2FA,
  verificarCodigo2FA,
  type TwoFactorSecurityStatus,
} from '@/lib/accountSecurity'

interface TwoFactorGateProps {
  email: string
  status: TwoFactorSecurityStatus
  onVerified: () => Promise<void>
  onSignOut: () => Promise<void>
}

export function TwoFactorGate({
  email,
  status,
  onVerified,
  onSignOut,
}: TwoFactorGateProps) {
  const needsSetup = status.precisaConfigurar2fa
  const [loadingSetup, setLoadingSetup] = useState(needsSetup)
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null)
  const [manualSecret, setManualSecret] = useState<string | null>(null)
  const [copiedSecret, setCopiedSecret] = useState(false)

  const [codeInput, setCodeInput] = useState('')
  const [useRecoveryMode, setUseRecoveryMode] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // Após ativar o 2FA, exibe os códigos de recuperação uma única vez antes de liberar o acesso
  const [recoveryCodes, setRecoveryCodes] = useState<string[] | null>(null)
  const [savedRecoveryAck, setSavedRecoveryAck] = useState(false)
  const [copiedCodes, setCopiedCodes] = useState(false)

  async function loadSetupQr(forcarNovo: boolean) {
    setLoadingSetup(true)
    setError(null)
    try {
      const res = await iniciarAtivacao2FA({ forcarNovo })
      setManualSecret(res.manualSecret)
      const dataUrl = await QRCode.toDataURL(res.otpauthUrl, {
        scale: 8,
        margin: 4,
        errorCorrectionLevel: 'M',
        color: { dark: '#000000', light: '#ffffff' },
      })
      setQrDataUrl(dataUrl)
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Não foi possível preparar a configuração de duas etapas agora.',
      )
    } finally {
      setLoadingSetup(false)
    }
  }

  useEffect(() => {
    if (!needsSetup) return
    let active = true
    async function startSetup() {
      setLoadingSetup(true)
      setError(null)
      try {
        const res = await iniciarAtivacao2FA({ forcarNovo: false })
        if (!active) return
        setManualSecret(res.manualSecret)
        const dataUrl = await QRCode.toDataURL(res.otpauthUrl, {
          scale: 8,
          margin: 4,
          errorCorrectionLevel: 'M',
          color: { dark: '#000000', light: '#ffffff' },
        })
        if (active) setQrDataUrl(dataUrl)
      } catch (err) {
        if (!active) return
        setError(
          err instanceof Error
            ? err.message
            : 'Não foi possível preparar a configuração de duas etapas agora.',
        )
      } finally {
        if (active) setLoadingSetup(false)
      }
    }
    void startSetup()
    return () => {
      active = false
    }
  }, [needsSetup])

  async function handleConfirmSetup(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (submitting) return
    setError(null)
    setSubmitting(true)
    try {
      const res = await confirmarAtivacao2FA(codeInput)
      setRecoveryCodes(res.recoveryCodes)
      setCodeInput('')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Código inválido. Tente novamente.')
    } finally {
      setSubmitting(false)
    }
  }

  async function handleVerifyLogin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (submitting) return
    setError(null)
    setSubmitting(true)
    try {
      await verificarCodigo2FA(codeInput)
      setCodeInput('')
      await onVerified()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Código inválido. Tente novamente.')
    } finally {
      setSubmitting(false)
    }
  }

  function handleDownloadCodes(codes: string[]) {
    const content = [
      'GimPsique — Códigos de Recuperação (Verificação em Duas Etapas)',
      `Conta: ${email}`,
      '',
      'Cada código abaixo funciona uma única vez. Guarde em local seguro e offline:',
      '',
      ...codes.map((c, i) => `${i + 1}. ${c}`),
    ].join('\n')
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = 'gimpsique-codigos-recuperacao-2fa.txt'
    a.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-gradient-to-b from-blue-50/70 via-slate-50 to-white px-4 py-8">
      <div className="mb-6">
        <GimPsiqueLogo size="lg" showSubtitle />
      </div>

      <Card className="w-full max-w-lg border-slate-200/90 bg-white shadow-xl">
        <CardContent className="p-6 sm:p-8 space-y-5">
          {recoveryCodes ? (
            /* Etapa final da ativação: exibir códigos de recuperação de uso único */
            <div className="space-y-5">
              <div className="text-center space-y-2">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-700">
                  <ShieldCheck className="h-6 w-6" />
                </div>
                <h1 className="font-display text-xl font-bold text-slate-900">
                  Verificação em duas etapas ativada!
                </h1>
                <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                  Guarde estes <strong>8 códigos de recuperação de uso único</strong> em local
                  seguro (fora do celular). Eles só são mostrados agora.
                </p>
              </div>

              <div className="grid grid-cols-2 gap-2 rounded-2xl border border-slate-200 bg-slate-50 p-4 font-mono text-sm font-bold text-slate-900 text-center">
                {recoveryCodes.map((c) => (
                  <div
                    key={c}
                    className="rounded-xl border border-slate-200 bg-white px-3 py-2 tracking-wider"
                  >
                    {c}
                  </div>
                ))}
              </div>

              <div className="flex flex-wrap justify-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    void navigator.clipboard?.writeText(recoveryCodes.join('\n'))
                    setCopiedCodes(true)
                    window.setTimeout(() => setCopiedCodes(false), 2400)
                  }}
                >
                  {copiedCodes ? (
                    <Check className="h-4 w-4 text-emerald-600" />
                  ) : (
                    <Copy className="h-4 w-4" />
                  )}
                  {copiedCodes ? 'Copiados!' : 'Copiar códigos'}
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => handleDownloadCodes(recoveryCodes)}
                >
                  <Download className="h-4 w-4" />
                  Baixar arquivo (.txt)
                </Button>
              </div>

              <label className="flex items-start gap-2.5 rounded-xl border border-blue-200 bg-blue-50/50 p-3 text-xs text-blue-950 cursor-pointer">
                <input
                  type="checkbox"
                  checked={savedRecoveryAck}
                  onChange={(e) => setSavedRecoveryAck(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-blue-300 text-blue-700"
                />
                <span>
                  Guardei meus códigos de recuperação em local seguro e sei que o segredo do
                  autenticador não será exibido novamente.
                </span>
              </label>

              <Button
                type="button"
                disabled={!savedRecoveryAck}
                onClick={() => void onVerified()}
                className="w-full justify-center"
              >
                Continuar para o GimPsique
              </Button>
            </div>
          ) : needsSetup ? (
            /* Ativação obrigatória do 2FA no Admin (ou após reset de emergência no Neon) */
            <div className="space-y-5">
              <div className="text-center space-y-2">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-100 text-blue-800">
                  <Smartphone className="h-6 w-6" />
                </div>
                <h1 className="font-display text-xl font-bold text-slate-900">
                  Ative a verificação em duas etapas
                </h1>
                <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                  A conta de administrador exige um aplicativo autenticador (Google Authenticator,
                  Authy, Microsoft Authenticator ou similar) a cada login.
                </p>
              </div>

              {status.resetEmergenciaDetectado && (
                <Alert tone="warning" title="Reset de emergência detectado">
                  O registro anterior do 2FA foi removido diretamente no banco de dados. Um alerta de
                  segurança foi registrado e enviado para o seu e-mail. Configure novamente o
                  autenticador abaixo para liberar o painel administrativo.
                </Alert>
              )}

              {error && (
                <Alert tone="error" title="Atenção">
                  {error}
                </Alert>
              )}

              {loadingSetup ? (
                <div className="flex flex-col items-center gap-3 py-8 text-sm text-slate-500">
                  <Loader2 className="h-6 w-6 animate-spin text-blue-700" />
                  Preparando chave segura no servidor...
                </div>
              ) : (
                <>
                  <div className="flex flex-col items-center gap-3 rounded-2xl border border-slate-200 bg-slate-50/80 p-4">
                    <p className="text-xs font-semibold text-slate-700 text-center">
                      1. Escaneie o QR Code no aplicativo autenticador:
                    </p>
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
                      <div className="w-full space-y-1.5 text-center">
                        <p className="text-[11px] text-slate-500">
                          Ou adicione na mão usando a chave manual abaixo:
                        </p>
                        <div className="flex flex-col sm:flex-row items-center justify-center gap-2">
                          <code className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-mono text-xs font-bold text-slate-800 break-all select-all">
                            {formatManualSecretDisplay(manualSecret)}
                          </code>
                          <button
                            type="button"
                            onClick={() => {
                              void navigator.clipboard?.writeText(manualSecret)
                              setCopiedSecret(true)
                              window.setTimeout(() => setCopiedSecret(false), 2000)
                            }}
                            aria-label="Copiar chave manual"
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-blue-700 hover:bg-blue-50 cursor-pointer shrink-0"
                          >
                            {copiedSecret ? (
                              <>
                                <Check className="h-3.5 w-3.5 text-emerald-600" />
                                Copiada!
                              </>
                            ) : (
                              <>
                                <Copy className="h-3.5 w-3.5" />
                                Copiar chave
                              </>
                            )}
                          </button>
                        </div>
                      </div>
                    )}
                    <button
                      type="button"
                      onClick={() => void loadSetupQr(true)}
                      disabled={loadingSetup || submitting}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-700 hover:text-blue-900 disabled:opacity-50 cursor-pointer"
                    >
                      <RefreshCw className={`h-3.5 w-3.5 ${loadingSetup ? 'animate-spin' : ''}`} />
                      Gerar novo QR Code
                    </button>
                  </div>

                  <form onSubmit={(e) => void handleConfirmSetup(e)} className="space-y-3.5">
                    <div>
                      <Label htmlFor="tfa-setup-code">
                        2. Digite o código de 6 dígitos mostrado no aplicativo
                      </Label>
                      <Input
                        id="tfa-setup-code"
                        type="text"
                        inputMode="numeric"
                        maxLength={8}
                        placeholder="000000"
                        value={codeInput}
                        onChange={(e) => setCodeInput(e.target.value.replace(/\D/g, '').slice(0, 6))}
                        disabled={submitting}
                        className="text-center font-mono text-lg tracking-[0.35em]"
                        required
                      />
                    </div>
                    <Button
                      type="submit"
                      disabled={submitting || codeInput.length !== 6}
                      className="w-full justify-center"
                    >
                      {submitting ? (
                        <>
                          <Loader2 className="h-4 w-4 animate-spin" />
                          Confirmando...
                        </>
                      ) : (
                        <>
                          <ShieldCheck className="h-4 w-4" />
                          Ativar verificação em duas etapas
                        </>
                      )}
                    </Button>
                  </form>
                </>
              )}

              <div className="flex justify-center border-t border-slate-100 pt-3">
                <button
                  type="button"
                  onClick={() => void onSignOut()}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-rose-600 cursor-pointer"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  Sair da conta
                </button>
              </div>
            </div>
          ) : (
            /* Verificação de código 2FA no login */
            <div className="space-y-5">
              <div className="text-center space-y-2">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-100 text-blue-800">
                  <KeyRound className="h-6 w-6" />
                </div>
                <h1 className="font-display text-xl font-bold text-slate-900">
                  Verificação em duas etapas
                </h1>
                <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                  {useRecoveryMode
                    ? 'Digite um dos seus códigos de recuperação de uso único (formato XXXX-XXXX).'
                    : 'Digite o código de 6 dígitos gerado pelo seu aplicativo autenticador para entrar na conta '}
                  {!useRecoveryMode && <strong className="break-all">{email}</strong>}
                  {!useRecoveryMode && '.'}
                </p>
              </div>

              {error && (
                <Alert tone="error" title="Código não confirmado">
                  {error}
                </Alert>
              )}

              <form onSubmit={(e) => void handleVerifyLogin(e)} className="space-y-4">
                <div>
                  <Label htmlFor="tfa-login-code">
                    {useRecoveryMode ? 'Código de recuperação' : 'Código de 6 dígitos'}
                  </Label>
                  <Input
                    id="tfa-login-code"
                    type="text"
                    inputMode={useRecoveryMode ? 'text' : 'numeric'}
                    autoFocus
                    maxLength={useRecoveryMode ? 12 : 6}
                    placeholder={useRecoveryMode ? 'ABCD-EFGH' : '000000'}
                    value={codeInput}
                    onChange={(e) =>
                      setCodeInput(
                        useRecoveryMode
                          ? e.target.value.toUpperCase().slice(0, 12)
                          : e.target.value.replace(/\D/g, '').slice(0, 6),
                      )
                    }
                    disabled={submitting}
                    className="text-center font-mono text-lg tracking-[0.3em]"
                    required
                  />
                </div>

                <Button
                  type="submit"
                  disabled={submitting || codeInput.trim().length < 6}
                  className="w-full justify-center"
                >
                  {submitting ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Verificando...
                    </>
                  ) : (
                    <>
                      <ShieldCheck className="h-4 w-4" />
                      Confirmar acesso
                    </>
                  )}
                </Button>
              </form>

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 text-xs">
                <button
                  type="button"
                  onClick={() => {
                    setUseRecoveryMode((prev) => !prev)
                    setCodeInput('')
                    setError(null)
                  }}
                  className="font-semibold text-blue-700 hover:underline cursor-pointer"
                >
                  {useRecoveryMode
                    ? 'Voltar para código de 6 dígitos'
                    : 'Usar código de recuperação'}
                </button>
                <button
                  type="button"
                  onClick={() => void onSignOut()}
                  className="inline-flex items-center gap-1 font-semibold text-slate-500 hover:text-rose-600 cursor-pointer"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  Sair da conta
                </button>
              </div>

              {status.twoFactorObrigatorio && (
                <div className="flex items-start gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3 text-[11px] text-slate-600 leading-relaxed">
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" />
                  <span>
                    A área de administração exige esta verificação em todos os logins e tranca
                    automaticamente após 5 minutos sem atividade.
                  </span>
                </div>
              )}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
