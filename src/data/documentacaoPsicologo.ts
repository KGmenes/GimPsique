import type { DocAssunto, DocHistoricoItem } from '@/data/documentacaoSistema'

/**
 * GUIA DE USO DO GIMPSIQUE PARA PSICÓLOGOS (PORTUGUÊS SIMPLES)
 *
 * REGRAS INEGOCIÁVEIS:
 * - Visível para psicólogos, psicólogos de clínica, secretárias e colaboradores.
 * - ZERO assunto de bastidor (nunca citar painel interno, cobrança de plataforma,
 *   descontos, pausar/desligar acessos, infraestrutura ou termos de programação).
 * - ZERO travessão.
 */

export const DOC_HISTORICO_PSICOLOGO: DocHistoricoItem[] = [
  {
    versao: '1.11',
    data: '31/12/2026',
    titulo: 'Página Pública do Psicólogo e acabamento calmo',
    resumo:
      'Agora você pode ligar sua página pública própria em gimpsique.com.br/seu-nome com foto, nome, CRP, especialidades, apresentação curta, cidade ou atendimento online e botão de agendar, além de novas caixas de seleção e transições suaves no sistema.',
    assuntoId: 'pagina-publica-psicologo',
  },
  {
    versao: '1.10',
    data: '24/12/2026',
    titulo: 'Relatório do Mês',
    resumo:
      'Nova tela Relatório do Mês com resumo do mês fechado, acesso aos meses anteriores e valores sempre separados entre Recebido, A receber e Vencido.',
    assuntoId: 'relatorio-mensal',
  },
  {
    versao: '1.8',
    data: '21/12/2026',
    titulo: 'Clínica com vários psicólogos e secretária',
    resumo:
      'Menu Clínica / Equipe para trabalhar em equipe com acesso individual, sigilo absoluto de prontuários, agenda compartilhada opcional e 1 acesso de secretária gratuito por clínica.',
    assuntoId: 'clinica-equipe',
  },
  {
    versao: '1.6',
    data: '21/12/2026',
    titulo: 'Tutorial do primeiro acesso',
    resumo:
      'Guia passo a passo no primeiro acesso com opção de pular, continuar de onde parou e rever quando quiser nas Configurações.',
    assuntoId: 'personalizacao-seguranca',
  },
  {
    versao: '1.3',
    data: '19/12/2026',
    titulo: 'Mundo da Psicologia',
    resumo:
      'Nova aba de notícias e artigos de psicologia de fontes oficiais e gratuitas, com aviso discreto quando há novidades.',
    assuntoId: 'mundo-da-psicologia',
  },
]

export const DOC_ASSUNTOS_PSICOLOGO: DocAssunto[] = [
  {
    id: 'visao-geral',
    numero: '01',
    categoria: 'Começando',
    titulo: 'Visão geral do GimPsique',
    resumo:
      'Como o GimPsique organiza seu consultório em um só lugar, com plano único de R$ 49/mês e 14 dias grátis sem cartão.',
    oQueE:
      'O GimPsique reúne agenda, cadastro de pacientes, prontuário com sigilo, financeiro, recibos, Receita Saúde, Cantinho Lúdico e página pública do profissional em um único sistema pensado para a rotina clínica.',
    comoFunciona: [
      'Ao criar sua conta, você recebe 14 dias grátis com tudo liberado, sem precisar cadastrar cartão.',
      'Após o período de teste, o plano único custa R$ 49,00 por mês, sem fidelidade e sem multa de cancelamento.',
      'Se decidir sair, você pode baixar uma cópia completa de todos os seus dados antes de encerrar em Configurações > Segurança.',
      'Cada profissional enxerga somente os próprios pacientes, sessões, prontuários e lançamentos financeiros.',
    ],
    logicaPorTras:
      'Manter um plano simples e direto evita surpresas e deixa você focar no atendimento, com autonomia total sobre as suas informações.',
    nuncaPodeAcontecer: [
      'Cobrar cartão de crédito durante os 14 dias grátis.',
      'Misturar pacientes, prontuários ou financeiro entre profissionais diferentes.',
      'Impedir você de exportar os próprios dados antes de cancelar.',
    ],
    palavrasChave: ['visao geral', 'plano', 'preco', '49', 'teste gratis', '14 dias', 'cancelar'],
  },
  {
    id: 'agenda',
    numero: '02',
    categoria: 'Agenda',
    titulo: 'Agenda, consultórios, agendamento online, lembretes e lista de espera',
    resumo:
      'Atendimento presencial e online, vários endereços de consultório, link de agendamento, confirmação de presença, lembretes e lista de espera.',
    oQueE:
      'Central de horários do seu consultório para marcar sessões avulsas ou fixas, reduzir faltas e preencher horários vagos com rapidez.',
    comoFunciona: [
      'Em Configurações > Consultório / Endereços, cadastre um ou mais locais presenciais e marque qual é o principal.',
      'Na Agenda ou pelo botão Nova Sessão, escolha paciente, data, horário, duração, modalidade (presencial ou online), valor e, se desejar, repetição semanal.',
      'Em Configurações > Agenda, você define seus dias e horários de atendimento e pode ligar seu link de agendamento online para compartilhar com pacientes.',
      'Pelo link de agendamento, o paciente vê apenas horários livres (nunca vê nomes de outros pacientes) e informa apenas nome e telefone. A solicitação chega como Aguardando confirmação para você aprovar ou recusar.',
      'Lembretes automáticos por e-mail saem 24 horas antes da sessão para pacientes com e-mail cadastrado, levando o link de confirmação de presença em 1 clique.',
      'No WhatsApp o envio não é automático: ao clicar em Lembrar no WhatsApp, o sistema abre seu WhatsApp com a mensagem pronta para você revisar e enviar.',
      'Na Lista de Espera, cadastre interessados por turno ou dia preferido. Quando uma vaga abrir, o sistema avisa quem combina para você oferecer no WhatsApp.',
    ],
    logicaPorTras:
      'Confirmar presença com um toque e oferecer vagas canceladas para quem já espera reduz faltas e horários vazios sem depender de planilhas.',
    nuncaPodeAcontecer: [
      'Enviar mensagem de WhatsApp sozinho sem você conferir e clicar em enviar.',
      'Mostrar nome de outro paciente ou dado clínico na página de agendamento online.',
      'Enviar lembrete para sessão cancelada, com falta ou já realizada.',
    ],
    palavrasChave: [
      'agenda',
      'agendamento online',
      'consultorio',
      'endereco',
      'confirmacao de presenca',
      'lembrete',
      'whatsapp',
      'lista de espera',
    ],
  },
  {
    id: 'sessoes-indicadores-declaracao',
    numero: '03',
    categoria: 'Atendimento',
    titulo: 'Sessões futuras, indicadores emocionais e declaração de comparecimento',
    resumo:
      'Agendar pede só o básico; indicadores emocionais entram no prontuário a partir do dia da consulta e declaração só após sessão realizada.',
    oQueE:
      'Separa o momento de agendar uma consulta do momento de registrar o atendimento clínico, deixando a rotina mais leve e fiel ao que realmente aconteceu.',
    comoFunciona: [
      'Ao criar ou editar uma sessão futura, o sistema pede apenas o básico do agendamento: paciente, dia, horário, duração, modalidade, endereço (se presencial), valor, repetição e lembrete.',
      'Os indicadores emocionais (como humor e ansiedade) aparecem somente dentro do prontuário do paciente, liberados a partir do dia da consulta.',
      'Você pode preencher o registro aos poucos e deixar qualquer indicador em branco: campo vazio continua vazio e nunca vira zero nos gráficos.',
      'Se uma sessão já registrada for remarcada, nada do que você anotou se perde.',
      'A declaração de comparecimento só pode ser emitida para sessões marcadas como Realizada.',
    ],
    logicaPorTras:
      'Agendar com poucos campos agiliza o dia a dia, e liberar indicadores apenas no dia da consulta evita registros irreais em datas futuras.',
    nuncaPodeAcontecer: [
      'Preencher indicador emocional com zero ou nota inventada quando você deixou em branco.',
      'Emitir declaração de comparecimento para sessão futura, cancelada ou com falta.',
      'Mostrar indicadores emocionais para o paciente no link de agendamento.',
    ],
    palavrasChave: [
      'sessao futura',
      'indicadores emocionais',
      'humor',
      'ansiedade',
      'declaracao de comparecimento',
    ],
  },
  {
    id: 'pacientes-prontuario-sigilo',
    numero: '04',
    categoria: 'Clínica e Sigilo',
    titulo: 'Pacientes, prontuário com sigilo, anotações privadas e Modo Privacidade',
    resumo:
      'Cadastro completo, evolução separada das anotações pessoais e botão que oculta nomes e valores da tela com um clique.',
    oQueE:
      'Espaço seguro para acompanhar a história clínica de cada paciente, mantendo evolução documental e anotações pessoais sempre separadas.',
    comoFunciona: [
      'Em Pacientes, use a lupa para buscar por nome, queixa ou telefone, expanda o resumo rápido direto na lista ou abra o prontuário completo.',
      'Dentro do prontuário, a Evolução da Sessão fica separada das Anotações Privadas (estas servem só para seu apoio de trabalho e nunca entram em documentos entregues ao paciente).',
      'Ative o Modo Privacidade pelo botão no topo da tela ou pelo atalho Ctrl + Shift + P sempre que alguém estiver por perto ou quando for compartilhar a tela.',
      'Com o Modo Privacidade ligado, nomes, queixas, valores e descrições reais ficam ocultos em todas as telas.',
    ],
    logicaPorTras:
      'Respeitar o sigilo profissional desde o desenho das telas protege seus pacientes tanto no armazenamento quanto no uso diário do consultório.',
    nuncaPodeAcontecer: [
      'Outra conta, colega de clínica ou secretária visualizar seu prontuário ou suas anotações privadas.',
      'Incluir anotações privadas em PDF entregue ao paciente.',
      'Vazar nome real do paciente na tela enquanto o Modo Privacidade estiver ligado.',
    ],
    palavrasChave: [
      'pacientes',
      'prontuario',
      'evolucao',
      'anotacoes privadas',
      'modo privacidade',
      'sigilo',
    ],
  },
  {
    id: 'financeiro-recibos-receita-saude',
    numero: '05',
    categoria: 'Financeiro',
    titulo: 'Financeiro, cobrança gentil, recibos e Receita Saúde',
    resumo:
      'Controle mensal sem planilha, cobrança educada com sua Chave Pix, comprovante em PDF e arquivo pronto para o Carnê-Leão Web.',
    oQueE:
      'Organiza tudo o que entrou, o que falta receber de sessões realizadas e prepara o arquivo mensal do Receita Saúde sem pedir sua senha do gov.br.',
    comoFunciona: [
      'No Financeiro, acompanhe receitas, despesas e pendências mês a mês, com resumo rápido e opção de abrir detalhes quando precisar.',
      'Na Cobrança Gentil (configurada em Configurações > Financeiro / Pix), você escolhe após quantos dias da sessão quer lembrar, o intervalo entre lembretes, sua Chave Pix e o texto educado.',
      'Ao clicar em Cobrar no WhatsApp, o sistema abre a mensagem pronta e pergunta na volta se você realmente enviou antes de registrar no histórico.',
      'Quando o pagamento é confirmado, você pode emitir o comprovante em PDF com sua marca e assinatura.',
      'Na aba Receita Saúde, escolha o mês e gere o arquivo pronto para importar no Carnê-Leão Web (e-CAC) usando seu próprio acesso gov.br. Pagamentos sem CPF cadastrado ou com data futura ficam separados em avisos claros.',
    ],
    logicaPorTras:
      'Separar recebimentos reais de previsões futuras traz clareza financeira, e preparar o arquivo do Receita Saúde poupa horas de digitação sem nunca tocar na sua senha gov.br.',
    nuncaPodeAcontecer: [
      'Pedir ou guardar sua senha do gov.br.',
      'Incluir pagamento com data futura ou paciente sem CPF no arquivo do Receita Saúde.',
      'Registrar cobrança como enviada sem você confirmar que enviou.',
    ],
    palavrasChave: [
      'financeiro',
      'cobranca gentil',
      'pix',
      'recibo',
      'comprovante',
      'receita saude',
      'carne-leao',
      'gov.br',
    ],
  },
  {
    id: 'relatorio-mensal',
    numero: '06',
    categoria: 'Financeiro',
    titulo: 'Relatório do Mês',
    resumo:
      'Resumo automático do mês fechado com sessões, pacientes novos, faltas, cancelamentos e valores sempre separados.',
    oQueE:
      'Uma visão calma do mês que terminou, com acesso a todos os meses anteriores já fechados e apenas números reais do seu consultório.',
    comoFunciona: [
      'No começo de cada mês, um aviso discreto no Dashboard avisa que o resumo do mês fechado está pronto.',
      'Você vê separadamente sessões realizadas, pacientes novos, faltas e cancelamentos, além de uma comparação simples com o mês anterior quando houver registros.',
      'Os valores financeiros ficam sempre separados em Recebido, A receber e Vencido, usando exatamente os mesmos números do seu Financeiro.',
      'Se você corrigir algum lançamento antigo depois que o mês fechou, o relatório mostra que foi atualizado.',
    ],
    logicaPorTras:
      'Acompanhar a evolução do consultório em números reais, sem nomes de pacientes na tela e sem jargão complicado, ajuda na organização do mês seguinte.',
    nuncaPodeAcontecer: [
      'Somar valores a receber ou vencidos junto do valor já recebido.',
      'Exibir nomes de pacientes no Relatório do Mês.',
      'Inventar números em meses sem registros.',
    ],
    palavrasChave: [
      'relatorio do mes',
      'mes fechado',
      'recebido',
      'a receber',
      'vencido',
      'faltas',
      'cancelamentos',
    ],
  },
  {
    id: 'pagina-publica-psicologo',
    numero: '07',
    categoria: 'Divulgação',
    titulo: 'Página Pública do Psicólogo',
    resumo:
      'Sua página de apresentação opcional em gimpsique.com.br/seu-nome com foto, nome, CRP, especialidades, apresentação curta e botão de agendar.',
    oQueE:
      'Um cartão de apresentação público e opcional dentro do GimPsique para você compartilhar no Instagram, no WhatsApp ou com quem quiser conhecer seu trabalho.',
    comoFunciona: [
      'Em Configurações > Página Pública do Psicólogo, escolha seu endereço (ex.: gimpsique.com.br/seu-nome), escreva sua apresentação curta, marque suas especialidades, informe cidade ou bairro e escolha atendimento online e/ou presencial.',
      'Seu nome completo e seu número de CRP são obrigatórios na página pública.',
      'Se outro profissional já usa o mesmo endereço, o sistema coloca um número no final sozinho, sem atrapalhar o endereço de quem já tinha.',
      'O botão Agendar consulta leva direto para o seu agendamento online quando ele estiver ligado.',
      'Endereço de casa nunca aparece. Se quiser mostrar o endereço completo de um consultório cadastrado, só aparece se você marcar essa opção de propósito.',
      'Para tirar a página do ar, é só desligar nas Configurações: ela sai do ar na hora.',
    ],
    logicaPorTras:
      'Dar a você um link profissional rápido no celular e fácil de compartilhar, mantendo separação total entre o que você quer divulgar e o que é sigiloso no seu consultório.',
    nuncaPodeAcontecer: [
      'Aparecer qualquer dado de paciente, agenda interna, prontuário ou financeiro na página pública.',
      'Publicar a página sem nome completo e CRP preenchidos.',
      'Exibir endereço de casa ou endereço completo sem você escolher isso de forma clara.',
      'Prometer cura, resultado, promoção ou depoimento inventado.',
    ],
    palavrasChave: [
      'pagina publica',
      'perfil publico',
      'meu link',
      'divulgacao',
      'crp',
      'especialidades',
      'agendar consulta',
    ],
  },
  {
    id: 'importar-exportar-backup',
    numero: '08',
    categoria: 'Seus Dados',
    titulo: 'Importar pacientes, exportar tudo e fazer backup',
    resumo:
      'Traga pacientes de planilhas, baixe todos os seus dados quando quiser e escolha a frequência do seu backup.',
    oQueE:
      'Ferramentas para começar rápido sem redigitar tudo e manter cópias seguras das suas informações sob seu controle.',
    comoFunciona: [
      'Em Pacientes > Importar pacientes, envie sua planilha (Excel ou CSV), confira a prévia das colunas e escolha se quer pular ou atualizar contatos repetidos.',
      'Em Configurações > Segurança, você pode baixar uma cópia completa dos seus pacientes, sessões e financeiro a qualquer momento clicando em Fazer backup agora.',
      'Na mesma tela, escolha de quanto em quanto tempo quer ser lembrado ou receber seu backup (todo dia, a cada 3, 7, 15 ou 30 dias, ou só manual).',
    ],
    logicaPorTras:
      'Os dados do seu consultório pertencem a você: importar sem dor de cabeça e exportar com um clique garantem tranquilidade e liberdade.',
    nuncaPodeAcontecer: [
      'Travar toda a importação por causa de uma única linha incompleta.',
      'Impedir o download completo dos seus dados.',
    ],
    palavrasChave: ['importar', 'planilha', 'excel', 'exportar', 'backup', 'meus dados'],
  },
  {
    id: 'cantinho-ludico',
    numero: '09',
    categoria: 'Recursos Lúdicos',
    titulo: 'Cantinho Lúdico (jogos calmos)',
    resumo:
      'Três jogos calmos para crianças e adolescentes, com opção de usar na sessão ou enviar o link para fazer em casa sem login.',
    oQueE:
      'Espaço com três jogos tranquilos e previsíveis (Detetives das Emoções, Minha Rotina Meu Caminho e Memória em Missão), pensados com cuidado inclusive para público com TEA.',
    comoFunciona: [
      'No menu Cantinho Lúdico, escolha um dos três jogos e a dificuldade desejada.',
      'Para jogar durante a consulta, clique em Jogar para abrir em tela limpa, com som desligado por padrão e botão de sair sempre visível.',
      'Para enviar para casa, clique em Copiar link (fazer em casa): a família abre sem precisar criar conta e sem ver nenhum dado do consultório ou do prontuário.',
      'No final da página, você também pode enviar uma sugestão de jogo personalizado para conversar sem compromisso.',
    ],
    logicaPorTras:
      'Um ambiente visual calmo, sem ranking, sem cronômetro agressivo e sem barulho inesperado apoia atividades lúdicas respeitando o ritmo de cada criança.',
    nuncaPodeAcontecer: [
      'Mostrar nome de paciente, prontuário ou dado do consultório no link enviado para casa.',
      'Prometer tratamento, diagnóstico ou cura pelos jogos.',
    ],
    palavrasChave: ['cantinho ludico', 'jogos', 'tea', 'crianca', 'adolescente', 'fazer em casa'],
  },
  {
    id: 'assistente-ia-documentos',
    numero: '10',
    categoria: 'Apoio na Escrita',
    titulo: 'Documentos e materiais com ajuda de IA',
    resumo:
      'Rascunhos de documentos clínicos, mapas mentais e folhas de exercício para casa, sempre revisados por você antes de salvar.',
    oQueE:
      'Um apoio para rascunhar documentos do paciente (como planos terapêuticos, evoluções, mapas mentais e tarefas de casa) que você edita livremente antes de aprovar.',
    comoFunciona: [
      'Abra o perfil do paciente e entre em Assistente IA & Documentos ou Materiais do Paciente.',
      'Informe o tema e o estilo desejado e clique em gerar. Enquanto prepara o rascunho, o botão mostra o andamento sem travar a tela.',
      'Leia tudo com atenção, faça os ajustes que achar necessários e só salve ou baixe em PDF/imagem depois de aprovar.',
      'A tela mostra quantas gerações ainda restam no mês (o contador zera todo dia 1º) e falhas de conexão nunca descontam do seu saldo.',
    ],
    logicaPorTras:
      'Economizar tempo na escrita de apoio mantendo 100% da decisão clínica e da palavra final nas mãos do psicólogo.',
    nuncaPodeAcontecer: [
      'Salvar ou enviar qualquer texto para o paciente sem sua revisão e confirmação.',
      'Descontar do seu saldo mensal quando houver falha na geração.',
    ],
    palavrasChave: ['ia', 'documentos', 'mapa mental', 'folha de exercicio', 'rascunho', 'materiais'],
  },
  {
    id: 'thami-suporte',
    numero: '11',
    categoria: 'Ajuda no Sistema',
    titulo: 'Thami, sua ajudante dentro do GimPsique',
    resumo:
      'Chat interno de ajuda para tirar dúvidas, ver resumos da sua agenda e do seu financeiro e agilizar tarefas sempre pedindo seu sim.',
    oQueE:
      'Assistente de suporte disponível no botão Falar com a Thami para orientar passo a passo no uso do sistema e ajudar na rotina da agenda e do financeiro.',
    comoFunciona: [
      'Clique em Falar com a Thami em qualquer tela interna para fazer uma pergunta ou usar os atalhos prontos.',
      'Você pode pedir o resumo da sua agenda (hoje, semana ou um dia específico), horários livres, lista de espera e resumo do seu financeiro.',
      'Também pode pedir para marcar, remarcar ou cancelar uma sessão, ou registrar um pagamento recebido: a Thami confere conflitos, mostra o resumo completo e só salva depois do seu sim.',
      'A Thami nunca envia WhatsApp ou e-mail sozinha: quando prepara uma mensagem, entrega o botão pronto para você conferir.',
    ],
    logicaPorTras:
      'Ter ajuda prática na hora da dúvida poupa tempo no dia a dia sem perder a segurança da confirmação manual antes de qualquer alteração.',
    nuncaPodeAcontecer: [
      'Gravar, alterar ou cancelar qualquer sessão ou pagamento sem o seu sim explícito.',
      'Inventar sessões, horários ou valores que não existem na sua agenda ou no seu financeiro.',
      'Dar diagnóstico ou opinião sobre caso clínico.',
    ],
    palavrasChave: ['thami', 'ajuda', 'suporte', 'chat', 'resumo', 'marcar consulta'],
  },
  {
    id: 'personalizacao-seguranca',
    numero: '12',
    categoria: 'Personalização e Proteção',
    titulo: 'Personalização, tutorial, menu recolhível e segurança da conta',
    resumo:
      'Cores, tema claro ou escuro, tamanho da letra, menu recolhível, tutorial do primeiro acesso, tranca automática e verificação em duas etapas.',
    oQueE:
      'Ajustes para deixar o GimPsique com a cara do seu consultório e proteger sua tela e sua conta no computador e no celular.',
    comoFunciona: [
      'Em Configurações > Consultório / Endereços, personalize sua cor principal, escolha tema claro ou escuro dentro do sistema, tamanho da letra, logo e nome do consultório.',
      'No computador, você pode recolher o menu lateral para ganhar espaço; no celular, abra pelo botão no canto superior esquerdo ou arrastando da borda esquerda.',
      'Se quiser rever o guia inicial de 8 passos, clique em Ver o tutorial de novo nas Configurações.',
      'Em Configurações > Segurança, escolha o tempo da tranca automática por inatividade (5, 10, 15 ou 30 minutos, ou desligado), a opção de sair automaticamente após um tempo maior parado e a verificação em duas etapas com aplicativo autenticador no celular.',
    ],
    logicaPorTras:
      'Trancar a tela quando você se afasta do computador evita olhares curiosos sem perder o texto que você estava escrevendo.',
    nuncaPodeAcontecer: [
      'Perder o que você estava digitando quando a tela tranca por inatividade e você volta com a senha.',
      'Trancar a tela no meio de um jogo do Cantinho Lúdico.',
    ],
    palavrasChave: [
      'personalizacao',
      'cor',
      'tema escuro',
      'menu',
      'tutorial',
      'tranca',
      'inatividade',
      'seguranca',
      'duas etapas',
    ],
  },
  {
    id: 'mundo-da-psicologia',
    numero: '13',
    categoria: 'Comunidade e Equipe',
    titulo: 'Mundo da Psicologia e Clínica / Equipe',
    resumo:
      'Notícias de fontes oficiais de psicologia dentro do sistema e trabalho em equipe na clínica mantendo sigilo absoluto dos prontuários.',
    oQueE:
      'Reúne o jornalzinho interno com notícias confiáveis da área (Mundo da Psicologia) e a gestão de clínicas com vários psicólogos e 1 secretária gratuita.',
    comoFunciona: [
      'No menu Mundo da Psicologia, leia resumos curtos de notícias oficiais e estudos da psicologia e clique para ler a matéria completa no site original. Um pontinho discreto avisa só quando há novidade.',
      'No menu Clínica / Equipe, uma clínica pode convidar psicólogos (cada um com login e senha próprios, R$ 49/mês por psicólogo ativo) e 1 secretária ou recepção sem custo extra.',
      'Cada psicólogo da clínica vê somente os próprios pacientes, prontuários e financeiro. Colegas, responsável pela clínica e secretária nunca veem prontuário alheio.',
      'A agenda compartilhada só funciona se a clínica e cada psicólogo escolherem liberar, no nível desejado (só horários ocupados e livres, ou agenda completa sem prontuário).',
      'Se um psicólogo sair da clínica, todos os pacientes, prontuários e histórico dele continuam 100% com ele.',
    ],
    logicaPorTras:
      'Permitir trabalho em equipe organizado e leitura atualizada da área sem abrir mão do sigilo profissional nem da autonomia de cada psicólogo.',
    nuncaPodeAcontecer: [
      'Qualquer pessoa da clínica ou da recepção visualizar prontuário de outro psicólogo.',
      'Compartilhar a mesma senha entre profissionais.',
      'Apagar os pacientes ou prontuários de um psicólogo quando ele sai da clínica.',
    ],
    palavrasChave: [
      'mundo da psicologia',
      'noticias',
      'clinica',
      'equipe',
      'secretaria',
      'agenda compartilhada',
    ],
  },
]
