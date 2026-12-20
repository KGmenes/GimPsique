/**
 * Backup criptografado completo (AES-256-GCM + gzip) e restauração do banco GimPsique (schema public).
 * - Nunca grava senha em texto aberto (as credenciais ficam no schema gerenciado neon_auth).
 * - Nunca envia dados de pacientes por e-mail nem grava backup em repositório Git.
 * - Formato binário: [4 bytes magic "GPB1"][12 bytes IV][16 bytes authTag][ciphertext gzip+JSON]
 *
 * Uso CLI:
 *   node scripts/backup-criptografado.mjs gerar --out caminho.json.gz.enc
 *   node scripts/backup-criptografado.mjs restaurar --in caminho.json.gz.enc --target-url <postgres_url_destino>
 *
 * Variáveis de ambiente obrigatórias:
 *   DATABASE_URL (para gerar)
 *   BACKUP_ENCRYPTION_KEY (base64 de 32 bytes — guardada fora do código, em segredo na Vercel)
 */

import crypto from 'node:crypto'
import fs from 'node:fs'
import zlib from 'node:zlib'
import pg from 'pg'

const { Pool } = pg
const MAGIC = Buffer.from('GPB1', 'ascii')
const IV_BYTES = 12
const TAG_BYTES = 16

function parseKey(keyBase64) {
  if (!keyBase64 || typeof keyBase64 !== 'string') {
    throw new Error('Variável BACKUP_ENCRYPTION_KEY não configurada.')
  }
  const key = Buffer.from(keyBase64.trim(), 'base64')
  if (key.length !== 32) {
    throw new Error('BACKUP_ENCRYPTION_KEY precisa representar exatamente 32 bytes em base64.')
  }
  return key
}

export function encryptBuffer(plainBuf, keyBase64) {
  const key = parseKey(keyBase64)
  const compressed = zlib.gzipSync(plainBuf, { level: 6 })
  const iv = crypto.randomBytes(IV_BYTES)
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv)
  const ciphertext = Buffer.concat([cipher.update(compressed), cipher.final()])
  const authTag = cipher.getAuthTag()
  const payload = Buffer.concat([MAGIC, iv, authTag, ciphertext])
  const sha256 = crypto.createHash('sha256').update(payload).digest('hex')
  return { payload, sha256, bytes: payload.length }
}

export function decryptBuffer(encryptedBuf, keyBase64) {
  const key = parseKey(keyBase64)
  if (encryptedBuf.length < MAGIC.length + IV_BYTES + TAG_BYTES + 1) {
    throw new Error('Arquivo de backup inválido ou truncado.')
  }
  const magic = encryptedBuf.subarray(0, 4)
  if (!magic.equals(MAGIC)) {
    throw new Error('Cabeçalho de backup inválido (esperado GPB1).')
  }
  const iv = encryptedBuf.subarray(4, 4 + IV_BYTES)
  const authTag = encryptedBuf.subarray(4 + IV_BYTES, 4 + IV_BYTES + TAG_BYTES)
  const ciphertext = encryptedBuf.subarray(4 + IV_BYTES + TAG_BYTES)
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv)
  decipher.setAuthTag(authTag)
  const compressed = Buffer.concat([decipher.update(ciphertext), decipher.final()])
  return zlib.gunzipSync(compressed)
}

export async function gerarSnapshotPublic(databaseUrl) {
  const pool = new Pool({ connectionString: databaseUrl, max: 3 })
  try {
    const tablesRes = await pool.query(
      `SELECT tablename
       FROM pg_tables
       WHERE schemaname = 'public'
       ORDER BY tablename ASC`,
    )
    const tables = tablesRes.rows.map((r) => r.tablename)
    const dados = {}
    const ddl = {}
    let totalRegistros = 0

    for (const table of tables) {
      const safeIdent = `"${table.replace(/"/g, '""')}"`
      const colsRes = await pool.query(
        `SELECT column_name, data_type, udt_name
         FROM information_schema.columns
         WHERE table_schema = 'public' AND table_name = $1
         ORDER BY ordinal_position ASC`,
        [table],
      )
      ddl[table] = colsRes.rows
      const rowsRes = await pool.query(`SELECT * FROM public.${safeIdent}`)
      dados[table] = rowsRes.rows
      totalRegistros += rowsRes.rows.length
    }

    return {
      versao: 1,
      criadoEm: new Date().toISOString(),
      schema: 'public',
      tabelas: tables,
      colunas: ddl,
      totalRegistros,
      dados,
    }
  } finally {
    await pool.end()
  }
}

export async function restaurarSnapshotPublic(snapshot, targetDatabaseUrl) {
  const pool = new Pool({ connectionString: targetDatabaseUrl, max: 2 })
  const client = await pool.connect()
  try {
    await client.query('BEGIN')

    // Verifica quais tabelas existem no destino
    const existingRes = await client.query(
      `SELECT tablename FROM pg_tables WHERE schemaname = 'public'`,
    )
    const existingSet = new Set(existingRes.rows.map((r) => r.tablename))
    const tablesToRestore = snapshot.tabelas.filter((t) => existingSet.has(t))
    const missingTables = snapshot.tabelas.filter((t) => !existingSet.has(t))

    // Descobre dependências reais de chave estrangeira (funciona sem permissão de superusuário no Neon!)
    const fkRes = await client.query(`
      SELECT
        cl.relname AS child_table,
        ref_cl.relname AS parent_table
      FROM pg_constraint con
      JOIN pg_class cl ON cl.oid = con.conrelid
      JOIN pg_namespace ns ON ns.oid = cl.relnamespace
      JOIN pg_class ref_cl ON ref_cl.oid = con.confrelid
      JOIN pg_namespace ref_ns ON ref_ns.oid = ref_cl.relnamespace
      WHERE con.contype = 'f'
        AND ns.nspname = 'public'
        AND ref_ns.nspname = 'public'
        AND cl.relname <> ref_cl.relname
    `)
    const deps = new Map(tablesToRestore.map((t) => [t, new Set()]))
    for (const row of fkRes.rows) {
      if (deps.has(row.child_table) && deps.has(row.parent_table)) {
        deps.get(row.child_table).add(row.parent_table)
      }
    }

    // Ordenação topológica: pais antes de filhos
    const ordered = []
    const visited = new Set()
    const visiting = new Set()
    function visit(t) {
      if (visited.has(t) || visiting.has(t)) return
      visiting.add(t)
      for (const p of deps.get(t) ?? []) visit(p)
      visiting.delete(t)
      visited.add(t)
      ordered.push(t)
    }
    for (const t of tablesToRestore) visit(t)

    // Trunca tudo de uma vez (respeitando FKs) e desativa triggers de usuário durante a carga
    // (evita que triggers como criação automática de evento de signup dupliquem linhas do backup)
    if (ordered.length > 0) {
      const truncateList = ordered.map((t) => `public."${t.replace(/"/g, '""')}"`).join(', ')
      await client.query(`TRUNCATE TABLE ${truncateList} RESTART IDENTITY CASCADE`)
      for (const t of ordered) {
        await client.query(`ALTER TABLE public."${t.replace(/"/g, '""')}" DISABLE TRIGGER USER`)
      }
    }

    const resumo = missingTables.map((t) => ({
      table: t,
      restaurados: 0,
      esperada: (snapshot.dados[t] ?? []).length,
      aviso: 'tabela_ausente',
    }))

    for (const table of ordered) {
      const safeIdent = `"${table.replace(/"/g, '""')}"`
      const rows = snapshot.dados[table] ?? []
      if (rows.length === 0) {
        resumo.push({ table, restaurados: 0, esperada: 0 })
        continue
      }

      const colMeta = new Map((snapshot.colunas?.[table] ?? []).map((c) => [c.column_name, c]))
      const cols = Object.keys(rows[0])
      const colList = cols.map((c) => `"${c.replace(/"/g, '""')}"`).join(', ')
      let inserted = 0

      // Insere em lotes de 50 linhas para rapidez e segurança
      const batchSize = 50
      for (let i = 0; i < rows.length; i += batchSize) {
        const chunk = rows.slice(i, i + batchSize)
        const values = []
        const tuples = []
        let idx = 1
        for (const row of chunk) {
          const placeholders = []
          for (const col of cols) {
            const raw = row[col]
            const meta = colMeta.get(col)
            if (
              raw !== null &&
              raw !== undefined &&
              meta &&
              (meta.data_type === 'jsonb' || meta.data_type === 'json')
            ) {
              values.push(typeof raw === 'string' ? raw : JSON.stringify(raw))
              placeholders.push(`$${idx}::${meta.data_type}`)
            } else {
              values.push(raw)
              placeholders.push(`$${idx}`)
            }
            idx++
          }
          tuples.push(`(${placeholders.join(', ')})`)
        }
        const res = await client.query(
          `INSERT INTO public.${safeIdent} (${colList}) VALUES ${tuples.join(', ')}`,
          values,
        )
        inserted += res.rowCount ?? 0
      }
      resumo.push({ table, restaurados: inserted, esperada: rows.length })
    }

    // Reativa todos os triggers de usuário antes de confirmar a transação
    for (const t of ordered) {
      await client.query(`ALTER TABLE public."${t.replace(/"/g, '""')}" ENABLE TRIGGER USER`)
    }

    await client.query('COMMIT')
    return resumo
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {})
    throw err
  } finally {
    client.release()
    await pool.end()
  }
}

// Execução direta via CLI
const isMain = import.meta.url === `file:///${process.argv[1]?.replace(/\\/g, '/')}`
if (isMain) {
  const mode = process.argv[2]
  const argMap = {}
  for (let i = 3; i < process.argv.length; i += 2) {
    const k = process.argv[i]?.replace(/^--/, '')
    if (k && process.argv[i + 1]) argMap[k] = process.argv[i + 1]
  }

  if (mode === 'gerar') {
    const outFile = argMap.out
    if (!outFile) throw new Error('Informe --out caminho.json.gz.enc')
    const snapshot = await gerarSnapshotPublic(process.env.DATABASE_URL)
    const { payload, sha256, bytes } = encryptBuffer(
      Buffer.from(JSON.stringify(snapshot), 'utf8'),
      process.env.BACKUP_ENCRYPTION_KEY,
    )
    fs.writeFileSync(outFile, payload)
    console.log(
      JSON.stringify({
        ok: true,
        arquivo: outFile,
        tabelas: snapshot.tabelas.length,
        totalRegistros: snapshot.totalRegistros,
        bytes,
        sha256,
      }),
    )
  } else if (mode === 'restaurar') {
    const inFile = argMap.in
    const targetUrl = argMap['target-url']
    if (!inFile || !targetUrl) {
      throw new Error('Informe --in caminho.json.gz.enc --target-url <postgres_url_destino>')
    }
    if (targetUrl === process.env.DATABASE_URL) {
      throw new Error('Por segurança, recusando restaurar por cima do banco de produção direto via script.')
    }
    const enc = fs.readFileSync(inFile)
    const plain = decryptBuffer(enc, process.env.BACKUP_ENCRYPTION_KEY)
    const snapshot = JSON.parse(plain.toString('utf8'))
    const resumo = await restaurarSnapshotPublic(snapshot, targetUrl)
    console.log(JSON.stringify({ ok: true, tabelas: resumo.length, resumo }))
  } else {
    throw new Error('Uso: node scripts/backup-criptografado.mjs <gerar|restaurar> ...')
  }
}
