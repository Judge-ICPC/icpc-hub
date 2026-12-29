import test from 'node:test';
import assert from 'node:assert/strict';
import { TEAM_GATE, teamGate } from './teamGate.js';

test('فريق موجود = ready حتى لو فيه reload شغال', () => {
  assert.equal(teamGate({ data: { team: { id: 't1' }, members: [] }, loading: true }), TEAM_GATE.ready);
});

test('404 من السيرفر = empty (مفيش فريق فعلًا)', () => {
  assert.equal(teamGate({ data: { empty: true }, loading: false }), TEAM_GATE.empty);
});

test('فشل الطلب = error ومش «مفيش فريق»', () => {
  assert.equal(teamGate({ data: null, loading: false, error: new Error('boom') }), TEAM_GATE.error);
});

test('لسه بتحمّل من غير خطأ = loading', () => {
  assert.equal(teamGate({ data: null, loading: true }), TEAM_GATE.loading);
  assert.equal(teamGate({}), TEAM_GATE.loading);
});

test('خطأ مع بيانات فريق قديمة: البيانات بتكسب', () => {
  assert.equal(teamGate({ data: { team: { id: 't1' } }, error: new Error('boom') }), TEAM_GATE.ready);
});
