# Plano B para Quedas — GimPsique

> Última revisão: 20/12/2026  
> Este guia diz exatamente o que fazer se **site**, **banco**, **e-mail** ou **pagamento** parar de responder. Sem pânico, sem improviso e sem custo novo escondido.

---

## Como o Vigia avisa o Kevin
- **Workflow automático gratuito:** `.github/workflows/vigia-gimpsique.yml` (roda a cada **30 minutos** no GitHub Actions).
- **Endpoint de saúde sem dados pessoais:** `GET https://www.gimpsique.com.br/api/backup-email?health=1`.
- **Regras anti-spam:** envia e-mail em português simples para `gimeneskevin@gmail.com` **apenas quando algo cai**, envia novo aviso **quando voltar ao normal** (com duração aproximada) e só manda lembrete se continuar caído por **6 horas seguidas**. Nunca repete a cada minuto.
- **Segundo canal independente:** se o próprio site/Vercel ou o Resend cair, o job do GitHub Actions falha e o GitHub envia notificação de falha direto para o e-mail do dono do repositório.

---

## 1. Se o SITE cair (`www.gimpsique.com.br` / Vercel)
- **O que o psicólogo vê:** tela de erro do navegador ou página em branco; não consegue abrir agenda, prontuário ou financeiro.
- **O que continua funcionando:**
  - Os dados no banco Neon continuam intactos e salvos.
  - Cobranças e assinaturas já criadas no Asaas continuam rodando (o webhook só precisa reenviar depois que voltar).
  - Os jogos públicos não carregam enquanto o domínio estiver fora.
- **O que o Kevin faz (passo a passo):**
  1. Confira https://www.vercel-status.com para ver se é instabilidade geral da Vercel.
  2. Se for erro só do último deploy: abra **Vercel → gim-psique → Deployments**, escolha o último deploy marcado `READY` antes da queda e clique em **Instant Rollback**.
  3. Se o domínio `www.gimpsique.com.br` não abrir mas o link `.vercel.app` abrir: confira **Vercel → Settings → Domains** e o DNS no registrador.
  4. Se a Vercel estiver fora do ar por mais de 1 hora, ative a **Segunda Casa** descrita em `docs/operacao/segunda-casa-standby.md`.
- **Tempo estimado:**
  - Rollback de deploy: **2 a 5 minutos**.
  - Instabilidade externa da Vercel: depende do fornecedor (ou **15–30 min** trocando DNS para a segunda casa).

---

## 2. Se o BANCO cair (Neon PostgreSQL)
- **O que o psicólogo vê:** a página de vendas carrega, mas login, agenda, pacientes, prontuário e financeiro mostram erro temporário de conexão.
- **O que continua funcionando:**
  - Página de vendas e guias públicos (estáticos).
  - Jogos públicos do Cantinho Lúdico (não dependem do banco).
  - Cópias criptografadas fora do Neon no **Vercel Blob Privado**.
- **O que o Kevin faz (passo a passo):**
  1. Confira https://neonstatus.com e o console do Neon (região `sa-east-1` São Paulo).
  2. Verifique se o endpoint compute está `active` ou suspenso (se travado, clique em **Restart endpoint**).
  3. Verifique se o limite gratuito de compute/armazenamento foi atingido (aviso no topo do console Neon).
  4. Em caso extremo de corrupção ou perda de branch: siga `docs/operacao/backup-e-restauracao.md` para restaurar a cópia mais recente do **Vercel Blob Privado** em um novo banco e atualize `DATABASE_URL` na Vercel.
- **Tempo estimado:**
  - Restart de endpoint: **2 a 5 minutos**.
  - Restauração em banco novo: **10 a 20 minutos**.

---

## 3. Se o E-MAIL cair (Resend)
- **O que o psicólogo vê:** o sistema inteiro continua funcionando; apenas e-mails automáticos (lembrete 24h antes, confirmação de e-mail no cadastro e backup por e-mail) atrasam ou falham.
- **O que continua funcionando:**
  - Login de contas existentes, agenda, prontuário, financeiro, recibos, Receita Saúde, Thami, Cantinho Lúdico, Mundo da Psicologia.
  - Botões de **WhatsApp** (lembrete e cobrança gentil funcionam normalmente, pois abrem o app do próprio psicólogo).
  - Cadastros novos **não ficam travados** (regra de segurança: entram como pendente de confirmação de e-mail se o Resend falhar).
- **O que o Kevin faz (passo a passo):**
  1. Confira https://resend-status.com e o painel do Resend (**Domains → gimpsique.com.br**).
  2. Confira se a cota mensal gratuita foi atingida (plano Free: 3.000 e-mails/mês, 100/dia).
  3. Verifique se `RESEND_API_KEY` continua válida na Vercel (e no GitHub Actions).
  4. Enquanto resolve, oriente quem precisar usar o botão **Lembrar no WhatsApp**.
- **Tempo estimado:** **5 a 15 minutos** (ou aguardar renovação diária se bater cota de 100/dia).

---

## 4. Se o PAGAMENTO cair (Asaas)
- **O que o psicólogo vê:** uso diário normal; apenas gerar novo link de assinatura ou confirmar pagamento recém-feito atrasa.
- **O que continua funcionando:**
  - Todos os psicólogos já ativos continuam acessando agenda, prontuário, financeiro, recibos, Thami, Cantinho Lúdico e Mundo da Psicologia.
  - Quem tiver o prazo vencendo durante a queda pode ser liberado manualmente em **Administração → Psicólogos → Liberar dias** (sem cobrar nada a mais).
- **O que o Kevin faz (passo a passo):**
  1. Confira https://status.asaas.com e o painel do Asaas (**Integrações → Webhooks**).
  2. Confira se o webhook aponta para `https://www.gimpsique.com.br/api/asaas-webhook` e está ativo.
  3. Se algum pagamento foi pago durante a queda e não liberou sozinho: reenvie o evento pelo painel do Asaas ou libere manualmente em **Administração → Psicólogos → Liberar acesso**.
  4. Se a `ASAAS_API_KEY` tiver sido revogada/expirada, gere nova chave no Asaas, atualize na Vercel e faça Redeploy.
- **Tempo estimado:** **5 a 15 minutos**.
