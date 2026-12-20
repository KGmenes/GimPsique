/**
 * Vigia de quedas do GimPsique (roda fora da Vercel, no GitHub Actions).
 * - Checa o site e o endpoint público de saúde (zero dados pessoais, zero segredos).
 * - Quando /api/backup-email?health=1 está acessível, o próprio backend gerencia o estado
 *   em public.sistema_monitor_status com trava anti-spam (só avisa ao cair, ao voltar ou a cada 6h).
 * - Se o site/Vercel inteiro cair ou não responder, este script dispara alerta direto para o Kevin
 *   via Resend (se RESEND_API_KEY estiver configurada nos Secrets do GitHub) e sai com código != 0
 *   para o GitHub também notificar por e-mail de forma independente.
 */

const SITE_URL = process.env.MONITOR_SITE_URL || 'https://www.gimpsique.com.br'
const HEALTH_URL = `${SITE_URL.replace(/\/+$/, '')}/api/backup-email?health=1`
const ALERT_TO = process.env.ALERT_EMAIL_TO || 'gimeneskevin@gmail.com'
const RESEND_KEY = process.env.RESEND_API_KEY || ''
const EMAIL_FROM = process.env.ALERT_EMAIL_FROM || 'GimPsique Vigia <backup@gimpsique.com.br>'

async function sendAlertEmail(subject, html) {
  if (!RESEND_KEY) {
    console.log('[Vigia] RESEND_API_KEY ausente neste runner; alerta será feito pela falha do job do GitHub.')
    return
  }
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${RESEND_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from: EMAIL_FROM,
      to: [ALERT_TO],
      subject,
      html,
    }),
  })
  console.log('[Vigia] Resend alerta HTTP:', res.status)
}

function nowBrt() {
  return new Intl.DateTimeFormat('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date())
}

async function checkWithTimeout(url, timeoutMs = 15000) {
  const ctrl = new AbortController()
  const t = setTimeout(() => ctrl.abort(), timeoutMs)
  try {
    return await fetch(url, {
      signal: ctrl.signal,
      redirect: 'follow',
      headers: { 'User-Agent': 'GimPsique-Vigia/1.0' },
    })
  } finally {
    clearTimeout(t)
  }
}

let siteOk = false
let siteDetail = ''
try {
  const r = await checkWithTimeout(SITE_URL)
  const html = await r.text()
  siteOk = r.ok && /GimPsique/i.test(html)
  siteDetail = siteOk ? `HTTP ${r.status}` : `HTTP ${r.status} ou conteúdo inesperado`
} catch (err) {
  siteDetail = err instanceof Error ? err.message : String(err)
}

let healthOk = false
let healthData = null
let healthDetail = ''
try {
  const r = await checkWithTimeout(HEALTH_URL)
  const txt = await r.text()
  healthData = JSON.parse(txt)
  healthOk = Boolean(r.ok && healthData?.ok)
  healthDetail = healthOk ? 'Todos os serviços responderam ok' : `Algum serviço falhou (HTTP ${r.status})`
} catch (err) {
  healthDetail = err instanceof Error ? err.message : String(err)
}

console.log(
  JSON.stringify({
    checkedAt: nowBrt(),
    siteOk,
    siteDetail,
    healthOk,
    services: healthData?.services ?? null,
    healthDetail,
  }),
)

if (!siteOk || !healthData) {
  const what = !siteOk ? 'Site (www.gimpsique.com.br)' : 'API de saúde / Banco de dados'
  const errDesc = !siteOk ? siteDetail : healthDetail
  await sendAlertEmail(
    `[ALERTA GimPsique] Queda detectada: ${what}`,
    `<div style="font-family:Arial,sans-serif;line-height:1.5;color:#0f172a">
      <h2 style="color:#be123c">Vigia GimPsique — Atenção</h2>
      <p><strong>O que caiu:</strong> ${what}</p>
      <p><strong>Quando foi detectado:</strong> ${nowBrt()} (horário de Brasília)</p>
      <p><strong>Detalhe técnico curto:</strong> ${errDesc}</p>
      <p><strong>O que fazer primeiro:</strong></p>
      <ol>
        <li>Abra o painel da Vercel (projeto <em>gim-psique</em>) e confira o status de produção.</li>
        <li>Se o site estiver no ar e só o banco falhar, abra o painel do Neon (região São Paulo).</li>
        <li>Siga o guia completo em <code>docs/operacao/plano-b-quedas.md</code>.</li>
      </ol>
    </div>`,
  )
  process.exit(1)
}

if (!healthOk) {
  // O próprio /api/backup-email?health=1 já cuida de enviar e-mail com trava anti-spam de 6h.
  // Não saímos com erro aqui apenas se o alerta já foi registrado pelo servidor, para evitar e-mail duplicado a cada 30 min.
  console.log('[Vigia] Serviço degradado reportado pelo servidor (anti-spam gerenciado no banco).')
}
