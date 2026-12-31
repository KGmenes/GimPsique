import {
  formatChavePixTipoLabel,
  getAccentPalette,
  normalizeLogoFormato,
  sanitizeSafeImageUrl,
} from '@/lib/personalizacao'
import { getReciboMotivoSessao, getSessionReceivedAmount } from '@/lib/sessionBilling'
import { formatCurrency, formatShortDatePtBr, formatTimePtBr } from '@/lib/utils'
import type {
  AtividadeTerapeuticaConteudo,
  PlanoTerapeuticoConteudo,
} from '@/types/assistente'
import type { Paciente, Psicologo, ReciboEmitido, Sessao } from '@/types/database'

export function confirmPrivacyDocumentExport(privacyMode?: boolean): boolean {
  if (!privacyMode) return true
  return window.confirm(
    'Modo Privacidade ligado: o documento sairá com nome, CPF e valor reais. Continuar?',
  )
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

const formaPagamentoLabels: Record<string, string> = {
  pix: 'PIX',
  cartao_credito: 'Cartão de Crédito',
  cartao_debito: 'Cartão de Débito',
  dinheiro: 'Dinheiro',
  transferencia: 'Transferência Bancária',
  convenio: 'Convênio',
  boleto: 'Boleto',
}

function openPrintDocument(title: string, bodyHtml: string, psicologo: Psicologo | null) {
  const win = window.open('', '_blank', 'width=860,height=980')
  if (!win) {
    window.alert('Permita pop-ups no navegador para visualizar e imprimir o documento em PDF.')
    return
  }

  const palette = getAccentPalette(psicologo?.cor_principal)
  const logoFormato = normalizeLogoFormato(psicologo?.logo_formato)
  const safeLogoUrl = sanitizeSafeImageUrl(psicologo?.logo_url)
  const safeAssinaturaUrl = sanitizeSafeImageUrl(psicologo?.assinatura_url)
  const hasCustomLogo = Boolean(safeLogoUrl)
  const rawClinicName = psicologo?.clinica_nome?.trim() || ''
  const rawProfName = psicologo?.nome?.trim() || ''
  const hasDistinctClinicName =
    Boolean(rawClinicName) &&
    rawClinicName.toLowerCase() !== rawProfName.toLowerCase()

  const clinicTitle = escapeHtml(rawClinicName || rawProfName || 'GimPsique')
  const profName = escapeHtml(rawProfName || 'Profissional responsável')
  const profTitleLine = psicologo?.crp?.trim()
    ? `Psicologia Clínica • CRP ${escapeHtml(psicologo.crp.trim())}`
    : 'Psicologia Clínica'
  const abordagemText = psicologo?.abordagem ? ` • ${escapeHtml(psicologo.abordagem)}` : ''
  const cidadeUf = escapeHtml(psicologo?.cidade_uf || 'Brasil')
  const telefone = psicologo?.telefone ? ` • ${escapeHtml(psicologo.telefone)}` : ''
  const bioAssinatura = psicologo?.bio_assinatura
    ? `<p class="signature-bio">${escapeHtml(psicologo.bio_assinatura)}</p>`
    : ''
  const signatureImgHtml = safeAssinaturaUrl
    ? `<img src="${escapeHtml(safeAssinaturaUrl)}" alt="Assinatura" class="sig-image" />`
    : ''

  const origin = window.location.origin
  const logoIconUrl = safeLogoUrl
    ? escapeHtml(safeLogoUrl)
    : `${origin}/brand/logo-mark.png`
  const logoWordmarkUrl = `${origin}/brand/logo-wordmark.png`
  const logoRadius = logoFormato === 'redondo' ? '999px' : '12px'
  const logoObjectFit = hasCustomLogo ? 'cover' : 'contain'

  const headerMetaParts: string[] = []
  if (hasDistinctClinicName && rawProfName) {
    headerMetaParts.push(profName)
  }
  headerMetaParts.push(profTitleLine)
  const headerMetaHtml = `${headerMetaParts.join(' • ')}${abordagemText}${telefone}`

  const headerBrandHtml = hasCustomLogo
    ? `
      <div class="brand">
        <div class="brand-mark"><img src="${logoIconUrl}" alt="${clinicTitle}" /></div>
        <div>
          <p class="clinic-name">${clinicTitle}</p>
          <p class="prof-meta">${headerMetaHtml}</p>
        </div>
      </div>`
    : `
      <div class="brand-stack">
        <div class="gp-lockup">
          <img src="${logoIconUrl}" alt="" class="gp-mark" />
          <div class="gp-wordwrap">
            <img src="${logoWordmarkUrl}" alt="GimPsique" class="gp-wordmark" />
            <span class="gp-slogan">SISTEMA PARA PSICÓLOGOS</span>
          </div>
        </div>
        <div class="gp-prof-block">
          <p class="clinic-name">${clinicTitle}</p>
          <p class="prof-meta">${headerMetaHtml}</p>
        </div>
      </div>`

  const todayFormatted = new Intl.DateTimeFormat('pt-BR', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(new Date())

  const html = `<!doctype html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8" />
  <title>${escapeHtml(title)} | GimPsique</title>
  <style>
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 36px;
      font-family: 'Segoe UI', Inter, Arial, sans-serif;
      color: #0f172a;
      background: #f8fafc;
    }
    .sheet {
      max-width: 760px;
      margin: 0 auto;
      background: #ffffff;
      border: 1px solid ${palette.softRing};
      border-radius: 16px;
      overflow: hidden;
      box-shadow: 0 12px 32px rgba(15, 23, 42, 0.08);
    }
    .top-bar {
      height: 8px;
      background: linear-gradient(90deg, ${palette.primaryDark}, ${palette.primary}, ${palette.primaryLight});
    }
    .header {
      padding: 28px 36px 20px;
      border-bottom: 1px solid #e2e8f0;
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 16px;
    }
    .brand {
      display: flex;
      align-items: center;
      gap: 12px;
    }
    .brand-stack {
      display: flex;
      flex-direction: column;
      gap: 10px;
    }
    .gp-lockup {
      display: inline-flex;
      align-items: center;
      gap: 10px;
    }
    .gp-mark {
      height: 36px;
      width: auto;
      object-fit: contain;
      display: block;
    }
    .gp-wordwrap {
      display: flex;
      flex-direction: column;
      align-items: flex-start;
    }
    .gp-wordmark {
      height: 20px;
      width: auto;
      object-fit: contain;
      display: block;
    }
    .gp-slogan {
      margin-top: 3px;
      font-size: 9px;
      font-weight: 700;
      letter-spacing: 0.09em;
      color: #1e3a5f;
      text-transform: uppercase;
      line-height: 1;
    }
    .gp-prof-block {
      padding-top: 2px;
    }
    .brand-mark {
      width: 48px;
      height: 48px;
      border-radius: ${logoRadius};
      overflow: hidden;
      flex-shrink: 0;
      border: 1px solid #e2e8f0;
      background: #ffffff;
    }
    .brand-mark img {
      width: 100%;
      height: 100%;
      object-fit: ${logoObjectFit};
      display: block;
    }
    .clinic-name {
      font-size: 16px;
      font-weight: 700;
      color: ${palette.primaryDark};
      margin: 0;
    }
    .prof-meta {
      font-size: 12px;
      color: #475569;
      margin: 4px 0 0;
    }
    .doc-tag {
      background: ${palette.softBg};
      color: ${palette.primary};
      border: 1px solid ${palette.softBorder};
      font-size: 11px;
      font-weight: 600;
      padding: 5px 12px;
      border-radius: 999px;
      white-space: nowrap;
    }
    .content {
      padding: 32px 36px;
      line-height: 1.75;
      font-size: 14px;
    }
    h1 {
      margin: 0 0 22px;
      font-size: 20px;
      color: #0f172a;
      text-align: center;
      letter-spacing: -0.01em;
    }
    .box {
      background: #f8fafc;
      border: 1px solid #e2e8f0;
      border-radius: 12px;
      padding: 18px 20px;
      margin: 20px 0;
    }
    .grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 12px 24px;
    }
    .label {
      font-size: 11px;
      text-transform: uppercase;
      letter-spacing: 0.05em;
      color: #64748b;
      margin: 0 0 2px;
    }
    .value {
      font-size: 14px;
      font-weight: 600;
      color: #0f172a;
      margin: 0;
    }
    .amount {
      font-size: 24px;
      font-weight: 800;
      color: ${palette.primary};
      margin: 4px 0 0;
    }
    h2 {
      font-size: 14px;
      font-weight: 700;
      color: ${palette.primaryDark};
      margin: 22px 0 8px;
      padding-bottom: 5px;
      border-bottom: 1px solid ${palette.softRing};
      text-transform: uppercase;
      letter-spacing: 0.04em;
    }
    h3 {
      font-size: 14px;
      font-weight: 700;
      color: #0f172a;
      margin: 0 0 6px;
    }
    ul, ol {
      margin: 6px 0 0;
      padding-left: 20px;
    }
    li {
      margin-bottom: 5px;
    }
    .phase-card {
      background: #ffffff;
      border: 1px solid ${palette.softRing};
      border-left: 4px solid ${palette.primary};
      border-radius: 10px;
      padding: 14px 16px;
      margin: 12px 0;
      page-break-inside: avoid;
    }
    .meta-pill {
      display: inline-block;
      background: ${palette.softBg};
      color: ${palette.primary};
      border: 1px solid ${palette.softBorder};
      border-radius: 999px;
      font-size: 11px;
      font-weight: 600;
      padding: 3px 10px;
      margin-bottom: 10px;
    }
    .reflection-box {
      border: 1px dashed ${palette.softBorder};
      background: ${palette.softBg};
      border-radius: 10px;
      padding: 12px 14px;
      margin: 10px 0;
      min-height: 62px;
      page-break-inside: avoid;
    }
    .signature-block {
      margin-top: 48px;
      text-align: center;
    }
    .date-line {
      font-size: 13px;
      color: #475569;
      margin-bottom: 24px;
    }
    .sig-image {
      display: block;
      max-height: 76px;
      max-width: 240px;
      object-fit: contain;
      margin: 0 auto 6px;
    }
    .sig-line {
      width: 280px;
      margin: 0 auto 8px;
      border-top: 1px solid #94a3b8;
    }
    .sig-name {
      font-weight: 700;
      font-size: 14px;
      color: #0f172a;
      margin: 0;
    }
    .sig-crp {
      font-size: 12px;
      color: #475569;
      margin: 2px 0 0;
    }
    .signature-bio {
      font-size: 11px;
      color: #64748b;
      margin: 6px auto 0;
      max-width: 420px;
    }
    .footer-note {
      padding: 16px 36px;
      background: #f8fafc;
      border-top: 1px solid #e2e8f0;
      font-size: 11px;
      color: #64748b;
      display: flex;
      justify-content: space-between;
      align-items: center;
    }
    .actions {
      max-width: 760px;
      margin: 0 auto 16px;
      display: flex;
      justify-content: flex-end;
      gap: 10px;
    }
    .btn {
      background: ${palette.primary};
      color: #fff;
      border: none;
      border-radius: 10px;
      padding: 10px 18px;
      font-size: 13px;
      font-weight: 600;
      cursor: pointer;
    }
    .btn:hover { background: ${palette.primaryHover}; }
    @media print {
      body { padding: 0; background: #fff; }
      .actions { display: none; }
      .sheet { box-shadow: none; border: none; border-radius: 0; max-width: none; }
    }
  </style>
</head>
<body>
  <div class="actions">
    <button class="btn" onclick="window.print()">Imprimir / Salvar em PDF</button>
  </div>
  <div class="sheet">
    <div class="top-bar"></div>
    <div class="header">
      ${headerBrandHtml}
      <span class="doc-tag">${escapeHtml(title)}</span>
    </div>
    <div class="content">
      ${bodyHtml}
      <div class="signature-block">
        <p class="date-line">${cidadeUf}, ${todayFormatted}.</p>
        ${signatureImgHtml}
        <div class="sig-line"></div>
        <p class="sig-name">${profName}</p>
        <p class="sig-crp">${profTitleLine}</p>
        ${bioAssinatura}
      </div>
    </div>
    <div class="footer-note">
      <span>Gerado pelo GimPsique, Sistema para Psicólogos</span>
      <span>Sigilo profissional (Resolução CFP)</span>
    </div>
  </div>
</body>
</html>`

  win.document.open()
  win.document.write(html)
  win.document.close()
}

export function printDeclaracaoComparecimento(params: {
  psicologo: Psicologo | null
  paciente: Paciente
  sessao?: Pick<Sessao, 'status' | 'data_hora'> | null
  dataSessaoIso?: string
  horarioInicio?: string
  horarioFim?: string
  finalidade?: string
  privacyMode?: boolean
}): boolean {
  const { psicologo, paciente, sessao, dataSessaoIso, horarioInicio, horarioFim, finalidade, privacyMode } =
    params

  if (sessao) {
    if (sessao.status === 'cancelada') {
      window.alert('Não é possível emitir declaração para uma sessão cancelada.')
      return false
    }
    if (sessao.status === 'falta' || sessao.status === 'falta_justificada') {
      window.alert('Não é possível emitir declaração para uma sessão com falta.')
      return false
    }
    const sessMs = new Date(sessao.data_hora).getTime()
    if (Number.isFinite(sessMs) && sessMs > Date.now()) {
      window.alert('Não é possível emitir declaração para uma sessão que ainda não aconteceu.')
      return false
    }
    if (sessao.status !== 'realizada') {
      window.alert(
        'A Declaração de Comparecimento só pode ser emitida para sessões já realizadas.',
      )
      return false
    }
  } else if (dataSessaoIso) {
    const dtMs = new Date(dataSessaoIso).getTime()
    if (Number.isFinite(dtMs) && dtMs > Date.now()) {
      window.alert('Não é possível emitir declaração para uma sessão que ainda não aconteceu.')
      return false
    }
  }

  if (!confirmPrivacyDocumentExport(privacyMode)) return false
  const dataLabel = dataSessaoIso
    ? formatShortDatePtBr(dataSessaoIso)
    : formatShortDatePtBr(new Date().toISOString())

  const periodo =
    horarioInicio && horarioFim
      ? `no período das <strong>${escapeHtml(horarioInicio)}</strong> às <strong>${escapeHtml(horarioFim)}</strong>`
      : horarioInicio
        ? `às <strong>${escapeHtml(horarioInicio)}</strong>`
        : 'em sessão psicológica agendada'

  const cpfFragment = paciente.cpf ? `, CPF nº <strong>${escapeHtml(paciente.cpf)}</strong>` : ''
  const finalidadeText = finalidade?.trim()
    ? `<p>Esta declaração é emitida a pedido para fins de ${escapeHtml(finalidade.trim())}.</p>`
    : '<p>Esta declaração é emitida a pedido para fins de comprovação de comparecimento.</p>'

  const body = `
    <h1>DECLARAÇÃO DE COMPARECIMENTO</h1>
    <p>
      Declaro, para os devidos fins, que <strong>${escapeHtml(paciente.nome)}</strong>${cpfFragment}
      compareceu a atendimento psicológico sob meus cuidados profissionais no dia
      <strong>${escapeHtml(dataLabel)}</strong>, ${periodo}.
    </p>
    ${finalidadeText}
  `

  openPrintDocument('Declaração de Comparecimento', body, psicologo)
  return true
}

export function printReciboSessao(params: {
  psicologo: Psicologo | null
  paciente: Paciente
  sessao: Sessao
  reciboRegistro?: ReciboEmitido | null
  reciboAnteriorNumero?: string | null
  privacyMode?: boolean
}) {
  const { psicologo, paciente, sessao, reciboRegistro, reciboAnteriorNumero, privacyMode } = params
  if (!confirmPrivacyDocumentExport(privacyMode)) return

  const valorTotal = Number(sessao.valor ?? paciente.valor_sessao ?? psicologo?.valor_sessao_padrao ?? 0)
  const valorRecebido = reciboRegistro
    ? Number(reciboRegistro.valor)
    : getSessionReceivedAmount(sessao) || valorTotal
  const isParcial = sessao.status_pagamento === 'parcial' && valorRecebido < valorTotal
  const saldoRestante = Math.max(0, Math.round((valorTotal - valorRecebido) * 100) / 100)

  const dataSessao = formatShortDatePtBr(sessao.data_hora)
  const horaSessao = formatTimePtBr(sessao.data_hora)
  const dataPag = sessao.data_pagamento ? formatShortDatePtBr(sessao.data_pagamento) : dataSessao
  const forma = sessao.forma_pagamento
    ? (formaPagamentoLabels[sessao.forma_pagamento] ?? sessao.forma_pagamento)
    : 'Não informada'
  const modalidadeLabel = sessao.modalidade === 'online' ? 'Online' : 'Presencial'

  const motivo = getReciboMotivoSessao(sessao)
  let descricaoFato: string
  if (motivo === 'falta_cobrada') {
    descricaoFato = `cobrança de falta referente à sessão de psicoterapia agendada para <strong>${escapeHtml(
      dataSessao,
    )}</strong> às <strong>${escapeHtml(horaSessao)}</strong> (${sessao.duracao_minutos} minutos, modalidade ${modalidadeLabel})`
  } else if (motivo === 'pagamento_antecipado') {
    descricaoFato = `pagamento antecipado referente à sessão de psicoterapia agendada para <strong>${escapeHtml(
      dataSessao,
    )}</strong> às <strong>${escapeHtml(horaSessao)}</strong> (${sessao.duracao_minutos} minutos, modalidade ${modalidadeLabel})`
  } else if (motivo === 'cancelamento_mantido') {
    descricaoFato = `honorários mantidos referentes à sessão agendada para <strong>${escapeHtml(
      dataSessao,
    )}</strong> às <strong>${escapeHtml(horaSessao)}</strong> (sessão posteriormente cancelada com receita mantida conforme acordo)`
  } else {
    descricaoFato = `sessão de psicoterapia realizada em <strong>${escapeHtml(
      dataSessao,
    )}</strong> às <strong>${escapeHtml(horaSessao)}</strong> (${sessao.duracao_minutos} minutos, modalidade ${modalidadeLabel})`
  }

  const numeroRecibo =
    reciboRegistro?.numero_recibo ||
    `REC-${new Date().getFullYear()}-${sessao.id.replace(/-/g, '').slice(0, 6).toUpperCase()}`
  const emitidoEmLabel = reciboRegistro?.emitido_em
    ? `${formatShortDatePtBr(reciboRegistro.emitido_em)} às ${formatTimePtBr(reciboRegistro.emitido_em)}`
    : `${formatShortDatePtBr(new Date().toISOString())} às ${formatTimePtBr(new Date().toISOString())}`

  const retificacaoBanner = reciboRegistro?.eh_retificacao
    ? `<div class="box" style="background:#fffbeb;border-color:#fcd34d;color:#92400e;">
        <p class="label" style="color:#b45309;">Documento Retificativo • Versão v${reciboRegistro.versao}</p>
        <p style="margin:4px 0 0;font-size:13px;">
          Este recibo é uma <strong>retificação</strong>${
            reciboAnteriorNumero
              ? ` do recibo anterior <strong>${escapeHtml(reciboAnteriorNumero)}</strong>`
              : ' de recibo anteriormente emitido para esta sessão'
          }, preservando o histórico de emissões.
        </p>
      </div>`
    : ''

  const parcialNote = isParcial
    ? `<p style="font-size:13px;color:#92400e;"><strong>Pagamento parcial:</strong> recebido ${escapeHtml(
        formatCurrency(valorRecebido),
      )} de ${escapeHtml(formatCurrency(valorTotal))} (saldo em aberto: ${escapeHtml(
        formatCurrency(saldoRestante),
      )}).</p>`
    : ''

  const body = `
    <h1>${reciboRegistro?.eh_retificacao ? 'RECIBO RETIFICATIVO DE SERVIÇOS PSICOLÓGICOS' : 'RECIBO DE PRESTAÇÃO DE SERVIÇOS PSICOLÓGICOS'}</h1>
    ${retificacaoBanner}
    <div class="box">
      <div class="grid">
        <div>
          <p class="label">Valor Recebido</p>
          <p class="amount">${escapeHtml(formatCurrency(valorRecebido))}</p>
        </div>
        <div style="text-align:right;">
          <p class="label">Número do Recibo</p>
          <p class="value">${escapeHtml(numeroRecibo)}</p>
          <p style="margin:4px 0 0;font-size:11px;color:#64748b;">Emitido em ${escapeHtml(emitidoEmLabel)}</p>
        </div>
      </div>
    </div>
    <p>
      Recebi de <strong>${escapeHtml(paciente.nome)}</strong>${
        paciente.cpf ? `, CPF <strong>${escapeHtml(paciente.cpf)}</strong>` : ''
      }, a importância de <strong>${escapeHtml(formatCurrency(valorRecebido))}</strong>, referente a
      ${descricaoFato}.
    </p>
    ${parcialNote}
    <div class="box">
      <div class="grid">
        <div>
          <p class="label">Paciente</p>
          <p class="value">${escapeHtml(paciente.nome)}</p>
        </div>
        <div>
          <p class="label">CPF do Paciente</p>
          <p class="value">${escapeHtml(paciente.cpf || 'Não informado')}</p>
        </div>
        <div>
          <p class="label">Forma de Pagamento</p>
          <p class="value">${escapeHtml(forma)}</p>
        </div>
        <div>
          <p class="label">Data do Pagamento</p>
          <p class="value">${escapeHtml(dataPag)}</p>
        </div>
      </div>
    </div>
    ${
      psicologo?.chave_pix?.trim()
        ? `<div class="box" style="margin-top:12px;">
            <p class="label">Chave Pix do(a) Profissional (${escapeHtml(
              formatChavePixTipoLabel(psicologo.chave_pix_tipo),
            )})</p>
            <p class="value" style="font-family:ui-monospace,SFMono-Regular,Menlo,monospace;">${escapeHtml(
              psicologo.chave_pix.trim(),
            )}</p>
          </div>`
        : ''
    }
  `

  openPrintDocument(
    reciboRegistro?.eh_retificacao ? `Recibo Retificativo ${numeroRecibo}` : `Recibo ${numeroRecibo}`,
    body,
    psicologo,
  )
}

function renderListHtml(items: string[], ordered = false): string {
  const clean = items.map((i) => i.trim()).filter(Boolean)
  if (clean.length === 0) return '<p style="color:#64748b;margin:0;">Não informado.</p>'
  const tag = ordered ? 'ol' : 'ul'
  return `<${tag}>${clean.map((item) => `<li>${escapeHtml(item)}</li>`).join('')}</${tag}>`
}

export function printPlanoTerapeutico(params: {
  psicologo: Psicologo | null
  paciente: Paciente
  plano: PlanoTerapeuticoConteudo
  privacyMode?: boolean
}) {
  const { psicologo, paciente, plano, privacyMode } = params
  if (!confirmPrivacyDocumentExport(privacyMode)) return

  const fasesHtml = plano.fases
    .map(
      (fase) => `
      <div class="phase-card">
        <h3>${escapeHtml(fase.fase || 'Etapa do Processo')}</h3>
        ${fase.foco ? `<p style="margin:0 0 8px;color:#334155;"><strong>Foco clínico:</strong> ${escapeHtml(fase.foco)}</p>` : ''}
        ${renderListHtml(fase.intervencoes)}
      </div>
    `,
    )
    .join('')

  const atividadesHtml = plano.atividades_entre_sessoes
    .map(
      (ativ) => `
      <div class="phase-card">
        <h3>${escapeHtml(ativ.titulo || 'Atividade Prática')}</h3>
        ${ativ.objetivo ? `<p style="margin:0 0 6px;color:#1d4ed8;font-size:13px;"><strong>Objetivo:</strong> ${escapeHtml(ativ.objetivo)}</p>` : ''}
        <p style="margin:0;white-space:pre-wrap;">${escapeHtml(ativ.instrucoes)}</p>
      </div>
    `,
    )
    .join('')

  const body = `
    <h1>${escapeHtml(plano.titulo || 'PLANO TERAPÊUTICO')}</h1>
    <div class="box">
      <div class="grid">
        <div>
          <p class="label">Paciente</p>
          <p class="value">${escapeHtml(paciente.nome)}</p>
        </div>
        <div>
          <p class="label">Abordagem Terapêutica</p>
          <p class="value">${escapeHtml(plano.abordagem_utilizada || psicologo?.abordagem || 'Psicologia Clínica')}</p>
        </div>
      </div>
    </div>

    ${plano.resumo_clinico ? `<h2>Resumo Clínico</h2><p style="white-space:pre-wrap;">${escapeHtml(plano.resumo_clinico)}</p>` : ''}

    <h2>Objetivos Terapêuticos</h2>
    <div class="box">
      <p class="label">Curto Prazo</p>
      ${renderListHtml(plano.objetivos.curto_prazo)}
      <p class="label" style="margin-top:14px;">Médio Prazo</p>
      ${renderListHtml(plano.objetivos.medio_prazo)}
      <p class="label" style="margin-top:14px;">Longo Prazo</p>
      ${renderListHtml(plano.objetivos.longo_prazo)}
    </div>

    ${plano.fases.length > 0 ? `<h2>Fases e Intervenções</h2>${fasesHtml}` : ''}

    ${plano.atividades_entre_sessoes.length > 0 ? `<h2>Atividades Entre Sessões</h2>${atividadesHtml}` : ''}

    ${
      plano.indicadores_progresso.length > 0
        ? `<h2>Indicadores de Progresso</h2><div class="box">${renderListHtml(plano.indicadores_progresso)}</div>`
        : ''
    }
  `

  openPrintDocument('Plano Terapêutico', body, psicologo)
}

export function printAtividadeTerapeutica(params: {
  psicologo: Psicologo | null
  paciente: Paciente
  atividade: AtividadeTerapeuticaConteudo
  privacyMode?: boolean
}) {
  const { psicologo, paciente, atividade, privacyMode } = params
  if (!confirmPrivacyDocumentExport(privacyMode)) return

  const reflexoesHtml = atividade.perguntas_reflexao
    .filter((q) => q.trim())
    .map(
      (pergunta, idx) => `
      <div class="reflection-box">
        <p style="margin:0 0 24px;font-weight:600;color:#1e3a8a;">${idx + 1}. ${escapeHtml(pergunta)}</p>
      </div>
    `,
    )
    .join('')

  const body = `
    <h1>${escapeHtml(atividade.titulo || 'ATIVIDADE TERAPÊUTICA')}</h1>
    <div class="box">
      <div class="grid">
        <div>
          <p class="label">Paciente</p>
          <p class="value">${escapeHtml(paciente.nome)}</p>
        </div>
        <div>
          <p class="label">Frequência Sugerida</p>
          <p class="value">${escapeHtml(atividade.frequencia_sugerida || 'Conforme combinado em sessão')}</p>
        </div>
      </div>
    </div>

    ${
      atividade.objetivo_clinico
        ? `<h2>Objetivo da Atividade</h2><p style="white-space:pre-wrap;">${escapeHtml(atividade.objetivo_clinico)}</p>`
        : ''
    }

    ${
      atividade.orientacoes_paciente
        ? `<h2>Orientações para Você</h2><div class="box"><p style="margin:0;white-space:pre-wrap;">${escapeHtml(atividade.orientacoes_paciente)}</p></div>`
        : ''
    }

    ${
      atividade.passos.length > 0
        ? `<h2>Passo a Passo</h2><div class="phase-card">${renderListHtml(atividade.passos, true)}</div>`
        : ''
    }

    ${reflexoesHtml ? `<h2>Espaço para Reflexão</h2>${reflexoesHtml}` : ''}
  `

  openPrintDocument('Atividade para o Paciente', body, psicologo)
}

export function printDocumentoClinicoTexto(params: {
  psicologo: Psicologo | null
  paciente: Paciente
  tipoLabel: string
  titulo: string
  texto: string
  privacyMode?: boolean
}) {
  const { psicologo, paciente, tipoLabel, titulo, texto, privacyMode } = params
  if (!confirmPrivacyDocumentExport(privacyMode)) return

  const body = `
    <h1>${escapeHtml(titulo || tipoLabel)}</h1>
    <div class="box">
      <div class="grid">
        <div>
          <p class="label">Paciente</p>
          <p class="value">${escapeHtml(paciente.nome)}</p>
        </div>
        <div>
          <p class="label">Categoria</p>
          <p class="value">${escapeHtml(tipoLabel)}</p>
        </div>
      </div>
    </div>
    <div style="white-space:pre-wrap;margin-top:16px;">${escapeHtml(texto)}</div>
  `

  openPrintDocument(tipoLabel, body, psicologo)
}

export function printReciboAssinaturaGimPsique(params: {
  emissorNome: string
  emissorEmail: string
  emissorCidadeUf?: string | null
  clienteNome: string
  clienteEmail: string
  clienteCrp?: string | null
  clienteClinica?: string | null
  planoNome?: string | null
  competencia: string
  descricao: string
  valor: number
  dataVencimento: string
  dataPagamento?: string | null
  formaPagamento?: string | null
  numeroRecibo?: string | null
  observacoes?: string | null
}) {
  const win = window.open('', '_blank', 'width=860,height=980')
  if (!win) {
    window.alert('Permita pop-ups no navegador para visualizar e imprimir o recibo em PDF.')
    return
  }

  const [ano, mes] = params.competencia.split('-')
  const competenciaLabel = mes && ano ? `${mes}/${ano}` : params.competencia
  const formaLabel = params.formaPagamento
    ? (formaPagamentoLabels[params.formaPagamento] ?? params.formaPagamento)
    : 'Não informada'
  const dataPagLabel = params.dataPagamento
    ? formatShortDatePtBr(params.dataPagamento)
    : formatShortDatePtBr(new Date().toISOString())
  const dataVencLabel = formatShortDatePtBr(params.dataVencimento)
  const reciboNum = params.numeroRecibo || `GIMP-${competenciaLabel.replace('/', '')}`
  const cidadeUf = escapeHtml(params.emissorCidadeUf || 'Brasil')
  const logoIconUrl = `${window.location.origin}/brand/logo-icon.png`

  const todayFormatted = new Intl.DateTimeFormat('pt-BR', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(new Date())

  const html = `<!doctype html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8" />
  <title>Recibo ${escapeHtml(reciboNum)} | GimPsique</title>
  <style>
    * { box-sizing: border-box; }
    body { margin: 0; padding: 36px; font-family: 'Segoe UI', Inter, Arial, sans-serif; color: #0f172a; background: #f8fafc; }
    .actions { max-width: 760px; margin: 0 auto 16px; display: flex; justify-content: flex-end; gap: 10px; }
    .btn { background: #1d4ed8; color: #fff; border: none; border-radius: 10px; padding: 10px 18px; font-size: 13px; font-weight: 600; cursor: pointer; }
    .btn:hover { background: #1e40af; }
    .sheet { max-width: 760px; margin: 0 auto; background: #fff; border: 1px solid #dbeafe; border-radius: 16px; overflow: hidden; box-shadow: 0 12px 32px rgba(30, 58, 138, 0.08); }
    .top-bar { height: 8px; background: linear-gradient(90deg, #1e3a8a, #1d4ed8, #2563eb); }
    .header { padding: 26px 36px 20px; border-bottom: 1px solid #e2e8f0; display: flex; justify-content: space-between; align-items: flex-start; gap: 16px; }
    .brand { display: flex; align-items: center; gap: 12px; }
    .brand-mark { width: 46px; height: 46px; border-radius: 12px; overflow: hidden; flex-shrink: 0; }
    .brand-mark img { width: 100%; height: 100%; object-fit: contain; display: block; }
    .clinic-name { font-size: 17px; font-weight: 800; color: #1e3a8a; margin: 0; }
    .prof-meta { font-size: 12px; color: #475569; margin: 4px 0 0; }
    .doc-tag { background: #eff6ff; color: #1d4ed8; border: 1px solid #bfdbfe; font-size: 11px; font-weight: 700; padding: 6px 12px; border-radius: 999px; white-space: nowrap; }
    .content { padding: 30px 36px; line-height: 1.7; font-size: 14px; }
    h1 { margin: 0 0 20px; font-size: 20px; color: #0f172a; text-align: center; }
    .amount-box { background: #eff6ff; border: 1px solid #bfdbfe; border-radius: 14px; padding: 18px 22px; margin: 0 0 22px; display: flex; justify-content: space-between; align-items: center; }
    .amount { font-size: 26px; font-weight: 800; color: #1d4ed8; margin: 2px 0 0; }
    .paid-pill { background: #dcfce7; color: #166534; border: 1px solid #86efac; font-size: 12px; font-weight: 700; padding: 5px 12px; border-radius: 999px; }
    .box { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 12px; padding: 18px 20px; margin: 18px 0; }
    .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 14px 24px; }
    .label { font-size: 11px; text-transform: uppercase; letter-spacing: 0.05em; color: #64748b; margin: 0 0 2px; }
    .value { font-size: 14px; font-weight: 600; color: #0f172a; margin: 0; }
    .signature-block { margin-top: 48px; text-align: center; }
    .date-line { font-size: 13px; color: #475569; margin-bottom: 40px; }
    .sig-line { width: 280px; margin: 0 auto 8px; border-top: 1px solid #94a3b8; }
    .sig-name { font-weight: 700; font-size: 14px; color: #0f172a; margin: 0; }
    .sig-sub { font-size: 12px; color: #475569; margin: 2px 0 0; }
    .footer-note { padding: 14px 36px; background: #f8fafc; border-top: 1px solid #e2e8f0; font-size: 11px; color: #64748b; display: flex; justify-content: space-between; }
    @media print { body { padding: 0; background: #fff; } .actions { display: none; } .sheet { box-shadow: none; border: none; border-radius: 0; max-width: none; } }
  </style>
</head>
<body>
  <div class="actions">
    <button class="btn" onclick="window.print()">Imprimir / Salvar em PDF</button>
  </div>
  <div class="sheet">
    <div class="top-bar"></div>
    <div class="header">
      <div class="brand">
        <div class="brand-mark"><img src="${logoIconUrl}" alt="GimPsique" /></div>
        <div>
          <p class="clinic-name">GimPsique: Plataforma de Gestão Clínica</p>
          <p class="prof-meta">Administração: ${escapeHtml(params.emissorNome)} • ${escapeHtml(params.emissorEmail)}</p>
        </div>
      </div>
      <span class="doc-tag">Recibo Nº ${escapeHtml(reciboNum)}</span>
    </div>
    <div class="content">
      <h1>RECIBO DE ASSINATURA DE SOFTWARE</h1>
      <div class="amount-box">
        <div>
          <p class="label">Valor Recebido</p>
          <p class="amount">${escapeHtml(formatCurrency(params.valor))}</p>
        </div>
        <span class="paid-pill">PAGO • ${escapeHtml(dataPagLabel)}</span>
      </div>
      <p>
        Recebemos de <strong>${escapeHtml(params.clienteNome)}</strong>${
          params.clienteCrp ? ` (CRP ${escapeHtml(params.clienteCrp)})` : ''
        }, e-mail <strong>${escapeHtml(params.clienteEmail)}</strong>, a importância de
        <strong>${escapeHtml(formatCurrency(params.valor))}</strong>, referente a
        <strong>${escapeHtml(params.descricao)}</strong>, competência <strong>${escapeHtml(competenciaLabel)}</strong>.
      </p>
      <div class="box">
        <div class="grid">
          <div>
            <p class="label">Contratante / Psicólogo(a)</p>
            <p class="value">${escapeHtml(params.clienteNome)}</p>
          </div>
          <div>
            <p class="label">Plano Contratado</p>
            <p class="value">${escapeHtml(params.planoNome || 'Profissional')}</p>
          </div>
          <div>
            <p class="label">Clínica / Consultório</p>
            <p class="value">${escapeHtml(params.clienteClinica || 'Consultório Particular')}</p>
          </div>
          <div>
            <p class="label">Competência / Vencimento</p>
            <p class="value">${escapeHtml(competenciaLabel)} • Venc. ${escapeHtml(dataVencLabel)}</p>
          </div>
          <div>
            <p class="label">Forma de Pagamento</p>
            <p class="value">${escapeHtml(formaLabel)}</p>
          </div>
          <div>
            <p class="label">Data do Pagamento</p>
            <p class="value">${escapeHtml(dataPagLabel)}</p>
          </div>
        </div>
      </div>
      ${params.observacoes ? `<p style="font-size:12px;color:#475569;"><strong>Observações:</strong> ${escapeHtml(params.observacoes)}</p>` : ''}
      <div class="signature-block">
        <p class="date-line">${cidadeUf}, ${todayFormatted}.</p>
        <div class="sig-line"></div>
        <p class="sig-name">${escapeHtml(params.emissorNome)}</p>
        <p class="sig-sub">GimPsique: Administração & Licenciamento de Software</p>
      </div>
    </div>
    <div class="footer-note">
      <span>Recibo oficial emitido pelo sistema GimPsique</span>
      <span>Nº ${escapeHtml(reciboNum)}</span>
    </div>
  </div>
</body>
</html>`

  win.document.open()
  win.document.write(html)
  win.document.close()
}
