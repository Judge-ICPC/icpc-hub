import test from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { createServer } from 'vite';
import react from '@vitejs/plugin-react';

test('Landing workbench SSR: exposes only the active tabpanel and marks the other two inert + aria-hidden', async () => {
  const server = await createServer({
    configFile: false,
    plugins: [react()],
    server: { middlewareMode: true, hmr: false, watch: null },
    optimizeDeps: { noDiscovery: true, include: [] },
    appType: 'custom',
    logLevel: 'silent',
  });
  try {
    const { default: Landing } = await server.ssrLoadModule('/src/pages/Landing.jsx');
    const html = renderToStaticMarkup(
      createElement(MemoryRouter, { initialEntries: ['/'] }, createElement(Landing)),
    );

    const panels = [...html.matchAll(/<div\b[^>]*id="lp-wb-panel-[^"]+"[^>]*>/g)].map((m) => m[0]);
    assert.equal(panels.length, 3, 'expected all 3 workbench tabpanels mounted in the shared grid cell');
    for (const tag of panels) assert.match(tag, /role="tabpanel"/);

    const exposed = panels.filter(
      (tag) => !tag.includes('inert=""') && !tag.includes('aria-hidden="true"'),
    );
    const hidden = panels.filter(
      (tag) => tag.includes('inert=""') && tag.includes('aria-hidden="true"') && tag.includes('data-inactive="true"'),
    );

    assert.equal(exposed.length, 1, 'exactly one workbench tabpanel should be exposed');
    assert.equal(hidden.length, 2, 'inactive workbench tabpanels must be inert + aria-hidden');
    assert.match(exposed[0], /id="lp-wb-panel-bank"/);
  } finally {
    await server.close();
  }
});
