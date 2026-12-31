import { createHash, randomInt, timingSafeEqual } from 'node:crypto'
import { Pool } from 'pg'

const SUPER_ADMIN_EMAIL = 'gimeneskevin@gmail.com'
const ALLOWED_INATIVIDADE_MIN = new Set([0, 5, 10, 15, 30, 60])
const ALLOWED_PERIODO_MIN = new Set([0, 30, 60, 120, 240, 480, 1440])
const ALLOWED_MODOS_ENTRADA = new Set([
  'livre_com_aviso',
  'codigo_email_celular',
  'aprovacao_sistema',
])
const ALLOWED_SESSAO_STATUS = new Set([
  'agendada',
  'confirmada',
  'realizada',
  'falta',
  'falta_justificada',
  'remarcada',
  'cancelada',
])
const CODE_EXPIRY_MINUTES = 15
const CODE_MAX_ATTEMPTS = 5

let cachedPool = null
let cachedDbUrl = ''

function getPool(databaseUrl) {
  if (cachedPool && cachedDbUrl === databaseUrl) return cachedPool
  cachedDbUrl = databaseUrl
  cachedPool = new Pool({
    connectionString: databaseUrl,
    max: 5,
    idleTimeoutMillis: 15000,
    connectionTimeoutMillis: 10000,
  })
  return cachedPool
}

function sha256(value) {
  return createHash('sha256').update(value).digest('hex')
}

function hashAccessCode(vinculoId, code) {
  return sha256(`gimpsique-colab-code:v1:${vinculoId}:${String(code).trim()}`)
}

function safeHexEqual(hexA, hexB) {
  try {
    const a = Buffer.from(String(hexA || ''), 'hex')
    const b = Buffer.from(String(hexB || ''), 'hex')
    if (a.length === 0 || a.length !== b.length) return false
    return timingSafeEqual(a, b)
  } catch {
    return false
  }
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

function formatPeriodoLabel(minutos) {
  const m = Number(minutos)
  if (!Number.isFinite(m) || m === 0) return 'Nunca (até o psicólogo revogar)'
  if (m < 60) return `${m} minutos`
  const h = Math.round(m / 60)
  return h === 1 ? '1 hora' : `${h} horas`
}

function formatInatividadeLabel(minutos) {
  const m = Number(minutos)
  if (!Number.isFinite(m) || m === 0) return 'Nunca'
  return m === 1 ? '1 minuto' : `${m} minutos`
}

function formatPermissoesResumo(v) {
  const list = []
  if (v.perm_agenda) list.push('Agenda')
  if (v.perm_pacientes_cadastro) list.push('Cadastro de pacientes')
  if (v.perm_financeiro) list.push('Financeiro')
  return list.length > 0 ? list.join(', ') : 'Nenhuma função'
}

function resolveAppOrigin(originHeader, appUrl) {
  const candidates = [originHeader, appUrl, 'https://www.gimpsique.com.br']
  for (const raw of candidates) {
    if (!raw || typeof raw !== 'string') continue
    try {
      const parsed = new URL(raw.trim())
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        return parsed.origin
      }
    } catch {
      // ignora URL inválida
    }
  }
  return 'https://www.gimpsique.com.br'
}

async function sendColabEmail({ resendApiKey, emailFrom, to, subject, heading, bodyLines, ctaLabel, ctaUrl }) {
  if (!resendApiKey || !to || !String(to).includes('@')) return false
  const from = (emailFrom || '').trim() || 'GimPsique <no-reply@gimpsique.com.br>'
  const paragraphsHtml = bodyLines
    .map((line) => `<p style="margin:0 0 12px 0;color:#334155;font-size:14px;line-height:1.6;">${escapeHtml(line)}</p>`)
    .join('')
  const ctaHtml =
    ctaLabel && ctaUrl
      ? `<p style="margin:20px 0 0 0;"><a href="${escapeHtml(ctaUrl)}" style="display:inline-block;background:#1d4ed8;color:#ffffff;text-decoration:none;font-weight:600;font-size:14px;padding:11px 20px;border-radius:10px;">${escapeHtml(ctaLabel)}</a></p>`
      : ''

  const html = `
    <div style="font-family:Arial,Helvetica,sans-serif;background:#f8fafc;padding:24px;">
      <div style="max-width:560px;margin:0 auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:16px;padding:24px;">
        <p style="margin:0 0 4px 0;font-size:12px;font-weight:700;letter-spacing:0.06em;color:#1e3a5f;text-transform:uppercase;">GimPsique · Sistema para Psicólogos</p>
        <h1 style="margin:0 0 16px 0;font-size:19px;color:#0f172a;">${escapeHtml(heading)}</h1>
        ${paragraphsHtml}
        ${ctaHtml}
        <hr style="margin:22px 0 14px 0;border:none;border-top:1px solid #e2e8f0;" />
        <p style="margin:0;color:#64748b;font-size:12px;line-height:1.5;">
          Prontuário, anotações privadas e documentos clínicos nunca são visíveis para colaboradores ou suporte.
        </p>
      </div>
    </div>
  `.trim()

  const text = [heading, '', ...bodyLines, ctaUrl ? `\n${ctaLabel || 'Abrir'}: ${ctaUrl}` : ''].join('\n')

  try {
    const resp = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${resendApiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ from, to: [to], subject, html, text }),
    })
    return resp.ok
  } catch {
    return false
  }
}

async function authenticateActor({ authHeader, neonDataApiUrl, pool }) {
  if (!authHeader || typeof authHeader !== 'string' || !authHeader.startsWith('Bearer ')) {
    return { error: 'Sessão não autenticada. Faça login novamente.', status: 401 }
  }
  const token = authHeader.slice(7).trim()
  if (!token) return { error: 'Token de acesso ausente.', status: 401 }
  if (!neonDataApiUrl) return { error: 'Serviço de dados não configurado.', status: 500 }

  try {
    const checkUrl = `${neonDataApiUrl.replace(/\/+$/, '')}/psicologos?select=id,auth_user_id&limit=1`
    const resp = await fetch(checkUrl, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/json',
      },
    })
    if (!resp.ok) {
      return { error: 'Sessão expirada ou inválida. Entre novamente.', status: 401 }
    }
    const rows = await resp.json()
    const first = Array.isArray(rows) ? rows[0] : null
    if (!first?.id) {
      return { error: 'Conta não encontrada. Faça login novamente.', status: 401 }
    }

    const { rows: dbRows } = await pool.query(
      `SELECT id, auth_user_id, nome, email, role, tipo_acesso, status_conta, codigo_id, telefone
         FROM public.psicologos
        WHERE id = $1
        LIMIT 1`,
      [first.id],
    )
    const actor = dbRows[0]
    if (!actor) return { error: 'Perfil não localizado.', status: 401 }
    if (actor.status_conta === 'bloqueado') {
      return { error: 'Esta conta está suspensa no momento.', status: 403 }
    }
    return { actor }
  } catch {
    return { error: 'Não foi possível validar sua sessão agora.', status: 401 }
  }
}

function isSuperAdminActor(actor) {
  return (
    actor?.role === 'super_admin' ||
    String(actor?.email || '').trim().toLowerCase() === SUPER_ADMIN_EMAIL
  )
}

function isGrantCurrentlyValid(vinculo, nowMs = Date.now()) {
  if (!vinculo || vinculo.status !== 'ativo') return false
  if (vinculo.acesso_liberado_permanente) return true
  if (!vinculo.acesso_liberado_ate) return false
  const untilMs = new Date(vinculo.acesso_liberado_ate).getTime()
  return Number.isFinite(untilMs) && untilMs > nowMs
}

function computeGrantColumns(periodoMinutos) {
  const m = Number(periodoMinutos)
  if (!Number.isFinite(m) || m <= 0) {
    return { acesso_liberado_ate: null, acesso_liberado_permanente: true }
  }
  return {
    acesso_liberado_ate: new Date(Date.now() + m * 60_000).toISOString(),
    acesso_liberado_permanente: false,
  }
}

async function recordHistory(pool, {
  vinculoId,
  donoId,
  ator,
  acao,
  resumo,
  detalhes = {},
  emailEnviado = false,
  lidaPeloDono = false,
}) {
  await pool.query(
    `INSERT INTO public.colaborador_historico
      (vinculo_id, psicologo_dono_id, ator_psicologo_id, ator_nome, ator_codigo_id, acao, resumo, detalhes, lida_pelo_dono, email_enviado)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb, $9, $10)`,
    [
      vinculoId ?? null,
      donoId,
      ator?.id ?? null,
      ator?.nome || 'Sistema',
      ator?.codigo_id ?? null,
      acao,
      resumo,
      JSON.stringify(detalhes || {}),
      lidaPeloDono,
      emailEnviado,
    ],
  )
}

async function assertAuthorizedWorkspace(pool, actor, vinculoId, requiredPerm = null) {
  if (!vinculoId || typeof vinculoId !== 'string') {
    return { error: 'Vínculo de colaboração inválido.', status: 400, revogado: false }
  }
  const { rows } = await pool.query(
    `SELECT c.*,
            d.nome AS dono_nome,
            d.email AS dono_email,
            d.codigo_id AS dono_codigo_id,
            d.telefone AS dono_telefone
       FROM public.psicologo_colaboradores c
       JOIN public.psicologos d ON d.id = c.psicologo_dono_id
      WHERE c.id = $1
      LIMIT 1`,
    [vinculoId],
  )
  const vinculo = rows[0]
  if (!vinculo || vinculo.colaborador_psicologo_id !== actor.id) {
    return { error: 'Você não tem vínculo ativo com esta conta.', status: 403, revogado: true }
  }
  if (vinculo.status !== 'ativo') {
    return {
      error:
        vinculo.status === 'pausado'
          ? 'Seu acesso foi pausado pelo psicólogo.'
          : 'Seu acesso a esta conta foi encerrado pelo psicólogo.',
      status: 403,
      revogado: true,
    }
  }
  if (!isGrantCurrentlyValid(vinculo)) {
    return {
      error: 'A liberação de entrada expirou. Solicite uma nova liberação para continuar.',
      status: 403,
      expirado: true,
    }
  }
  if (requiredPerm && !vinculo[requiredPerm]) {
    return {
      error: 'Esta função não está liberada para você nesta conta.',
      status: 403,
      revogado: false,
    }
  }
  return { vinculo }
}

function buildColabCodePrefix(donoCodigoId) {
  const code = String(donoCodigoId || '').trim()
  if (/^PSI[0-9]+/.test(code)) return code.replace(/^PSI/, 'CO')
  return `CO${code || '000'}`
}

export async function handleColaboradoresActions({
  acao,
  reqData,
  authHeader,
  originHeader,
  databaseUrl,
  neonDataApiUrl,
  resendApiKey,
  emailFrom,
  appUrl,
}) {
  if (!databaseUrl) {
    return { status: 500, payload: { error: 'Banco de dados não configurado no servidor.' } }
  }

  const pool = getPool(databaseUrl)
  const auth = await authenticateActor({ authHeader, neonDataApiUrl, pool })
  if (auth.error || !auth.actor) {
    return { status: auth.status || 401, payload: { error: auth.error || 'Não autorizado.' } }
  }

  const actor = auth.actor
  const baseUrl = resolveAppOrigin(originHeader, appUrl)
  const isAdmin = isSuperAdminActor(actor)

  try {
    // 1. ALERTAS RÁPIDOS (barra global no AppShell)
    if (acao === 'colab_alertas_rapidos') {
      const [solRes, convRes, histRes] = await Promise.all([
        pool.query(
          `SELECT s.id, s.vinculo_id, s.tipo, s.periodo_minutos_solicitado, s.motivo, s.expires_at, s.created_at,
                  c.codigo_vinculo, c.is_suporte_admin, c.perm_agenda, c.perm_pacientes_cadastro, c.perm_financeiro,
                  p.nome AS colaborador_nome, p.codigo_id AS colaborador_codigo_id
             FROM public.colaborador_solicitacoes_entrada s
             JOIN public.psicologo_colaboradores c ON c.id = s.vinculo_id
             JOIN public.psicologos p ON p.id = s.colaborador_psicologo_id
            WHERE s.psicologo_dono_id = $1
              AND s.status = 'pendente'
              AND s.expires_at > NOW()
              AND c.status = 'ativo'
            ORDER BY s.created_at DESC
            LIMIT 10`,
          [actor.id],
        ),
        pool.query(
          `SELECT count(*)::int AS total
             FROM public.psicologo_colaboradores
            WHERE status = 'convite_pendente'
              AND (colaborador_psicologo_id = $1 OR lower(convidado_email) = lower($2))`,
          [actor.id, actor.email],
        ),
        pool.query(
          `SELECT id, acao, resumo, ator_nome, ator_codigo_id, created_at
             FROM public.colaborador_historico
            WHERE psicologo_dono_id = $1 AND lida_pelo_dono = false
            ORDER BY created_at DESC
            LIMIT 5`,
          [actor.id],
        ),
      ])

      return {
        status: 200,
        payload: {
          ok: true,
          solicitacoes_pendentes: solRes.rows,
          convites_recebidos_count: convRes.rows[0]?.total ?? 0,
          notificacoes_nao_lidas: histRes.rows,
          notificacoes_nao_lidas_count: histRes.rows.length,
        },
      }
    }

    // 2. PAINEL COMPLETO DE COLABORADORES
    if (acao === 'colab_obter_painel') {
      const [meusRes, recebidosRes, colaboroRes, solRes, histRes, unreadRes] = await Promise.all([
        pool.query(
          `SELECT c.*,
                  p.nome AS colab_nome_real,
                  p.email AS colab_email_real,
                  p.codigo_id AS colab_codigo_id
             FROM public.psicologo_colaboradores c
             LEFT JOIN public.psicologos p ON p.id = c.colaborador_psicologo_id
            WHERE c.psicologo_dono_id = $1
              AND c.status <> 'removido'
            ORDER BY c.created_at DESC`,
          [actor.id],
        ),
        pool.query(
          `SELECT c.*,
                  d.nome AS dono_nome,
                  d.email AS dono_email,
                  d.codigo_id AS dono_codigo_id
             FROM public.psicologo_colaboradores c
             JOIN public.psicologos d ON d.id = c.psicologo_dono_id
            WHERE c.status = 'convite_pendente'
              AND (c.colaborador_psicologo_id = $1 OR lower(c.convidado_email) = lower($2))
            ORDER BY c.created_at DESC`,
          [actor.id, actor.email],
        ),
        pool.query(
          `SELECT c.*,
                  d.nome AS dono_nome,
                  d.email AS dono_email,
                  d.codigo_id AS dono_codigo_id
             FROM public.psicologo_colaboradores c
             JOIN public.psicologos d ON d.id = c.psicologo_dono_id
            WHERE c.colaborador_psicologo_id = $1
              AND c.status IN ('ativo', 'pausado')
            ORDER BY c.created_at DESC`,
          [actor.id],
        ),
        pool.query(
          `SELECT s.id, s.vinculo_id, s.tipo, s.periodo_minutos_solicitado, s.motivo, s.expires_at, s.created_at,
                  c.codigo_vinculo, c.is_suporte_admin, c.perm_agenda, c.perm_pacientes_cadastro, c.perm_financeiro,
                  p.nome AS colaborador_nome, p.codigo_id AS colaborador_codigo_id
             FROM public.colaborador_solicitacoes_entrada s
             JOIN public.psicologo_colaboradores c ON c.id = s.vinculo_id
             JOIN public.psicologos p ON p.id = s.colaborador_psicologo_id
            WHERE s.psicologo_dono_id = $1
              AND s.status = 'pendente'
              AND s.expires_at > NOW()
              AND c.status = 'ativo'
            ORDER BY s.created_at DESC`,
          [actor.id],
        ),
        pool.query(
          `SELECT id, vinculo_id, ator_nome, ator_codigo_id, acao, resumo, detalhes, lida_pelo_dono, email_enviado, created_at
             FROM public.colaborador_historico
            WHERE psicologo_dono_id = $1
            ORDER BY created_at DESC
            LIMIT 80`,
          [actor.id],
        ),
        pool.query(
          `SELECT count(*)::int AS total
             FROM public.colaborador_historico
            WHERE psicologo_dono_id = $1 AND lida_pelo_dono = false`,
          [actor.id],
        ),
      ])

      return {
        status: 200,
        payload: {
          ok: true,
          meu_perfil: {
            id: actor.id,
            nome: actor.nome,
            email: actor.email,
            codigo_id: actor.codigo_id,
            is_super_admin: isAdmin,
          },
          meus_colaboradores: meusRes.rows.map((r) => ({
            ...r,
            nome_exibicao: r.colab_nome_real || r.convidado_nome || r.convidado_email,
            email_exibicao: r.colab_email_real || r.convidado_email,
            acesso_valido_agora: isGrantCurrentlyValid(r),
          })),
          convites_recebidos: recebidosRes.rows,
          contas_que_colaboro: colaboroRes.rows.map((r) => ({
            ...r,
            acesso_valido_agora: isGrantCurrentlyValid(r),
          })),
          solicitacoes_pendentes: solRes.rows,
          historico: histRes.rows,
          nao_lidas_count: unreadRes.rows[0]?.total ?? 0,
        },
      }
    }

    // 3. MARCAR NOTIFICAÇÕES COMO LIDAS
    if (acao === 'colab_marcar_notificacoes_lidas') {
      await pool.query(
        `UPDATE public.colaborador_historico
            SET lida_pelo_dono = true
          WHERE psicologo_dono_id = $1 AND lida_pelo_dono = false`,
        [actor.id],
      )
      return { status: 200, payload: { ok: true } }
    }

    // 4. CONVIDAR COLABORADOR POR ID OU E-MAIL
    if (acao === 'colab_convidar') {
      const identificador = String(reqData.identificador || '').trim()
      if (!identificador || identificador.length < 3) {
        return {
          status: 400,
          payload: { error: 'Informe o ID (ex.: ADM001, PSI002) ou o e-mail do colaborador.' },
        }
      }

      const permAgenda = Boolean(reqData.perm_agenda)
      const permPacientes = Boolean(reqData.perm_pacientes_cadastro)
      const permFinanceiro = Boolean(reqData.perm_financeiro)
      if (!permAgenda && !permPacientes && !permFinanceiro) {
        return {
          status: 400,
          payload: { error: 'Escolha pelo menos uma função para liberar ao colaborador.' },
        }
      }

      const modoEntrada = ALLOWED_MODOS_ENTRADA.has(reqData.modo_entrada)
        ? reqData.modo_entrada
        : 'aprovacao_sistema'
      const liberacaoPeriodoMin = ALLOWED_PERIODO_MIN.has(Number(reqData.liberacao_periodo_minutos))
        ? Number(reqData.liberacao_periodo_minutos)
        : 120
      const inatividadeMin = ALLOWED_INATIVIDADE_MIN.has(Number(reqData.inatividade_minutos))
        ? Number(reqData.inatividade_minutos)
        : 15

      // Busca por ID exato (ADM001, PSI002, CO001-01...) ou por e-mail
      const isEmailLike = identificador.includes('@')
      const { rows: targetRows } = isEmailLike
        ? await pool.query(
            `SELECT id, nome, email, role, codigo_id
               FROM public.psicologos
              WHERE lower(email) = lower($1)
              LIMIT 1`,
            [identificador],
          )
        : await pool.query(
            `SELECT id, nome, email, role, codigo_id
               FROM public.psicologos
              WHERE upper(codigo_id) = upper($1)
              LIMIT 1`,
            [identificador],
          )

      const target = targetRows[0] || null
      if (!isEmailLike && !target) {
        return {
          status: 404,
          payload: {
            error: `Nenhuma conta encontrada com o ID "${identificador.toUpperCase()}". Confira o código ou convide pelo e-mail.`,
          },
        }
      }

      if (target && target.id === actor.id) {
        return { status: 400, payload: { error: 'Você não pode convidar a própria conta.' } }
      }

      const targetEmail = (target?.email || identificador).trim().toLowerCase()
      const targetName = target?.nome || String(reqData.nome_opcional || '').trim() || targetEmail.split('@')[0]
      const isTargetSuporteAdmin =
        Boolean(target && (target.role === 'super_admin' || target.email.toLowerCase() === SUPER_ADMIN_EMAIL)) ||
        targetEmail === SUPER_ADMIN_EMAIL

      // Verifica se já existe vínculo ativo, pausado ou pendente
      const { rows: existingRows } = await pool.query(
        `SELECT id, status FROM public.psicologo_colaboradores
          WHERE psicologo_dono_id = $1
            AND status IN ('convite_pendente', 'ativo', 'pausado')
            AND (
              ($2::uuid IS NOT NULL AND colaborador_psicologo_id = $2::uuid)
              OR lower(convidado_email) = lower($3)
            )
          LIMIT 1`,
        [actor.id, target?.id ?? null, targetEmail],
      )

      if (existingRows.length > 0) {
        return {
          status: 409,
          payload: {
            error: 'Esta pessoa já possui um convite pendente ou vínculo cadastrado na sua lista de colaboradores.',
          },
        }
      }

      // Gera código sequencial CO###-01, CO###-02...
      const { rows: seqRows } = await pool.query(
        `UPDATE public.psicologos
            SET ultimo_colaborador_seq = ultimo_colaborador_seq + 1
          WHERE id = $1
         RETURNING codigo_id, ultimo_colaborador_seq`,
        [actor.id],
      )
      const seq = seqRows[0]?.ultimo_colaborador_seq ?? 1
      const codigoVinculo = `${buildColabCodePrefix(seqRows[0]?.codigo_id || actor.codigo_id)}-${String(seq).padStart(2, '0')}`

      const { rows: insertedRows } = await pool.query(
        `INSERT INTO public.psicologo_colaboradores (
           psicologo_dono_id, colaborador_psicologo_id, codigo_vinculo,
           convidado_email, convidado_nome, is_suporte_admin, status,
           perm_agenda, perm_pacientes_cadastro, perm_financeiro,
           modo_entrada, liberacao_periodo_minutos, inatividade_minutos,
           inatividade_alterada_por, inatividade_alterada_em
         )
         VALUES ($1, $2, $3, $4, $5, $6, 'convite_pendente', $7, $8, $9, $10, $11, $12, 'psicologo', NOW())
         RETURNING *`,
        [
          actor.id,
          target?.id ?? null,
          codigoVinculo,
          targetEmail,
          targetName,
          isTargetSuporteAdmin,
          permAgenda,
          permPacientes,
          permFinanceiro,
          modoEntrada,
          liberacaoPeriodoMin,
          inatividadeMin,
        ],
      )
      const created = insertedRows[0]
      const permsTexto = formatPermissoesResumo(created)

      const emailSent = await sendColabEmail({
        resendApiKey,
        emailFrom,
        to: targetEmail,
        subject: `Convite de colaborador no GimPsique (${actor.nome})`,
        heading: `${actor.nome} convidou você para colaborar no GimPsique`,
        bodyLines: [
          `Você recebeu um convite de ${actor.nome} (${actor.codigo_id || 'Psicólogo'}) com o código de vínculo ${codigoVinculo}.`,
          `Funções liberadas após seu aceite: ${permsTexto}.`,
          'O acesso é gratuito e só fica ativo depois que você aceitar o convite dentro do sistema.',
        ],
        ctaLabel: isTargetSuporteAdmin ? 'Abrir Suporte no Admin' : 'Ver convite no GimPsique',
        ctaUrl: isTargetSuporteAdmin ? `${baseUrl}/admin` : `${baseUrl}/colaboradores`,
      })

      await recordHistory(pool, {
        vinculoId: created.id,
        donoId: actor.id,
        ator: actor,
        acao: 'convite_enviado',
        resumo: `Convite enviado para ${targetName} (${target?.codigo_id || targetEmail}) com acesso a: ${permsTexto}.`,
        detalhes: { codigo_vinculo: codigoVinculo, perm_agenda: permAgenda, perm_pacientes_cadastro: permPacientes, perm_financeiro: permFinanceiro },
        emailEnviado: emailSent,
        lidaPeloDono: true,
      })

      return {
        status: 201,
        payload: {
          ok: true,
          vinculo: created,
          email_enviado: emailSent,
          mensagem: `Convite enviado para ${targetName} (${codigoVinculo}). O acesso só será liberado após o aceite.`,
        },
      }
    }

    // 5. ACEITAR OU RECUSAR CONVITE (aceite dos dois lados)
    if (acao === 'colab_responder_convite') {
      const vinculoId = String(reqData.vinculoId || '').trim()
      const aceitar = Boolean(reqData.aceitar)
      if (!vinculoId) return { status: 400, payload: { error: 'Convite inválido.' } }

      const { rows } = await pool.query(
        `SELECT c.*, d.nome AS dono_nome, d.email AS dono_email, d.codigo_id AS dono_codigo_id
           FROM public.psicologo_colaboradores c
           JOIN public.psicologos d ON d.id = c.psicologo_dono_id
          WHERE c.id = $1
          LIMIT 1`,
        [vinculoId],
      )
      const vinculo = rows[0]
      if (!vinculo || vinculo.status !== 'convite_pendente') {
        return { status: 404, payload: { error: 'Convite não encontrado ou já respondido.' } }
      }
      const matchesActor =
        vinculo.colaborador_psicologo_id === actor.id ||
        String(vinculo.convidado_email || '').toLowerCase() === String(actor.email || '').toLowerCase()
      if (!matchesActor) {
        return { status: 403, payload: { error: 'Este convite não pertence à sua conta.' } }
      }

      if (aceitar) {
        await pool.query(
          `UPDATE public.psicologo_colaboradores
              SET status = 'ativo',
                  colaborador_psicologo_id = $2,
                  convidado_nome = $3,
                  convite_aceito_em = NOW(),
                  updated_at = NOW()
            WHERE id = $1`,
          [vinculo.id, actor.id, actor.nome],
        )
      } else {
        await pool.query(
          `UPDATE public.psicologo_colaboradores
              SET status = 'recusado',
                  colaborador_psicologo_id = COALESCE(colaborador_psicologo_id, $2),
                  updated_at = NOW()
            WHERE id = $1`,
          [vinculo.id, actor.id],
        )
      }

      const emailSent = await sendColabEmail({
        resendApiKey,
        emailFrom,
        to: vinculo.dono_email,
        subject: aceitar
          ? `${actor.nome} aceitou seu convite de colaborador no GimPsique`
          : `${actor.nome} recusou seu convite de colaborador no GimPsique`,
        heading: aceitar ? 'Convite de colaborador aceito' : 'Convite de colaborador recusado',
        bodyLines: [
          aceitar
            ? `${actor.nome} (${actor.codigo_id || actor.email}) aceitou o convite (${vinculo.codigo_vinculo}) e agora está ativo na sua lista de colaboradores.`
            : `${actor.nome} (${actor.codigo_id || actor.email}) recusou o convite (${vinculo.codigo_vinculo}).`,
          `Funções configuradas: ${formatPermissoesResumo(vinculo)}.`,
        ],
        ctaLabel: 'Gerenciar Colaboradores',
        ctaUrl: `${baseUrl}/colaboradores`,
      })

      await recordHistory(pool, {
        vinculoId: vinculo.id,
        donoId: vinculo.psicologo_dono_id,
        ator: actor,
        acao: aceitar ? 'convite_aceito' : 'convite_recusado',
        resumo: aceitar
          ? `${actor.nome} (${actor.codigo_id || actor.email}) aceitou o convite de colaborador.`
          : `${actor.nome} (${actor.codigo_id || actor.email}) recusou o convite de colaborador.`,
        emailEnviado: emailSent,
        lidaPeloDono: false,
      })

      return {
        status: 200,
        payload: {
          ok: true,
          mensagem: aceitar
            ? `Convite aceito! Você agora colabora com ${vinculo.dono_nome}.`
            : 'Convite recusado.',
        },
      }
    }

    // 6. PSICÓLOGO ATUALIZA PERMISSÕES, MODO DE ENTRADA, TEMPOS OU PAUSA/REMOVE COLABORADOR
    if (acao === 'colab_atualizar_config') {
      const vinculoId = String(reqData.vinculoId || '').trim()
      if (!vinculoId) return { status: 400, payload: { error: 'Colaborador inválido.' } }

      const { rows } = await pool.query(
        `SELECT c.*, p.nome AS colab_nome, p.email AS colab_email, p.codigo_id AS colab_codigo_id
           FROM public.psicologo_colaboradores c
           LEFT JOIN public.psicologos p ON p.id = c.colaborador_psicologo_id
          WHERE c.id = $1 AND c.psicologo_dono_id = $2
          LIMIT 1`,
        [vinculoId, actor.id],
      )
      const cur = rows[0]
      if (!cur) return { status: 404, payload: { error: 'Colaborador não encontrado.' } }

      const nextStatus =
        reqData.status && ['ativo', 'pausado', 'removido'].includes(reqData.status)
          ? reqData.status
          : cur.status

      const nextAgenda =
        typeof reqData.perm_agenda === 'boolean' ? reqData.perm_agenda : cur.perm_agenda
      const nextPac =
        typeof reqData.perm_pacientes_cadastro === 'boolean'
          ? reqData.perm_pacientes_cadastro
          : cur.perm_pacientes_cadastro
      const nextFin =
        typeof reqData.perm_financeiro === 'boolean' ? reqData.perm_financeiro : cur.perm_financeiro

      if (nextStatus !== 'removido' && !nextAgenda && !nextPac && !nextFin) {
        return {
          status: 400,
          payload: { error: 'Mantenha pelo menos uma função ativa ou pause/remova o colaborador.' },
        }
      }

      const nextModo =
        reqData.modo_entrada && ALLOWED_MODOS_ENTRADA.has(reqData.modo_entrada)
          ? reqData.modo_entrada
          : cur.modo_entrada
      const nextPeriodo =
        reqData.liberacao_periodo_minutos !== undefined &&
        ALLOWED_PERIODO_MIN.has(Number(reqData.liberacao_periodo_minutos))
          ? Number(reqData.liberacao_periodo_minutos)
          : cur.liberacao_periodo_minutos
      const nextInat =
        reqData.inatividade_minutos !== undefined &&
        ALLOWED_INATIVIDADE_MIN.has(Number(reqData.inatividade_minutos))
          ? Number(reqData.inatividade_minutos)
          : cur.inatividade_minutos

      const shouldRevokeGrant =
        nextStatus === 'pausado' ||
        nextStatus === 'removido' ||
        Boolean(reqData.revogar_sessao_agora) ||
        (cur.modo_entrada === 'livre_com_aviso' && nextModo !== 'livre_com_aviso')

      await pool.query(
        `UPDATE public.psicologo_colaboradores
            SET status = $2,
                perm_agenda = $3,
                perm_pacientes_cadastro = $4,
                perm_financeiro = $5,
                modo_entrada = $6,
                liberacao_periodo_minutos = $7,
                inatividade_minutos = $8,
                inatividade_alterada_por = CASE WHEN $8 <> inatividade_minutos THEN 'psicologo' ELSE inatividade_alterada_por END,
                inatividade_alterada_em = CASE WHEN $8 <> inatividade_minutos THEN NOW() ELSE inatividade_alterada_em END,
                acesso_liberado_ate = CASE WHEN $9 THEN NULL ELSE acesso_liberado_ate END,
                acesso_liberado_permanente = CASE WHEN $9 THEN false ELSE acesso_liberado_permanente END,
                pausado_em = CASE WHEN $2 = 'pausado' THEN NOW() ELSE pausado_em END,
                removido_em = CASE WHEN $2 = 'removido' THEN NOW() ELSE removido_em END,
                updated_at = NOW()
          WHERE id = $1`,
        [
          cur.id,
          nextStatus,
          nextAgenda,
          nextPac,
          nextFin,
          nextModo,
          nextPeriodo,
          nextInat,
          shouldRevokeGrant,
        ],
      )

      if (shouldRevokeGrant) {
        await pool.query(
          `UPDATE public.colaborador_solicitacoes_entrada
              SET status = 'expirada', respondido_em = NOW()
            WHERE vinculo_id = $1 AND status = 'pendente'`,
          [cur.id],
        )
      }

      const nomeColab = cur.colab_nome || cur.convidado_nome || cur.convidado_email
      let acaoLog = 'permissoes_alteradas'
      let resumoLog = `Configurações atualizadas para ${nomeColab}: funções (${formatPermissoesResumo({ perm_agenda: nextAgenda, perm_pacientes_cadastro: nextPac, perm_financeiro: nextFin })}), inatividade (${formatInatividadeLabel(nextInat)}), nova liberação (${formatPeriodoLabel(nextPeriodo)}).`
      if (nextStatus === 'pausado' && cur.status !== 'pausado') {
        acaoLog = 'colaborador_pausado'
        resumoLog = `Acesso de ${nomeColab} pausado imediatamente.`
      } else if (nextStatus === 'removido') {
        acaoLog = 'colaborador_removido'
        resumoLog = `Colaborador ${nomeColab} removido e acesso encerrado imediatamente.`
      } else if (nextStatus === 'ativo' && cur.status === 'pausado') {
        acaoLog = 'colaborador_reativado'
        resumoLog = `Acesso de ${nomeColab} reativado.`
      } else if (reqData.revogar_sessao_agora) {
        acaoLog = 'sessao_revogada'
        resumoLog = `Liberação atual de ${nomeColab} encerrada imediatamente.`
      }

      await recordHistory(pool, {
        vinculoId: cur.id,
        donoId: actor.id,
        ator: actor,
        acao: acaoLog,
        resumo: resumoLog,
        lidaPeloDono: true,
      })

      return { status: 200, payload: { ok: true, mensagem: resumoLog } }
    }

    // 7. SOLICITAR OU VERIFICAR ENTRADA NA CONTA DO PSICÓLOGO (Colaborador ou Suporte ADM001)
    if (acao === 'colab_solicitar_entrada') {
      const vinculoId = String(reqData.vinculoId || '').trim()
      const forcarNovoCodigo = Boolean(reqData.reenviar_codigo)
      if (!vinculoId) return { status: 400, payload: { error: 'Vínculo inválido.' } }

      const { rows } = await pool.query(
        `SELECT c.*,
                d.nome AS dono_nome,
                d.email AS dono_email,
                d.codigo_id AS dono_codigo_id
           FROM public.psicologo_colaboradores c
           JOIN public.psicologos d ON d.id = c.psicologo_dono_id
          WHERE c.id = $1 AND c.colaborador_psicologo_id = $2
          LIMIT 1`,
        [vinculoId, actor.id],
      )
      const vinculo = rows[0]
      if (!vinculo) {
        return {
          status: 403,
          payload: { error: 'Você não foi adicionado como colaborador desta conta.' },
        }
      }
      if (vinculo.status !== 'ativo') {
        return {
          status: 403,
          payload: {
            error:
              vinculo.status === 'convite_pendente'
                ? 'Aceite o convite primeiro antes de solicitar entrada.'
                : vinculo.status === 'pausado'
                  ? 'Seu acesso está pausado pelo psicólogo.'
                  : 'Seu acesso a esta conta foi removido.',
          },
        }
      }

      // Já possui liberação válida para o período escolhido
      if (isGrantCurrentlyValid(vinculo)) {
        return {
          status: 200,
          payload: {
            ok: true,
            autorizado: true,
            acesso_liberado_ate: vinculo.acesso_liberado_ate,
            acesso_liberado_permanente: vinculo.acesso_liberado_permanente,
          },
        }
      }

      // Modo 1: Entrar livre com aviso
      if (vinculo.modo_entrada === 'livre_com_aviso') {
        const grant = computeGrantColumns(vinculo.liberacao_periodo_minutos)
        await pool.query(
          `UPDATE public.psicologo_colaboradores
              SET acesso_liberado_ate = $2,
                  acesso_liberado_permanente = $3,
                  updated_at = NOW()
            WHERE id = $1`,
          [vinculo.id, grant.acesso_liberado_ate, grant.acesso_liberado_permanente],
        )

        const isSuporte = Boolean(vinculo.is_suporte_admin || isAdmin)
        const emailSent = await sendColabEmail({
          resendApiKey,
          emailFrom,
          to: vinculo.dono_email,
          subject: isSuporte
            ? `Aviso: Suporte (${actor.nome}) entrou na sua conta`
            : `Aviso: ${actor.nome} entrou na sua conta como colaborador`,
          heading: isSuporte ? 'Acesso de suporte iniciado' : 'Acesso de colaborador iniciado',
          bodyLines: [
            `${actor.nome} (${actor.codigo_id || actor.email}) entrou na sua conta pelo modo "Entrar livre com aviso".`,
            `Funções liberadas: ${formatPermissoesResumo(vinculo)}. Prontuário nunca visível.`,
            'Você pode acompanhar todas as ações em Colaboradores ou pausar o acesso a qualquer momento.',
          ],
          ctaLabel: 'Abrir Colaboradores',
          ctaUrl: `${baseUrl}/colaboradores`,
        })

        await recordHistory(pool, {
          vinculoId: vinculo.id,
          donoId: vinculo.psicologo_dono_id,
          ator: actor,
          acao: isSuporte ? 'suporte_entrou' : 'entrada_realizada',
          resumo: `${actor.nome} (${actor.codigo_id || actor.email}) entrou na sua conta (entrada livre com aviso).`,
          emailEnviado: emailSent,
          lidaPeloDono: false,
        })

        return {
          status: 200,
          payload: {
            ok: true,
            autorizado: true,
            acesso_liberado_ate: grant.acesso_liberado_ate,
            acesso_liberado_permanente: grant.acesso_liberado_permanente,
          },
        }
      }

      // Verifica solicitação pendente ainda válida (se não pediu reenvio de código)
      if (!forcarNovoCodigo) {
        const { rows: pendRows } = await pool.query(
          `SELECT id, tipo, expires_at, created_at
             FROM public.colaborador_solicitacoes_entrada
            WHERE vinculo_id = $1 AND status = 'pendente' AND expires_at > NOW()
            ORDER BY created_at DESC
            LIMIT 1`,
          [vinculo.id],
        )
        if (pendRows[0]) {
          return {
            status: 200,
            payload: {
              ok: true,
              autorizado: false,
              aguardando_aprovacao: pendRows[0].tipo === 'aprovacao_sistema',
              requer_codigo: pendRows[0].tipo === 'codigo_email_celular',
              solicitacao_id: pendRows[0].id,
              expires_at: pendRows[0].expires_at,
            },
          }
        }
      }

      // Expira solicitações antigas pendentes deste vínculo
      await pool.query(
        `UPDATE public.colaborador_solicitacoes_entrada
            SET status = 'expirada'
          WHERE vinculo_id = $1 AND status = 'pendente'`,
        [vinculo.id],
      )

      const expiresAt = new Date(Date.now() + CODE_EXPIRY_MINUTES * 60_000).toISOString()
      const isSuporte = Boolean(vinculo.is_suporte_admin || isAdmin)
      const motivo = isSuporte
        ? `Suporte (${actor.nome}, ${actor.codigo_id || 'ADM001'}) solicitou entrada na sua conta.`
        : `${actor.nome} (${actor.codigo_id || vinculo.codigo_vinculo}) solicitou entrada na sua conta.`

      // Modo 2: Código de 6 dígitos enviado para o psicólogo
      if (vinculo.modo_entrada === 'codigo_email_celular') {
        const code = String(randomInt(100000, 1000000))
        const codeHash = hashAccessCode(vinculo.id, code)

        const { rows: solRows } = await pool.query(
          `INSERT INTO public.colaborador_solicitacoes_entrada
            (vinculo_id, psicologo_dono_id, colaborador_psicologo_id, tipo, status, codigo_hash, canal_envio, periodo_minutos_solicitado, motivo, expires_at)
           VALUES ($1, $2, $3, 'codigo_email_celular', 'pendente', $4, 'email', $5, $6, $7)
           RETURNING id, expires_at`,
          [
            vinculo.id,
            vinculo.psicologo_dono_id,
            actor.id,
            codeHash,
            vinculo.liberacao_periodo_minutos,
            motivo,
            expiresAt,
          ],
        )

        const emailSent = await sendColabEmail({
          resendApiKey,
          emailFrom,
          to: vinculo.dono_email,
          subject: `Código de liberação GimPsique: ${code}`,
          heading: 'Código para liberar entrada na sua conta',
          bodyLines: [
            motivo,
            `Código de 6 dígitos (válido por ${CODE_EXPIRY_MINUTES} minutos): ${code}`,
            `Período configurado para esta liberação: ${formatPeriodoLabel(vinculo.liberacao_periodo_minutos)}.`,
            'Se você não autorizou este acesso, ignore este código ou pause o colaborador em Colaboradores.',
          ],
          ctaLabel: 'Abrir Colaboradores',
          ctaUrl: `${baseUrl}/colaboradores`,
        })

        await recordHistory(pool, {
          vinculoId: vinculo.id,
          donoId: vinculo.psicologo_dono_id,
          ator: actor,
          acao: isSuporte ? 'suporte_solicitado' : 'entrada_solicitada',
          resumo: `${motivo} Código de liberação gerado para o psicólogo.`,
          emailEnviado: emailSent,
          lidaPeloDono: false,
        })

        return {
          status: 200,
          payload: {
            ok: true,
            autorizado: false,
            requer_codigo: true,
            solicitacao_id: solRows[0].id,
            expires_at: solRows[0].expires_at,
            email_enviado: emailSent,
            mensagem: emailSent
              ? 'Código de 6 dígitos enviado ao psicólogo. Digite o código informado por ele para entrar.'
              : 'Solicitação criada. Peça ao psicólogo para aprovar no sistema ou gerar o código na barra de avisos.',
          },
        }
      }

      // Modo 3: Aprovação dentro do sistema (padrão)
      const { rows: solRows } = await pool.query(
        `INSERT INTO public.colaborador_solicitacoes_entrada
          (vinculo_id, psicologo_dono_id, colaborador_psicologo_id, tipo, status, canal_envio, periodo_minutos_solicitado, motivo, expires_at)
         VALUES ($1, $2, $3, 'aprovacao_sistema', 'pendente', 'sistema', $4, $5, $6)
         RETURNING id, expires_at`,
        [
          vinculo.id,
          vinculo.psicologo_dono_id,
          actor.id,
          vinculo.liberacao_periodo_minutos,
          motivo,
          expiresAt,
        ],
      )

      const emailSent = await sendColabEmail({
        resendApiKey,
        emailFrom,
        to: vinculo.dono_email,
        subject: isSuporte
          ? 'Suporte GimPsique solicitou liberação de entrada'
          : `${actor.nome} solicitou entrada na sua conta GimPsique`,
        heading: 'Solicitação de entrada aguardando sua aprovação',
        bodyLines: [
          motivo,
          `Funções liberadas: ${formatPermissoesResumo(vinculo)}. Prontuário nunca visível.`,
          'Abra o GimPsique para aprovar ou recusar esta entrada em 1 toque.',
        ],
        ctaLabel: 'Aprovar ou recusar no GimPsique',
        ctaUrl: `${baseUrl}/colaboradores`,
      })

      await recordHistory(pool, {
        vinculoId: vinculo.id,
        donoId: vinculo.psicologo_dono_id,
        ator: actor,
        acao: isSuporte ? 'suporte_solicitado' : 'entrada_solicitada',
        resumo: `${motivo} Aguardando aprovação dentro do sistema.`,
        emailEnviado: emailSent,
        lidaPeloDono: false,
      })

      return {
        status: 200,
        payload: {
          ok: true,
          autorizado: false,
          aguardando_aprovacao: true,
          solicitacao_id: solRows[0].id,
          expires_at: solRows[0].expires_at,
          mensagem: 'Solicitação enviada. O aviso já acendeu na tela do psicólogo para aprovação.',
        },
      }
    }

    // 8. PSICÓLOGO APROVA OU RECUSA SOLICITAÇÃO DE ENTRADA
    if (acao === 'colab_responder_solicitacao') {
      const solicitacaoId = String(reqData.solicitacaoId || '').trim()
      const aprovar = Boolean(reqData.aprovar)
      if (!solicitacaoId) return { status: 400, payload: { error: 'Solicitação inválida.' } }

      const { rows } = await pool.query(
        `SELECT s.*, c.liberacao_periodo_minutos, c.status AS vinculo_status,
                p.nome AS colab_nome, p.codigo_id AS colab_codigo_id
           FROM public.colaborador_solicitacoes_entrada s
           JOIN public.psicologo_colaboradores c ON c.id = s.vinculo_id
           JOIN public.psicologos p ON p.id = s.colaborador_psicologo_id
          WHERE s.id = $1 AND s.psicologo_dono_id = $2
          LIMIT 1`,
        [solicitacaoId, actor.id],
      )
      const sol = rows[0]
      if (!sol || sol.status !== 'pendente') {
        return { status: 404, payload: { error: 'Solicitação não encontrada ou já respondida.' } }
      }
      if (new Date(sol.expires_at).getTime() <= Date.now()) {
        await pool.query(
          `UPDATE public.colaborador_solicitacoes_entrada SET status = 'expirada' WHERE id = $1`,
          [sol.id],
        )
        return { status: 410, payload: { error: 'Esta solicitação já expirou.' } }
      }

      if (!aprovar) {
        await pool.query(
          `UPDATE public.colaborador_solicitacoes_entrada
              SET status = 'recusada', respondido_em = NOW()
            WHERE id = $1`,
          [sol.id],
        )
        await recordHistory(pool, {
          vinculoId: sol.vinculo_id,
          donoId: actor.id,
          ator: actor,
          acao: 'entrada_recusada',
          resumo: `Entrada de ${sol.colab_nome} (${sol.colab_codigo_id || 'colaborador'}) recusada.`,
          lidaPeloDono: true,
        })
        return { status: 200, payload: { ok: true, mensagem: 'Solicitação recusada.' } }
      }

      const periodoMin =
        reqData.periodo_minutos !== undefined && ALLOWED_PERIODO_MIN.has(Number(reqData.periodo_minutos))
          ? Number(reqData.periodo_minutos)
          : sol.liberacao_periodo_minutos
      const grant = computeGrantColumns(periodoMin)

      await pool.query(
        `UPDATE public.colaborador_solicitacoes_entrada
            SET status = 'aprovada', respondido_em = NOW()
          WHERE id = $1`,
        [sol.id],
      )
      await pool.query(
        `UPDATE public.psicologo_colaboradores
            SET acesso_liberado_ate = $2,
                acesso_liberado_permanente = $3,
                updated_at = NOW()
          WHERE id = $1`,
        [sol.vinculo_id, grant.acesso_liberado_ate, grant.acesso_liberado_permanente],
      )

      await recordHistory(pool, {
        vinculoId: sol.vinculo_id,
        donoId: actor.id,
        ator: actor,
        acao: 'entrada_liberada',
        resumo: `Entrada liberada para ${sol.colab_nome} (${sol.colab_codigo_id || 'colaborador'}) por ${formatPeriodoLabel(periodoMin)}.`,
        lidaPeloDono: true,
      })

      return {
        status: 200,
        payload: {
          ok: true,
          mensagem: `Entrada liberada para ${sol.colab_nome} (${formatPeriodoLabel(periodoMin)}).`,
        },
      }
    }

    // 9. PSICÓLOGO GERA CÓDIGO DE 6 DÍGITOS PARA ENVIAR POR CELULAR/WHATSAPP MANUAL
    if (acao === 'colab_gerar_codigo_manual_dono') {
      const solicitacaoId = String(reqData.solicitacaoId || '').trim()
      if (!solicitacaoId) return { status: 400, payload: { error: 'Solicitação inválida.' } }

      const { rows } = await pool.query(
        `SELECT id, vinculo_id, status
           FROM public.colaborador_solicitacoes_entrada
          WHERE id = $1 AND psicologo_dono_id = $2
          LIMIT 1`,
        [solicitacaoId, actor.id],
      )
      const sol = rows[0]
      if (!sol || sol.status !== 'pendente') {
        return { status: 404, payload: { error: 'Solicitação não encontrada ou já encerrada.' } }
      }

      const code = String(randomInt(100000, 1000000))
      const codeHash = hashAccessCode(sol.vinculo_id, code)
      const expiresAt = new Date(Date.now() + CODE_EXPIRY_MINUTES * 60_000).toISOString()

      await pool.query(
        `UPDATE public.colaborador_solicitacoes_entrada
            SET codigo_hash = $2, codigo_tentativas = 0, expires_at = $3
          WHERE id = $1`,
        [sol.id, codeHash, expiresAt],
      )

      return {
        status: 200,
        payload: {
          ok: true,
          codigo: code,
          expires_at: expiresAt,
        },
      }
    }

    // 10. COLABORADOR VALIDA CÓDIGO DE 6 DÍGITOS
    if (acao === 'colab_validar_codigo_entrada') {
      const solicitacaoId = String(reqData.solicitacaoId || '').trim()
      const codigo = String(reqData.codigo || '').replace(/\D/g, '')
      if (!solicitacaoId || codigo.length !== 6) {
        return { status: 400, payload: { error: 'Digite o código completo de 6 dígitos.' } }
      }

      const { rows } = await pool.query(
        `SELECT s.*, c.liberacao_periodo_minutos, c.is_suporte_admin, c.status AS vinculo_status,
                d.email AS dono_email, d.nome AS dono_nome
           FROM public.colaborador_solicitacoes_entrada s
           JOIN public.psicologo_colaboradores c ON c.id = s.vinculo_id
           JOIN public.psicologos d ON d.id = s.psicologo_dono_id
          WHERE s.id = $1 AND s.colaborador_psicologo_id = $2
          LIMIT 1`,
        [solicitacaoId, actor.id],
      )
      const sol = rows[0]
      if (!sol || sol.status !== 'pendente' || sol.vinculo_status !== 'ativo') {
        return { status: 404, payload: { error: 'Solicitação inválida ou já encerrada.' } }
      }
      if (new Date(sol.expires_at).getTime() <= Date.now()) {
        await pool.query(
          `UPDATE public.colaborador_solicitacoes_entrada SET status = 'expirada' WHERE id = $1`,
          [sol.id],
        )
        return { status: 410, payload: { error: 'O código expirou. Solicite um novo código.' } }
      }
      if (sol.codigo_tentativas >= CODE_MAX_ATTEMPTS) {
        await pool.query(
          `UPDATE public.colaborador_solicitacoes_entrada SET status = 'expirada' WHERE id = $1`,
          [sol.id],
        )
        return { status: 429, payload: { error: 'Muitas tentativas incorretas. Solicite um novo código.' } }
      }

      const colabLockHash = sha256(`colab_code:${actor.id}:${sol.vinculo_id}`)
      const { rows: lockRows } = await pool.query(
        `SELECT failed_count, last_failed_at, locked_until
           FROM public.auth_login_attempts
          WHERE scope = 'colab_code' AND identifier_hash = $1
          LIMIT 1`,
        [colabLockHash],
      )
      const activeLock = lockRows[0]
      if (activeLock?.locked_until && new Date(activeLock.locked_until).getTime() > Date.now()) {
        const secs = Math.ceil((new Date(activeLock.locked_until).getTime() - Date.now()) / 1000)
        return {
          status: 429,
          payload: {
            error: `Muitas tentativas incorretas de código. Aguarde ${secs < 60 ? `${secs} segundos` : `${Math.ceil(secs / 60)} minutos`} e tente novamente.`,
            retry_after_seconds: secs,
          },
        }
      }

      const providedHash = hashAccessCode(sol.vinculo_id, codigo)
      if (!sol.codigo_hash || !safeHexEqual(sol.codigo_hash, providedHash)) {
        await pool.query(
          `UPDATE public.colaborador_solicitacoes_entrada
              SET codigo_tentativas = codigo_tentativas + 1
            WHERE id = $1`,
          [sol.id],
        )

        const now = new Date()
        const prevFail = activeLock
        const withinWindow =
          prevFail && now.getTime() - new Date(prevFail.last_failed_at).getTime() <= 30 * 60_000
        const nextFailCount = withinWindow ? prevFail.failed_count + 1 : 1
        const lockSecs =
          nextFailCount < 5 ? 0 : nextFailCount === 5 ? 30 : nextFailCount <= 7 ? 120 : nextFailCount <= 9 ? 300 : 900
        const lockedUntil = lockSecs > 0 ? new Date(now.getTime() + lockSecs * 1000).toISOString() : null
        await pool.query(
          `INSERT INTO public.auth_login_attempts
            (scope, identifier_hash, failed_count, first_failed_at, last_failed_at, locked_until)
           VALUES ('colab_code', $1, $2, $3, $3, $4)
           ON CONFLICT (scope, identifier_hash)
           DO UPDATE SET
             failed_count = EXCLUDED.failed_count,
             last_failed_at = EXCLUDED.last_failed_at,
             locked_until = EXCLUDED.locked_until`,
          [colabLockHash, nextFailCount, now.toISOString(), lockedUntil],
        )

        if (nextFailCount === 5 || nextFailCount === 8) {
          await sendColabEmail({
            resendApiKey,
            emailFrom,
            to: sol.dono_email,
            subject: 'Alerta: tentativas incorretas de código de colaborador no GimPsique',
            heading: 'Várias tentativas de código incorreto',
            bodyLines: [
              `Foram registradas ${nextFailCount} tentativas incorretas de código de liberação por ${actor.nome} (${actor.codigo_id || actor.email}).`,
              'Se não reconhece este pedido, pause o colaborador em Colaboradores imediatamente.',
            ],
            ctaLabel: 'Revisar Colaboradores',
            ctaUrl: `${baseUrl}/colaboradores`,
          })
        }

        if (lockSecs > 0) {
          return {
            status: 429,
            payload: {
              error: `Muitas tentativas incorretas de código. Aguarde ${lockSecs < 60 ? `${lockSecs} segundos` : `${Math.ceil(lockSecs / 60)} minutos`} e solicite um novo código.`,
              retry_after_seconds: lockSecs,
            },
          }
        }

        const left = Math.max(0, CODE_MAX_ATTEMPTS - (sol.codigo_tentativas + 1))
        return {
          status: 400,
          payload: {
            error:
              left > 0
                ? `Código incorreto. Você ainda tem ${left} tentativa(s).`
                : 'Código incorreto. Solicite um novo código.',
          },
        }
      }

      await pool
        .query(
          `DELETE FROM public.auth_login_attempts
            WHERE scope = 'colab_code' AND identifier_hash = $1`,
          [colabLockHash],
        )
        .catch(() => {})

      const grant = computeGrantColumns(sol.liberacao_periodo_minutos)
      await pool.query(
        `UPDATE public.colaborador_solicitacoes_entrada
            SET status = 'aprovada', respondido_em = NOW()
          WHERE id = $1`,
        [sol.id],
      )
      await pool.query(
        `UPDATE public.psicologo_colaboradores
            SET acesso_liberado_ate = $2,
                acesso_liberado_permanente = $3,
                updated_at = NOW()
          WHERE id = $1`,
        [sol.vinculo_id, grant.acesso_liberado_ate, grant.acesso_liberado_permanente],
      )

      const emailSent = await sendColabEmail({
        resendApiKey,
        emailFrom,
        to: sol.dono_email,
        subject: `${actor.nome} entrou na sua conta com código de liberação`,
        heading: 'Entrada confirmada com código',
        bodyLines: [
          `${actor.nome} (${actor.codigo_id || actor.email}) validou o código e iniciou acesso na sua conta.`,
          `Período liberado: ${formatPeriodoLabel(sol.liberacao_periodo_minutos)}.`,
        ],
        ctaLabel: 'Ver histórico em Colaboradores',
        ctaUrl: `${baseUrl}/colaboradores`,
      })

      await recordHistory(pool, {
        vinculoId: sol.vinculo_id,
        donoId: sol.psicologo_dono_id,
        ator: actor,
        acao: sol.is_suporte_admin ? 'suporte_entrou' : 'entrada_realizada',
        resumo: `${actor.nome} (${actor.codigo_id || actor.email}) validou o código e entrou na sua conta.`,
        emailEnviado: emailSent,
        lidaPeloDono: false,
      })

      return {
        status: 200,
        payload: {
          ok: true,
          autorizado: true,
          acesso_liberado_ate: grant.acesso_liberado_ate,
          acesso_liberado_permanente: grant.acesso_liberado_permanente,
        },
      }
    }

    // 11. COLABORADOR ALTERA O PRÓPRIO TEMPO DE INATIVIDADE (SEMPRE NOTIFICA POR E-MAIL E NO SISTEMA!)
    if (acao === 'colab_atualizar_inatividade_colaborador') {
      const vinculoId = String(reqData.vinculoId || '').trim()
      const nextMin = Number(reqData.inatividade_minutos)
      if (!ALLOWED_INATIVIDADE_MIN.has(nextMin)) {
        return { status: 400, payload: { error: 'Tempo de inatividade inválido.' } }
      }

      const check = await assertAuthorizedWorkspace(pool, actor, vinculoId)
      if (check.error) {
        return { status: check.status, payload: { error: check.error, revogado_ou_expirado: Boolean(check.revogado || check.expirado) } }
      }
      const vinculo = check.vinculo
      const oldMin = Number(vinculo.inatividade_minutos ?? 15)
      if (oldMin === nextMin) {
        return { status: 200, payload: { ok: true, inatividade_minutos: nextMin } }
      }

      await pool.query(
        `UPDATE public.psicologo_colaboradores
            SET inatividade_minutos = $2,
                inatividade_alterada_por = 'colaborador',
                inatividade_alterada_em = NOW(),
                updated_at = NOW()
          WHERE id = $1`,
        [vinculo.id, nextMin],
      )

      const resumo = `${actor.nome} (${actor.codigo_id || actor.email}) alterou o tempo de inatividade de ${formatInatividadeLabel(oldMin)} para ${formatInatividadeLabel(nextMin)}.`
      const emailSent = await sendColabEmail({
        resendApiKey,
        emailFrom,
        to: vinculo.dono_email,
        subject: `Alteração de inatividade por colaborador (${actor.nome})`,
        heading: 'Tempo de inatividade alterado pelo colaborador',
        bodyLines: [
          resumo,
          'Nenhuma mudança de segurança acontece escondida. Você pode ajustar novamente ou pausar o acesso a qualquer hora em Colaboradores.',
        ],
        ctaLabel: 'Ver em Colaboradores',
        ctaUrl: `${baseUrl}/colaboradores`,
      })

      await recordHistory(pool, {
        vinculoId: vinculo.id,
        donoId: vinculo.psicologo_dono_id,
        ator: actor,
        acao: 'inatividade_alterada_colaborador',
        resumo,
        detalhes: { anterior: oldMin, novo: nextMin },
        emailEnviado: emailSent,
        lidaPeloDono: false,
      })

      return {
        status: 200,
        payload: {
          ok: true,
          inatividade_minutos: nextMin,
          email_enviado: emailSent,
          mensagem: 'Tempo de inatividade atualizado. O psicólogo foi notificado por e-mail e dentro do sistema.',
        },
      }
    }

    // 12. CARREGAR WORKSPACE DO COLABORADOR (SOMENTE FUNÇÕES LIBERADAS, ZERO PRONTUÁRIO!)
    if (acao === 'colab_workspace_carregar') {
      const vinculoId = String(reqData.vinculoId || '').trim()
      const check = await assertAuthorizedWorkspace(pool, actor, vinculoId)
      if (check.error) {
        return {
          status: check.status,
          payload: {
            error: check.error,
            revogado: Boolean(check.revogado),
            expirado: Boolean(check.expirado),
          },
        }
      }
      const vinculo = check.vinculo
      const donoId = vinculo.psicologo_dono_id

      // Pacientes: SOMENTE campos cadastrais básicos (ZERO queixa, anamnese, prontuário, risco, notas!)
      const pacRes = await pool.query(
        `SELECT id, codigo_id, nome, telefone, whatsapp, email, cpf, data_nascimento, endereco, valor_sessao, status
           FROM public.pacientes
          WHERE psicologo_id = $1
          ORDER BY nome ASC`,
        [donoId],
      )

      let sessoes = []
      if (vinculo.perm_agenda) {
        // Sessões: SOMENTE campos de agenda (ZERO evolucao_prontuario, anotacoes_privadas, humor, ansiedade, emocoes, temas!)
        const sesRes = await pool.query(
          `SELECT id, paciente_id, data_hora, duracao_minutos, modalidade, status, status_pagamento, valor, confirmacao_paciente_status
             FROM public.sessoes
            WHERE psicologo_id = $1
            ORDER BY data_hora DESC
            LIMIT 200`,
          [donoId],
        )
        sessoes = sesRes.rows
      }

      let transacoes = []
      let sessoesFinanceiro = []
      if (vinculo.perm_financeiro) {
        const [txRes, sfRes] = await Promise.all([
          pool.query(
            `SELECT id, paciente_id, sessao_id, tipo, categoria, descricao, valor, status, forma_pagamento, data_vencimento, data_pagamento
               FROM public.transacoes_financeiras
              WHERE psicologo_id = $1
              ORDER BY data_vencimento DESC, created_at DESC
              LIMIT 150`,
            [donoId],
          ),
          pool.query(
            `SELECT id, paciente_id, data_hora, status, status_pagamento, valor, valor_recebido, forma_pagamento, data_pagamento, cobrar_falta, tratamento_cancelamento
               FROM public.sessoes
              WHERE psicologo_id = $1
              ORDER BY data_hora DESC
              LIMIT 150`,
            [donoId],
          ),
        ])
        transacoes = txRes.rows
        sessoesFinanceiro = sfRes.rows
      }

      return {
        status: 200,
        payload: {
          ok: true,
          vinculo: {
            id: vinculo.id,
            codigo_vinculo: vinculo.codigo_vinculo,
            dono_nome: vinculo.dono_nome,
            dono_codigo_id: vinculo.dono_codigo_id,
            is_suporte_admin: vinculo.is_suporte_admin,
            perm_agenda: vinculo.perm_agenda,
            perm_pacientes_cadastro: vinculo.perm_pacientes_cadastro,
            perm_financeiro: vinculo.perm_financeiro,
            modo_entrada: vinculo.modo_entrada,
            liberacao_periodo_minutos: vinculo.liberacao_periodo_minutos,
            inatividade_minutos: vinculo.inatividade_minutos,
            acesso_liberado_ate: vinculo.acesso_liberado_ate,
            acesso_liberado_permanente: vinculo.acesso_liberado_permanente,
          },
          pacientes: pacRes.rows,
          sessoes,
          transacoes,
          sessoes_financeiro: sessoesFinanceiro,
        },
      }
    }

    // 13. COLABORADOR CRIA SESSÃO NA AGENDA (requer perm_agenda)
    if (acao === 'colab_workspace_criar_sessao') {
      const vinculoId = String(reqData.vinculoId || '').trim()
      const check = await assertAuthorizedWorkspace(pool, actor, vinculoId, 'perm_agenda')
      if (check.error) return { status: check.status, payload: { error: check.error, revogado_ou_expirado: Boolean(check.revogado || check.expirado) } }
      const vinculo = check.vinculo

      const pacienteId = String(reqData.paciente_id || '').trim()
      const dataHora = String(reqData.data_hora || '').trim()
      const duracao = Math.min(240, Math.max(15, Number(reqData.duracao_minutos || 50)))
      const modalidade = reqData.modalidade === 'presencial' ? 'presencial' : 'online'
      const valor = reqData.valor !== undefined && reqData.valor !== '' && reqData.valor !== null ? Number(reqData.valor) : null

      if (!pacienteId || !dataHora || Number.isNaN(new Date(dataHora).getTime())) {
        return { status: 400, payload: { error: 'Informe paciente, data e horário válidos.' } }
      }

      const { rows: pacRows } = await pool.query(
        `SELECT id, nome, codigo_id FROM public.pacientes WHERE id = $1 AND psicologo_id = $2 LIMIT 1`,
        [pacienteId, vinculo.psicologo_dono_id],
      )
      if (!pacRows[0]) return { status: 404, payload: { error: 'Paciente não encontrado nesta conta.' } }

      const { rows: createdRows } = await pool.query(
        `INSERT INTO public.sessoes
          (psicologo_id, paciente_id, data_hora, duracao_minutos, modalidade, status, valor, status_pagamento, origem_agendamento_online)
         VALUES ($1, $2, $3::timestamptz, $4, $5, 'agendada', $6, 'pendente', false)
         RETURNING id, paciente_id, data_hora, duracao_minutos, modalidade, status, status_pagamento, valor`,
        [vinculo.psicologo_dono_id, pacienteId, dataHora, duracao, modalidade, Number.isFinite(valor) ? valor : null],
      )

      const resumo = `${actor.nome} (${actor.codigo_id || vinculo.codigo_vinculo}) agendou sessão para ${pacRows[0].nome} (${pacRows[0].codigo_id || 'paciente'}).`
      const emailSent = await sendColabEmail({
        resendApiKey,
        emailFrom,
        to: vinculo.dono_email,
        subject: `Atividade na sua agenda (${actor.nome})`,
        heading: 'Nova sessão agendada por colaborador',
        bodyLines: [resumo, 'Veja o histórico completo dentro do sistema em Colaboradores.'],
        ctaLabel: 'Abrir Colaboradores',
        ctaUrl: `${baseUrl}/colaboradores`,
      })

      await recordHistory(pool, {
        vinculoId: vinculo.id,
        donoId: vinculo.psicologo_dono_id,
        ator: actor,
        acao: 'sessao_criada',
        resumo,
        detalhes: { sessao_id: createdRows[0].id, data_hora: dataHora },
        emailEnviado: emailSent,
        lidaPeloDono: false,
      })

      return { status: 201, payload: { ok: true, sessao: createdRows[0] } }
    }

    // 14. COLABORADOR ATUALIZA STATUS/HORÁRIO DE SESSÃO (requer perm_agenda)
    if (acao === 'colab_workspace_atualizar_sessao') {
      const vinculoId = String(reqData.vinculoId || '').trim()
      const check = await assertAuthorizedWorkspace(pool, actor, vinculoId, 'perm_agenda')
      if (check.error) return { status: check.status, payload: { error: check.error, revogado_ou_expirado: Boolean(check.revogado || check.expirado) } }
      const vinculo = check.vinculo

      const sessaoId = String(reqData.sessao_id || '').trim()
      const status = reqData.status ? String(reqData.status).trim() : null
      const novaDataHora = reqData.data_hora ? String(reqData.data_hora).trim() : null
      if (!sessaoId) return { status: 400, payload: { error: 'Sessão inválida.' } }
      if (status && !ALLOWED_SESSAO_STATUS.has(status)) {
        return { status: 400, payload: { error: 'Status de sessão inválido.' } }
      }
      if (novaDataHora && Number.isNaN(new Date(novaDataHora).getTime())) {
        return { status: 400, payload: { error: 'Nova data/hora inválida.' } }
      }

      const { rows: sesRows } = await pool.query(
        `SELECT s.id, s.status, s.data_hora, p.nome AS pac_nome, p.codigo_id AS pac_codigo
           FROM public.sessoes s
           JOIN public.pacientes p ON p.id = s.paciente_id
          WHERE s.id = $1 AND s.psicologo_id = $2
          LIMIT 1`,
        [sessaoId, vinculo.psicologo_dono_id],
      )
      if (!sesRows[0]) return { status: 404, payload: { error: 'Sessão não encontrada.' } }

      const { rows: updatedRows } = await pool.query(
        `UPDATE public.sessoes
            SET status = COALESCE($3, status),
                data_hora = COALESCE($4::timestamptz, data_hora),
                updated_at = NOW()
          WHERE id = $1 AND psicologo_id = $2
         RETURNING id, paciente_id, data_hora, duracao_minutos, modalidade, status, status_pagamento, valor`,
        [sessaoId, vinculo.psicologo_dono_id, status, novaDataHora],
      )

      const resumo = `${actor.nome} (${actor.codigo_id || vinculo.codigo_vinculo}) atualizou sessão de ${sesRows[0].pac_nome} (${sesRows[0].pac_codigo || 'paciente'})${status ? ` para "${status}"` : ''}.`
      const emailSent = await sendColabEmail({
        resendApiKey,
        emailFrom,
        to: vinculo.dono_email,
        subject: `Sessão atualizada por colaborador (${actor.nome})`,
        heading: 'Alteração na agenda por colaborador',
        bodyLines: [resumo],
        ctaLabel: 'Ver histórico',
        ctaUrl: `${baseUrl}/colaboradores`,
      })

      await recordHistory(pool, {
        vinculoId: vinculo.id,
        donoId: vinculo.psicologo_dono_id,
        ator: actor,
        acao: 'sessao_atualizada',
        resumo,
        detalhes: { sessao_id: sessaoId, status, nova_data_hora: novaDataHora },
        emailEnviado: emailSent,
        lidaPeloDono: false,
      })

      return { status: 200, payload: { ok: true, sessao: updatedRows[0] } }
    }

    // 15. COLABORADOR CADASTRA/EDITA DADOS BÁSICOS DE PACIENTE (requer perm_pacientes_cadastro; ZERO prontuário!)
    if (acao === 'colab_workspace_salvar_paciente') {
      const vinculoId = String(reqData.vinculoId || '').trim()
      const check = await assertAuthorizedWorkspace(pool, actor, vinculoId, 'perm_pacientes_cadastro')
      if (check.error) return { status: check.status, payload: { error: check.error, revogado_ou_expirado: Boolean(check.revogado || check.expirado) } }
      const vinculo = check.vinculo

      const pacienteId = reqData.paciente_id ? String(reqData.paciente_id).trim() : null
      const nome = String(reqData.nome || '').trim()
      if (nome.length < 2) return { status: 400, payload: { error: 'Informe o nome completo do paciente.' } }

      const telefone = reqData.telefone ? String(reqData.telefone).trim() : null
      const whatsapp = reqData.whatsapp ? String(reqData.whatsapp).trim() : telefone
      const email = reqData.email ? String(reqData.email).trim() : null
      const cpf = reqData.cpf ? String(reqData.cpf).trim() : null
      const endereco = reqData.endereco ? String(reqData.endereco).trim() : null
      const dataNascimento =
        reqData.data_nascimento && /^\d{4}-\d{2}-\d{2}$/.test(String(reqData.data_nascimento).trim())
          ? String(reqData.data_nascimento).trim()
          : null
      const valorSessao =
        reqData.valor_sessao !== undefined && reqData.valor_sessao !== '' && reqData.valor_sessao !== null
          ? Number(reqData.valor_sessao)
          : null

      let saved
      let acaoLog
      if (pacienteId) {
        const { rows } = await pool.query(
          `UPDATE public.pacientes
              SET nome = $3,
                  telefone = $4,
                  whatsapp = $5,
                  email = $6,
                  cpf = $7,
                  data_nascimento = $8,
                  endereco = $9,
                  valor_sessao = $10,
                  updated_at = NOW()
            WHERE id = $1 AND psicologo_id = $2
           RETURNING id, codigo_id, nome, telefone, whatsapp, email, cpf, data_nascimento, endereco, valor_sessao, status`,
          [
            pacienteId,
            vinculo.psicologo_dono_id,
            nome,
            telefone,
            whatsapp,
            email,
            cpf,
            dataNascimento,
            endereco,
            Number.isFinite(valorSessao) ? valorSessao : null,
          ],
        )
        if (!rows[0]) return { status: 404, payload: { error: 'Paciente não encontrado.' } }
        saved = rows[0]
        acaoLog = 'paciente_dados_editados'
      } else {
        const { rows } = await pool.query(
          `INSERT INTO public.pacientes
            (psicologo_id, nome, telefone, whatsapp, email, cpf, data_nascimento, endereco, valor_sessao, status)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, 'ativo')
           RETURNING id, codigo_id, nome, telefone, whatsapp, email, cpf, data_nascimento, endereco, valor_sessao, status`,
          [
            vinculo.psicologo_dono_id,
            nome,
            telefone,
            whatsapp,
            email,
            cpf,
            dataNascimento,
            endereco,
            Number.isFinite(valorSessao) ? valorSessao : null,
          ],
        )
        saved = rows[0]
        acaoLog = 'paciente_cadastrado'
      }

      const resumo =
        acaoLog === 'paciente_cadastrado'
          ? `${actor.nome} (${actor.codigo_id || vinculo.codigo_vinculo}) cadastrou o paciente ${saved.nome} (${saved.codigo_id}).`
          : `${actor.nome} (${actor.codigo_id || vinculo.codigo_vinculo}) atualizou dados cadastrais de ${saved.nome} (${saved.codigo_id}).`

      const emailSent = await sendColabEmail({
        resendApiKey,
        emailFrom,
        to: vinculo.dono_email,
        subject: `Cadastro de paciente atualizado por colaborador (${actor.nome})`,
        heading: 'Cadastro de paciente atualizado',
        bodyLines: [resumo],
        ctaLabel: 'Ver histórico',
        ctaUrl: `${baseUrl}/colaboradores`,
      })

      await recordHistory(pool, {
        vinculoId: vinculo.id,
        donoId: vinculo.psicologo_dono_id,
        ator: actor,
        acao: acaoLog,
        resumo,
        detalhes: { paciente_id: saved.id, codigo_id: saved.codigo_id },
        emailEnviado: emailSent,
        lidaPeloDono: false,
      })

      return { status: pacienteId ? 200 : 201, payload: { ok: true, paciente: saved } }
    }

    // 16. COLABORADOR CRIA ENTRADA OU SAÍDA FINANCEIRA (requer perm_financeiro)
    if (acao === 'colab_workspace_criar_transacao') {
      const vinculoId = String(reqData.vinculoId || '').trim()
      const check = await assertAuthorizedWorkspace(pool, actor, vinculoId, 'perm_financeiro')
      if (check.error) return { status: check.status, payload: { error: check.error, revogado_ou_expirado: Boolean(check.revogado || check.expirado) } }
      const vinculo = check.vinculo

      const tipo = reqData.tipo === 'despesa' ? 'despesa' : 'receita'
      const descricao = String(reqData.descricao || '').trim()
      const categoria = String(reqData.categoria || (tipo === 'receita' ? 'Sessão' : 'Despesa do consultório')).trim()
      const valor = Number(reqData.valor)
      const status = reqData.status === 'pendente' ? 'pendente' : 'pago'
      const dataVenc =
        reqData.data_vencimento && /^\d{4}-\d{2}-\d{2}$/.test(String(reqData.data_vencimento).trim())
          ? String(reqData.data_vencimento).trim()
          : new Date().toISOString().slice(0, 10)
      const formaPagamento = reqData.forma_pagamento ? String(reqData.forma_pagamento).trim() : null

      if (descricao.length < 2 || !Number.isFinite(valor) || valor <= 0) {
        return { status: 400, payload: { error: 'Informe descrição e valor maior que zero.' } }
      }

      const { rows } = await pool.query(
        `INSERT INTO public.transacoes_financeiras
          (psicologo_id, tipo, categoria, descricao, valor, status, forma_pagamento, data_vencimento, data_pagamento)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
         RETURNING id, paciente_id, sessao_id, tipo, categoria, descricao, valor, status, forma_pagamento, data_vencimento, data_pagamento`,
        [
          vinculo.psicologo_dono_id,
          tipo,
          categoria,
          descricao,
          Math.round(valor * 100) / 100,
          status,
          formaPagamento,
          dataVenc,
          status === 'pago' ? dataVenc : null,
        ],
      )

      const tipoTxt = tipo === 'receita' ? 'entrada' : 'saída'
      const resumo = `${actor.nome} (${actor.codigo_id || vinculo.codigo_vinculo}) registrou ${tipoTxt} financeira "${descricao}" (R$ ${valor.toFixed(2).replace('.', ',')}).`
      const emailSent = await sendColabEmail({
        resendApiKey,
        emailFrom,
        to: vinculo.dono_email,
        subject: `Lançamento financeiro feito por colaborador (${actor.nome})`,
        heading: 'Movimentação financeira registrada',
        bodyLines: [resumo],
        ctaLabel: 'Ver histórico',
        ctaUrl: `${baseUrl}/colaboradores`,
      })

      await recordHistory(pool, {
        vinculoId: vinculo.id,
        donoId: vinculo.psicologo_dono_id,
        ator: actor,
        acao: 'financeiro_lancamento_criado',
        resumo,
        detalhes: { transacao_id: rows[0].id, tipo, valor },
        emailEnviado: emailSent,
        lidaPeloDono: false,
      })

      return { status: 201, payload: { ok: true, transacao: rows[0] } }
    }

    // 17. COLABORADOR MARCA SESSÃO COMO PAGA (requer perm_financeiro)
    if (acao === 'colab_workspace_marcar_sessao_paga') {
      const vinculoId = String(reqData.vinculoId || '').trim()
      const check = await assertAuthorizedWorkspace(pool, actor, vinculoId, 'perm_financeiro')
      if (check.error) return { status: check.status, payload: { error: check.error, revogado_ou_expirado: Boolean(check.revogado || check.expirado) } }
      const vinculo = check.vinculo

      const sessaoId = String(reqData.sessao_id || '').trim()
      const formaPagamento = reqData.forma_pagamento ? String(reqData.forma_pagamento).trim() : 'pix'
      if (!sessaoId) return { status: 400, payload: { error: 'Sessão inválida.' } }

      const { rows: sesRows } = await pool.query(
        `SELECT s.id, s.valor, p.nome AS pac_nome, p.codigo_id AS pac_codigo
           FROM public.sessoes s
           JOIN public.pacientes p ON p.id = s.paciente_id
          WHERE s.id = $1 AND s.psicologo_id = $2
          LIMIT 1`,
        [sessaoId, vinculo.psicologo_dono_id],
      )
      if (!sesRows[0]) return { status: 404, payload: { error: 'Sessão não encontrada.' } }

      const valorNum = Number(sesRows[0].valor ?? 0)
      const hoje = new Date().toISOString().slice(0, 10)
      const { rows: updated } = await pool.query(
        `UPDATE public.sessoes
            SET status_pagamento = 'pago',
                valor_recebido = COALESCE(valor, 0),
                forma_pagamento = $3,
                data_pagamento = $4,
                updated_at = NOW()
          WHERE id = $1 AND psicologo_id = $2
         RETURNING id, paciente_id, data_hora, status, status_pagamento, valor, valor_recebido, forma_pagamento, data_pagamento`,
        [sessaoId, vinculo.psicologo_dono_id, formaPagamento, hoje],
      )

      const resumo = `${actor.nome} (${actor.codigo_id || vinculo.codigo_vinculo}) marcou como paga a sessão de ${sesRows[0].pac_nome} (${sesRows[0].pac_codigo || 'paciente'}) no valor de R$ ${valorNum.toFixed(2).replace('.', ',')}.`
      const emailSent = await sendColabEmail({
        resendApiKey,
        emailFrom,
        to: vinculo.dono_email,
        subject: `Pagamento registrado por colaborador (${actor.nome})`,
        heading: 'Pagamento de sessão registrado',
        bodyLines: [resumo],
        ctaLabel: 'Ver histórico',
        ctaUrl: `${baseUrl}/colaboradores`,
      })

      await recordHistory(pool, {
        vinculoId: vinculo.id,
        donoId: vinculo.psicologo_dono_id,
        ator: actor,
        acao: 'financeiro_pagamento_registrado',
        resumo,
        detalhes: { sessao_id: sessaoId, valor: valorNum, forma_pagamento: formaPagamento },
        emailEnviado: emailSent,
        lidaPeloDono: false,
      })

      return { status: 200, payload: { ok: true, sessao: updated[0] } }
    }

    // 18. SUPORTE NO ADMIN: LISTA SOMENTE PSICÓLOGOS QUE ADICIONARAM ADM001 COMO COLABORADOR
    if (acao === 'suporte_admin_listar') {
      if (!isAdmin) {
        return { status: 403, payload: { error: 'Área de Suporte exclusiva do administrador principal.' } }
      }

      const { rows } = await pool.query(
        `SELECT c.*,
                d.nome AS dono_nome,
                d.email AS dono_email,
                d.codigo_id AS dono_codigo_id,
                (
                  SELECT s.id
                    FROM public.colaborador_solicitacoes_entrada s
                   WHERE s.vinculo_id = c.id AND s.status = 'pendente' AND s.expires_at > NOW()
                   ORDER BY s.created_at DESC
                   LIMIT 1
                ) AS solicitacao_pendente_id,
                (
                  SELECT s.tipo
                    FROM public.colaborador_solicitacoes_entrada s
                   WHERE s.vinculo_id = c.id AND s.status = 'pendente' AND s.expires_at > NOW()
                   ORDER BY s.created_at DESC
                   LIMIT 1
                ) AS solicitacao_pendente_tipo
           FROM public.psicologo_colaboradores c
           JOIN public.psicologos d ON d.id = c.psicologo_dono_id
          WHERE (c.colaborador_psicologo_id = $1 OR lower(c.convidado_email) = lower($2))
            AND c.status IN ('convite_pendente', 'ativo', 'pausado')
          ORDER BY
            CASE c.status WHEN 'ativo' THEN 0 WHEN 'convite_pendente' THEN 1 ELSE 2 END,
            d.nome ASC`,
        [actor.id, actor.email],
      )

      return {
        status: 200,
        payload: {
          ok: true,
          admin_codigo_id: actor.codigo_id || 'ADM001',
          contas_suporte: rows.map((r) => ({
            ...r,
            acesso_valido_agora: isGrantCurrentlyValid(r),
          })),
        },
      }
    }

    return { status: 400, payload: { error: 'Ação de colaborador/suporte não reconhecida.' } }
  } catch (err) {
    console.error('[GimPsique colaboradores-core] Erro:', err)
    return {
      status: 500,
      payload: { error: 'Não foi possível concluir a operação agora. Tente novamente.' },
    }
  }
}
