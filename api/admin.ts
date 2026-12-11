import { randomBytes, scryptSync } from 'node:crypto'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { Pool, type PoolClient } from 'pg'

const SUPER_ADMIN_EMAIL = 'gimeneskevin@gmail.com'
const MAX_BODY_BYTES = 32 * 1024

interface VercelLikeRequest extends IncomingMessage {
  body?: unknown
}

interface VercelLikeResponse extends ServerResponse {
  status?: (code: number) => VercelLikeResponse
  json?: (payload: unknown) => void
}

export interface PermissoesColaborador {
  pode_aprovar_psicologos: boolean
  pode_resetar_senhas: boolean
  pode_editar_perfil_suporte: boolean
}

interface ActorRecord {
  id: string
  auth_user_id: string
  nome: string
  email: string
  role: 'super_admin' | 'colaborador' | 'psicologo'
  status_conta: 'pendente' | 'ativo' | 'bloqueado'
  permissoes_colaborador: Partial<PermissoesColaborador> | null
}

let cachedPool: Pool | null = null
let cachedConnectionString = ''

function getPool(databaseUrl: string): Pool {
  if (cachedPool && cachedConnectionString === databaseUrl) {
    return cachedPool
  }
  cachedConnectionString = databaseUrl
  cachedPool = new Pool({
    connectionString: databaseUrl,
    max: 5,
    idleTimeoutMillis: 15000,
    connectionTimeoutMillis: 10000,
  })
  return cachedPool
}

/**
 * Gera hash de senha 100% compatível com Better Auth / Neon Auth (@better-auth/utils).
 * Formato: "<saltHex32>:<keyHex128>" usando scrypt(N=16384, r=16, p=1, dkLen=64).
 */
function hashBetterAuthPassword(password: string): string {
  const salt = randomBytes(16).toString('hex')
  const key = scryptSync(password.normalize('NFKC'), salt, 64, {
    N: 16384,
    r: 16,
    p: 1,
    maxmem: 128 * 16384 * 16 * 2,
  })
  return `${salt}:${key.toString('hex')}`
}

function generateStrongTempPassword(): string {
  const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ'
  const lower = 'abcdefghijkmnopqrstuvwxyz'
  const digits = '23456789'
  const symbols = '@#$%&*!'
  const all = upper + lower + digits + symbols
  const pick = (chars: string) => chars[randomBytes(1)[0] % chars.length]
  const raw = [
    'G',
    'i',
    'm',
    pick(symbols),
    pick(upper),
    pick(lower),
    pick(digits),
    pick(upper),
    pick(lower),
    pick(digits),
    pick(symbols),
    pick(all),
    pick(all),
    pick(all),
  ]
  return raw.join('')
}

function sanitizePermissoes(raw: unknown): PermissoesColaborador {
  const obj = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {}
  return {
    pode_aprovar_psicologos: Boolean(obj.pode_aprovar_psicologos),
    pode_resetar_senhas: Boolean(obj.pode_resetar_senhas),
    pode_editar_perfil_suporte: Boolean(obj.pode_editar_perfil_suporte),
  }
}

function asTrimmed(value: unknown, maxLen = 200): string | null {
  if (typeof value !== 'string') return null
  const clean = value.trim()
  if (!clean) return null
  return clean.slice(0, maxLen)
}

function isSuperAdmin(actor: ActorRecord): boolean {
  return (
    actor.role === 'super_admin' &&
    actor.status_conta === 'ativo' &&
    actor.email.trim().toLowerCase() === SUPER_ADMIN_EMAIL
  )
}

function hasColabPermission(
  actor: ActorRecord,
  key: keyof PermissoesColaborador,
): boolean {
  if (isSuperAdmin(actor)) return true
  if (actor.role !== 'colaborador' || actor.status_conta !== 'ativo') return false
  return Boolean(actor.permissoes_colaborador?.[key])
}

async function resolveAuthenticatedActor(
  authHeader: string | string[] | undefined,
  neonDataApiUrl: string | undefined,
  pool: Pool,
): Promise<ActorRecord | null> {
  const rawHeader = Array.isArray(authHeader) ? authHeader[0] : authHeader
  if (!rawHeader || !rawHeader.startsWith('Bearer ')) return null
  const token = rawHeader.slice('Bearer '.length).trim()
  if (!token || token.split('.').length !== 3) return null

  const baseUrl = neonDataApiUrl?.trim().replace(/\/+$/, '')
  if (!baseUrl) return null

  // Verifica o JWT criptograficamente via Neon Data API + JWKS do Neon Auth
  let authUserId: string | null = null
  try {
    const response = await fetch(
      `${baseUrl}/psicologos?select=id,auth_user_id&limit=1`,
      {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: 'application/json',
        },
      },
    )
    if (!response.ok) return null
    const rows = (await response.json()) as { id?: string; auth_user_id?: string }[]
    if (!Array.isArray(rows) || rows.length === 0 || !rows[0]?.auth_user_id) {
      return null
    }
    authUserId = rows[0].auth_user_id
  } catch {
    return null
  }

  const { rows } = await pool.query<ActorRecord>(
    `SELECT id, auth_user_id, nome, email, role, status_conta, permissoes_colaborador
     FROM public.psicologos
     WHERE auth_user_id = $1
     LIMIT 1`,
    [authUserId],
  )
  return rows[0] ?? null
}

async function logAudit(
  client: Pool | PoolClient,
  actor: ActorRecord,
  acao: string,
  alvo: { id?: string | null; email?: string | null },
  detalhes: Record<string, unknown> = {},
) {
  await client.query(
    `INSERT INTO public.admin_audit_logs
       (actor_psicologo_id, actor_email, actor_role, acao, alvo_psicologo_id, alvo_email, detalhes)
     VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb)`,
    [
      actor.id,
      actor.email,
      actor.role,
      acao,
      alvo.id ?? null,
      alvo.email ?? null,
      JSON.stringify(detalhes),
    ],
  )
}

export interface AdminExecResult {
  status: number
  payload: Record<string, unknown>
}

export async function executarAdminAction(params: {
  body: unknown
  authHeader: string | string[] | undefined
  databaseUrl: string | undefined
  neonDataApiUrl: string | undefined
}): Promise<AdminExecResult> {
  const { body, authHeader, databaseUrl, neonDataApiUrl } = params

  if (!databaseUrl || !databaseUrl.trim()) {
    return {
      status: 503,
      payload: {
        error:
          'DATABASE_URL não configurada no servidor. Configure no .env local e nas variáveis de ambiente da Vercel.',
      },
    }
  }

  if (!body || typeof body !== 'object') {
    return { status: 400, payload: { error: 'Corpo JSON inválido.' } }
  }

  const pool = getPool(databaseUrl.trim())
  const actor = await resolveAuthenticatedActor(authHeader, neonDataApiUrl, pool)

  if (!actor) {
    return {
      status: 401,
      payload: { error: 'Sessão não autenticada. Faça login novamente.' },
    }
  }

  const actorIsSuperAdmin = isSuperAdmin(actor)
  const actorIsColab = actor.role === 'colaborador' && actor.status_conta === 'ativo'

  if (!actorIsSuperAdmin && !actorIsColab) {
    return {
      status: 403,
      payload: { error: 'Acesso restrito à administração do GimPsique.' },
    }
  }

  const reqData = body as Record<string, unknown>
  const acao = typeof reqData.acao === 'string' ? reqData.acao : ''

  try {
    // ------------------------------------------------------------------------
    // 1. LISTAR PAINEL (psicólogos, colaboradores [só super_admin] e auditoria)
    // ------------------------------------------------------------------------
    if (acao === 'listar_painel') {
      const { rows: psicologos } = await pool.query(
        `SELECT
           p.id,
           p.auth_user_id,
           p.nome,
           p.email,
           p.crp,
           p.abordagem,
           p.telefone,
           p.clinica_nome,
           p.cidade_uf,
           p.role,
           p.status_conta,
           p.permissoes_colaborador,
           p.aprovado_em,
           p.observacao_admin,
           p.created_at,
           (SELECT count(*)::int FROM public.pacientes pac WHERE pac.psicologo_id = p.id) AS total_pacientes,
           (SELECT count(*)::int FROM public.sessoes ses WHERE ses.psicologo_id = p.id) AS total_sessoes
         FROM public.psicologos p
         WHERE p.role = 'psicologo'
         ORDER BY
           CASE p.status_conta WHEN 'pendente' THEN 0 WHEN 'ativo' THEN 1 ELSE 2 END,
           p.created_at DESC`,
      )

      let colaboradores: unknown[] = []
      let auditLogs: unknown[] = []

      if (actorIsSuperAdmin) {
        const colabRes = await pool.query(
          `SELECT
             id, auth_user_id, nome, email, telefone, role, status_conta,
             permissoes_colaborador, aprovado_em, observacao_admin, created_at
           FROM public.psicologos
           WHERE role = 'colaborador'
           ORDER BY created_at DESC`,
        )
        colaboradores = colabRes.rows

        const logsRes = await pool.query(
          `SELECT id, actor_email, actor_role, acao, alvo_email, detalhes, created_at
           FROM public.admin_audit_logs
           ORDER BY created_at DESC
           LIMIT 50`,
        )
        auditLogs = logsRes.rows
      }

      return {
        status: 200,
        payload: {
          ok: true,
          actor: {
            id: actor.id,
            nome: actor.nome,
            email: actor.email,
            role: actor.role,
            is_super_admin: actorIsSuperAdmin,
            permissoes: actorIsSuperAdmin
              ? {
                  pode_aprovar_psicologos: true,
                  pode_resetar_senhas: true,
                  pode_editar_perfil_suporte: true,
                }
              : sanitizePermissoes(actor.permissoes_colaborador),
          },
          psicologos,
          colaboradores,
          auditLogs,
        },
      }
    }

    // ------------------------------------------------------------------------
    // 2. APROVAR / BLOQUEAR / REATIVAR PSICÓLOGO
    // ------------------------------------------------------------------------
    if (acao === 'alterar_status_psicologo') {
      if (!hasColabPermission(actor, 'pode_aprovar_psicologos')) {
        return {
          status: 403,
          payload: { error: 'Você não tem permissão para aprovar ou alterar status de psicólogos.' },
        }
      }

      const targetId = asTrimmed(reqData.targetId, 80)
      const novoStatus = asTrimmed(reqData.status_conta, 20)
      const motivo = asTrimmed(reqData.motivo, 300)

      if (!targetId || (novoStatus !== 'ativo' && novoStatus !== 'bloqueado' && novoStatus !== 'pendente')) {
        return { status: 400, payload: { error: 'Parâmetros inválidos para alteração de status.' } }
      }

      const { rows: targetRows } = await pool.query<ActorRecord>(
        `SELECT id, auth_user_id, nome, email, role, status_conta FROM public.psicologos WHERE id = $1`,
        [targetId],
      )
      const target = targetRows[0]
      if (!target) {
        return { status: 404, payload: { error: 'Psicólogo não encontrado.' } }
      }
      if (target.role !== 'psicologo' || target.email.toLowerCase() === SUPER_ADMIN_EMAIL) {
        return {
          status: 403,
          payload: { error: 'Esta ação é permitida apenas para contas de psicólogos.' },
        }
      }

      const client = await pool.connect()
      try {
        await client.query('BEGIN')
        await client.query(
          `UPDATE public.psicologos
           SET status_conta = $1,
               aprovado_por = CASE WHEN $1 = 'ativo' THEN $2 ELSE aprovado_por END,
               aprovado_em = CASE WHEN $1 = 'ativo' THEN now() ELSE aprovado_em END,
               observacao_admin = COALESCE($3, observacao_admin)
           WHERE id = $4`,
          [novoStatus, actor.id, motivo, target.id],
        )

        if (novoStatus === 'bloqueado') {
          await client.query(
            `UPDATE neon_auth."user" SET banned = true, "banReason" = $1, "updatedAt" = now() WHERE id = $2::uuid`,
            [motivo || 'Conta suspensa pelo administrador do GimPsique.', target.auth_user_id],
          )
          await client.query(`DELETE FROM neon_auth.session WHERE "userId" = $1::uuid`, [
            target.auth_user_id,
          ])
        } else {
          await client.query(
            `UPDATE neon_auth."user" SET banned = false, "banReason" = NULL, "updatedAt" = now() WHERE id = $1::uuid`,
            [target.auth_user_id],
          )
        }

        await logAudit(
          client,
          actor,
          novoStatus === 'ativo'
            ? 'aprovar_ou_reativar_psicologo'
            : novoStatus === 'bloqueado'
              ? 'bloquear_psicologo'
              : 'retornar_para_pendente',
          { id: target.id, email: target.email },
          { status_anterior: target.status_conta, status_novo: novoStatus, motivo },
        )

        await client.query('COMMIT')
        return { status: 200, payload: { ok: true, status_conta: novoStatus } }
      } catch (err) {
        await client.query('ROLLBACK')
        throw err
      } finally {
        client.release()
      }
    }

    // ------------------------------------------------------------------------
    // 3. RESETAR SENHA (gera senha forte ou define senha escolhida + encerra sessões)
    // ------------------------------------------------------------------------
    if (acao === 'resetar_senha') {
      if (!hasColabPermission(actor, 'pode_resetar_senhas')) {
        return {
          status: 403,
          payload: { error: 'Você não tem permissão para resetar senhas.' },
        }
      }

      const targetId = asTrimmed(reqData.targetId, 80)
      const customPassword = asTrimmed(reqData.novaSenha, 128)
      if (!targetId) {
        return { status: 400, payload: { error: 'Informe o usuário alvo.' } }
      }
      if (customPassword && customPassword.length < 9) {
        return {
          status: 400,
          payload: { error: 'A nova senha deve conter no mínimo 9 caracteres.' },
        }
      }

      const { rows: targetRows } = await pool.query<ActorRecord>(
        `SELECT id, auth_user_id, nome, email, role, status_conta FROM public.psicologos WHERE id = $1`,
        [targetId],
      )
      const target = targetRows[0]
      if (!target) {
        return { status: 404, payload: { error: 'Usuário não encontrado.' } }
      }
      if (target.role === 'super_admin' || target.email.toLowerCase() === SUPER_ADMIN_EMAIL) {
        return {
          status: 403,
          payload: { error: 'A senha do administrador principal não pode ser resetada por esta rota.' },
        }
      }
      if (!actorIsSuperAdmin && target.role !== 'psicologo') {
        return {
          status: 403,
          payload: { error: 'Colaboradores só podem resetar senhas de contas de psicólogos.' },
        }
      }

      const novaSenha = customPassword || generateStrongTempPassword()
      const hashedPassword = hashBetterAuthPassword(novaSenha)

      const client = await pool.connect()
      try {
        await client.query('BEGIN')
        const updated = await client.query(
          `UPDATE neon_auth.account
           SET password = $1, "updatedAt" = now()
           WHERE "userId" = $2::uuid AND "providerId" = 'credential'`,
          [hashedPassword, target.auth_user_id],
        )

        if (updated.rowCount === 0) {
          await client.query(
            `INSERT INTO neon_auth.account (id, "accountId", "providerId", "userId", password, "createdAt", "updatedAt")
             VALUES (gen_random_uuid(), $1, 'credential', $1::uuid, $2, now(), now())`,
            [target.auth_user_id, hashedPassword],
          )
        }

        // Encerra todas as sessões ativas para forçar novo login com a nova senha
        await client.query(`DELETE FROM neon_auth.session WHERE "userId" = $1::uuid`, [
          target.auth_user_id,
        ])

        await logAudit(
          client,
          actor,
          'resetar_senha',
          { id: target.id, email: target.email },
          { role_alvo: target.role, sessoes_revogadas: true },
        )
        await client.query('COMMIT')

        return {
          status: 200,
          payload: {
            ok: true,
            email: target.email,
            senhaTemporaria: novaSenha,
          },
        }
      } catch (err) {
        await client.query('ROLLBACK')
        throw err
      } finally {
        client.release()
      }
    }

    // ------------------------------------------------------------------------
    // 4. EDITAR PERFIL EM SUPORTE (ajudar psicólogo com CRP, nome, clínica, etc.)
    // ------------------------------------------------------------------------
    if (acao === 'editar_perfil_suporte') {
      if (!hasColabPermission(actor, 'pode_editar_perfil_suporte')) {
        return {
          status: 403,
          payload: { error: 'Você não tem permissão para editar dados de suporte.' },
        }
      }

      const targetId = asTrimmed(reqData.targetId, 80)
      if (!targetId) {
        return { status: 400, payload: { error: 'Informe o psicólogo alvo.' } }
      }

      const { rows: targetRows } = await pool.query<ActorRecord>(
        `SELECT id, auth_user_id, nome, email, role, status_conta FROM public.psicologos WHERE id = $1`,
        [targetId],
      )
      const target = targetRows[0]
      if (!target) {
        return { status: 404, payload: { error: 'Psicólogo não encontrado.' } }
      }
      if (target.role !== 'psicologo' || target.email.toLowerCase() === SUPER_ADMIN_EMAIL) {
        return {
          status: 403,
          payload: { error: 'A edição de suporte é permitida apenas para contas de psicólogos.' },
        }
      }

      const nome = asTrimmed(reqData.nome, 140) || target.nome
      const crp = asTrimmed(reqData.crp, 40)
      const abordagem = asTrimmed(reqData.abordagem, 120)
      const telefone = asTrimmed(reqData.telefone, 40)
      const clinicaNome = asTrimmed(reqData.clinica_nome, 140)
      const cidadeUf = asTrimmed(reqData.cidade_uf, 100)
      const observacaoAdmin = asTrimmed(reqData.observacao_admin, 500)

      const client = await pool.connect()
      try {
        await client.query('BEGIN')
        await client.query(
          `UPDATE public.psicologos
           SET nome = $1,
               crp = $2,
               abordagem = $3,
               telefone = $4,
               clinica_nome = $5,
               cidade_uf = $6,
               observacao_admin = $7
           WHERE id = $8`,
          [nome, crp, abordagem, telefone, clinicaNome, cidadeUf, observacaoAdmin, target.id],
        )
        await client.query(
          `UPDATE neon_auth."user" SET name = $1, "updatedAt" = now() WHERE id = $2::uuid`,
          [nome, target.auth_user_id],
        )
        await logAudit(
          client,
          actor,
          'editar_perfil_suporte',
          { id: target.id, email: target.email },
          { campos_atualizados: ['nome', 'crp', 'abordagem', 'telefone', 'clinica_nome', 'cidade_uf', 'observacao_admin'] },
        )
        await client.query('COMMIT')
        return { status: 200, payload: { ok: true } }
      } catch (err) {
        await client.query('ROLLBACK')
        throw err
      } finally {
        client.release()
      }
    }

    // ------------------------------------------------------------------------
    // 5. REMOVER PSICÓLOGO — EXCLUSIVO DO SUPER ADMIN (KEVIN)
    // ------------------------------------------------------------------------
    if (acao === 'remover_psicologo') {
      if (!actorIsSuperAdmin) {
        return {
          status: 403,
          payload: { error: 'Apenas o administrador principal (Kevin Gimenes) pode remover contas.' },
        }
      }

      const targetId = asTrimmed(reqData.targetId, 80)
      if (!targetId) {
        return { status: 400, payload: { error: 'Informe o psicólogo a remover.' } }
      }

      const { rows: targetRows } = await pool.query<ActorRecord>(
        `SELECT id, auth_user_id, nome, email, role, status_conta FROM public.psicologos WHERE id = $1`,
        [targetId],
      )
      const target = targetRows[0]
      if (!target) {
        return { status: 404, payload: { error: 'Psicólogo não encontrado.' } }
      }
      if (target.role !== 'psicologo' || target.email.toLowerCase() === SUPER_ADMIN_EMAIL) {
        return {
          status: 403,
          payload: { error: 'Esta conta não pode ser removida por esta ação.' },
        }
      }

      const client = await pool.connect()
      try {
        await client.query('BEGIN')
        await logAudit(
          client,
          actor,
          'remover_psicologo',
          { id: target.id, email: target.email },
          { nome: target.nome },
        )
        await client.query(`DELETE FROM public.psicologos WHERE id = $1`, [target.id])
        await client.query(`DELETE FROM neon_auth.session WHERE "userId" = $1::uuid`, [
          target.auth_user_id,
        ])
        await client.query(`DELETE FROM neon_auth.account WHERE "userId" = $1::uuid`, [
          target.auth_user_id,
        ])
        await client.query(`DELETE FROM neon_auth."user" WHERE id = $1::uuid`, [
          target.auth_user_id,
        ])
        await client.query('COMMIT')
        return { status: 200, payload: { ok: true } }
      } catch (err) {
        await client.query('ROLLBACK')
        throw err
      } finally {
        client.release()
      }
    }

    // ------------------------------------------------------------------------
    // 6. CRIAR COLABORADOR — EXCLUSIVO DO SUPER ADMIN (KEVIN)
    //    Colaboradores JAMAIS recebem role super_admin!
    // ------------------------------------------------------------------------
    if (acao === 'criar_colaborador') {
      if (!actorIsSuperAdmin) {
        return {
          status: 403,
          payload: { error: 'Apenas o administrador principal (Kevin Gimenes) pode cadastrar colaboradores.' },
        }
      }

      const nome = asTrimmed(reqData.nome, 140)
      const email = asTrimmed(reqData.email, 160)?.toLowerCase() ?? null
      const senha = asTrimmed(reqData.senha, 128) || generateStrongTempPassword()
      const permissoes = sanitizePermissoes(reqData.permissoes)
      const observacao = asTrimmed(reqData.observacao_admin, 400)

      if (!nome || !email || !email.includes('@')) {
        return { status: 400, payload: { error: 'Informe nome e um e-mail válido para o colaborador.' } }
      }
      if (email === SUPER_ADMIN_EMAIL) {
        return { status: 400, payload: { error: 'Este e-mail pertence ao administrador principal.' } }
      }
      if (senha.length < 9) {
        return { status: 400, payload: { error: 'A senha inicial deve ter no mínimo 9 caracteres.' } }
      }

      const hashedPassword = hashBetterAuthPassword(senha)
      const client = await pool.connect()
      try {
        await client.query('BEGIN')

        const dupCheck = await client.query(
          `SELECT id FROM neon_auth."user" WHERE lower(email) = $1 LIMIT 1`,
          [email],
        )
        if (dupCheck.rowCount && dupCheck.rowCount > 0) {
          await client.query('ROLLBACK')
          return {
            status: 409,
            payload: { error: 'Já existe uma conta cadastrada com este e-mail.' },
          }
        }

        const userInsert = await client.query<{ id: string }>(
          `INSERT INTO neon_auth."user" (id, name, email, "emailVerified", role, banned, "createdAt", "updatedAt")
           VALUES (gen_random_uuid(), $1, $2, true, 'user', false, now(), now())
           RETURNING id::text`,
          [nome, email],
        )
        const newUserId = userInsert.rows[0].id

        await client.query(
          `INSERT INTO neon_auth.account (id, "accountId", "providerId", "userId", password, "createdAt", "updatedAt")
           VALUES (gen_random_uuid(), $1, 'credential', $1::uuid, $2, now(), now())`,
          [newUserId, hashedPassword],
        )

        const psicInsert = await client.query<{ id: string }>(
          `INSERT INTO public.psicologos
             (auth_user_id, nome, email, role, status_conta, permissoes_colaborador, aprovado_por, aprovado_em, observacao_admin)
           VALUES ($1, $2, $3, 'colaborador', 'ativo', $4::jsonb, $5, now(), $6)
           RETURNING id`,
          [newUserId, nome, email, JSON.stringify(permissoes), actor.id, observacao],
        )

        await logAudit(
          client,
          actor,
          'criar_colaborador',
          { id: psicInsert.rows[0].id, email },
          { nome, permissoes },
        )
        await client.query('COMMIT')

        return {
          status: 201,
          payload: {
            ok: true,
            email,
            senhaInicial: senha,
          },
        }
      } catch (err) {
        await client.query('ROLLBACK')
        throw err
      } finally {
        client.release()
      }
    }

    // ------------------------------------------------------------------------
    // 7. ATUALIZAR COLABORADOR — EXCLUSIVO DO SUPER ADMIN (KEVIN)
    // ------------------------------------------------------------------------
    if (acao === 'atualizar_colaborador') {
      if (!actorIsSuperAdmin) {
        return {
          status: 403,
          payload: { error: 'Apenas o administrador principal pode gerenciar colaboradores.' },
        }
      }

      const targetId = asTrimmed(reqData.targetId, 80)
      if (!targetId) {
        return { status: 400, payload: { error: 'Informe o colaborador.' } }
      }

      const { rows: targetRows } = await pool.query<ActorRecord>(
        `SELECT id, auth_user_id, nome, email, role, status_conta, permissoes_colaborador
         FROM public.psicologos WHERE id = $1`,
        [targetId],
      )
      const target = targetRows[0]
      if (!target || target.role !== 'colaborador') {
        return { status: 404, payload: { error: 'Colaborador não encontrado.' } }
      }

      const novoStatus =
        reqData.status_conta === 'bloqueado' || reqData.status_conta === 'ativo'
          ? reqData.status_conta
          : target.status_conta
      const novasPermissoes = reqData.permissoes
        ? sanitizePermissoes(reqData.permissoes)
        : sanitizePermissoes(target.permissoes_colaborador)

      const client = await pool.connect()
      try {
        await client.query('BEGIN')
        await client.query(
          `UPDATE public.psicologos
           SET status_conta = $1, permissoes_colaborador = $2::jsonb
           WHERE id = $3 AND role = 'colaborador'`,
          [novoStatus, JSON.stringify(novasPermissoes), target.id],
        )

        if (novoStatus === 'bloqueado') {
          await client.query(
            `UPDATE neon_auth."user" SET banned = true, "banReason" = 'Acesso de colaborador suspenso pelo administrador principal.', "updatedAt" = now() WHERE id = $1::uuid`,
            [target.auth_user_id],
          )
          await client.query(`DELETE FROM neon_auth.session WHERE "userId" = $1::uuid`, [
            target.auth_user_id,
          ])
        } else {
          await client.query(
            `UPDATE neon_auth."user" SET banned = false, "banReason" = NULL, "updatedAt" = now() WHERE id = $1::uuid`,
            [target.auth_user_id],
          )
        }

        await logAudit(
          client,
          actor,
          'atualizar_colaborador',
          { id: target.id, email: target.email },
          { status_conta: novoStatus, permissoes: novasPermissoes },
        )
        await client.query('COMMIT')
        return { status: 200, payload: { ok: true } }
      } catch (err) {
        await client.query('ROLLBACK')
        throw err
      } finally {
        client.release()
      }
    }

    // ------------------------------------------------------------------------
    // 8. REMOVER COLABORADOR — EXCLUSIVO DO SUPER ADMIN (KEVIN)
    // ------------------------------------------------------------------------
    if (acao === 'remover_colaborador') {
      if (!actorIsSuperAdmin) {
        return {
          status: 403,
          payload: { error: 'Apenas o administrador principal pode remover colaboradores.' },
        }
      }

      const targetId = asTrimmed(reqData.targetId, 80)
      if (!targetId) {
        return { status: 400, payload: { error: 'Informe o colaborador a remover.' } }
      }

      const { rows: targetRows } = await pool.query<ActorRecord>(
        `SELECT id, auth_user_id, nome, email, role, status_conta FROM public.psicologos WHERE id = $1`,
        [targetId],
      )
      const target = targetRows[0]
      if (!target || target.role !== 'colaborador') {
        return { status: 404, payload: { error: 'Colaborador não encontrado.' } }
      }

      const client = await pool.connect()
      try {
        await client.query('BEGIN')
        await logAudit(
          client,
          actor,
          'remover_colaborador',
          { id: target.id, email: target.email },
          { nome: target.nome },
        )
        await client.query(`DELETE FROM public.psicologos WHERE id = $1 AND role = 'colaborador'`, [
          target.id,
        ])
        await client.query(`DELETE FROM neon_auth.session WHERE "userId" = $1::uuid`, [
          target.auth_user_id,
        ])
        await client.query(`DELETE FROM neon_auth.account WHERE "userId" = $1::uuid`, [
          target.auth_user_id,
        ])
        await client.query(`DELETE FROM neon_auth."user" WHERE id = $1::uuid`, [
          target.auth_user_id,
        ])
        await client.query('COMMIT')
        return { status: 200, payload: { ok: true } }
      } catch (err) {
        await client.query('ROLLBACK')
        throw err
      } finally {
        client.release()
      }
    }

    return { status: 400, payload: { error: `Ação administrativa inválida: ${acao}` } }
  } catch (err) {
    console.error('[GimPsique /api/admin] Erro interno:', err)
    return {
      status: 500,
      payload: { error: 'Erro interno ao processar a operação administrativa.' },
    }
  }
}

function sendJson(res: VercelLikeResponse, statusCode: number, payload: Record<string, unknown>) {
  res.setHeader('Cache-Control', 'no-store, max-age=0')
  res.setHeader('Pragma', 'no-cache')
  res.setHeader('X-Content-Type-Options', 'nosniff')
  if (typeof res.status === 'function' && typeof res.json === 'function') {
    const withStatus = res.status(statusCode)
    if (typeof withStatus.json === 'function') {
      withStatus.json(payload)
      return
    }
  }
  res.statusCode = statusCode
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  res.end(JSON.stringify(payload))
}

async function readJsonBody(req: VercelLikeRequest): Promise<unknown> {
  if (req.body !== undefined) {
    if (typeof req.body === 'string') {
      if (Buffer.byteLength(req.body, 'utf8') > MAX_BODY_BYTES) {
        throw new Error('PAYLOAD_TOO_LARGE')
      }
      return JSON.parse(req.body) as unknown
    }
    return req.body
  }

  const chunks: Buffer[] = []
  let totalBytes = 0
  for await (const chunk of req) {
    const buf = typeof chunk === 'string' ? Buffer.from(chunk) : (chunk as Buffer)
    totalBytes += buf.length
    if (totalBytes > MAX_BODY_BYTES) {
      throw new Error('PAYLOAD_TOO_LARGE')
    }
    chunks.push(buf)
  }
  const raw = Buffer.concat(chunks).toString('utf8').trim()
  if (!raw) return null
  return JSON.parse(raw) as unknown
}

export default async function handler(req: VercelLikeRequest, res: VercelLikeResponse) {
  if (req.method === 'OPTIONS') {
    res.statusCode = 204
    res.end()
    return
  }

  if (req.method !== 'POST') {
    sendJson(res, 405, { error: 'Método não permitido. Use POST.' })
    return
  }

  let body: unknown
  try {
    body = await readJsonBody(req)
  } catch (err) {
    if (err instanceof Error && err.message === 'PAYLOAD_TOO_LARGE') {
      sendJson(res, 413, { error: 'Payload excede o limite permitido.' })
      return
    }
    sendJson(res, 400, { error: 'JSON inválido no corpo da requisição.' })
    return
  }

  const result = await executarAdminAction({
    body,
    authHeader: req.headers.authorization,
    databaseUrl: process.env.DATABASE_URL,
    neonDataApiUrl: process.env.VITE_NEON_DATA_API_URL,
  })
  sendJson(res, result.status, result.payload)
}
