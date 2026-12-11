Crie a página de vendas completa do GimPsique. Hoje o endereço principal cai direto na tela de login, e quem chega de fora não entende o que é o sistema nem por que deveria testar. Essa página é a porta de entrada: ela precisa apresentar, convencer e levar a psicóloga para o cadastro (teste grátis) ou para o login (quem já é cliente).

## Para quem é a página
Psicólogas que atendem sozinhas, sem secretária e sem clínica grande. A maioria vai abrir pelo celular, vindo do Instagram ou de indicação. Linguagem simples, do dia a dia, sem jargão técnico (nada de "RLS", "cloud", "SaaS", "dashboard" no texto visível). Tom acolhedor e profissional, sem promessa exagerada e sem inventar números, clientes ou depoimentos que não existem.

## Identidade visual
- Manter a identidade atual do sistema: azul escuro como cor principal, logo GimPsique com o símbolo Psi (Ψ), fundo claro nas seções de conteúdo.
- Layout moderno, limpo, com bastante respiro entre as seções, cantos arredondados nos cartões e botões, sombra suave.
- Tipografia legível e amigável, títulos grandes e fortes.
- Totalmente responsiva, pensada primeiro para celular.
- Foto principal: uma psicóloga sorrindo, em um consultório acolhedor e luminoso, transmitindo calma e confiança. Usar foto de banco de imagens gratuito com licença livre (Unsplash ou Pexels), com texto alternativo descritivo. Se não encontrar foto adequada, usar ilustração suave no mesmo espírito — nunca foto de pessoa famosa nem imagem com marca d'água.
- Ícones simples e consistentes nas funcionalidades (nada de emoji como ícone).

## Movimento e impacto visual (importante)
A página NÃO pode ser estática. Logo na primeira tela, a psicóloga precisa pensar "que site impressionante". Implementar, com leveza e sem travar no celular:
- Prévia animada do sistema: uma moldura de celular ou navegador mostrando as telas do GimPsique se alternando sozinhas a cada poucos segundos (Agenda → Prontuário → Financeiro), com transição suave de deslize/fade. Usar dados fictícios nas telas.
- Carrossel interativo na primeira página: as telas/funcionalidades do sistema em um carrossel que a pessoa pode arrastar com o dedo no celular ou clicar nas setas e nas bolinhas de navegação no computador. Ele avança sozinho a cada poucos segundos, mas pausa assim que a pessoa interagir, para não brigar com ela. Cada item do carrossel tem título curto e uma frase explicando a tela (ex.: "Agenda — suas sessões da semana num olhar só").
- Cartõezinhos flutuantes ao redor da prévia, subindo e descendo devagar (efeito flutuar), simulando avisos reais do sistema: "Sessão confirmada ✓", "Recibo gerado", "Modo Privacidade ativado", "Pagamento recebido via Pix". Eles aparecem um de cada vez, com entrada suave.
- Fundo da primeira tela com degradê azul animado bem sutil (movimento lento, quase imperceptível, só para dar vida) ou formas suaves se movendo atrás do conteúdo.
- Título principal com entrada animada (palavras surgindo em sequência) e, se combinar, uma palavra que troca sozinha, ex.: "Sua clínica organizada, sem [papelada / planilha / bagunça]".
- Ao rolar a página, cada seção e cartão surge com animação discreta de subida + fade quando entra na tela. Botões com leve efeito ao passar o mouse/tocar.
- Contadores animados onde houver números reais do produto (ex.: "14 dias grátis" pode ter destaque animado) — nunca inventar números de clientes ou resultados para animar.
Regras do movimento: usar CSS e JavaScript leves, sem biblioteca pesada; respeitar a preferência de movimento reduzido do aparelho (prefers-reduced-motion) desligando as animações para quem configurou isso; nada pode piscar, travar a rolagem ou atrasar o carregamento — impacto visual sim, lentidão não.

## Estrutura da página, nesta ordem

### 1. Topo fixo (menu)
Logo GimPsique à esquerda. Links: Funcionalidades, Diferenciais, Preço, Perguntas frequentes. À direita: "Entrar" (leva para /login) e botão de destaque "Testar grátis" (leva para /cadastro). No celular, menu recolhido simples.

### 2. Primeira tela (hero)
- Título: "Sua clínica organizada, sem papelada e sem planilha"
- Subtítulo: "O GimPsique reúne agenda, prontuário, financeiro e recibos num lugar só — feito para a psicóloga que atende sozinha, com sigilo de verdade e suporte humano no WhatsApp."
- Botão principal grande: "Testar grátis por 14 dias" → /cadastro
- Abaixo do botão, em texto pequeno: "Sem cartão de crédito. Cancele quando quiser e leve seus dados."
- Foto da psicóloga sorrindo ao lado (ou abaixo, no celular).
- Mostrar a prévia animada/carrossel do sistema com dados fictícios, dentro de uma moldura de celular ou navegador, conforme a seção de movimento.

### 3. Dores que o sistema resolve
Título: "Você reconhece alguma dessas situações?"
Cartões curtos com as dores reais: prontuário espalhado em papel e arquivos; medo de alguém ver o nome ou a queixa do paciente na tela; financeiro confuso e paciente que esquece de pagar; recibo e Receita Saúde tomando tempo todo mês; suporte de sistema grande que nunca responde.
Fechar a seção com: "O GimPsique foi feito para resolver exatamente isso."

### 4. Funcionalidades
Título: "Tudo o que você precisa, num lugar só"
Cartões com ícone, título e uma frase simples cada:
- Agenda inteligente — sessões recorrentes semanais, remarcação e controle de faltas.
- Prontuário com sigilo — evolução oficial separada das suas anotações privadas, que ficam escondidas até você revelar.
- Modo Privacidade — um clique e nomes, queixas e valores ficam borrados na tela.
- Financeiro claro — quem pagou, quem está devendo, despesas e saldo do mês, sem planilha.
- Recibo na hora — comprovante de pagamento gerado em segundos para entregar ao paciente.
- Receita Saúde sem digitação — arquivo do mês pronto para importar no Carnê-Leão Web, sem nunca pedir sua senha do gov.br. (Se esta funcionalidade ainda não estiver pronta no sistema, mostrar o cartão com o selo "Em breve".)
- Agendamento online — link próprio para o paciente escolher um horário livre sozinho. (Mesma regra: selo "Em breve" se ainda não estiver pronto.)
- Assistente com IA — sugestões de atividades para o paciente, já salvas no histórico dele.

### 5. Diferenciais (por que o GimPsique)
Título: "Feito para quem atende sozinha"
Quatro blocos de destaque:
- Suporte humano no WhatsApp — "Você fala com uma pessoa de verdade, que conhece o sistema e resolve com você. Sem robô, sem espera de dias."
- Sigilo levado a sério — "Suas anotações privadas ficam separadas do prontuário oficial, e o Modo Privacidade protege a tela com um clique."
- Migração gratuita — "Já usa planilha ou outro sistema? A gente traz seus pacientes para o GimPsique para você, sem custo e sem você digitar tudo de novo."
- Preço único, sem pegadinha — "Um valor só, tudo incluído. Sem taxa para cancelar, sem cobrança escondida. Seus dados são seus: exporte quando quiser."

### 6. Como funciona
Título: "Comece em minutos"
Três passos numerados:
1. Crie sua conta e teste grátis por 14 dias, sem cartão.
2. Cadastre seus pacientes (ou peça a migração gratuita).
3. Organize agenda, prontuário e financeiro num lugar só.

### 7. Preço
Título: "Um preço só, tudo incluído"
Cartão de preço em destaque:
- "Plano único — R$ 49,00/mês" (valor vindo de uma configuração fácil de alterar, nunca espalhado pelo código)
- Lista do que está incluído: pacientes ilimitados, agenda e prontuário completos, financeiro e recibos, Modo Privacidade, Assistente com IA, suporte no WhatsApp, atualizações incluídas.
- Selo: "14 dias grátis para testar, sem cartão"
- Botão: "Começar meu teste grátis" → /cadastro

### 8. Perguntas frequentes
Perguntas e respostas curtas, em linguagem simples:
- Preciso de cartão para testar? Não. Você testa 14 dias sem informar cartão nenhum. Só assina se fizer sentido para você.
- Meus dados e os dos meus pacientes estão seguros? Sim. Cada profissional enxerga somente os próprios dados, suas anotações privadas ficam separadas do prontuário e o Modo Privacidade borra a tela com um clique.
- Já uso outro sistema. Consigo migrar? Sim, e a migração é gratuita: a gente traz seus pacientes a partir da sua planilha ou do sistema atual.
- Posso cancelar quando quiser? Pode, sem multa e sem taxa. E você pode exportar todos os seus dados antes de sair.
- O GimPsique emite o recibo do Receita Saúde? Ele gera o arquivo do mês pronto para você importar no Carnê-Leão Web com seu gov.br. Nunca pedimos sua senha. (Ajustar para "em breve" se a funcionalidade ainda não estiver pronta.)
- Como falo com o suporte? Direto no WhatsApp, com uma pessoa de verdade.

### 9. Chamada final
Bloco em azul escuro com o título "Pronta para organizar sua clínica sem papelada?", botão "Testar grátis por 14 dias" → /cadastro e o lembrete "Sem cartão de crédito".

### 10. Rodapé
Logo, frase curta ("Sistema de gestão para psicólogas que atendem sozinhas"), links para Entrar, Criar conta, Termos de Uso e Privacidade, e o ano atual.

## Botão de WhatsApp
Botão flutuante de WhatsApp no canto inferior, levando para conversa com o suporte (número configurável em um único lugar do código; usar (11) 91711-5620 por enquanto), com mensagem inicial pronta: "Olá! Quero saber mais sobre o GimPsique."

## Regras técnicas
- A rota "/" mostra a página de vendas para quem NÃO está logado. Quem já está logado continua caindo direto no Dashboard. Login em /login e cadastro em /cadastro continuam funcionando como estão.
- Página leve e rápida no celular: imagens otimizadas, nada de biblioteca pesada só para animação.
- Título e descrição da página (SEO) em português, pensando em quem busca "sistema para psicóloga" e "agenda para psicóloga".
- Acessibilidade básica: contraste bom, botões grandes o bastante para o dedo, textos alternativos nas imagens.
- Não inventar depoimentos, número de clientes, avaliações nem resultados. Quando houver clientes reais e autorização delas, a seção de depoimentos entra depois.
- Não alterar as regras de segurança nem o isolamento de dados entre profissionais (RLS).

## Teste ao terminar
Abrir o endereço principal deslogado no celular e no computador e conferir: página carrega rápido, foto aparece, carrossel se move e responde ao arrastar/clique, botões "Testar grátis" levam ao cadastro, "Entrar" leva ao login, botão de WhatsApp abre a conversa, e logando com uma conta existente o sistema cai no Dashboard como antes.