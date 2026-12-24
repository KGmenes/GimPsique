/**
 * Configurações comerciais e de contato da página inicial do GimPsique.
 * Altere preço, período de teste ou WhatsApp em um único lugar.
 */
export const SITE_CONFIG = {
  brandName: 'GimPsique',
  siteDomain: 'www.gimpsique.com.br',
  siteUrl: 'https://www.gimpsique.com.br',
  responsibleName: 'Kevin Gimenes',
  responsibleCity: 'São Paulo, SP',
  // Quando a foto real do fundador for colocada em public/brand/kevin-gimenes.jpg, basta apontar aqui
  founderPhotoUrl: '',
  termsVersion: '2026-12-14',
  legalUpdatedAt: '24/12/2026',
  legalUpdatedIso: '2026-12-24',
  backupLastRestoreTestAt: '20/12/2026',
  planName: 'Plano único',
  planPriceBrl: 49,
  trialDays: 14,
  supportWhatsAppNumber: '5511917115620',
  supportWhatsAppDisplay: '(11) 91711-5620',
  supportWhatsAppMessage: 'Olá! Quero saber mais sobre o GimPsique.',
  // E-mail oficial de contato exibido na página pública, rodapé e documentos (altere somente aqui quando trocar o endereço)
  supportEmail: 'contato@gimpsique.com.br',
  // Redes sociais oficiais: basta preencher a URL quando os perfis forem lançados
  socialLinks: {
    instagram: '',
    facebook: '',
  },
  // Link futuro do site SeedMKT (enquanto vazio, exibe botão desativado "Em breve")
  seedMktUrl: '',
  // Controle de status de funcionalidades
  featuresStatus: {
    receitaSaudeReady: true,
    agendamentoOnlineReady: false,
  },
} as const

export function formatPlanPriceBrl(value: number): string {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
    minimumFractionDigits: 2,
  }).format(value)
}

export function getSupportWhatsAppUrl(customMessage?: string): string {
  const msg = customMessage ?? SITE_CONFIG.supportWhatsAppMessage
  return `https://wa.me/${SITE_CONFIG.supportWhatsAppNumber}?text=${encodeURIComponent(msg)}`
}
