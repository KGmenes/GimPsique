# Segunda Casa Preparada (Standby sem Custo) — GimPsique

> Última revisão: 20/12/2026  
> **Status:** APENAS PREPARADA E DOCUMENTADA. Nenhum serviço pago foi contratado, ligado ou adicionado ao cartão.  
> **Regra obrigatória:** nenhum custo mensal novo sem aprovação expressa do Kevin com o preço na frente dele.

## 1. Arquitetura principal atual (custo R$ 0/mês)
- **Site e funções:** Vercel Hobby (12/12 funções serverless, 2/2 crons diários)
- **Banco e Auth:** Neon PostgreSQL Free (`sa-east-1` São Paulo)
- **Backup fora do Neon:** Vercel Blob Privado (`gru1` São Paulo, 14 cópias ≈ 2,2 MB)
- **Vigia externo:** GitHub Actions (a cada 30 min)
- **E-mail transacional:** Resend Free
- **Pagamento:** Asaas (taxa apenas por transação)

## 2. Opção de Segunda Casa para o Frontend + API (só ligar em emergência)
**Cloudflare Pages (plano Free — R$ 0/mês)**
- **Por que está pronta para uso:** o repositório já é um SPA Vite (`npm run build` → `dist/`) com rotas client-side e funções Node simples.
- **Como ativar somente se a Vercel cair por horas:**
  1. Conectar o repositório `KGmenes/GimPsique` no Cloudflare Pages (Free: largura de banda ilimitada para estáticos, 500 builds/mês).
  2. Configurar:
     - Build command: `npm run build`
     - Output directory: `dist`
     - Variáveis públicas: `VITE_NEON_AUTH_URL`, `VITE_NEON_DATA_API_URL`
  3. *(Atenção: as funções em `api/` precisariam ser adaptadas para Cloudflare Workers/Functions ou hospedadas em outro provedor gratuito como Render/Netlify Free; para **leitura imediata de contingência** da página pública e guias, o deploy estático já fica no ar em menos de 5 minutos.)*
  4. Apontar o DNS de `www.gimpsique.com.br` temporariamente para o provedor de contingência e voltar quando a Vercel normalizar.

## 3. Opção de Segunda Casa para o Banco (só ligar em emergência)
**Novo projeto gratuito em outro fornecedor PostgreSQL (ex.: Supabase Free — US$ 0/mês) ou novo branch Neon**
- **Como funciona com nosso backup:**
  1. Criar um banco vazio em menos de 3 minutos.
  2. Aplicar `database/schema.sql` + `database/migrations/`.
  3. Rodar o script oficial `scripts/backup-criptografado.mjs restaurar` usando a cópia mais recente baixada do **Vercel Blob Privado** e a chave `BACKUP_ENCRYPTION_KEY`.
  4. Atualizar `DATABASE_URL` na hospedagem e fazer Redeploy.
  - **Observação honesta:** as credenciais de login (`neon_auth`) são gerenciadas pelo Neon Auth; se o Neon inteiro deixasse de existir, seria necessário reconfigurar login/redefinição de senha no novo provedor, mas **todos os dados clínicos, pacientes, agenda, financeiro e recibos** voltariam íntegros do backup criptografado.

## 4. Tabela de opções pagas futuras (NÃO contratadas — só referência)
| Recurso futuro (opcional) | O que melhora | Preço de referência | Status |
|---|---|---|---|
| Vercel Pro | +100 funções, crons a cada minuto/hora, limites maiores | ~US$ 20/mês | Não contratado |
| Neon Launch / Scale | Mais compute, mais dias de histórico instantâneo (PITR), sem hibernação | a partir de ~US$ 19/mês | Não contratado |
| Resend Pro | Até 50.000 e-mails/mês (sem limite de 100/dia) | ~US$ 20/mês | Não contratado |
| GitHub Repositório Privado | Código fechado no GitHub (hoje `KGmenes/GimPsique` está **público**) | **R$ 0/mês (grátis!)** | Recomendado fazer quando quiser |

> **Dica de segurança imediata (grátis):** tornar o repositório `KGmenes/GimPsique` **privado** no GitHub (*Settings → General → Danger Zone → Change repository visibility*) custa **R$ 0,00** e esconde o código-fonte de terceiros. (Como nenhum segredo está no código, não há vazamento hoje, mas fechar o repositório aumenta a proteção.)
