export type SeoGuideSlug =
  | 'agenda-para-psicologos'
  | 'receita-saude-psicologos'
  | 'prontuario-psicologico-online'
  | 'cobranca-pacientes-psicologia'

export interface SeoGuideContent {
  slug: SeoGuideSlug
  shortTitle: string
  metaTitle: string
  metaDescription: string
  eyebrow: string
  h1: string
  directAnswer: string
  painPointsTitle: string
  painPoints: string[]
  howItSolvesTitle: string
  howItSolves: {
    title: string
    text: string
  }[]
  practicalStepsTitle: string
  practicalSteps: string[]
  faq: {
    question: string
    answer: string
  }[]
  landingSectionHref: string
  landingSectionLabel: string
}

export const SEO_GUIDES: Record<SeoGuideSlug, SeoGuideContent> = {
  'agenda-para-psicologos': {
    slug: 'agenda-para-psicologos',
    shortTitle: 'Agenda do consultório sem planilha',
    metaTitle: 'Agenda para Psicólogos sem Planilha: Organização e Confirmação | GimPsique',
    metaDescription:
      'Organize a agenda do consultório de psicologia sem planilha: sessões recorrentes, lembrete 24h, confirmação em 1 clique e agendamento online. R$ 49/mês com 14 dias grátis sem cartão.',
    eyebrow: 'Agenda Clínica & Organização',
    h1: 'Como organizar a agenda do consultório de psicologia sem planilha',
    directAnswer:
      'Para sair da planilha e do caderno sem perder horários, o caminho mais simples é centralizar sessões recorrentes, lembretes automáticos, confirmação de presença e lista de espera em uma única agenda pensada para atendimento clínico — separando agendar de registrar o prontuário.',
    painPointsTitle: 'Onde a planilha e a agenda genérica costumam falhar no consultório',
    painPoints: [
      'Dois pacientes marcados no mesmo horário sem aviso ou sessão lançada fora do expediente.',
      'Esquecer de confirmar a sessão do dia seguinte e descobrir a falta minutos antes.',
      'Um horário cancelado ficar vazio porque dá trabalho procurar manualmente quem queria aquela vaga.',
      'Misturar endereço de consultório presencial, teleconsulta e duração diferente de sessão em anotações soltas.',
    ],
    howItSolvesTitle: 'Como o GimPsique organiza sua semana na prática',
    howItSolves: [
      {
        title: 'Recorrência clara e aviso de conflito',
        text: 'Ao agendar uma sessão semanal, você escolhe quantas sessões criar, vê as datas antes de salvar e recebe aviso imediato se já houver outro atendimento naquele horário ou fora do seu expediente.',
      },
      {
        title: 'Lembrete 24h por e-mail e confirmação em 1 clique',
        text: 'Um dia antes da consulta, o sistema envia um e-mail discreto sem dados clínicos com link único para o paciente confirmar presença ou pedir remarcação. Se preferir chamar no WhatsApp, o botão abre a mensagem pronta para você conferir e enviar.',
      },
      {
        title: 'Link próprio de agendamento online com privacidade',
        text: 'Você define seus dias e horários de atendimento e compartilha um link simples. O paciente enxerga apenas horários livres e nunca vê nomes ou motivos de quem já está agendado.',
      },
      {
        title: 'Lista de espera inteligente para vagas canceladas',
        text: 'Quando um horário abre, o sistema mostra quem da lista de espera combina com aquele dia e turno para você oferecer a vaga pelo WhatsApp em poucos segundos.',
      },
    ],
    practicalStepsTitle: 'Como começar sem digitar tudo do zero',
    practicalSteps: [
      'Importe sua lista de pacientes direto do Excel ou CSV com conferência automática das colunas antes de salvar.',
      'Defina seus dias e horários de atendimento, duração padrão da sessão e endereços do consultório.',
      'Crie as sessões da semana (avulsas ou recorrentes) e acompanhe no Dashboard quem já confirmou presença.',
    ],
    faq: [
      {
        question: 'Posso usar tanto para atendimento presencial quanto online?',
        answer:
          'Sim. Em cada sessão você define se o atendimento é presencial (escolhendo o endereço cadastrado) ou online, com a duração e o valor definidos para aquele paciente.',
      },
      {
        question: 'O paciente precisa criar conta para confirmar presença ou agendar?',
        answer:
          'Não. Tanto a confirmação de presença em 1 clique quanto o agendamento online funcionam direto pelo link, pedindo apenas o mínimo necessário, sem dado clínico.',
      },
    ],
    landingSectionHref: '/#agenda',
    landingSectionLabel: 'Ver a tela real da agenda na página inicial',
  },

  'receita-saude-psicologos': {
    slug: 'receita-saude-psicologos',
    shortTitle: 'Receita Saúde sem digitar um por um',
    metaTitle: 'Receita Saúde para Psicólogos: Arquivo CSV em Lote sem Digitar | GimPsique',
    metaDescription:
      'Gere o arquivo CSV em lote do Receita Saúde com os pagamentos recebidos no mês e importe no Carnê-Leão Web sem passar sua senha gov.br. R$ 49/mês com 14 dias grátis sem cartão.',
    eyebrow: 'Receita Saúde & Carnê-Leão Web',
    h1: 'Receita Saúde para psicólogos sem digitar paciente por paciente',
    directAnswer:
      'Não existe API da Receita Federal para emitir recibos do Receita Saúde automaticamente de dentro de sistemas terceiros. O caminho oficial e seguro para evitar digitar um por um é gerar um arquivo CSV no layout do Receita Saúde com os pagamentos recebidos no mês e importar esse arquivo no Carnê-Leão Web (e-CAC) usando o seu próprio login gov.br.',
    painPointsTitle: 'O que costuma atrasar o fechamento do Receita Saúde todo mês',
    painPoints: [
      'Digitar manualmente CPF, data de pagamento e valor de dezenas de sessões no fim do mês.',
      'Descobrir na hora da importação que algum paciente estava com CPF inválido ou sem CPF cadastrado.',
      'Misturar sessões ainda não pagas ou com data futura no lote oficial de recibos.',
      'Ficar em dúvida sobre quais meses já tiveram os recibos importados no Carnê-Leão Web.',
    ],
    howItSolvesTitle: 'Como o GimPsique prepara o lote do Receita Saúde',
    howItSolves: [
      {
        title: 'Arquivo CSV pronto no layout oficial (até 1.000 linhas por arquivo)',
        text: 'Você escolhe o mês e o ano no Financeiro e baixa o CSV separado por ponto e vírgula com os pagamentos efetivamente recebidos até a data atual.',
      },
      {
        title: 'Validação de CPF e filtro automático de pendências',
        text: 'O sistema valida os dígitos do CPF no cadastro do paciente. Pagamentos de pacientes sem CPF ou com data futura ficam separados em um aviso claro na tela, sem travar o restante do lote.',
      },
      {
        title: 'Nunca pede nem guarda sua senha do gov.br',
        text: 'A importação final acontece diretamente no portal oficial da Receita Federal com o seu acesso gov.br. Depois de importar, você marca o mês como emitido no GimPsique para manter o controle.',
      },
      {
        title: 'Comprovante para o paciente separado do recibo oficial',
        text: 'Você continua podendo gerar comprovantes de pagamento em PDF com sua logo e assinatura para entregar ao paciente, sem confundir com o arquivo oficial do Receita Saúde.',
      },
    ],
    practicalStepsTitle: 'Passo a passo mensal em 4 etapas',
    practicalSteps: [
      'Registre os pagamentos recebidos normalmente ao longo do mês no Financeiro do GimPsique.',
      'Abra a aba Receita Saúde, escolha o mês e confira os pagamentos prontos (e eventuais CPFs pendentes).',
      'Clique em Gerar arquivo para importar e baixe o CSV no seu computador.',
      'Entre no Carnê-Leão Web com seu gov.br, importe o arquivo na área do Receita Saúde e volte ao GimPsique para marcar o mês como emitido.',
    ],
    faq: [
      {
        question: 'O GimPsique acessa minha conta do gov.br ou emite o recibo oficial sozinho?',
        answer:
          'Não. Por segurança e por regra da própria Receita Federal, o GimPsique nunca pede sua senha do gov.br. Ele organiza os dados e gera o CSV oficial para você importar no Carnê-Leão Web.',
      },
      {
        question: 'Sessões marcadas como falta sem cobrança ou pagamentos futuros entram no arquivo?',
        answer:
          'Não. Apenas pagamentos efetivamente recebidos até a data de hoje entram no arquivo CSV do Receita Saúde.',
      },
    ],
    landingSectionHref: '/#financeiro',
    landingSectionLabel: 'Ver a tela do financeiro e Receita Saúde na página inicial',
  },

  'prontuario-psicologico-online': {
    slug: 'prontuario-psicologico-online',
    shortTitle: 'Prontuário psicológico com sigilo',
    metaTitle: 'Prontuário Psicológico Online com Segurança e Sigilo | GimPsique',
    metaDescription:
      'Prontuário psicológico online com registro separado das anotações privadas, Modo Privacidade real, tranca por inatividade e backup no seu ritmo. R$ 49/mês com 14 dias grátis sem cartão.',
    eyebrow: 'Prontuário CFP & Sigilo Profissional',
    h1: 'Prontuário psicológico online com segurança e sigilo no dia a dia',
    directAnswer:
      'Um prontuário psicológico online seguro precisa separar claramente o registro documental da sessão das anotações privadas de trabalho, isolar os dados de cada profissional no banco de dados e proteger a tela contra olhares curiosos e esquecimentos no consultório.',
    painPointsTitle: 'Riscos comuns ao guardar evoluções em arquivos soltos ou editores comuns',
    painPoints: [
      'Documentos espalhados em pastas do computador ou nuvem pessoal sem separação clara entre evolução e anotações reservadas.',
      'Tela aberta no consultório ou em atendimento compartilhado expondo nomes, queixas e valores.',
      'Sair da mesa ou do celular por alguns minutos e deixar o prontuário destrancado na tela.',
      'Ficar sem cópia de segurança atualizada dos próprios registros quando precisa trocar de aparelho.',
    ],
    howItSolvesTitle: 'Como o GimPsique cuida do sigilo na prática',
    howItSolves: [
      {
        title: 'Registro da sessão separado das anotações privadas',
        text: 'No prontuário do paciente, o registro documental (Resolução CFP nº 001/2009) fica em campo distinto das anotações privadas de uso exclusivo do profissional. Você pode salvar aos poucos, sem obrigar preenchimento imediato.',
      },
      {
        title: 'Modo Privacidade real (não só visual)',
        text: 'Com um clique ou atalho, nomes, queixas e valores são substituídos por marcadores neutros em toda a interface, evitando que informações sensíveis apareçam na tela ou no código da página enquanto outra pessoa está por perto.',
      },
      {
        title: 'Tranca automática por inatividade e 2FA opcional',
        text: 'Você escolhe trancar a tela automaticamente após 5, 10, 15 ou 30 minutos sem uso. Ao digitar sua senha novamente, volta exatamente para a tela e o texto onde estava, sem perder o que digitou. Também é possível ativar verificação em duas etapas (2FA).',
      },
      {
        title: 'Isolamento por conta e backup no seu ritmo',
        text: 'Cada psicólogo ou psicóloga acessa exclusivamente os próprios pacientes (isolamento por dono no banco de dados) e escolhe de quanto em quanto tempo baixar ou receber seu backup completo.',
      },
    ],
    practicalStepsTitle: 'Como usar o prontuário com tranquilidade na rotina clínica',
    practicalSteps: [
      'Agende a sessão normalmente — a tela de agendamento pede só o básico, sem misturar registro clínico.',
      'A partir do dia da consulta, registre a evolução da sessão e, se quiser, suas anotações privadas separadas dentro do prontuário.',
      'Use o apoio de IA para rascunhar documentos quando quiser: você lê, ajusta e só salva se aprovar.',
    ],
    faq: [
      {
        question: 'A IA envia ou salva algum documento clínico automaticamente?',
        answer:
          'Nunca. A IA ajuda a estruturar o rascunho a partir do que você escreve. Você lê, edita o que quiser e só salva se aprovar.',
      },
      {
        question: 'Se eu cancelar a assinatura, perco meus prontuários?',
        answer:
          'Não. Seus dados continuam sendo seus e podem ser exportados em Excel ou JSON (portabilidade LGPD) quando você precisar.',
      },
    ],
    landingSectionHref: '/#prontuario',
    landingSectionLabel: 'Ver a tela do prontuário e privacidade na página inicial',
  },

  'cobranca-pacientes-psicologia': {
    slug: 'cobranca-pacientes-psicologia',
    shortTitle: 'Cobrar paciente sem constrangimento',
    metaTitle: 'Como Cobrar Pacientes na Psicologia sem Constrangimento | GimPsique',
    metaDescription:
      'Organize pagamentos pendentes e envie cobrança gentil com sua Chave Pix pronta no WhatsApp ou por e-mail sem constrangimento. R$ 49/mês com 14 dias grátis sem cartão.',
    eyebrow: 'Financeiro & Cobrança Gentil',
    h1: 'Como cobrar pacientes na psicologia sem constrangimento',
    directAnswer:
      'Cobrar sem desconforto fica muito mais leve quando o processo é previsível, educado e separado do momento da sessão: em vez de cobrar de improviso, você acompanha apenas sessões realizadas em aberto e envia um lembrete padronizado e respeitoso com valor e Chave Pix.',
    painPointsTitle: 'Por que a cobrança manual costuma gerar desgaste no vínculo terapêutico',
    painPoints: [
      'Misturar sessões futuras ou faltas não cobradas com valores realmente em aberto e acabar cobrando errado.',
      'Passar dias pensando em como escrever uma mensagem educada sem parecer ríspido ou invasivo.',
      'Esquecer quando foi o último lembrete enviado e cobrar duas vezes a mesma sessão.',
      'Pacientes com combinado diferente (como pagamento mensal) precisarem de exceção manual toda semana.',
    ],
    howItSolvesTitle: 'Como a cobrança gentil funciona no GimPsique',
    howItSolves: [
      {
        title: 'Lista clara só do que realmente está pendente',
        text: 'O financeiro separa recebido, pendente de sessões já realizadas e previsão de sessões futuras. Faltas sem cobrança, sessões canceladas e atendimentos isentos nunca entram na lista de cobrança.',
      },
      {
        title: 'Mensagem educada com sua Chave Pix já preenchida',
        text: 'Você personaliza o texto uma vez (com nome, data, valor e Chave Pix). Quando uma sessão realizada passa do prazo escolhido (padrão de 3 dias), o botão abre o WhatsApp com tudo escrito para você conferir e enviar — nada sai pelo WhatsApp sem você clicar.',
      },
      {
        title: 'Opção por e-mail e respeito ao intervalo entre avisos',
        text: 'Se preferir, você também pode ativar o lembrete por e-mail. O sistema respeita o intervalo mínimo entre cobranças (padrão de 7 dias), registra a data no histórico e para imediatamente quando o pagamento é marcado como recebido.',
      },
      {
        title: 'Desligue a cobrança gentil para pacientes específicos',
        text: 'Para quem combinou acertar no fim do mês ou tem acordo diferenciado, basta desligar a cobrança gentil na ficha daquele paciente.',
      },
    ],
    practicalStepsTitle: 'Como deixar sua cobrança organizada em poucos minutos',
    practicalSteps: [
      'Cadastre sua Chave Pix e revise o texto padrão da cobrança gentil nas Configurações.',
      'Defina após quantos dias da sessão realizada o lembrete aparece e o intervalo mínimo entre envios.',
      'Acompanhe a lista de pendências no Financeiro, envie pelo WhatsApp com 1 clique e confirme o recebimento para emitir o comprovante em PDF.',
    ],
    faq: [
      {
        question: 'O sistema envia mensagens de cobrança sozinho pelo meu WhatsApp?',
        answer:
          'Não. No WhatsApp o GimPsique prepara o texto pronto e abre a conversa para você revisar e apertar enviar. O envio automático existe apenas como opção por e-mail, se você ativar.',
      },
      {
        question: 'Posso emitir comprovante de pagamento logo depois que o paciente pagar?',
        answer:
          'Sim. Assim que a sessão é marcada como paga, você pode gerar o comprovante em PDF com sua logo, assinatura e dados do atendimento.',
      },
    ],
    landingSectionHref: '/#financeiro',
    landingSectionLabel: 'Ver o financeiro e cobrança gentil na página inicial',
  },
}

export const SEO_GUIDES_LIST: SeoGuideContent[] = [
  SEO_GUIDES['agenda-para-psicologos'],
  SEO_GUIDES['receita-saude-psicologos'],
  SEO_GUIDES['prontuario-psicologico-online'],
  SEO_GUIDES['cobranca-pacientes-psicologia'],
]
