import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseAmount, addMonths, toISODate, fromISODate } from '../src/utils';
import { isValidCPF, isValidCNPJ, validateDocument, maskDocument, validatePixKey, maskPixKey } from '../src/br';

test('valores em reais', () => {
  assert.equal(parseAmount('1.150'), 1150);
  assert.equal(parseAmount('1.150,00'), 1150);
  assert.equal(parseAmount('1.234,56'), 1234.56);
  assert.equal(parseAmount('10,5'), 10.5);
  assert.equal(parseAmount('99'), 99);
  assert.ok(!(parseAmount('abc') > 0));
});

test('CPF e CNPJ', () => {
  assert.ok(isValidCPF('529.982.247-25'));
  assert.ok(!isValidCPF('529.982.247-24'));
  assert.ok(!isValidCPF('111.111.111-11'));
  assert.ok(isValidCNPJ('11.222.333/0001-81'));
  assert.ok(!isValidCNPJ('11.222.333/0001-80'));
  assert.equal(validateDocument('529.982.247-25'), null);
  assert.notEqual(validateDocument('123'), null);
  assert.equal(maskDocument('52998224725'), '***.982.247-**');
});

test('chaves Pix', () => {
  assert.equal(validatePixKey('email', 'fulano@kmm.com.br'), null);
  assert.notEqual(validatePixKey('email', 'fulano@'), null);
  assert.equal(validatePixKey('cpf', '52998224725'), null);
  assert.ok(!maskPixKey('email', 'fulano@kmm.com.br').includes('fulano'));
});

test('parcelas mensais', () => {
  assert.equal(addMonths('2026-01-31', 1), '2026-02-28');
  assert.equal(addMonths('2026-11-10', 2), '2027-01-10');
  assert.equal(toISODate(fromISODate('2026-12-16')), '2026-12-16');
});

test('máscara de dinheiro', async () => {
  const { maskMoney, parseAmount } = await import('../src/utils.ts');
  assert.equal(maskMoney(''), '');
  assert.equal(maskMoney('5'), '0,05');
  assert.equal(maskMoney('115000'), '1.150,00');
  assert.equal(maskMoney('1.150,00'), '1.150,00');
  assert.equal(maskMoney('1.150,005'), '11.500,05');
  assert.equal(maskMoney('00012'), '0,12');
  assert.equal(maskMoney('R$ 8100000'), '81.000,00');
  assert.equal(maskMoney('123456789012'), '1.234.567.890,12');
  assert.equal(parseAmount(maskMoney('115000')), 1150);
  assert.equal(maskMoney((1234.5).toFixed(2)), '1.234,50');
});

test('parcelar: divide o total, soma exata, sobra nas primeiras', async () => {
  const { splitAmount } = await import('../src/utils.ts');
  assert.deepEqual(splitAmount(10000, 10), Array(10).fill(1000));
  assert.deepEqual(splitAmount(100, 3), [33.34, 33.33, 33.33]);
  assert.deepEqual(splitAmount(0.05, 3), [0.02, 0.02, 0.01]);
  for (const [t, n] of [[1234.57, 7], [99.99, 12], [1, 60]] as const) {
    const p = splitAmount(t, n);
    assert.equal(p.length, n);
    assert.equal(Math.round(p.reduce((a, b) => a + b, 0) * 100), Math.round(t * 100));
  }
});

test('busca: sem acento, várias palavras, valor', async () => {
  const { matchesSearch } = await import('../src/utils');
  const t = { description: 'Aluguel do galpão', counterparty: 'José Imóveis', category: 'Aluguel', documentMask: '***.982.247-**', amount: 1150 };
  assert.ok(matchesSearch(t, 'galpao'));
  assert.ok(matchesSearch(t, 'JOSE aluguel'));
  assert.ok(matchesSearch(t, '1.150'));
  assert.ok(matchesSearch(t, '1150,00'));
  assert.ok(matchesSearch(t, ''));
  assert.ok(!matchesSearch(t, 'energia'));
});

test('atualizador de APK: só oferece versão maior', async () => {
  const { isNewer } = await import('../src/apkVersion');
  assert.ok(isNewer({ versionCode: 8 }, 7));
  assert.ok(!isNewer({ versionCode: 7 }, 7));
  assert.ok(!isNewer({ versionCode: 6 }, 7));
  assert.ok(!isNewer({ versionCode: 7.5 }, 7));
});

test('notificações: textos sem "(s)" e com plural correto', async () => {
  const n = await import('../src/notifyText');
  const t = { type: 'receita' as const, description: 'Venda', amount: 1500, dueDate: '2026-12-18', counterparty: 'Padaria Silva' };
  assert.match(n.beforeText(t, 2).title, /^A receber em 2 dias: R\$\s1\.500,00$/);
  assert.match(n.beforeText(t, 1).title, /amanhã/);
  assert.equal(n.beforeText(t, 2).body, 'Venda · Padaria Silva · vence sex. 18/12');
  assert.match(n.dueText({ ...t, type: 'despesa' }).title, /^Pagamento hoje/);
  assert.equal(n.overdueText(1, 420, 0).title, '1 conta vencida');
  assert.equal(n.overdueText(3, 420, 1500).title, '3 contas vencidas');
  assert.ok(!/\(s\)/.test(JSON.stringify([n.beforeText(t, 3), n.dueText(t), n.overdueText(2, 1, 1)])));
});

test('série: escopo só esta / próximas / todas', async () => {
  const { scopeIds, baseDescription, splitPartial } = await import('../src/series');
  const mk = (i: number) => ({ id: `t${i}`, seriesId: 's', seriesIndex: i, dueDate: `2027-0${i}-10`, description: `Notebook (${i}/4)` });
  const txs = [1, 2, 3, 4].map(mk).concat([{ id: 'x', seriesId: 'outra', seriesIndex: 1, dueDate: '2027-01-01', description: 'X' }]);
  assert.deepEqual(scopeIds(txs, txs[1], 'this'), ['t2']);
  assert.deepEqual(scopeIds(txs, txs[1], 'future'), ['t2', 't3', 't4']);
  assert.deepEqual(scopeIds(txs, txs[1], 'all'), ['t1', 't2', 't3', 't4']);
  assert.equal(baseDescription('Notebook (3/10)'), 'Notebook');
  assert.equal(baseDescription('Venda (2/3) (parcial)'), 'Venda');
  assert.deepEqual(splitPartial(1500, 500), { paid: 500, rest: 1000 });
  assert.deepEqual(splitPartial(100, 33.33), { paid: 33.33, rest: 66.67 });
  assert.equal(splitPartial(100, 100), null);
  assert.equal(splitPartial(100, 0), null);
});
