import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { IconCheck } from './Icons';
import { useT } from '../i18n/index.js';
import { ACCENTS, setAccent, useAccent, useTheme } from '../theme/index.js';

/**
 * مبدّل لون الهوية الحي (Mint / Forest / Ocean / Ember) على طريقة Fernly.
 * يعيد تلوين المنصة كلها فورًا في الوضعين الفاتح والداكن ويحفظ الاختيار محليًا.
 */
export default function AccentSwitch() {
  const accent = useAccent();
  const theme = useTheme();
  const t = useT();
  const reduceMotion = useReducedMotion();
  const [open, setOpen] = useState(false);
  const btnRef = useRef(null);
  const popRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const onPointerDown = (e) => {
      if (popRef.current?.contains(e.target) || btnRef.current?.contains(e.target)) return;
      setOpen(false);
    };
    const onKey = (e) => {
      if (e.key === 'Escape') {
        setOpen(false);
        btnRef.current?.focus();
      }
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const currentPreset = ACCENTS.find((a) => a.id === accent) ?? ACCENTS[0];
  const swatchHex = theme === 'light' ? currentPreset.light : currentPreset.dark;

  return (
    <div className="accent-switch-wrap">
      <button
        ref={btnRef}
        type="button"
        className="btn btn--ghost btn--sm theme-switch theme-switch--icon accent-switch"
        aria-label={t('تغيير لون الواجهة')}
        title={t('تغيير لون الواجهة')}
        aria-expanded={open}
        aria-haspopup="menu"
        onClick={() => setOpen((v) => !v)}
      >
        <span className="accent-switch__dot" style={{ background: swatchHex }} aria-hidden="true" />
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            ref={popRef}
            className="accent-pop"
            role="radiogroup"
            aria-label={t('تغيير لون الواجهة')}
            initial={reduceMotion ? false : { opacity: 0, y: -6, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={reduceMotion ? undefined : { opacity: 0, y: -4, scale: 0.97 }}
            transition={{ type: 'spring', stiffness: 420, damping: 30 }}
          >
            {ACCENTS.map((item) => {
              const active = item.id === accent;
              const hex = theme === 'light' ? item.light : item.dark;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  className={`accent-pop__opt${active ? ' accent-pop__opt--active' : ''}`}
                  onClick={() => {
                    setAccent(item.id);
                    setOpen(false);
                    btnRef.current?.focus();
                  }}
                >
                  <span className="accent-pop__swatch" style={{ background: hex }}>
                    {active && <IconCheck width={11} height={11} />}
                  </span>
                  <span>{t(item.label)}</span>
                </button>
              );
            })}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
