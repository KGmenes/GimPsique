import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowLeft } from 'lucide-react'
import {
  PacienteForm,
  type PacienteFormPayload,
} from '@/components/paciente/PacienteForm'
import { Button } from '@/components/ui/button'
import { useAuth } from '@/contexts/AuthContext'
import { neon } from '@/lib/neon'
import type { Paciente } from '@/types/database'

const LEGACY_DRAFT_KEY = 'gimpsique:draft-novo-paciente-v1'

export function NovoPacientePage() {
  const navigate = useNavigate()
  const { user, psicologo } = useAuth()

  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const draftKey = useMemo(() => {
    const ownerId = user?.id || psicologo?.id
    return ownerId ? `gimpsique:draft-novo-paciente-v2:${ownerId}` : undefined
  }, [user?.id, psicologo?.id])

  // Remove chave antiga sem vínculo de conta para garantir isolamento entre contas
  useEffect(() => {
    try {
      window.sessionStorage.removeItem(LEGACY_DRAFT_KEY)
      window.localStorage.removeItem(LEGACY_DRAFT_KEY)
    } catch {
      // ignore storage errors
    }
  }, [])

  async function handleCreatePaciente(payload: PacienteFormPayload) {
    setSubmitting(true)
    setError(null)

    try {
      const insertBody = psicologo?.id
        ? { ...payload, psicologo_id: psicologo.id }
        : payload

      const { data, error: insertError } = await neon
        .from('pacientes')
        .insert(insertBody)
        .select('*')
        .single()

      if (insertError || !data) {
        throw new Error(insertError?.message || 'Não foi possível cadastrar o paciente.')
      }

      const created = data as Paciente
      if (draftKey) {
        try {
          window.sessionStorage.removeItem(draftKey)
        } catch {
          // ignore storage errors
        }
      }
      navigate(`/pacientes/${created.id}`, {
        replace: true,
        state: { successMessage: 'Paciente cadastrado com sucesso!' },
      })
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Erro inesperado ao salvar paciente. Tente novamente.',
      )
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link to="/pacientes">
            <Button variant="ghost" size="sm" className="-ml-2 text-slate-600">
              <ArrowLeft className="h-4 w-4" />
              Voltar para Pacientes
            </Button>
          </Link>
          <h2 className="mt-1 font-display text-2xl font-bold tracking-tight text-slate-900">
            Cadastrar Novo Paciente
          </h2>
          <p className="text-sm text-slate-500">
            Preencha os dados pessoais, a anamnese psicológica e a rotina do paciente.
          </p>
        </div>
      </div>

      <PacienteForm
        key={draftKey ?? 'no-draft'}
        draftKey={draftKey}
        defaultValorSessao={psicologo?.valor_sessao_padrao}
        defaultModalidade={psicologo?.modalidade_sessao_padrao}
        submitLabel="Salvar Paciente"
        submitting={submitting}
        error={error}
        onSubmit={handleCreatePaciente}
        onCancel={() => navigate('/pacientes')}
      />
    </div>
  )
}
