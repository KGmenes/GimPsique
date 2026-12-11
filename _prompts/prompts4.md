# Prompt 4 — Cadastro, Anamnese Psicológica e Listagem de Pacientes (GimPsique)

Agora vamos criar o módulo de **Pacientes** do **GimPsique**, composto pela listagem inteligente de pacientes e pelo formulário completo de cadastro com **Anamnese Psicológica**.

## Tela de Listagem de Pacientes (`/pacientes`)
- Exibir todos os pacientes cadastrados pelo psicólogo logado
- Barra superior com:
  - Campo de busca instantânea por nome, queixa principal ou telefone
  - Filtros rápidos por status (`Todos`, `Ativo`, `Pausa`, `Alta`, `Inativo`)
  - Botão em destaque **"Novo Paciente"** (`/pacientes/novo`)
- Cada paciente na lista exibe:
  - Avatar com iniciais em azul suave + **Nome** (respeitando o Modo Privacidade)
  - Badge de **Status** (`Ativo`, `Pausa`, `Alta`, `Inativo`) e **Modalidade** (`Online`, `Presencial`, `Híbrido`)
  - **Queixa / Objetivo principal**
  - **Data da última sessão** (e alerta discreto se houver `nivel_risco = 'alto'` ou `'moderado'`)
  - Cada item deve ser clicável e redirecionar para o perfil do paciente (`/pacientes/:id`)
- Se não houver pacientes cadastrados, exibir um estado vazio elegante com a mensagem **"Nenhum paciente cadastrado ainda"** e botão para cadastrar o primeiro paciente

## Formulário de Cadastro — Página Nova (`/pacientes/novo`)

O formulário deve ser organizado em **3 abas** claras e fluidas: **Pessoal**, **Clínico / Anamnese** e **Rotina & Contexto**.

### Aba 1 — Pessoal
- **Nome completo** (texto — **único campo obrigatório**)
- **Status do acompanhamento** (seleção única: `Ativo`, `Pausa`, `Alta`, `Inativo` — padrão `Ativo`)
- **Data de nascimento** (seletor de data — sistema calcula e exibe a idade automaticamente)
- **Gênero** (seleção única: Feminino, Masculino, Não-binário, Outro, Prefiro não informar)
- **CPF** (formatado `000.000.000-00` — útil para recibos)
- **Estado civil** e **Profissão**
- **Telefone** e **WhatsApp** (formatados automaticamente)
- **E-mail**
- **Contato de emergência** (Nome, Telefone e Parentesco — essencial na prática psicológica)
- **Responsável legal** (texto livre — para pacientes menores de idade)
- **Modalidade preferida** (`Online`, `Presencial`, `Híbrido`)
- **Valor da sessão (R$)** (pré-preenchido com `valor_sessao_padrao` do psicólogo, editável para casos de valor social/pacote)
- **Data de início do tratamento** (seletor de data — opcional; se informada, pode registrar o marco inicial do acompanhamento)

### Aba 2 — Clínico / Anamnese
- **Queixa principal** (texto)
- **Demanda inicial / Motivo da busca** (textarea)
- **Objetivos terapêuticos** (múltipla escolha: `Ansiedade`, `Depressão`, `Autoconhecimento`, `Relacionamentos`, `Carreira e Burnout`, `Luto`, `Autoestima`, `Regulação emocional`, `TDAH e Foco`, `Traumas`) + campo de texto livre adicional
- **Histórico clínico / psicoterapias anteriores** (textarea)
- **Histórico familiar relevante** (textarea)
- **Faz acompanhamento psiquiátrico?** (sim/não — se sim, abre campo para nome/contato do psiquiatra)
- **Medicamentos em uso** (texto livre — psiquiátricos ou contínuos)
- **Hipótese diagnóstica / CID-DSM** (texto opcional)
- **Nível de risco clínico** (seleção única: `Baixo`, `Moderado`, `Alto`)
- **Alertas clínicos importantes** (texto livre — exibido em destaque no perfil do paciente)

### Aba 3 — Rotina & Contexto
- **Qualidade do sono** (seleção única: `Ótima`, `Regular`, `Irregular`, `Insônia / Ruim`)
- **Horário que acorda** (conversão automática para hora, ex.: `6 → 06:00`, `630 → 06:30`)
- **Horário que dorme** (conversão automática para hora, ex.: `23 → 23:00`, `2230 → 22:30`)
- **Rede de apoio** (texto — família, amigos, comunidade)
- **Pratica atividade física?** (sim/não — se sim, abre campo: qual atividade e frequência semanal)
- **Hábitos de lazer e autocuidado** (texto livre)
- **Observações gerais** (textarea)

## Regras importantes
- O único campo obrigatório é o **Nome completo**
- Ao salvar, vincular automaticamente ao psicólogo logado (`psicologo_id`)
- Após salvar, redirecionar para o perfil do paciente recém-cadastrado (`/pacientes/:id`)
- Exibir mensagem de sucesso clara ao salvar

## Design
- Manter o menu lateral fixo e o padrão visual **azul e branco** do GimPsique
- Abas limpas com indicadores visuais de preenchimento e botões de navegação entre abas + botão **"Salvar Paciente"** sempre acessível
