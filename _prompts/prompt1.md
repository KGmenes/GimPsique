# Prompt 1 — Base do projeto + Neon completo (GimPsique)

Você vai criar o banco de dados para o **GimPsique**, um sistema SaaS profissional de gestão clínica para psicólogos. Você tem acesso ao Neon via MCP e deve criar (ou validar) o projeto com o nome **"GimPsique"** na região `aws-sa-east-1` (São Paulo), configurando toda a estrutura diretamente via MCP, sem necessidade de copiar SQL manualmente.

Habilite **Neon Auth** (`better_auth`, com e-mail/senha ativo e `allow_localhost: true` para desenvolvimento) e **Neon Data API** (integrada ao Neon Auth).

Crie as seguintes tabelas no schema `public` com todos os campos, relacionamentos, índices e triggers de `updated_at`:

## Tabela `psicologos`
- `id` (uuid, primary key, gerado automaticamente)
- `auth_user_id` (text, not null, unique, default `auth.user_id()`)
- `nome` (text, not null)
- `email` (text, not null, unique)
- `crp` (text)
- `abordagem` (text — ex.: TCC, Psicanálise, Gestalt, Sistêmica, Humanista, ACT, Integrativa)
- `telefone` (text)
- `clinica_nome` (text)
- `cidade_uf` (text)
- `valor_sessao_padrao` (numeric(10,2), default `180.00`)
- `duracao_sessao_padrao` (integer, default `50`)
- `bio_assinatura` (text — rodapé/carimbo para documentos PDF)
- `created_at` (timestamptz, gerado automaticamente)
- `updated_at` (timestamptz, atualizado automaticamente via trigger)

## Tabela `pacientes`
- `id` (uuid, primary key, gerado automaticamente)
- `psicologo_id` (uuid, not null, default `public.current_psicologo_id()`, foreign key → `psicologos.id` ON DELETE CASCADE)
- **Pessoal:**
  - `nome` (text, not null)
  - `status` (text, not null, default `'ativo'`, check: `ativo`, `pausa`, `alta`, `inativo`)
  - `data_nascimento` (date)
  - `genero` (text)
  - `cpf` (text)
  - `estado_civil` (text)
  - `profissao` (text)
  - `telefone` (text)
  - `whatsapp` (text)
  - `email` (text)
  - `contato_emergencia_nome` (text)
  - `contato_emergencia_telefone` (text)
  - `contato_emergencia_parentesco` (text)
  - `responsavel_legal` (text)
  - `valor_sessao` (numeric(10,2))
  - `modalidade_preferida` (text, default `'online'`, check: `presencial`, `online`, `hibrido`)
  - `data_inicio_tratamento` (date)
- **Clínico / Anamnese Psicológica:**
  - `queixa_principal` (text)
  - `demanda_inicial` (text)
  - `objetivos_terapeuticos` (text[], not null, default `'{}'`)
  - `objetivo_texto` (text)
  - `historico_clinico` (text)
  - `historico_familiar` (text)
  - `acompanhamento_psiquiatrico` (boolean, not null, default `false`)
  - `psiquiatra_contato` (text)
  - `medicamentos` (text)
  - `hipotese_diagnostica` (text)
  - `nivel_risco` (text, not null, default `'baixo'`, check: `baixo`, `moderado`, `alto`)
  - `alertas_clinicos` (text)
- **Rotina & Contexto:**
  - `qualidade_sono` (text)
  - `horario_acorda` (text)
  - `horario_dorme` (text)
  - `rede_apoio` (text)
  - `atividade_fisica` (boolean, not null, default `false`)
  - `atividade_fisica_descricao` (text)
  - `habitos_lazer` (text)
  - `observacoes` (text)
- `created_at` (timestamptz, gerado automaticamente)
- `updated_at` (timestamptz, atualizado automaticamente via trigger)

## Tabela `sessoes`
- `id` (uuid, primary key, gerado automaticamente)
- `psicologo_id` (uuid, not null, default `public.current_psicologo_id()`, foreign key → `psicologos.id` ON DELETE CASCADE)
- `paciente_id` (uuid, not null, foreign key → `pacientes.id` ON DELETE CASCADE)
- **Agenda:**
  - `data_hora` (timestamptz, not null)
  - `duracao_minutos` (integer, not null, default `50`)
  - `modalidade` (text, not null, default `'online'`, check: `presencial`, `online`)
  - `link_teleconsulta` (text)
  - `status` (text, not null, default `'agendada'`, check: `agendada`, `realizada`, `falta`, `falta_justificada`, `remarcada`, `cancelada`)
- **Prontuário CFP & Evolução Emocional:**
  - `humor_escala` (integer, check 1 a 10)
  - `ansiedade_escala` (integer, check 1 a 10)
  - `emocoes` (text[], not null, default `'{}'`)
  - `temas_abordados` (text)
  - `evolucao_prontuario` (text — registro oficial conforme Resolução CFP nº 001/2009)
  - `anotacoes_privadas` (text — anotações sigilosas pessoais do psicólogo, separadas do prontuário)
  - `plano_acao_casa` (text)
  - `proxima_sessao` (timestamptz)
- **Financeiro da Sessão:**
  - `valor` (numeric(10,2))
  - `status_pagamento` (text, not null, default `'pendente'`, check: `pago`, `pendente`, `isento`, `pacote`)
  - `forma_pagamento` (text, check: `pix`, `cartao_credito`, `cartao_debito`, `dinheiro`, `transferencia`, `convenio`)
  - `data_pagamento` (date)
- `created_at` (timestamptz, gerado automaticamente)
- `updated_at` (timestamptz, atualizado automaticamente via trigger)

## Tabela `documentos_clinicos`
- `id` (uuid, primary key, gerado automaticamente)
- `psicologo_id` (uuid, not null, default `public.current_psicologo_id()`, foreign key → `psicologos.id` ON DELETE CASCADE)
- `paciente_id` (uuid, not null, foreign key → `pacientes.id` ON DELETE CASCADE)
- `tipo` (text, not null, check: `plano_terapeutico`, `atividade_terapeutica`, `declaracao_comparecimento`, `atestado_psicologico`, `relatorio_psicologico`, `resumo_evolutivo`)
- `titulo` (text, not null)
- `conteudo` (jsonb, not null)
- `gerado_por_ia` (boolean, not null, default `false`)
- `created_at` (timestamptz, gerado automaticamente)
- `updated_at` (timestamptz, atualizado automaticamente via trigger)

## Tabela `transacoes_financeiras`
- `id` (uuid, primary key, gerado automaticamente)
- `psicologo_id` (uuid, not null, default `public.current_psicologo_id()`, foreign key → `psicologos.id` ON DELETE CASCADE)
- `paciente_id` (uuid, foreign key → `pacientes.id` ON DELETE SET NULL)
- `sessao_id` (uuid, unique, foreign key → `sessoes.id` ON DELETE SET NULL)
- `tipo` (text, not null, check: `receita`, `despesa`)
- `categoria` (text, not null)
- `descricao` (text, not null)
- `valor` (numeric(10,2), not null, check >= 0)
- `status` (text, not null, default `'pendente'`, check: `pago`, `pendente`, `atrasado`, `cancelado`)
- `forma_pagamento` (text, check: `pix`, `cartao_credito`, `cartao_debito`, `dinheiro`, `transferencia`, `convenio`, `boleto`)
- `data_vencimento` (date, not null)
- `data_pagamento` (date)
- `observacoes` (text)
- `created_at` (timestamptz, gerado automaticamente)
- `updated_at` (timestamptz, atualizado automaticamente via trigger)

## Segurança, RLS e Versionamento
- Crie a função `public.current_psicologo_id()` (`SECURITY DEFINER`, `SET search_path = public, auth`) resolvendo o `psicologo_id` a partir de `auth.user_id()`.
- Revogue qualquer acesso da role `anonymous` e conceda permissões apenas para `authenticated`.
- Ative **Row Level Security (RLS)** em todas as 5 tabelas com policies `FOR ALL TO authenticated` garantindo isolamento total entre psicólogos e validando no `WITH CHECK` que `paciente_id` e `sessao_id` pertencem ao próprio psicólogo autenticado.
- Salve o script SQL completo em `database/schema.sql`, configure `.gitignore` e `.env.example`.

Por fim, confirme que tudo foi criado corretamente listando as tabelas, seus campos e o status do RLS.
