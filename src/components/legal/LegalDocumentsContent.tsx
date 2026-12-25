import { Link } from 'react-router-dom'
import { SITE_CONFIG, formatPlanPriceBrl } from '@/config/siteConfig'

/**
 * Fonte única dos textos de Termos de Uso e Política de Privacidade do GimPsique.
 * Utilizada tanto nas páginas públicas (/termos e /privacidade) quanto no modal
 * de leitura durante o cadastro, convite de clínica, novo aceite e Configurações.
 */
export function TermosDeUsoContent({ compact = false }: { compact?: boolean }) {
  const priceLabel = formatPlanPriceBrl(SITE_CONFIG.planPriceBrl)
  const headingClass = compact
    ? 'font-display text-sm font-bold text-slate-900'
    : 'font-display text-lg font-bold text-[#132E53]'
  const sectionClass = compact ? 'space-y-1.5' : 'space-y-2.5'

  return (
    <div className={compact ? 'space-y-5 text-sm leading-relaxed text-slate-700' : 'space-y-7 text-sm sm:text-base leading-relaxed text-stone-700'}>
      <section className={sectionClass}>
        <h2 className={headingClass}>1. O que é o {SITE_CONFIG.brandName}</h2>
        <p>
          O <strong>{SITE_CONFIG.brandName}</strong> ({SITE_CONFIG.siteDomain}) é uma ferramenta
          digital de organização para profissionais de psicologia e clínicas (agenda presencial e
          online, confirmação de presença, prontuário com anotações privadas separadas, financeiro,
          comprovantes, arquivo em lote do Receita Saúde, materiais de apoio e Cantinho Lúdico). O
          sistema <strong>não substitui o julgamento clínico</strong> nem as obrigações éticas e
          legais previstas pelo Conselho Federal de Psicologia (CFP). Toda a responsabilidade
          clínica, técnica e documental pelos atendimentos é integralmente do psicólogo ou da
          psicóloga.
        </p>
      </section>

      <section className={sectionClass}>
        <h2 className={headingClass}>2. Responsável, dados dos pacientes e sigilo (LGPD)</h2>
        <p>
          O {SITE_CONFIG.brandName} é operado sob responsabilidade de{' '}
          <strong>{SITE_CONFIG.responsibleName}</strong>, em{' '}
          <strong>{SITE_CONFIG.responsibleCity}</strong>. Os dados de pacientes inseridos na
          plataforma pertencem e são de responsabilidade do profissional titular da conta (
          <strong>Controlador</strong>). O {SITE_CONFIG.brandName} atua como{' '}
          <strong>Operador</strong> técnico: guarda as informações com criptografia, isolamento
          rígido por conta no banco de dados e sigilo em conformidade com a Lei Geral de Proteção
          de Dados (LGPD, Lei nº 13.709/2018).{' '}
          <strong>Nunca vendemos, alugamos nem compartilhamos</strong> dados seus ou de seus
          pacientes com terceiros para fins comerciais ou publicitários.
        </p>
      </section>

      <section className={sectionClass}>
        <h2 className={headingClass}>3. Conta pessoal, intransferível e clínicas</h2>
        <p>
          Cada acesso é individual, pessoal e intransferível, e nunca deve haver compartilhamento de
          senha. O profissional compromete-se a manter sua senha segura, confirmar seu e-mail,
          encerrar a sessão em aparelhos compartilhados e utilizar a trava por inatividade e o Modo
          Privacidade quando houver terceiros por perto.
        </p>
        <p>
          No uso em clínicas com vários psicólogos, cada profissional recebe login e senha próprios
          e mantém sigilo absoluto sobre seus pacientes e prontuários (invisíveis para a conta
          principal, colegas e secretária). Cada clínica tem direito a 1 acesso gratuito de
          Secretária / Recepção restrito a agenda e pagamentos, sem acesso a prontuários.
        </p>
      </section>

      <section className={sectionClass}>
        <h2 className={headingClass}>4. Teste grátis, assinatura e cancelamento</h2>
        <p>
          Novas contas recebem <strong>{SITE_CONFIG.trialDays} dias grátis</strong> para testar o
          sistema completo, sem pedir cartão de crédito (em clínicas, os {SITE_CONFIG.trialDays}{' '}
          dias valem uma única vez para a clínica toda na entrada da conta principal). Depois do
          teste, a assinatura custa <strong>{priceLabel}/mês por acesso ativo</strong>, cobrada
          pelo ambiente seguro do <strong>Asaas</strong> (Pix, cartão de crédito ou boleto).
        </p>
        <p>
          Você pode cancelar quando quiser, <strong>sem multa e sem fidelidade</strong>, e exportar
          toda a sua base de pacientes, prontuários e financeiro a qualquer momento em{' '}
          <strong>Configurações → Segurança → Meus dados</strong>.
        </p>
      </section>

      <section className={sectionClass}>
        <h2 className={headingClass}>5. Atraso de pagamento (inadimplência)</h2>
        <p>
          Se a assinatura vencer ou não for renovada, a conta recebe um período de tolerância de{' '}
          <strong>3 dias</strong> com aviso visível na tela. Após a tolerância, o acesso às telas
          do sistema é bloqueado até a regularização, mas{' '}
          <strong>nenhum dado de paciente, prontuário ou financeiro é apagado</strong> de imediato,
          respeitando os prazos de retenção descritos na nossa{' '}
          {compact ? (
            <strong>Política de Privacidade</strong>
          ) : (
            <Link
              to="/privacidade"
              className="font-semibold text-[#2563EB] underline underline-offset-2 hover:text-[#1D4ED8]"
            >
              Política de Privacidade
            </Link>
          )}
          .
        </p>
      </section>

      <section className={sectionClass}>
        <h2 className={headingClass}>6. Recursos com Inteligência Artificial e Cantinho Lúdico</h2>
        <p>
          Os textos, planos terapêuticos, mapas mentais e folhas de exercício gerados pelo
          Assistente com IA são apenas <strong>rascunhos de apoio</strong>. Todo material criado
          com IA deve ser obrigatoriamente revisado, editado e aprovado pelo profissional antes de
          ser salvo no prontuário ou entregue ao paciente.
        </p>
        <p>
          Os jogos do <strong>Cantinho Lúdico</strong> são recursos lúdicos calmos para apoio em
          sessão ou em casa, sem coleta de dados da criança no link público e{' '}
          <strong>sem qualquer promessa de tratamento, diagnóstico, melhora ou cura</strong>.
        </p>
      </section>

      <section className={sectionClass}>
        <h2 className={headingClass}>7. Suporte e ausência de garantia de resultado</h2>
        <p>
          O suporte humano é prestado pelo WhatsApp ({SITE_CONFIG.supportWhatsAppDisplay}) e pelo
          e-mail <strong>{SITE_CONFIG.supportEmail}</strong> em <strong>horário comercial</strong>{' '}
          (segunda a sexta-feira). O {SITE_CONFIG.brandName} é uma ferramenta de organização e não
          oferece garantia de resultado clínico, resultado financeiro ou captação de pacientes.
        </p>
      </section>

      <section className={sectionClass}>
        <h2 className={headingClass}>8. Atualizações destes Termos e Foro</h2>
        <p>
          Podemos atualizar estes Termos quando o sistema evoluir. Quando houver mudança relevante
          de versão, avisaremos e pediremos seu novo aceite no próximo login, sem apagar nenhum
          dado. Fica eleito o foro da comarca de <strong>{SITE_CONFIG.responsibleCity}</strong>{' '}
          para dirimir eventuais questões relacionadas a estes Termos.
        </p>
      </section>
    </div>
  )
}

export function PoliticaPrivacidadeContent({ compact = false }: { compact?: boolean }) {
  const headingClass = compact
    ? 'font-display text-sm font-bold text-slate-900'
    : 'font-display text-lg font-bold text-[#132E53]'
  const sectionClass = compact ? 'space-y-1.5' : 'space-y-2.5'
  const listClass = compact
    ? 'list-disc pl-5 space-y-1.5 text-slate-700'
    : 'list-disc pl-5 space-y-2 text-stone-700'

  return (
    <div className={compact ? 'space-y-5 text-sm leading-relaxed text-slate-700' : 'space-y-7 text-sm sm:text-base leading-relaxed text-stone-700'}>
      <section className={sectionClass}>
        <h2 className={headingClass}>1. Responsável pelo sistema e papéis na LGPD</h2>
        <p>
          O <strong>{SITE_CONFIG.brandName}</strong> ({SITE_CONFIG.siteDomain}) é desenvolvido e
          mantido sob responsabilidade de <strong>{SITE_CONFIG.responsibleName}</strong>, com base
          em <strong>{SITE_CONFIG.responsibleCity}</strong>. O canal direto para assuntos de
          privacidade e proteção de dados (LGPD) é o e-mail{' '}
          <strong>{SITE_CONFIG.supportEmail}</strong> e o WhatsApp{' '}
          <strong>{SITE_CONFIG.supportWhatsAppDisplay}</strong>.
        </p>
        <p>
          Para fins da Lei Geral de Proteção de Dados (Lei nº 13.709/2018):
        </p>
        <ul className={listClass}>
          <li>
            <strong>Dados dos pacientes e prontuários:</strong> o psicólogo ou a psicóloga titular
            da conta (ou a clínica, nos dados administrativos) é o <strong>Controlador</strong>; o{' '}
            {SITE_CONFIG.brandName} atua exclusivamente como <strong>Operador</strong> técnico,
            tratando os registros apenas conforme o uso e as instruções do profissional no sistema.
          </li>
          <li>
            <strong>Dados da conta do profissional e assinatura:</strong> o{' '}
            {SITE_CONFIG.brandName} atua como <strong>Controlador</strong> dos dados cadastrais e
            de cobrança estritamente necessários para fornecer o serviço, prestar suporte e cumprir
            obrigações legais.
          </li>
        </ul>
      </section>

      <section className={sectionClass}>
        <h2 className={headingClass}>2. Quais dados coletamos</h2>
        <p>Coletamos apenas o necessário para o funcionamento do consultório digital:</p>
        <ul className={listClass}>
          <li>
            <strong>Dados da conta do profissional:</strong> nome, e-mail, CRP (opcional),
            abordagem, telefone, nome e endereços do consultório, chave Pix, preferências visuais e
            de segurança (como trava de inatividade e 2FA), além de data, versão e registro técnico
            do aceite dos Termos e confirmação do e-mail.
          </li>
          <li>
            <strong>Dados inseridos pelo profissional no consultório:</strong> cadastro de
            pacientes, agendamentos, evoluções de prontuário, anotações privadas, indicadores
            emocionais, lançamentos financeiros, comprovantes e materiais de apoio.
          </li>
          <li>
            <strong>Agendamento online e confirmação de presença:</strong> quando o profissional
            ativa essas funções, o paciente informa apenas nome e telefone (ou confirma/pede
            remarcação pelo link único da sessão), sem coleta de dados clínicos na página pública.
          </li>
          <li>
            <strong>Cantinho Lúdico (link para casa):</strong> os jogos públicos abrem sem login e{' '}
            <strong>não coletam nem armazenam dados da criança</strong>.
          </li>
          <li>
            <strong>Dados de pagamento da assinatura:</strong> o pagamento acontece na página
            segura do Asaas. O {SITE_CONFIG.brandName} <strong>nunca coleta nem guarda</strong>{' '}
            número de cartão de crédito, código de segurança ou senha bancária, nem senha do
            gov.br.
          </li>
        </ul>
      </section>

      <section className={sectionClass}>
        <h2 className={headingClass}>3. Para quê usamos os dados</h2>
        <p>
          Usamos os dados exclusivamente para: operar sua agenda, prontuário, financeiro,
          comprovantes e geração local do arquivo CSV do Receita Saúde; autenticar seu login e
          enviar códigos de confirmação de e-mail, recuperação de senha e avisos de login novo;
          enviar lembretes de sessão por e-mail (24h antes), cobrança gentil por e-mail e backups
          por e-mail quando ativados por você; controlar a validade da assinatura; e prestar
          suporte humano quando solicitado.{' '}
          <strong>
            Nunca vendemos dados e nunca usamos informações clínicas para publicidade ou treinamento
            de modelos de Inteligência Artificial.
          </strong>
        </p>
      </section>

      <section className={sectionClass}>
        <h2 className={headingClass}>4. Fornecedores técnicos utilizados (suboperadores)</h2>
        <p>
          Para oferecer o sistema com estabilidade e segurança, o {SITE_CONFIG.brandName} utiliza
          fornecedores especializados, cada um recebendo somente o estritamente necessário para a
          sua função:
        </p>
        <ul className={listClass}>
          <li>
            <strong>Vercel:</strong> hospedagem da aplicação web, execução segura do servidor e
            armazenamento privado de backups criptografados fora do banco principal (região São
            Paulo).
          </li>
          <li>
            <strong>Neon (PostgreSQL):</strong> banco de dados principal com isolamento rígido por
            conta e serviço de autenticação com senhas protegidas por hash criptográfico (região São
            Paulo).
          </li>
          <li>
            <strong>Asaas:</strong> processamento de pagamentos das assinaturas (Pix, cartão de
            crédito e boleto). Os dados de cartão ficam exclusivamente no ambiente do Asaas.
          </li>
          <li>
            <strong>Resend:</strong> envio de e-mails transacionais do sistema, como confirmação de
            cadastro, recuperação de senha, avisos de login, lembretes de sessão 24h antes para
            pacientes, cobrança gentil por e-mail (quando ativada) e backup por e-mail (quando
            ativado).
          </li>
          <li>
            <strong>Google (API Gemini):</strong> acionado apenas sob demanda quando o profissional
            utiliza o <strong>Assistente IA de documentos/materiais</strong> (com os tópicos
            informados naquela geração) ou tira dúvidas gerais no chat de suporte da{' '}
            <strong>Thami</strong> (sem envio automático de prontuários inteiros). A comunicação
            ocorre somente pelo servidor, com limite de uso e revisão obrigatória do profissional.
          </li>
        </ul>
      </section>

      <section className={sectionClass}>
        <h2 className={headingClass}>5. Quem acessa seus dados (isolamento e sigilo)</h2>
        <p>
          <strong>Somente o profissional titular da conta</strong> acessa os pacientes, sessões,
          prontuários, anotações privadas e registros financeiros do seu consultório. O banco de
          dados aplica isolamento em nível de linha por conta, impedindo que outra conta consulte
          ou altere seus dados. Em clínicas, colegas, conta principal e secretária{' '}
          <strong>nunca</strong> têm acesso a prontuários alheios.
        </p>
        <p>
          O responsável pela administração do {SITE_CONFIG.brandName} visualiza apenas informações
          cadastrais básicas e status de assinatura para suporte e faturamento, e{' '}
          <strong>nunca acessa conteúdo de prontuários ou anotações privadas</strong>.
        </p>
      </section>

      <section className={sectionClass}>
        <h2 className={headingClass}>6. Quanto tempo guardamos os dados e prazo para apagar</h2>
        <ul className={listClass}>
          <li>
            <strong>Enquanto a conta estiver ativa:</strong> os registros ficam mantidos enquanto
            você utilizar o sistema e não os excluir.
          </li>
          <li>
            <strong>Após cancelamento ou encerramento sem pedido imediato de exclusão:</strong>{' '}
            após o vencimento e a tolerância de 3 dias, o acesso é pausado sem apagar dados de
            imediato. Mantemos os dados por até <strong>90 dias</strong> para permitir reativação
            ou exportação; após esse período, os registros da conta podem ser removidos
            definitivamente mediante aviso prévio ao e-mail cadastrado.
          </li>
          <li>
            <strong>Após pedido expresso de exclusão da conta:</strong> confirmada a titularidade e
            concluída eventual exportação desejada por você, apagamos os dados ativos do banco
            principal em até <strong>15 dias corridos</strong>.
          </li>
          <li>
            <strong>Cópias de backup criptografado:</strong> nossos backups automáticos mantêm até{' '}
            <strong>14 dias</strong> de histórico rotativo; após a exclusão no banco principal, as
            cópias antigas expiram e são sobrescritas definitivamente ao final desse ciclo de até
            14 dias.
          </li>
          <li>
            <strong>Obrigações legais e guarda profissional:</strong> dados mínimos exigidos por
            lei (como registros fiscais ou comprovantes de cobrança da assinatura e registros de
            acesso previstos no Marco Civil da Internet) são mantidos somente pelo prazo legal.
            Lembramos que a guarda mínima de 5 anos de prontuários psicológicos (Resolução CFP nº
            001/2009) continua sendo dever do profissional após exportar seus dados.
          </li>
        </ul>
      </section>

      <section className={sectionClass}>
        <h2 className={headingClass}>7. Como pedir exclusão, exercer direitos LGPD e prazo de resposta</h2>
        <p>
          Pela LGPD (art. 18), você pode confirmar a existência de tratamento, acessar, corrigir,
          portar/exportar ou pedir a exclusão dos seus dados:
        </p>
        <ul className={listClass}>
          <li>
            <strong>Direto no sistema:</strong> você altera seus dados cadastrais e exporta toda a
            sua base (Excel e JSON completo) a qualquer hora em{' '}
            <strong>Configurações → Segurança → Meus dados</strong>.
          </li>
          <li>
            <strong>Pedido de exclusão ou atendimento LGPD:</strong> envie e-mail para{' '}
            <strong>{SITE_CONFIG.supportEmail}</strong> (usando o e-mail da sua conta para
            verificação de titularidade) ou fale pelo WhatsApp{' '}
            <strong>{SITE_CONFIG.supportWhatsAppDisplay}</strong> em horário comercial.
          </li>
          <li>
            <strong>Prazo de resposta:</strong> respondemos às solicitações em até{' '}
            <strong>5 dias úteis</strong> (e sempre dentro do limite máximo de{' '}
            <strong>15 dias</strong> previsto na LGPD).
          </li>
        </ul>
      </section>

      <section className={sectionClass}>
        <h2 className={headingClass}>8. Cookies e registros de acesso</h2>
        <ul className={listClass}>
          <li>
            <strong>Páginas públicas ({SITE_CONFIG.siteDomain}):</strong> não utilizamos cookies
            de publicidade, rastreadores de anúncios nem venda de perfil de navegação. A
            infraestrutura de hospedagem mantém registros técnicos padrão de acesso (endereço IP,
            data, hora, página solicitada e navegador) exclusivamente para segurança, prevenção a
            ataques e cumprimento do Marco Civil da Internet (Lei nº 12.965/2014).
          </li>
          <li>
            <strong>Área logada do sistema:</strong> utilizamos somente cookies e armazenamento
            local estritamente necessários para manter sua sessão autenticada, a verificação em
            duas etapas (2FA), a trava por inatividade, o Modo Privacidade e suas preferências de
            interface (tema e menu lateral).
          </li>
        </ul>
      </section>

      <section className={sectionClass}>
        <h2 className={headingClass}>9. Direito de petição à ANPD e contato</h2>
        <p>
          Se você tiver qualquer dúvida, solicitação ou reclamação sobre privacidade, fale
          diretamente com <strong>{SITE_CONFIG.responsibleName}</strong> pelo e-mail{' '}
          <strong>{SITE_CONFIG.supportEmail}</strong> ou WhatsApp{' '}
          <strong>{SITE_CONFIG.supportWhatsAppDisplay}</strong>.
        </p>
        <p>
          Sem prejuízo do contato direto conosco, todo titular de dados pessoais tem o direito de
          apresentar petição ou reclamação perante a{' '}
          <strong>Autoridade Nacional de Proteção de Dados (ANPD)</strong>, por meio dos canais
          oficiais do governo federal (<strong>gov.br/anpd</strong>).
        </p>
      </section>
    </div>
  )
}
