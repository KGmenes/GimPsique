# Saída de Emergência — Reset do 2FA da Conta de Administrador

Este guia é exclusivo para o dono do GimPsique e fica **fora da tela do sistema**.
Por segurança, **não existe botão, link nem senha secreta** no site para desativar o 2FA do administrador.

---

## Quando usar

Use este procedimento **somente** se você perder ao mesmo tempo:
1. O celular onde está o aplicativo autenticador (Google Authenticator / Authy / etc.), **e**
2. Os 8 códigos de recuperação de uso único salvos na ativação.

Se você ainda tiver um código de recuperação, use-o normalmente na tela de login sem precisar fazer este procedimento.

---

## Passo a passo no banco de dados (Neon)

1. Entre no painel do **Neon** com sua conta de proprietário.
2. Selecione o projeto do **GimPsique** e a branch de produção (`main` / `neondb`).
3. Abra o menu **SQL Editor**.
4. Execute o comando abaixo, substituindo `<seu-email-admin>` pelo e-mail da conta de administrador principal:

```sql
-- 1) Remove o registro do 2FA do administrador (incluindo códigos de recuperação vinculados)
DELETE FROM public.usuario_2fa
WHERE psicologo_id = (
  SELECT id
  FROM public.psicologos
  WHERE lower(email) = lower('<seu-email-admin>')
);

-- 2) Encerra sessões 2FA antigas dessa conta
DELETE FROM public.sessoes_2fa_verificadas
WHERE psicologo_id = (
  SELECT id
  FROM public.psicologos
  WHERE lower(email) = lower('<seu-email-admin>')
);
```

5. Feche o SQL Editor e acesse a tela de login normal do GimPsique.

---

## O que acontece automaticamente no próximo login

1. Você entra usando apenas o seu e-mail e a sua senha de administrador.
2. O servidor detecta automaticamente que a conta de administrador já tinha 2FA configurado antes e agora está sem registro ativo.
3. O sistema **registra o evento** no histórico de acessos do admin (`admin_login_logs`) e na auditoria administrativa (`admin_audit_logs`), informando data, hora, aparelho e IP.
4. O sistema **envia um e-mail de alerta** para o endereço do administrador avisando que houve um reset de emergência do 2FA.
5. A área `/admin` continua bloqueada até você **ativar um novo aplicativo autenticador** na tela exibida imediatamente após o login e guardar os novos códigos de recuperação.
