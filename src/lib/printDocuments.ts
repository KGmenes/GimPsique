import { formatCurrency, formatShortDatePtBr, formatTimePtBr } from '@/lib/utils'
import type { Paciente, Psicologo, Sessao } from '@/types/database'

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

  const clinicTitle = escapeHtml(psicologo?.clinica_nome || 'GimPsique — Consultório de Psicologia')
  const profName = escapeHtml(psicologo?.nome || 'Psicólogo(a) Responsável')
  const crpText = psicologo?.crp ? `CRP ${escapeHtml(psicologo.crp)}` : 'Psicólogo(a)'
  const abordagemText = psicologo?.abordagem ? ` • ${escapeHtml(psicologo.abordagem)}` : ''
  const cidadeUf = escapeHtml(psicologo?.cidade_uf || 'Brasil')
  const telefone = psicologo?.telefone ? ` • ${escapeHtml(psicologo.telefone)}` : ''
  const bioAssinatura = psicologo?.bio_assinatura
    ? `<p class="signature-bio">${escapeHtml(psicologo.bio_assinatura)}</p>`
    : ''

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
  <title>${escapeHtml(title)} — GimPsique</title>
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
      border: 1px solid #dbeafe;
      border-radius: 16px;
      overflow: hidden;
      box-shadow: 0 12px 32px rgba(30, 58, 138, 0.08);
    }
    .top-bar {
      height: 8px;
      background: linear-gradient(90deg, #1e3a8a, #1d4ed8, #2563eb);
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
    .brand-mark {
      width: 46px;
      height: 46px;
      border-radius: 12px;
      overflow: hidden;
      flex-shrink: 0;
    }
    .brand-mark img {
      width: 100%;
      height: 100%;
      object-fit: contain;
      display: block;
    }
    .clinic-name {
      font-size: 16px;
      font-weight: 700;
      color: #1e3a8a;
      margin: 0;
    }
    .prof-meta {
      font-size: 12px;
      color: #475569;
      margin: 4px 0 0;
    }
    .doc-tag {
      background: #eff6ff;
      color: #1d4ed8;
      border: 1px solid #bfdbfe;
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
      color: #1d4ed8;
      margin: 4px 0 0;
    }
    .signature-block {
      margin-top: 52px;
      text-align: center;
    }
    .date-line {
      font-size: 13px;
      color: #475569;
      margin-bottom: 44px;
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
      background: #1d4ed8;
      color: #fff;
      border: none;
      border-radius: 10px;
      padding: 10px 18px;
      font-size: 13px;
      font-weight: 600;
      cursor: pointer;
    }
    .btn:hover { background: #1e40af; }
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
      <div class="brand">
        <div class="brand-mark"><img src="${logoIconUrl}" alt="GimPsique" /></div>
        <div>
          <p class="clinic-name">${clinicTitle}</p>
          <p class="prof-meta">${profName} • ${crpText}${abordagemText}${telefone}</p>
        </div>
      </div>
      <span class="doc-tag">${escapeHtml(title)}</span>
    </div>
    <div class="content">
      ${bodyHtml}
      <div class="signature-block">
        <p class="date-line">${cidadeUf}, ${todayFormatted}.</p>
        <div class="sig-line"></div>
        <p class="sig-name">${profName}</p>
        <p class="sig-crp">Psicólogo(a) • ${crpText}</p>
        ${bioAssinatura}
      </div>
    </div>
    <div class="footer-note">
      <span>Documento emitido pelo sistema GimPsique</span>
      <span>Sigilo profissional — Resolução CFP</span>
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
  dataSessaoIso?: string
  horarioInicio?: string
  horarioFim?: string
  finalidade?: string
}) {
  const { psicologo, paciente, dataSessaoIso, horarioInicio, horarioFim, finalidade } = params
  const dataLabel = dataSessaoIso
    ? formatShortDatePtBr(dataSessaoIso)
    : formatShortDatePtBr(new Date().toISOString())

  const periodo =
    horarioInicio && horarioFim
      ? `no período das <strong>${escapeHtml(horarioInicio)}</strong> às <strong>${escapeHtml(horarioFim)}</strong>`
      : horarioInicio
        ? `às <strong>${escapeHtml(horarioInicio)}</strong>`
        : 'em sessão psicológica agendada'

  const cpfFragment = paciente.cpf ? `, inscrito(a) no CPF sob nº <strong>${escapeHtml(paciente.cpf)}</strong>` : ''
  const finalidadeText = finalidade?.trim()
    ? `<p>Esta declaração é emitida a pedido do(a) interessado(a) para fins de ${escapeHtml(finalidade.trim())}.</p>`
    : '<p>Esta declaração é emitida a pedido do(a) interessado(a) para os devidos fins de comprovação de comparecimento.</p>'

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
}

export function printReciboSessao(params: {
  psicologo: Psicologo | null
  paciente: Paciente
  sessao: Sessao
}) {
  const { psicologo, paciente, sessao } = params
  const valor = Number(sessao.valor ?? paciente.valor_sessao ?? psicologo?.valor_sessao_padrao ?? 0)
  const dataSessao = formatShortDatePtBr(sessao.data_hora)
  const horaSessao = formatTimePtBr(sessao.data_hora)
  const dataPag = sessao.data_pagamento ? formatShortDatePtBr(sessao.data_pagamento) : dataSessao
  const forma = sessao.forma_pagamento
    ? (formaPagamentoLabels[sessao.forma_pagamento] ?? sessao.forma_pagamento)
    : 'Não informada'

  const body = `
    <h1>RECIBO DE PRESTAÇÃO DE SERVIÇOS PSICOLÓGICOS</h1>
    <div class="box">
      <p class="label">Valor Recebido</p>
      <p class="amount">${escapeHtml(formatCurrency(valor))}</p>
    </div>
    <p>
      Recebi de <strong>${escapeHtml(paciente.nome)}</strong>${
        paciente.cpf ? `, CPF <strong>${escapeHtml(paciente.cpf)}</strong>` : ''
      }, a importância de <strong>${escapeHtml(formatCurrency(valor))}</strong>, referente a
      sessão de psicoterapia realizada em <strong>${escapeHtml(dataSessao)}</strong> às
      <strong>${escapeHtml(horaSessao)}</strong> (${sessao.duracao_minutos} minutos — modalidade
      ${sessao.modalidade === 'online' ? 'Online' : 'Presencial'}).
    </p>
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
  `

  openPrintDocument('Recibo de Pagamento', body, psicologo)
}
