import { useState, type FormEvent } from 'react'
import {
  Building2,
  KeyRound,
  Loader2,
  Minus,
  PauseCircle,
  Percent,
  PlayCircle,
  Plus,
  UserMinus,
  Users,
} from 'lucide-react'
import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/card'
import { Input, Label } from '@/components/ui/input'
import {
  alterarStatusMembroClinica,
  definirDescontoClinicaOuAcesso,
  enviarLinkRedefinirSenhaAdmin,
  type AdminClinicaMembroRow,
  type AdminClinicaRow,
  type AdminPsicologoRow,
} from '@/lib/adminApi'
import { evaluateSubscriptionAccess } from '@/lib/subscriptionAccess'
import { cn, formatCurrency, formatShortDatePtBr } from '@/lib/utils'

interface Props {
  clinica: AdminClinicaRow
  ownerRow: AdminPsicologoRow
  expanded: boolean
  onToggleExpand: () => void
  onUpdated: () => Promise<void>
  onSuccessMessage: (msg: string) => void
  onErrorMessage: (msg: string) => void
}

interface DiscountEditorState {
  escopo: 'clinica' | 'acesso'
  psicologoId?: string
  titulo: string
  valorFixo: string
  percentual: string
  motivo: string
  dataInicio: string
  dataFim: string
}

export function ClinicaAdminCard({
  clinica,
  ownerRow,
  expanded,
  onToggleExpand,
  onUpdated,
  onSuccessMessage,
  onErrorMessage,
}: Props) {
  const [busyKey, setBusyKey] = useState<string | null>(null)
  const [discountEditor, setDiscountEditor] = useState<DiscountEditorState | null>(null)
  const [localError, setLocalError] = useState<string | null>(null)

  const access = evaluateSubscriptionAccess(ownerRow, ownerRow.email)
  const selo: { label: string; tone: 'emerald' | 'blue' | 'amber' | 'rose' } =
    access.state === 'active_paid'
      ? { label: 'Pago', tone: 'emerald' }
      : access.state === 'active_trial'
        ? { label: 'Em teste', tone: 'blue' }
        : access.state === 'grace_period'
          ? { label: 'Tolerância', tone: 'amber' }
          : { label: access.state === 'blocked_manual' ? 'Bloqueado' : 'Vencido', tone: 'rose' }

  const hasClinicDiscount =
    (clinica.desconto_valor_fixo_acesso !== null &&
      clinica.desconto_valor_fixo_acesso !== undefined &&
      Number(clinica.desconto_valor_fixo_acesso) < 49) ||
    Number(clinica.desconto_percent ?? 0) > 0

  async function handleSaveDiscount(e: FormEvent) {
    e.preventDefault()
    if (!discountEditor) return
    setLocalError(null)
    if (!discountEditor.motivo.trim()) {
      setLocalError('Informe o motivo do desconto (ex.: desconto por quantidade de acessos).')
      return
    }
    const fixedNum = discountEditor.valorFixo.trim()
      ? Number(discountEditor.valorFixo.replace(',', '.'))
      : null
    const pctNum = discountEditor.percentual.trim()
      ? Number(discountEditor.percentual.replace(',', '.'))
      : null

    if (fixedNum === null && (pctNum === null || pctNum <= 0)) {
      setLocalError('Informe o valor final por acesso (ex.: 45 ou 40) ou um percentual de desconto.')
      return
    }

    setBusyKey('discount_save')
    try {
      await definirDescontoClinicaOuAcesso({
        escopo: discountEditor.escopo,
        clinicaId: clinica.id,
        psicologoId: discountEditor.psicologoId,
        valorFixo: fixedNum,
        percentual: fixedNum !== null ? null : pctNum,
        motivo: discountEditor.motivo.trim(),
        dataInicio: discountEditor.dataInicio || null,
        dataFim: discountEditor.dataFim || null,
      })
      setDiscountEditor(null)
      onSuccessMessage('Desconto salvo com sucesso e já refletido no valor final.')
      await onUpdated()
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Não foi possível salvar o desconto.')
    } finally {
      setBusyKey(null)
    }
  }

  async function handleClearDiscount(escopo: 'clinica' | 'acesso', psicologoId?: string) {
    setBusyKey(`clear_${escopo}_${psicologoId ?? clinica.id}`)
    try {
      await definirDescontoClinicaOuAcesso({
        escopo,
        clinicaId: clinica.id,
        psicologoId,
        limpar: true,
      })
      setDiscountEditor(null)
      onSuccessMessage('Desconto removido.')
      await onUpdated()
    } catch (err) {
      onErrorMessage(err instanceof Error ? err.message : 'Não foi possível remover o desconto.')
    } finally {
      setBusyKey(null)
    }
  }

  async function handleMemberAction(
    membro: AdminClinicaMembroRow,
    operacao: 'pausar' | 'reativar' | 'desligar',
  ) {
    if (
      operacao === 'desligar' &&
      !window.confirm(
        membro.papel === 'secretaria'
          ? `Desligar a secretária ${membro.nome} da clínica ${clinica.nome}? Ela perderá o acesso na hora.`
          : `Desligar ${membro.nome} da clínica ${clinica.nome}? Os pacientes e prontuários dele(a) serão mantidos intactos e o acesso deixará de contar na próxima cobrança da clínica.`,
      )
    ) {
      return
    }
    setBusyKey(`${operacao}_${membro.psicologo_id}`)
    try {
      await alterarStatusMembroClinica({
        clinicaId: clinica.id,
        psicologoId: membro.psicologo_id,
        operacao,
      })
      onSuccessMessage(
        operacao === 'pausar'
          ? `Acesso de ${membro.nome} pausado.`
          : operacao === 'reativar'
            ? `Acesso de ${membro.nome} reativado.`
            : `${membro.nome} desligado(a) da clínica.`,
      )
      await onUpdated()
    } catch (err) {
      onErrorMessage(err instanceof Error ? err.message : 'Não foi possível atualizar o afiliado.')
    } finally {
      setBusyKey(null)
    }
  }

  async function handleSendPasswordResetLink(targetId: string, nome: string) {
    if (
      !window.confirm(
        `Enviar link temporário para ${nome} redefinir a própria senha pelo e-mail? (Você não verá nem trocará a senha na mão.)`,
      )
    ) {
      return
    }
    setBusyKey(`reset_link_${targetId}`)
    try {
      const res = await enviarLinkRedefinirSenhaAdmin(targetId)
      onSuccessMessage(res.mensagem)
    } catch (err) {
      onErrorMessage(
        err instanceof Error
          ? err.message
          : 'Não foi possível enviar o link de redefinição agora.',
      )
    } finally {
      setBusyKey(null)
    }
  }

  return (
    <div className="rounded-2xl border-2 border-blue-200/80 bg-white shadow-xs transition-colors">
      {/* Cabeçalho do cartão da dona da clínica (ex.: Bia) */}
      <div className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
        <button
          type="button"
          onClick={onToggleExpand}
          aria-expanded={expanded}
          className="flex-1 text-left cursor-pointer min-w-0 space-y-1.5"
        >
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-display text-sm sm:text-base font-bold text-slate-900">
              {ownerRow.nome}
            </span>
            <Badge tone="blue">
              <Building2 className="h-3 w-3" />
              Clínica {clinica.nome}
            </Badge>
            <Badge tone="slate">
              <Users className="h-3 w-3" />
              {clinica.total_afiliados}{' '}
              {clinica.total_afiliados === 1 ? 'afiliado' : 'afiliados'}
            </Badge>
            {clinica.tem_secretaria_gratis && <Badge tone="emerald">Secretária grátis</Badge>}
            <Badge tone={selo.tone}>{selo.label}</Badge>
          </div>

          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600">
            <span className="break-all">{ownerRow.email}</span>
            <span>•</span>
            <span>
              Total mensal:{' '}
              <strong className="text-blue-900">
                {formatCurrency(clinica.valor_total_mensal)}/mês
              </strong>{' '}
              ({clinica.acessos_pagantes} acesso(s) pagante(s))
            </span>
            <span>•</span>
            <span>
              Cobrança:{' '}
              <strong>
                {clinica.modo_cobranca === 'centralizada' ? 'Centralizada' : 'Compartilhada'}
              </strong>
            </span>
          </div>

          {hasClinicDiscount && clinica.desconto_motivo && (
            <p className="text-[11px] font-medium text-emerald-700">
              Desconto da clínica ativo: {clinica.desconto_motivo}
              {clinica.desconto_valor_fixo_acesso !== null &&
                ` (${formatCurrency(Number(clinica.desconto_valor_fixo_acesso))}/acesso)`}
              {clinica.desconto_inicio && ` • início ${formatShortDatePtBr(clinica.desconto_inicio)}`}
              {clinica.desconto_fim && ` • fim ${formatShortDatePtBr(clinica.desconto_fim)}`}
            </p>
          )}
        </button>

        <Button
          type="button"
          size="sm"
          variant={expanded ? 'secondary' : 'outline'}
          onClick={onToggleExpand}
          className="shrink-0 self-start sm:self-center"
        >
          {expanded ? <Minus className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
          Afiliados ({clinica.total_afiliados})
        </Button>
      </div>

      {/* Área expandida: ajustes da clínica + lista de afiliados */}
      {expanded && (
        <div className="border-t border-blue-100 bg-slate-50/60 p-4 space-y-4 rounded-b-2xl">
          {/* Ações diretas da clínica toda e da conta principal */}
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="bg-white"
              onClick={() => {
                setLocalError(null)
                setDiscountEditor({
                  escopo: 'clinica',
                  titulo: `Desconto na clínica toda (${clinica.nome})`,
                  valorFixo:
                    clinica.desconto_valor_fixo_acesso !== null &&
                    clinica.desconto_valor_fixo_acesso !== undefined
                      ? String(clinica.desconto_valor_fixo_acesso)
                      : '',
                  percentual:
                    Number(clinica.desconto_percent ?? 0) > 0
                      ? String(clinica.desconto_percent)
                      : '',
                  motivo: clinica.desconto_motivo || '',
                  dataInicio: clinica.desconto_inicio ? String(clinica.desconto_inicio).slice(0, 10) : '',
                  dataFim: clinica.desconto_fim ? String(clinica.desconto_fim).slice(0, 10) : '',
                })
              }}
            >
              <Percent className="h-3.5 w-3.5" />
              Desconto na clínica toda
            </Button>

            {hasClinicDiscount && (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                className="text-rose-700"
                disabled={busyKey === `clear_clinica_${clinica.id}`}
                onClick={() => void handleClearDiscount('clinica')}
              >
                Remover desconto da clínica
              </Button>
            )}

            <Button
              type="button"
              size="sm"
              variant="outline"
              className="bg-white"
              disabled={busyKey === `reset_link_${ownerRow.id}`}
              onClick={() => void handleSendPasswordResetLink(ownerRow.id, ownerRow.nome)}
            >
              {busyKey === `reset_link_${ownerRow.id}` ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <KeyRound className="h-3.5 w-3.5" />
              )}
              Enviar link pra redefinir a senha ({ownerRow.nome.split(' ')[0]})
            </Button>
          </div>

          {/* Editor inline de desconto (clínica ou acesso) */}
          {discountEditor && (
            <form
              onSubmit={(e) => void handleSaveDiscount(e)}
              className="rounded-2xl border border-emerald-200 bg-white p-4 space-y-3"
            >
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs sm:text-sm font-bold text-slate-900">
                  {discountEditor.titulo}
                </p>
                <button
                  type="button"
                  onClick={() => setDiscountEditor(null)}
                  className="text-xs text-slate-500 hover:text-slate-800 cursor-pointer"
                >
                  Fechar
                </button>
              </div>
              {localError && <Alert tone="error">{localError}</Alert>}
              <div className="grid gap-3 sm:grid-cols-4">
                <div>
                  <Label className="text-xs">Valor por acesso (R$)</Label>
                  <Input
                    type="text"
                    placeholder="Ex.: 45 ou 40"
                    value={discountEditor.valorFixo}
                    onChange={(e) =>
                      setDiscountEditor((prev) =>
                        prev ? { ...prev, valorFixo: e.target.value, percentual: '' } : prev,
                      )
                    }
                    className="h-9 text-xs"
                  />
                </div>
                <div>
                  <Label className="text-xs">Ou desconto (%)</Label>
                  <Input
                    type="text"
                    placeholder="Ex.: 15"
                    value={discountEditor.percentual}
                    onChange={(e) =>
                      setDiscountEditor((prev) =>
                        prev ? { ...prev, percentual: e.target.value, valorFixo: '' } : prev,
                      )
                    }
                    className="h-9 text-xs"
                  />
                </div>
                <div>
                  <Label className="text-xs">Data início (opcional)</Label>
                  <Input
                    type="date"
                    value={discountEditor.dataInicio}
                    onChange={(e) =>
                      setDiscountEditor((prev) =>
                        prev ? { ...prev, dataInicio: e.target.value } : prev,
                      )
                    }
                    className="h-9 text-xs"
                  />
                </div>
                <div>
                  <Label className="text-xs">Data fim (opcional)</Label>
                  <Input
                    type="date"
                    value={discountEditor.dataFim}
                    onChange={(e) =>
                      setDiscountEditor((prev) =>
                        prev ? { ...prev, dataFim: e.target.value } : prev,
                      )
                    }
                    className="h-9 text-xs"
                  />
                </div>
              </div>
              <div>
                <Label className="text-xs">Motivo registrado (obrigatório)</Label>
                <Input
                  type="text"
                  placeholder="Ex.: Desconto por volume (5 acessos na clínica)"
                  value={discountEditor.motivo}
                  onChange={(e) =>
                    setDiscountEditor((prev) => (prev ? { ...prev, motivo: e.target.value } : prev))
                  }
                  className="h-9 text-xs"
                  required
                />
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Button type="submit" size="sm" disabled={busyKey === 'discount_save'}>
                  {busyKey === 'discount_save' ? 'Salvando...' : 'Salvar desconto'}
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => setDiscountEditor(null)}
                >
                  Cancelar
                </Button>
              </div>
            </form>
          )}

          {/* Lista de afiliados da clínica */}
          <div className="space-y-2.5">
            <p className="text-xs font-bold uppercase tracking-wide text-slate-500">
              Psicólogos e secretária afiliados a {clinica.nome}
            </p>
            {clinica.afiliados.length === 0 ? (
              <p className="rounded-xl border border-dashed border-slate-200 bg-white px-4 py-3 text-xs text-slate-500">
                Esta clínica ainda não tem outros afiliados ativos.
              </p>
            ) : (
              clinica.afiliados.map((af) => {
                const isSecretaria = af.papel === 'secretaria'
                return (
                  <div
                    key={af.id}
                    className={cn(
                      'rounded-xl border bg-white p-3.5 space-y-2.5',
                      af.status === 'pausado' ? 'border-amber-300 bg-amber-50/30' : 'border-slate-200',
                    )}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="space-y-0.5 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-semibold text-sm text-slate-900">{af.nome}</span>
                          <Badge tone={isSecretaria ? 'emerald' : 'blue'}>
                            {isSecretaria ? 'Secretária (grátis)' : 'Psicólogo afiliado'}
                          </Badge>
                          <Badge tone={af.status === 'ativo' ? 'emerald' : 'amber'}>
                            {af.status === 'ativo' ? 'Ativo' : 'Pausado'}
                          </Badge>
                        </div>
                        <p className="text-xs text-slate-600 break-all">
                          {af.email}
                          {af.crp ? ` • CRP ${af.crp}` : ''}
                        </p>
                      </div>

                      <div className="text-right shrink-0">
                        <p className="text-sm font-bold text-slate-900">
                          {isSecretaria
                            ? 'R$ 0,00 (grátis)'
                            : `${formatCurrency(af.valor_final_acesso)}/mês`}
                        </p>
                        {af.desconto_origem !== 'nenhum' && af.desconto_motivo_efetivo && (
                          <p className="text-[11px] font-medium text-emerald-700">
                            {af.desconto_origem === 'acesso' ? 'Desconto no acesso' : 'Desconto da clínica'}:{' '}
                            {af.desconto_motivo_efetivo}
                            {af.desconto_fim_efetivo
                              ? ` (até ${formatShortDatePtBr(af.desconto_fim_efetivo)})`
                              : ''}
                          </p>
                        )}
                      </div>
                    </div>

                    {/* Ações explícitas no cartão (sem menu escondido!) */}
                    <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-slate-100">
                      {!isSecretaria && (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            setLocalError(null)
                            setDiscountEditor({
                              escopo: 'acesso',
                              psicologoId: af.psicologo_id,
                              titulo: `Desconto neste acesso (${af.nome})`,
                              valorFixo:
                                af.valor_acesso_personalizado !== null &&
                                af.valor_acesso_personalizado !== undefined
                                  ? String(af.valor_acesso_personalizado)
                                  : '',
                              percentual:
                                Number(af.desconto_percent ?? 0) > 0
                                  ? String(af.desconto_percent)
                                  : '',
                              motivo: af.desconto_motivo || '',
                              dataInicio: af.desconto_inicio
                                ? String(af.desconto_inicio).slice(0, 10)
                                : '',
                              dataFim: af.desconto_fim ? String(af.desconto_fim).slice(0, 10) : '',
                            })
                          }}
                        >
                          <Percent className="h-3.5 w-3.5" />
                          Desconto neste acesso
                        </Button>
                      )}

                      {!isSecretaria && af.desconto_origem === 'acesso' && (
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          className="text-rose-700"
                          onClick={() => void handleClearDiscount('acesso', af.psicologo_id)}
                        >
                          Limpar desconto
                        </Button>
                      )}

                      {af.status === 'ativo' ? (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={busyKey === `pausar_${af.psicologo_id}`}
                          onClick={() => void handleMemberAction(af, 'pausar')}
                        >
                          <PauseCircle className="h-3.5 w-3.5" />
                          Pausar
                        </Button>
                      ) : (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={busyKey === `reativar_${af.psicologo_id}`}
                          onClick={() => void handleMemberAction(af, 'reativar')}
                        >
                          <PlayCircle className="h-3.5 w-3.5" />
                          Reativar
                        </Button>
                      )}

                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="text-rose-700 border-rose-200 hover:bg-rose-50"
                        disabled={busyKey === `desligar_${af.psicologo_id}`}
                        onClick={() => void handleMemberAction(af, 'desligar')}
                      >
                        <UserMinus className="h-3.5 w-3.5" />
                        Desligar
                      </Button>

                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={busyKey === `reset_link_${af.psicologo_id}`}
                        onClick={() => void handleSendPasswordResetLink(af.psicologo_id, af.nome)}
                      >
                        {busyKey === `reset_link_${af.psicologo_id}` ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <KeyRound className="h-3.5 w-3.5" />
                        )}
                        Enviar link pra redefinir a senha
                      </Button>
                    </div>
                  </div>
                )
              })
            )}
          </div>
        </div>
      )}
    </div>
  )
}
