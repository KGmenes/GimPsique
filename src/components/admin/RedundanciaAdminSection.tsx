import { useCallback, useEffect, useState } from 'react'
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Database,
  Download,
  Loader2,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react'
import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Badge, Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import {
  baixarBackupRecenteAdmin,
  checarVigiaAgoraAdmin,
  executarBackupAgoraAdmin,
  fetchRedundanciaPainel,
  type AdminBackupLogRow,
  type AdminMonitorStatusRow,
  type AdminRedundanciaConfig,
} from '@/lib/adminApi'
import { cn } from '@/lib/utils'

const SERVICE_LABELS: Record<string, string> = {
  site: 'Site principal',
  banco: 'Banco de dados (Neon)',
  email: 'E-mail (Resend)',
  pagamento: 'Pagamento (Asaas)',
}

const ORIGEM_LABELS: Record<string, string> = {
  cron_noturno: 'Automático (03h)',
  manual_admin: 'Manual (Admin)',
  teste_restauracao: 'Teste de restauração',
}

function formatDateTimeSp(iso: string | null): string {
  if (!iso) return '—'
  const dt = new Date(iso)
  if (Number.isNaN(dt.getTime())) return '—'
  return new Intl.DateTimeFormat('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(dt)
}

function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '—'
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
}

export function RedundanciaAdminSection() {
  const [config, setConfig] = useState<AdminRedundanciaConfig | null>(null)
  const [backups, setBackups] = useState<AdminBackupLogRow[]>([])
  const [monitor, setMonitor] = useState<AdminMonitorStatusRow[]>([])
  const [loading, setLoading] = useState(true)
  const [busyBackup, setBusyBackup] = useState(false)
  const [busyDownload, setBusyDownload] = useState(false)
  const [busyCheck, setBusyCheck] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [feedback, setFeedback] = useState<string | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await fetchRedundanciaPainel()
      setConfig(res.config)
      setBackups(res.backups ?? [])
      setMonitor(res.monitor ?? [])
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Não foi possível carregar o painel de backup e redundância.',
      )
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  async function handleRunBackup() {
    setBusyBackup(true)
    setError(null)
    setFeedback(null)
    try {
      const res = await executarBackupAgoraAdmin()
      setFeedback(
        `Backup criptografado concluído e salvo fora do Neon (${res.backup.tabelas ?? 0} tabelas, ${res.backup.totalRegistros ?? 0} registros, ${formatBytes(res.backup.bytes ?? 0)}).`,
      )
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha ao gerar backup agora.')
    } finally {
      setBusyBackup(false)
    }
  }

  async function handleDownloadLatest() {
    setBusyDownload(true)
    setError(null)
    setFeedback(null)
    try {
      const res = await baixarBackupRecenteAdmin()
      const binary = atob(res.base64)
      const bytes = new Uint8Array(binary.length)
      for (let i = 0; i < binary.length; i += 1) {
        bytes[i] = binary.charCodeAt(i)
      }
      const blob = new Blob([bytes], { type: 'application/octet-stream' })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = res.filename
      document.body.appendChild(a)
      a.click()
      a.remove()
      URL.revokeObjectURL(url)
      setFeedback(
        `Download iniciado: ${res.filename} (${formatBytes(res.bytes)}). Arquivo criptografado em AES-256-GCM.`,
      )
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível baixar o backup agora.')
    } finally {
      setBusyDownload(false)
    }
  }

  async function handleCheckNow() {
    setBusyCheck(true)
    setError(null)
    setFeedback(null)
    try {
      const res = await checarVigiaAgoraAdmin()
      setFeedback(
        res.ok
          ? 'Todos os 4 serviços responderam normalmente.'
          : 'Atenção: pelo menos um serviço apresentou falha. Confira os cards abaixo.',
      )
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha ao executar checagem do vigia.')
    } finally {
      setBusyCheck(false)
    }
  }

  const ultimoBackupSucesso = backups.find(
    (b) => b.status === 'sucesso' && b.origem !== 'teste_restauracao' && Boolean(b.blob_pathname),
  )

  if (loading) {
    return (
      <div className="flex items-center justify-center gap-2 py-16 text-sm text-slate-500">
        <Loader2 className="h-4 w-4 animate-spin" />
        Carregando backups e monitor...
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {error && <Alert tone="error">{error}</Alert>}
      {feedback && <Alert tone="success">{feedback}</Alert>}

      {config && !config.chaveCriptografiaConfigurada && (
        <Alert tone="warning" title="Falta apenas a chave de criptografia na Vercel">
          O armazenamento privado <strong>Vercel Blob (fora do Neon)</strong> já está criado e
          conectado. Para ativar os backups noturnos criptografados em AES-256-GCM, cadastre a
          variável secreta <code>BACKUP_ENCRYPTION_KEY</code> (32 bytes em base64) em{' '}
          <strong>Vercel → Settings → Environment Variables</strong> (veja o passo a passo em{' '}
          <code>docs/operacao/backup-e-restauracao.md</code>) e guarde uma cópia dessa chave no seu
          gerenciador de senhas.
        </Alert>
      )}

      {/* Vigia dos 4 serviços */}
      <Card>
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle className="flex items-center gap-2 text-base">
              <Activity className="h-4.5 w-4.5 text-blue-700" />
              Vigia de disponibilidade
            </CardTitle>
            <CardDescription>
              Monitora site, banco, e-mail e pagamento. Avisa o Kevin somente quando algo cai,
              quando volta ao normal ou a cada 6h se seguir fora do ar.
            </CardDescription>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void handleCheckNow()}
            disabled={busyCheck}
          >
            {busyCheck ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <RefreshCw className="h-4 w-4" />
            )}
            Verificar agora
          </Button>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {monitor.map((m) => {
              const ok = m.status === 'ok'
              return (
                <div
                  key={m.servico}
                  className={cn(
                    'rounded-xl border p-3.5 space-y-1.5',
                    ok ? 'border-slate-200 bg-white' : 'border-rose-200 bg-rose-50/70',
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-800">
                      {SERVICE_LABELS[m.servico] || m.servico}
                    </span>
                    {ok ? (
                      <Badge tone="emerald" className="gap-1">
                        <CheckCircle2 className="h-3 w-3" />
                        No ar
                      </Badge>
                    ) : (
                      <Badge tone="rose" className="gap-1">
                        <AlertTriangle className="h-3 w-3" />
                        Caiu
                      </Badge>
                    )}
                  </div>
                  <p className="text-[11px] text-slate-600">{m.detalhe || '—'}</p>
                  <p className="text-[10px] text-slate-400">
                    Checado: {formatDateTimeSp(m.ultima_checagem_em)}
                    {typeof m.latencia_ms === 'number' && m.latencia_ms > 0
                      ? ` · ${m.latencia_ms} ms`
                      : ''}
                  </p>
                  {!ok && m.falhou_desde && (
                    <p className="text-[11px] font-semibold text-rose-700">
                      Desde: {formatDateTimeSp(m.falhou_desde)}
                    </p>
                  )}
                </div>
              )
            })}
          </div>
        </CardContent>
      </Card>

      {/* Backup fora do Neon */}
      <Card>
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="space-y-1">
            <CardTitle className="flex items-center gap-2 text-base">
              <Database className="h-4.5 w-4.5 text-blue-700" />
              Backup criptografado fora do Neon
            </CardTitle>
            <CardDescription>
              Cópia diária em horário calmo (<strong>{config?.horarioAutomatico || '03:00 BRT'}</strong>
              ), criptografada em <strong>{config?.criptografia || 'AES-256-GCM'}</strong> e salva em{' '}
              <strong>{config?.destino || 'Vercel Blob Privado'}</strong>. Guarda até{' '}
              <strong>{config?.retencaoCopias ?? 14} cópias recentes</strong>.
            </CardDescription>
          </div>
          <div className="flex flex-wrap gap-2 shrink-0">
            <Button
              type="button"
              size="sm"
              onClick={() => void handleRunBackup()}
              disabled={busyBackup || !config?.chaveCriptografiaConfigurada}
            >
              {busyBackup ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <ShieldCheck className="h-4 w-4" />
              )}
              Executar backup agora
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void handleDownloadLatest()}
              disabled={busyDownload || !ultimoBackupSucesso}
            >
              {busyDownload ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Download className="h-4 w-4" />
              )}
              Baixar cópia mais recente
            </Button>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
              <p className="text-slate-500">Última cópia no Blob privado</p>
              <p className="font-semibold text-slate-900 mt-0.5">
                {ultimoBackupSucesso ? formatDateTimeSp(ultimoBackupSucesso.created_at) : 'Aguardando 1ª cópia'}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
              <p className="text-slate-500">Tamanho da última cópia</p>
              <p className="font-semibold text-slate-900 mt-0.5">
                {ultimoBackupSucesso ? formatBytes(Number(ultimoBackupSucesso.tamanho_bytes)) : '—'}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
              <p className="text-slate-500">Armazenamento / Chave</p>
              <p className="font-semibold text-slate-900 mt-0.5">
                Blob: {config?.blobConfigurado ? 'Conectado' : 'Pendente'} · Chave:{' '}
                {config?.chaveCriptografiaConfigurada ? 'Configurada' : 'Pendente'}
              </p>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[620px] text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-[11px] uppercase tracking-wider text-slate-500">
                  <th className="py-2 pr-3 font-semibold">Data / Hora</th>
                  <th className="py-2 px-2 font-semibold">Origem</th>
                  <th className="py-2 px-2 font-semibold">Status</th>
                  <th className="py-2 px-2 font-semibold">Conteúdo</th>
                  <th className="py-2 pl-2 font-semibold text-right">Tamanho</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {backups.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-6 text-center text-slate-500">
                      Nenhum registro de backup ainda.
                    </td>
                  </tr>
                ) : (
                  backups.map((b) => (
                    <tr key={b.id} className="hover:bg-slate-50/60">
                      <td className="py-2.5 pr-3 text-slate-700 font-medium">
                        {formatDateTimeSp(b.created_at)}
                      </td>
                      <td className="py-2.5 px-2 text-slate-600">
                        {ORIGEM_LABELS[b.origem] || b.origem}
                      </td>
                      <td className="py-2.5 px-2">
                        {b.status === 'sucesso' ? (
                          <Badge tone="emerald">Sucesso</Badge>
                        ) : (
                          <Badge tone="rose">Falha</Badge>
                        )}
                      </td>
                      <td className="py-2.5 px-2 text-slate-600">
                        {b.status === 'sucesso'
                          ? `${b.tabelas_incluidas} tabelas · ${b.total_registros} registros`
                          : b.erro_resumo || 'Erro não informado'}
                      </td>
                      <td className="py-2.5 pl-2 text-right font-medium text-slate-700">
                        {formatBytes(Number(b.tamanho_bytes))}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
