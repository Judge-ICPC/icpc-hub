import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const FRONTEND_ROOT = path.resolve(__dirname, '../..');

test('daylight theme is the default in index.html, theme-init.js, tokens.css, and theme store', async () => {
  const indexHtml = fs.readFileSync(path.join(FRONTEND_ROOT, 'index.html'), 'utf8');
  assert.match(indexHtml, /<html[^>]*data-theme="light"/, 'index.html must ship data-theme="light" natively');
  assert.match(indexHtml, /<meta name="theme-color" content="#F5F7FA"/, 'index.html must default to daylight theme-color');
  // Strict CSP (script-src 'self'): every <script> tag in index.html must have an external src attribute
  const scriptTags = indexHtml.match(/<script\b[^>]*>/gi) ?? [];
  assert.ok(scriptTags.length > 0);
  for (const tag of scriptTags) {
    assert.match(tag, /\bsrc=/i, `CSP prohibits inline scripts without src: ${tag}`);
  }

  const tokensCss = fs.readFileSync(path.join(FRONTEND_ROOT, 'src/styles/tokens.css'), 'utf8');
  assert.match(tokensCss, /:root,\s*:root\[data-theme='light'\]\s*\{[\s\S]*?color-scheme:\s*light;/);
  assert.doesNotMatch(tokensCss, /#6c5ce7|#5b4bd5|#a78bfa/i, 'neon purple accents must not appear in tokens.css');

  const themeStore = await import('../theme/index.js');
  assert.equal(themeStore.THEMES[0], 'light');
  assert.equal(themeStore.getTheme(), 'light');
});

test('public/theme-init.js defaults to light, honors dark opt-in, and reads icpc.lang from localStorage', () => {
  const scriptSrc = fs.readFileSync(path.join(FRONTEND_ROOT, 'public/theme-init.js'), 'utf8');

  function runInit({ local = {}, session = {} } = {}) {
    const attrs = new Map();
    const metaAttrs = new Map([['content', '#F5F7FA']]);
    const root = {
      lang: 'ar',
      dir: 'rtl',
      setAttribute(k, v) { attrs.set(k, v); },
      getAttribute(k) { return attrs.get(k); },
    };
    const sandbox = {
      window: {
        localStorage: { getItem: (k) => (k in local ? local[k] : null) },
        sessionStorage: { getItem: (k) => (k in session ? session[k] : null) },
      },
      document: {
        documentElement: root,
        querySelector: (sel) =>
          sel === 'meta[name="theme-color"]'
            ? { setAttribute: (k, v) => metaAttrs.set(k, v) }
            : null,
      },
    };
    vm.runInNewContext(scriptSrc, sandbox);
    return { theme: attrs.get('data-theme'), lang: root.lang, dir: root.dir, themeColor: metaAttrs.get('content') };
  }

  // Fresh visitor -> light + Arabic RTL
  assert.deepEqual(runInit(), {
    theme: 'light',
    lang: 'ar',
    dir: 'rtl',
    themeColor: '#F5F7FA',
  });

  // Explicit dark mode + English stored in localStorage -> zero-flash dark + English LTR
  assert.deepEqual(runInit({ local: { 'icpc.theme': 'dark', 'icpc.lang': 'en' } }), {
    theme: 'dark',
    lang: 'en',
    dir: 'ltr',
    themeColor: '#06090E',
  });

  // Legacy sessionStorage fallback for icpc.lang still works
  assert.deepEqual(runInit({ session: { 'icpc.lang': 'en' } }), {
    theme: 'light',
    lang: 'en',
    dir: 'ltr',
    themeColor: '#F5F7FA',
  });
});
