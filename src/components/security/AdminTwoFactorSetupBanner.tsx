import { useCallback, useEffect, useRef, useState } from 'react'
import QRCode from 'qrcode'
import {
  AlertTriangle,
  Check,
  Copy,
  Download,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Smartphone,
} from 'lucide-react'
import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Badge, Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input, Label } from '@/components/ui/input'
import {
  confirmarAtivacao2FA,
  formatManualSecretDisplay,
  iniciarAtivacao2FA,
  type TwoFactorSecurityStatus,
} from '@/lib/accountSecurity'

interface AdminTwoFactorSetupBannerProps {
  email: string
  status: TwoFactorSecurityStatus | null
  onActivated: () => Promise<void>
}

export function AdminTwoFactorSetupBanner({
  email,
  status,
  onActivated,
}: AdminTwoFactorSetupBannerProps) {
  const [loadingQr, setLoadingQr] = useState(false)
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null)
  const [manualSecret, setManualSecret] = useState<string | null>(null)
  const [copiedSecret, setCopiedSecret] = useState(false)
  const [codeInput, setCodeInput] = useState('')
  const [confirming, setConfirming] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [infoNotice, setInfoNotice] = useState<string | null>(null)
  const [recoveryCodes, setRecoveryCodes] = useState<string[] | null>(null)
  const [copiedCodes, setCopiedCodes] = useState(false)

  const isPending = Boolean(status && !status.twoFactorAtivo)
  const initialLoadRef = useRef(false)

  const loadQrCode = useCallback(async (forcarNovo: boolean) => {
    setLoadingQr(true)
    setError(null)
    setInfoNotice(null)
    try {
      const res = await iniciarAtivacao2FA({ forcarNovo })
      const dataUrl = await QRCode.toDataURL(res.otpauthUrl, {
        scale: 8,
        margin: 4,
        errorCorrectionLevel: 'M',
        color: { dark: '#000000', light: '#ffffff' },
      })
      setManualSecret(res.manualSecret)
      setQrDataUrl(dataUrl)
      if (forcarNovo) {
        setInfoNotice(
          'Novo QR Code gerado! Escaneie o novo código ou copie a nova chave manual no aplicativo autenticador.',
        )
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Não foi possível gerar o QR Code agora. Tente novamente.',
      )
    } finally {
      setLoadingQr(false)
    }
  }, [])

  useEffect(() => {
    if (!isPending || initialLoadRef.current) return
    initialLoadRef.current = true
    void loadQrCode(false)
  }, [isPending, loadQrCode])

  // Se o 2FA já está ativo e não há códigos recém-gerados para exibir, não mostra o card
  if (!isPending && !recoveryCodes) {
    return null
  }

  async function handleConfirm() {
    if (confirming) return
    const digits = codeInput.replace(/\D/g, '')
    if (digits.length !== 6) {
      setError('Digite os 6 números exibidos no seu aplicativo autenticador.')
      return
    }
    setConfirming(true)
    setError(null)
    setInfoNotice(null)
    try {
      const res = await confirmarAtivacao2FA(digits)
      setRecoveryCodes(res.recoveryCodes)
      setQrDataUrl(null)
      setManualSecret(null)
      setCodeInput('')
      await onActivated()
    } catch (err) {
      // Mantém o código digitado para o usuário conferir/corrigir sem perder a tentativa
      setError(
        err instanceof Error
          ? err.message
          : 'Código incorreto. Confira os 6 números atuais no aplicativo autenticador e tente novamente.',
      )
    } finally {
      setConfirming(false)
    }
  }

  function handleCopySecret() {
    if (!manualSecret) return
    void navigator.clipboard?.writeText(manualSecret).then(() => {
      setCopiedSecret(true)
      window.setTimeout(() => setCopiedSecret(false), 2200)
    })
  }

  function handleCopyCodes() {
    if (!recoveryCodes) return
    void navigator.clipboard?.writeText(recoveryCodes.join('\n')).then(() => {
      setCopiedCodes(true)
      window.setTimeout(() => setCopiedCodes(false), 2400)
    })
  }

  function handleDownloadCodes() {
    if (!recoveryCodes) return
    const content = [
      'GimPsique — Códigos de Recuperação (2FA do Administrador)',
      `Conta: ${email}`,
      '',
      'Cada código abaixo funciona uma única vez. Guarde em local seguro e fora do celular:',
      '',
      ...recoveryCodes.map((c, idx) => `${idx + 1}. ${c}`),
      '',
    ].join('\n')
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = 'gimpsique-codigos-recuperacao-2fa.txt'
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    URL.revokeObjectURL(url)
  }

  if (recoveryCodes) {
    return (
      <Card className="border-emerald-300 bg-emerald-50/45 shadow-sm">
        <CardHeader className="border-b border-emerald-200/70 pb-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <CardTitle className="flex items-center gap-2 text-base sm:text-lg text-emerald-950">
              <ShieldCheck className="h-5 w-5 text-emerald-700" />
              Verificação em duas etapas ativada com sucesso!
            </CardTitle>
            <Badge tone="emerald">2FA ativo</Badge>
          </div>
          <CardDescription className="text-emerald-900/90">
            Guarde estes <strong>8 códigos de recuperação de uso único</strong> em local seguro
            (fora do celular). Por segurança, eles aparecem somente agora.
          </CardDescription>
        </CardHeader>
        <CardContent className="pt-5 space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {recoveryCodes.map((code) => (
              <div
                key={code}
                className="rounded-xl border border-emerald-200 bg-white px-3 py-2 text-center font-mono text-xs sm:text-sm font-bold text-slate-900 tracking-wider"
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
              onClick={handleCopyCodes}
              className="bg-white"
            >
              {copiedCodes ? (
                <>
                  <Check className="h-4 w-4 text-emerald-600" />
                  Copiados!
                </>
              ) : (
                <>
                  <Copy className="h-4 w-4" />
                  Copiar códigos
                </>
              )}
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={handleDownloadCodes}
              className="bg-white"
            >
              <Download className="h-4 w-4" />
              Baixar (.txt)
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={() => setRecoveryCodes(null)}
            >
              Já guardei meus códigos
            </Button>
          </div>
        </CardContent>
      </Card>
    )
  }

  return (
    <Card className="border-blue-300 bg-blue-50/40 shadow-sm">
      <CardHeader className="border-b border-blue-200/70 pb-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle className="flex items-center gap-2 text-base sm:text-lg text-slate-900">
            <Smartphone className="h-5 w-5 text-blue-700" />
            Ative a verificação em duas etapas (2FA) do Administrador
          </CardTitle>
          <Badge tone="amber">Ativação pendente</Badge>
        </div>
        <CardDescription className="text-slate-700">
          O 2FA só passa a valer depois que você confirmar um código de 6 dígitos do Google
          Authenticator (ou outro aplicativo autenticador). Até lá, sua sessão permanece aberta e o
          login com senha continua funcionando normalmente.
        </CardDescription>
      </CardHeader>

      <CardContent className="pt-5 space-y-4">
        {status?.resetEmergenciaDetectado && (
          <Alert tone="warning" title="Reset de emergência detectado">
            O registro anterior do 2FA foi removido diretamente no banco de dados. O evento foi
            registrado no histórico e enviado por e-mail. Configure o aplicativo autenticador
            abaixo para reativar a proteção em duas etapas.
          </Alert>
        )}

        {infoNotice && (
          <Alert tone="info" title="QR Code atualizado">
            {infoNotice}
          </Alert>
        )}

        {error && (
          <Alert tone="error" title="Não foi possível confirmar">
            {error}
          </Alert>
        )}

        {loadingQr && !qrDataUrl ? (
          <div className="flex items-center gap-2.5 py-6 text-sm text-slate-600">
            <Loader2 className="h-5 w-5 animate-spin text-blue-700" />
            Preparando QR Code e chave manual no servidor...
          </div>
        ) : (
          <div className="flex flex-col gap-5 md:flex-row md:items-start">
            {/* Coluna do QR Code + chave manual logo abaixo */}
            <div className="flex flex-col items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4 md:w-80 shrink-0 w-full">
              <p className="text-xs font-semibold text-slate-800 text-center">
                1. Escaneie no Google Authenticator
              </p>
              {qrDataUrl && (
                <div
                  className="inline-flex items-center justify-center rounded-xl border border-slate-200 p-3 shadow-2xs max-w-full"
                  style={{ backgroundColor: '#ffffff' }}
                >
                  <img
                    src={qrDataUrl}
                    alt="QR Code para Google Authenticator"
                    className="block h-56 w-56 sm:h-64 sm:w-64 max-w-full aspect-square"
                    style={{ imageRendering: 'pixelated', backgroundColor: '#ffffff' }}
                  />
                </div>
              )}

              {manualSecret && (
                <div className="w-full space-y-1.5 border-t border-slate-100 pt-3">
                  <p className="text-[11px] font-medium text-slate-600 text-center">
                    Ou adicione na mão usando a chave abaixo:
                  </p>
                  <div className="rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2 text-center">
                    <code className="font-mono text-xs font-bold text-slate-900 break-all select-all">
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
                onClick={() => void loadQrCode(true)}
                disabled={loadingQr || confirming}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-700 hover:text-blue-900 disabled:opacity-50 cursor-pointer"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${loadingQr ? 'animate-spin' : ''}`} />
                Gerar novo QR Code
              </button>
            </div>

            {/* Coluna de confirmação com código de 6 dígitos */}
            <div className="flex-1 space-y-4 min-w-0">
              <div className="rounded-2xl border border-slate-200/80 bg-white p-4 space-y-3">
                <p className="text-sm font-bold text-slate-900">
                  2. Digite o código de 6 dígitos gerado pelo aplicativo
                </p>
                <p className="text-xs text-slate-600 leading-relaxed">
                  No Google Authenticator, toque em <strong>+</strong> →{' '}
                  <strong>Ler um código QR</strong> (ou <strong>Inserir uma chave de configuração</strong>,
                  tipo <strong>Baseado no horário</strong>, colando a chave copiada). Depois,
                  digite abaixo os 6 números exibidos para confirmar.
                </p>

                <div className="flex flex-col gap-2.5 sm:flex-row sm:items-end">
                  <div className="sm:w-48">
                    <Label htmlFor="admin-2fa-setup-code">Código de 6 números</Label>
                    <Input
                      id="admin-2fa-setup-code"
                      type="text"
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      maxLength={6}
                      placeholder="000000"
                      value={codeInput}
                      onChange={(e) => setCodeInput(e.target.value.replace(/\D/g, '').slice(0, 6))}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault()
                          void handleConfirm()
                        }
                      }}
                      disabled={confirming}
                      className="bg-white text-center font-mono text-lg tracking-[0.3em]"
                    />
                  </div>
                  <Button
                    type="button"
                    onClick={() => void handleConfirm()}
                    disabled={confirming || codeInput.length !== 6}
                  >
                    {confirming ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Confirmando...
                      </>
                    ) : (
                      <>
                        <ShieldCheck className="h-4 w-4" />
                        Confirmar e ativar 2FA
                      </>
                    )}
                  </Button>
                </div>
              </div>

              <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50/70 px-3.5 py-2.5 text-xs text-amber-950">
                <AlertTriangle className="h-4 w-4 text-amber-700 shrink-0 mt-0.5" />
                <span>
                  Os 8 códigos de recuperação de uso único só serão gerados e exibidos depois que
                  você confirmar um código válido acima.
                </span>
              </div>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  )
}
