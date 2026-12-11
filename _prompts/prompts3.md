# Prompt 3 — Dashboard Executivo + Layout Principal + Modo Privacidade (GimPsique)

Agora vamos criar o layout principal e o **Dashboard Executivo** do **GimPsique**. Essa é a primeira tela que o psicólogo vê após fazer login, servindo como centro de comando do consultório.

## Layout Principal (AppShell)
- Menu lateral esquerdo fixo (responsivo com drawer no mobile) em **azul e branco** com logotipo **"GimPsique"** no topo e navegação para:
  - **Dashboard** (`/`)
  - **Agenda** (`/agenda`)
  - **Pacientes** (`/pacientes`)
  - **Financeiro** (`/financeiro`)
  - **Configurações** (`/configuracoes`)
- Rodapé do menu lateral com dados resumidos do psicólogo logado (nome, CRP e botão **Sair**)
- Barra superior limpa com título da página, atalho rápido **"Nova Sessão"** / **"Novo Paciente"** e botão de **Modo Privacidade** (`Ctrl + Shift + P`) que borra/ofusca nomes de pacientes, contatos e valores financeiros em tempo real na tela (recurso essencial para atendimentos presenciais ou compartilhamento de tela)

## Conteúdo do Dashboard Executivo
- Saudação personalizada ao psicólogo (ex.: `"Olá, Dr(a). [Nome]"` + data de hoje)

### 4 Cards de KPIs principais
1. **Card 1 — Pacientes Ativos**
   - Exibe o número total de pacientes com `status = 'ativo'` cadastrados pelo psicólogo logado (e total geral como subtítulo)
2. **Card 2 — Sessões da Semana**
   - Exibe o número de sessões agendadas/realizadas na semana atual (destacando quantas já foram realizadas)
3. **Card 3 — Faturamento do Mês**
   - Exibe o valor já **Recebido** no mês atual e o total **Pendente** (respeitando o Modo Privacidade quando ativado)
4. **Card 4 — Pacientes sem Retorno**
   - Exibe a contagem de pacientes ativos cuja última sessão realizada foi há mais de **21 dias** (ou 30 dias) e que não possuem próxima sessão futura agendada

### Seções Interativas abaixo dos KPIs
- **Agenda de Hoje:** Lista cronológica das sessões do dia atual com horário, nome do paciente, modalidade (`Online` / `Presencial`), status e ações rápidas (abrir link de teleconsulta, abrir perfil/evolução ou enviar lembrete no WhatsApp)
- **Pacientes sem Retorno (Atenção Clínica):** Lista clicável dos pacientes sem sessão recente redirecionando diretamente para o perfil do paciente (`/pacientes/:id`). Se não houver nenhum, exibir `"Nenhum paciente sem retorno no momento"`
- **Gráfico de Evolução Mensal:** Gráfico limpo em tons de azul (`recharts`) mostrando o volume de sessões realizadas nos últimos meses

## Regras importantes
- Todos os dados devem ser carregados do **Neon** em tempo real via Data API
- Exibir estritamente os dados do psicólogo logado (protegidos por RLS)
- Exibir estados de carregamento (skeletons elegantes) e tratamento de erro amigável caso alguma consulta falhe

## Design
- Seguir rigorosamente o padrão visual **azul e branco** do GimPsique
- Cards brancos com bordas sutis azuladas/cinza, sombras leves e hierarquia tipográfica clara
- Experiência fluida tanto em desktop quanto em tablet/mobile
