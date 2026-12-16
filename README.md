# KMM Pay — Receitas e Despesas (Android)

App Android (Expo / React Native) para controle financeiro pessoal.

## Funcionalidades
- **Cadastro de receitas e despesas**: descrição, valor, categoria, vencimento, status pago/recebido e repetição mensal (parcelas).
- **Dashboard interativo**: visão *mês a mês* e *anual*, saldo previsto x realizado, gráfico receitas x despesas (toque no mês para detalhar), tabela consolidada com saldo acumulado, comparativo entre anos e despesas por categoria.
- **Contas a pagar / a receber**: agrupadas em vencidas, próximos 7 dias e futuras; marcar como pago com um toque.
- **Notificações no aparelho**: lembrete N dias antes e no dia do vencimento (horário configurável) e resumo de contas vencidas. Funcionam offline (notificações locais agendadas).


### URL de retorno dos e-mails (obrigatório)
Em **Authentication › URL Configuration**:
- **Site URL:** `kmmpay://auth`
- **Redirect URLs:** adicione `kmmpay://**`

Sem isso, o link do e-mail de confirmação abre `localhost:3000` no navegador.

## Segurança e LGPD
- **Conta online (Supabase Auth, projeto `kmmpay`, região São Paulo)**: cadastro com nome, e-mail e senha forte; confirmação do e-mail por **código de 6 dígitos**; login; **esqueci a senha com código enviado por e-mail** e reenvio do código (espera de 60 s entre envios); troca de senha; sair; excluir conta.
- Senha forte: 8+ caracteres, maiúscula, minúscula, número, especial, sem nome/e-mail/senhas comuns. Mensagens de erro genéricas (não revelam se o e-mail existe) e bloqueio progressivo após 5 erros.
- Sessão guardada no armazenamento seguro do Android (Keystore).
- **Desbloqueio rápido**: PIN, padrão, rosto ou digital; bloqueio automático após 1 min em segundo plano.
- **LGPD**: consentimento versionado, exportação, exclusão de dados e da conta (`delete_my_account`), revogação.
- Lançamentos financeiros ficam no aparelho, separados por usuário.

> App nativo não usa cookies; o equivalente (armazenamento local) está coberto pelo consentimento.
> Preencha os dados do controlador/DPO em `src/legal.ts`.

### Configuração obrigatória no painel do Supabase (projeto kmmpay)
1. **Authentication › Emails › Templates** — para o app receber *código* em vez de link:
   - *Confirm signup*: assunto `Seu código KMM Pay`, corpo contendo `Seu código de confirmação: <h2>{{ .Token }}</h2>`
   - *Reset password*: assunto `Redefinir senha KMM Pay`, corpo contendo `Seu código para redefinir a senha: <h2>{{ .Token }}</h2>`
2. **Authentication › Sign In / Providers › Email**: manter *Confirm email* ligado; *Email OTP length* = 6.
3. **Authentication › Policies (Passwords)**: tamanho mínimo 8 e exigir minúsculas, maiúsculas, números e símbolos.
4. **Authentication › Emails › SMTP**: configurar um SMTP próprio (ex.: Resend). O envio padrão do Supabase é limitado a poucos e-mails por hora e serve só para testes.

As chaves públicas estão em `.env` (`EXPO_PUBLIC_SUPABASE_URL` e `EXPO_PUBLIC_SUPABASE_KEY`).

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

## Atualizações pelo ar (sem reinstalar o APK)
O app usa `expo-updates` com um servidor próprio no Supabase (função `updates` + bucket `updates`).
Cada atualização é **assinada** (RSA-SHA256): o app só aceita pacotes assinados com a chave
privada correspondente a `certs/certificate.pem`.

Publicar uma atualização (mudanças em telas/código JS, textos, imagens):
```bash
KMM_OTA_TOKEN=<token de publicação> KMM_OTA_KEY=/caminho/ota-private-key.pem NODE_USE_ENV_PROXY=1 node scripts/publish-update.mjs "descrição"
```
O celular baixa ao abrir o app e oferece reiniciar. Em Ajustes › Aplicativo há "Buscar atualização".

**Precisa de APK novo** quando mudar módulo nativo, permissão ou configuração Android do `app.json`.
Nesse caso, aumente `runtimeVersion` (ex.: `"1"` → `"2"`), `version` e `android.versionCode`.

Guarde fora do repositório: `ota-private-key.pem` e o token de publicação.
