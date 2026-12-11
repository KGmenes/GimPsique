# Prompt 6 — Assistente Clínico com IA (Gemini) + Documentos em PDF (GimPsique)

Você é um desenvolvedor full-stack sênior especializado em React, Neon, Vercel Serverless Functions e integração de LLMs. Sua tarefa é implementar o **Assistente Clínico com IA** e a exportação profissional de documentos em PDF dentro do sistema **"GimPsique"**.

# STACK
- React (Vite) + TypeScript + Tailwind CSS + Shadcn/UI
- Neon (PostgreSQL via `@neondatabase/neon-js`)
- Vercel Serverless Function (`api/assistente-clinico.ts`)
- Google Gen AI SDK (`@google/genai`) -> Modelo: `gemini-2.5-flash` (ou superior da família Flash)

# OBJETIVO
Fornecer ao psicólogo um assistente clínico inteligente, ético e seguro dentro do perfil do paciente para:
1. **Gerar Plano Terapêutico Estruturado:** Lê o contexto clínico anonimizado do paciente (faixa etária, queixa, objetivos terapêuticos, rotina, histórico resumido e abordagem do psicólogo) e gera um plano terapêutico completo em JSON estruturado (fases do tratamento, metas de curto/médio/longo prazo, intervenções sugeridas e atividades práticas entre sessões), totalmente editável antes de ser salvo em `documentos_clinicos`.
2. **Estruturar Evolução de Sessão (Rascunho CFP):** Transforma anotações rápidas/tópicos digitados pelo psicólogo em um rascunho de evolução técnica, objetiva e respeitosa no formato de prontuário psicológico (sempre exigindo revisão e aprovação do psicólogo antes de salvar).
3. **Gerar Atividade Terapêutica Personalizada:** Cria exercícios estruturados alinhados à abordagem do profissional (ex.: RPD/Diário de Pensamentos na TCC, exercícios de valores na ACT, reflexões estruturadas) prontos para edição, salvamento e impressão em PDF para entrega ao paciente.

# PRIVACIDADE E ÉTICA (CRUCIAL — LGPD & CFP)
- **Anonimização obrigatória no payload:** O frontend **NUNCA** deve enviar para `/api/assistente-clinico` dados pessoalmente identificáveis como **nome completo, CPF, telefone, WhatsApp, e-mail ou nome de familiares/psiquiatra**. Enviar apenas: faixa etária (ou idade), gênero, abordagem do psicólogo, queixa, objetivos, rotina resumida, escalas recentes e tópicos clínicos anonimizados.
- Exibir aviso ético claro na interface: *"A IA atua apenas como apoio à organização clínica. Todo conteúdo gerado deve ser revisado e validado pelo(a) psicólogo(a) responsável."*

# SERVERLESS FUNCTION: `/api/assistente-clinico`
Crie a função server-side em `api/assistente-clinico.ts` garantindo segurança absoluta, compatibilidade com a Vercel e tratamento de erros.

### Responsabilidades Técnicas:
1. **Segurança:** A `GEMINI_API_KEY` deve ser consumida estritamente via variável de ambiente no backend (`process.env.GEMINI_API_KEY`). Nunca utilize prefixo `VITE_` nem exponha chaves no frontend.
   - Garantir `GEMINI_API_KEY=""` no `.env.example` (sem valor real) e orientar a configuração no `.env` local e na Vercel.
2. **Roteamento na Vercel e Desenvolvimento Local:**
   - Configurar `vercel.json` para que o rewrite da SPA **não** intercepte rotas `/api/*`:
     ```json
     {
       "$schema": "https://openapi.vercel.sh/vercel.json",
       "rewrites": [
         {
           "source": "/((?!api/).*)",
           "destination": "/index.html"
         }
       ]
     }
     ```
   - **Ambiente local (`npm run dev`):** Configurar middleware de desenvolvimento no `vite.config.ts` para que `POST /api/assistente-clinico` funcione localmente durante o `npm run dev` (lendo `.env` via `loadEnv` sem expor no bundle).
3. **Uso do SDK:** Utilizar `@google/genai` (`GoogleGenAI`) com o modelo `gemini-2.5-flash`.
4. **Structured Outputs (Crucial):** Configurar `responseMimeType: "application/json"` e `responseSchema` específicos para cada ação (`plano_terapeutico`, `estruturar_evolucao`, `atividade_terapeutica`) para garantir JSON válido sem blocos markdown ou texto extra.
5. **Estrutura JSON — Plano Terapêutico (`acao: "plano_terapeutico"`):**

```json
{
  "titulo": "Plano Terapêutico — Foco em Regulação da Ansiedade",
  "abordagem_utilizada": "Terapia Cognitivo-Comportamental (TCC)",
  "resumo_clinico": "Síntese objetiva do foco terapêutico inicial...",
  "objetivos": {
    "curto_prazo": ["Objetivo 1", "Objetivo 2"],
    "medio_prazo": ["Objetivo 1", "Objetivo 2"],
    "longo_prazo": ["Objetivo 1", "Objetivo 2"]
  },
  "fases": [
    {
      "fase": "Fase 1 — Acolhimento e Psicoeducação (Semanas 1 a 4)",
      "foco": "Estabelecimento de aliança terapêutica e mapeamento de gatilhos",
      "intervencoes": ["Intervenção 1", "Intervenção 2", "Intervenção 3"]
    }
  ],
  "atividades_entre_sessoes": [
    {
      "titulo": "Registro de Pensamentos Disfuncionais",
      "objetivo": "Identificar gatilhos e pensamentos automáticos",
      "instrucoes": "Passo a passo claro e acolhedor para o paciente..."
    }
  ],
  "indicadores_progresso": ["Indicador 1", "Indicador 2"]
}
```

# FLUXO DO FRONTEND & DOCUMENTOS PDF
Integre na aba **Assistente IA & Documentos** (`src/components/paciente/DocumentosClinicosSection.tsx`) e no modal de sessão:

1. **Ações rápidas com loading dinâmico:**
   - Botões: **"Gerar Plano Terapêutico com IA"**, **"Gerar Atividade para o Paciente"** e **"Criar Documento Manual"**.
   - Durante a chamada, exibir mensagens dinâmicas (`"Analisando contexto clínico anonimizado..."`, `"Estruturando intervenções na sua abordagem..."`) e desabilitar cliques duplos.
2. **Editor Interativo por Abas:**
   - Exibir o plano gerado em abas editáveis (**Visão Geral & Metas**, **Fases & Intervenções**, **Atividades para o Paciente**), permitindo adicionar, editar ou remover qualquer item antes de salvar.
3. **Persistência no Neon:**
   - Ao clicar em **"Salvar Documento"**, inserir na tabela `documentos_clinicos` (`paciente_id`, `tipo`, `titulo`, `conteudo`, `gerado_por_ia`) via `neon` (`src/lib/neon.ts`) e atualizar o histórico imediatamente sem apagar documentos antigos.
4. **Exportação / Impressão Profissional em PDF:**
   - Gerar layout de impressão limpo em **azul e branco** com cabeçalho profissional (Nome do Psicólogo, CRP, Clínica, Cidade/UF) e rodapé de assinatura para:
     - **Plano Terapêutico / Atividade para o Paciente**
     - **Declaração de Comparecimento**
     - **Recibo de Pagamento de Sessão**

# TRATAMENTO DE ERROS E RESILIÊNCIA
- Utilizar componente `Alert` do projeto para feedback de sucesso e erro.
- Se a API falhar ou a `GEMINI_API_KEY` não estiver configurada, exibir mensagem amigável: *"Não foi possível gerar com IA no momento. Deseja tentar novamente ou criar um documento manualmente?"* com botões **Tentar novamente** e **Criar Manualmente** (abrindo o editor em branco).
- Validar com `try/catch` o `JSON.parse()` e o formato retornado para evitar crashes na interface.

# NÃO FAZER
- Não enviar nome completo, CPF, telefone ou e-mail do paciente para a API do Gemini.
- Não chamar a API do Gemini diretamente do frontend nem expor `GEMINI_API_KEY` com prefixo `VITE_`.
- Não deixar o rewrite do `vercel.json` interceptando `/api/*`.
- Não substituir nem apagar documentos anteriores ao salvar um novo.

# ENTREGÁVEIS DESEJADOS
1. Serverless Function `api/assistente-clinico.ts` + middleware local no `vite.config.ts` + `vercel.json` + `.env.example`.
2. Componentes de Assistente Clínico, editor por abas, fallback manual, histórico de documentos e impressão/PDF com CRP.
3. Validação final com `npm run lint` e `npm run build` sem erros.
