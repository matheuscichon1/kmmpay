export const PRIVACY_POLICY = `POLÍTICA DE PRIVACIDADE — KMM Pay (versão 1.3)

Esta política segue a Lei Geral de Proteção de Dados (Lei nº 13.709/2018 — LGPD).

1. Quais dados tratamos
• Dados de cadastro: nome e e-mail, usados para criar sua conta, permitir o login e enviar códigos de confirmação e de redefinição de senha.
• Sua senha nunca é armazenada em texto: o provedor de autenticação guarda apenas um hash criptográfico (bcrypt).
• Lançamentos financeiros que você cadastra: descrição, valor, categoria, vencimento e status.
• Opcionalmente, nome, CPF/CNPJ e chave Pix de favorecidos ou pagadores. CPF/CNPJ e chaves Pix são criptografados (AES-256-GCM) com uma chave exclusiva guardada no armazenamento seguro do Android e exibidos sempre mascarados.
• Preferências do app (lembretes, horário, bloqueio).
• O PIN de acesso é guardado apenas como hash criptográfico no armazenamento seguro do Android.
Não coletamos CPF, localização, contatos nem dados de uso.

2. Onde ficam os dados
• Conta (nome, e-mail e hash da senha): no serviço de autenticação Supabase, em servidores localizados em São Paulo (Brasil), que atua como operador dos dados.
• Lançamentos financeiros e preferências: somente neste aparelho, separados por usuário. Não são enviados pela internet.
Nada é vendido ou compartilhado com terceiros para outras finalidades. O backup automático do Android está desativado para este app.

3. Finalidade e base legal
Os dados servem exclusivamente para organizar suas receitas e despesas e enviar lembretes de vencimento (art. 7º, I — consentimento).

4. Notificações
Os lembretes são agendados localmente no aparelho. Você pode desativá-los a qualquer momento em Ajustes ou nas configurações do Android.

5. Seus direitos (art. 18)
• Acesso e portabilidade: em Ajustes › Exportar meus dados.
• Correção: edite qualquer lançamento.
• Eliminação: em Ajustes › Excluir todos os meus dados (exclui também a conta no servidor).
• Revogação do consentimento: em Ajustes › Revogar consentimento (os dados são apagados).

6. Segurança
Login com senha forte, bloqueio por PIN, padrão ou biometria (rosto/digital), limite de tentativas com bloqueio temporário, validação dos dados e armazenamento seguro do PIN.

7. Retenção
Os dados permanecem até você excluí-los ou desinstalar o app.

8. Contato do controlador
[Preencher: nome/razão social, CNPJ e e-mail do encarregado (DPO)]`;

export const TERMS = `TERMOS DE USO — KMM Pay (versão 1.0)

1. Para usar o KMM Pay é necessário criar uma conta com e-mail válido e conexão com a internet no login.
1.1. O KMM Pay é uma ferramenta de organização financeira pessoal. As informações exibidas dependem dos dados que você cadastra e não constituem consultoria financeira.
2. Você é responsável pela guarda do aparelho, da senha, do PIN/padrão e do código de recuperação. Para redefinir uma senha esquecida, é preciso ter acesso ao e-mail cadastrado.
3. Como os dados ficam apenas no aparelho, a perda, formatação ou desinstalação podem apagá-los. Use a exportação para manter cópias.
4. Os lembretes dependem das permissões de notificação e das configurações de economia de bateria do Android.
5. Estes termos podem ser atualizados; nesse caso, um novo aceite será solicitado.`;
