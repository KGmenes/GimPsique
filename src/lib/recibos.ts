import { neon } from '@/lib/neon'
import { confirmPrivacyDocumentExport, printReciboSessao } from '@/lib/printDocuments'
import { getReciboMotivoSessao, getSessionReceivedAmount } from '@/lib/sessionBilling'
import type { Paciente, Psicologo, ReciboEmitido, Sessao } from '@/types/database'

function generateReceiptNumber(sessaoId: string, versao: number): string {
  const year = new Date().getFullYear()
  const shortCode = sessaoId.replace(/-/g, '').slice(0, 6).toUpperCase()
  return versao <= 1 ? `REC-${year}-${shortCode}` : `REC-${year}-${shortCode}-R${versao}`
}

/**
 * Emite recibo de sessão com registro persistente de número, data, valor e versão.
 * - Se já existe recibo idêntico (mesmo valor e motivo), reabre a versão registrada.
 * - Se o valor ou motivo foi editado após emissão anterior, gera nova versão marcada
 *   como RETIFICAÇÃO preservando integralmente o recibo anterior.
 */
export async function emitirReciboSessaoComRegistro(params: {
  psicologo: Psicologo | null
  paciente: Paciente
  sessao: Sessao
  privacyMode?: boolean
}): Promise<{ recibo: ReciboEmitido | null; cancelled?: boolean }> {
  const { psicologo, paciente, sessao, privacyMode = false } = params

  if (!confirmPrivacyDocumentExport(privacyMode)) {
    return { recibo: null, cancelled: true }
  }

  const valorRecebido = getSessionReceivedAmount(sessao)
  if (valorRecebido <= 0) {
    return { recibo: null }
  }

  const motivo = getReciboMotivoSessao(sessao)
  let reciboRegistro: ReciboEmitido | null = null
  let reciboAnteriorNumero: string | null = null

  if (psicologo?.id) {
    try {
      const { data: existingRaw } = await neon
        .from('recibos_emitidos')
        .select('*')
        .eq('sessao_id', sessao.id)
        .order('versao', { ascending: false })

      const existingList = (existingRaw as ReciboEmitido[] | null) ?? []
      const latest = existingList[0] ?? null

      if (
        latest &&
        Math.abs(Number(latest.valor) - valorRecebido) < 0.005 &&
        latest.motivo_referencia === motivo
      ) {
        reciboRegistro = latest
        if (latest.eh_retificacao && existingList[1]) {
          reciboAnteriorNumero = existingList[1].numero_recibo
        }
      } else {
        const nextVersion = latest ? latest.versao + 1 : 1
        const isRetificacao = Boolean(latest)
        const numeroRecibo = generateReceiptNumber(sessao.id, nextVersion)
        reciboAnteriorNumero = latest?.numero_recibo ?? null

        const { data: inserted } = await neon
          .from('recibos_emitidos')
          .insert({
            psicologo_id: psicologo.id,
            paciente_id: paciente.id,
            sessao_id: sessao.id,
            numero_recibo: numeroRecibo,
            versao: nextVersion,
            eh_retificacao: isRetificacao,
            recibo_anterior_id: latest?.id ?? null,
            valor: valorRecebido,
            motivo_referencia: motivo,
          })
          .select('*')
          .single()

        if (inserted) {
          reciboRegistro = inserted as ReciboEmitido
        }
      }
    } catch {
      // Continua com numeração determinística caso a consulta falhe
    }
  }

  printReciboSessao({
    psicologo,
    paciente,
    sessao,
    reciboRegistro,
    reciboAnteriorNumero,
    privacyMode: false, // Já confirmado acima antes de abrir o popup
  })

  return { recibo: reciboRegistro }
}
