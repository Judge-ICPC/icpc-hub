/**
 * مستشار جودة كود لمسابقات البرمجة — بيشتغل في المتصفح بس، قبل
 * التسليم، وبيكشف أفخاخ TLE/WA الشائعة في C++ وPython.
 *
 * الدالة نقية وسريعة (single pass على السطور بعد قطع التعليقات
 * المفردة) ومدخلاتها بتتقص عند 100KB عشان الإدخال الكبير ما يعلّقش
 * المحرر. مفيش أي تنفيذ للكود — تحليل نصي ثابت (regex) بس.
 */

export const CP_LINTER_MAX_CHARS = 100_000;

const CPP_LANGUAGES = new Set(['cpp', 'c++', 'g++', 'cxx', 'cc', 'c++17']);
const PYTHON_LANGUAGES = new Set(['py', 'python', 'python3']);

function normalizeLanguage(language) {
  return String(language ?? '').toLowerCase().trim();
}

function stripSingleLineComment(line, marker) {
  const at = line.indexOf(marker);
  return at >= 0 ? line.slice(0, at) : line;
}

function escapeRegExp(text) {
  return String(text).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function countSeverities(findings) {
  const stats = { highCount: 0, mediumCount: 0, infoCount: 0 };
  for (const f of findings) {
    if (f.severity === 'high') stats.highCount += 1;
    else if (f.severity === 'medium') stats.mediumCount += 1;
    else if (f.severity === 'info') stats.infoCount += 1;
  }
  return stats;
}

function finding(rule, severity, line, message, suggestion) {
  return { rule, ruleId: rule, id: rule, severity, line, message, suggestion };
}

/* ============================ C++ ============================ */

/** أسماء المتغيرات المعلنة double/float في الملف (للكشف عن == عليها). */
function collectFloatVars(lines) {
  const vars = new Set();
  const declRe = /\b(?:double|float)\s+([^;()]+)/g;
  const paramRe = /\(\s*(?:[^()]*(?:double|float)\s+(\w+)[^()]*)\)/g;
  for (const line of lines) {
    declRe.lastIndex = 0;
    let m;
    while ((m = declRe.exec(line)) !== null) {
      // `double a, *b, c = 1.5` — كل declarator لوحده، وبناخد اسمه
      // بس من غير الـinitializers والنجمات.
      for (const part of m[1].split(',')) {
        const name = part.split('=')[0].replace(/[*&]/g, ' ').trim().split(/\s+/).filter(Boolean).pop();
        if (name && /^[A-Za-z_]\w*$/.test(name)) vars.add(name);
      }
    }
    paramRe.lastIndex = 0;
    while ((m = paramRe.exec(line)) !== null) vars.add(m[1]);
  }
  return vars;
}

function lintCpp(lines, joined) {
  const findings = [];
  const hasCustomHash = /splitmix64|steady_clock|custom_hash/.test(joined);
  const hasSyncOff = /sync_with_stdio\s*\(\s*false\s*\)/.test(joined);
  const hasTieNull = /cin\.tie\s*\(\s*nullptr\s*\)/.test(joined);
  const floatCmpRes = [...collectFloatVars(lines)].map(
    (name) => new RegExp(`\\b${escapeRegExp(name)}\\b\\s*(?:==|!=)|(?:==|!=)\\s*\\b${escapeRegExp(name)}\\b`),
  );
  let firstIoLine = 0;

  lines.forEach((line, index) => {
    const lineNo = index + 1;

    if (!hasCustomHash && /\bunordered_(?:map|set)\s*</.test(line)) {
      findings.push(finding(
        'cpp_unordered_hash_tle', 'high', lineNo,
        'unordered_map/unordered_set without a custom hash (splitmix64/custom_hash) can collapse to worst-case O(N^2) on hacked hash-collision test data and TLE.',
        'Use std::map/std::set (O(N log N)), or add a splitmix64 custom_hash to the unordered container.',
      ));
    }

    if (/\bendl\b/.test(line)) {
      findings.push(finding(
        'cpp_endl_flush', 'medium', lineNo,
        "std::endl flushes the output buffer on every call — inside a loop this alone can TLE.",
        "Replace endl with '\\n' (flush once at the end if you really need it).",
      ));
    }

    if (!firstIoLine && /\b(?:cin|cout)\b/.test(line)) firstIoLine = lineNo;

    // فيض int 32-bit: ثوابت كبيرة بمنطق int، ضرب متسلسل، أو تعريف int
    // حاصل ضربه — من غير long long / 1LL / int64_t في السطر.
    const has64 = /\blong\s+long\b|\bint64_t\b|1LL\b/.test(line);
    if (!has64) {
      const bigLiteral = /\b1e9\b|1000000000/.test(line);
      const intDeclMul = /^\s*(?:unsigned\s+)?int\s+\w+\s*=[^;]*\*/.test(line);
      const chainedMul = /[=+\-*/]\s*\w+\s*\*\s*\w+\s*\*\s*\w+/.test(line) && line.includes('=');
      if (bigLiteral || intDeclMul || chainedMul) {
        findings.push(finding(
          'cpp_int_overflow', 'medium', lineNo,
          'This looks like 32-bit int arithmetic with large values / multiplication — it can silently overflow before the result is even stored.',
          'Use long long (or int64_t) and 1LL literals for values that can exceed ~2.1e9.',
        ));
      }
    }

    if (/==|!=/.test(line) && !/fabs|epsilon|1e-9|1e-12|std::abs/.test(line)) {
      const floatLiteralCmp = /(?:==|!=)\s*-?\d+\.\d+|-?\d+\.\d+\s*(?:==|!=)/.test(line);
      if (floatLiteralCmp || floatCmpRes.some((re) => re.test(line))) {
        findings.push(finding(
          'cpp_float_equality', 'medium', lineNo,
          'Comparing double/float values with == or != is unreliable — floating-point rounding makes exact equality almost never hold where maths says it should.',
          'Compare with an epsilon instead, e.g. fabs(a - b) < 1e-9.',
        ));
      }
    }

    if (/\bpow\s*\(/.test(line)
      && !/^\s*(?:double|float)\b/.test(line)
      && !/long\s+long|\(\s*long\s+long\s*\)|round\s*\(|llround/.test(line)) {
      findings.push(finding(
        'cpp_pow_int', 'info', lineNo,
        'pow() computes in floating point — using it for integer powers loses precision (and is slower) for large exponents.',
        'Use binary exponentiation with long long, or a fast powmod loop, for integer powers.',
      ));
    }
  });

  if (firstIoLine && !(hasSyncOff && hasTieNull)) {
    findings.push(finding(
      'cpp_slow_io', 'info', firstIoLine,
      'cin/cout are being used without fast-I/O setup — with big input this is a classic TLE.',
      'Add ios::sync_with_stdio(false); cin.tie(nullptr); before reading any input.',
    ));
  }

  return findings;
}

/* ============================ Python ============================ */

function indentOf(line) {
  const match = /^[ \t]*/.exec(line)[0];
  return match.replace(/\t/g, '    ').length;
}

function lintPython(lines, joined) {
  const findings = [];
  const hasFastInput = /sys\.stdin\.(?:readline|buffer|read)\b/.test(joined);
  const hasRecursionLimit = /setrecursionlimit/.test(joined);
  const loopIndents = [];
  const funcs = new Map(); // name -> { indent, reported }

  lines.forEach((line, index) => {
    const lineNo = index + 1;
    if (!line.trim()) return;
    const indent = indentOf(line);

    while (loopIndents.length && indent <= loopIndents[loopIndents.length - 1]) loopIndents.pop();
    for (const [name, info] of funcs) {
      if (indent <= info.indent) funcs.delete(name);
    }

    const defMatch = /^(\s*)def\s+(\w+)\s*\(/.exec(line);
    if (defMatch) {
      funcs.set(defMatch[2], { indent: defMatch[1].replace(/\t/g, '    ').length, reported: false });
    } else if (!hasRecursionLimit) {
      for (const [name, info] of funcs) {
        if (info.reported || indent <= info.indent) continue;
        if (new RegExp(`\\b${escapeRegExp(name)}\\s*\\(`).test(line)) {
          findings.push(finding(
            'py_recursion_limit', 'medium', lineNo,
            `Recursive function ${name}() calls itself with no sys.setrecursionlimit(...) anywhere — deep recursion will die with RecursionError (WA) on large inputs.`,
            `Add sys.setrecursionlimit(1000000) before calling ${name}(), or rewrite it iteratively.`,
          ));
          info.reported = true;
        }
      }
    }

    const isLoopLine = /^\s*(?:for|while)\b/.test(line) && line.includes(':');
    if (!hasFastInput && /\binput\s*\(/.test(line)) {
      const sameLineAfterColon = isLoopLine && line.indexOf('input(') > line.indexOf(':');
      if (loopIndents.length || sameLineAfterColon) {
        findings.push(finding(
          'py_slow_input_loop', 'medium', lineNo,
          'input() inside a loop is slow — reading many lines this way regularly TLEs in Python.',
          'Read all input at once with sys.stdin.buffer.read().split() (or sys.stdin.readline) before the loop.',
        ));
      }
    }
    if (isLoopLine) loopIndents.push(indent);

    if (/\.pop\(\s*0\s*\)|\.insert\(\s*0\s*,/.test(line)) {
      findings.push(finding(
        'py_list_pop_zero', 'medium', lineNo,
        'pop(0)/insert(0, ...) on a list shifts every remaining element — O(N) each, O(N^2) over a loop, and a common Python TLE.',
        'Use collections.deque (popleft()/appendleft()) for queue-style access at the front.',
      ));
    }
  });

  return findings;
}

/* ============================ entry ============================ */

/**
 * فحص كود المسابقة قبل التسليم.
 *
 * @param {string} code كود الطالب كما هو في المحرر.
 * @param {string} language مفتاح اللغة (`cpp`/`c++`/`g++` أو `py`/`python`/`python3`).
 * @returns {{ findings: Array<object>, stats: { scannedLines: number, truncated: boolean, highCount: number, mediumCount: number, infoCount: number } }}
 */
export function lintCompetitiveCode(code, language) {
  const text = String(code ?? '');
  const truncated = text.length > CP_LINTER_MAX_CHARS;
  const slice = truncated ? text.slice(0, CP_LINTER_MAX_CHARS) : text;
  const lang = normalizeLanguage(language);
  const lines = slice ? slice.split('\n') : [];

  let findings = [];
  if (CPP_LANGUAGES.has(lang)) {
    const stripped = lines.map((l) => stripSingleLineComment(l, '//'));
    findings = lintCpp(stripped, stripped.join('\n'));
  } else if (PYTHON_LANGUAGES.has(lang)) {
    const stripped = lines.map((l) => stripSingleLineComment(l, '#'));
    findings = lintPython(stripped, stripped.join('\n'));
  }

  findings.sort((a, b) => a.line - b.line || (a.line === b.line ? a.rule.localeCompare(b.rule) : 0));
  return {
    findings,
    stats: {
      scannedLines: lines.length,
      truncated,
      ...countSeverities(findings),
    },
  };
}
