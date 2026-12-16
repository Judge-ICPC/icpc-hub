import { useCallback, useEffect, useRef, useState } from 'react';
import Brand from './Brand';
import { useT } from '../i18n/index.js';
import '../styles/intro.css';

const STORAGE_KEY = 'icpc.intro.seen.v1';
const WORDS = [
  { key: 'اقرأ', index: '01' },
  { key: 'حل', index: '02' },
  { key: 'زامن', index: '03' },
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
 * افتتاحية قصيرة للاندنج — مرة واحدة لكل جلسة.
 *
 * بترسم فوق كانفس الهيرو نفسه (مفيش كانفس تانية)، وحركاتها CSS على
 * الـ compositor (transform/opacity بس) بدل JS، فالـ long tasks مش
 * بتقطّعها. الـ API بيكمل تحميل في الخلفية زي ما هو.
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
      prefersReducedMotion() ? 160 : 520,
    );
  }, [onActiveChange]);

  useEffect(() => {
    if (!visible || leaving) return undefined;
    const timer = window.setTimeout(close, prefersReducedMotion() ? 900 : 3000);
    return () => window.clearTimeout(timer);
  }, [visible, leaving, close]);

  useEffect(() => {
    if (!visible) return undefined;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    skipRef.current?.focus({ preventScroll: true });

    const onKeyDown = (event) => {
      if (event.key === 'Escape') close();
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
        <span className="intro__boot" dir="ltr">ICPC://BOOT</span>
      </header>

      <div className="intro__stage">
        <div className="intro__words" dir="ltr">
          {WORDS.map((word, index) => (
            <div className="intro__word" key={word.key} style={{ '--i': index }}>
              <span className="intro__word-index">{word.index}</span>
              <span>{t(word.key)}</span>
            </div>
          ))}
        </div>

        <div className="intro__rule" aria-hidden="true" />

        <p className="intro__tagline">{t('تسليم واحد. تقدم الفريق كله.')}</p>
      </div>

      <footer className="intro__bottom">
        <span dir="ltr">JUDGECRAFT / 2026</span>
        <button ref={skipRef} type="button" className="intro__skip" onClick={close}>
          {t('تخطّي المقدمة')}
          <span aria-hidden="true">↵</span>
        </button>
      </footer>
    </div>
  );
}
