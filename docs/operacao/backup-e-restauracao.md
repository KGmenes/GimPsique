# Backup Criptografado fora do Neon e Restauração — GimPsique

> Última revisão: 20/12/2026  
> Princípio: não prometemos que o sistema nunca vai cair; o compromisso é estar preparado com cópia segura fora do banco principal e restauração testada.

## 1. Onde o backup fica guardado e quando roda
- **Local:** armazenamento privado **Vercel Blob Privado** (`gimpsique-backups-privado`, região `gru1` — São Paulo), **fora do Neon** (fornecedor e infraestrutura separados).
- **Acesso:** estritamente privado (`access: "private"`). Nenhuma cópia tem URL pública, nenhuma cópia vai para o GitHub e nenhum dado de paciente vai por e-mail comum.
- **Horário automático:** todos os dias às **03:00 (horário de Brasília)** (`06:00 UTC`), junto ao job diário `/api/backup-email`, horário mais calmo do consultório.
- **Execução manual:** no painel **Administração → Backup e Vigia**, botão **Executar backup agora**.
- **Retenção:** guarda automaticamente as **14 cópias mais recentes**. Quando entra a 15ª, a mais antiga é removida sozinha.
- **Custo novo:** **R$ 0,00/mês** (volume atual de 14 cópias criptografadas ≈ 2,2 MB, menos de 0,3% da cota gratuita de 1 GB do Vercel Blob Hobby).

## 2. Como os dados são protegidos
- Cada cópia inclui todas as tabelas do schema `public` (hoje `41` tabelas), compactadas com `gzip` e criptografadas com **AES-256-GCM** (IV aleatório de 12 bytes + tag de autenticação de 16 bytes) antes de sair do servidor.
- **Nenhuma senha em texto aberto:** senhas e sessões ficam no schema gerenciado `neon_auth`, com hash seguro. O backup do schema `public` guarda prontuários, pacientes, agenda, financeiro, recibos, configurações e metadados.
- **Checksum:** toda cópia salva o `SHA-256` do arquivo criptografado em `public.sistema_backups_log`.
- **Chave de criptografia (`BACKUP_ENCRYPTION_KEY`):** variável secreta (`sensitive`) somente na Vercel em produção. Guarde uma cópia dessa chave no seu gerenciador de senhas pessoal. **Sem essa chave não é possível abrir os arquivos `.json.gz.enc`.**

### Como gerar e cadastrar `BACKUP_ENCRYPTION_KEY` (se precisar criar ou trocar)
1. No terminal local, gere uma chave aleatória de 32 bytes em base64 (sem salvar em arquivo):
   ```powershell
   node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
   ```
2. Copie o resultado e guarde no seu gerenciador de senhas.
3. Na Vercel: projeto **gim-psique → Settings → Environment Variables → Add New**.
   - Key: `BACKUP_ENCRYPTION_KEY`
   - Value: *(cole a chave gerada)*
   - Type: **Sensitive** (Environment: **Production**)
4. Faça um Redeploy na Vercel para a função carregar a variável.

## 3. Como baixar a cópia mais recente
1. Entre como administrador principal (com 2FA verificado se ativo).
2. Abra **Administração → Backup e Vigia**.
3. Confira a data, status e tamanho da última cópia.
4. Clique em **Baixar cópia mais recente** — o download passa direto pelo backend autenticado (nunca abre URL pública) e fica registrado na auditoria.

## 4. Passo a passo para restaurar em um banco separado (sem tocar na produção)
1. **Crie um banco/branch novo e vazio** (ex.: um novo projeto ou branch no Neon, ou PostgreSQL compatível).
2. **Aplique a estrutura das tabelas** (`database/schema.sql` + migrações em `database/migrations/`), se for um banco criado do zero.
3. **Baixe a cópia `.json.gz.enc`** pelo painel Admin → Backup e Vigia.
4. **Confira a integridade (opcional):** compare o `SHA-256` do arquivo baixado com o exibido no log do Admin.
5. **Execute a restauração via script oficial** (o script recusa rodar por cima de `DATABASE_URL` de produção):
   ```powershell
   $env:BACKUP_ENCRYPTION_KEY = '<sua_chave_base64>'
   node scripts/backup-criptografado.mjs restaurar --in caminho/gimpsique-AAAA-MM-DDTHH-mm-ss.json.gz.enc --target-url '<postgres_url_do_banco_novo>'
   ```
6. O script:
   - Descriptografa e descompacta **somente em memória** (não deixa arquivo aberto em disco).
   - Ordena automaticamente as tabelas pelas chaves estrangeiras (pais antes de filhos — funciona sem superusuário no Neon).
   - Trunca as tabelas do destino, desativa temporariamente triggers de usuário (para evitar duplicidade de eventos automáticos), insere em lotes e reativa todos os triggers antes do `COMMIT`.
   - Em qualquer erro, faz `ROLLBACK` completo.
7. **Valide os totais** comparando `psicologos`, `pacientes`, `sessoes`, `transacoes_financeiras` e `recibos_emitidos` antes de apontar o sistema para o novo banco.

## 5. Prova do teste real de restauração (20/12/2026)
- **Ambiente isolado usado:** branch temporário do Neon `temp-restore-test-prompt29` (`br-solitary-waterfall-b6155ncp`), sem tocar na produção `main`.
- **Resultado:** `ok: true`, **0 divergências** em **41 tabelas (`627` registros)**.
- **Tempo total (snapshot + gzip + AES-256-GCM + decrypt + restauração completa):** `1,9 s`.
- **Tamanho bruto → criptografado:** `726,7 KB` → `161,5 KB` (`22,2%`).
- **Amostra conferida no branch restaurado:** `psicologos: 6`, `pacientes: 123`, `sessoes: 159`, `transacoes_financeiras: 23`, `documentos_clinicos: 3`, `recibos_emitidos: 7`, `mundo_fontes: 22`, `mundo_noticias: 154`, `sistema_versoes_novidades: 3`.
- **Melhorias reais descobertas e já corrigidas no teste:**
  1. Neon não permite `SET LOCAL session_replication_role = 'replica'` sem superusuário → trocado por ordenação topológica real de chaves estrangeiras.
  2. Trigger `AFTER INSERT` de `psicologos` duplicava `assinatura_eventos` durante a carga → adicionado `DISABLE TRIGGER USER` / `ENABLE TRIGGER USER` dentro da mesma transação.
