import test from 'node:test';
import assert from 'node:assert/strict';
import { db } from '../src/lib/db.js';

test('or() بيسمح بس بقيم is الآمنة: null وtrue وfalse', () => {
  for (const value of ['null', 'true', 'false', 'NULL', 'TRUE', 'FALSE']) {
    assert.doesNotThrow(() => db.from('contests').or(`team_id.is.${value}`));
  }
});

test('or() بيرفض أي fragment خام في is بدل ما يلزقه في SQL', () => {
  for (const value of ['not_null', '0', 'null) OR true--', 'null;DROP TABLE users;--']) {
    assert.throws(
      () => db.from('contests').or(`team_id.is.${value}`),
      /unsupported or\(\) is value/,
    );
  }
});
