import { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import Brand from './Brand';
import ContestTicker from './ContestTicker';
import UserAvatar from './UserAvatar';
import ThemeSwitch from './ThemeSwitch';
import LanguageSwitch from './LanguageSwitch';
import OfflineBanner from './OfflineBanner';
import { OPEN_PALETTE_EVENT } from './CommandPalette';
import { IconClose, IconMenu, IconSearch } from './Icons';
import { isNavActive } from '../lib/nav.js';
import { nextNavScrolled, shouldCompactNav } from '../lib/navScroll.js';
import { currentUser, subscribeSession } from '../lib/session.js';
import { workspaceHomeFor } from '../lib/safeNext.js';
import { useT } from '../i18n/index.js';
import '../styles/public-shell.css';

export const PUBLIC_NAV_LINKS = [
  { to: '/problems', label: 'بنك المسائل' },
  { to: '/contest', label: 'المسابقات' },
  { to: '/tools', label: 'الأدوات' },
  { to: '/leaderboard', label: 'الترتيب العام' },
  { to: '/developers', label: 'المطورون' },
];

/**
 * شريط التنقّل الزجاجي العائم المشترك بين الصفحة الرئيسية والصفحات العامة.
 * يظهر للزائر أزرار الدخول والبدء، وللمسجّل صورته ورابط مباشر للوحة العمل.
 */
export function PublicNavbar({ isLanding = false, inert = false, progressSlot = null }) {
  const t = useT();
  const { pathname } = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [user, setUser] = useState(() => currentUser());
  const menuButtonRef = useRef(null);
  const menuPanelRef = useRef(null);

  useEffect(() => subscribeSession(() => setUser(currentUser())), []);

  useEffect(() => {
    let raf = 0;
    const sync = () => {
      raf = 0;
      setScrolled((prev) => nextNavScrolled(prev, window.scrollY));
    };
    const schedule = () => {
      if (!raf) raf = window.requestAnimationFrame(sync);
    };

    sync();
    window.addEventListener('scroll', schedule, { passive: true });
    return () => {
      window.removeEventListener('scroll', schedule);
      if (raf) window.cancelAnimationFrame(raf);
    };
  }, [pathname]);

  useEffect(() => {
    if (!menuOpen) return undefined;
    menuPanelRef.current?.querySelector('a')?.focus();

    const onKey = (e) => {
      if (e.key === 'Escape') {
        setMenuOpen(false);
        menuButtonRef.current?.focus();
      }
    };
    const onPointerDown = (e) => {
      if (menuPanelRef.current?.contains(e.target) || menuButtonRef.current?.contains(e.target)) return;
      setMenuOpen(false);
    };
    const desktop = window.matchMedia('(min-width: 960px)');
    const onBreakpoint = (e) => {
      if (e.matches) setMenuOpen(false);
    };

    window.addEventListener('keydown', onKey);
    document.addEventListener('pointerdown', onPointerDown);
    desktop.addEventListener('change', onBreakpoint);
    return () => {
      window.removeEventListener('keydown', onKey);
      document.removeEventListener('pointerdown', onPointerDown);
      desktop.removeEventListener('change', onBreakpoint);
    };
  }, [menuOpen]);

  const sponsorsHref = isLanding ? '#sponsors' : '/#sponsors';
  const dashboardTo = user ? workspaceHomeFor(user.role) : '/login';
  const isCompact = shouldCompactNav({ scrolled, menuOpen });
  const searchLabel = `${t('بحث')} (Ctrl+K)`;

  return (
    <div className="ps-nav-wrap" data-scrolled={isCompact ? 'true' : undefined} inert={inert}>
      <header className="ps-nav">
        <div className="ps-nav__inner">
          <Link to="/" className="ps-nav__brand" aria-label="ICPC Hub">
            <Brand variant="lockup" />
          </Link>

          {/* روابط الديسكتوب بتتفكّ من الـ DOM لما درج الموبايل يفتح (نفس الروابط، من غير تكرار). */}
          {!menuOpen && (
            <nav className="ps-nav__links" aria-label={t('روابط الصفحة')}>
              {PUBLIC_NAV_LINKS.map((link) => {
                const active = !isLanding && isNavActive(link.to, pathname);
                return (
                  <Link
                    key={link.to}
                    to={link.to}
                    className={active ? 'ps-nav__link--active' : undefined}
                  >
                    {t(link.label)}
                  </Link>
                );
              })}
              <a href={sponsorsHref} className="ps-nav__hack">
                <span className="ps-nav__hack-dot" aria-hidden="true" />
                JudgeCraft 2026
              </a>
            </nav>
          )}

          <div className="ps-nav__actions">
            <ContestTicker />
            <button
              type="button"
              className="ps-nav__search"
              aria-label={searchLabel}
              title={searchLabel}
              onClick={() => window.dispatchEvent(new Event(OPEN_PALETTE_EVENT))}
            >
              <IconSearch width={15} height={15} />
            </button>
            <ThemeSwitch iconOnly />
            <LanguageSwitch />
            {/* زرار الدخول/اللوحة مرة واحدة بس: في الهيدر أو في الدرج، مش الاتنين. */}
            {!menuOpen &&
              (user ? (
                <Link to={dashboardTo} className="ps-nav__user">
                  <UserAvatar
                    src={user.avatar_url}
                    name={user.name || user.handle || t('مستخدم')}
                    size={24}
                  />
                  <span>{t('لوحة التحكم')}</span>
                </Link>
              ) : (
                <>
                  <Link to="/login" className="ps-nav__signin">{t('دخول')}</Link>
                  <Link to="/login?mode=register&role=student" className="ps-nav__cta">
                    {t('ابدأ دلوقتي')}
                  </Link>
                </>
              ))}
            <button
              type="button"
              className="btn btn--ghost btn--sm ps-nav__menu"
              ref={menuButtonRef}
              aria-expanded={menuOpen}
              aria-controls="ps-mobile-menu"
              aria-label={t('القائمة')}
              onClick={() => setMenuOpen((v) => !v)}
            >
              {menuOpen ? <IconClose width={17} height={17} /> : <IconMenu width={17} height={17} />}
            </button>
          </div>
        </div>

        {menuOpen && (
        <nav
          id="ps-mobile-menu"
          ref={menuPanelRef}
          className="ps-nav__panel"
          aria-label={t('روابط الصفحة')}
        >
          <div className="ps-nav__panel-inner">
            {PUBLIC_NAV_LINKS.map((link) => {
              const active = !isLanding && isNavActive(link.to, pathname);
              return (
                <Link
                  key={link.to}
                  to={link.to}
                  className={active ? 'ps-nav__link--active' : undefined}
                  onClick={() => setMenuOpen(false)}
                >
                  {t(link.label)}
                </Link>
              );
            })}
            <a href={sponsorsHref} className="ps-nav__hack" onClick={() => setMenuOpen(false)}>
              <span className="ps-nav__hack-dot" aria-hidden="true" />
              JudgeCraft 2026
            </a>
            <span className="ps-nav__panel-sep" aria-hidden="true" />
            {user ? (
              <Link to={dashboardTo} onClick={() => setMenuOpen(false)}>
                {t('لوحة التحكم')}
              </Link>
            ) : (
              <>
                <Link to="/login" onClick={() => setMenuOpen(false)}>{t('دخول')}</Link>
                <Link to="/login?mode=register&role=student" onClick={() => setMenuOpen(false)}>
                  {t('ابدأ دلوقتي')}
                </Link>
              </>
            )}
          </div>
        </nav>
        )}

        {progressSlot && (
          <div className="ps-nav__progress" aria-hidden="true">
            {progressSlot}
          </div>
        )}
      </header>
    </div>
  );
}

export function PublicFooter({ inert = false }) {
  const t = useT();
  const [user, setUser] = useState(() => currentUser());
  useEffect(() => subscribeSession(() => setUser(currentUser())), []);
  const dashboardTo = user ? workspaceHomeFor(user.role) : '/login';
  return (
    <footer className="ps-footer" inert={inert}>
      <div className="ps-container">
        <div className="ps-footer__top">
          <div className="ps-footer__brand">
            <Brand variant="lockup" />
            <p>{t('منصة تدريب ومسابقات ICPC — من أول مسألة لحد لوحة النتائج.')}</p>
          </div>

          <nav className="ps-footer__col" aria-label={t('المنصة')}>
            <h3>{t('المنصة')}</h3>
            <Link to="/problems">{t('بنك المسائل')}</Link>
            <Link to="/contest">{t('المسابقات')}</Link>
            <Link to="/tools">{t('الأدوات')}</Link>
            <Link to="/cf-postmortem">{t('تحليل Codeforces')}</Link>
            <Link to="/leaderboard">{t('الترتيب العام')}</Link>
            <Link to="/developers">{t('المطورون')}</Link>
          </nav>

          <nav className="ps-footer__col" aria-label={t('الحساب')}>
            <h3>{t('الحساب')}</h3>
            {user ? (
              <>
                <Link to={dashboardTo}>{t('لوحة التحكم')}</Link>
                <Link to="/coach">{t('لوحة المدرب')}</Link>
              </>
            ) : (
              <>
                <Link to="/login">{t('تسجيل الدخول')}</Link>
                <Link to="/login?mode=register&role=student">{t('سجل كطالب')}</Link>
                <Link to="/login?mode=register&role=coach">{t('سجل كمدرب')}</Link>
                <Link to="/coach">{t('لوحة المدرب')}</Link>
              </>
            )}
          </nav>

          <nav className="ps-footer__col" aria-label={t('قانوني')}>
            <h3>{t('قانوني')}</h3>
            <Link to="/terms">{t('الشروط')}</Link>
            <Link to="/privacy">{t('الخصوصية')}</Link>
            <Link to="/security">{t('الأمان')}</Link>
          </nav>
        </div>

        <div className="ps-footer__meta">
          <span>{t('ICPC Hub · مشروع تقديم هاكاثون Judge Hackathon 2026 · مجتمع BATU ICPC')}</span>
        </div>
      </div>
    </footer>
  );
}

/**
 * غلاف الصفحات العامة والمستقلة (بدون Sidebar الداشبورد).
 */
export default function PublicShell({ children, wide = false, className = '' }) {
  const t = useT();
  return (
    <div className={`ps-shell ${className}`.trim()}>
      <a className="skip-link" href="#main-content">
        {t('تخطي للمحتوى')}
      </a>
      <OfflineBanner />
      <PublicNavbar />
      <main id="main-content" tabIndex={-1} className={`ps-main${wide ? ' ps-main--wide' : ''}`}>
        {children}
      </main>
      <PublicFooter />
    </div>
  );
}
