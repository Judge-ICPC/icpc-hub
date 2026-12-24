import { useRef, useState } from 'react';
import { IconCheck, IconClock, IconLock } from './Icons';
import { useT } from '../i18n/index.js';

const SCENARIOS = [
  {
    id: 'overflow',
    tabLabel: 'WA #8 · فيضان 32-bit',
    phase: 'practice',
    verdictBadge: 'إجابة غلط · Test #8',
    verdictTone: 'wa',
    codeLine: 'int dist[N]; // 2e5 * 1e9 > INT_MAX',
    codeFix: false,
    runtime: '64ms · 4.1 MB',
    penalty: '+20m',
    cellLabel: 'A · −1',
    cellTone: 'tried',
    defaultTest: 8,
  },
  {
    id: 'accepted',
    tabLabel: 'AC 12/12 · أول بالون',
    phase: 'live',
    verdictBadge: 'مقبول · أول حل للقاعة',
    verdictTone: 'ac',
    codeLine: 'long long dist[N]; // 64-bit safe',
    codeFix: true,
    runtime: '38ms · 4.2 MB',
    penalty: '0m',
    cellLabel: 'A · 0:14',
    cellTone: 'first',
    defaultTest: 12,
  },
  {
    id: 'frozen',
    tabLabel: 'تجميد الساعة الأخيرة',
    phase: 'frozen',
    verdictBadge: 'اللوحة مجمّدة · ? (2)',
    verdictTone: 'frozen',
    codeLine: 'long long dist[N]; // submitted @ 04:05',
    codeFix: true,
    runtime: 'مخفي حتى Resolver',
    penalty: 'معلّق',
    cellLabel: 'A · ? (2)',
    cellTone: 'frozen',
    defaultTest: 8,
  },
];

const TEST_INPUT_NOTES = {
  1: 'Sample #1 · n = 5, m = 6',
  2: 'Sample #2 · n = 8, disconnected',
  3: 'Single edge · w = 10^4',
  4: 'Dense DAG · n = 1,200',
  5: 'Star graph · m = 50,000',
  6: 'Zero-weight cycle check',
  7: 'Chain · n = 40,000, w = 10^4',
  8: 'Edge Max · n = 200,000, Σw = 2×10^11',
  9: 'Reverse chain · 200,000 nodes',
  10: 'Multi-edge parallel bottlenecks',
  11: 'Max heap stress · m = 200,000',
  12: 'Worst-case Dijkstra · 0.038s < 1.0s',
};

function statusForTest(scenarioId, index) {
  if (scenarioId === 'accepted') return 'ac';
  if (scenarioId === 'frozen') return 'frozen';
  if (index < 8) return 'ac';
  if (index === 8) return 'wa';
  return 'skip';
}

export default function VerdictBench({ onPhaseChange }) {
  const t = useT();
  const [scenarioId, setScenarioId] = useState('overflow');
  const [selectedTest, setSelectedTest] = useState(8);
  const [hintUnlocked, setHintUnlocked] = useState(false);
  const tabRefs = useRef([]);

  const scenario = SCENARIOS.find((s) => s.id === scenarioId) ?? SCENARIOS[0];
  const basePoints = 100;
  const netPoints = scenario.id === 'accepted' ? (hintUnlocked ? 90 : basePoints) : 0;

  function selectScenario(nextId, focusIdx = null) {
    const next = SCENARIOS.find((s) => s.id === nextId) ?? SCENARIOS[0];
    setScenarioId(next.id);
    setSelectedTest(next.defaultTest);
    onPhaseChange?.(next.phase);
    if (focusIdx !== null) {
      tabRefs.current[focusIdx]?.focus();
    }
  }

  function handleTabKeyDown(e, idx) {
    const isRtl = typeof document !== 'undefined' && document.documentElement.dir === 'rtl';
    const nextKey = isRtl ? 'ArrowLeft' : 'ArrowRight';
    const prevKey = isRtl ? 'ArrowRight' : 'ArrowLeft';
    let targetIdx = null;
    if (e.key === nextKey) targetIdx = (idx + 1) % SCENARIOS.length;
    else if (e.key === prevKey) targetIdx = (idx - 1 + SCENARIOS.length) % SCENARIOS.length;
    else if (e.key === 'Home') targetIdx = 0;
    else if (e.key === 'End') targetIdx = SCENARIOS.length - 1;
    if (targetIdx !== null) {
      e.preventDefault();
      selectScenario(SCENARIOS[targetIdx].id, targetIdx);
    }
  }

  const testStatus = statusForTest(scenario.id, selectedTest);

  return (
    <aside className={`vb vb--${scenario.verdictTone}`} aria-label={t('مختبر حكم ICPC المباشر')}>
      <div className="vb__packet-head">
        <div className="vb__packet-id" dir="ltr">
          <span className="vb__packet-letter">A</span>
          <span className="vb__packet-file">dijkstra_fast.cpp</span>
        </div>
        <span className="vb__packet-limits num" dir="ltr">
          1.0s · 256 MB
        </span>
      </div>

      <div className="vb__tabs" role="tablist" aria-label={t('حالات التصحيح والتجميد')}>
        {SCENARIOS.map((item, idx) => {
          const active = item.id === scenario.id;
          return (
            <button
              key={item.id}
              ref={(el) => {
                tabRefs.current[idx] = el;
              }}
              id={`vb-tab-${item.id}`}
              type="button"
              role="tab"
              tabIndex={active ? 0 : -1}
              aria-selected={active}
              aria-controls="vb-tabpanel"
              className={`vb__tab${active ? ' vb__tab--active' : ''}`}
              onClick={() => selectScenario(item.id)}
              onKeyDown={(e) => handleTabKeyDown(e, idx)}
            >
              {t(item.tabLabel)}
            </button>
          );
        })}
      </div>

      <div
        id="vb-tabpanel"
        role="tabpanel"
        aria-labelledby={`vb-tab-${scenario.id}`}
        className="vb__body"
      >
        <div className="vb__code" dir="ltr">
          <span className="vb__code-ln num">42</span>
          <code className={scenario.codeFix ? 'vb__code-src vb__code-src--ok' : 'vb__code-src vb__code-src--bug'}>
            {scenario.codeLine}
          </code>
        </div>

        <div className="vb__tests-head">
          <span>{t('اختبارات الحكم (12 حالة)')}</span>
          <span className="vb__verdict-pill" role="status" aria-live="polite">
            {scenario.verdictTone === 'ac' ? (
              <IconCheck width={12} height={12} />
            ) : scenario.verdictTone === 'frozen' ? (
              <IconLock width={12} height={12} />
            ) : (
              <IconClock width={12} height={12} />
            )}
            {t(scenario.verdictBadge)}
          </span>
        </div>

        <div className="vb__grid" role="group" aria-label={t('نتيجة كل اختبار')}>
          {Array.from({ length: 12 }, (_, idx) => {
            const num = idx + 1;
            const st = statusForTest(scenario.id, num);
            const active = selectedTest === num;
            const glyph = st === 'ac' ? '✓' : st === 'wa' ? '✕' : st === 'frozen' ? '?' : '·';
            return (
              <button
                key={num}
                type="button"
                className={`vb__cell vb__cell--${st}${active ? ' vb__cell--selected' : ''}`}
                aria-pressed={active}
                aria-label={`Test #${num}: ${st.toUpperCase()}`}
                onClick={() => setSelectedTest(num)}
              >
                <span className="vb__cell-num num" dir="ltr">
                  #{String(num).padStart(2, '0')}
                </span>
                <span className="vb__cell-glyph" aria-hidden="true">
                  {glyph}
                </span>
              </button>
            );
          })}
        </div>

        <div className="vb__inspector" aria-live="polite">
          <span className="vb__inspector-spec num" dir="ltr">
            #{String(selectedTest).padStart(2, '0')} · {TEST_INPUT_NOTES[selectedTest]}
          </span>
          <span className="vb__inspector-msg">
            {testStatus === 'wa'
              ? t('فاض المتغير 32-bit عند المجموع 2×10¹¹ — افتح التلميح أو حوّل لـ AC.')
              : testStatus === 'frozen'
                ? t('تسليم في آخر 60 دقيقة: النتيجة مخفية على اللوحة لحد جلسة ICPC Resolver.')
                : testStatus === 'skip'
                  ? t('توقّف الجودج عند أول خطأ (#08) لتوفير وقت الطابور.')
                  : t('اجتاز فحص الحدود والزمن بنجاح.')}
          </span>
        </div>

        <div className="vb__hint-row">
          <button
            type="button"
            className={`vb__hint-btn${hintUnlocked ? ' is-open' : ''}`}
            aria-pressed={hintUnlocked}
            onClick={() => setHintUnlocked((v) => !v)}
          >
            <IconLock width={12} height={12} />
            <span>{hintUnlocked ? t('تلميح L2 مفتوح (−10%)') : t('جرّب فتح تلميح L2 (−10%)')}</span>
          </button>
          {scenario.id === 'overflow' && (
            <button
              type="button"
              className="vb__fix-btn"
              onClick={() => selectScenario('accepted')}
            >
              {t('صلّح لـ long long وسلّم ↵')}
            </button>
          )}
        </div>

        {hintUnlocked && (
          <p className="vb__hint-box">
            {t('تلميح L2: أقصى مسار ممكن يوصل لـ n × 10⁹ = 2×10¹¹؛ خزّن المسافات في long long وابدأ بـ 1e18.')}
          </p>
        )}

        <div className="vb__ledger">
          <div className="vb__ledger-item">
            <span className="vb__ledger-k">{t('خلية اللوحة')}</span>
            <span className={`vb__board-cell vb__board-cell--${scenario.cellTone} num`} dir="ltr">
              {scenario.verdictTone === 'ac' && (
                <span className="vb__balloon-dot" aria-hidden="true" />
              )}
              {scenario.cellLabel}
            </span>
          </div>
          <div className="vb__ledger-item">
            <span className="vb__ledger-k">{t('الجزاء الزمني')}</span>
            <strong className="vb__ledger-v num" dir="auto">
              {scenario.id === 'frozen' ? t(scenario.penalty) : scenario.penalty}
            </strong>
          </div>
          <div className="vb__ledger-item">
            <span className="vb__ledger-k">{t('صافي النقاط')}</span>
            <strong className="vb__ledger-v num" dir="ltr">
              {scenario.id === 'accepted' ? `+${netPoints} pts` : scenario.id === 'frozen' ? '? pts' : '0 pts'}
            </strong>
          </div>
        </div>
      </div>
    </aside>
  );
}
