import { useEffect, useState, type FormEvent } from 'react'
import { useSearchParams } from 'react-router-dom'
import {
  Award,
  Building2,
  CreditCard,
  Download,
  FileText,
  Loader2,
  RefreshCw,
  Save,
  ShieldCheck,
  Sparkles,
  Stethoscope,
} from 'lucide-react'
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
import { neon } from '@/lib/neon'
import { confirmPrivacyDocumentExport } from '@/lib/printDocuments'
import {
  criarCheckoutAssinaturaAsaas,
  evaluateSubscriptionAccess,
} from '@/lib/subscriptionAccess'
import {
  formatCrp,
  formatCurrency,
  formatMonetaryInputBr,
  formatPhoneBr,
  formatShortDatePtBr,
  getTodaySaoPauloIso,
  MAX_SESSION_VALUE,
  validateMonetaryValue,
} from '@/lib/utils'
import { ABORDAGENS_TERAPEUTICAS } from '@/types/database'

export function ConfiguracoesPage() {
  const { psicologo, user, refreshProfile } = useAuth()
  const { privacyMode } = usePrivacy()
  const [searchParams] = useSearchParams()
  const returnedFromCheckout = searchParams.get('checkout') === 'enviado'

  const [nome, setNome] = useState('')
  const [crp, setCrp] = useState('')
  const [abordagem, setAbordagem] = useState<string>(ABORDAGENS_TERAPEUTICAS[0])
  const [telefone, setTelefone] = useState('')
  const [clinicaNome, setClinicaNome] = useState('')
  const [cidadeUf, setCidadeUf] = useState('')
  const [valorPadrao, setValorPadrao] = useState('')
  const [aplicarValorAosPacientes, setAplicarValorAosPacientes] = useState(true)
  const [duracaoPadrao, setDuracaoPadrao] = useState('50')
  const [bioAssinatura, setBioAssinatura] = useState('')

  const [saving, setSaving] = useState(false)
  const [exporting, setExporting] = useState(false)
  const [startingCheckout, setStartingCheckout] = useState(false)
  const [checkingSub, setCheckingSub] = useState(false)
  const [legalModal, setLegalModal] = useState<LegalDocKind | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState<string | null>(null)

  const subscriptionAccess = evaluateSubscriptionAccess(psicologo, user?.email)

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
    setBioAssinatura(psicologo.bio_assinatura ?? '')
  }, [psicologo])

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
          bio_assinatura: bioAssinatura.trim() || null,
        })
        .eq('id', psicologo.id)

      if (updateErr) throw new Error(updateErr.message)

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

      await refreshProfile()
      setSuccess(
        'Configurações salvas! Seus novos agendamentos, recibos, declarações e prompts da IA já refletirão estes dados.',
      )
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao salvar configurações.')
    } finally {
      setSaving(false)
    }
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

      {/* Estado da Conta e Assinatura Asaas */}
      {subscriptionAccess.state !== 'owner_or_staff' && (
        <Card className="border-blue-200/80 bg-gradient-to-br from-white via-white to-blue-50/40">
          <CardHeader className="border-b border-slate-100 pb-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <CardTitle className="flex items-center gap-2 text-base sm:text-lg">
                  <CreditCard className="h-5 w-5 text-blue-700" />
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
                          ? `Período vencido — tolerância até ${formatShortDatePtBr(
                              subscriptionAccess.graceUntil,
                            )}`
                          : 'Período de teste grátis'}
                </p>
                <p className="text-xs text-slate-600">
                  {subscriptionAccess.discountPercent > 0 ? (
                    <>
                      Valor normal {formatCurrency(subscriptionAccess.basePrice)}/mês •{' '}
                      <strong className="text-emerald-700">
                        Próxima fatura com {subscriptionAccess.discountPercent}% de desconto:{' '}
                        {formatCurrency(subscriptionAccess.finalPrice)}
                      </strong>
                    </>
                  ) : (
                    <>
                      Plano mensal: <strong>{formatCurrency(subscriptionAccess.basePrice)}/mês</strong>{' '}
                      • Pagamento hospedado no Asaas (o GimPsique nunca guarda dados de cartão).
                    </>
                  )}
                </p>
              </div>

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
            </div>

            {subscriptionAccess.discountPercent > 0 && (
              <div className="flex items-start gap-2.5 rounded-2xl border border-emerald-200 bg-emerald-50/75 px-4 py-3 text-xs text-emerald-950">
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

      <Card>
        <CardHeader className="border-b border-slate-100 pb-4">
          <CardTitle className="flex items-center gap-2 text-base sm:text-lg">
            <Award className="h-5 w-5 text-blue-700" />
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
              placeholder="Ex.: São Paulo — SP"
              value={cidadeUf}
              onChange={(e) => setCidadeUf(e.target.value)}
              disabled={saving}
            />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="border-b border-slate-100 pb-4">
          <CardTitle className="flex items-center gap-2 text-base sm:text-lg">
            <Building2 className="h-5 w-5 text-blue-700" />
            Consultório e Padrões de Atendimento
          </CardTitle>
          <CardDescription>
            Valores pré-preenchidos ao cadastrar pacientes, agendar sessões e emitir documentos
          </CardDescription>
        </CardHeader>

        <CardContent className="pt-6 space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="sm:col-span-1">
              <Label htmlFor="cfg-clinica">Nome do consultório / clínica</Label>
              <Input
                id="cfg-clinica"
                placeholder="Ex.: Clínica GimPsique"
                value={clinicaNome}
                onChange={(e) => setClinicaNome(e.target.value)}
                disabled={saving}
              />
            </div>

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
                Preenchido automaticamente ao agendar novas sessões (opcional).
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
                  anterior (R$ {Number(psicologo.valor_sessao_padrao).toFixed(2).replace('.', ',')}).
                  Pacientes com valor diferenciado não são alterados.
                </span>
              </label>
            )}

          <div>
            <Label htmlFor="cfg-bio">Texto de assinatura / rodapé para documentos PDF</Label>
            <Textarea
              id="cfg-bio"
              rows={3}
              placeholder="Ex.: Especialista em Terapia Cognitivo-Comportamental • Atendimento presencial e online"
              value={bioAssinatura}
              onChange={(e) => setBioAssinatura(e.target.value)}
              disabled={saving}
            />
          </div>
        </CardContent>
      </Card>

      <div className="flex justify-end">
        <Button type="submit" size="lg" disabled={saving}>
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

      {/* Privacidade, Portabilidade LGPD e Documentos Legais */}
      <Card>
        <CardHeader className="border-b border-slate-100 pb-4">
          <CardTitle className="flex items-center gap-2 text-base sm:text-lg">
            <ShieldCheck className="h-5 w-5 text-blue-700" />
            Privacidade, Portabilidade (LGPD) e Documentos Legais
          </CardTitle>
          <CardDescription>
            Exporte uma cópia completa dos seus dados a qualquer momento e consulte os Termos de Uso
            e a Política de Privacidade
          </CardDescription>
        </CardHeader>
        <CardContent className="pt-6 space-y-4">
          <div className="flex flex-col gap-4 rounded-2xl border border-blue-100 bg-blue-50/50 p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-1">
              <p className="text-sm font-bold text-blue-950">
                Exportar todos os meus dados (Backup / Portabilidade LGPD)
              </p>
              <p className="text-xs text-slate-600 leading-relaxed">
                Gera um arquivo JSON estruturado contendo seu perfil, pacientes, sessões,
                prontuários, documentos clínicos, transações financeiras, recibos emitidos e
                auditoria.
              </p>
            </div>
            <Button
              type="button"
              variant="outline"
              onClick={() => void handleExportarDadosLgpd()}
              disabled={exporting}
              className="shrink-0 bg-white"
            >
              {exporting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Exportando...
                </>
              ) : (
                <>
                  <Download className="h-4 w-4" />
                  Exportar meus dados (JSON)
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

      <LegalDocumentModal doc={legalModal} onClose={() => setLegalModal(null)} />
    </form>
  )
}
