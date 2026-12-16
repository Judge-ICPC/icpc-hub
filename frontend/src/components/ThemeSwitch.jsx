import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { useT } from '../i18n/index.js';
import { useTheme, toggleTheme } from '../theme/index.js';

function SunIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41" />
    </svg>
  );
}

function MoonIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" aria-hidden="true">
      <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" />
    </svg>
  );
}

/**
 * زرار تبديل الوضع (فاتح / داكن) مع انتقال دائري من موقع الضغط وأيقونة متبدّلة بسلاسة.
 * بيعرض الوضع اللي هيتفعّل عند الضغط، والاختيار بيتحفظ في localStorage.
 * iconOnly للأماكن الضيقة (هيدر القائمة الجانبية).
 */
export default function ThemeSwitch({ className = '', iconOnly = false }) {
  const theme = useTheme();
  const t = useT();
  const reduceMotion = useReducedMotion();
  const next = theme === 'dark' ? 'light' : 'dark';
  const label = next === 'light' ? t('فاتح') : t('داكن');
  const aria = next === 'light' ? t('التبديل إلى الوضع الفاتح') : t('التبديل إلى الوضع الداكن');

  function handleClick(e) {
    let origin;
    if (e && (e.clientX || e.clientY)) {
      origin = { x: e.clientX, y: e.clientY };
    } else if (e?.currentTarget?.getBoundingClientRect) {
      const r = e.currentTarget.getBoundingClientRect();
      origin = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    }
    toggleTheme(origin);
  }

  return (
    <button
      type="button"
      className={`btn btn--ghost btn--sm theme-switch ${iconOnly ? 'theme-switch--icon' : ''} ${className}`.trim()}
      onClick={handleClick}
      aria-label={aria}
      title={aria}
    >
      {reduceMotion ? (
        <span className="theme-switch__icon">
          {next === 'light' ? <SunIcon /> : <MoonIcon />}
        </span>
      ) : (
        <AnimatePresence mode="wait" initial={false}>
          <motion.span
            key={next}
            className="theme-switch__icon"
            initial={{ rotate: -80, scale: 0.55, opacity: 0 }}
            animate={{ rotate: 0, scale: 1, opacity: 1 }}
            exit={{ rotate: 80, scale: 0.55, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 420, damping: 24 }}
          >
            {next === 'light' ? <SunIcon /> : <MoonIcon />}
          </motion.span>
        </AnimatePresence>
      )}
      {!iconOnly && <span>{label}</span>}
    </button>
  );
}
