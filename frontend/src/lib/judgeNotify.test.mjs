import test from 'node:test';
import assert from 'node:assert/strict';
import { JUDGE_NOTIFY_KEY, readNotifyPref, shouldNotify, writeNotifyPref } from './judgeNotify.js';

function memoryStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    dump: () => Object.fromEntries(map),
  };
}

test('التفضيل بيتقرا ويتكتب، والافتراضي مقفول', () => {
  const store = memoryStorage();
  assert.equal(readNotifyPref(store), false);
  assert.equal(writeNotifyPref(store, true), true);
  assert.equal(store.dump()[JUDGE_NOTIFY_KEY], 'on');
  assert.equal(readNotifyPref(store), true);
  writeNotifyPref(store, false);
  assert.equal(readNotifyPref(store), false);
  assert.equal(readNotifyPref(null), false);
  assert.equal(readNotifyPref(memoryStorage({ [JUDGE_NOTIFY_KEY]: 'yes' })), false);
});

test('الإشعار بيتبعت بس لما التاب مخفي والتفضيل مفعّل والصلاحية ممنوحة', () => {
  assert.equal(shouldNotify({ pref: true, hidden: true }), true);
  assert.equal(shouldNotify({ pref: false, hidden: true }), false);
  assert.equal(shouldNotify({ pref: true, hidden: false }), false);
  assert.equal(shouldNotify({ pref: true, hidden: true, supported: false }), false);
  assert.equal(shouldNotify({ pref: true, hidden: true, permission: 'denied' }), false);
  assert.equal(shouldNotify({ pref: true, hidden: true, permission: 'default' }), false);
  assert.equal(shouldNotify(), false);
});
