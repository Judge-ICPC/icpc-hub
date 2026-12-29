import test from 'node:test';
import assert from 'node:assert/strict';
import { copyText } from './clipboard.js';

test('نسخ للـclipboard: نجاح، رفض، مفيش clipboard، ونص فاضي', async () => {
  const seen = [];
  const ok = { writeText: async (v) => { seen.push(v); } };
  assert.equal(await copyText('https://x.dev/u/m', ok), 'copied');
  assert.deepEqual(seen, ['https://x.dev/u/m']);

  const refuses = { writeText: async () => { throw new Error('NotAllowedError'); } };
  assert.equal(await copyText('x', refuses), 'failed');

  assert.equal(await copyText('x', null), 'failed');
  assert.equal(await copyText('x', {}), 'failed');
  assert.equal(await copyText('', ok), 'empty');
  assert.equal(await copyText(null, ok), 'empty');
});
