import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  Bell,
  Check,
  Copy,
  KeyRound,
  Loader2,
  ShieldCheck,
  X,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Select } from '@/components/ui/input'
import { useAuth } from '@/contexts/AuthContext'
import {
  COLAB_LIBERACAO_PERIODO_OPTIONS,
  gerarCodigoManualDono,
  marcarNotificacoesColabLidas,
  obterAlertasColaboradores,
  responderSolicitacaoEntrada,
  type ColabAlertasRapidosResponse,
} from '@/lib/colaboradoresApi'

export function ColaboradorAlertBar() {
  const { psicologo } = useAuth()
  const [data, setData] = useState<ColabAlertasRapidosResponse | null>(null)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [periodBySolId, setPeriodBySolId] = useState<Record<string, number>>({})
  const [manualCodeBySolId, setManualCodeBySolId] = useState<Record<string, string>>({})
  const [copiedSolId, setCopiedSolId] = useState<string | null>(null)
  const [feedback, setFeedback] = useState<string | null>(null)

  const loadAlertas = useCallback(async () => {
    if (!psicologo?.id) return
    try {
      const res = await obterAlertasColaboradores()
      setData(res)
    } catch {
      // silencioso para nunca atrapalhar a navegação
    }
  }, [psicologo?.id])

  useEffect(() => {
    if (!psicologo?.id) return
    void loadAlertas()
    const timer = window.setInterval(() => {
      void loadAlertas()
    }, 20000)
    return () => window.clearInterval(timer)
  }, [psicologo?.id, loadAlertas])

  async function handleResponder(solId: string, aprovar: boolean, defaultPeriod: number) {
    if (busyId) return
    setBusyId(solId)
    setFeedback(null)
    try {
      const periodo = periodBySolId[solId] ?? defaultPeriod
      const res = await responderSolicitacaoEntrada({
        solicitacaoId: solId,
        aprovar,
        periodo_minutos: periodo,
      })
      setFeedback(res.mensagem)
      await loadAlertas()
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Não foi possível responder agora.')
    } finally {
      setBusyId(null)
    }
  }

  async function handleGerarCodigo(solId: string) {
    if (busyId) return
    setBusyId(solId)
    setFeedback(null)
    try {
      const res = await gerarCodigoManualDono(solId)
      setManualCodeBySolId((prev) => ({ ...prev, [solId]: res.codigo }))
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Não foi possível gerar o código agora.')
    } finally {
      setBusyId(null)
    }
  }

  async function handleMarcarLidas() {
    try {
      await marcarNotificacoesColabLidas()
      await loadAlertas()
    } catch {
      // ignora
    }
  }

  const solicitacoes = data?.solicitacoes_pendentes ?? []
  const naoLidas = data?.notificacoes_nao_lidas ?? []

  if (solicitacoes.length === 0 && naoLidas.length === 0 && !feedback) {
    return null
  }

  return (
    <div className="space-y-2 border-b border-slate-200/80 bg-slate-50/90 px-4 py-2.5 sm:px-6 lg:px-10">
      {feedback && (
        <div className="flex items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-medium text-emerald-900">
          <span>{feedback}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-emerald-700 hover:text-emerald-950 cursor-pointer"
            aria-label="Fechar aviso"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {solicitacoes.map((sol) => {
        const isBusy = busyId === sol.id
        const selectedPeriod = periodBySolId[sol.id] ?? sol.periodo_minutos_solicitado ?? 120
        const manualCode = manualCodeBySolId[sol.id]
        const perms: string[] = []
        if (sol.perm_agenda) perms.push('Agenda')
        if (sol.perm_pacientes_cadastro) perms.push('Cadastro de pacientes')
        if (sol.perm_financeiro) perms.push('Financeiro')

        return (
          <div
            key={sol.id}
            data-colab-solicitacao="true"
            className="flex flex-col gap-2.5 rounded-2xl border border-amber-300 bg-amber-50/95 px-4 py-3 shadow-xs lg:flex-row lg:items-center lg:justify-between"
          >
            <div className="flex items-start gap-2.5 min-w-0">
              <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-amber-500 text-white">
                <ShieldCheck className="h-4 w-4" />
              </span>
              <div className="min-w-0 space-y-0.5">
                <p className="text-xs sm:text-sm font-bold text-amber-950">
                  {sol.is_suporte_admin ? 'Suporte solicitou entrada' : 'Solicitação de entrada de colaborador'}
                </p>
                <p className="text-xs text-amber-900 leading-snug break-words">
                  <strong>{sol.colaborador_nome}</strong>{' '}
                  {sol.colaborador_codigo_id ? `(${sol.colaborador_codigo_id})` : ''} quer acessar:{' '}
                  <strong>{perms.join(', ')}</strong>. Prontuário nunca visível.
                </p>
                {manualCode && (
                  <div className="mt-1.5 inline-flex flex-wrap items-center gap-2 rounded-lg border border-amber-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-900">
                    <span>Código de 6 dígitos:</span>
                    <span className="font-mono text-sm tracking-widest text-blue-800">
                      {manualCode}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        void navigator.clipboard?.writeText(manualCode)
                        setCopiedSolId(sol.id)
                        window.setTimeout(() => setCopiedSolId(null), 2000)
                      }}
                      className="inline-flex items-center gap-1 rounded bg-blue-50 px-2 py-0.5 text-[11px] text-blue-700 hover:bg-blue-100 cursor-pointer"
                    >
                      {copiedSolId === sol.id ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                      {copiedSolId === sol.id ? 'Copiado' : 'Copiar'}
                    </button>
                  </div>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <Select
                aria-label="Período desta liberação"
                value={String(selectedPeriod)}
                onChange={(e) =>
                  setPeriodBySolId((prev) => ({
                    ...prev,
                    [sol.id]: Number(e.target.value),
                  }))
                }
                className="h-8 w-auto min-w-[170px] bg-white text-xs"
              >
                {COLAB_LIBERACAO_PERIODO_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </Select>

              {sol.tipo === 'codigo_email_celular' && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={isBusy}
                  onClick={() => void handleGerarCodigo(sol.id)}
                  className="h-8 bg-white text-xs"
                >
                  <KeyRound className="h-3.5 w-3.5" />
                  Ver código
                </Button>
              )}

              <Button
                type="button"
                size="sm"
                disabled={isBusy}
                onClick={() => void handleResponder(sol.id, true, selectedPeriod)}
                className="h-8 bg-emerald-600 hover:bg-emerald-700 text-white text-xs"
              >
                {isBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}
                Aprovar entrada
              </Button>

              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={isBusy}
                onClick={() => void handleResponder(sol.id, false, selectedPeriod)}
                className="h-8 border-rose-200 bg-white text-rose-700 hover:bg-rose-50 text-xs"
              >
                Recusar
              </Button>
            </div>
          </div>
        )
      })}

      {solicitacoes.length === 0 && naoLidas.length > 0 && (
        <div className="flex flex-col gap-2 rounded-xl border border-blue-200 bg-blue-50/75 px-3.5 py-2.5 text-xs text-blue-950 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-2 min-w-0">
            <Bell className="mt-0.5 h-4 w-4 shrink-0 text-blue-700" />
            <div className="min-w-0">
              <p className="font-semibold">
                Atividade de colaborador ({naoLidas.length}{' '}
                {naoLidas.length === 1 ? 'aviso novo' : 'avisos novos'})
              </p>
              <p className="text-blue-900/90 break-words">{naoLidas[0].resumo}</p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <Link
              to="/colaboradores"
              className="rounded-lg bg-white px-2.5 py-1 font-semibold text-blue-700 ring-1 ring-blue-200 hover:bg-blue-50"
            >
              Ver histórico
            </Link>
            <button
              type="button"
              onClick={() => void handleMarcarLidas()}
              className="rounded-lg px-2 py-1 font-medium text-blue-800 hover:bg-blue-100 cursor-pointer"
            >
              Marcar lido
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
