import './i18n-en-setup.mjs';
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';
import react from '@vitejs/plugin-react';
import { buildResolverPayload } from '../../../backend/src/lib/contestResolver.js';
import { applyResolverStep, isRevealedCell, resolverStandings } from './contestResolverState.js';

const payload = buildResolverPayload({
  contest: {
    id: 'round', title: 'Final Round', startsAt: '2026-01-01T10:00:00Z',
    endsAt: '2026-01-01T12:00:00Z', freezeMinutes: 30, problems: ['A', 'B'],
  },
  participants: [{ key: 'alpha', displayName: 'Alpha' }, { key: 'beta', displayName: 'Beta' }],
  submissions: [
    { participantKey: 'alpha', problemIndex: 'A', verdict: 'accepted', createdAt: '2026-01-01T10:20:00Z' },
    { participantKey: 'beta', problemIndex: 'B', verdict: 'wrong_answer', createdAt: '2026-01-01T11:31:00Z' },
    { participantKey: 'beta', problemIndex: 'B', verdict: 'accepted', createdAt: '2026-01-01T11:32:00Z' },
    { participantKey: 'beta', problemIndex: 'A', verdict: 'accepted', createdAt: '2026-01-01T11:35:00Z' },
  ],
});

test('stepping reveals cells and updates ranks without changing the initial standings', () => {
  const initial = structuredClone(payload.initialStandings);
  assert.deepEqual(resolverStandings(payload, 0), initial);
  const first = applyResolverStep(payload.initialStandings, payload.revealEvents[0]);
  assert.equal(first[1].cells.A.status, 'solved');
  assert.equal(first[1].cells.B.frozenAttempts, 2);
  const second = resolverStandings(payload, 2);
  assert.deepEqual(second.map((row) => row.key), ['beta', 'alpha']);
  assert.equal(second[0].rank, 1);
  assert.equal(second[0].cells.B.frozenAttempts, 0);
  assert.deepEqual(second, payload.finalStandings);
  assert.deepEqual(resolverStandings(payload, 100), payload.finalStandings);
  assert.deepEqual(payload.initialStandings, initial);
});

test('an unknown participant leaves the standings unchanged', () => {
  assert.equal(applyResolverStep(payload.initialStandings, { participantKey: 'missing' }), payload.initialStandings);
});

let server;
let Resolver;
before(async () => {
  server = await createServer({
    configFile: false,
    plugins: [react()],
    server: { middlewareMode: true, hmr: false, watch: null },
    optimizeDeps: { noDiscovery: true, include: [] },
    appType: 'custom',
    logLevel: 'silent',
  });
  ({ default: Resolver } = await server.ssrLoadModule('/src/components/ContestResolver.jsx'));
});
after(async () => { await server?.close(); });

test('the initial view displays frozen cells and playback controls', () => {
  const html = renderToStaticMarkup(createElement(Resolver, { payload }));
  assert.match(html, /ICPC Resolver/);
  assert.match(html, /Next Step/);
  assert.match(html, /Auto-Play/);
  assert.match(html, /Skip to Final/);
  assert.match(html, /contest-resolver__cell--frozen/);
  assert.match(html, /\? \(2\)/);
  assert.doesNotMatch(html, /Final podium/);
});

test('missing cell defaults to untried empty cell and is never exposed as revealed', () => {
  const sparsePayload = {
    contest: { id: 'sparse', title: 'Sparse Round' },
    initialStandings: [
      {
        key: 'alpha',
        displayName: 'Alpha',
        rank: 1,
        solved: 0,
        penalty: 0,
        cells: {
          '0': { status: 'untried', attempts: 0 },
          B: { status: 'untried', attempts: 0 },
        },
      },
      {
        key: 'beta',
        displayName: 'Beta',
        rank: 2,
        solved: 0,
        penalty: 0,
        cells: { '0': { status: 'untried', attempts: 0 } },
      },
    ],
    revealEvents: [
      {
        participantKey: 'alpha',
        problemIndex: 0,
        newSolved: 1,
        newPenalty: 15,
        newRank: 1,
        cell: { status: 'solved', attempts: 1, time: 15 },
      },
    ],
    finalStandings: [],
  };

  const html = renderToStaticMarkup(createElement(Resolver, { payload: sparsePayload }));
  // 4 cells total: both rows' '0', alpha's B, beta's missing B -> all empty, zero ac/wa/frozen/revealed
  const emptyCells = html.match(/contest-resolver__cell--empty">[^<]*</g) ?? [];
  assert.equal(emptyCells.length, 4);
  assert.ok(emptyCells.every((c) => c.endsWith('—<')));
  assert.doesNotMatch(html, /contest-resolver__cell--(?:ac|wa|frozen)/);
  assert.doesNotMatch(html, /contest-resolver__revealed/);
});

test('isRevealedCell matches numeric 0 and string "0" safely without matching wrong code or row', () => {
  assert.equal(isRevealedCell({ participantKey: 'alpha', problemIndex: 0 }, 'alpha', '0'), true);
  assert.equal(isRevealedCell({ participantKey: 'alpha', problemIndex: '0' }, 'alpha', '0'), true);
  assert.equal(isRevealedCell({ participantKey: 'alpha', problemIndex: 0 }, 'alpha', 0), true);
  assert.equal(isRevealedCell({ participantKey: 'alpha', problemIndex: 'A' }, 'alpha', 'A'), true);
  assert.equal(isRevealedCell({ participantKey: 'alpha', problemIndex: 0 }, 'alpha', 'A'), false);
  assert.equal(isRevealedCell({ participantKey: 'alpha', problemIndex: 'A' }, 'alpha', '0'), false);
  assert.equal(isRevealedCell({ participantKey: 'alpha', problemIndex: '0' }, 'beta', '0'), false);
  assert.equal(isRevealedCell(undefined, 'alpha', '0'), false);
  assert.equal(isRevealedCell(null, 'alpha', 'A'), false);
  assert.equal(isRevealedCell({ participantKey: 'alpha', problemIndex: 0 }, 'alpha', undefined), false);
});
