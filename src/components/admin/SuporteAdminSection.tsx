import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Check,
  Copy,
  Headphones,
  Loader2,
  Lock,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react'
import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Badge, Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import {
  listarContasSuporteAdmin,
  responderConviteColaborador,
  type ColabVinculoItem,
} from '@/lib/colaboradoresApi'

export function SuporteAdminSection() {
  const navigate = useNavigate()
  const [adminCodigoId, setAdminCodigoId] = useState('ADM001')
  const [contas, setContas] = useState<ColabVinculoItem[]>([])
  const [loading, setLoading] = useState(true)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [copiedId, setCopiedId] = useState(false)

  const loadSuporte = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await listarContasSuporteAdmin()
      setAdminCodigoId(res.admin_codigo_id || 'ADM001')
      setContas(res.contas_suporte ?? [])
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível carregar as contas de suporte.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadSuporte()
  }, [loadSuporte])

  async function handleResponderConvite(vinculoId: string, aceitar: boolean) {
    if (busyId) return
    setBusyId(vinculoId)
    setError(null)
    setNotice(null)
    try {
      const res = await responderConviteColaborador(vinculoId, aceitar)
      setNotice(res.mensagem)
      await loadSuporte()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível responder ao convite.')
    } finally {
      setBusyId(null)
    }
  }

  return (
    <div className="space-y-5">
      <Card>
        <CardHeader className="flex flex-col gap-3 border-b border-slate-100 pb-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle className="flex items-center gap-2 text-base sm:text-lg">
              <Headphones className="h-5 w-5 text-blue-700" />
              Suporte consentido ({contas.length})
            </CardTitle>
            <CardDescription>
              Apenas psicólogos que adicionaram o dono do sistema ({adminCodigoId}) em Colaboradores
              aparecem aqui. Sem o convite e liberação deles, o suporte nunca entra em nenhuma conta.
            </CardDescription>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <div className="inline-flex items-center gap-2 rounded-xl border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs">
              <span className="font-medium text-blue-900">ID do Admin:</span>
              <span className="font-mono font-bold text-blue-950">{adminCodigoId}</span>
              <button
                type="button"
                onClick={() => {
                  void navigator.clipboard?.writeText(adminCodigoId)
                  setCopiedId(true)
                  window.setTimeout(() => setCopiedId(false), 2000)
                }}
                className="inline-flex items-center gap-1 rounded bg-white px-2 py-0.5 text-[11px] font-semibold text-blue-700 ring-1 ring-blue-200 hover:bg-blue-50 cursor-pointer"
              >
                {copiedId ? <Check className="h-3 w-3 text-emerald-600" /> : <Copy className="h-3 w-3" />}
                {copiedId ? 'Copiado' : 'Copiar'}
              </button>
            </div>
            <Button type="button" size="sm" variant="outline" onClick={() => void loadSuporte()}>
              <RefreshCw className="h-3.5 w-3.5" />
              Atualizar
            </Button>
          </div>
        </CardHeader>

        <CardContent className="pt-5 space-y-4">
          <div className="flex items-start gap-2.5 rounded-2xl border border-blue-200/80 bg-blue-50/50 px-4 py-3 text-xs text-slate-700">
            <Lock className="mt-0.5 h-4 w-4 shrink-0 text-blue-700" />
            <p className="leading-relaxed">
              <strong>Regra de sigilo:</strong> mesmo com suporte liberado, prontuário, anotações
              privadas e documentos clínicos nunca ficam visíveis. Todas as ações do suporte ficam
              registradas no histórico do psicólogo com aviso por e-mail e dentro do sistema.
            </p>
          </div>

          {error && <Alert tone="error">{error}</Alert>}
          {notice && <Alert tone="success">{notice}</Alert>}

          {loading ? (
            <div className="flex items-center justify-center gap-2 py-10 text-sm text-slate-500">
              <Loader2 className="h-5 w-5 animate-spin text-blue-700" />
              Carregando contas com suporte autorizado...
            </div>
          ) : contas.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50/60 px-6 py-10 text-center">
              <ShieldCheck className="mx-auto h-9 w-9 text-slate-300" />
              <p className="mt-3 text-sm font-semibold text-slate-800">
                Nenhum psicólogo adicionou o suporte ainda
              </p>
              <p className="mt-1 text-xs text-slate-500 max-w-md mx-auto">
                Quando um psicólogo precisar de ajuda, ele vai em <strong>Colaboradores</strong> e
                envia um convite para o ID <strong>{adminCodigoId}</strong> escolhendo exatamente o
                que deseja liberar.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {contas.map((item) => {
                const isBusy = busyId === item.id
                const perms = [
                  item.perm_agenda && 'Agenda',
                  item.perm_pacientes_cadastro && 'Cadastro de pacientes',
                  item.perm_financeiro && 'Financeiro',
                ]
                  .filter(Boolean)
                  .join(', ')

                return (
                  <div
                    key={item.id}
                    className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-display text-base font-bold text-slate-900 break-words">
                          {item.dono_nome}
                        </span>
                        {item.dono_codigo_id && <Badge tone="blue">{item.dono_codigo_id}</Badge>}
                        <Badge tone="slate">{item.codigo_vinculo}</Badge>
                        <Badge
                          tone={
                            item.status === 'ativo'
                              ? 'emerald'
                              : item.status === 'convite_pendente'
                                ? 'blue'
                                : 'amber'
                          }
                        >
                          {item.status === 'ativo'
                            ? 'Ativo'
                            : item.status === 'convite_pendente'
                              ? 'Convite pendente'
                              : 'Pausado'}
                        </Badge>
                      </div>
                      <p className="text-xs text-slate-600">
                        Funções liberadas: <strong>{perms || 'Nenhuma'}</strong>
                      </p>
                      <p className="text-[11px] text-slate-500">
                        Entrada configurada:{' '}
                        {item.modo_entrada === 'livre_com_aviso'
                          ? 'Entrar livre com aviso'
                          : item.modo_entrada === 'codigo_email_celular'
                            ? 'Código enviado ao psicólogo'
                            : 'Aprovação dentro do sistema'}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {item.status === 'convite_pendente' ? (
                        <>
                          <Button
                            type="button"
                            size="sm"
                            disabled={isBusy}
                            onClick={() => void handleResponderConvite(item.id, true)}
                            className="bg-emerald-600 hover:bg-emerald-700 text-white"
                          >
                            {isBusy ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              'Aceitar convite'
                            )}
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            disabled={isBusy}
                            onClick={() => void handleResponderConvite(item.id, false)}
                            className="border-rose-200 text-rose-700 hover:bg-rose-50"
                          >
                            Recusar
                          </Button>
                        </>
                      ) : (
                        <Button
                          type="button"
                          size="sm"
                          disabled={item.status !== 'ativo'}
                          onClick={() => navigate(`/colaboradores/workspace/${item.id}`)}
                        >
                          {item.acesso_valido_agora
                            ? 'Entrar na conta'
                            : 'Solicitar entrada'}
                        </Button>
                      )}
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
