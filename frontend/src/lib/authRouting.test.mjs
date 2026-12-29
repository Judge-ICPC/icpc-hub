import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import {
  HYDRATING,
  SIGNED_IN,
  SIGNED_OUT,
  postLoginPath,
  redirectForAuthenticated,
  sessionPhase,
} from './authRouting.js';
import { landingPathFor } from './roles.js';
import { NAV_LINKS, ADMIN_NAV_LINKS } from './nav.js';

/**
 * الاختبارات دي بتغطي أربع مشاكل توجيه/واجهة:
 *  1) أزرار وروابط مكررة في الشريط العلوي/اللاندنج.
 *  2) مستخدم مسجّل بيهبط على اللاندنج وبيشوف وميض قبل التحويل.
 *  3) زرار تسجيل الدخول بيفرض إعادة دخول رغم جلسة شغالة.
 *  4) الهبوط بعد الدخول (باسورد أو OAuth) على /profile بدل البيت الرئيسي.
 */

const studentSession = {
  access_token: 'tok-student',
  refresh_token: 'ref-student',
  user: { id: 'u-student', name: 'طالب', role: 'student' },
};
const coachSession = {
  access_token: 'tok-coach',
  refresh_token: 'ref-coach',
  user: { id: 'u-coach', name: 'مدرب', role: 'coach' },
};
const adminSession = {
  access_token: 'tok-admin',
  refresh_token: 'ref-admin',
  user: { id: 'u-admin', name: 'أدمن', role: 'admin' },
};

const appSource = readFileSync(new URL('../App.jsx', import.meta.url), 'utf8');
const publicShellSource = readFileSync(new URL('../components/PublicShell.jsx', import.meta.url), 'utf8');
const landingSource = readFileSync(new URL('../pages/Landing.jsx', import.meta.url), 'utf8');
const loginSource = readFileSync(new URL('../pages/Login.jsx', import.meta.url), 'utf8');

test('Bug 4: الهبوط الافتراضي بعد الدخول هو البيت الرئيسي للعمل، مش /profile', () => {
  assert.equal(postLoginPath(studentSession.user, null), '/problems');
  assert.equal(postLoginPath(coachSession.user, null), '/coach');
  assert.equal(postLoginPath(adminSession.user, null), '/admin');
  assert.equal(postLoginPath(null, null), '/problems');
  assert.equal(landingPathFor('student'), '/problems');
  assert.equal(landingPathFor('coach'), '/coach');
  assert.equal(landingPathFor('admin'), '/admin');
  assert.notEqual(postLoginPath(studentSession.user, null), '/profile');
});

test('Bug 4: ?next صالح ومتظبّط صراحة بيتحترم، والباقي بيرجع للبيت الرئيسي', () => {
  assert.equal(postLoginPath(studentSession.user, '/submissions'), '/submissions');
  assert.equal(postLoginPath(studentSession.user, '/profile?tab=1'), '/profile?tab=1');
  assert.equal(postLoginPath(studentSession.user, '/'), '/problems', "'/' ماينفعش وجهة نهائية (حلقة لاندنج)");
  assert.equal(postLoginPath(studentSession.user, ''), '/problems');
  assert.equal(postLoginPath(studentSession.user, '   '), '/problems');
  for (const unsafe of ['https://evil.com/phish', '//evil.com/steal', '/login', '/login?mode=register', 'javascript:alert(1)']) {
    assert.equal(postLoginPath(studentSession.user, unsafe), '/problems', `expected fallback for ${unsafe}`);
  }
});

test('Bug 4: حساب جديد (fresh) بيروح «ابدأ من هنا» والـ next الصالح لسه بيكسب', () => {
  assert.equal(postLoginPath(studentSession.user, null, { fresh: true }), '/start');
  assert.equal(postLoginPath(coachSession.user, null, { fresh: true }), '/coach');
  assert.equal(postLoginPath(adminSession.user, null, { fresh: true }), '/admin');
  assert.equal(postLoginPath(studentSession.user, '/problems', { fresh: true }), '/problems');
  assert.equal(postLoginPath(studentSession.user, null), '/problems', 'من غير fresh: البيت الرئيسي زي ما هو');
});

test('Bug 2+3: المستخدم المسجّل على / أو /login بيتحوّل للبيت الرئيسي، والزائر لأ', () => {
  assert.equal(redirectForAuthenticated({ session: studentSession }), '/problems');
  assert.equal(redirectForAuthenticated({ session: coachSession }), '/coach');
  assert.equal(redirectForAuthenticated({ session: adminSession }), '/admin');
  assert.equal(redirectForAuthenticated({ session: studentSession, next: '/duel/abc-123' }), '/duel/abc-123');
  assert.equal(redirectForAuthenticated({ session: studentSession, next: '//evil.com' }), '/problems');
  assert.equal(redirectForAuthenticated({ session: null }), null);
  assert.equal(redirectForAuthenticated({ session: {} }), null);
  assert.equal(redirectForAuthenticated({}), null);
  assert.equal(redirectForAuthenticated(), null);
});

test('Bug 2: حالة الجلسة بتتعرّف من التخزين المتزامن قبل أي قرار تحويل', () => {
  assert.equal(sessionPhase(studentSession), SIGNED_IN);
  assert.equal(sessionPhase({ access_token: 'tok' }), HYDRATING);
  assert.equal(sessionPhase({ refresh_token: 'ref' }), HYDRATING);
  assert.equal(sessionPhase(null), SIGNED_OUT);
  assert.equal(sessionPhase(undefined), SIGNED_OUT);
  assert.equal(sessionPhase({}), SIGNED_OUT);
  // جلسة جزئية (توكنات من غير مستخدم) ماتتحوّلش وماتعرضش الصفحة:
  // الحارس بيستنّى /api/auth/me يكمل البيانات الأول.
  assert.equal(redirectForAuthenticated({ session: { access_token: 'tok' } }), null);
});

test('Bug 2+3: الراوتر بيحمي / و/login بحارس ضيوف، وباقي الصفحات زي ما هي', () => {
  assert.match(appSource, /path="\/" element=\{<RequireGuest><Landing \/><\/RequireGuest>\}/);
  assert.match(appSource, /path="\/login" element=\{<RequireGuest><Login \/><\/RequireGuest>\}/);
  assert.match(appSource, /import RequireAuth, \{ RequireGuest \} from '\.\/components\/RequireAuth';/);
  // مفيش راوت /register مستقل في التطبيق: الإنشاء وضع على /login
  // (?mode=register)، فحارس /login بيغطي تسجيل الدخول والإنشاء معًا.
  assert.doesNotMatch(appSource, /path="\/register"/);
  assert.equal((appSource.match(/path="\/login"/g) || []).length, 1);
});

test('Bug 4: صفحة الدخول بتحوّل بعد الباسورد وOAuth لنفس postLoginPath', () => {
  assert.match(loginSource, /import \{ [^}]*postLoginPath[^}]*\} from '\.\.\/lib\/authRouting\.js';/);
  assert.match(loginSource, /navigate\(postLoginPath\(user, searchParams\.get\('next'\), \{ fresh \}\), \{ replace: true \}\)/);
  assert.doesNotMatch(loginSource, /landingPathFor/);
  // مسار OAuth (الخادم بيرجع /login?oauth_code=...) لسه بيتم بنفس الأداة:
  assert.match(loginSource, /exchangeOAuthCode\(oauthCode, \{ remember: true \}\)/);
  assert.match(loginSource, /goToApp\(session\.user\)/);
});

test('Bug 1: الشريط العلوي بيرندر كل رابط وزرار مرة واحدة — الدرج والهيدر مش مع بعض', () => {
  // درج الموبايل ما بيتركّبش في الـ DOM إلا وهو مفتوح (مش hidden دائم).
  assert.match(publicShellSource, /\{menuOpen && \(\s*<nav\s+id="ps-mobile-menu"/);
  assert.doesNotMatch(publicShellSource, /hidden=\{!menuOpen\}/);
  // روابط الديسكتوب وزرار الدخول/اللوحة في الهيدر بيتفكّوا لما الدرج يفتح.
  assert.match(publicShellSource, /\{!menuOpen && \(\s*<nav className="ps-nav__links"/);
  assert.match(publicShellSource, /\{!menuOpen &&\s*\(user \? \(/);
  // اللاندنج فيها شريط علوي واحد بس.
  assert.equal((landingSource.match(/<PublicNavbar/g) || []).length, 1);
  // فوتر الصفحات العامة واعي بالجلسة: المسجّل يشوف لوحة التحكم،
  // مش روابط تسجيل دخول بتفرض إعادة دخول.
  assert.match(publicShellSource, /export function PublicFooter[\s\S]*?currentUser\(\)/);
  assert.match(publicShellSource, /<Link to=\{dashboardTo\}>\{t\('لوحة التحكم'\)\}<\/Link>/);
});

test('Bug 1: روابط التنقّل نفسها من غير تكرار في مصدرها الواحد', () => {
  const allNav = [...NAV_LINKS, ...ADMIN_NAV_LINKS].map((l) => l.to);
  assert.equal(new Set(allNav).size, allNav.length, 'NAV_LINKS فيها مسار مكرر');
  const publicNavTos = [...publicShellSource.matchAll(/to: '(\/[^']+)'/g)].map((m) => m[1]);
  assert.deepEqual(publicNavTos, [...new Set(publicNavTos)], 'PUBLIC_NAV_LINKS فيها مسار مكرر');
});

test('علامة الحساب الجديد: بتتقرا، بتخلص بعد دقيقة، وبتتمسح بعد الوصول', async () => {
  const { markFreshLanding, freshLandingPath, clearFreshLanding, FRESH_LANDING_TTL_MS } = await import('./authRouting.js');
  const store = new Map();
  const storage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
  };
  const t0 = 1_000_000;
  assert.equal(freshLandingPath(storage, t0), null, 'من غير علامة: مفيش وجهة');
  markFreshLanding(storage, '/start', t0);
  assert.equal(freshLandingPath(storage, t0 + 1000), '/start');
  assert.equal(freshLandingPath(storage, t0 + FRESH_LANDING_TTL_MS + 1), null, 'بعد الدقيقة بتخلص');
  clearFreshLanding(storage);
  assert.equal(freshLandingPath(storage, t0 + 1000), null, 'بعد الوصول بتتمسح');
});

test('علامة الحساب الجديد: مدخلات بايظة أو تخزين مقفول مابيكسرش الصفحة', async () => {
  const { markFreshLanding, freshLandingPath, clearFreshLanding } = await import('./authRouting.js');
  const broken = { getItem() { throw new Error('blocked'); }, setItem() { throw new Error('blocked'); }, removeItem() { throw new Error('blocked'); } };
  assert.doesNotThrow(() => markFreshLanding(broken, '/start'));
  assert.equal(freshLandingPath(broken), null);
  assert.doesNotThrow(() => clearFreshLanding(broken));
  assert.equal(markFreshLanding(null, '/start'), undefined);
  assert.equal(freshLandingPath(null), null);

  const store = new Map([['icpc.freshLanding', 'مش JSON']]);
  const storage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v), removeItem: (k) => store.delete(k) };
  assert.equal(freshLandingPath(storage), null, 'JSON بايظ = مفيش وجهة');
  markFreshLanding(storage, '//evil.example', Date.now());
  assert.equal(freshLandingPath(storage), null, 'مسار مش داخلي مابيتقبلش');
});
