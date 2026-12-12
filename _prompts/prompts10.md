Implemente no GimPsique o teste grátis de 14 dias e a cobrança mensal via Asaas, para o cadastro deixar de depender de aprovação manual e o acesso liberar/bloquear sozinho conforme o pagamento.

## Parte 1 — Preparação da conta Asaas (feita pelo dono, fora do código)
Antes de integrar, a conta Asaas do dono precisa estar pronta para receber:
1. Conta Asaas criada como pessoa física e aprovada.
2. Chave Pix cadastrada na conta Asaas, no menu Pix > Minhas chaves. Usar chave aleatória, nunca o CPF, para não expor o documento do dono na página pública de pagamento. O cadastro da chave pode pedir validação do dispositivo por SMS; se o SMS não chegar, resolver com a operadora/recarga antes — sem chave Pix cadastrada, o Asaas não oferece Pix no link, só cartão e boleto.
3. Link/assinatura de R$ 49,00/mês criado no Asaas com as formas de pagamento: Pix, cartão de crédito e boleto (boleto como última opção, nunca pré-selecionado). Descrição: "GimPsique - Sistema Para Psicólogos".
4. Enquanto a conta for pessoa física, o Pix da mensalidade é manual: a cobrança chega todo mês e o cliente paga. Pix Automático (débito sozinho) só entra depois, quando houver CNPJ e liberação do Asaas. O cartão renova sozinho desde o início.
5. Verificar nas configurações se dá para ocultar o CPF do recebedor na página pública de pagamento.

## Parte 2 — Teste grátis no GimPsique
1. Ao se cadastrar, o psicólogo entra direto no sistema com 14 dias de teste grátis, sem cartão. Guardar no banco a data de fim do teste (trial_ends_at).
2. Durante o teste, mostrar um aviso discreto no topo: "Você está no período de teste — faltam X dias", com botão "Assinar agora".
3. Nas Configurações, mostrar o estado da conta: "Teste grátis até dd/mm/aaaa" ou "Assinatura ativa até dd/mm/aaaa", com botão para assinar/renovar.

## Parte 3 — Assinatura e pagamento
1. A assinatura é mensal, R$ 49,00, cobrada pelo Asaas (Pix, boleto ou cartão). Usar o checkout/link de pagamento hospedado do Asaas: o cliente paga na página do Asaas, nunca dentro do GimPsique. O sistema NÃO guarda número de cartão nem dado bancário de ninguém.
2. O botão "Assinar agora" leva para o pagamento já identificado com a conta do cliente no GimPsique (referência externa), para o sistema saber quem pagou. Link solto sem identificação não libera acesso de ninguém.
3. O Asaas avisa o GimPsique por webhook quando um pagamento é confirmado. Ao receber a confirmação, estender o acesso pago da conta por 30 dias (campo paid_until). Webhook precisa validar a autenticidade da chamada (token de webhook do Asaas) e ser idempotente (o mesmo aviso duas vezes não pode estender o acesso duas vezes).
4. Quando o teste acabar sem assinatura, ou o paid_until vencer: dar 3 dias de tolerância com aviso, depois bloquear o acesso às telas do sistema mostrando uma tela simples "Seu período de teste acabou" com botão para assinar. Os dados do cliente NÃO são apagados no bloqueio.

## Parte 4 — Painel do administrador: liberação manual e desconto
Na aba de admin, para cada conta de cliente, o dono precisa conseguir:
1. Liberar acesso por X dias: campo para digitar a quantidade de dias (30, ou menos, ou mais) e botão "Liberar acesso". Os dias somam a partir de hoje ou a partir do paid_until atual, o que for maior — liberar nunca encurta um acesso já pago. Serve para quem pagou no Pix direto com o dono (aprovação manual), cortesia, compensação por problema, etc.
2. Bloquear acesso manualmente a qualquer momento, sem apagar dados.
3. Desconto na próxima fatura: campo de porcentagem (X%) que vale só para a próxima cobrança daquela conta. A próxima fatura do Asaas sai com o desconto aplicado (ex.: 20% de desconto = R$ 39,20) e, depois de paga, o desconto é consumido e volta ao preço cheio de R$ 49,00. Mostrar na tela do admin e nas Configurações do cliente que há desconto ativo e de quanto.
4. Histórico por conta: lista de tudo que aconteceu com a conta — cadastro, fim do teste, pagamentos confirmados (valor, forma, data), liberações manuais (quantos dias, quando), descontos concedidos e usados, bloqueios. O dono precisa enxergar de relance: quem está em teste, quem pagou, quem vence nos próximos dias e quem está bloqueado.

## Segurança (obrigatório)
- Chave de API do Asaas e token do webhook somente em variáveis de ambiente na Vercel, nunca no código, nunca no GitHub, nunca no frontend. Documentar o nome de cada variável e onde pegar o valor no painel do Asaas.
- Toda consulta ao banco continua filtrada pelo profissional dono dos dados (RLS), como já é hoje.
- Nunca confiar só no retorno do navegador para liberar acesso: quem libera é o webhook confirmado do Asaas (ou o administrador manualmente).
- A aba de admin só é acessível pela conta do dono; cliente comum nunca vê nem acessa essa área, nem por URL direta.
