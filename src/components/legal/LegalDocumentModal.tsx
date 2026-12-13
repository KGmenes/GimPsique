import { ShieldCheck, X } from 'lucide-react'
import { SITE_CONFIG } from '@/config/siteConfig'

export type LegalDocKind = 'termos' | 'privacidade'

interface LegalDocumentModalProps {
  doc: LegalDocKind | null
  onClose: () => void
}

export function LegalDocumentModal({ doc, onClose }: LegalDocumentModalProps) {
  if (!doc) return null

  const isTermos = doc === 'termos'

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={isTermos ? 'Termos de Uso' : 'Política de Privacidade e Sigilo'}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-4 backdrop-blur-[2px]"
    >
      <div className="max-h-[88vh] w-full max-w-2xl overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl flex flex-col">
        <div className="flex items-center justify-between border-b border-slate-100 bg-blue-950 px-6 py-4 text-white">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="h-5 w-5 text-sky-300 shrink-0" />
            <div>
              <h3 className="font-display text-base font-bold leading-tight">
                {isTermos
                  ? 'Termos de Uso — GimPsique'
                  : 'Política de Privacidade e Sigilo (LGPD & CFP) — GimPsique'}
              </h3>
              <p className="text-[11px] text-blue-200">
                Última atualização: dezembro de 2026 • Versão 2.0
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar"
            className="rounded-lg p-1 text-blue-100 hover:bg-white/15 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="overflow-y-auto p-6 space-y-5 text-sm leading-relaxed text-slate-700">
          {isTermos ? (
            <>
              <section className="space-y-1.5">
                <h4 className="font-display text-sm font-bold text-slate-900">
                  1. Objeto e Natureza do Serviço
                </h4>
                <p>
                  O <strong>{SITE_CONFIG.brandName}</strong> ({SITE_CONFIG.siteDomain}) é uma plataforma web de apoio à gestão
                  administrativa e clínica para profissionais de psicologia que atuam de forma
                  independente, oferecendo agenda, cadastro de pacientes, registro de evolução em
                  prontuário, anotações privadas separadas, controle financeiro, emissão de recibos
                  e declarações, além de ferramentas opcionais de apoio com inteligência artificial.
                </p>
              </section>

              <section className="space-y-1.5">
                <h4 className="font-display text-sm font-bold text-slate-900">
                  2. Responsabilidade Ética, Clínica e Profissional (CFP)
                </h4>
                <p>
                  A responsabilidade ética, técnica, clínica e legal sobre atendimentos, registros
                  em prontuário (Resolução CFP nº 001/2009), documentos psicológicos (Resolução CFP
                  nº 006/2019), declarações, recibos fiscais e guarda de informações permanece
                  integralmente sob titularidade de cada profissional inscrito no Conselho Regional
                  de Psicologia (CRP). O sistema atua exclusivamente como ferramenta organizacional
                  e nunca substitui o julgamento clínico do profissional.
                </p>
              </section>

              <section className="space-y-1.5">
                <h4 className="font-display text-sm font-bold text-slate-900">
                  3. Elegibilidade, Conta e Segurança de Acesso
                </h4>
                <p>
                  O acesso à conta é pessoal e intransferível. O profissional compromete-se a
                  manter senha forte e confidencial, encerrar sua sessão em dispositivos
                  compartilhados e utilizar o Modo Privacidade sempre que houver terceiros próximos
                  à tela. Novos cadastros podem passar por validação administrativa para preservar a
                  integridade da plataforma.
                </p>
              </section>

              <section className="space-y-1.5">
                <h4 className="font-display text-sm font-bold text-slate-900">
                  4. Período de Teste ({SITE_CONFIG.trialDays} dias), Planos e Cancelamento
                </h4>
                <p>
                  Novas contas têm direito a{' '}
                  <strong>{SITE_CONFIG.trialDays} dias de teste gratuito</strong>, sem exigência de
                  cartão de crédito. Após o período de teste, a continuidade depende da contratação
                  do plano vigente. O cancelamento pode ser solicitado a qualquer momento, sem multa
                  ou fidelidade, preservando o direito do profissional de exportar seus dados antes
                  do encerramento da conta.
                </p>
              </section>

              <section className="space-y-1.5">
                <h4 className="font-display text-sm font-bold text-slate-900">
                  5. Propriedade e Portabilidade dos Dados
                </h4>
                <p>
                  Todos os registros inseridos no sistema (pacientes, evoluções, documentos,
                  histórico financeiro e recibos) pertencem exclusivamente ao profissional
                  responsável. O {SITE_CONFIG.brandName} disponibiliza ferramenta própria em{' '}
                  <strong>Configurações → Exportação de Dados (LGPD)</strong> para download completo
                  dos registros da conta em formato estruturado (JSON) a qualquer momento.
                </p>
              </section>

              <section className="space-y-1.5">
                <h4 className="font-display text-sm font-bold text-slate-900">
                  6. Uso de Recursos de Inteligência Artificial
                </h4>
                <p>
                  Os recursos de IA (estruturação de evolução, planos terapêuticos e atividades) são
                  opcionais, recebem apenas dados clínicos anonimizados (sem nome completo, CPF,
                  e-mail ou telefone) e geram rascunhos que exigem revisão e validação obrigatória
                  do psicólogo antes de qualquer salvamento ou entrega ao paciente.
                </p>
              </section>

              <section className="space-y-1.5">
                <h4 className="font-display text-sm font-bold text-slate-900">
                  7. Suporte, Disponibilidade e Foro
                </h4>
                <p>
                  O suporte humano é prestado via WhatsApp ({SITE_CONFIG.supportWhatsAppDisplay}) e
                  chat interno de ajuda. Eventuais manutenções programadas serão comunicadas com
                  antecedência. Estes Termos são regidos pelas leis da República Federativa do
                  Brasil, ficando eleito o foro da comarca de domicílio do usuário para dirimir
                  eventuais controvérsias, nos termos do Código de Defesa do Consumidor.
                </p>
              </section>
            </>
          ) : (
            <>
              <section className="space-y-1.5">
                <h4 className="font-display text-sm font-bold text-slate-900">
                  1. Papéis na LGPD (Lei nº 13.709/2018)
                </h4>
                <p>
                  Em relação aos dados dos pacientes inseridos no consultório digital, o(a)
                  psicólogo(a) atua como <strong>Controlador(a)</strong>, definindo finalidades,
                  bases legais (tutela da saúde e cumprimento de obrigação legal/regulatória — art.
                  7º e art. 11 da LGPD) e atendimento aos direitos dos titulares. O{' '}
                  <strong>{SITE_CONFIG.brandName}</strong> atua como <strong>Operador</strong>,
                  tratando os dados estritamente para prover a infraestrutura técnica solicitada.
                </p>
              </section>

              <section className="space-y-1.5">
                <h4 className="font-display text-sm font-bold text-slate-900">
                  2. Dados Coletados e Finalidade
                </h4>
                <p>
                  Coletamos os dados cadastrais do profissional (nome, e-mail, CRP, abordagem,
                  dados da clínica e valores padrão) para autenticação, personalização de documentos
                  e faturamento da assinatura; e armazenamos os registros clínicos e financeiros
                  inseridos pelo próprio profissional para gestão da agenda, prontuário, recibos e
                  relatórios do consultório.
                </p>
              </section>

              <section className="space-y-1.5">
                <h4 className="font-display text-sm font-bold text-slate-900">
                  3. Isolamento Técnico (RLS), Sigilo e Proteção de Tela
                </h4>
                <p>
                  O banco de dados aplica políticas rigorosas de isolamento por conta em nível de
                  linha (Row-Level Security — RLS), garantindo que cada profissional acesse
                  exclusivamente seus próprios pacientes, sessões, documentos, recibos e finanças.
                  Todo o tráfego ocorre sob HTTPS/TLS, sessões autenticadas são protegidas contra
                  cache local após logout e o <strong>Modo Privacidade</strong> remove nomes,
                  queixas e valores sensíveis da exibição em tela.
                </p>
              </section>

              <section className="space-y-1.5">
                <h4 className="font-display text-sm font-bold text-slate-900">
                  4. Separação Prontuário Oficial vs. Anotações Privadas (CFP nº 001/2009)
                </h4>
                <p>
                  As anotações privadas sigilosas são mantidas em campo separado da evolução oficial
                  de prontuário, ocultas por padrão na interface, nunca incluídas em recibos ou
                  declarações e jamais enviadas aos recursos de inteligência artificial. Edições em
                  evoluções já registradas mantêm carimbo de data/hora e histórico de versões
                  anteriores.
                </p>
              </section>

              <section className="space-y-1.5">
                <h4 className="font-display text-sm font-bold text-slate-900">
                  5. Processamento Anonimizado na Inteligência Artificial
                </h4>
                <p>
                  Quando acionado voluntariamente pelo profissional, o assistente de IA recebe
                  exclusivamente informações clínicas desidentificadas (abordagem, faixa etária e
                  resumo técnico), removendo nome completo, CPF, e-mail, telefone e anotações
                  privadas antes da transmissão segura ao provedor de modelo em nuvem.
                </p>
              </section>

              <section className="space-y-1.5">
                <h4 className="font-display text-sm font-bold text-slate-900">
                  6. Guarda, Retenção e Exportação de Dados
                </h4>
                <p>
                  A Resolução CFP nº 001/2009 prevê a guarda mínima de prontuários psicológicos por{' '}
                  <strong>5 (cinco) anos</strong>. Enquanto sua conta estiver ativa, os registros
                  permanecem disponíveis para consulta e exportação completa a qualquer momento em{' '}
                  <strong>Configurações → Exportar meus dados (LGPD)</strong>. Em caso de pedido de
                  exclusão definitiva da conta, os dados serão removidos após confirmação expressa e
                  prazo para backup do profissional, observadas eventuais obrigações legais.
                </p>
              </section>

              <section className="space-y-1.5">
                <h4 className="font-display text-sm font-bold text-slate-900">
                  7. Direitos do Titular e Canal de Contato (Encarregado / DPO)
                </h4>
                <p>
                  Nos termos do art. 18 da LGPD, você pode solicitar confirmação de tratamento,
                  acesso, correção, portabilidade ou eliminação de dados pessoais da sua conta pelo
                  canal de suporte oficial no WhatsApp ({SITE_CONFIG.supportWhatsAppDisplay}), pelo
                  e-mail {SITE_CONFIG.supportEmail} ou pelos recursos de exportação e edição
                  disponíveis em Configurações ({SITE_CONFIG.siteDomain}).
                </p>
              </section>
            </>
          )}
        </div>

        <div className="border-t border-slate-100 bg-slate-50 px-6 py-3.5 flex justify-end">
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
