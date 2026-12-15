# KMM Pay — Receitas e Despesas (Android)

App Android (Expo / React Native) para controle financeiro pessoal.

## Funcionalidades
- **Cadastro de receitas e despesas**: descrição, valor, categoria, vencimento, status pago/recebido e repetição mensal (parcelas).
- **Dashboard interativo**: visão *mês a mês* e *anual*, saldo previsto x realizado, gráfico receitas x despesas (toque no mês para detalhar), tabela consolidada com saldo acumulado, comparativo entre anos e despesas por categoria.
- **Contas a pagar / a receber**: agrupadas em vencidas, próximos 7 dias e futuras; marcar como pago com um toque.
- **Notificações no aparelho**: lembrete N dias antes e no dia do vencimento (horário configurável) e resumo de contas vencidas. Funcionam offline (notificações locais agendadas).

Os dados ficam salvos no próprio aparelho (AsyncStorage).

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
