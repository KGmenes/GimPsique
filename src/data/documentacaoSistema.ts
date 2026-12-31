/**
 * DOCUMENTAÇÃO COMPLETA DO SISTEMA — GIMPSIQUE
 * Versão: 1.10 | Data: 24/12/2026
 *
 * REGRAS INEGOCIÁVEIS:
 * - Visível APENAS para o administrador principal (Kevin) e colaboradores expressamente autorizados.
 * - NUNCA incluir senhas, chaves, tokens, códigos de recuperação, dados de pacientes ou dados de psicólogos.
 * - Só documentar o que existe e funciona hoje; o que ainda não existe entra marcado como "Ainda não existe".
 * - Sempre atualizar JUNTO com o Manual da Thami (src/data/thamiManual.mjs) e o Cartão de Novidades.
 */

export const DOC_VERSION = '1.11'
export const DOC_DATE = '31/12/2026'

export interface DocHistoricoItem {
  versao: string
  data: string
  titulo: string
  resumo: string
  assuntoId: string
}

export interface DocAssunto {
  id: string
  numero: string
  categoria: string
  titulo: string
  resumo: string
  oQueE: string
  comoFunciona: string[]
  logicaPorTras: string
  nuncaPodeAcontecer: string[]
  pendenciasOuLimites?: string[]
  palavrasChave: string[]
}

export const DOC_HISTORICO: DocHistoricoItem[] = [
  {
    versao: '1.11',
    data: '31/12/2026',
    titulo: 'Página Pública do Psicólogo (opt-in) e acabamento calmo',
    resumo:
      'Cada psicólogo pode ligar sua página pública própria em gimpsique.com.br/seu-nome com foto, nome, CRP obrigatório, especialidades, apresentação curta, cidade/online e botão de agendar ligado ao agendamento online existente, com desligamento imediato, proteção de endereço repetido e moderação no admin.',
    assuntoId: 'pagina-publica-psicologo',
  },
  {
    versao: '1.10',
    data: '24/12/2026',
    titulo: 'Relatório do Mês para o psicólogo e páginas públicas de confiança',
    resumo:
      'Nova tela Relatório do Mês (acesso a meses fechados, aviso discreto no começo do mês, sessões/faltas/cancelamentos separados, dinheiro separado em Recebido, A receber e Vencido com a mesma regra do Financeiro, sem IA, sem nomes de pacientes e aviso quando lançamento antigo for corrigido após fechamento) + páginas públicas /termos, /privacidade, /seguranca e /quem-faz no sitemap.',
    assuntoId: 'relatorio-mensal',
  },
  {
    versao: '1.8',
    data: '21/12/2026',
    titulo: 'Clínica com vários psicólogos (R$ 49/acesso) e 1 secretária grátis',
    resumo:
      'Menu Clínica / Equipe com convites individuais (login próprio), sigilo absoluto de prontuários, agenda compartilhada opcional, 1 secretária gratuita por clínica (agenda + pagamentos, zero prontuário), cobrança centralizada ou compartilhada, saída preservando 100% dos dados do psicólogo e Admin com cartões de clínica + botão Afiliados (+) + link de redefinição de senha.',
    assuntoId: 'clinicas-multiplos-acessos',
  },
  {
    versao: '1.7',
    data: '21/12/2026',
    titulo: 'Proteção por inatividade reforçada no admin e logout automático opcional',
    resumo:
      'Conta admin agora tranca em 5 min (aviso em 4 min), desloga de vez em 10 min parados exigindo login + 2FA do começo e encerra a sessão ao fechar o navegador. Psicólogos ganharam opção opcional de deslogar de vez por inatividade em Configurações > Segurança.',
    assuntoId: 'seguranca-conta-2fa',
  },
  {
    versao: '1.6',
    data: '21/12/2026',
    titulo: 'Tutorial do primeiro acesso e progresso do cadastro',
    resumo:
      'Guia curto de 8 passos no primeiro login (com pular, voltar, progresso salvo por conta e botão "Ver o tutorial de novo" em Configurações) + cartão discreto de progresso do cadastro no Dashboard e avisos contextuais.',
    assuntoId: 'onboarding-tutorial',
  },
  {
    versao: '1.5',
    data: '20/12/2026',
    titulo: 'Documentação completa do sistema e Cibersegurança',
    resumo:
      'Nova área restrita em Configurações com todos os assuntos explicados em português simples, busca por palavra, PDF por assunto, PDF completo e PDF separado de cibersegurança.',
    assuntoId: 'ciberseguranca',
  },
  {
    versao: '1.4',
    data: '20/12/2026',
    titulo: 'Redundância, backup fora do Neon e Vigia de quedas',
    resumo:
      'Cópia criptografada diária (03h) fora do banco principal (até 14 cópias), restauração testada em branch isolado, vigia de 4 serviços com aviso anti-spam e Plano B escrito.',
    assuntoId: 'redundancia-backup-plano-b',
  },
  {
    versao: '1.3',
    data: '19/12/2026',
    titulo: 'Mundo da Psicologia',
    resumo:
      'Novo jornalzinho interno abaixo do Cantinho Lúdico com 22 fontes oficiais gratuitas (CFP, CRPs, universidades, agências públicas, SciELO e APA), pontinho vermelho e moderação no admin.',
    assuntoId: 'mundo-da-psicologia',
  },
  {
    versao: '1.2',
    data: '19/12/2026',
    titulo: 'Manual único da Thami v1.2 e correção ESM',
    resumo:
      'Manual unificado da Thami, resumos da agenda e financeiro, ações com confirmação antes de gravar, limite diário no admin e correção do import ESM no servidor.',
    assuntoId: 'thami-suporte',
  },
  {
    versao: '1.1',
    data: '15/12/2026',
    titulo: 'Menu recolhível, configurações em acordeão e novidades',
    resumo:
      'Organização geral do sistema, menu lateral recolhível, configurações em seções, card de novidades por versão e múltiplos endereços de consultório.',
    assuntoId: 'personalizacao-menu',
  },
]

export const DOC_ASSUNTOS_SISTEMA: DocAssunto[] = [
  {
    id: 'visao-geral',
    numero: '01',
    categoria: 'Base',
    titulo: 'Visão geral, preço e teste grátis',
    resumo: 'O que é o GimPsique, quem usa, plano único de R$ 49/mês e 14 dias grátis sem cartão.',
    oQueE:
      'O GimPsique é um sistema web completo para psicólogos e psicólogas organizarem agenda, pacientes, prontuário com sigilo, financeiro, recibos, Receita Saúde e recursos bônus em um só lugar.',
    comoFunciona: [
      'O profissional cria a conta direto na página de vendas e entra imediatamente com 14 dias grátis, sem pedir cartão de crédito.',
      'Ao final do período de teste, a assinatura mensal é de R$ 49,00/mês em plano único com tudo liberado (Pix, cartão de crédito ou boleto pelo Asaas).',
      'Não há fidelidade nem multa de cancelamento: o profissional pode exportar todos os dados antes de sair.',
      'O endereço oficial é https://www.gimpsique.com.br (raiz sem www redireciona para www).',
    ],
    logicaPorTras:
      'Um plano único simples reduz atrito comercial e evita que o profissional precise escolher entre pacotes confusos. O teste sem cartão gera confiança e deixa o produto se provar no uso real.',
    nuncaPodeAcontecer: [
      'Anunciar R$ 97/mês, plano anual ou quantidade diferente de 14 dias grátis em qualquer tela.',
      'Pedir cartão de crédito durante os 14 dias de teste.',
      'Apagar os dados do profissional automaticamente quando o teste vence ou em atraso de pagamento.',
    ],
    palavrasChave: ['preco', 'plano', '49', '14 dias', 'gratis', 'teste', 'assinatura', 'visao geral'],
  },
  {
    id: 'agenda',
    numero: '02',
    categoria: 'Rotina Clínica',
    titulo: 'Agenda, endereços, link público, lembretes e lista de espera',
    resumo:
      'Atendimento presencial e online, vários endereços, agendamento online, confirmação em 1 clique, lembrete por e-mail e WhatsApp manual assistido.',
    oQueE:
      'A agenda centraliza horários presenciais e online, detecta conflitos, envia lembretes por e-mail e facilita o contato pelo WhatsApp, além de oferecer link público de agendamento e lista de espera inteligente.',
    comoFunciona: [
      'Em Configurações > Consultório/Endereços, o profissional cadastra um ou mais endereços de atendimento presencial.',
      'Em Configurações > Agenda, define dias, expediente, duração padrão e liga/desliga o link público (/agendar/slug).',
      'No link público, o paciente vê apenas horários livres (sem ver nomes ou dados de ninguém), informa só nome e telefone e a sessão entra como "Aguardando confirmação".',
      'O lembrete automático sai somente por e-mail (24h antes da sessão, se ativado e se o paciente tiver e-mail), levando o link único de confirmação em 1 clique (/confirmar/codigo).',
      'No WhatsApp, o botão oficial abre o wa.me com a mensagem pronta e o link de confirmação. O profissional apenas confere e aperta enviar.',
      'Na lista de espera, o profissional cadastra interessados (nome, telefone e preferência de turno). Quando uma vaga abre, o sistema avisa quem combina e monta o convite pronto no WhatsApp.',
    ],
    logicaPorTras:
      'Automação por e-mail tem custo previsível e zero risco de bloqueio de conta. No WhatsApp, manter o envio manual assistido respeita o controle do profissional e evita custos e riscos de API oficial neste estágio.',
    nuncaPodeAcontecer: [
      'Prometer ou disparar envio automático oficial no WhatsApp.',
      'Mostrar nome de paciente, queixa, valor ou dado clínico no link público de agendamento ou no link de confirmação.',
      'Duplicar agendamento no mesmo horário sem avisar conflito.',
      'Enviar lembrete para sessão cancelada, com falta ou já realizada.',
    ],
    pendenciasOuLimites: [
      'Ainda não existe: envio automático oficial pela API paga do WhatsApp.',
    ],
    palavrasChave: ['agenda', 'horario', 'endereco', 'agendamento online', 'confirmacao', 'lembrete', 'email', 'whatsapp', 'lista de espera', 'recorrencia'],
  },
  {
    id: 'sessoes-indicadores-declaracao',
    numero: '03',
    categoria: 'Rotina Clínica',
    titulo: 'Agendar sessão futura, indicadores emocionais e declaração',
    resumo:
      'Separação entre agendar e atender: sessão futura pede só o básico; indicadores e declaração são liberados no momento certo.',
    oQueE:
      'O sistema separa o ato de agendar uma consulta do registro clínico dela. Assim, o agendamento é rápido e o prontuário nunca recebe dado inventado ou prematuro.',
    comoFunciona: [
      'Ao criar ou editar uma sessão futura, o formulário pede só o básico: paciente, data, hora, duração, presencial/online, endereço (se presencial), valor, repetição, confirmação e lembrete.',
      'Indicadores emocionais (humor, ansiedade e emoções predominantes) aparecem apenas dentro do registro da sessão no prontuário, liberados a partir do dia da consulta.',
      'Indicador não preenchido fica vazio de verdade: gráficos e resumos ignoram o vazio e não tratam como zero.',
      'É possível salvar a evolução aos poucos e remarcar uma sessão sem perder nenhum dado preenchido.',
      'Declaração de comparecimento só pode ser emitida depois que a sessão foi realizada, com escolha explícita da sessão realizada, gênero correto e logo completa.',
    ],
    logicaPorTras:
      'Evita distorcer gráficos clínicos com zeros artificiais, reduz o trabalho na hora de agendar e impede a emissão acidental de declaração para consulta que ainda não aconteceu.',
    nuncaPodeAcontecer: [
      'Gravar zero ou valor do meio automaticamente em humor ou ansiedade.',
      'Pedir indicador emocional ao agendar sessão futura.',
      'Emitir declaração de comparecimento para sessão futura, cancelada ou com falta.',
    ],
    palavrasChave: ['sessao', 'futura', 'humor', 'ansiedade', 'indicador', 'declaracao', 'comparecimento'],
  },
  {
    id: 'pacientes-prontuario-sigilo',
    numero: '04',
    categoria: 'Sigilo e Clínica',
    titulo: 'Pacientes, prontuário, anotações privadas e Modo Privacidade',
    resumo: 'Gestão de fichas, CPF validado, evolução separada das notas pessoais e ocultação real de texto na tela.',
    oQueE:
      'Cada profissional mantém o cadastro e o prontuário dos próprios pacientes com separação clara entre evolução documental oficial e anotações privadas de trabalho.',
    comoFunciona: [
      'Cadastro de paciente valida dígitos verificadores do CPF (quando preenchido), bloqueia data de nascimento no futuro e pede confirmação para datas extremas.',
      'No perfil do paciente, o registro oficial (evolução CFP) fica separado das anotações privadas, que nunca entram em exportações para o paciente.',
      'Ao inativar um paciente com sessões futuras, o sistema pergunta o que fazer com essas sessões e valores a receber, e nunca apaga histórico passado.',
      'O Modo Privacidade remove nomes, queixas, valores, descrições financeiras e códigos de recibo reais do texto exibido no navegador, substituindo por marcadores até ser desligado.',
    ],
    logicaPorTras:
      'Atende à realidade do consultório onde a tela pode ser vista por terceiros ou em chamadas, mantendo separação ética entre registro documental e anotações pessoais.',
    nuncaPodeAcontecer: [
      'Um psicólogo visualizar paciente ou prontuário de outro.',
      'O administrador principal ver conteúdo de prontuário, evolução ou anotações privadas.',
      'Manter nome ou queixa real legível no DOM quando o Modo Privacidade estiver ligado.',
    ],
    palavrasChave: ['paciente', 'prontuario', 'cfp', 'anotacao privada', 'modo privacidade', 'sigilo', 'cpf', 'inativar'],
  },
  {
    id: 'financeiro-recibos-receita-saude',
    numero: '05',
    categoria: 'Financeiro',
    titulo: 'Financeiro, cobrança gentil, recibos e Receita Saúde',
    resumo: 'Controle sem planilha, moeda brasileira, recibos versionados e geração em lote CSV para o Carnê-Leão Web.',
    oQueE:
      'O módulo financeiro separa o que realmente entrou, o que falta receber de sessões realizadas/cobradas e a previsão de sessões futuras, além de gerar recibos e o arquivo mensal do Receita Saúde.',
    comoFunciona: [
      'Sessões marcadas como Falta ou Cancelada não entram no "A receber", a menos que o profissional marque explicitamente "Cobrar esta falta".',
      'Valores seguem formato brasileiro (ex.: 1.234,56 vira R$ 1.234,56).',
      'Cobrança gentil aparece após X dias de atraso (padrão 3 dias) com botão do WhatsApp usando a Chave Pix configurada; só registra como enviada se o profissional confirmar que enviou.',
      'Recibo só pode ser emitido para sessão paga, com texto fiel ao fato (realizada, falta cobrada ou pagamento antecipado) e marcação de retificação se reemitido após edição.',
      'Na aba Receita Saúde, o sistema lista só pagamentos efetivamente recebidos até hoje de pacientes com CPF válido e gera CSV (ponto e vírgula, até 1.000 linhas por arquivo) para importar no Carnê-Leão Web.',
    ],
    logicaPorTras:
      'Não existe API pública da Receita Federal para emitir Receita Saúde direto pelo sistema. Por isso o caminho oficial, gratuito e seguro é o CSV em lote importado com o gov.br do próprio profissional.',
    nuncaPodeAcontecer: [
      'Pedir ou guardar senha do gov.br ou de banco.',
      'Incluir pagamento com data futura ou paciente sem CPF no arquivo do Receita Saúde.',
      'Apagar receita silenciosamente ao cancelar uma sessão já paga.',
      'Cobrar novamente antes do intervalo configurado ou de paciente com cobrança desligada.',
    ],
    pendenciasOuLimites: [
      'Ainda não existe: emissão automática direta na Receita Federal (inexiste API oficial para terceiros).',
    ],
    palavrasChave: ['financeiro', 'cobranca gentil', 'recibo', 'receita saude', 'csv', 'carne leao', 'gov.br', 'pix', 'falta'],
  },
  {
    id: 'importar-exportar-backup',
    numero: '06',
    categoria: 'Dados e Autonomia',
    titulo: 'Importar pacientes, exportar tudo e backup do psicólogo',
    resumo: 'Migração de planilhas CSV/Excel com conferência prévia e backup completo no intervalo escolhido.',
    oQueE:
      'Permite trazer pacientes de outro sistema sem redigitar e levar todos os dados embora quando o profissional quiser (autonomia e LGPD).',
    comoFunciona: [
      'Em Pacientes > Importar pacientes, aceita .csv, .xlsx e .xls, reconhece colunas automaticamente e mostra tela de conferência antes de gravar.',
      'Permite escolher entre pular pacientes repetidos (padrão) ou atualizar os existentes; linhas com erro são puladas e listadas em português simples sem travar a importação.',
      'Nenhum arquivo de importação fica guardado no servidor depois de processado.',
      'Em Configurações > Segurança, o profissional escolhe o intervalo de backup (todo dia, 3, 7, 15, 30 dias ou só manual), baixa Excel completo ou JSON (LGPD) e vê aviso calmo se atrasar.',
    ],
    logicaPorTras:
      'Reduz a barreira de entrada para quem migra de planilha e garante que ninguém fique preso ao sistema: os dados pertencem ao psicólogo.',
    nuncaPodeAcontecer: [
      'Duplicar paciente na importação sem escolha explícita do profissional.',
      'Guardar a planilha enviada no servidor após a importação.',
      'Exibir erro técnico cru em inglês para o usuário final.',
    ],
    palavrasChave: ['importar', 'excel', 'csv', 'xlsx', 'exportar', 'backup', 'lgpd', 'json'],
  },
  {
    id: 'cantinho-ludico',
    numero: '07',
    categoria: 'Recursos Bônus',
    titulo: 'Cantinho Lúdico (3 jogos calmos)',
    resumo: 'Três jogos calmos para criança e adolescente (incluindo foco em TEA) com link para fazer em casa sem login.',
    oQueE:
      'Um conjunto de três jogos calmos e acessíveis: Detetives das Emoções, Minha Rotina Meu Caminho e Memória em Missão, disponíveis na sessão e por link público para fazer em casa.',
    comoFunciona: [
      'No menu Cantinho Lúdico, o profissional escolhe a dificuldade e joga na sessão (em tela limpa, sem menu distraindo) ou copia o link para enviar para casa.',
      'O link público abre direto no navegador da família sem pedir conta, sem pedir dado da criança e sem mostrar nenhum dado do psicólogo ou paciente.',
      'Som vem desligado por padrão, sem ranking, sem punição e com botão de sair sempre visível.',
      'No rodapé da página há campo para pedir ideia de jogo personalizado, que vai direto para o painel do admin.',
    ],
    logicaPorTras:
      'Oferece um recurso acolhedor e prático para o trabalho lúdico respeitando a regra de zero coleta de dados de menores em links públicos.',
    nuncaPodeAcontecer: [
      'Exibir nome de paciente, prontuário ou dado da conta do psicólogo no link público.',
      'Salvar progresso da criança no link público.',
      'Prometer tratamento, melhora, cura ou diagnóstico.',
    ],
    palavrasChave: ['cantinho ludico', 'jogos', 'tea', 'crianca', 'adolescente', 'link publico', 'detetives', 'rotina', 'memoria'],
  },
  {
    id: 'assistente-ia-documentos',
    numero: '08',
    categoria: 'Inteligência Artificial',
    titulo: 'Documentos e materiais com IA',
    resumo: 'Rascunhos clínicos e materiais do paciente com limite mensal padrão de 10 gerações e revisão obrigatória.',
    oQueE:
      'Apoia o profissional na criação de rascunhos de evolução CFP, plano terapêutico, atividades, mapas mentais e folhas de exercício para casa.',
    comoFunciona: [
      'Dentro da ficha do paciente, o profissional escolhe o tipo de documento/material, informa o tema ou tópicos e clica para gerar.',
      'Enquanto gera, aparece barra de progresso com "Gerando..." e apenas o botão que iniciou fica travado (não perde o texto digitado).',
      'Todo rascunho passa pela revisão e edição do profissional antes de salvar ou exportar em PDF/PNG.',
      'O limite mensal padrão é de 10 gerações por conta (renovando todo dia 1º), configurável no admin. Erros da API não descontam do limite.',
    ],
    logicaPorTras:
      'Separar a cota mensal de geração de documentos da cota diária da Thami mantém o custo da API de IA previsível mesmo com crescimento de contas.',
    nuncaPodeAcontecer: [
      'Salvar ou enviar conteúdo gerado por IA sem aprovação do profissional.',
      'Descontar do limite mensal quando a chamada da IA falhar.',
      'Expor a chave da API de IA no frontend.',
    ],
    palavrasChave: ['ia', 'documentos', 'mapa mental', 'folha de exercicio', 'limite mensal', '10 geracoes', 'materiais'],
  },
  {
    id: 'thami-suporte',
    numero: '09',
    categoria: 'Inteligência Artificial',
    titulo: 'Thami: IA de suporte interno',
    resumo: 'Manual único, ajuda passo a passo, resumos de agenda/financeiro, ações com confirmação ("sim") e limite diário.',
    oQueE:
      'A Thami é a assistente feminina de suporte do GimPsique. Lê o manual único (src/data/thamiManual.mjs), tira dúvidas do sistema, consulta dados do próprio profissional e executa ações simples na agenda e no financeiro somente após confirmação explícita.',
    comoFunciona: [
      'Responde dúvidas de uso direto a partir do manual único, com passos curtos e sem inventar recursos.',
      'Faz resumos diretos via SQL (sem enviar dados clínicos para a IA) usando as mesmas regras da Agenda (semana de segunda a domingo, conferida com o painel e mostrando horários livres quando vazia), do Financeiro e do Dashboard (conferindo recebido + pendente e soma de devedores), lista de espera e preparação de lembrete/cobrança.',
      'Marca (conferindo conflito na agenda real antes do resumo, perguntando o que falta uma coisa de cada vez, incluindo online ou presencial, e mostrando o resumo completo antes do "sim"), remarca e cancela sessão (desambiguando data/hora quando há mais de uma ativa) e registra pagamento, sempre pedindo "sim" antes de gravar, mantendo histórico de conversa e ações salvo por psicólogo (RLS).',
      'Possui limite diário por conta (padrão 20 mensagens/dia), editável e monitorado no painel do admin.',
    ],
    logicaPorTras:
      'Centralizar todo o conhecimento da Thami em um único arquivo evita contradições. Resolver consultas e ações via SQL direto usando as mesmas regras do Financeiro protege o sigilo e garante números consistentes.',
    nuncaPodeAcontecer: [
      'Inventar sessões, nomes de pacientes, horários ou números financeiros quando não há dados no banco.',
      'Montar resumo de agendamento em horário já ocupado sem avisar conflito antes.',
      'Apagar paciente, prontuário ou registro financeiro pelo chat.',
      'Enviar WhatsApp ou e-mail sozinha.',
      'Acessar dado de outro psicólogo ou revelar segredos internos.',
      'Gravar sessão ou pagamento sem o "sim" explícito do profissional.',
    ],
    palavrasChave: ['thami', 'suporte', 'manual', 'limite diario', 'confirmacao', 'sim'],
  },
  {
    id: 'personalizacao-menu',
    numero: '10',
    categoria: 'Interface',
    titulo: 'Personalização visual e menu recolhível',
    resumo: 'Logo, nome da clínica, 6 paletas de cores, tema claro/escuro interno e barra lateral recolhível.',
    oQueE:
      'Permite adaptar o visual do consultório e dos documentos emitidos sem perder a consistência da marca GimPsique.',
    comoFunciona: [
      'Em Configurações > Perfil, o profissional escolhe uma das 6 cores prontas, tema claro ou escuro (só dentro do sistema), logo (quadrada ou redonda) e nome da clínica.',
      'A personalização aparece no topo do menu, nos recibos, nas declarações, nos materiais PDF e na página pública de agendamento.',
      'A barra lateral recolhe para apenas ícones no computador (lembra a escolha ao recarregar) e abre/fecha no celular pelo botão no topo ou gesto suave da borda esquerda.',
    ],
    logicaPorTras:
      'Usar uma paleta curada de 6 cores garante contraste legível em todos os componentes e evita combinações quebradas.',
    nuncaPodeAcontecer: [
      'Esconder completamente a marca discreta GimPsique no rodapé do menu ou dos PDFs.',
      'Abrir a página pública de vendas em modo escuro sozinha por causa do aparelho do visitante.',
      'Exibir "PSICOLOGIA" embaixo da marca GimPsique (o certo é sempre "SISTEMA PARA PSICÓLOGOS").',
    ],
    palavrasChave: ['personalizacao', 'logo', 'cor', 'tema escuro', 'menu recolhivel', 'sidebar'],
  },
  {
    id: 'seguranca-conta-2fa',
    numero: '11',
    categoria: 'Segurança',
    titulo: 'Tranca por inatividade, 2FA e saída de emergência do dono',
    resumo: 'Proteção de tela configurável, verificação em duas etapas e recuperação do admin fora do sistema.',
    oQueE:
      'Camadas práticas para proteger contas em computadores compartilhados e blindar o acesso administrativo principal.',
    comoFunciona: [
      'Em Configurações > Segurança, o psicólogo escolhe trancar a tela após 5, 10, 15 (padrão) ou 30 minutos parado, ou desligar. Avisa 1 minuto antes e adia enquanto um jogo do Cantinho Lúdico estiver aberto.',
      'Também em Configurações > Segurança, o psicólogo pode ativar a opção de deslogar de vez após um tempo maior parado (15, 30, 60 ou 120 minutos, ou desligado por padrão), salva no servidor por conta.',
      'Para desbloquear da tranca, digita a senha da conta e volta exatamente para a tela e o texto onde estava.',
      'Na conta admin principal (obrigatório, sem opção de desligar): 5 minutos sem mexer tranca a tela (com aviso curto 1 minuto antes); 10 minutos sem mexer desloga de vez da máquina exigindo e-mail, senha e 2FA do começo; fechar e reabrir o navegador ou voltar com a sessão vencida encerra o acesso automaticamente (cookie HttpOnly de sessão + validade de 10 minutos de inatividade no servidor).',
      'Verificação em duas etapas (2FA) via aplicativo autenticador (TOTP 6 dígitos, 30s) com 8 códigos de recuperação de uso único é opcional para psicólogos e obrigatória para o admin principal.',
      'Saída de emergência do dono: existe um procedimento manual documentado fora do sistema (em docs/RESET_EMERGENCIA_2FA_ADMIN.md) para resetar o 2FA direto no banco caso o dono perca o aparelho e os códigos de recuperação, registrando o evento no log de acesso do admin.',
    ],
    logicaPorTras:
      'A combinação de tranca de tela (5 min) + logout completo (10 min ou ao fechar o navegador) + 2FA em cookie HttpOnly de sessão validado com tempo de ociosidade no servidor garante que uma conta admin esquecida aberta nunca fique exposta.',
    nuncaPodeAcontecer: [
      'Guardar ou exibir segredo de 2FA depois de ativado.',
      'Permitir que uma sessão admin sem 2FA validado ou com mais de 10 minutos de inatividade acesse /api/admin.',
      'Permitir desligar a tranca ou o deslogar automático na conta admin.',
      'Documentar qualquer senha, segredo TOTP ou código de recuperação neste texto.',
    ],
    palavrasChave: ['tranca', 'inatividade', '2fa', 'duas etapas', 'totp', 'qr', 'emergencia', 'admin'],
  },
  {
    id: 'vitrine-digital-seedmkt',
    numero: '12',
    categoria: 'Parcerias e Extras',
    titulo: 'Vitrine Digital e SeedMKT: Anúncios',
    resumo: 'Páginas internas para registrar interesse sem compromisso, sem prometer preço, prazo ou resultado.',
    oQueE:
      'Áreas internas (só para quem está logado) onde o psicólogo pode demonstrar interesse em serviços sob medida (site próprio, landing page, aplicativo) ou gestão de anúncios.',
    comoFunciona: [
      'Ambas aparecem no menu lateral com selo "Em breve".',
      'Ao clicar em "Quero saber mais", o interesse é salvo no banco (visível só no admin do Kevin) sem duplicar pedido repetido e abre o WhatsApp oficial com mensagem pronta sem nenhum dado de paciente.',
    ],
    logicaPorTras:
      'Permite validar demanda real dentro do próprio público do GimPsique sem poluir a página de vendas pública nem assumir compromissos antecipados.',
    nuncaPodeAcontecer: [
      'Prometer prazo, preço não aprovado ou garantia de pacientes novos.',
      'Enviar dado de paciente na mensagem de interesse.',
    ],
    palavrasChave: ['vitrine digital', 'seedmkt', 'anuncios', 'site proprio', 'em breve'],
  },
  {
    id: 'paginas-publicas-seo',
    numero: '13',
    categoria: 'Divulgação',
    titulo: 'Páginas públicas de conteúdo e como o Google enxerga',
    resumo: 'Página de vendas + 4 guias públicos indexáveis; toda área logada, prontuário e admin ficam invisíveis ao Google.',
    oQueE:
      'Conjunto de páginas públicas claras para que psicólogos encontrem o GimPsique no Google sem precisar já conhecer a marca.',
    comoFunciona: [
      'Apenas 5 endereços entram no sitemap.xml e podem ser indexados: /, /agenda-para-psicologos, /receita-saude-psicologos, /prontuario-psicologico-online e /cobranca-pacientes-psicologia.',
      'Endereço principal único em www.gimpsique.com.br, com dados estruturados honestos (R$ 49/mês e 14 dias grátis sem cartão, sem avaliações inventadas).',
      'Todo o restante (área logada, /admin, prontuários, /agendar/*, /confirmar/*, /jogos/*) envia meta noindex, nofollow e fica fora do sitemap.',
    ],
    logicaPorTras:
      'Garante presença orgânica legítima em busca por problema real sem jamais expor nenhuma tela interna ou dado de usuário em buscadores.',
    nuncaPodeAcontecer: [
      'Indexar área logada, admin, prontuário ou dado de paciente.',
      'Inventar depoimentos, notas, estrelas ou número de usuários.',
      'Prometer posição garantida no Google.',
    ],
    palavrasChave: ['seo', 'google', 'sitemap', 'robots', 'noindex', 'paginas publicas', 'landing'],
  },
  {
    id: 'mundo-da-psicologia',
    numero: '14',
    categoria: 'Recursos Bônus',
    titulo: 'Mundo da Psicologia (jornalzinho interno)',
    resumo: 'Notícias oficiais e pesquisas gratuitas (22 fontes), leitura interna, aviso de idioma e pontinho vermelho por conta.',
    oQueE:
      'Área de leitura interna abaixo do Cantinho Lúdico que reúne notas de conselhos, reportagens universitárias, artigos SciELO e notícias da APA direto das fontes oficiais gratuitas.',
    comoFunciona: [
      'Atualiza automaticamente via RSS/Atom oficial até poucas vezes por dia (intervalo de 6h com trava no banco, sem custo novo e sem IA).',
      'Exibe carrossel no topo, filtros simples (somente assuntos que têm notícia) e cartões com ou sem imagem real entregue pela fonte.',
      'Ao clicar, abre resumo curto dentro do sistema com um único botão para a matéria completa na fonte original; matérias da APA mantêm título/resumo em inglês com aviso.',
      'O pontinho vermelho acende só para notícia publicada depois da última abertura da aba (a carga inicial não acende para ninguém) e fica salvo por psicólogo.',
      'No Admin > Mundo da Psicologia, o Kevin vê se alguma fonte parou (e desde quando) e pode tirar qualquer notícia do ar na hora para todos.',
    ],
    logicaPorTras:
      'Mantém o profissional atualizado em um único lugar sem gastar cota de IA, sem raspar sites na marra e sem misturar nenhum dado de paciente.',
    nuncaPodeAcontecer: [
      'Usar IA para resumir ou traduzir notícias.',
      'Copiar matéria inteira dentro do sistema.',
      'Acender o pontinho vermelho para notícias antigas da primeira carga.',
    ],
    pendenciasOuLimites: [
      'Ainda não existe: cron sub-dia pago na Vercel (atualização usa gatilho server-side de 6h).',
      'Ainda não existe: tradução automática de notícias internacionais da APA.',
    ],
    palavrasChave: ['mundo da psicologia', 'jornal', 'noticias', 'rss', 'scielo', 'cfp', 'apa', 'pontinho vermelho'],
  },
  {
    id: 'redundancia-backup-plano-b',
    numero: '15',
    categoria: 'Operação e Continuidade',
    titulo: 'Redundância, backup fora do banco, vigia e Plano B',
    resumo: 'Backup criptografado diário às 03h (até 14 cópias fora do Neon), restauração testada, vigia de 4 serviços e Plano B.',
    oQueE:
      'Conjunto de proteções operacionais sem custo mensal novo para manter o GimPsique preparado caso site, banco, e-mail ou pagamento sofra queda.',
    comoFunciona: [
      'Todos os dias às 03:00 (Brasília), o sistema compacta e criptografa (AES-256-GCM) todas as tabelas do schema public e salva no armazenamento privado Vercel Blob (região São Paulo, fora do Neon), mantendo até 14 cópias recentes.',
      'Em Administração > Backup e Vigia, o administrador acompanha o histórico, dispara cópia manual e baixa a cópia mais recente pelo backend autenticado.',
      'Restauração testada de verdade em 20/12/2026 em branch temporário isolado (41 tabelas, 627 registros, 0 divergências, 1,9 s).',
      'O vigia automático (.github/workflows/vigia-gimpsique.yml + /api/backup-email?health=1) verifica site, banco, e-mail (Resend) e pagamento (Asaas) a cada 30 minutos e avisa o Kevin somente na queda, na volta ao normal ou a cada 6h (anti-spam).',
      'Guias completos prontos em docs/operacao/: backup-e-restauracao.md, plano-b-quedas.md e segunda-casa-standby.md (Cloudflare Pages preparada sem custo, nada contratado).',
    ],
    logicaPorTras:
      'Manter cópia fora do fornecedor do banco e monitorar fora da Vercel elimina pontos únicos de falha sem aumentar o custo mensal.',
    nuncaPodeAcontecer: [
      'Registrar ou exibir a chave de criptografia do backup em documentação, código ou logs.',
      'Subir backup de banco (mesmo criptografado) em repositório público do GitHub.',
      'Contratar segunda casa ou plano pago sem aprovação expressa do Kevin com o preço na frente dele.',
    ],
    pendenciasOuLimites: [
      'Requer cadastro manual da variável secreta BACKUP_ENCRYPTION_KEY na Vercel para iniciar os envios automáticos das 03h.',
      'A segunda casa (Cloudflare Pages) está apenas preparada em documento, e não foi ligada com custo.',
    ],
    palavrasChave: ['redundancia', 'backup', 'aes', 'blob', 'vigia', 'plano b', 'queda', 'restauracao', 'segunda casa'],
  },
  {
    id: 'assinatura-asaas-cancelamento',
    numero: '16',
    categoria: 'Financeiro SaaS',
    titulo: 'Assinatura pelo Asaas, pagamento e cancelamento',
    resumo: 'Fluxo de checkout, liberação automática via webhook, tolerância sem apagar dados e cancelamento simples.',
    oQueE:
      'Gerencia a cobrança mensal de R$ 49,00/mês dos psicólogos para o GimPsique por meio do Asaas (Pix, cartão de crédito e boleto).',
    comoFunciona: [
      'Quando o psicólogo clica em "Assinar agora", o servidor (/api/assinatura-checkout) cria o checkout no Asaas aplicando eventual desconto concedido pelo admin.',
      'Quando o pagamento confirma, o Asaas avisa /api/asaas-webhook (validado por token secreto) e o sistema estende o acesso (paid_until) automaticamente, registrando o evento na conta.',
      'No cancelamento, não há multa nem fidelidade; os dados permanecem exportáveis antes de encerrar.',
    ],
    logicaPorTras:
      'Terceirizar cobrança para o Asaas evita guardar dados de cartão no GimPsique e automatiza a liberação de acesso sem depender de aprovação manual.',
    nuncaPodeAcontecer: [
      'Guardar número de cartão de crédito ou CVV no banco do GimPsique.',
      'Aceitar chamada de webhook sem validar o token secreto.',
      'Expor o CPF pessoal do dono na página de pagamento se houver opção de ocultar / usar chave Pix aleatória.',
    ],
    palavrasChave: ['asaas', 'webhook', 'assinatura', 'pagamento', 'cancelamento', 'pix', 'boleto', 'cartao'],
  },
  {
    id: 'painel-admin-kevin',
    numero: '17',
    categoria: 'Administração',
    titulo: 'Painel administrativo do Kevin (cada aba e botão)',
    resumo: 'Explicação simples de todas as abas do /admin e o que cada botão altera, sempre sem ler prontuários.',
    oQueE:
      'Área restrita ao administrador principal (e colaboradores limitados apenas às permissões concedidas) para gerenciar contas, cobranças SaaS, limites de IA, suporte e operação.',
    comoFunciona: [
      'Psicólogos e Clínicas: clínicas aparecem agrupadas no cartão da dona da clínica (com quantidade de afiliados, valor total já com desconto, situação do pagamento e botão "Afiliados (+)" abrindo cada acesso com desconto por clínica ou por acesso, pausar, desligar e "Enviar link pra redefinir a senha" sem nunca ver/trocar a senha na mão). Psicólogos individuais continuam aparecendo como antes, com busca por clínica ou psicólogo no topo.',
      'Financeiro SaaS: mensalidades, baixas manuais e recibos das assinaturas pagas ao GimPsique.',
      'Uso de IA & Thami: limites padrão globais e contadores de uso mensal por conta.',
      'Sugestões / Pedidos de Jogos / SeedMKT / Vitrine Digital: leitura e atualização de status das solicitações enviadas pelos psicólogos.',
      'Mundo da Psicologia: saúde das 22 fontes, botão de atualizar agora e tirar/restaurar notícias manualmente.',
      'Backup e Vigia: estado dos 4 serviços, histórico de backups fora do Neon, executar backup agora e baixar cópia mais recente.',
      'Novidades / Versão: publicar o cartão de novidades que aparece uma vez para cada psicólogo no próximo login.',
      'Colaboradores, Acessos Admin e Auditoria: gestão de colaboradores (jamais com acesso igual ao dono), logs de login com 2FA e trilha de ações administrativas.',
    ],
    logicaPorTras:
      'Centralizar controles operacionais no /admin com trilha de auditoria reduz necessidade de mexer direto no banco de dados no dia a dia.',
    nuncaPodeAcontecer: [
      'Um colaborador receber o mesmo papel ou poder que o super_admin.',
      'O painel admin exibir conteúdo de prontuários, evoluções ou anotações privadas dos pacientes.',
    ],
    palavrasChave: ['admin', 'kevin', 'abas', 'botoes', 'colaborador', 'auditoria', 'liberar dias', 'desconto'],
  },
  {
    id: 'arquitetura-por-baixo',
    numero: '18',
    categoria: 'Operação e Continuidade',
    titulo: 'Como o sistema é feito por baixo (português simples)',
    resumo: 'Onde o site mora, onde ficam os dados, fluxo do pagamento e o primeiro passo se algo parar.',
    oQueE:
      'Um mapa simples de toda a estrutura do GimPsique para que qualquer decisão operacional seja tomada com clareza, mesmo sem jargão técnico.',
    comoFunciona: [
      'Site e funções de servidor (API): moram na Vercel (projeto gim-psique, domínio www.gimpsique.com.br, limite atual de 12/12 funções serverless e 2 crons diários no plano Hobby).',
      'Banco de dados e login: moram no Neon PostgreSQL (região sa-east-1, São Paulo) com isolamento por linha (RLS) e autenticação Better Auth.',
      'Backup fora do banco: mora no Vercel Blob Privado (gru1, São Paulo).',
      'E-mail transacional: enviado pelo Resend (lembretes, confirmação de e-mail, backup por e-mail e alertas de queda).',
      'IA: Google Gemini acessado exclusivamente pelo backend (chave nunca vai para o navegador).',
      'Pagamento: Asaas conectado via API e webhook. Quando alguém paga, o Asaas avisa o servidor → o servidor valida o token → estende o acesso no Neon → registra no histórico.',
      'Se algo parar: siga o Plano B do assunto 15 (ou docs/operacao/plano-b-quedas.md).',
    ],
    logicaPorTras:
      'Usar serviços gerenciados com cota gratuita generosa mantém o custo fixo baixíssimo no começo e facilita escalar quando o número de assinantes crescer.',
    nuncaPodeAcontecer: [
      'Colocar chave de API secreta (Gemini, Resend, Asaas, banco ou backup) no código do frontend.',
      'Criar um 13º arquivo dentro de api/ enquanto estiver no plano Hobby da Vercel.',
    ],
    palavrasChave: ['arquitetura', 'vercel', 'neon', 'resend', 'asaas', 'gemini', 'onde fica', 'como funciona'],
  },
  {
    id: 'onboarding-tutorial',
    numero: '19',
    categoria: 'Experiência Inicial',
    titulo: 'Tutorial do primeiro acesso e avisos gentis de cadastro',
    resumo: 'Guia de 8 passos no primeiro login, progresso salvo por psicólogo, barra de cadastro pronto no Dashboard e avisos contextuais.',
    oQueE:
      'Acompanha o profissional nos primeiros minutos no GimPsique sem vídeo pesado, sem travar a tela e sem bloquear nenhuma função.',
    comoFunciona: [
      'No primeiro login, abre um cartão guiado de 8 passos apontando para as telas reais (cadastro, consultório/endereços, horários e agendamento online, primeiro paciente, primeira sessão e confirmação de presença, financeiro e cobrança gentil, Cantinho Lúdico, Thami e Mundo da Psicologia).',
      'O progresso (status e passo atual) fica salvo por psicólogo na tabela psicologo_onboarding (RLS por dono), permitindo pular e continuar depois mesmo trocando de aparelho.',
      'Em Configurações existe o botão "Ver o tutorial de novo" para reabrir o guia a qualquer momento.',
      'No Dashboard, um cartão fixo e discreto calcula o percentual pronto do cadastro em 6 itens reais (perfil básico, consultório/endereço, horários e valor padrão, Chave Pix, primeiro paciente e primeira sessão), mostrando por que cada item importa e botão direto para resolver.',
      'Ao chegar em 100%, mostra uma confirmação curta e some após ser dispensada.',
      'Se faltar algo que impede uma função (ex.: dias/horários para o agendamento online ou Chave Pix na cobrança gentil), o aviso aparece na hora e no lugar certo.',
    ],
    logicaPorTras:
      'Reduz abandono nos primeiros dias de teste grátis mostrando valor rápido sem interromper o trabalho com pop-ups invasivos.',
    nuncaPodeAcontecer: [
      'Bloquear o uso do sistema ou abrir janela a cada clique.',
      'Cobrir o botão da Thami ou aparecer no meio de um jogo do Cantinho Lúdico.',
      'Prometer envio automático oficial de WhatsApp em qualquer passo do tutorial.',
      'Misturar o progresso de onboarding entre contas de psicólogos.',
    ],
    palavrasChave: ['tutorial', 'primeiro acesso', 'onboarding', 'progresso', 'cadastro', 'pular', 'rever'],
  },
  {
    id: 'clinicas-multiplos-acessos',
    numero: '20',
    categoria: 'Clínicas e Equipes',
    titulo: 'Clínica com vários psicólogos (R$ 49/acesso) e secretária grátis',
    resumo:
      'Conta principal + psicólogos afiliados com login individual, sigilo absoluto de prontuários, 1 secretária gratuita, agenda compartilhada opcional, cobrança centralizada/compartilhada e gestão no Admin.',
    oQueE:
      'Permite que clínicas com vários psicólogos trabalhem juntas no GimPsique pagando R$ 49,00/mês por psicólogo ativo (com 1 secretária gratuita por clínica), mantendo sigilo clínico absoluto e total portabilidade dos dados de cada profissional.',
    comoFunciona: [
      'A conta principal ativa a clínica em Clínica / Equipe e envia convites de uso único (link /convite-clinica/:token) para cada psicólogo ou para 1 secretária gratuita criar o próprio login e senha. Nunca há senha compartilhada.',
      'Sigilo absoluto: cada psicólogo vê apenas os próprios pacientes, prontuários e financeiro (RLS preservado nas tabelas clínicas). A conta principal vê apenas números agregados e agendas liberadas; nunca vê prontuário alheio.',
      'Agenda compartilhada só se quiser: exige liberação da clínica e escolha individual de cada psicólogo (não compartilhar, só horários ocupados e livres, ou agenda completa sem prontuário).',
      'Secretária / Recepção (1 acesso grátis por clínica, não entra na mensalidade): acessa tela própria de Recepção para marcar, remarcar e confirmar presença, consultar nome e telefone de pacientes e acompanhar pagamentos/cobranças prontas no WhatsApp. Nunca acessa prontuários, indicadores emocionais, preços, descontos ou assinatura.',
      'Cobrança: padrão centralizada (conta principal paga todos os acessos numa cobrança só no Asaas; em falha, a conta principal é avisada antes de pausar qualquer acesso), podendo alternar para compartilhada (cada um paga o seu, valendo na próxima cobrança sem cobrar duas vezes). Os 14 dias grátis valem para a clínica toda uma única vez quando a conta principal entra; psicólogo convidado depois do teste já entra contando na mensalidade a partir da próxima cobrança, sem teste novo por pessoa.',
      'Descontos por volume ou por acesso (valor fixo por acesso ou %) são concedidos exclusivamente pelo Kevin no Admin, com motivo registrado e vigência opcional; a clínica só enxerga o valor final.',
      'Desligamento ou saída da clínica: vínculo encerra na hora e para de contar na próxima cobrança; o psicólogo mantém 100% dos próprios pacientes, prontuários e financeiro, pode exportar tudo e seguir como conta própria por R$ 49/mês sem a clínica enxergar mais nada.',
      'Todas as liberações, mudanças de regra e desligamentos ficam registradas em clinica_auditoria (quem fez, quando e o quê).',
    ],
    logicaPorTras:
      'Manter as tabelas clínicas com RLS individual por psicologo_id e servir a agenda compartilhada e a recepção exclusivamente por projeção restrita no servidor garante que nenhuma mudança de tela jamais vaze um prontuário.',
    nuncaPodeAcontecer: [
      'Conta principal, colega psicólogo ou secretária visualizar prontuário, evolução, anotação privada ou indicador emocional de paciente de outro psicólogo.',
      'Compartilhar senha entre profissionais ou o admin ver/trocar a senha na mão em vez de enviar link de redefinição.',
      'Cobrar pela 1ª secretária da clínica ou permitir que psicólogo/clínica altere o próprio preço ou desconto.',
      'Apagar pacientes ou prontuários de um psicólogo quando ele sai ou é desligado da clínica.',
      'Cobrar duas vezes no mesmo mês ao trocar entre cobrança centralizada e compartilhada.',
      'Oferecer 7 dias de teste grátis ou novo período de teste por psicólogo convidado depois do teste da clínica.',
    ],
    palavrasChave: [
      'clinica',
      'equipe',
      'afiliados',
      'secretaria',
      'recepcao',
      'agenda compartilhada',
      'centralizada',
      'compartilhada',
      'desconto clinica',
      'sair da clinica',
    ],
  },
  {
    id: 'relatorio-mensal',
    numero: '21',
    categoria: 'Gestão Financeira',
    titulo: 'Relatório do Mês (resumo do mês fechado)',
    resumo:
      'Resumo mensal automático sem IA com sessões, pacientes novos, faltas, cancelamentos e valores sempre separados (recebido, a receber e vencido), acesso aos meses anteriores e aviso quando houver ajuste pós-fechamento.',
    oQueE:
      'Área interna exclusiva do psicólogo (menu Relatório do Mês) que apresenta de forma calma e determinística o fechamento de cada mês já concluído e o histórico de meses anteriores, sempre somente com números reais e sem nenhum nome de paciente.',
    comoFunciona: [
      'No início de cada mês, um aviso discreto no Dashboard e um pontinho no menu indicam que o relatório do mês que fechou está pronto (estado salvo por psicólogo em relatorios_mensais_leitura com RLS).',
      'Usa exatamente as mesmas regras e fontes de FinanceiroPage.tsx e sessionBilling.ts (linkedSessionIds, pagamentos parciais, cancelamentos e faltas cobradas ou não).',
      'Separa obrigatoriamente Recebido, A receber (no prazo) e Vencido (em atraso), nunca somando pendências como se fossem recebidas; sessões realizadas, faltas e cancelamentos também ficam sempre separados.',
      'Faz comparação simples com o mês anterior apenas quando há dados reais no mês anterior; se não houver, mostra aviso honesto sem chutar números.',
      'Se alguma sessão ou lançamento daquele mês for alterado depois do fechamento, exibe o selo "Atualizado após fechamento" com data e hora do último ajuste.',
      'Não usa IA para gerar textos nem gráficos: tudo é cálculo direto no navegador a partir das tabelas do próprio psicólogo.',
    ],
    logicaPorTras:
      'Oferecer visão mensal calma, fiel ao Financeiro e livre de jargões ajuda o profissional a acompanhar a própria rotina sem custo extra de IA e sem expor nenhum dado nominativo de pacientes.',
    nuncaPodeAcontecer: [
      'Somar valores a receber ou vencidos dentro de "Recebido".',
      'Exibir nome de paciente no relatório mensal.',
      'Permitir que secretária, colega de clínica ou outra conta visualize o relatório de outro psicólogo.',
      'Usar IA para inventar números, comparações ou promessas de crescimento.',
    ],
    palavrasChave: [
      'relatorio',
      'relatorio do mes',
      'mes fechado',
      'recebido',
      'a receber',
      'vencido',
      'faltas',
      'cancelamentos',
      'comparacao mensal',
    ],
  },
  {
    id: 'pagina-publica-psicologo',
    numero: '19',
    categoria: 'Divulgação',
    titulo: 'Página Pública do Psicólogo (gimpsique.com.br/seu-nome)',
    resumo:
      'Página profissional opt-in com foto, nome, CRP obrigatório, especialidades, apresentação curta, cidade ou atendimento online e botão de agendar.',
    oQueE:
      'Cartão de apresentação público e opcional que cada psicólogo ou psicóloga pode ligar em Configurações > Página Pública do Psicólogo, no endereço gimpsique.com.br/nome-dele, sem custo extra e sem uso de IA.',
    comoFunciona: [
      'O profissional liga ou desliga a página em Configurações > Página Pública do Psicólogo. Desligou, ela sai do ar imediatamente.',
      'Nome completo e CRP são obrigatórios no servidor e na tela; sem eles a página não entra no ar.',
      'Se outro profissional já usa o mesmo endereço, a função resolver_slug_pagina_publica adiciona número no final (-2, -3...) automaticamente sem alterar o endereço existente.',
      'A rota pública /:slug consulta GET /api/agendamento-publico?mode=perfil&slug=... e recebe apenas campos públicos escolhidos pelo profissional.',
      'O botão Agendar consulta leva direto ao agendamento online já existente (/agendar/:agendamento_slug) quando ativo.',
      'Endereço residencial nunca entra; endereço completo de consultório só aparece se o profissional marcar a opção explícita para um consultório cadastrado.',
      'O rodapé exibe a logo completa GimPsique / SISTEMA PARA PSICÓLOGOS de forma discreta, com convite simples para outros psicólogos conhecerem o sistema.',
      'Na aba Administração, o super admin pode retirar uma página pública do ar em caso de abuso (bloqueio protegido por trigger no banco, impedindo reativação pelo usuário até liberação do admin).',
    ],
    logicaPorTras:
      'Permitir que o psicólogo compartilhe um link limpo, ético e rápido no celular com pacientes em potencial, mantendo isolamento absoluto entre dados públicos de apresentação e dados clínicos internos.',
    nuncaPodeAcontecer: [
      'Exibir qualquer dado de paciente, agenda interna, prontuário, financeiro, telefone privado ou e-mail pessoal na página pública.',
      'Publicar página sem nome e CRP preenchidos.',
      'Exibir endereço residencial ou endereço completo sem escolha explícita do psicólogo.',
      'Prometer cura, resultado clínico, preço, promoção ou depoimento inventado.',
      'Quebrar o endereço de um psicólogo que já tinha o slug quando outro com nome parecido ativa a página.',
      'Permitir que usuário comum desbloqueie sozinho uma página suspensa pelo administrador.',
    ],
    palavrasChave: [
      'pagina publica',
      'perfil publico',
      'link profissional',
      'gimpsique.com.br',
      'crp',
      'especialidades',
      'agendar consulta',
      'moderacao admin',
    ],
  },
]

export const DOC_CIBERSEGURANCA: DocAssunto = {
  id: 'ciberseguranca',
  numero: 'SEG',
  categoria: 'Cibersegurança',
  titulo: 'Documentação de Cibersegurança: GimPsique',
  resumo:
    'Como o sistema se protege, senhas criptografadas, isolamento por conta, proteção do admin e plano de reação se algo estranho acontecer.',
  oQueE:
    'Documento separado e dedicado exclusivamente à proteção de dados, acessos e resposta a incidentes no GimPsique. Pode ser baixado em PDF próprio.',
  comoFunciona: [
    'Comunicação e cabeçalhos: tráfego exclusivamente em HTTPS com HSTS, X-Content-Type-Options: nosniff, X-Frame-Options: DENY, Referrer-Policy restritivo e no-store em rotas sensíveis/API.',
    'Senhas: nunca armazenadas em texto aberto. O Neon Auth aplica hash criptográfico forte e validação com medidor real de força (rejeita sequências fracas como 123456789).',
    'Isolamento por conta (RLS): cada psicólogo só lê e altera registros que pertencem ao próprio identificador no banco. Acessar ID de outra conta retorna erro sem revelar dados.',
    'Proteção de prontuário: o administrador principal não vê conteúdo de prontuário, evolução nem anotações privadas de pacientes.',
    'Contas privilegiadas: área /admin exige papel verificado no servidor, verificação em duas etapas (2FA TOTP 6 dígitos) obrigatória para o dono (cookie HttpOnly de sessão que expira ao fechar o navegador + limite de 10 minutos de inatividade no servidor), tranca automática obrigatória em 5 minutos e logout completo em 10 minutos sem opção de desligar, registro de cada login (data, hora, aparelho, IP) e alerta por e-mail a cada novo acesso.',
    'Segredos e IA: chaves de Gemini, Resend, Asaas, banco e backup ficam somente em variáveis de ambiente secretas no servidor, com varredura automática em dist/ antes de cada entrega.',
    'Backups criptografados: cópias fora do Neon usam AES-256-GCM + gzip em armazenamento privado, nunca em e-mail comum nem repositório público.',
    'Se algo estranho acontecer (passo a passo): 1) Troque imediatamente a senha da conta afetada e encerre sessões. 2) Confira em Administração > Acessos Admin os últimos logins (IP/aparelho). 3) Se houver suspeita em chave/variável (Resend, Asaas, Gemini, banco), revogue e gere nova chave no fornecedor, atualize na Vercel e faça Redeploy. 4) Se houver risco à conta do dono, use o procedimento offline de emergência de 2FA fora do sistema e avise o suporte. 5) Registre data, hora e o que foi observado (sem colar senhas ou tokens).',
  ],
  logicaPorTras:
    'Segurança em camadas garante que mesmo se uma barreira falhar (ex.: senha descoberta ou computador deixado aberto), outra barreira (2FA, tranca, RLS, ausência de segredos no frontend) contém o impacto.',
  nuncaPodeAcontecer: [
    'Prometer que o sistema é "inviolável" ou "100% imune a ataques".',
    'Conter senhas, chaves, tokens, códigos de recuperação ou dados reais de clientes neste documento.',
    'Desativar RLS para "resolver rápido" qualquer erro de tela.',
    'Expor backup de banco em link público ou repositório GitHub público.',
  ],
  pendenciasOuLimites: [
    'Recomendação pendente: mudar o repositório GitHub KGmenes/GimPsique de público para privado (grátis).',
    'Pendência operacional: cadastrar BACKUP_ENCRYPTION_KEY na Vercel para iniciar os backups noturnos automáticos em AES-256-GCM.',
  ],
  palavrasChave: ['ciberseguranca', 'seguranca', 'lgpd', 'rls', 'criptografia', '2fa', 'senha', 'incidente', 'ataque', 'vazamento'],
}

export const DOC_TODOS_ASSUNTOS: DocAssunto[] = [...DOC_ASSUNTOS_SISTEMA, DOC_CIBERSEGURANCA]
