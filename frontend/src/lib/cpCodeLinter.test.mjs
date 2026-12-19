import test from 'node:test';
import assert from 'node:assert/strict';
import { lintCompetitiveCode, CP_LINTER_MAX_CHARS } from './cpCodeLinter.js';

const byRule = (result, rule) => result.findings.filter((f) => f.rule === rule);

/* ============================ C++ ============================ */

test('cpp_unordered_hash_tle: unordered_map/set وأعلى خطورة من غير custom hash', () => {
  const code = [
    '#include <bits/stdc++.h>',
    'int main() {',
    '  unordered_map<string, int> freq;',
    '  unordered_set<int> seen;',
    '}',
  ].join('\n');
  const result = lintCompetitiveCode(code, 'cpp');
  const hits = byRule(result, 'cpp_unordered_hash_tle');
  assert.equal(hits.length, 2);
  assert.equal(hits[0].severity, 'high');
  assert.equal(hits[0].line, 3);
  assert.equal(hits[1].line, 4);
  assert.equal(result.stats.highCount, 2);
  assert.match(hits[0].suggestion, /splitmix64|std::map/);
});

test('cpp_unordered_hash_tle: الـ custom hash (splitmix64/steady_clock/custom_hash) بيكتم التحذير', () => {
  const code = [
    'struct custom_hash {',
    '  static uint64_t splitmix64(uint64_t x) { return x; }',
    '  size_t operator()(uint64_t x) const { return splitmix64(x); }',
    '};',
    'unordered_map<long long, int, custom_hash> m;',
  ].join('\n');
  const result = lintCompetitiveCode(code, 'c++');
  assert.equal(byRule(result, 'cpp_unordered_hash_tle').length, 0);
});

test('cpp_endl_flush: كل سطر فيه endl بيطلع تنبيه متوسط', () => {
  const code = 'for (int i = 0; i < n; i++) {\n  cout << i << endl;\n}\ncout << endl;';
  const hits = byRule(lintCompetitiveCode(code, 'g++'), 'cpp_endl_flush');
  assert.equal(hits.length, 2);
  assert.deepEqual(hits.map((h) => h.line), [2, 4]);
  assert.equal(hits[0].severity, 'medium');
  assert.match(hits[0].suggestion, /\\n/);
});

test('cpp_slow_io: cin/cout من غير fast io = info، ومعاه بيختفي', () => {
  const slow = lintCompetitiveCode('int x;\ncin >> x;\ncout << x;', 'cpp');
  const hits = byRule(slow, 'cpp_slow_io');
  assert.equal(hits.length, 1);
  assert.equal(hits[0].severity, 'info');
  assert.equal(hits[0].line, 2);

  const fast = lintCompetitiveCode(
    'ios::sync_with_stdio(false);\ncin.tie(nullptr);\nint x;\ncin >> x;',
    'cpp',
  );
  assert.equal(byRule(fast, 'cpp_slow_io').length, 0);
});

test('cpp_int_overflow: 1e9 وضرب int من غير long long، وlong long بيكتمه', () => {
  const code = [
    'const int INF = 1e9;',
    'int total = a * b;',
    'long long area = 1LL * w * h;',
    'int64_t big = x * 1000000000LL;',
  ].join('\n');
  const hits = byRule(lintCompetitiveCode(code, 'cpp'), 'cpp_int_overflow');
  assert.deepEqual(hits.map((h) => h.line), [1, 2]);
  assert.equal(hits[0].severity, 'medium');
  assert.match(hits[0].suggestion, /long long/);
});

test('cpp_float_equality: == على double من غير epsilon، ومع fabs بيختفي', () => {
  const code = [
    'double a, b;',
    'if (a == b) {}',
    'if (fabs(a - b) < 1e-9) {}',
    'float x = 0.5f;',
    'if (x != 1.5) {}',
  ].join('\n');
  const hits = byRule(lintCompetitiveCode(code, 'cpp'), 'cpp_float_equality');
  assert.deepEqual(hits.map((h) => h.line), [2, 5]);

  const ok = lintCompetitiveCode('double a, b;\nif (fabs(a - b) < 1e-9) {}', 'cpp');
  assert.equal(byRule(ok, 'cpp_float_equality').length, 0);
});

test('cpp_pow_int: pow في سياق صحيح = info، وتعريف double بيكتمه', () => {
  const code = [
    'int p = (int)pow(2, n);',
    'double q = pow(2.0, n);',
  ].join('\n');
  const hits = byRule(lintCompetitiveCode(code, 'cpp'), 'cpp_pow_int');
  assert.equal(hits.length, 1);
  assert.equal(hits[0].line, 1);
  assert.equal(hits[0].severity, 'info');
  assert.match(hits[0].suggestion, /binary exponentiation/);
});

test('تجاهل تعليقات // في C++: اللي في الكومنت ما بيتحسبش', () => {
  const code = [
    '// unordered_map<int,int> bad; cout << endl; cin >> x;',
    'int main() { return 0; } // pow(2, 3) و endl',
  ].join('\n');
  const result = lintCompetitiveCode(code, 'cpp');
  assert.equal(result.findings.length, 0);
});

/* ============================ Python ============================ */

test('py_slow_input_loop: input() جوه لوب من غير sys.stdin', () => {
  const code = 'n = int(input())\nfor _ in range(n):\n    x = int(input())\n    print(x)';
  const hits = byRule(lintCompetitiveCode(code, 'python'), 'py_slow_input_loop');
  assert.equal(hits.length, 1);
  assert.equal(hits[0].line, 3);
  assert.equal(hits[0].severity, 'medium');
});

test('py_slow_input_loop: sys.stdin.buffer/readline بيكتم التحذير، والإدخال برّه اللوب سليم', () => {
  const fast = [
    'import sys',
    'data = list(map(int, sys.stdin.buffer.read().split()))',
    'for x in data:',
    '    print(x)',
  ].join('\n');
  assert.equal(byRule(lintCompetitiveCode(fast, 'py'), 'py_slow_input_loop').length, 0);

  const topLevel = 'n = int(input())\nprint(n)';
  assert.equal(byRule(lintCompetitiveCode(topLevel, 'python3'), 'py_slow_input_loop').length, 0);
});

test('py_recursion_limit: دالة recursive من غير setrecursionlimit', () => {
  const code = [
    'def dfs(v):',
    '    for to in g[v]:',
    '        dfs(to)',
    '    return 1',
  ].join('\n');
  const hits = byRule(lintCompetitiveCode(code, 'python'), 'py_recursion_limit');
  assert.equal(hits.length, 1);
  assert.equal(hits[0].line, 3);
  assert.match(hits[0].suggestion, /setrecursionlimit/);

  const ok = lintCompetitiveCode(`import sys\nsys.setrecursionlimit(1000000)\n${code}`, 'python');
  assert.equal(byRule(ok, 'py_recursion_limit').length, 0);

  const notRecursive = lintCompetitiveCode('def solve():\n    print(1)\nsolve()', 'python');
  assert.equal(byRule(notRecursive, 'py_recursion_limit').length, 0);
});

test('py_list_pop_zero: pop(0) و insert(0, ...) بيطلعوا، وpopleft سليم', () => {
  const code = 'q.pop(0)\nq.insert(0, x)\nq.popleft()';
  const hits = byRule(lintCompetitiveCode(code, 'python'), 'py_list_pop_zero');
  assert.deepEqual(hits.map((h) => h.line), [1, 2]);
  assert.match(hits[0].suggestion, /deque/);
});

test('تجاهل تعليقات # في Python', () => {
  const code = [
    '# q.pop(0) و input() جوه اللوب وحش',
    'for _ in range(3):',
    '    # input() هنا برضه وحش',
    '    print(1)',
  ].join('\n');
  const result = lintCompetitiveCode(code, 'python');
  assert.equal(result.findings.length, 0);
});

/* ============================ عام ============================ */

test('إحصائيات وعدّادات الخطورة وأرقام السطور 1-based', () => {
  const code = 'unordered_map<int,int> m;\ncout << endl;';
  const { findings, stats } = lintCompetitiveCode(code, 'cpp');
  assert.equal(stats.scannedLines, 2);
  assert.equal(stats.truncated, false);
  assert.equal(stats.highCount, 1);
  assert.equal(stats.mediumCount, 1);
  assert.equal(stats.infoCount, 1); // cin/cout من غير fast io
  assert.deepEqual(findings.map((f) => f.line), [1, 2, 2]);
  for (const f of findings) {
    assert.ok(f.rule && f.severity && f.message && f.suggestion);
  }
});

test('لغة مش مدعومة: مفيش findings بس الإحصائيات سليمة', () => {
  const { findings, stats } = lintCompetitiveCode('int x = 1e9;\ncout << endl;', 'java');
  assert.equal(findings.length, 0);
  assert.equal(stats.scannedLines, 2);
  assert.equal(stats.highCount + stats.mediumCount + stats.infoCount, 0);
});

test('كود فاضي: scannedLines صفر', () => {
  const { findings, stats } = lintCompetitiveCode('', 'cpp');
  assert.equal(findings.length, 0);
  assert.equal(stats.scannedLines, 0);
});

test('قص عند 100KB وسرعة أقل من 50ms على 100KB', () => {
  const line = 'long long ans = a * b + c;\n';
  const big = line.repeat(Math.ceil((CP_LINTER_MAX_CHARS + 5000) / line.length));
  assert.ok(big.length > CP_LINTER_MAX_CHARS);

  // تسخين مرة عشان الـ JIT ما يظلمش القياس
  lintCompetitiveCode(big, 'cpp');
  const started = performance.now();
  const { stats } = lintCompetitiveCode(big, 'cpp');
  const elapsed = performance.now() - started;

  assert.equal(stats.truncated, true);
  assert.ok(elapsed < 50, `المسح خد ${elapsed.toFixed(1)}ms (> 50ms)`);
});
