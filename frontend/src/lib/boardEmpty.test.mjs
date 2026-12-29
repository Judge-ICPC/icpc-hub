import test from 'node:test';
import assert from 'node:assert/strict';
import { BOARD_EMPTY, boardEmptyView } from './boardEmpty.js';

test('فشل الطلب مش «سجّل الدخول» ومش «مفيش فرق»', () => {
  const view = boardEmptyView({ boardState: 'failed', firstSlug: 'sum-two', contestSlug: 'c1' });
  assert.equal(view.message, BOARD_EMPTY.failed);
  assert.equal(view.cta, null);
});

test('الزائر بياخد لينك لوجين مع الجملة', () => {
  const view = boardEmptyView({ boardState: 'guest', firstSlug: 'sum-two', contestSlug: 'c1' });
  assert.equal(view.message, BOARD_EMPTY.guest);
  assert.deepEqual(view.cta, { to: '/login', label: 'سجّل الدخول' });
});

test('قبل البداية مفيش زرار «ابدأ بمسألة»', () => {
  const view = boardEmptyView({ boardState: 'ready', notStarted: true, firstSlug: 'sum-two', contestSlug: 'c1' });
  assert.equal(view.message, BOARD_EMPTY.notStarted);
  assert.equal(view.cta, null);
});

test('مسابقة شغالة بلوحة فاضية: الزرار بيفتح أول مسألة جوه المسابقة', () => {
  const view = boardEmptyView({ boardState: 'ready', notStarted: false, firstSlug: 'sum-two', contestSlug: 'cairo-trial-3' });
  assert.equal(view.message, BOARD_EMPTY.noTeams);
  assert.equal(view.cta.to, '/problem/sum-two?contest=cairo-trial-3');
  assert.equal(view.cta.label, 'ابدأ بأول مسألة في المسابقة');
});

test('من غير مسابقة في اللينك، المسألة بتتفتح لوحدها', () => {
  const view = boardEmptyView({ boardState: 'ready', firstSlug: 'sum-two' });
  assert.equal(view.cta.to, '/problem/sum-two');
});

test('من غير مسألة ليها slug مفيش زرار بيلف على لا شيء', () => {
  const view = boardEmptyView({ boardState: 'ready', firstSlug: null, contestSlug: 'c1' });
  assert.equal(view.message, BOARD_EMPTY.noTeams);
  assert.equal(view.cta, null);
});
