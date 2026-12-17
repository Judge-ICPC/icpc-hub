import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { IconMenu, IconSearch } from './Icons';
import { OPEN_PALETTE_EVENT } from './CommandPalette';
import MobileNav from './MobileNav';
import { useT } from '../i18n/index.js';
import LanguageSwitch from './LanguageSwitch';
import AccentSwitch from './AccentSwitch';
import ThemeSwitch from './ThemeSwitch';
import Brand from './Brand';
import ContestTicker from './ContestTicker';

/**
 * الشريط العلوي: مسار الصفحة والعنوان ومفاتيح اللغة والثيم،
 * مع زر قائمة الموبايل لفتح روابط التنقّل (السايدبار مخفي تحت 900px).
 */
export default function Topbar({ title, crumb }) {
  const t = useT();
  const [navOpen, setNavOpen] = useState(false);
  const menuRef = useRef(null);

  return (
    <>
      <header className="topbar">
        <div>
          <div className="topbar__crumbs">
            <Link to="/" className="topbar__home" aria-label={t('الصفحة الرئيسية')}>
              <Brand variant="lockup" className="topbar__brand" />
            </Link>
            <span className="topbar__sep">/</span>
            <span className="topbar__crumb" style={{ color: 'var(--muted)' }}>
              {crumb ? t(crumb) : t(title)}
            </span>
          </div>
          <div className="topbar__title">{t(title)}</div>
        </div>

        <div className="topbar__actions">
          <ContestTicker />
          <button
            className="topbar__search"
            type="button"
            aria-label={t('بحث')}
            onClick={() => window.dispatchEvent(new Event(OPEN_PALETTE_EVENT))}
          >
            <IconSearch width={15} height={15} />
            <span className="topbar__search-text">{t('بحث…')}</span>
            <kbd className="kbd">Ctrl K</kbd>
          </button>
          <button
            ref={menuRef}
            className="topbar__menu btn btn--ghost btn--sm"
            type="button"
            aria-label={t('فتح قائمة التنقل')}
            aria-expanded={navOpen}
            aria-controls="mobile-nav"
            aria-haspopup="dialog"
            onClick={() => setNavOpen(true)}
          >
            <IconMenu width={18} height={18} />
          </button>
          <div className="topbar__switches">
            <AccentSwitch />
            <ThemeSwitch />
            <LanguageSwitch />
          </div>
        </div>
      </header>

      <MobileNav open={navOpen} onClose={() => setNavOpen(false)} triggerRef={menuRef} />
    </>
  );
}
