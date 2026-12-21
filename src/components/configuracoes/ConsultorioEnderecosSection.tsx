import { useCallback, useEffect, useState } from 'react'
import { Check, Edit3, Loader2, MapPin, Plus, Star, Trash2, X } from 'lucide-react'
import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Badge, Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input, Label } from '@/components/ui/input'
import { useAuth } from '@/contexts/AuthContext'
import { neon } from '@/lib/neon'
import type { ConsultorioEndereco } from '@/types/database'

export function ConsultorioEnderecosSection() {
  const { psicologo } = useAuth()
  const [enderecos, setEnderecos] = useState<ConsultorioEndereco[]>([])
  const [loading, setLoading] = useState(true)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [savingForm, setSavingForm] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [feedback, setFeedback] = useState<string | null>(null)

  const [editingId, setEditingId] = useState<string | null>(null)
  const [nomeLocal, setNomeLocal] = useState('')
  const [enderecoCompleto, setEnderecoCompleto] = useState('')
  const [marcarPrincipal, setMarcarPrincipal] = useState(false)
  const [showForm, setShowForm] = useState(false)

  const loadEnderecos = useCallback(async () => {
    if (!psicologo?.id) {
      setLoading(false)
      return
    }
    setLoading(true)
    try {
      const { data, error: fetchErr } = await neon
        .from('consultorio_enderecos')
        .select('*')
        .eq('psicologo_id', psicologo.id)
        .order('is_principal', { ascending: false })
        .order('created_at', { ascending: true })

      if (fetchErr) {
        setError('Não foi possível carregar os endereços do consultório.')
        return
      }
      setEnderecos((data ?? []) as ConsultorioEndereco[])
    } finally {
      setLoading(false)
    }
  }, [psicologo?.id])

  useEffect(() => {
    void loadEnderecos()
  }, [loadEnderecos])

  function resetForm() {
    setEditingId(null)
    setNomeLocal('')
    setEnderecoCompleto('')
    setMarcarPrincipal(enderecos.length === 0)
    setShowForm(false)
  }

  function handleOpenNew() {
    setError(null)
    setFeedback(null)
    setEditingId(null)
    setNomeLocal('')
    setEnderecoCompleto('')
    setMarcarPrincipal(enderecos.length === 0)
    setShowForm(true)
  }

  function handleOpenEdit(item: ConsultorioEndereco) {
    setError(null)
    setFeedback(null)
    setEditingId(item.id)
    setNomeLocal(item.nome_local)
    setEnderecoCompleto(item.endereco_completo)
    setMarcarPrincipal(item.is_principal)
    setShowForm(true)
  }

  async function handleSaveAddress() {
    if (!psicologo?.id || savingForm) return
    setError(null)
    setFeedback(null)

    const nome = nomeLocal.trim()
    const endereco = enderecoCompleto.trim()

    if (nome.length < 2) {
      setError('Informe um nome curto para identificar o local (ex.: Consultório Centro).')
      return
    }
    if (endereco.length < 6) {
      setError('Informe o endereço completo do consultório (rua, número, sala/bairro e cidade).')
      return
    }

    const shouldBePrincipal = marcarPrincipal || enderecos.length === 0

    setSavingForm(true)
    try {
      // Se vai virar principal, desmarca o principal anterior primeiro (respeita índice único parcial)
      if (shouldBePrincipal) {
        await neon
          .from('consultorio_enderecos')
          .update({ is_principal: false, updated_at: new Date().toISOString() })
          .eq('psicologo_id', psicologo.id)
          .eq('is_principal', true)
      }

      if (editingId) {
        const { error: updErr } = await neon
          .from('consultorio_enderecos')
          .update({
            nome_local: nome,
            endereco_completo: endereco,
            is_principal: shouldBePrincipal,
            updated_at: new Date().toISOString(),
          })
          .eq('id', editingId)
          .eq('psicologo_id', psicologo.id)

        if (updErr) {
          setError('Não foi possível atualizar o endereço agora. Tente novamente.')
          return
        }
        setFeedback('Endereço atualizado com sucesso!')
      } else {
        const { error: insErr } = await neon.from('consultorio_enderecos').insert({
          psicologo_id: psicologo.id,
          nome_local: nome,
          endereco_completo: endereco,
          is_principal: shouldBePrincipal,
        })

        if (insErr) {
          setError('Não foi possível salvar o novo endereço agora. Tente novamente.')
          return
        }
        setFeedback('Novo endereço de consultório salvo!')
      }

      await loadEnderecos()
      setShowForm(false)
      setEditingId(null)
      setNomeLocal('')
      setEnderecoCompleto('')
    } finally {
      setSavingForm(false)
    }
  }

  async function handleSetPrincipal(item: ConsultorioEndereco) {
    if (!psicologo?.id || item.is_principal || busyId) return
    setError(null)
    setFeedback(null)
    setBusyId(item.id)
    try {
      await neon
        .from('consultorio_enderecos')
        .update({ is_principal: false, updated_at: new Date().toISOString() })
        .eq('psicologo_id', psicologo.id)
        .eq('is_principal', true)

      const { error: updErr } = await neon
        .from('consultorio_enderecos')
        .update({ is_principal: true, updated_at: new Date().toISOString() })
        .eq('id', item.id)
        .eq('psicologo_id', psicologo.id)

      if (updErr) {
        setError('Não foi possível definir este endereço como principal.')
        return
      }
      setFeedback(`"${item.nome_local}" agora é seu endereço principal.`)
      await loadEnderecos()
    } finally {
      setBusyId(null)
    }
  }

  async function handleDelete(item: ConsultorioEndereco) {
    if (!psicologo?.id || busyId) return
    const ok = window.confirm(
      `Remover o endereço "${item.nome_local}"?\n\nSessões antigas continuam preservadas e passam a usar o endereço principal.`,
    )
    if (!ok) return

    setError(null)
    setFeedback(null)
    setBusyId(item.id)
    try {
      const { error: delErr } = await neon
        .from('consultorio_enderecos')
        .delete()
        .eq('id', item.id)
        .eq('psicologo_id', psicologo.id)

      if (delErr) {
        setError('Não foi possível remover este endereço agora.')
        return
      }

      // Se removeu o principal e sobrou outro, promove o primeiro restante automaticamente
      if (item.is_principal) {
        const remaining = enderecos.filter((e) => e.id !== item.id)
        if (remaining[0]) {
          await neon
            .from('consultorio_enderecos')
            .update({ is_principal: true, updated_at: new Date().toISOString() })
            .eq('id', remaining[0].id)
            .eq('psicologo_id', psicologo.id)
        }
      }

      setFeedback(`Endereço "${item.nome_local}" removido.`)
      await loadEnderecos()
    } finally {
      setBusyId(null)
    }
  }

  return (
    <Card className="border-slate-200/90 bg-white">
      <CardHeader data-tour="cfg-consultorio" className="border-b border-slate-100 pb-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <CardTitle className="flex items-center gap-2 text-base">
              <MapPin className="h-4.5 w-4.5 text-blue-700" />
              Endereços do consultório (presencial)
            </CardTitle>
            <CardDescription>
              Cadastre um ou mais locais de atendimento presencial. Você escolhe qual usar em cada
              sessão presencial e no link de confirmação enviado ao paciente.
            </CardDescription>
          </div>
          {!showForm && (
            <Button type="button" size="sm" variant="outline" onClick={handleOpenNew}>
              <Plus className="h-4 w-4" />
              Adicionar endereço
            </Button>
          )}
        </div>
      </CardHeader>

      <CardContent className="pt-5 space-y-4">
        {feedback && (
          <Alert tone="success" title="Endereços atualizados">
            {feedback}
          </Alert>
        )}
        {error && (
          <Alert tone="error" title="Atenção">
            {error}
          </Alert>
        )}

        {showForm && (
          <div className="rounded-2xl border border-blue-200 bg-blue-50/45 p-4 space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <p className="text-sm font-bold text-slate-900">
                {editingId ? 'Editar endereço do consultório' : 'Novo endereço de consultório'}
              </p>
              <button
                type="button"
                onClick={resetForm}
                className="rounded-lg p-1 text-slate-400 hover:bg-white hover:text-slate-600 cursor-pointer"
                aria-label="Fechar formulário de endereço"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
              <div className="sm:col-span-5">
                <Label htmlFor="endereco-nome-local">Nome do local *</Label>
                <Input
                  id="endereco-nome-local"
                  value={nomeLocal}
                  onChange={(e) => setNomeLocal(e.target.value)}
                  placeholder="Ex.: Consultório Paulista / Clínica Sul"
                  disabled={savingForm}
                />
              </div>
              <div className="sm:col-span-7">
                <Label htmlFor="endereco-completo">Endereço completo *</Label>
                <Input
                  id="endereco-completo"
                  value={enderecoCompleto}
                  onChange={(e) => setEnderecoCompleto(e.target.value)}
                  placeholder="Ex.: Av. Paulista, 1000 — Sala 42, Bela Vista, São Paulo/SP"
                  disabled={savingForm}
                />
              </div>
            </div>

            <label className="flex items-center gap-2.5 text-xs sm:text-sm text-slate-700 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={marcarPrincipal || enderecos.length === 0}
                onChange={(e) => setMarcarPrincipal(e.target.checked)}
                disabled={savingForm || enderecos.length === 0}
                className="h-4 w-4 rounded border-slate-300 text-blue-700"
              />
              <span>Definir como endereço principal (padrão nas sessões presenciais)</span>
            </label>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <Button
                type="button"
                size="sm"
                onClick={() => void handleSaveAddress()}
                disabled={savingForm}
              >
                {savingForm ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    Salvando endereço...
                  </>
                ) : (
                  <>
                    <Check className="h-3.5 w-3.5" />
                    {editingId ? 'Salvar alterações' : 'Salvar endereço'}
                  </>
                )}
              </Button>
              <Button type="button" size="sm" variant="ghost" onClick={resetForm} disabled={savingForm}>
                Cancelar
              </Button>
            </div>
          </div>
        )}

        {loading ? (
          <div className="flex items-center gap-2 py-4 text-xs text-slate-500">
            <Loader2 className="h-4 w-4 animate-spin text-blue-600" />
            <span>Carregando endereços cadastrados...</span>
          </div>
        ) : enderecos.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50/70 px-4 py-6 text-center space-y-1.5">
            <p className="text-sm font-semibold text-slate-700">
              Nenhum endereço presencial cadastrado ainda
            </p>
            <p className="text-xs text-slate-500">
              Se você atende presencialmente em um ou mais consultórios, cadastre aqui para enviar o
              local certo na confirmação da sessão e no agendamento online.
            </p>
          </div>
        ) : (
          <div className="space-y-2.5">
            {enderecos.map((item) => {
              const isBusy = busyId === item.id
              return (
                <div
                  key={item.id}
                  className="flex flex-col gap-3 rounded-2xl border border-slate-200/90 bg-slate-50/50 p-3.5 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-display text-sm font-bold text-slate-900">
                        {item.nome_local}
                      </span>
                      {item.is_principal && (
                        <Badge tone="blue">
                          <Star className="h-3 w-3 fill-current" />
                          Principal
                        </Badge>
                      )}
                    </div>
                    <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                      {item.endereco_completo}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    {!item.is_principal && (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={isBusy}
                        onClick={() => void handleSetPrincipal(item)}
                      >
                        <Star className="h-3.5 w-3.5" />
                        Tornar principal
                      </Button>
                    )}
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={isBusy}
                      onClick={() => handleOpenEdit(item)}
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                      Editar
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      disabled={isBusy}
                      onClick={() => void handleDelete(item)}
                      className="text-rose-600 hover:bg-rose-50 hover:text-rose-700"
                      aria-label={`Remover ${item.nome_local}`}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </CardContent>
    </Card>
  )
}
