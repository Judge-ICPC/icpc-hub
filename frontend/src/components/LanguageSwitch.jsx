import { useId } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { useLanguage, setLanguage } from '../i18n/index.js';

const OPTS = [
  { code: 'en', label: 'EN', short: 'EN', aria: 'Switch to English', lang: 'en' },
  { code: 'ar', label: 'عربي', short: 'ع', aria: 'التبديل إلى العربية', lang: 'ar' },
];

/**
 * مبدّل لغة مقطّع بمؤشر نابض منزلق (EN | عربي) مع View Transition ناعم عند الضغط.
 * بيحفظ الاختيار في localStorage (والإنجليزي هو الافتراضي لأي زيارة جديدة).
 */
export default function LanguageSwitch({ className = '' }) {
  const lang = useLanguage();
  const reduceMotion = useReducedMotion();
  const thumbId = useId();

  return (
    <div
      role="group"
      aria-label={lang === 'ar' ? 'تبديل اللغة' : 'Switch language'}
      dir="ltr"
      className={`lang-switch ${className}`.trim()}
    >
      {OPTS.map((opt) => {
        const active = lang === opt.code;
        return (
          <button
            key={opt.code}
            type="button"
            className={`lang-switch__opt${active ? ' lang-switch__opt--active' : ''}`}
            onClick={() => {
              if (!active) setLanguage(opt.code, { animate: true });
            }}
            aria-pressed={active}
            aria-label={opt.aria}
            title={opt.aria}
            lang={opt.lang}
          >
            {active &&
              (reduceMotion ? (
                <span className="lang-switch__thumb" aria-hidden="true" />
              ) : (
                <motion.span
                  layoutId={thumbId}
                  className="lang-switch__thumb"
                  aria-hidden="true"
                  transition={{ type: 'spring', stiffness: 460, damping: 32 }}
                />
              ))}
            <span className="lang-switch__full">{opt.label}</span>
            <span className="lang-switch__short" aria-hidden="true">{opt.short}</span>
          </button>
        );
      })}
    </div>
  );
}
