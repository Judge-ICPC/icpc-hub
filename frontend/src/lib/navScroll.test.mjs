import test from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { createServer } from 'vite';
import react from '@vitejs/plugin-react';
import {
  ISLAND_MIN_WIDTH,
  NAV_EXPAND_AT,
  NAV_SHRINK_AT,
  focusTargetKeyForSwitch,
  nextNavScrolled,
  shouldCompactNav,
  shouldUseIslandNav,
} from './navScroll.js';

test('nextNavScrolled: يبدأ ممدود وينكمش فقط عند بلوغ 64px أو أكثر', () => {
  assert.equal(NAV_SHRINK_AT, 64);
  assert.equal(NAV_EXPAND_AT, 24);
  assert.equal(ISLAND_MIN_WIDTH, 1180);
  assert.equal(nextNavScrolled(false, 0), false);
  assert.equal(nextNavScrolled(false, 24), false);
  assert.equal(nextNavScrolled(false, 63), false);
  assert.equal(nextNavScrolled(false, 63.9), false);
  assert.equal(nextNavScrolled(false, 64), true);
  assert.equal(nextNavScrolled(false, 400), true);
});

test('nextNavScrolled: يطبّق hysteresis بين 25px و63px بدون رعشة', () => {
  // نازل تحت العتبة: يظل منكمش داخل المنطقة الميتة
  assert.equal(nextNavScrolled(true, 63), true);
  assert.equal(nextNavScrolled(true, 45), true);
  assert.equal(nextNavScrolled(true, 25), true);
  assert.equal(nextNavScrolled(true, 24.1), true);

  // يرجع ممدود عند 24px أو أقل
  assert.equal(nextNavScrolled(true, 24), false);
  assert.equal(nextNavScrolled(true, 0), false);

  // ارتداد iOS سالب يضمن التمدّد بأمان
  assert.equal(nextNavScrolled(true, -12), false);
  assert.equal(nextNavScrolled(false, -12), false);

  // لو طلع تاني جوه المنطقة الميتة بعد ما رجع، يظل ممدود لحد 64px
  assert.equal(nextNavScrolled(false, 25), false);
  assert.equal(nextNavScrolled(false, 50), false);
  assert.equal(nextNavScrolled(false, 64), true);
});

test('nextNavScrolled: يحافظ على الحالة السابقة عند قيمة غير صالحة', () => {
  assert.equal(nextNavScrolled(true, Number.NaN), true);
  assert.equal(nextNavScrolled(false, Number.NaN), false);
  assert.equal(nextNavScrolled(true, undefined), true);
  assert.equal(nextNavScrolled(false, Number.POSITIVE_INFINITY), false);
});

test('shouldCompactNav: يمنع الانكماش أثناء فتح قائمة الموبايل', () => {
  assert.equal(shouldCompactNav({ scrolled: false, menuOpen: false }), false);
  assert.equal(shouldCompactNav({ scrolled: false, menuOpen: true }), false);
  assert.equal(shouldCompactNav({ scrolled: true, menuOpen: true }), false);
  assert.equal(shouldCompactNav({ scrolled: true, menuOpen: false }), true);
});

test('shouldUseIslandNav: يؤجّل التبديل مع الفوكس أو menuOpen أو تحت 1180px', () => {
  assert.equal(
    shouldUseIslandNav({ scrolled: true, menuOpen: false, isDesktopWide: true, focusInExpanded: false }),
    true,
  );
  // تأجيل التبديل طالما الفوكس جوه الشريط العريض (WCAG 2.4.11)
  assert.equal(
    shouldUseIslandNav({ scrolled: true, menuOpen: false, isDesktopWide: true, focusInExpanded: true }),
    false,
  );
  // لا تبديل تحت 1180px أو وقت فتح القائمة أو قبل عتبة السكرول
  assert.equal(
    shouldUseIslandNav({ scrolled: true, menuOpen: false, isDesktopWide: false, focusInExpanded: false }),
    false,
  );
  assert.equal(
    shouldUseIslandNav({ scrolled: true, menuOpen: true, isDesktopWide: true, focusInExpanded: false }),
    false,
  );
  assert.equal(
    shouldUseIslandNav({ scrolled: false, menuOpen: false, isDesktopWide: true, focusInExpanded: false }),
    false,
  );
});

test('focusTargetKeyForSwitch: ينقل الفوكس للعنصر المقابل أو يرجع للشعار', () => {
  const islandKeys = ['brand', 'link:/problems', 'link:/contest', 'link:/leaderboard', 'link:/developers', 'search', 'cta'];
  assert.equal(focusTargetKeyForSwitch('search', islandKeys), 'search');
  assert.equal(focusTargetKeyForSwitch('link:/contest', islandKeys), 'link:/contest');
  assert.equal(focusTargetKeyForSwitch('link:/tools', islandKeys), 'brand');
  assert.equal(focusTargetKeyForSwitch('sponsors', islandKeys), 'brand');
  assert.equal(focusTargetKeyForSwitch(null, islandKeys), 'brand');
});

test('PublicNavbar SSR: طبقة واحدة فقط نشطة في a11y، تسميات nav مميزة، وصفر IDs مكررة', async () => {
  const server = await createServer({
    configFile: false,
    plugins: [react()],
    server: { middlewareMode: true, hmr: false, watch: null },
    optimizeDeps: { noDiscovery: true, include: [] },
    appType: 'custom',
    logLevel: 'silent',
  });
  try {
    const { PublicNavbar, PUBLIC_NAV_LINKS } = await server.ssrLoadModule('/src/components/PublicShell.jsx');
    assert.deepEqual(
      PUBLIC_NAV_LINKS.filter((l) => l.island).map((l) => l.to),
      ['/problems', '/contest', '/leaderboard', '/developers'],
    );

    const html = renderToStaticMarkup(
      createElement(MemoryRouter, { initialEntries: ['/'] }, createElement(PublicNavbar, { isLanding: true })),
    );

    // zero duplicate HTML id attributes across both layers
    const ids = [...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]);
    assert.equal(ids.length, new Set(ids).size, `duplicate ids found: ${ids.join(', ')}`);

    // distinct aria-labels on expanded vs island <nav>
    const navTags = [...html.matchAll(/<nav\b[^>]*>/g)].map((m) => m[0]);
    assert.equal(navTags.length, 2, 'expected expanded + island <nav> in DOM');
    const labels = navTags.map((tag) => tag.match(/aria-label="([^"]+)"/)?.[1]);
    assert.equal(new Set(labels).size, 2, `nav aria-labels must be distinct: ${labels.join(', ')}`);

    // exactly one <header> is exposed (the other has inert="" and aria-hidden="true")
    const headers = [...html.matchAll(/<header\b[^>]*>/g)].map((m) => m[0]);
    assert.equal(headers.length, 2);
    const hiddenHeaders = headers.filter((h) => h.includes('aria-hidden="true"') && h.includes('inert=""'));
    assert.equal(hiddenHeaders.length, 1, 'exactly one header layer must be inert + aria-hidden');
  } finally {
    await server.close();
  }
});
