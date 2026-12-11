# Prompt 5 — Perfil do Paciente, Prontuário CFP, Agenda, Financeiro e Configurações (GimPsique)

Agora vamos construir o coração operacional do **GimPsique**: o **Perfil completo do Paciente (Prontuário CFP + Evolução Emocional)**, a **Agenda de Sessões**, o **Financeiro do Consultório** e as **Configurações do Profissional**.

---

## Parte 1 — Perfil do Paciente (`/pacientes/:id`)

### Cabeçalho Clínico
- Nome do paciente (respeitando Modo Privacidade), idade calculada, badge de status (`Ativo`, `Pausa`, `Alta`, `Inativo`), modalidade preferida e valor da sessão
- Se houver `alertas_clinicos` ou `nivel_risco` diferente de `baixo`, exibir banner clínico discreto e claro no topo
- Botões de ação rápida: **"Nova Sessão"**, **"Enviar WhatsApp"** (`wa.me`) e **"Emitir Declaração / Recibo"**

### Organização em 4 Abas

#### Aba 1 — Evolução & Sessões (Prontuário CFP)
- **Gráfico de Evolução Emocional** sempre visível (`recharts`), exibindo ao longo das sessões realizadas:
  - Linha azul: **Escala de Humor (1–10)**
  - Linha índigo/âmbar suave: **Escala de Ansiedade (1–10)**
  - Se não houver sessões com escala registrada ainda, exibir estado vazio com a mensagem `"Nenhuma evolução emocional registrada ainda"`
- Lista de todas as sessões em ordem cronológica decrescente (mais recente primeiro) exibindo: data/hora, duração, modalidade, status, badges de humor/ansiedade e emoções, temas abordados, prévia da evolução, indicador de pagamento e botões para **Editar** ou **Visualizar completo**
- **Modal "Nova Sessão" / "Editar Sessão":**
  - Data e hora (preenchida com hoje/agora, editável) e Duração em minutos (padrão do psicólogo)
  - Modalidade (`Online` / `Presencial`) e Link da teleconsulta (quando online)
  - Status (`Agendada`, `Realizada`, `Falta`, `Falta justificada`, `Remarcada`, `Cancelada`)
  - **Indicadores Emocionais:** Escala de Humor (1–10), Escala de Ansiedade (1–10) e tags de Emoções (`Calmo`, `Ansioso`, `Triste`, `Sobrecarregado`, `Motivado`, `Irritado`, `Confiante`, `Apático`, `Grato`)
  - **Temas abordados** (texto)
  - **Evolução de Prontuário (Registro Oficial — CFP)** (textarea clara em card branco com selo `"Registro Oficial CFP"`)
  - **Anotações Privadas Sigilosas** (textarea visualmente separada em card azul-gelo com cadeado e aviso `"Uso exclusivo do psicólogo — não exportado em prontuário"`, seguindo a Resolução CFP nº 001/2009)
  - **Plano de ação / Atividade para casa** (textarea)
  - **Próxima sessão** (opcional)
  - **Pagamento da sessão:** Valor (pré-preenchido com valor do paciente/padrão), Status (`Pago`, `Pendente`, `Isento`, `Pacote`) e Forma de pagamento (`Pix`, `Cartão de Crédito`, `Cartão de Débito`, `Dinheiro`, `Transferência`, `Convênio`)
  - Ao salvar: fecha o modal, salva no Neon e atualiza automaticamente o gráfico e o histórico

#### Aba 2 — Assistente IA & Documentos
- Botão em destaque **"Assistente Clínico com IA"** (placeholder visual pronto para ser conectado no Prompt 6)
- Botão para gerar/imprimir **Declaração de Comparecimento** (PDF limpo com cabeçalho profissional e CRP)
- Histórico de todos os documentos salvos em `documentos_clinicos` em ordem cronológica decrescente com tipo, título, data e visualização expandida
- Se não houver documentos salvos, exibir `"Nenhum documento ou plano terapêutico registrado ainda"`

#### Aba 3 — Dados & Anamnese
- Exibir e permitir edição direta de todos os dados do paciente nas mesmas 3 sub-abas do cadastro (**Pessoal**, **Clínico / Anamnese**, **Rotina & Contexto**)
- Botão **"Salvar alterações"** com feedback de sucesso

#### Aba 4 — Financeiro do Paciente
- Resumo de sessões pagas vs. pendentes desse paciente
- Lista de sessões com botão rápido **"Marcar como Pago"** e **"Emitir Recibo (PDF)"** (com nome/CPF do paciente, valor, data, CRP e assinatura do psicólogo)

---

## Parte 2 — Agenda (`/agenda`)
- Visualização **Semanal** e **Diária** com navegação entre semanas/dias e botão `"Hoje"`
- Cards de sessão com cor por status (`Agendada` em azul, `Realizada` em verde esmeralda, `Falta` em rosa/vermelho, `Remarcada/Cancelada` em cinza)
- Botão **"Agendar Sessão"** com suporte a **sessão avulsa** ou **recorrência semanal** (ex.: repetir por 4 semanas no mesmo dia/horário)
- Alteração rápida de status e botão de lembrete via WhatsApp com mensagem pré-formatada

---

## Parte 3 — Financeiro Geral (`/financeiro`)
- Filtro por mês/ano
- 4 Cards de resumo (respeitando o Modo Privacidade): **Recebido**, **A Receber (Pendente)**, **Despesas** e **Saldo Líquido**
- Gráfico mensal de receitas vs. despesas
- Lista consolidada de pagamentos de sessões + lançamentos extras de `transacoes_financeiras` (aluguel, supervisão, anuidade CRP, pacotes)
- Modal **"Novo Lançamento"** (receita ou despesa) e ação rápida **"Confirmar Pagamento"**

---

## Parte 4 — Configurações do Consultório (`/configuracoes`)
- Formulário editável da tabela `psicologos`: Nome completo, CRP, Abordagem terapêutica, Telefone, Nome da clínica/consultório, Cidade/UF, Valor padrão da sessão, Duração padrão (min) e Texto de assinatura/rodapé para PDFs
- Os dados salvos refletem automaticamente nos novos agendamentos, recibos, declarações e prompts da IA

## Regras importantes
- Todos os dados carregados e persistidos em tempo real no **Neon** com RLS ativo
- Manter identidade visual **azul e branco** refinada, menu lateral fixo e suporte completo ao **Modo Privacidade**
