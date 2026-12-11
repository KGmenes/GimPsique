# Prompt 7 — Auditoria de Segurança, LGPD/CFP e Deploy em Produção (GimPsique)

Você é um engenheiro de cibersegurança responsável por revisar e preparar o projeto **"GimPsique"** para produção comercial.

# OBJETIVO

Garantir que o sistema está correto, seguro, aderente às boas práticas de privacidade clínica (LGPD / CFP) e pronto para deploy na Vercel (com ou sem IA ativa), validando código, banco de dados Neon, variáveis de ambiente, Git e build antes de publicar.

# VERIFICAÇÃO DO PROJETO

Revise todo o projeto e valide objetivamente cada item abaixo:

## 1. Estrutura geral e build
- Todos os arquivos essenciais existem (`package.json`, `vite.config.ts`, `vercel.json`, `index.html`, `src/App.tsx`, `database/schema.sql`, `.gitignore`, `.env.example`)
- Não há imports quebrados ou erros de TypeScript
- Executar `npm run lint` (sem erros bloqueantes)
- Executar `npm run build` (`tsc -b && vite build`) e confirmar que a pasta `dist/` é gerada sem erros

## 2. Integração com Neon & RLS
- Conexão estabelecida corretamente via `VITE_NEON_AUTH_URL` e `VITE_NEON_DATA_API_URL` do projeto **GimPsique**
- Autenticação funcionando (Better Auth / Neon Auth)
- **RLS (Row Level Security)** habilitado e respeitado em todas as 5 tabelas do schema `public` (`psicologos`, `pacientes`, `sessoes`, `documentos_clinicos`, `transacoes_financeiras`)
- Role `anonymous` sem nenhuma permissão nas tabelas clínicas
- Políticas `WITH CHECK` impedindo vínculo cruzado de `paciente_id` ou `sessao_id` entre psicólogos diferentes

## 3. Variáveis de ambiente, Segurança e LGPD
Verificar em todo o código (`src/`, `api/` e arquivos públicos):
- Nenhuma chave privada, token secreto, API Key ou connection string (`postgresql://...`, `AIza...`, `sk-...`, `SECRET`, etc.) está:
  - hardcoded no código
  - exposta no frontend (nunca usar prefixo `VITE_` para `GEMINI_API_KEY` ou `DATABASE_URL`)
  - versionada no repositório
- O payload enviado para `api/assistente-clinico.ts` **não** contém nome completo, CPF, e-mail ou telefone do paciente
- **Anotações privadas** (`anotacoes_privadas`) nunca são exportadas em documentos/prontuários compartilháveis com o paciente

## 4. Arquivo `.env` e `.env.example`
Verificar se `.env` existe localmente (apenas para desenvolvimento) e se `.env.example` documenta todas as chaves sem valores reais:

```env
VITE_NEON_AUTH_URL="https://SEU-ENDPOINT.neonauth.sa-east-1.aws.neon.tech/neondb/auth"
VITE_NEON_DATA_API_URL="https://SEU-ENDPOINT.apirest.sa-east-1.aws.neon.tech/neondb/rest/v1"
GEMINI_API_KEY=""
```

## 5. `.gitignore` e rastreamento no Git
Verificar se `.gitignore` contém:
- `.env`, `.env.local`, `.env.*.local`
- `node_modules`
- `dist`
- `.vercel`

Confirmar com `git ls-files .env` (quando houver repositório Git) que o `.env` **não** está rastreado.

# PROBLEMAS COMUNS A IDENTIFICAR
- Uso de `GEMINI_API_KEY` ou `DATABASE_URL` no frontend (`VITE_*`)
- `.env` versionado ou rastreado no GitHub
- Rewrite da SPA no `vercel.json` bloqueando `/api/assistente-clinico`
- Falha de conexão com Neon ou ausência de políticas RLS / permissões excessivas para `anonymous`
- Vazamento de dados identificáveis (PII) para a API de IA
- Ausência de tratamento de erro nas requisições
- Pasta local sem repositório Git inicializado

# DEPLOY — PASSO A PASSO

Se tudo estiver correto, verificar o estado do Git (`git status`) e gerar instruções completas para o usuário (não executar `git push` nem alterar `git config --global` sem confirmação explícita):

## Repositório oficial
- URL do repositório: `https://github.com/KGmenes/GimPsique.git`

## 1. Configuração inicial do Git (apenas se ainda não estiver configurado)
```powershell
git config --global user.name "KGmenes"
git config --global user.email "gimeneskevin@gmail.com"
```

## 2. Inicializar, commitar e enviar
```powershell
git init
git branch -M main
git remote add origin https://github.com/KGmenes/GimPsique.git
git status
git add .
git commit -m "feat: estrutura inicial completa do sistema GimPsique"
git push -u origin main
```

## 3. Configuração na Vercel
- Projeto Vercel: `https://vercel.com/nutri-gimenes/gim-psique`
- Domínio de produção: `https://gim-psique.vercel.app`
- Domínio de preview/deployment: `https://gim-psique-cdtychu72-nutri-gimenes.vercel.app`
- Framework Preset: `Vite`
- Build command: `npm run build`
- Output directory: `dist`
- Variáveis de ambiente no painel da Vercel (**Settings → Environment Variables**):
  - `VITE_NEON_AUTH_URL`
  - `VITE_NEON_DATA_API_URL`
  - `GEMINI_API_KEY` *(somente se utilizar o Assistente IA)*
- Adicionar os domínios da Vercel (`https://gim-psique.vercel.app` e `https://gim-psique-cdtychu72-nutri-gimenes.vercel.app`) nos **Trusted Domains / Origins** do **Neon Auth** no projeto **GimPsique** (para que o login e a sessão funcionem de qualquer lugar pelo link público).

# NÃO FAZER
- Não ignorar erros de lint ou build antes do deploy
- Não subir `.env`, `node_modules` ou `dist` para o GitHub
- Não expor `GEMINI_API_KEY` ou connection string do banco no frontend
- Não executar `git push --force` automaticamente sem confirmação do usuário

# CRITÉRIO DE SUCESSO
- Build e lint aprovados sem erros
- Repositório sincronizado no GitHub sem arquivos sensíveis
- Sistema online funcional na Vercel com Neon Auth, Data API, RLS ativo e IA segura via serverless function
