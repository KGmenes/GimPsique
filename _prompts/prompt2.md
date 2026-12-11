# Prompt 2 — Autenticação + Base Visual Azul e Branco (GimPsique)

Vamos estruturar a base frontend do **GimPsique** e implementar a autenticação completa do sistema, permitindo que o psicólogo crie sua conta profissional e faça login com segurança utilizando o **Neon Auth** configurado no projeto **"GimPsique"** (`@neondatabase/neon-js` + `BetterAuthReactAdapter()`).

## Tela de Login (`/login`)
- Campo de e-mail
- Campo de senha (com botão para exibir/ocultar senha)
- Botão **"Entrar"** com estado de carregamento
- Link **"Não tem conta? Cadastre-se"**

## Tela de Cadastro (`/cadastro`)
- Campo de nome completo (obrigatório)
- Campo de e-mail (obrigatório)
- Campo de CRP (opcional no cadastro, ex.: `06/123456`, editável depois em Configurações)
- Seletor de abordagem terapêutica (TCC, Psicanálise, Gestalt-terapia, Sistêmica, Humanista, ACT, Integrativa, Outra)
- Campo de senha (mínimo 9 caracteres, com indicador visual de força/requisito)
- Campo de confirmar senha
- Botão **"Criar conta"**
- Link **"Já tem conta? Faça login"**

## Regras importantes
- Configurar o cliente unificado do Neon em `src/lib/neon.ts` usando `VITE_NEON_AUTH_URL` e `VITE_NEON_DATA_API_URL` com `BetterAuthReactAdapter()`
- Após o cadastro bem-sucedido no Neon Auth, salvar o perfil profissional (`nome`, `email`, `crp`, `abordagem`) na tabela `psicologos` do Neon (`auth_user_id` preenchido automaticamente pelo banco)
- Após o login bem-sucedido, garantir que o perfil exista em `psicologos` (criando automaticamente caso ainda não exista) e redirecionar para o Dashboard (`/`)
- Se o login ou cadastro falhar, exibir mensagem de erro clara, amigável e em português (usando componente `Alert`)
- A senha deve ter no mínimo **9 caracteres**
- Manter a sessão ativa entre recarregamentos da página para que o psicólogo não precise fazer login toda vez que abrir o sistema
- Proteger as rotas privadas (redirecionando visitantes não autenticados para `/login`)
- Se já estiver logado e tentar acessar `/login` ou `/cadastro`, redirecionar diretamente para o Dashboard (`/`)

## Stack
- React + Vite
- TypeScript
- Tailwind CSS
- Shadcn/UI (componentes limpos, acessíveis e reutilizáveis)
- `lucide-react` para ícones
- `react-router-dom` para rotas
- `@neondatabase/neon-js` (Neon Auth + Neon Data API)

## Design — Identidade Comercial Azul e Branco
- Visual **sofisticado, calmo, clínico e pronto para venda (SaaS premium)**
- Paleta predominante **azul e branco**:
  - Azul clínico profundo (`#1E3A8A` / `#1D4ED8`) para autoridade e destaques
  - Azul cobalto (`#2563EB`) para ações principais
  - Azul névoa (`#F0F6FF` / `#EFF6FF`) para superfícies suaves e badges
  - Branco puro (`#FFFFFF`) e cinza ardósia claro (`#F8FAFC`) nos cards e fundo
- Tipografia refinada: `Plus Jakarta Sans` (marca e títulos) + `Inter` (interface)
- Layout **split-screen** elegante nas telas de Login e Cadastro: painel institucional azul à esquerda destacando os pilares do GimPsique (Prontuário CFP, Privacidade & LGPD, Assistente IA) e formulário limpo em branco à direita
- Logotipo próprio **"GimPsique"** com ícone minimalista integrando o símbolo **Ψ (Psi)** em destaque
