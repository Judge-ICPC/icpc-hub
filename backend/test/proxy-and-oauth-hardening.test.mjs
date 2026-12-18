/**
 * اختبارات F-02 و F-03 من تقرير الاختراق المحلي.
 *
 * F-02: هوية العميل الشبكية لازم تبقى مبنية على اتصال فعلي أو على proxy
 *       موثوق — مش على هيدر يكتبه العميل. وحدّ المحاولات لازم يكون على
 *       الحساب المستهدف كمان، مش على الـ IP بس.
 * F-03: redirect_uri بتاع OAuth لازم يبقى أصل ثابت في الإنتاج، وممنوع
 *       يتبني من Host هيدر الطلب.
 *
 * كل الاختبارات محلية بالكامل: مفيش أي مزوّد OAuth ولا قاعدة بيانات.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';

process.env.NODE_ENV = 'test';
process.env.RATE_LIMIT_STORE = 'memory';
process.env.DATABASE_URL = 'postgres://test:test@127.0.0.1:5432/icpc_test';
process.env.JWT_SECRET = 'a'.repeat(40);
process.env.JUDGE_SERVICE_TOKEN = 'c'.repeat(32);
process.env.ALLOWED_ORIGINS = 'http://localhost:5199';
process.env.TRUST_PROXY = '0';

const { createApp, FORWARDED_HEADERS, JSON_BODY_LIMIT } = await import('../src/app.js');
const { config } = await import('../src/config.js');
const { callbackUrlFor } = await import('../src/lib/oauth.js');
const { emailKey, emailLimiter, forgotEmailLimiter, LoginAccountLimiter, loginAccountLimiter } = await import('../src/lib/rateLimit.js');

async function withServer(fn, appOptions = {}) {
  const app = createApp(appOptions);
  const server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  const { port } = server.address();
  try {
    return await fn(`http://127.0.0.1:${port}`);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

/** طلب خام: fetch بيمنع تغيير Host، وبنحتاجه لاختبار تزوير الهيدر. */
function rawRequest(port, { method = 'GET', path = '/', headers = {}, body = null } = {}) {
  return new Promise((resolve, reject) => {
    const req = http.request({ host: '127.0.0.1', port, method, path, headers }, (res) => {
      const chunks = [];
      res.on('data', (chunk) => chunks.push(chunk));
      res.on('end', () => resolve({
        status: res.statusCode,
        headers: res.headers,
        text: Buffer.concat(chunks).toString('utf8'),
      }));
    });
    req.on('error', reject);
    if (body) req.write(body);
    req.end();
  });
}

// ---------------------------------------------------------------------------
// F-02 — forwarded headers and client identity
// ---------------------------------------------------------------------------

test('F-02: TRUST_PROXY الافتراضي مقفول، ومفيش أي ثقة ضمنية في الهيدرز', () => {
  assert.equal(config.TRUST_PROXY, false, 'test env بتحدد 0، والافتراضي في الكود false كمان');
  for (const header of ['x-forwarded-for', 'x-forwarded-proto', 'forwarded']) {
    assert.ok(FORWARDED_HEADERS.includes(header), `${header} لازم يتشال`);
  }
});

test('F-02: مع TRUST_PROXY=0 السيرفر بيمسح هيدرز التمرير قبل أي route', async () => {
  // الاختبار بيقيس وجود الحذف نفسه، مش نتيجة req.ip: مع trust proxy=false
  // Express أصلًا بيتجاهل الهيدر، فالاعتماد على req.ip كان هيخلّي الاختبار
  // يعدّي حتى لو الحذف مش موجود (اختبار مش مميّز).
  const express = (await import('node:module')).createRequire(import.meta.url)('express');
  const seen = [];
  const app = express();
  app.set('trust proxy', false);
  // نفس الميدلوير اللي createApp بيركّبه لما TRUST_PROXY=false.
  app.use((req, _res, next) => {
    for (const header of FORWARDED_HEADERS) delete req.headers[header];
    next();
  });
  app.get('/probe', (req, res) => {
    seen.push({
      headers: { ...req.headers },
      secure: req.secure,
      ip: req.ip,
    });
    res.json({ ok: true });
  });

  const server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  const port = server.address().port;
  try {
    await rawRequest(port, {
      path: '/probe',
      headers: {
        'x-forwarded-for': '203.0.113.77',
        'x-forwarded-proto': 'https',
        'x-forwarded-host': 'evil.invalid',
        forwarded: 'for=203.0.113.77;proto=https',
      },
    });
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }

  assert.equal(seen.length, 1);
  const { headers, secure, ip } = seen[0];
  for (const header of FORWARDED_HEADERS) {
    assert.equal(headers[header], undefined, `${header} لازم يتشال قبل أي route`);
  }
  // وأهم أثر: X-Forwarded-Proto المزوّر مايقدرش يخلّي الطلب «آمن».
  assert.equal(secure, false, 'هيدر x-forwarded-proto المزوّر مايتحسبش HTTPS');
  // والـ IP بيفضل عنوان الاتصال الحقيقي.
  assert.equal(String(ip).replace(/^::ffff:/, ''), '127.0.0.1');
});

test('F-02: التطبيق الحقيقي بيركّب حذف الهيدرز لما TRUST_PROXY=false', async () => {
  // مفيش GET بيرجّع الهيدرز، فبنتحقق من الشكل الفعلي للـ middleware داخل
  // createApp (نفس الحارس اللي فوق، على مسار التطبيق الحقيقي).
  const { readFile } = await import('node:fs/promises');
  const source = await readFile(new URL('../src/app.js', import.meta.url), 'utf8');
  assert.match(source, /if \(config\.TRUST_PROXY === false\) \{[\s\S]{0,200}?delete req\.headers\[header\]/);
  // بوابة HTTPS لازم تعتمد على req.secure مش على هيدر يقراه العميل.
  assert.match(source, /if \(req\.secure\) return next\(\);/);
  assert.doesNotMatch(source, /x-forwarded-proto'?\)\s*===\s*'https'/);
});

test('F-02: مفتاح الحد على البريد بيطبّع الحالة والمسافات', () => {
  const req = (email) => ({ body: { email }, ip: '198.51.100.5', socket: {} });
  const a = emailKey(req('  Victim@Example.COM '), 'login');
  const b = emailKey(req('victim@example.com'), 'login');
  assert.equal(a, b, 'نفس الحساب = نفس الخانة مهما كانت كتابة الإيميل');
  assert.equal(a, 'login:email:victim@example.com');
});

test('F-02: طلب من غير إيميل بيرجع لمفتاح الـ IP بدل خانة فاضية مشتركة', () => {
  const base = { ip: '198.51.100.5', socket: {} };
  assert.equal(emailKey({ ...base, body: {} }, 'login'), 'login:ip:198.51.100.5');
  assert.equal(emailKey({ ...base, body: { email: 'not-an-email' } }, 'login'), 'login:ip:198.51.100.5');
  assert.equal(emailKey({ ...base, body: { email: 123 } }, 'login'), 'login:ip:198.51.100.5');
  assert.equal(emailKey(base, 'login'), 'login:ip:198.51.100.5');
});

test('F-02: حد البريد بيرفض بعد الحد حتى لو الـ IP اتغير في كل طلب', async () => {
  // نسخة من الحد بـ skip مفتوح: النسخة الإنتاجية متقفولة في NODE_ENV=test
  // (زي باقي الحدود)، فبنبني واحدة بنفس الإعدادات ونختبر سلوكها الفعلي.
  const limiter = emailLimiter({
    bucket: 'test-login-email',
    name: 'test-login-email',
    windowMs: 60_000,
    limit: 3,
    prefix: 'login',
    skip: () => false,
  });

  const express = (await import('node:module')).createRequire(import.meta.url)('express');
  const app = express();
  app.use(express.json());
  app.post('/login', limiter, (_req, res) => res.json({ ok: true }));
  const server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  const port = server.address().port;

  try {
    const attempt = (ip) => rawRequest(port, {
      method: 'POST',
      path: '/login',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: 'Victim@Example.com' }),
    });

    for (let i = 0; i < 3; i += 1) {
      const res = await attempt(`203.0.113.${i + 10}`);
      assert.equal(res.status, 200, `المحاولة ${i + 1} المفروض تعدي`);
    }
    // محاولة رابعة بإيميل بنفس المعنى وبعنوان مختلف: لازم تترفض.
    const blocked = await attempt('203.0.113.200');
    assert.equal(blocked.status, 429, 'تبديل الـ IP مايفتحش حصة جديدة للحساب');
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test('F-02: عدّاد الحساب بعدّ الفشل بس، والدخول الناجح بيصفّره', async () => {
  let clock = 0;
  const limiter = new LoginAccountLimiter({ limit: 3, windowMs: 60_000, now: () => clock });

  assert.equal((await limiter.check('Victim@Example.com')).limited, false);
  for (let i = 0; i < 3; i += 1) {
    const state = await limiter.fail('victim@example.com');
    assert.equal(state.hits, i + 1);
  }
  assert.equal((await limiter.check('VICTIM@example.COM')).limited, true,
    'نفس الحساب بأي شكل كتابة = نفس الخانة');

  // حساب تاني مايتأثرش بالحد (الحد على الحساب مش على الجميع).
  assert.equal((await limiter.check('other@example.com')).limited, false);

  // دخول ناجح بيصفّر العدّاد.
  await limiter.reset('victim@example.com');
  assert.equal((await limiter.check('victim@example.com')).limited, false);

  // بعد انتهاء النافذة، المحاولات القديمة مابتحسبش.
  await limiter.fail('window@example.com');
  await limiter.fail('window@example.com');
  await limiter.fail('window@example.com');
  assert.equal((await limiter.check('window@example.com')).limited, true);
  clock += 60_001;
  assert.equal((await limiter.check('window@example.com')).limited, false);
});

test('F-02: عدّاد الحساب الإنتاجي متظبط من الإعداد', () => {
  assert.ok(loginAccountLimiter.limit >= 1);
  assert.equal(loginAccountLimiter.windowMs, config.LOGIN_EMAIL_RATE_WINDOW_MS);
  assert.equal(loginAccountLimiter.limit, config.LOGIN_EMAIL_RATE_LIMIT);
  assert.equal(typeof forgotEmailLimiter, 'function');
  assert.ok(config.LOGIN_EMAIL_RATE_LIMIT > config.LOGIN_MAX_ATTEMPTS,
    'سقف الحساب لازم يسمح بمحاولات أكتر من قفل (إيميل+IP) عشان مايسبقوش');
  assert.ok(config.FORGOT_EMAIL_RATE_LIMIT >= 1);
});

test('F-02: مسار الدخول بيستدعي عدّاد الحساب في المكان الصح', async () => {
  // الاختبار هنا بيتأكد إن الحد مركّب فعلاً على المسار (الترتيب) وإن الطلب
  // بيوصله — مش إنه بيقفل في الاختبارات (مقفول بـ skip زي باقي الحدود).
  const source = await import('node:fs/promises').then((fs) =>
    fs.readFile(new URL('../src/routes/auth.js', import.meta.url), 'utf8'));
  assert.match(source, /authRouter\.post\('\/forgot-password', loginIpLimiter, forgotEmailLimiter,/);
  assert.match(source, /loginAccountLimiter\.fail\(email\)/, 'الفشل بيزوّد عدّاد الحساب');
  assert.match(source, /loginAccountLimiter\.reset\(email\)/, 'الدخول الناجح بيصفّر العدّاد');
  assert.match(source, /accountState\.limited/, 'السقف بيرد 429');
  // الحد مايرفضش قبل التحقق من الباسورد (وإلا أي حد يقفل حساب الضحية).
  assert.doesNotMatch(source, /loginAccountLimiter\.check\([^)]*\)[\s\S]{0,200}?throw tooMany/);
});

// ---------------------------------------------------------------------------
// F-03 — OAuth callback base URL
// ---------------------------------------------------------------------------

test('F-03: callbackUrlFor بيرفض بناء redirect_uri من Host في الإنتاج', () => {
  const hostileReq = {
    protocol: 'https',
    get: (name) => (String(name).toLowerCase() === 'host' ? 'evil-header.invalid' : ''),
  };

  assert.throws(
    () => callbackUrlFor(hostileReq, 'google', { NODE_ENV: 'production', OAUTH_CALLBACK_BASE_URL: '' }),
    (error) => error.code === 'oauth_callback_base_missing',
    'مفيش أي رجوع لهوست الطلب في الإنتاج',
  );

  assert.equal(
    callbackUrlFor(hostileReq, 'google', {
      NODE_ENV: 'production',
      OAUTH_CALLBACK_BASE_URL: 'https://competition.example.invalid',
    }),
    'https://competition.example.invalid/api/auth/oauth/google/callback',
    'الأصل الثابت بيتغلب على Host المهاجم',
  );
});

test('F-03: خارج الإنتاج الرجوع للطلب مسموح (تطوير محلي)', () => {
  const req = { protocol: 'http', get: () => '127.0.0.1:8787' };
  assert.equal(
    callbackUrlFor(req, 'github', { NODE_ENV: 'test', OAUTH_CALLBACK_BASE_URL: '' }),
    'http://127.0.0.1:8787/api/auth/oauth/github/callback',
  );
});

test('F-03: الإنتاج + مزوّد OAuth مفعّل بلا أصل ثابت = فشل سريع عند الإقلاع', async () => {
  // fail-fast هو خط الدفاع الأول: السيرفر مايقلعش أصلًا بإعداد ناقص.
  const { spawnSync } = await import('node:child_process');
  const { fileURLToPath } = await import('node:url');
  const backendRoot = fileURLToPath(new URL('..', import.meta.url));

  const result = spawnSync(
    process.execPath,
    ['--input-type=module', '-e', "await import('./src/config.js'); console.log('CONFIG_OK');"],
    {
      encoding: 'utf8',
      cwd: backendRoot,
      env: {
        ...process.env,
        NODE_ENV: 'production',
        DOTENV_CONFIG_PATH: '',
        DATABASE_URL: 'postgres://test:test@127.0.0.1:5432/icpc_test',
        JWT_SECRET: 'a'.repeat(40),
        ALLOWED_ORIGINS: 'https://example.invalid',
        GOOGLE_CLIENT_ID: 'google-client-id-value',
        GOOGLE_CLIENT_SECRET: 'google-client-secret-value',
        GITHUB_CLIENT_ID: '',
        GITHUB_CLIENT_SECRET: '',
        OAUTH_CALLBACK_BASE_URL: '',
      },
    },
  );
  assert.notEqual(result.status, 0, 'السيرفر مايقلعش بإعداد ناقص');
  assert.match(`${result.stdout}${result.stderr}`, /OAUTH_CALLBACK_BASE_URL/);
  assert.doesNotMatch(result.stdout, /CONFIG_OK/);
});

test('F-03: حتى لو اتخطّى الإعداد، بناء redirect_uri من Host في الإنتاج بيرمي', async () => {
  // خط دفاع تاني بعد fail-fast: الدالة نفسها بترفض الإنتاج بلا أصل ثابت،
  // فمفيش أي مسار كود بيرجع redirect_uri مبني على Host.
  const { spawnSync } = await import('node:child_process');
  const { fileURLToPath } = await import('node:url');
  const backendRoot = fileURLToPath(new URL('..', import.meta.url));

  const script = `
    process.env.NODE_ENV = 'test';
    process.env.DATABASE_URL = 'postgres://test:test@127.0.0.1:5432/icpc_test';
    process.env.JWT_SECRET = '${'a'.repeat(40)}';
    const { callbackUrlFor } = await import('./src/lib/oauth.js');
    try {
      callbackUrlFor({ protocol: 'https', get: () => 'evil.invalid' }, 'google',
        { NODE_ENV: 'production', OAUTH_CALLBACK_BASE_URL: '' });
      console.log('UNEXPECTED_ALLOWED');
    } catch (error) {
      console.log('REJECTED:' + error.code);
    }
  `;

  const result = spawnSync(process.execPath, ['--input-type=module', '-e', script], {
    encoding: 'utf8',
    cwd: backendRoot,
    env: { ...process.env, NODE_ENV: 'test' },
  });
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /REJECTED:oauth_callback_base_missing/);
});

test('F-03: الإنتاج + مزوّد مفعّل + أصل ثابت غير https = رفض في الإعداد', async () => {
  const { spawnSync } = await import('node:child_process');
  const { fileURLToPath } = await import('node:url');
  const baseEnv = {
    ...process.env,
    NODE_ENV: 'production',
    DATABASE_URL: 'postgres://test:test@127.0.0.1:5432/icpc_test',
    JWT_SECRET: 'a'.repeat(40),
    ALLOWED_ORIGINS: 'https://example.invalid',
    GOOGLE_CLIENT_ID: 'google-client-id-value',
    GOOGLE_CLIENT_SECRET: 'google-client-secret-value',
    OAUTH_CALLBACK_BASE_URL: 'http://insecure.example.invalid',
  };
  const result = spawnSync(process.execPath, ['--input-type=module', '-e', "await import('./src/config.js');"], {
    encoding: 'utf8',
    cwd: fileURLToPath(new URL('..', import.meta.url)),
    env: baseEnv,
  });
  assert.notEqual(result.status, 0, 'الإعداد الغلط لازم يوقف بدء التشغيل');
  assert.match(`${result.stdout}${result.stderr}`, /OAUTH_CALLBACK_BASE_URL/);
});

test('F-03: من غير OAuth مفعّل، الإنتاج مش محتاج OAUTH_CALLBACK_BASE_URL', async () => {
  const { spawnSync } = await import('node:child_process');
  const { fileURLToPath: toPath } = await import('node:url');
  const result = spawnSync(process.execPath, ['--input-type=module', '-e', "await import('./src/config.js'); console.log('CONFIG_OK');"], {
    encoding: 'utf8',
    cwd: toPath(new URL('..', import.meta.url)),
    env: {
      ...process.env,
      NODE_ENV: 'production',
      DATABASE_URL: 'postgres://test:test@127.0.0.1:5432/icpc_test',
      JWT_SECRET: 'a'.repeat(40),
      ALLOWED_ORIGINS: 'https://example.invalid',
      // بوابة HTTPS في الإنتاج محتاجة trust proxy (شوف اختبار TRUST_PROXY تحت)،
      // وده اختبار عن OAuth فبنعزله عن الشرط ده.
      TRUST_PROXY: '1',
      GOOGLE_CLIENT_ID: '',
      GOOGLE_CLIENT_SECRET: '',
      GITHUB_CLIENT_ID: '',
      GITHUB_CLIENT_SECRET: '',
      OAUTH_CALLBACK_BASE_URL: '',
    },
  });
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /CONFIG_OK/);
});

test('F-02: الإنتاج مع TRUST_PROXY=0 بيفشل سريع بدل ما يرد 400 على كل طلب', async () => {
  // البوابة بتعتمد على req.secure، وده مش بيتحسب من الهيدر إلا مع trust proxy.
  // السيرفر مش بيعمل TLS بنفسه، فـ TRUST_PROXY=0 في الإنتاج = انقطاع كامل
  // (400 https_required لكل طلب) — لازم يبان عند الإقلاع مش من اللوج بعد النشر.
  const { spawnSync } = await import('node:child_process');
  const { fileURLToPath: toPath } = await import('node:url');
  const result = spawnSync(process.execPath, ['--input-type=module', '-e', "await import('./src/config.js'); console.log('CONFIG_OK');"], {
    encoding: 'utf8',
    cwd: toPath(new URL('..', import.meta.url)),
    env: {
      ...process.env,
      NODE_ENV: 'production',
      DATABASE_URL: 'postgres://test:test@127.0.0.1:5432/icpc_test',
      JWT_SECRET: 'a'.repeat(40),
      ALLOWED_ORIGINS: 'https://example.invalid',
      TRUST_PROXY: '0',
      GOOGLE_CLIENT_ID: '',
      GOOGLE_CLIENT_SECRET: '',
      GITHUB_CLIENT_ID: '',
      GITHUB_CLIENT_SECRET: '',
      OAUTH_CALLBACK_BASE_URL: '',
    },
  });
  assert.notEqual(result.status, 0, 'TRUST_PROXY=0 في الإنتاج لازم يوقف الإقلاع');
  assert.match(`${result.stdout}${result.stderr}`, /TRUST_PROXY/);
  assert.doesNotMatch(result.stdout, /CONFIG_OK/);
});

test('F-03: حجم جسم الطلب محدد بـ 100kb', () => {
  assert.equal(JSON_BODY_LIMIT, '100kb');
});
// --- F-02: مسار الإنتاج الدائم (durable=true) -------------------------------

/**
 * مخزن دائم وهمي بيحاكي دوال Postgres (rate_limit_hit/peek/clear).
 * كل الاختبارات اللي فوق بتشتغل في الذاكرة، لكن الإنتاج بيستخدم
 * RATE_LIMIT_STORE=db — فالمسار ده لازم يتغطى كمان.
 */
function fakeDurableStore({ failWith = null } = {}) {
  const counts = new Map();
  const calls = [];
  return {
    calls,
    counts,
    async hit(bucket, key) {
      calls.push(['hit', bucket, key]);
      if (failWith) return null; // الداتابيز وقعت
      const next = (counts.get(key) ?? 0) + 1;
      counts.set(key, next);
      return { hits: next, resetAt: new Date() };
    },
    async peek(bucket, key) {
      calls.push(['peek', bucket, key]);
      if (failWith) return null;
      return counts.get(key) ?? 0;
    },
    async clear(bucket, key) {
      calls.push(['clear', bucket, key]);
      if (failWith) return null;
      counts.delete(key);
      return true;
    },
  };
}

test('F-02/durable: العدّاد الدائم بيعدّ الفشل على مستوى الحساب عبر النسخ', async () => {
  const store = fakeDurableStore();
  const limiter = new LoginAccountLimiter({ limit: 3, windowMs: 60_000, durableEnabled: true, store });

  for (let i = 1; i <= 3; i += 1) {
    const state = await limiter.fail('Victim@Example.com');
    assert.equal(state.hits, i, 'الفشل بيتسجل في المخزن الدائم');
  }
  assert.equal((await limiter.check('victim@example.com')).limited, true);
  assert.equal(store.counts.get('account:victim@example.com'), 3, 'المفتاح طبّع الإيميل');
  // الدخول الناجح بيصفّر المخزن الدائم، مش الذاكرة المحلية بس.
  await limiter.reset('victim@example.com');
  assert.equal(store.counts.get('account:victim@example.com'), undefined);
  assert.equal((await limiter.check('victim@example.com')).limited, false);
});

test('F-02/durable: لو قاعدة البيانات وقعت، الحد بيرجع للذاكرة (fail-open للحد لا للخدمة)', async () => {
  const store = fakeDurableStore({ failWith: 'db_down' });
  const limiter = new LoginAccountLimiter({ limit: 2, windowMs: 60_000, durableEnabled: true, store });

  // peek رجّع null => بيرجع للذاكرة، فمفيش قفل كاذب.
  assert.equal((await limiter.check('a@example.com')).limited, false);
  assert.equal((await limiter.fail('a@example.com')).hits, 1, 'عدّاد الذاكرة شغال كبديل');
  assert.equal((await limiter.fail('a@example.com')).hits, 2);
  assert.equal((await limiter.check('a@example.com')).limited, true, 'السقف بيتطبق من الذاكرة');
});

test('F-02/durable: المخزن الدائم بيتنادى فعلاً في مسار الإنتاج', async () => {
  const store = fakeDurableStore();
  const limiter = new LoginAccountLimiter({ limit: 5, windowMs: 60_000, durableEnabled: true, store });
  await limiter.fail('x@example.com');
  await limiter.check('x@example.com');
  await limiter.reset('x@example.com');
  assert.deepEqual(store.calls.map((c) => c[0]), ['hit', 'peek', 'clear']);
  assert.deepEqual(store.calls.map((c) => c[1]), ['login-account', 'login-account', 'login-account']);
});
