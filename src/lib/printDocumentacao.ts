import {
  DOC_ASSUNTOS_SISTEMA,
  DOC_CIBERSEGURANCA,
  DOC_DATE,
  DOC_HISTORICO,
  DOC_VERSION,
  type DocAssunto,
  type DocHistoricoItem,
} from '@/data/documentacaoSistema'

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

function renderTopicHtml(assunto: DocAssunto, isAdmin = false): string {
  const stepsHtml = assunto.comoFunciona
    .map((s) => `<li>${escapeHtml(s)}</li>`)
    .join('')
  const neverHtml = assunto.nuncaPodeAcontecer
    .map((s) => `<li>${escapeHtml(s)}</li>`)
    .join('')
  const pendingHtml =
    isAdmin && assunto.pendenciasOuLimites && assunto.pendenciasOuLimites.length > 0
      ? `
        <div class="block warn">
          <h3>Pendências conhecidas e o que ainda não existe</h3>
          <ul>${assunto.pendenciasOuLimites.map((p) => `<li>${escapeHtml(p)}</li>`).join('')}</ul>
        </div>
      `
      : ''

  return `
    <section class="topic" id="topic-${escapeHtml(assunto.id)}">
      <div class="topic-head">
        <span class="topic-num">${escapeHtml(assunto.numero)}</span>
        <div>
          <span class="topic-cat">${escapeHtml(assunto.categoria)}</span>
          <h2>${escapeHtml(assunto.titulo)}</h2>
        </div>
      </div>
      <p class="topic-summary">${escapeHtml(assunto.resumo)}</p>

      <div class="block">
        <h3>O que é</h3>
        <p>${escapeHtml(assunto.oQueE)}</p>
      </div>

      <div class="block">
        <h3>Como funciona (passo a passo)</h3>
        <ol>${stepsHtml}</ol>
      </div>

      <div class="block soft">
        <h3>${isAdmin ? 'A lógica por trás' : 'Por que funciona assim'}</h3>
        <p>${escapeHtml(assunto.logicaPorTras)}</p>
      </div>

      <div class="block danger">
        <h3>${isAdmin ? 'O que nunca pode acontecer' : 'Regras importantes'}</h3>
        <ul>${neverHtml}</ul>
      </div>

      ${pendingHtml}
    </section>
  `
}

function openDocPdfWindow(params: {
  windowTitle: string
  coverTitle: string
  coverSubtitle: string
  coverTag: string
  bodyHtml: string
  isAdmin?: boolean
}) {
  const win = window.open('', '_blank', 'width=900,height=1000')
  if (!win) {
    window.alert('Permita pop-ups no navegador para abrir e salvar o PDF da documentação.')
    return
  }

  const origin = window.location.origin
  const markUrl = `${origin}/brand/logo-mark.png`
  const wordmarkUrl = `${origin}/brand/logo-wordmark.png`
  const generatedAt = new Intl.DateTimeFormat('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date())

  const html = `<!doctype html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8" />
  <title>${escapeHtml(params.windowTitle)}</title>
  <style>
    @page { size: A4; margin: 18mm 16mm; }
    * { box-sizing: border-box; }
    body {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif;
      color: #0f172a;
      margin: 0;
      padding: 0;
      line-height: 1.55;
      font-size: 10.5pt;
      background: #f8fafc;
    }
    .toolbar {
      position: sticky;
      top: 0;
      background: #0f172a;
      color: #ffffff;
      padding: 10px 18px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      z-index: 10;
    }
    .toolbar span { font-size: 12px; opacity: 0.9; }
    .toolbar button {
      background: #1d4ed8;
      color: #fff;
      border: 0;
      border-radius: 8px;
      padding: 8px 14px;
      font-weight: 600;
      cursor: pointer;
    }
    .page {
      max-width: 210mm;
      margin: 0 auto;
      background: #fff;
      padding: 16mm 14mm;
    }
    .cover {
      min-height: 230mm;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      border: 1px solid #e2e8f0;
      border-top: 8px solid #1d4ed8;
      border-radius: 14px;
      padding: 28mm 20mm 18mm;
      page-break-after: always;
      background: #ffffff;
    }
    .logo-lockup {
      display: inline-flex;
      align-items: center;
      gap: 14px;
    }
    .logo-mark { height: 56px; width: auto; object-fit: contain; }
    .logo-text { display: flex; flex-direction: column; align-items: flex-start; gap: 3px; }
    .logo-wordmark { height: 30px; width: auto; object-fit: contain; }
    .logo-slogan {
      font-size: 10px;
      font-weight: 700;
      letter-spacing: 0.12em;
      color: #334155;
      text-transform: uppercase;
    }
    .cover-tag {
      display: inline-block;
      background: #eff6ff;
      color: #1d4ed8;
      border: 1px solid #bfdbfe;
      font-size: 10px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.08em;
      padding: 4px 10px;
      border-radius: 999px;
      margin-bottom: 14px;
    }
    .cover h1 {
      font-size: 28pt;
      line-height: 1.15;
      margin: 0 0 12px;
      color: #0f172a;
      letter-spacing: -0.02em;
    }
    .cover-sub {
      font-size: 12.5pt;
      color: #475569;
      margin: 0;
      max-width: 140mm;
    }
    .cover-meta {
      border-top: 1px solid #e2e8f0;
      padding-top: 14px;
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 10px;
      font-size: 9.5pt;
      color: #475569;
    }
    .cover-meta strong { display: block; color: #0f172a; font-size: 10pt; margin-bottom: 2px; }
    .cover-note {
      margin-top: 10px;
      font-size: 8.5pt;
      color: #64748b;
    }
    .toc {
      page-break-after: always;
      padding: 8mm 0;
    }
    .toc h2 {
      font-size: 16pt;
      margin: 0 0 12px;
      padding-bottom: 6px;
      border-bottom: 2px solid #1d4ed8;
    }
    .toc-item {
      display: flex;
      justify-content: space-between;
      padding: 6px 0;
      border-bottom: 1px dotted #cbd5e1;
      font-size: 10pt;
    }
    .topic {
      page-break-inside: avoid;
      margin-bottom: 18px;
      padding-bottom: 14px;
      border-bottom: 1px solid #e2e8f0;
    }
    .topic + .topic { page-break-before: auto; }
    .topic-head {
      display: flex;
      align-items: flex-start;
      gap: 12px;
      margin-bottom: 8px;
    }
    .topic-num {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      min-width: 36px;
      height: 36px;
      border-radius: 8px;
      background: #1d4ed8;
      color: #fff;
      font-weight: 700;
      font-size: 11px;
      flex-shrink: 0;
      margin-top: 2px;
    }
    .topic-cat {
      display: block;
      font-size: 8.5pt;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.06em;
      color: #1d4ed8;
    }
    .topic h2 { margin: 2px 0 0; font-size: 15pt; line-height: 1.25; color: #0f172a; }
    .topic-summary { margin: 0 0 10px; color: #475569; font-size: 10pt; }
    .block {
      background: #ffffff;
      border: 1px solid #e2e8f0;
      border-radius: 8px;
      padding: 9px 12px;
      margin-top: 8px;
    }
    .block.soft { background: #f8fafc; }
    .block.danger { background: #fff1f2; border-color: #fecdd3; }
    .block.warn { background: #fffbeb; border-color: #fde68a; }
    .block h3 {
      margin: 0 0 4px;
      font-size: 9pt;
      text-transform: uppercase;
      letter-spacing: 0.05em;
      color: #1e293b;
    }
    .block.danger h3 { color: #9f1239; }
    .block.warn h3 { color: #92400e; }
    .block p { margin: 0; font-size: 9.8pt; }
    .block ul, .block ol { margin: 4px 0 0; padding-left: 18px; font-size: 9.6pt; }
    .block li { margin-bottom: 3px; }
    .doc-footer {
      margin-top: 20px;
      padding-top: 10px;
      border-top: 1px solid #e2e8f0;
      font-size: 8.5pt;
      color: #64748b;
      text-align: center;
    }
    @media print {
      body { background: #fff; }
      .toolbar { display: none !important; }
      .page { padding: 0; max-width: none; }
      .cover { border-radius: 0; min-height: 245mm; }
    }
  </style>
</head>
<body>
  <div class="toolbar">
    <span>${escapeHtml(params.windowTitle)}: clique em <strong>Salvar / Imprimir PDF</strong> e escolha "Salvar como PDF".</span>
    <button onclick="window.print()">Salvar / Imprimir PDF</button>
  </div>
  <div class="page">
    <div class="cover">
      <div class="logo-lockup">
        <img src="${markUrl}" alt="" class="logo-mark" />
        <div class="logo-text">
          <img src="${wordmarkUrl}" alt="GimPsique" class="logo-wordmark" />
          <span class="logo-slogan">SISTEMA PARA PSICÓLOGOS</span>
        </div>
      </div>

      <div>
        <span class="cover-tag">${escapeHtml(params.coverTag)}</span>
        <h1>${escapeHtml(params.coverTitle)}</h1>
        <p class="cover-sub">${escapeHtml(params.coverSubtitle)}</p>
      </div>

      <div>
        <div class="cover-meta">
          <div><strong>Versão</strong>${escapeHtml(DOC_VERSION)}</div>
          <div><strong>Data da revisão</strong>${escapeHtml(DOC_DATE)}</div>
          <div><strong>Gerado em</strong>${escapeHtml(generatedAt)}</div>
        </div>
        <p class="cover-note">
          ${
            params.isAdmin
              ? 'Documento interno restrito ao administrador principal do GimPsique. Não contém senhas, chaves, tokens, códigos de recuperação, dados de pacientes nem dados de psicólogos.'
              : 'Guia de uso do GimPsique para o dia a dia do consultório. Não contém senhas nem dados de pacientes.'
          }
        </p>
      </div>
    </div>

    ${params.bodyHtml}

    <footer class="doc-footer">
      GimPsique · SISTEMA PARA PSICÓLOGOS • ${params.isAdmin ? 'Documentação interna' : 'Guia de uso'} v${escapeHtml(DOC_VERSION)} (${escapeHtml(DOC_DATE)})
    </footer>
  </div>
</body>
</html>`

  win.document.open()
  win.document.write(html)
  win.document.close()
}

export function exportarPdfAssunto(assunto: DocAssunto, isAdmin = false) {
  openDocPdfWindow({
    windowTitle: `GimPsique: ${assunto.numero} ${assunto.titulo} (v${DOC_VERSION})`,
    coverTag: isAdmin
      ? `Documentação do Sistema • Parte ${assunto.numero}`
      : `Guia de Uso • Parte ${assunto.numero}`,
    coverTitle: assunto.titulo,
    coverSubtitle: assunto.resumo,
    bodyHtml: renderTopicHtml(assunto, isAdmin),
    isAdmin,
  })
}

export function exportarPdfCiberseguranca() {
  openDocPdfWindow({
    windowTitle: `GimPsique: Documentação de Cibersegurança (v${DOC_VERSION})`,
    coverTag: 'Documento Separado • Cibersegurança',
    coverTitle: DOC_CIBERSEGURANCA.titulo,
    coverSubtitle: DOC_CIBERSEGURANCA.resumo,
    bodyHtml: renderTopicHtml(DOC_CIBERSEGURANCA, true),
    isAdmin: true,
  })
}

export function exportarPdfCompleto(options?: {
  assuntos?: DocAssunto[]
  historico?: DocHistoricoItem[]
  isAdmin?: boolean
}) {
  const isAdmin = Boolean(options?.isAdmin)
  const assuntos = options?.assuntos ?? DOC_ASSUNTOS_SISTEMA
  const historico = options?.historico ?? DOC_HISTORICO

  const tocRows = assuntos
    .map(
      (a) =>
        `<div class="toc-item"><span><strong>${escapeHtml(a.numero)}.</strong> ${escapeHtml(a.titulo)}</span><span>${escapeHtml(a.categoria)}</span></div>`,
    )
    .join('')
  const histRows = historico
    .map(
      (h) =>
        `<li><strong>v${escapeHtml(h.versao)} (${escapeHtml(h.data)}), ${escapeHtml(h.titulo)}:</strong> ${escapeHtml(h.resumo)}</li>`,
    )
    .join('')

  const bodyHtml = `
    <div class="toc">
      <h2>Sumário</h2>
      ${tocRows}
      <h2 style="margin-top: 22px;">${isAdmin ? 'Histórico de versões' : 'Últimas novidades'}</h2>
      <ul style="font-size: 9.5pt; line-height: 1.5; padding-left: 18px;">${histRows}</ul>
      ${
        isAdmin
          ? `<p style="font-size: 9pt; color: #64748b; margin-top: 14px;">
        A documentação de Cibersegurança possui PDF separado próprio, disponível em Configurações → Documentação do sistema.
      </p>`
          : ''
      }
    </div>
    ${assuntos.map((a) => renderTopicHtml(a, isAdmin)).join('')}
  `

  openDocPdfWindow({
    windowTitle: isAdmin
      ? `GimPsique: Documentação Completa do Sistema (v${DOC_VERSION})`
      : `GimPsique: Guia de Uso do Sistema (v${DOC_VERSION})`,
    coverTag: isAdmin ? 'Documentação Completa • Interno' : 'Guia de Uso • GimPsique',
    coverTitle: isAdmin ? 'Documentação Completa do Sistema' : 'Guia de Uso do GimPsique',
    coverSubtitle: isAdmin
      ? 'Explicação simples e honesta de cada área do GimPsique, passo a passo, lógica de negócio, regras de segurança e operação.'
      : 'Explicação em português simples de cada recurso do GimPsique para organizar seu consultório no dia a dia.',
    bodyHtml,
    isAdmin,
  })
}
