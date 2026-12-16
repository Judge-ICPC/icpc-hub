import test from 'node:test';
import assert from 'node:assert/strict';

import {
  PREVIEW_TAB_IDS,
  PREVIEW_TOUR_MS,
  nextPreviewTab,
  tourProgress,
} from './previewTour.js';

test('nextPreviewTab بيلف على التبويبات بالترتيب ويرجع للأول', () => {
  assert.deepEqual(PREVIEW_TAB_IDS, ['bank', 'ide', 'contest']);
  assert.equal(nextPreviewTab('bank'), 'ide');
  assert.equal(nextPreviewTab('ide'), 'contest');
  assert.equal(nextPreviewTab('contest'), 'bank');
});

test('التبويب المجهول يبدأ من أول تبويب', () => {
  assert.equal(nextPreviewTab('unknown'), 'bank');
  assert.equal(nextPreviewTab(undefined), 'bank');
});

test('tourProgress محصور بين 0 و1 وبيتعامل مع القيم الغلط', () => {
  assert.equal(tourProgress(-50), 0);
  assert.equal(tourProgress(0), 0);
  assert.equal(tourProgress('abc'), 0);
  assert.equal(tourProgress(PREVIEW_TOUR_MS / 2), 0.5);
  assert.equal(tourProgress(PREVIEW_TOUR_MS), 1);
  assert.equal(tourProgress(PREVIEW_TOUR_MS * 3), 1);
});

test('مدة الجولة كافية لقراءة التبويب ومش طويلة زيادة', () => {
  assert.ok(PREVIEW_TOUR_MS >= 4000 && PREVIEW_TOUR_MS <= 8000);
});
