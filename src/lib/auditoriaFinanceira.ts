import { neon } from '@/lib/neon'
import type { AcaoAuditoriaFinanceira, AuditoriaFinanceira } from '@/types/database'

export async function registrarAuditoriaFinanceira(params: {
  psicologoId: string
  entidade: 'transacao' | 'sessao'
  entidadeId: string
  acao: AcaoAuditoriaFinanceira
  descricaoItem: string
  usuarioNome: string
  valorAnterior?: number | null
  valorNovo?: number | null
  statusAnterior?: string | null
  statusNovo?: string | null
  detalhes?: string | null
}): Promise<void> {
  try {
    await neon.from('auditoria_financeira').insert({
      psicologo_id: params.psicologoId,
      entidade: params.entidade,
      entidade_id: params.entidadeId,
      acao: params.acao,
      descricao_item: params.descricaoItem,
      usuario_nome: params.usuarioNome,
      valor_anterior:
        params.valorAnterior !== undefined && params.valorAnterior !== null
          ? Number(params.valorAnterior)
          : null,
      valor_novo:
        params.valorNovo !== undefined && params.valorNovo !== null
          ? Number(params.valorNovo)
          : null,
      status_anterior: params.statusAnterior ?? null,
      status_novo: params.statusNovo ?? null,
      detalhes: params.detalhes ?? null,
    })
  } catch {
    // Não interrompe operação principal se auditoria falhar temporariamente
  }
}

export async function listarAuditoriaFinanceira(limit = 50): Promise<AuditoriaFinanceira[]> {
  const { data, error } = await neon
    .from('auditoria_financeira')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(limit)

  if (error || !Array.isArray(data)) return []
  return data as AuditoriaFinanceira[]
}
