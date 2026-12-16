import { Fragment, useCallback, useEffect, useRef, useState } from 'react';
import Brand from './Brand';
import { useT } from '../i18n/index.js';
import '../styles/intro.css';

const STORAGE_KEY = 'icpc.intro.seen.v1';
const TEST_CELLS = Array.from({ length: 12 }, (_, i) => i);
const PIPELINE_STEPS = [
  { index: '01', key: 'تدرّب' },
  { index: '02', key: 'نافس' },
  { index: '03', key: 'حلّل الجولة' },
];

/** هل لسه المقدمة لازم تتعرض في الجلسة دي؟ */
export function shouldPlayIntro() {
  try {
    return window.sessionStorage.getItem(STORAGE_KEY) !== '1';
  } catch {
    return true;
  }
}

function prefersReducedMotion() {
  return (
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

/**
 * افتتاحية ICPC الخاطفة (Judge Verdict Pulse — 1.82 ثانية، مرة واحدة لكل جلسة):
 * • ترسم فوق كانفس الهيرو المشترك بدون كانفس إضافية، وبحركات CSS على الـ GPU فقط.
 * • تحاكي لحظة تصحيح حقيقية (12/12 اختبار ← ACCEPTED · 12 ms + بالونة أول حل).
 * • تحترم اتجاه اللغة بالكامل (LTR للإنجليزي وRTL للعربي) وتقفل الفوكس داخل الديالوج.
 */
export default function IntroSequence({ onActiveChange }) {
  const t = useT();
  const [visible, setVisible] = useState(shouldPlayIntro);
  const [leaving, setLeaving] = useState(false);
  const skipRef = useRef(null);
  const leavingRef = useRef(false);
  const exitTimerRef = useRef(0);

  const close = useCallback(() => {
    if (leavingRef.current) return;
    leavingRef.current = true;
    try {
      window.sessionStorage.setItem(STORAGE_KEY, '1');
    } catch {
      /* التخزين المقفول مش لازم يمنع الدخول */
    }
    setLeaving(true);
    onActiveChange?.(false);
    exitTimerRef.current = window.setTimeout(
      () => setVisible(false),
      prefersReducedMotion() ? 140 : 380,
    );
  }, [onActiveChange]);

  useEffect(() => {
    if (!visible || leaving) return undefined;
    const timer = window.setTimeout(close, prefersReducedMotion() ? 780 : 1820);
    return () => window.clearTimeout(timer);
  }, [visible, leaving, close]);

  useEffect(() => {
    if (!visible) return undefined;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    skipRef.current?.focus({ preventScroll: true });

    const onKeyDown = (event) => {
      if (event.key === 'Escape' || event.key === 'Enter') {
        event.preventDefault();
        close();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [visible, close]);

  useEffect(() => () => window.clearTimeout(exitTimerRef.current), []);

  if (!visible) return null;

  return (
    <div
      className={`intro${leaving ? ' intro--leaving' : ''}`}
      role="dialog"
      aria-modal="true"
      aria-label={t('مقدمة ICPC Hub')}
    >
      <div className="intro__frame" aria-hidden="true" />

      <header className="intro__top">
        <div className="intro__brand">
          <Brand variant="lockup" />
        </div>
        <span className="intro__pill" dir="ltr">
          <span className="intro__pill-dot" aria-hidden="true" />
          JUDGE // C++20 · -O2
        </span>
      </header>

      <div className="intro__stage">
        <div className="intro__console-wrap">
          <span className="intro__halo" aria-hidden="true" />
          <span className="intro__pulse-ring" aria-hidden="true" />

          <div className="intro__console">
            <div className="intro__console-head" dir="ltr">
              <div className="intro__console-meta">
                <span className="intro__prob-tag">PROBLEM A</span>
                <span className="intro__file">dijkstra_fast.cpp</span>
              </div>
              <span className="intro__runtime num">12 ms · 4.1 MB</span>
            </div>

            <div className="intro__code" dir="ltr" aria-hidden="true">
              <span className="intro__ln">42</span>
              <code>
                <span className="intro__kw">if</span> (dist[v] &gt; d + w) pq.
                <span className="intro__fn">emplace</span>(dist[v] = d + w, v);
              </code>
            </div>

            <div className="intro__matrix-row" dir="ltr" aria-hidden="true">
              <div className="intro__matrix">
                {TEST_CELLS.map((idx) => (
                  <span
                    key={idx}
                    className="intro__tc"
                    style={{ '--tc': idx }}
                  />
                ))}
              </div>
              <span className="intro__tc-count num">12 / 12</span>
            </div>

            <div className="intro__verdict-bar">
              <div className="intro__status-slot">
                <div className="intro__status intro__status--running" aria-hidden="true">
                  <span className="intro__spinner" />
                  <span>{t('جاري تصحيح الاختبارات 12/12…')}</span>
                </div>

                <div className="intro__status intro__status--ac">
                  <span className="intro__ac-badge" dir="ltr">
                    <svg
                      viewBox="0 0 16 16"
                      width="13"
                      height="13"
                      fill="none"
                      aria-hidden="true"
                    >
                      <path
                        d="M3.2 8.4 6.5 11.6 12.8 4.8"
                        stroke="currentColor"
                        strokeWidth="2.1"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                    ACCEPTED
                  </span>
                  <span className="intro__ac-note">{t('أول حل في القاعة · +0 جزاء')}</span>
                </div>
              </div>

              <svg
                className="intro__balloon"
                viewBox="0 0 28 42"
                width="22"
                height="33"
                aria-hidden="true"
              >
                <path
                  d="M14 2C7.4 2 3 8.1 3 15.6 3 24 8.6 31.2 14 31.2S25 24 25 15.6C25 8.1 20.6 2 14 2Z"
                  fill="var(--accent)"
                />
                <ellipse
                  cx="9.5"
                  cy="10.2"
                  rx="2.7"
                  ry="5"
                  fill="rgba(255,255,255,0.48)"
                  transform="rotate(22 9.5 10.2)"
                />
                <path d="m11.8 30.6 2.2 3.4 2.2-3.4" fill="var(--accent)" />
                <path
                  d="M14 34c-3 3.8 3.6 4.5.8 7.5"
                  fill="none"
                  stroke="currentColor"
                  strokeOpacity="0.45"
                  strokeWidth="1.15"
                  strokeLinecap="round"
                />
              </svg>
            </div>
          </div>
        </div>

        <ol className="intro__steps">
          {PIPELINE_STEPS.map((step, index) => (
            <Fragment key={step.key}>
              <li className="intro__step" style={{ '--s': index }}>
                <span className="intro__step-idx" dir="ltr">{step.index}</span>
                <span className="intro__step-label">{t(step.key)}</span>
              </li>
              {index < PIPELINE_STEPS.length - 1 && (
                <li className="intro__step-sep" aria-hidden="true">→</li>
              )}
            </Fragment>
          ))}
        </ol>

        <p className="intro__tagline">
          {t('من أول Accepted لحد تحليل جولة الفريق على Codeforces.')}
        </p>
      </div>

      <footer className="intro__bottom">
        <span className="intro__credit" dir="ltr">JUDGECRAFT 2026 · BATU ICPC</span>
        <button ref={skipRef} type="button" className="intro__skip" onClick={close}>
          <span>{t('تخطّي المقدمة')}</span>
          <kbd className="intro__kbd" dir="ltr">Esc</kbd>
        </button>
      </footer>
    </div>
  );
}
