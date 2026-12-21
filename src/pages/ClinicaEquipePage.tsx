import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import {
  AlertTriangle,
  Building2,
  CalendarDays,
  Check,
  Copy,
  CreditCard,
  History,
  Loader2,
  LogOut,
  Percent,
  ShieldCheck,
  UserMinus,
  UserPlus,
  Users,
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
import { Input, Label, Select } from '@/components/ui/input'
import { useAuth } from '@/contexts/AuthContext'
import {
  ativarOuAtualizarClinica,
  atualizarCompartilhamentoAgenda,
  cancelarConviteClinica,
  convidarMembroClinica,
  desligarMembroClinica,
  obterEstadoClinica,
  sairDaClinica,
  type ClinicaEstadoResponse,
  type ClinicBillingMode,
  type ClinicSharingLevel,
} from '@/lib/clinicaApi'
import { formatCurrency, formatShortDatePtBr, formatTimePtBr } from '@/lib/utils'

const SHARING_OPTIONS: { value: ClinicSharingLevel; label: string; desc: string }[] = [
  {
    value: 'nao_compartilhar',
    label: 'Não compartilhar (padrão)',
    desc: 'Ninguém vê a agenda de ninguém.',
  },
  {
    value: 'ocupado_livre',
    label: 'Só horários ocupados e livres',
    desc: 'Colegas veem apenas os blocos ocupados, sem nome de paciente.',
  },
  {
    value: 'agenda_completa',
    label: 'Agenda completa (sem prontuário)',
    desc: 'Colegas veem horários e nome do paciente — nunca prontuário nem notas.',
  },
]

const AUDIT_LABELS: Record<string, string> = {
  clinica_criada: 'Ativou a clínica',
  clinica_atualizada: 'Atualizou regras da clínica',
  convidar_membro: 'Enviou convite de acesso',
  cancelar_convite: 'Cancelou convite pendente',
  aceitar_convite: 'Entrou na clínica com login próprio',
  alterar_compartilhamento_agenda: 'Alterou compartilhamento da própria agenda',
  desligar_membro: 'Desligou acesso da clínica',
  sair_da_clinica: 'Saiu da clínica (mantendo seus dados)',
  desconto_clinica_aplicado: 'Admin concedeu desconto na clínica',
  desconto_clinica_removido: 'Admin removeu desconto da clínica',
  desconto_acesso_aplicado: 'Admin concedeu desconto no acesso',
  desconto_acesso_removido: 'Admin removeu desconto do acesso',
  admin_pausar_membro: 'Admin pausou acesso',
  admin_reativar_membro: 'Admin reativou acesso',
  admin_desligar_membro: 'Admin desligou acesso',
}

export function ClinicaEquipePage() {
  const { psicologo, refreshProfile } = useAuth()
  const [estado, setEstado] = useState<ClinicaEstadoResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  // Ativar / editar clínica
  const [nomeClinica, setNomeClinica] = useState(psicologo?.clinica_nome || '')
  const [nivelClinica, setNivelClinica] = useState<ClinicSharingLevel>('nao_compartilhar')
  const [modoCobranca, setModoCobranca] = useState<ClinicBillingMode>('centralizada')
  const [savingClinic, setSavingClinic] = useState(false)

  // Convidar membro
  const [inviteNome, setInviteNome] = useState('')
  const [inviteEmail, setInviteEmail] = useState('')
  const [invitePapel, setInvitePapel] = useState<'psicologo_afiliado' | 'secretaria'>('psicologo_afiliado')
  const [inviting, setInviting] = useState(false)
  const [lastInviteLink, setLastInviteLink] = useState<string | null>(null)
  const [copiedInvite, setCopiedInvite] = useState(false)

  // Compartilhamento próprio
  const [mySharing, setMySharing] = useState<ClinicSharingLevel>('nao_compartilhar')
  const [savingMySharing, setSavingMySharing] = useState(false)

  // Confirmação desligar / sair
  const [confirmRemove, setConfirmRemove] = useState<{
    psicologoId: string
    nome: string
    papel: string
  } | null>(null)
  const [confirmLeaveSelf, setConfirmLeaveSelf] = useState(false)
  const [busyAction, setBusyAction] = useState(false)

  const loadEstado = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await obterEstadoClinica()
      setEstado(res)
      if (res.clinica) {
        setNomeClinica(res.clinica.nome)
        setNivelClinica(res.clinica.agenda_compartilhada_nivel_padrao)
        setModoCobranca(res.clinica.proximo_modo_cobranca || res.clinica.modo_cobranca)
      }
      if (res.meu_membro) {
        setMySharing(res.meu_membro.compartilhar_agenda_nivel)
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível carregar os dados da clínica.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadEstado()
  }, [loadEstado])

  async function handleSaveClinic(e: FormEvent) {
    e.preventDefault()
    setError(null)
    setNotice(null)
    if (!nomeClinica.trim() || nomeClinica.trim().length < 2) {
      setError('Informe o nome da clínica (mínimo 2 caracteres).')
      return
    }
    setSavingClinic(true)
    try {
      const res = await ativarOuAtualizarClinica({
        nome: nomeClinica.trim(),
        agenda_compartilhada_nivel_padrao: nivelClinica,
        modo_cobranca: modoCobranca,
      })
      setNotice(res.mensagem)
      await refreshProfile()
      await loadEstado()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível salvar a clínica.')
    } finally {
      setSavingClinic(false)
    }
  }

  async function handleInvite(e: FormEvent) {
    e.preventDefault()
    setError(null)
    setNotice(null)
    setLastInviteLink(null)
    if (!inviteNome.trim() || !inviteEmail.trim()) {
      setError('Informe nome e e-mail da pessoa convidada.')
      return
    }
    if (invitePapel === 'psicologo_afiliado' && estado?.clinica && estado?.resumo_cobranca) {
      const atual = formatCurrency(estado.resumo_cobranca.valor_mensal_final ?? 49)
      const proximo = formatCurrency(estado.resumo_cobranca.valor_se_adicionar_um ?? 98)
      const unitario = formatCurrency(estado.resumo_cobranca.valor_novo_acesso ?? 49)
      const msg =
        estado.clinica.modo_cobranca === 'centralizada'
          ? `Confirmar convite para ${inviteNome.trim()}?\n\nOs 14 dias grátis valem apenas uma vez para a clínica toda (sem teste novo por convidado).\nAo aceitar, a mensalidade da clínica passará de ${atual} para ${proximo}/mês a partir da próxima cobrança.`
          : `Confirmar convite para ${inviteNome.trim()}?\n\nOs 14 dias grátis valem apenas uma vez para a clínica toda (sem teste novo por convidado).\nNo modo compartilhado, este acesso pagará ${unitario}/mês diretamente.`
      if (!window.confirm(msg)) return
    }
    setInviting(true)
    try {
      const res = await convidarMembroClinica({
        nome: inviteNome.trim(),
        email: inviteEmail.trim(),
        papel: invitePapel,
      })
      setNotice(res.mensagem)
      setLastInviteLink(res.inviteUrl)
      setInviteNome('')
      setInviteEmail('')
      await loadEstado()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível enviar o convite.')
    } finally {
      setInviting(false)
    }
  }

  async function handleCopyInviteLink() {
    if (!lastInviteLink) return
    try {
      await navigator.clipboard.writeText(lastInviteLink)
      setCopiedInvite(true)
      window.setTimeout(() => setCopiedInvite(false), 2500)
    } catch {
      // ignore
    }
  }

  async function handleCancelInvite(conviteId: string) {
    setBusyAction(true)
    setError(null)
    setNotice(null)
    try {
      await cancelarConviteClinica(conviteId)
      setNotice('Convite cancelado.')
      await loadEstado()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível cancelar o convite.')
    } finally {
      setBusyAction(false)
    }
  }

  async function handleSaveMySharing(next: ClinicSharingLevel) {
    setMySharing(next)
    setSavingMySharing(true)
    setError(null)
    setNotice(null)
    try {
      await atualizarCompartilhamentoAgenda(next)
      setNotice('Sua preferência de compartilhamento da agenda foi salva.')
      await loadEstado()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível salvar sua escolha.')
    } finally {
      setSavingMySharing(false)
    }
  }

  async function handleConfirmRemoveMember() {
    if (!confirmRemove) return
    setBusyAction(true)
    setError(null)
    setNotice(null)
    try {
      const res = await desligarMembroClinica(confirmRemove.psicologoId)
      setConfirmRemove(null)
      setNotice(res.mensagem)
      await loadEstado()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível desligar este acesso.')
    } finally {
      setBusyAction(false)
    }
  }

  async function handleConfirmLeaveSelf() {
    setBusyAction(true)
    setError(null)
    setNotice(null)
    try {
      const res = await sairDaClinica()
      setConfirmLeaveSelf(false)
      setNotice(res.mensagem)
      await refreshProfile()
      await loadEstado()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível sair da clínica agora.')
    } finally {
      setBusyAction(false)
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center gap-2 py-14 text-sm text-slate-500">
        <Loader2 className="h-4 w-4 animate-spin text-blue-700" />
        Carregando dados da clínica e equipe...
      </div>
    )
  }

  const papel = estado?.papel_atual ?? 'autonomo'
  const clinica = estado?.clinica ?? null
  const resumo = estado?.resumo_cobranca ?? null

  return (
    <div className="space-y-6">
      {notice && <Alert tone="success">{notice}</Alert>}
      {error && <Alert tone="error">{error}</Alert>}

      {/* MODO AUTÔNOMO: ATIVAR CLÍNICA COM VÁRIOS PSICÓLOGOS */}
      {papel === 'autonomo' && (
        <div className="grid gap-5 lg:grid-cols-5">
          <Card className="lg:col-span-3">
            <CardHeader>
              <div className="flex items-center gap-2 text-blue-700 mb-1">
                <Building2 className="h-5 w-5" />
                <Badge tone="blue">R$ 49/mês por acesso ativo</Badge>
              </div>
              <CardTitle>Transformar sua conta em Clínica com vários psicólogos</CardTitle>
              <CardDescription>
                Convide outros psicólogos para a sua equipe, cada um com login e senha próprios,
                sigilo absoluto de prontuários e 1 acesso de secretária gratuito.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={(e) => void handleSaveClinic(e)} className="space-y-4">
                <div>
                  <Label htmlFor="clinica-nome-init">Nome da clínica</Label>
                  <Input
                    id="clinica-nome-init"
                    value={nomeClinica}
                    onChange={(e) => setNomeClinica(e.target.value)}
                    placeholder="Ex.: Clínica Mente Leve"
                    required
                  />
                </div>

                <div>
                  <Label htmlFor="clinica-modo-init">Como prefere pagar as mensalidades?</Label>
                  <Select
                    id="clinica-modo-init"
                    value={modoCobranca}
                    onChange={(e) => setModoCobranca(e.target.value as ClinicBillingMode)}
                  >
                    <option value="centralizada">
                      Centralizada (padrão) — a conta principal paga todos os acessos numa cobrança só
                    </option>
                    <option value="compartilhada">
                      Compartilhada — cada psicólogo paga o próprio acesso de R$ 49/mês
                    </option>
                  </Select>
                  <p className="mt-1 text-[11px] text-slate-500">
                    Você pode trocar de modo depois (passa a valer na próxima cobrança, sem cobrar
                    duas vezes).
                  </p>
                </div>

                <div>
                  <Label htmlFor="clinica-agenda-init">Agenda compartilhada entre colegas</Label>
                  <Select
                    id="clinica-agenda-init"
                    value={nivelClinica}
                    onChange={(e) => setNivelClinica(e.target.value as ClinicSharingLevel)}
                  >
                    {SHARING_OPTIONS.map((o) => (
                      <option key={o.value} value={o.value}>
                        {o.label}
                      </option>
                    ))}
                  </Select>
                  <p className="mt-1 text-[11px] text-slate-500">
                    Cada psicólogo também decide individualmente se quer liberar a própria agenda.
                  </p>
                </div>

                <Button type="submit" size="lg" disabled={savingClinic} className="w-full sm:w-auto">
                  {savingClinic ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Ativando clínica...
                    </>
                  ) : (
                    <>
                      <Building2 className="h-4 w-4" />
                      Ativar minha clínica
                    </>
                  )}
                </Button>
              </form>
            </CardContent>
          </Card>

          <Card className="lg:col-span-2 border-emerald-200/70 bg-emerald-50/40">
            <CardHeader>
              <CardTitle className="text-base flex items-center gap-2 text-emerald-950">
                <ShieldCheck className="h-5 w-5 text-emerald-700" />
                Regras claras de sigilo e preço
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-xs text-slate-700 leading-relaxed">
              <p>
                <strong>1. Login individual:</strong> cada profissional cria o próprio login e
                senha — nunca existe senha compartilhada.
              </p>
              <p>
                <strong>2. Sigilo absoluto (CFP):</strong> cada psicólogo vê só os próprios
                pacientes, prontuários e financeiro. Nem a conta principal, nem colegas e nem a
                secretária veem prontuário alheio.
              </p>
              <p>
                <strong>3. 1 secretária grátis por clínica:</strong> vê a agenda da equipe para
                marcar/remarcar/confirmar presença, nome/telefone e pagamentos — nunca prontuário e
                nunca entra na mensalidade.
              </p>
              <p>
                <strong>4. R$ 49/mês por psicólogo ativo:</strong> os 14 dias grátis valem para a
                clínica toda uma única vez, quando a conta principal entra. Psicólogo convidado
                depois do teste já entra contando na mensalidade a partir da próxima cobrança, sem
                teste novo por pessoa.
              </p>
              <p>
                <strong>5. Se alguém sair da clínica:</strong> perde o acesso da clínica na hora,
                para de contar na próxima cobrança e mantém 100% dos próprios pacientes e
                prontuários.
              </p>
            </CardContent>
          </Card>
        </div>
      )}

      {/* CONTA PRINCIPAL DA CLÍNICA */}
      {papel === 'conta_principal' && clinica && resumo && (
        <>
          {clinica.aviso_pagamento_falho_em && (
            <Alert tone="warning" title="Atenção: pagamento pendente na cobrança centralizada">
              Identificamos uma pendência no pagamento da clínica. Regularize em{' '}
              <Link to="/configuracoes?secao=assinatura" className="font-semibold underline">
                Configurações &gt; Assinatura
              </Link>{' '}
              antes do fim da tolerância para evitar pausa nos acessos da equipe.
            </Alert>
          )}

          {/* Resumo da clínica e mensalidade */}
          <div className="grid gap-4 md:grid-cols-3">
            <Card>
              <CardContent className="p-5 space-y-1.5">
                <p className="text-xs font-semibold text-slate-500">Clínica e acessos ativos</p>
                <p className="font-display text-lg font-bold text-slate-900">{clinica.nome}</p>
                <div className="flex flex-wrap items-center gap-1.5 pt-1">
                  <Badge tone="blue">{resumo.acessos_pagantes ?? 1} psicólogo(s) ativo(s)</Badge>
                  {resumo.tem_secretaria_gratis && (
                    <Badge tone="emerald">1 secretária grátis</Badge>
                  )}
                </div>
              </CardContent>
            </Card>

            <Card className="border-blue-200/80 bg-blue-50/40">
              <CardContent className="p-5 space-y-1.5">
                <p className="text-xs font-semibold text-blue-800">Valor mensal da clínica</p>
                <p className="font-display text-2xl font-extrabold text-blue-950">
                  {formatCurrency(resumo.valor_mensal_final ?? 49)}
                  <span className="text-xs font-medium text-slate-500">/mês</span>
                </p>
                {resumo.desconto_clinica_ativo ? (
                  <p className="text-[11px] font-medium text-emerald-800 flex items-center gap-1">
                    <Percent className="h-3.5 w-3.5 shrink-0" />
                    Desconto aplicado ({formatCurrency(resumo.valor_novo_acesso ?? 49)}/acesso):{' '}
                    {resumo.desconto_clinica_motivo}
                    {resumo.desconto_clinica_fim &&
                      ` • até ${formatShortDatePtBr(resumo.desconto_clinica_fim)}`}
                  </p>
                ) : (
                  <p className="text-[11px] text-slate-600">
                    {resumo.acessos_pagantes ?? 1} acesso(s) × R$ 49,00 • Secretária: R$ 0,00
                  </p>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-5 space-y-2">
                <p className="text-xs font-semibold text-slate-500">Forma de cobrança</p>
                <p className="font-display text-base font-bold text-slate-900">
                  {clinica.modo_cobranca === 'centralizada'
                    ? 'Centralizada (conta principal paga)'
                    : 'Compartilhada (cada um paga o seu)'}
                </p>
                {clinica.proximo_modo_cobranca && (
                  <p className="text-[11px] font-semibold text-amber-800">
                    Muda para{' '}
                    {clinica.proximo_modo_cobranca === 'centralizada'
                      ? 'Centralizada'
                      : 'Compartilhada'}{' '}
                    na próxima cobrança.
                  </p>
                )}
                <Link to="/configuracoes?secao=assinatura" className="inline-block">
                  <Button size="sm" variant="outline">
                    <CreditCard className="h-3.5 w-3.5" />
                    Ver assinatura / pagar
                  </Button>
                </Link>
              </CardContent>
            </Card>
          </div>

          {/* Convidar psicólogo ou secretária */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base sm:text-lg flex items-center gap-2">
                <UserPlus className="h-5 w-5 text-blue-700" />
                Convidar psicólogo ou secretária
              </CardTitle>
              <CardDescription>
                A pessoa recebe um link único para criar o próprio login e senha (nunca senha
                compartilhada).
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <form onSubmit={(e) => void handleInvite(e)} className="grid gap-3 md:grid-cols-4">
                <div>
                  <Label htmlFor="inv-nome">Nome completo</Label>
                  <Input
                    id="inv-nome"
                    value={inviteNome}
                    onChange={(e) => setInviteNome(e.target.value)}
                    placeholder="Ex.: Dra. Ana Silva"
                    required
                  />
                </div>
                <div>
                  <Label htmlFor="inv-email">E-mail pessoal</Label>
                  <Input
                    id="inv-email"
                    type="email"
                    value={inviteEmail}
                    onChange={(e) => setInviteEmail(e.target.value)}
                    placeholder="ana@exemplo.com"
                    required
                  />
                </div>
                <div>
                  <Label htmlFor="inv-papel">Tipo de acesso</Label>
                  <Select
                    id="inv-papel"
                    value={invitePapel}
                    onChange={(e) =>
                      setInvitePapel(e.target.value as 'psicologo_afiliado' | 'secretaria')
                    }
                  >
                    <option value="psicologo_afiliado">
                      Psicólogo(a) ({formatCurrency(resumo.valor_novo_acesso ?? 49)}/mês)
                    </option>
                    <option value="secretaria" disabled={Boolean(resumo.tem_secretaria_gratis)}>
                      Secretária / Recepção (grátis — 1 por clínica)
                    </option>
                  </Select>
                </div>
                <div className="flex items-end">
                  <Button type="submit" disabled={inviting} className="w-full justify-center">
                    {inviting ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Enviando...
                      </>
                    ) : (
                      <>
                        <UserPlus className="h-4 w-4" />
                        Criar convite
                      </>
                    )}
                  </Button>
                </div>
              </form>

              {/* Prévia transparente do valor antes de confirmar */}
              <div className="rounded-xl border border-slate-200 bg-slate-50/80 px-4 py-3 text-xs text-slate-700">
                {invitePapel === 'secretaria' ? (
                  <p>
                    <strong>Acesso gratuito (R$ 0,00):</strong> cada clínica tem direito a 1
                    secretária grátis. Ela vê agenda (marcar, remarcar, confirmar), nome/telefone
                    dos pacientes e pagamentos — <strong>nunca</strong> prontuários, notas clínicas
                    nem configurações de preço/assinatura.
                  </p>
                ) : (
                  <p>
                    <strong>Transparência na mensalidade (sem teste novo por convidado):</strong> os
                    14 dias grátis valem para a clínica toda uma única vez, quando a conta principal
                    entra. Psicólogo convidado depois do teste já entra contando na mensalidade a
                    partir da próxima cobrança.{' '}
                    {clinica.modo_cobranca === 'centralizada' ? (
                      <>
                        Com este novo acesso, o valor mensal total da clínica passa de{' '}
                        <strong>{formatCurrency(resumo.valor_mensal_final ?? 49)}</strong> para{' '}
                        <strong>{formatCurrency(resumo.valor_se_adicionar_um ?? 98)}/mês</strong> a
                        partir da próxima cobrança.
                      </>
                    ) : (
                      <>
                        No modo compartilhado, este acesso pagará{' '}
                        <strong>{formatCurrency(resumo.valor_novo_acesso ?? 49)}/mês</strong>{' '}
                        diretamente (sem teste grátis separado).
                      </>
                    )}
                  </p>
                )}
              </div>

              {lastInviteLink && (
                <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4 space-y-2.5">
                  <p className="text-xs font-semibold text-emerald-950">
                    Link exclusivo do convite (pessoal e de uso único):
                  </p>
                  <div className="flex flex-col gap-2 sm:flex-row">
                    <Input value={lastInviteLink} readOnly className="bg-white text-xs font-mono" />
                    <Button type="button" variant="outline" onClick={() => void handleCopyInviteLink()}>
                      {copiedInvite ? <Check className="h-4 w-4 text-emerald-600" /> : <Copy className="h-4 w-4" />}
                      {copiedInvite ? 'Copiado!' : 'Copiar link'}
                    </Button>
                    <a
                      href={`https://wa.me/?text=${encodeURIComponent(
                        `Olá! Segue o link do seu convite para entrar na clínica ${clinica.nome} no GimPsique (você vai criar seu próprio login e senha): ${lastInviteLink}`,
                      )}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl border border-emerald-300 bg-emerald-600 px-3.5 text-xs font-semibold text-white hover:bg-emerald-700"
                    >
                      <WhatsAppLogo className="h-4 w-4" />
                      WhatsApp
                    </a>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Membros da clínica */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base sm:text-lg flex items-center gap-2">
                <Users className="h-5 w-5 text-blue-700" />
                Acessos da clínica ({estado?.membros.length ?? 0})
              </CardTitle>
              <CardDescription>
                Você pode desligar qualquer acesso a qualquer hora — quem sai perde o acesso da
                clínica na hora e para de contar na próxima cobrança.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {(estado?.membros ?? []).map((m) => (
                <div
                  key={m.id}
                  className="flex flex-col gap-3 rounded-2xl border border-slate-200/80 p-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-sm text-slate-900">{m.nome}</span>
                      <Badge
                        tone={
                          m.papel === 'conta_principal'
                            ? 'blue'
                            : m.papel === 'secretaria'
                              ? 'emerald'
                              : 'slate'
                        }
                      >
                        {m.papel === 'conta_principal'
                          ? 'Conta principal'
                          : m.papel === 'secretaria'
                            ? 'Secretária (grátis)'
                            : 'Psicólogo(a) afiliado(a)'}
                      </Badge>
                      <Badge tone={m.status === 'ativo' ? 'emerald' : 'amber'}>
                        {m.status === 'ativo' ? 'Ativo' : 'Pausado'}
                      </Badge>
                    </div>
                    <p className="text-xs text-slate-600 break-all">
                      {m.email}
                      {m.crp ? ` • CRP ${m.crp}` : ''}
                    </p>
                    {m.pricing && (
                      <p className="text-xs text-slate-700">
                        Valor do acesso:{' '}
                        <strong>
                          {m.papel === 'secretaria'
                            ? 'Grátis (R$ 0,00)'
                            : `${formatCurrency(m.pricing.valorFinal)}/mês`}
                        </strong>
                        {m.pricing.descontoAplicado && (
                          <span className="ml-1.5 text-emerald-700 font-medium">
                            (de {formatCurrency(m.pricing.valorBase)} — {m.pricing.descontoMotivo}
                            {m.pricing.descontoFim ? ` até ${formatShortDatePtBr(m.pricing.descontoFim)}` : ''})
                          </span>
                        )}
                      </p>
                    )}
                    {m.papel !== 'secretaria' && (
                      <p className="text-[11px] text-slate-500">
                        Agenda para colegas:{' '}
                        {SHARING_OPTIONS.find((o) => o.value === m.compartilhar_agenda_nivel)?.label}
                      </p>
                    )}
                  </div>

                  {m.papel !== 'conta_principal' && (
                    <Button
                      size="sm"
                      variant="outline"
                      className="text-rose-700 border-rose-200 hover:bg-rose-50 shrink-0"
                      onClick={() =>
                        setConfirmRemove({
                          psicologoId: m.psicologo_id,
                          nome: m.nome,
                          papel: m.papel,
                        })
                      }
                    >
                      <UserMinus className="h-4 w-4" />
                      Desligar acesso
                    </Button>
                  )}
                </div>
              ))}

              {(estado?.convites_pendentes.length ?? 0) > 0 && (
                <div className="pt-3 border-t border-slate-100 space-y-2">
                  <p className="text-xs font-semibold text-slate-600">Convites pendentes</p>
                  {estado?.convites_pendentes.map((cv) => (
                    <div
                      key={cv.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-dashed border-amber-300 bg-amber-50/40 px-3.5 py-2.5 text-xs"
                    >
                      <div>
                        <strong>{cv.nome_sugerido}</strong> ({cv.email}) •{' '}
                        {cv.papel === 'secretaria' ? 'Secretária (grátis)' : 'Psicólogo(a)'} •
                        Expira em {formatShortDatePtBr(cv.expires_at)}
                      </div>
                      <Button
                        size="sm"
                        variant="ghost"
                        className="text-rose-700"
                        disabled={busyAction}
                        onClick={() => void handleCancelInvite(cv.id)}
                      >
                        Cancelar convite
                      </Button>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Configurações de agenda compartilhada + modo de cobrança */}
          <div className="grid gap-5 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Regras da clínica</CardTitle>
                <CardDescription>
                  Defina o nome, o limite de agenda compartilhada e o modo de pagamento.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <form onSubmit={(e) => void handleSaveClinic(e)} className="space-y-4">
                  <div>
                    <Label htmlFor="edit-clinica-nome">Nome da clínica</Label>
                    <Input
                      id="edit-clinica-nome"
                      value={nomeClinica}
                      onChange={(e) => setNomeClinica(e.target.value)}
                      required
                    />
                  </div>
                  <div>
                    <Label htmlFor="edit-clinica-nivel">
                      Nível máximo de agenda compartilhada entre colegas
                    </Label>
                    <Select
                      id="edit-clinica-nivel"
                      value={nivelClinica}
                      onChange={(e) => setNivelClinica(e.target.value as ClinicSharingLevel)}
                    >
                      {SHARING_OPTIONS.map((o) => (
                        <option key={o.value} value={o.value}>
                          {o.label}
                        </option>
                      ))}
                    </Select>
                  </div>
                  <div>
                    <Label htmlFor="edit-clinica-modo">Modo de cobrança da clínica</Label>
                    <Select
                      id="edit-clinica-modo"
                      value={modoCobranca}
                      onChange={(e) => setModoCobranca(e.target.value as ClinicBillingMode)}
                    >
                      <option value="centralizada">
                        Centralizada — conta principal paga todos os acessos numa cobrança só
                      </option>
                      <option value="compartilhada">
                        Compartilhada — cada psicólogo paga o próprio acesso
                      </option>
                    </Select>
                    <p className="mt-1 text-[11px] text-slate-500">
                      Trocar o modo vale a partir da próxima cobrança, sem cobrar duas vezes no
                      mesmo mês.
                    </p>
                  </div>
                  <Button type="submit" disabled={savingClinic}>
                    {savingClinic ? 'Salvando...' : 'Salvar regras da clínica'}
                  </Button>
                </form>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-base flex items-center gap-2">
                  <CalendarDays className="h-4 w-4 text-blue-700" />
                  Sua própria agenda + números do mês
                </CardTitle>
                <CardDescription>
                  Números agregados da equipe (nunca conteúdo de prontuário alheio).
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div>
                  <Label htmlFor="owner-my-sharing">Como a SUA agenda aparece para colegas</Label>
                  <Select
                    id="owner-my-sharing"
                    value={mySharing}
                    disabled={savingMySharing}
                    onChange={(e) => void handleSaveMySharing(e.target.value as ClinicSharingLevel)}
                  >
                    {SHARING_OPTIONS.map((o) => (
                      <option key={o.value} value={o.value}>
                        {o.label}
                      </option>
                    ))}
                  </Select>
                </div>

                {estado?.numeros_clinica?.por_psicologo && (
                  <div className="rounded-xl border border-slate-200 overflow-hidden">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-50 text-slate-600">
                        <tr>
                          <th className="px-3 py-2 font-semibold">Profissional</th>
                          <th className="px-3 py-2 font-semibold text-right">Mês</th>
                          <th className="px-3 py-2 font-semibold text-right">Realizadas</th>
                          <th className="px-3 py-2 font-semibold text-right">Agendadas</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {estado.numeros_clinica.por_psicologo.map((row) => (
                          <tr key={row.psicologo_id}>
                            <td className="px-3 py-2 font-medium text-slate-800">{row.nome}</td>
                            <td className="px-3 py-2 text-right">{row.sessoes_mes}</td>
                            <td className="px-3 py-2 text-right text-emerald-700 font-semibold">
                              {row.realizadas_mes}
                            </td>
                            <td className="px-3 py-2 text-right text-blue-700">
                              {row.agendadas_futuras}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>

          {/* Registro de auditoria */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base flex items-center gap-2">
                <History className="h-4 w-4 text-slate-600" />
                Registro de alterações e acessos da clínica
              </CardTitle>
              <CardDescription>
                Toda liberação, mudança de regra e desligamento fica registrada com quem fez,
                quando e o quê.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {(estado?.auditoria.length ?? 0) === 0 ? (
                <p className="text-xs text-slate-500">Nenhum evento registrado ainda.</p>
              ) : (
                <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                  {estado?.auditoria.map((item) => (
                    <div
                      key={item.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-100 bg-slate-50/70 px-3 py-2 text-xs"
                    >
                      <div>
                        <strong className="text-slate-900">{item.ator_nome}</strong> —{' '}
                        <span>{AUDIT_LABELS[item.acao] || item.acao}</span>
                        {item.alvo_nome && (
                          <span className="text-slate-600"> ({item.alvo_nome})</span>
                        )}
                      </div>
                      <span className="text-[11px] text-slate-500">
                        {formatShortDatePtBr(item.created_at)} às {formatTimePtBr(item.created_at)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </>
      )}

      {/* PSICÓLOGO AFILIADO */}
      {papel === 'psicologo_afiliado' && clinica && (
        <div className="grid gap-5 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <div className="flex items-center gap-2 mb-1">
                <Building2 className="h-5 w-5 text-blue-700" />
                <Badge tone="blue">Psicólogo(a) afiliado(a)</Badge>
              </div>
              <CardTitle>Clínica {clinica.nome}</CardTitle>
              <CardDescription>
                Seus pacientes, prontuários, evoluções e financeiro são 100% seus e invisíveis
                para a clínica, colegas e secretária.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3.5 space-y-1 text-xs">
                <p>
                  <strong>Cobrança da clínica:</strong>{' '}
                  {clinica.modo_cobranca === 'centralizada'
                    ? 'Centralizada (paga pela conta principal da clínica)'
                    : 'Compartilhada (cada profissional paga o próprio acesso)'}
                </p>
                {estado?.meu_membro?.pricing && (
                  <p>
                    <strong>Valor do seu acesso:</strong>{' '}
                    {formatCurrency(estado.meu_membro.pricing.valorFinal)}/mês
                    {estado.meu_membro.pricing.descontoAplicado && (
                      <span className="ml-1 text-emerald-700 font-semibold">
                        ({estado.meu_membro.pricing.descontoMotivo})
                      </span>
                    )}
                  </p>
                )}
              </div>

              <div>
                <Label htmlFor="aff-sharing">
                  Compartilhar minha agenda com colegas da clínica
                </Label>
                <Select
                  id="aff-sharing"
                  value={mySharing}
                  disabled={savingMySharing}
                  onChange={(e) => void handleSaveMySharing(e.target.value as ClinicSharingLevel)}
                >
                  {SHARING_OPTIONS.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </Select>
                <p className="mt-1 text-[11px] text-slate-500">
                  Mesmo liberando a agenda, nenhum prontuário ou anotação clínica é compartilhado.
                </p>
              </div>
            </CardContent>
          </Card>

          <Card className="border-rose-200/70">
            <CardHeader>
              <CardTitle className="text-base text-slate-900">Sair da clínica</CardTitle>
              <CardDescription>
                Você pode sair da clínica quando quiser sem perder nenhum dado clínico.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4 text-xs text-slate-600 leading-relaxed">
              <p>
                Ao sair, o vínculo com a clínica é encerrado na hora (a clínica não vê mais nada
                seu e seu acesso para de contar na mensalidade dela na próxima cobrança).
              </p>
              <p>
                <strong>Seus pacientes, prontuários e financeiro continuam 100% com você</strong>:
                você pode exportar tudo em{' '}
                <Link to="/configuracoes?secao=seguranca" className="font-semibold text-blue-700 underline">
                  Configurações &gt; Segurança
                </Link>{' '}
                e continuar usando o GimPsique como conta própria por R$ 49,00/mês.
              </p>
              <Button
                variant="outline"
                className="text-rose-700 border-rose-200 hover:bg-rose-50"
                onClick={() => setConfirmLeaveSelf(true)}
              >
                <LogOut className="h-4 w-4" />
                Sair da clínica e virar conta própria
              </Button>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Modal confirmar desligamento de membro */}
      {confirmRemove && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <Card className="w-full max-w-md bg-white">
            <CardHeader className="flex flex-row items-start justify-between">
              <div className="flex items-center gap-2 text-rose-700">
                <AlertTriangle className="h-5 w-5" />
                <CardTitle className="text-base">Desligar acesso de {confirmRemove.nome}?</CardTitle>
              </div>
              <button
                type="button"
                onClick={() => setConfirmRemove(null)}
                className="cursor-pointer p-1 text-slate-400"
              >
                <X className="h-4 w-4" />
              </button>
            </CardHeader>
            <CardContent className="space-y-4 text-xs sm:text-sm text-slate-600">
              {confirmRemove.papel === 'secretaria' ? (
                <p>
                  A secretária perde o acesso à clínica <strong>imediatamente</strong>.
                </p>
              ) : (
                <p>
                  O vínculo com a clínica é encerrado <strong>na hora</strong> e este acesso para de
                  contar na mensalidade da clínica a partir da próxima cobrança. Os pacientes e
                  prontuários deste(a) profissional continuam preservados com ele(a), sem que a
                  clínica veja mais nada depois da saída.
                </p>
              )}
              <div className="flex justify-end gap-2">
                <Button variant="outline" onClick={() => setConfirmRemove(null)}>
                  Voltar
                </Button>
                <Button
                  className="bg-rose-600 hover:bg-rose-700 text-white"
                  disabled={busyAction}
                  onClick={() => void handleConfirmRemoveMember()}
                >
                  {busyAction ? 'Desligando...' : 'Sim, desligar agora'}
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Modal confirmar saída voluntária */}
      {confirmLeaveSelf && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <Card className="w-full max-w-md bg-white">
            <CardHeader className="flex flex-row items-start justify-between">
              <CardTitle className="text-base">Confirmar saída da clínica?</CardTitle>
              <button
                type="button"
                onClick={() => setConfirmLeaveSelf(false)}
                className="cursor-pointer p-1 text-slate-400"
              >
                <X className="h-4 w-4" />
              </button>
            </CardHeader>
            <CardContent className="space-y-4 text-xs sm:text-sm text-slate-600">
              <p>
                Nenhum paciente ou prontuário seu será apagado. Sua conta passa a ser individual
                (R$ 49,00/mês) e a clínica deixa de enxergar sua agenda e números na hora.
              </p>
              <div className="flex justify-end gap-2">
                <Button variant="outline" onClick={() => setConfirmLeaveSelf(false)}>
                  Cancelar
                </Button>
                <Button
                  className="bg-rose-600 hover:bg-rose-700 text-white"
                  disabled={busyAction}
                  onClick={() => void handleConfirmLeaveSelf()}
                >
                  {busyAction ? 'Saindo...' : 'Confirmar saída da clínica'}
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  )
}
