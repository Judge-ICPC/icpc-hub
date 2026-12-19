import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { createServer } from 'vite';
import react from '@vitejs/plugin-react';

let server;
let panels;
before(async () => {
  server = await createServer({
    configFile: false,
    plugins: [react()],
    server: { middlewareMode: true, hmr: false, watch: null },
    optimizeDeps: { noDiscovery: true, include: [] },
    appType: 'custom',
    logLevel: 'silent',
  });
  panels = await server.ssrLoadModule('/src/components/CfLabPanels.jsx');
});
after(async () => { await server?.close(); });

const t = (text) => text;
const render = (component, props) => renderToStaticMarkup(
  createElement(MemoryRouter, null, createElement(component, { ...props, t })),
);
const url = 'https://codeforces.com/contest/123/problem/A';

test('CF Lab shows profile actions for unlinked and unsynced accounts', () => {
  const unlinked = render(panels.CfLabConnectionState, { linked: false });
  const unsynced = render(panels.CfLabConnectionState, { linked: true });
  assert.match(unlinked, /href="\/profile"/);
  assert.match(unlinked, /اربط حساب Codeforces أولًا/);
  assert.match(unsynced, /زامن حساب Codeforces أولًا/);
});

test('DNA renders blind spots, examples and tag friction', () => {
  const html = render(panels.DnaPanel, { dna: {
    totalSubmissions: 8, solvedCount: 2, earlyWaRate: 75, lateWaRate: 25,
    blindSpots: [{ id: 'early_wa:greedy', category: 'early_wa', tag: 'greedy',
      metricPercent: 75, sampleCount: 3, summary: 'Early failures',
      exampleProblems: [{ contestId: 123, problemIndex: 'A', problemName: 'Example', url }] }],
    tagStats: [{ tag: 'greedy', failedCount: 4, avgFailedAttemptsBeforeAc: 2,
      avgDebugMinutes: 15, tleCount: 1, mleCount: 0 }],
  } });
  assert.match(html, /75%/);
  assert.match(html, /أخطاء في الاختبارات المبكرة/);
  assert.match(html, /href="https:\/\/codeforces.com\/contest\/123\/problem\/A"/);
  assert.match(html, /greedy/);
});

test('graveyard renders the ranked problem and its action link', () => {
  const html = render(panels.GraveyardPanel, { graveyard: { items: [{
    contestId: 123, problemIndex: 'A', problemName: 'Example', problemRating: 1200,
    attemptCount: 3, lastVerdict: 'WRONG_ANSWER', daysAbandoned: 20, readinessScore: 72, url,
  }] } });
  assert.match(html, /href="https:\/\/codeforces.com\/contest\/123\/problem\/A"/);
  assert.match(html, /72\/100/);
  assert.match(html, /WRONG_ANSWER/);
});

test('autopsy scenario selection updates the displayed penalty', () => {
  const report = {
    summary: { actualSolved: 2, actualPenalty: 150, totalSubmissions: 4 },
    timeline: [
      { minuteOffset: 2, problemIndex: 'A', problemName: 'Example', verdict: 'WRONG_ANSWER', url },
      { minuteOffset: 30, problemIndex: 'B', problemName: 'Other', verdict: 'OK', url },
    ],
    tiltEpisodes: [{ problemIndex: 'A', startMinute: 0, endMinute: 2 }],
    deadAirGaps: [{ startMinute: 2, endMinute: 30, durationMinutes: 28, beforeProblem: 'A', afterProblem: 'B' }],
    whatIf: {
      zero_wa_penalty: { simulatedPenalty: 130, penaltySaved: 20 },
      no_tilt_reallocation: { simulatedPenalty: 130, penaltySaved: 20, minutesRecovered: 10 },
      clean_execution: { simulatedPenalty: 110, penaltySaved: 40, minutesRecovered: 10 },
    },
  };
  const initial = render(panels.AutopsyPanel, { report, scenario: 'zero_wa_penalty', onScenario() {} });
  const combined = render(panels.AutopsyPanel, { report, scenario: 'clean_execution', onScenario() {} });
  assert.match(initial, /aria-pressed="true"[^>]*><strong>بدون جزاء المحاولات/);
  assert.match(initial, />130</);
  assert.match(combined, /aria-pressed="true"[^>]*><strong>السيناريو المجمّع/);
  assert.match(combined, />110</);
  assert.match(combined, /cf-lab__tilt/);
  assert.match(combined, /28m/);
  assert.match(combined, /cf-lab__gap-marker/);
});
