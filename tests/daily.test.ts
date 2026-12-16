import assert from 'node:assert/strict';
import { test } from 'node:test';
const H = 3600_000;
test('janela do backup diário: 03h–05h59, uma vez por dia', async () => {
  const { inBackupWindow } = await import('../src/backupWindow.ts');
  const at = (h: number, m = 0) => new Date(2026, 11, 17, h, m);
  assert.equal(inBackupWindow(at(3), 0), true);
  assert.equal(inBackupWindow(at(5, 59), 0), true);
  assert.equal(inBackupWindow(at(2, 59), 0), false);
  assert.equal(inBackupWindow(at(6), 0), false);
  assert.equal(inBackupWindow(at(4), at(3).getTime()), false); // já feito hoje
  assert.equal(inBackupWindow(at(3), at(3).getTime() - 24 * H), true);
});
