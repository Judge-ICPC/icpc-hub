#!/usr/bin/env node
/**
 * مسابقة ديمو في بيئة تجريبية — تُعمل وتُشال بأمر واحد.
 *
 * الحماية قبل أي كتابة:
 *   • لازم DEMO_SCRATCH=1 (يعني إنت قاصد بيئة تجريبية).
 *   • بيشتغل على DATABASE_URL اللي في البيئة بس — اتأكد إنها بيئة تجريبية.
 *   • كلمة مرور المستخدمين بتتقرا من DEMO_PASSWORD ومابتتطبعش أبدًا.
 *
 * الاستخدام:
 *   DEMO_SCRATCH=1 DATABASE_URL=... JWT_SECRET=... \
 *   DEMO_PASSWORD='...' node scripts/demo/seed-demo-contest.mjs
 *   ... --teardown   # يشيل كل حاجة أنشأها
 */
import { db, pool } from '../../src/lib/db.js';
import { hashPassword } from '../../src/lib/authService.js';

const SLUG = 'demo-run';
const EMAIL_PREFIX = 'demo+';
const TEAMS = [
  { name: 'Demo Alphas', handle: 'demo-alpha' },
  { name: 'Demo Betas', handle: 'demo-beta' },
];
const MEMBERS_PER_TEAM = 3;

const url = process.env.DATABASE_URL;
const password = process.env.DEMO_PASSWORD;
const teardown = process.argv.includes('--teardown');

function fail(message) {
  console.error('STOP: ' + message);
  process.exit(1);
}

/**
 * استعلام لازم ينجح. قبل كده كنا بنقرا `{ data }` بس ونسيب `error`: لو قاعدة
 * البيانات مش متاحة، النتيجة تبقى null والسكربت يقع بـTypeError وStack trace
 * بدل ما يقول إيه اللي حصل. أي فشل هنا بيوقف التنظيف برسالة عربية واضحة.
 */
async function must(query, what) {
  const { data, error } = await query;
  if (error) fail(`${what}: ${error.message ?? 'الاستعلام فشل'}`);
  return data ?? [];
}

if (process.env.DEMO_SCRATCH !== '1') fail('حط DEMO_SCRATCH=1 لو إنت متأكد إن دي بيئة تجريبية.');
if (!url) fail('DATABASE_URL مطلوب.');
if (!teardown && (!password || password.length < 12)) fail('DEMO_PASSWORD لازم ١٢ حرف على الأقل.');

const admin = db;
const slug = `${SLUG}-${Date.now().toString(36)}`;

async function teardownAll() {
  const contests = await must(
    admin.from('contests').select('id').like('slug', `${SLUG}-%`),
    'مش قادر أقرا مسابقات الديمو من قاعدة البيانات',
  );
  const ids = contests.map((c) => c.id);
  if (ids.length) {
    await must(admin.from('submissions').delete().in('contest_id', ids), 'مسح تسليمات الديمو');
    await must(admin.from('contest_problems').delete().in('contest_id', ids), 'مسح مسائل مسابقة الديمو');
    await must(admin.from('contests').delete().in('id', ids), 'مسح مسابقة الديمو');
  }
  const teams = await must(
    admin.from('teams').select('id').like('name', 'Demo %'),
    'مش قادر أقرا فرق الديمو من قاعدة البيانات',
  );
  const teamIds = teams.map((t) => t.id);
  if (teamIds.length) {
    await must(admin.from('team_members').delete().in('team_id', teamIds), 'مسح أعضاء فرق الديمو');
    await must(admin.from('teams').delete().in('id', teamIds), 'مسح فرق الديمو');
  }
  const demoUsers = await must(
    admin.from('users').select('id, email').like('email', `${EMAIL_PREFIX}%`),
    'مش قادر أقرا مستخدمي الديمو من قاعدة البيانات',
  );
  for (const u of demoUsers) await must(admin.from('users').delete().eq('id', u.id), `مسح مستخدم الديمو ${u.email ?? ''}`);
  console.log(`teardown: contests ${ids.length}, teams ${teamIds.length}, users ${demoUsers.length}`);
}

async function seed() {
  // فشل الاستعلام مش زي بنك فاضي: لازم رسالة تقول إن قاعدة البيانات مش راجعة.
  const problems = await must(
    admin.from('problems').select('id, slug').order('created_at').limit(3),
    'مش قادر أقرا البنك من قاعدة البيانات',
  );
  if (!problems.length) fail('مفيش مسائل في البنك — الديمو محتاج مسائل حقيقية.');
  const now = Date.now();
  const at = (m) => new Date(now + m * 60000).toISOString();

  const { data: contest, error: ce } = await admin.from('contests').insert({
    slug, name: 'Demo Run', start_time: at(-20), end_time: at(25), freeze_minutes: 15,
    is_public: true,
  }).select('id').single();
  if (ce) fail('contest: ' + ce.message);

  await admin.from('contest_problems').insert(problems.map((p, i) => ({
    contest_id: contest.id, problem_id: p.id, code: String.fromCharCode(65 + i), ordinal: i + 1,
  })));

  const users = [];
  for (const [ti, team] of TEAMS.entries()) {
    const { data: t, error: te } = await admin.from('teams').insert({
      name: 'Demo ' + team.name, university: 'Demo University',
    }).select('id').single();
    if (te) fail('team: ' + te.message);
    for (let i = 0; i < MEMBERS_PER_TEAM; i += 1) {
      const email = `${EMAIL_PREFIX}${team.handle}-${i}@example.com`;
      const { data: created, error } = await admin.from('users').insert({
        email,
        password_hash: await hashPassword(password),
        email_confirmed_at: new Date().toISOString(),
        name: `${team.name} ${i + 1}`,
        handle: `${team.handle.replaceAll('-', '_')}_${i + 1}`,
        role: 'student',
      }).select('id').single();
      if (error) fail('user: ' + error.message);
      users.push(created.id);
      await admin.from('team_members').insert({
        team_id: t.id, user_id: created.id, role: i === 0 ? 'captain' : 'member',
      });
      void ti;
    }
  }

  // تسليمات موزّعة على الوقت: قبول، محاولات فاشلة، وواحد جوه نافذة الـ freeze
  const rows = [
    { u: 0, p: 0, v: 'accepted', m: -16 },
    { u: 1, p: 0, v: 'wrong_answer', m: -14 },
    { u: 3, p: 0, v: 'accepted', m: -12 },
    { u: 0, p: 1, v: 'wrong_answer', m: -9 },
    { u: 4, p: 0, v: 'wrong_answer', m: -7 },
    { u: 0, p: 1, v: 'accepted', m: -3 },
  ];
  await admin.from('submissions').insert(rows.map((r) => ({
    user_id: users[r.u], problem_id: problems[r.p].id, contest_id: contest.id,
    language: 'cpp', code: '// demo seed', verdict: r.v, created_at: at(r.m),
    tests_passed: r.v === 'accepted' ? 1 : 0, tests_total: 1, points: r.v === 'accepted' ? 100 : 0,
  })));

  console.log(`seeded: contest ${slug} | users ${users.length} | submissions ${rows.length}`);
  console.log(`افتح: /contest  (المسابقة النشطة هي ${slug})`);
}

try {
  if (teardown) await teardownAll();
  else await seed();
} catch (err) {
  // أي خطأ مش متوقع (شبكة، صلاحيات، استعلام) بيطلع سطر واحد مفهوم بدل Stack trace.
  console.error('STOP: ' + (err?.message ?? String(err)));
  process.exitCode = 1;
} finally {
  await pool.end().catch(() => {});
}
