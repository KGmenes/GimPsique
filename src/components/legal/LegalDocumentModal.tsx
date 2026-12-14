import { X } from 'lucide-react'
import { GimPsiqueLogo } from '@/components/brand/GimPsiqueLogo'
import { SITE_CONFIG, formatPlanPriceBrl } from '@/config/siteConfig'

export type LegalDocKind = 'termos' | 'privacidade'

interface LegalDocumentModalProps {
  doc: LegalDocKind | null
  onClose: () => void
  onSwitchDoc?: (next: LegalDocKind) => void
}

export function LegalDocumentModal({ doc, onClose, onSwitchDoc }: LegalDocumentModalProps) {
  if (!doc) return null

  const isTermos = doc === 'termos'
  const priceLabel = formatPlanPriceBrl(SITE_CONFIG.planPriceBrl)

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={isTermos ? 'Termos de Uso — GimPsique' : 'Política de Privacidade — GimPsique'}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-3 sm:p-4 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        className="flex max-h-[88dvh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Cabeçalho com logo completa e alternador opcional */}
        <div className="shrink-0 border-b border-slate-100 bg-blue-950 px-5 py-4 sm:px-6 text-white space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-1.5 min-w-0">
              <GimPsiqueLogo variant="light" size="sm" showSubtitle />
              <div>
                <h3 className="font-display text-base sm:text-lg font-bold leading-snug">
                  {isTermos
                    ? 'Termos de Uso'
                    : 'Política de Privacidade e Sigilo (LGPD)'}
                </h3>
                <p className="text-[11px] text-blue-200">
                  Versão {SITE_CONFIG.termsVersion} • {SITE_CONFIG.siteDomain}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Fechar"
              className="rounded-lg p-1.5 text-blue-100 hover:bg-white/15 cursor-pointer shrink-0"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          {onSwitchDoc && (
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => onSwitchDoc('termos')}
                className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                  isTermos
                    ? 'bg-white text-blue-950'
                    : 'bg-white/10 text-blue-100 hover:bg-white/20'
                }`}
              >
                Termos de Uso
              </button>
              <button
                type="button"
                onClick={() => onSwitchDoc('privacidade')}
                className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                  !isTermos
                    ? 'bg-white text-blue-950'
                    : 'bg-white/10 text-blue-100 hover:bg-white/20'
                }`}
              >
                Política de Privacidade
              </button>
            </div>
          )}
        </div>

        {/* Corpo com rolagem fluida no celular e desktop */}
        <div className="flex-1 overflow-y-auto overscroll-contain px-5 py-5 sm:px-6 space-y-5 text-sm leading-relaxed text-slate-700">
          {isTermos ? (
            <>
              <section className="space-y-1.5">
                <h4 className="font-display text-sm font-bold text-slate-900">
                  1. O que é o {SITE_CONFIG.brandName}
                </h4>
                <p>
                  O <strong>{SITE_CONFIG.brandName}</strong> ({SITE_CONFIG.siteDomain}) é uma
                  ferramenta digital de organização para profissionais de psicologia (agenda,
                  prontuário com anotações privadas separadas, financeiro, comprovantes, Receita
                  Saúde e materiais de apoio). O sistema <strong>não substitui o julgamento clínico</strong>{' '}
                  nem as obrigações éticas e legais previstas pelo Conselho Federal de Psicologia
                  (CFP). Toda a responsabilidade clínica, técnica e documental pelos atendimentos é
                  integralmente do psicólogo.
                </p>
              </section>

              <section className="space-y-1.5">
                <h4 className="font-display text-sm font-bold text-slate-900">
                  2. Dados dos pacientes, segurança e sigilo (LGPD)
                </h4>
                <p>
                  Os dados de pacientes inseridos na plataforma pertencem e são de responsabilidade
                  do psicólogo titular da conta (controlador). O {SITE_CONFIG.brandName} atua como
                  operador técnico: guarda as informações com criptografia, isolamento rígido por
                  conta no banco de dados (RLS) e sigilo em conformidade com a LGPD (Lei nº
                  13.709/2018). <strong>Nunca vendemos, alugamos nem compartilhamos</strong> dados
                  seus ou de seus pacientes com terceiros para fins comerciais ou publicitários.
                </p>
              </section>

              <section className="space-y-1.5">
                <h4 className="font-display text-sm font-bold text-slate-900">
                  3. Conta pessoal e intransferível
                </h4>
                <p>
                  Cada conta é individual, pessoal e intransferível. O profissional compromete-se a
                  manter sua senha segura, confirmar seu e-mail, encerrar a sessão em aparelhos
                  compartilhados e usar o Modo Privacidade quando houver terceiros por perto.
                </p>
              </section>

              <section className="space-y-1.5">
                <h4 className="font-display text-sm font-bold text-slate-900">
                  4. Teste grátis, assinatura e cancelamento
                </h4>
                <p>
                  Novas contas recebem <strong>{SITE_CONFIG.trialDays} dias grátis</strong> para
                  testar o sistema completo, sem pedir cartão de crédito. Depois do teste, a
                  assinatura custa <strong>{priceLabel}/mês</strong>, cobrada pelo ambiente seguro
                  do <strong>Asaas</strong> (Pix, cartão de crédito ou boleto). Você pode cancelar
                  quando quiser, <strong>sem multa e sem fidelidade</strong>, e exportar seus dados
                  a qualquer momento em Configurações.
                </p>
              </section>

              <section className="space-y-1.5">
                <h4 className="font-display text-sm font-bold text-slate-900">
                  5. Atraso de pagamento (inadimplência)
                </h4>
                <p>
                  Se a assinatura vencer ou não for renovada, a conta recebe um período de
                  tolerância de <strong>3 dias</strong> com aviso na tela. Após a tolerância, o
                  acesso às telas do sistema é bloqueado até a regularização, mas{' '}
                  <strong>nenhum dado de paciente, prontuário ou financeiro é apagado</strong>.
                </p>
              </section>

              <section className="space-y-1.5">
                <h4 className="font-display text-sm font-bold text-slate-900">
                  6. Recursos com Inteligência Artificial
                </h4>
                <p>
                  Os textos, planos terapêuticos, mapas mentais e folhas de exercício gerados pelo
                  Assistente com IA são apenas <strong>rascunhos de apoio</strong>. Todo material
                  criado com IA deve ser obrigatoriamente revisado, editado e aprovado pelo
                  psicólogo antes de ser salvo no prontuário ou enviado ao paciente.
                </p>
              </section>

              <section className="space-y-1.5">
                <h4 className="font-display text-sm font-bold text-slate-900">
                  7. Suporte e ausência de garantia de resultado
                </h4>
                <p>
                  O suporte humano é prestado pelo WhatsApp ({SITE_CONFIG.supportWhatsAppDisplay})
                  e pelo e-mail <strong>{SITE_CONFIG.supportEmail}</strong> em{' '}
                  <strong>horário comercial</strong> (segunda a sexta-feira). O{' '}
                  {SITE_CONFIG.brandName} é uma ferramenta de organização e produtividade e não
                  oferece garantia de resultado clínico, financeiro ou captação de pacientes.
                </p>
              </section>

              <section className="space-y-1.5">
                <h4 className="font-display text-sm font-bold text-slate-900">
                  8. Atualizações destes Termos e Foro
                </h4>
                <p>
                  Podemos atualizar estes Termos quando o sistema evoluir. Quando houver mudança de
                  versão, avisaremos e pediremos seu novo aceite no próximo login, sem apagar nenhum
                  dado. Fica eleito o foro da comarca de <strong>São Paulo/SP</strong> para dirimir
                  eventuais questões relacionadas a estes Termos.
                </p>
              </section>
            </>
          ) : (
            <>
              <section className="space-y-1.5">
                <h4 className="font-display text-sm font-bold text-slate-900">
                  1. Quais dados coletamos
                </h4>
                <p>
                  Coletamos apenas o necessário para o sistema funcionar:
                </p>
                <ul className="list-disc pl-5 space-y-1 text-slate-700">
                  <li>
                    <strong>Dados da conta do psicólogo:</strong> nome, e-mail, CRP (opcional),
                    abordagem, telefone, nome da clínica, chave Pix e preferências visuais; data e
                    versão do aceite dos Termos e confirmação do e-mail.
                  </li>
                  <li>
                    <strong>Dados inseridos pelo psicólogo no consultório:</strong> cadastro de
                    pacientes, agendamentos, evoluções de prontuário, anotações privadas,
                    lançamentos financeiros, recibos e materiais de apoio.
                  </li>
                  <li>
                    <strong>Dados de pagamento da assinatura:</strong> o pagamento acontece na
                    página segura do Asaas. O {SITE_CONFIG.brandName}{' '}
                    <strong>nunca coleta nem guarda</strong> número de cartão de crédito ou senha
                    bancária.
                  </li>
                </ul>
              </section>

              <section className="space-y-1.5">
                <h4 className="font-display text-sm font-bold text-slate-900">
                  2. Para quê usamos os dados
                </h4>
                <p>
                  Usamos os dados exclusivamente para: operar sua agenda, prontuário, financeiro e
                  comprovantes; enviar códigos de confirmação de e-mail e recuperação de senha;
                  enviar lembretes e backups quando ativados por você; controlar a validade da sua
                  assinatura; e prestar suporte técnico quando solicitado. Nunca usamos dados
                  clínicos para publicidade ou treinamento de modelos de IA.
                </p>
              </section>

              <section className="space-y-1.5">
                <h4 className="font-display text-sm font-bold text-slate-900">
                  3. Onde os dados ficam guardados
                </h4>
                <p>
                  Os dados ficam armazenados em banco de dados PostgreSQL em nuvem (Neon) e
                  servidores de aplicação seguros (Vercel), com tráfego protegido por criptografia
                  HTTPS/TLS, senhas protegidas por hash criptográfico forte e cabeçalhos de
                  proteção contra vazamento em cache do navegador.
                </p>
              </section>

              <section className="space-y-1.5">
                <h4 className="font-display text-sm font-bold text-slate-900">
                  4. Quem acessa seus dados (isolamento por dono — RLS)
                </h4>
                <p>
                  <strong>Somente você (dono da conta)</strong> acessa os pacientes, sessões,
                  prontuários, anotações privadas e registros financeiros da sua clínica. O banco
                  de dados aplica regras de segurança em nível de linha (<strong>RLS</strong>),
                  garantindo que nenhum outro psicólogo consiga ver, editar ou consultar informações
                  da sua conta. A administração do sistema enxerga apenas dados cadastrais e de
                  assinatura para suporte e faturamento, nunca prontuários de pacientes.
                </p>
              </section>

              <section className="space-y-1.5">
                <h4 className="font-display text-sm font-bold text-slate-900">
                  5. Seus direitos pela LGPD
                </h4>
                <p>
                  Em conformidade com a Lei Geral de Proteção de Dados (Lei nº 13.709/2018), você
                  tem direito a:
                </p>
                <ul className="list-disc pl-5 space-y-1 text-slate-700">
                  <li>
                    <strong>Acessar e corrigir</strong> seus dados cadastrais e de pacientes a
                    qualquer momento dentro do sistema.
                  </li>
                  <li>
                    <strong>Exportar</strong> toda a sua base em Excel ou backup completo (JSON) em{' '}
                    <strong>Configurações → Meus dados</strong>, a qualquer hora.
                  </li>
                  <li>
                    <strong>Solicitar a exclusão</strong> da sua conta e dos seus dados (lembrando
                    da guarda mínima de 5 anos de prontuários prevista pela Resolução CFP nº
                    001/2009, que fica sob guarda do profissional após a exportação).
                  </li>
                </ul>
              </section>

              <section className="space-y-1.5">
                <h4 className="font-display text-sm font-bold text-slate-900">
                  6. Contato de privacidade e suporte
                </h4>
                <p>
                  Para dúvidas sobre privacidade, LGPD, exportação ou exclusão de conta, escreva
                  para <strong>{SITE_CONFIG.supportEmail}</strong> ou fale pelo WhatsApp oficial{' '}
                  <strong>{SITE_CONFIG.supportWhatsAppDisplay}</strong> (em horário comercial).
                </p>
              </section>
            </>
          )}
        </div>

        <div className="shrink-0 border-t border-slate-100 bg-slate-50 px-5 py-3.5 sm:px-6 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl bg-blue-700 px-5 py-2 text-sm font-semibold text-white hover:bg-blue-800 cursor-pointer"
          >
            Entendi
          </button>
        </div>
      </div>
    </div>
  )
}
