# KMM Pay — Receitas e Despesas (Android)

App Android (Expo / React Native) para controle financeiro pessoal.

## Funcionalidades
- **Cadastro de receitas e despesas**: descrição, valor, categoria, vencimento, status pago/recebido e repetição mensal (parcelas).
- **Dashboard interativo**: visão *mês a mês* e *anual*, saldo previsto x realizado, gráfico receitas x despesas (toque no mês para detalhar), tabela consolidada com saldo acumulado, comparativo entre anos e despesas por categoria.
- **Contas a pagar / a receber**: agrupadas em vencidas, próximos 7 dias e futuras; marcar como pago com um toque.
- **Notificações no aparelho**: lembrete N dias antes e no dia do vencimento (horário configurável) e resumo de contas vencidas. Funcionam offline (notificações locais agendadas).

## Segurança e LGPD
- **Conta local**: cadastro com nome, e-mail e senha forte (8+ caracteres, maiúscula, minúscula, número, especial; sem nome/e-mail/senhas comuns). Senha guardada como PBKDF2-SHA256 + salt no armazenamento seguro do Android (Keystore).
- **Login** com mensagem genérica de erro e bloqueio progressivo após 5 tentativas; sessão de 30 dias; troca de senha; sair.
- **Recuperação de senha** por código de recuperação exibido no cadastro (não há servidor).
- **Desbloqueio rápido**: PIN de 6 dígitos, padrão (desenho 3×3), rosto ou digital; bloqueio automático após 1 min em segundo plano.
- **LGPD**: consentimento versionado (política de privacidade e termos), exportação dos dados, exclusão total e revogação do consentimento.
- Validação e saneamento das entradas e dos dados salvos; backup automático do Android desativado.

> App nativo não usa cookies; o equivalente (armazenamento local) está coberto pelo consentimento.
> Preencha os dados do controlador/DPO em `src/legal.ts`.

Os dados ficam salvos somente no próprio aparelho.

## Rodar em desenvolvimento
```bash
npm install
npx expo start --android
```
> Notificações exigem um *development build* (`npx expo run:android`) — o Expo Go tem limitações para notificações.

## Gerar APK
```bash
npm i -g eas-cli
eas build -p android --profile preview
```
