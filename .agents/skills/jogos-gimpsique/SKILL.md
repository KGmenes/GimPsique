---
name: jogos-gimpsique
description: Desenvolve jogos infantis calmos dentro do GimPsique (emoções, rotina, memória, TEA). Use sempre que criar ou corrigir qualquer jogo, material lúdico ou tela voltada para criança/adolescente paciente.
---

# Jogos do GimPsique — padrão obrigatório

## Para quem é
Criança ou adolescente paciente de psicólogo, incluindo TEA. O psicólogo mostra na sessão ou manda o link para fazer em casa. O jogo exercita uma habilidade; nunca prometer tratamento, melhora ou diagnóstico em texto, tela ou código.

## Regras que nunca quebram
- Sem perder ponto, sem "game over", sem cronômetro obrigatório, sem contagem regressiva.
- Errar nunca pune: dica gentil em português simples e tenta de novo. Nunca "errado", "incorreto" seco, buzina ou tela vermelha.
- Som desligado por padrão; só toca se o adulto ligar. Sem som alto, sem susto.
- Botão grande (mínimo 56px de altura), desenho grande, cor calma, muito respiro. Funciona no celular primeiro.
- Botão de sair/pausar visível em toda tela do jogo. A criança pode parar quando quiser, sem perder nada.
- Sem propaganda, sem link externo, sem chat, sem pedir dado da criança.
- Não obrigar contato visual nem punir movimento repetitivo ou desconforto. Estratégia de calma é escolha, nunca exigência para ganhar recompensa.

## Visual
- Identidade GimPsique: Azul Primário #132E53, Azul Cobalto #2563EB, Branco #FFFFFF, Azul Névoa #EFF6FF; fonte Plus Jakarta Sans / Inter.
- Logo completa "GimPsique / SISTEMA PARA PSICÓLOGOS" discreta no topo ou rodapé da área de jogos, nunca dentro da brincadeira atrapalhando.
- Personagens e carinhas desenhados em SVG/CSS próprios, simples e amigáveis. Nunca imagem de banco, nunca foto de criança real, nunca desenho genérico de IA.
- Animação suave e lenta; respeitar prefers-reduced-motion.

## Estrutura técnica
- Base reutilizável: tela inicial do jogo, fases, escolhas, feedback gentil, fim calmo com parabéns sem ranking.
- Conteúdo (histórias, emoções, cartões, pares) em JSON/objeto separado do componente, fácil de ampliar sem reescrever o jogo.
- Dificuldade configurável pelo psicólogo quando fizer sentido (número de alternativas, quantidade de cartas/etapas), com padrão fácil.
- Progresso simples salvo por paciente quando o jogo for aberto de dentro da ficha; sem expor dado clínico na tela do jogo.
- RLS por dono em qualquer tabela nova; migração de banco incluída; persistência após recarregar.
- Link público do jogo, se existir, não mostra nome do paciente, prontuário nem dado clínico.

## Texto
- Português simples, frases curtas, linguagem para psicólogos de qualquer gênero nas telas do profissional.
- Na tela da criança: palavras do dia a dia, sem termo clínico.
- Situação pode gerar emoções diferentes: aceitar e explicar, não tratar uma resposta como única verdade quando houver mais de uma leitura razoável.

## Antes de entregar
- Conferir no celular: nada corta, sobrepõe ou exige rolagem escondida.
- Conferir: sair no meio não quebra, errar não pune, som começa desligado, botão grande responde ao toque.
- Não quebrar agenda, prontuário, financeiro, assinatura nem materiais do paciente.
