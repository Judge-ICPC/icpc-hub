import { Fragment, useCallback, useEffect, useRef, useState } from 'react';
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
import {
  ISLAND_MIN_WIDTH,
  focusTargetKeyForSwitch,
  nextNavScrolled,
  shouldCompactNav,
  shouldUseIslandNav,
} from '../lib/navScroll.js';
import { currentUser, subscribeSession } from '../lib/session.js';
import { workspaceHomeFor } from '../lib/safeNext.js';
import { useT } from '../i18n/index.js';
import '../styles/public-shell.css';

export const PUBLIC_NAV_LINKS = [
  { to: '/problems', label: 'بنك المسائل', island: true },
  { to: '/contest', label: 'المسابقات', island: true },
  { to: '/tools', label: 'الأدوات', island: false },
  { to: '/leaderboard', label: 'الترتيب العام', island: true },
  { to: '/developers', label: 'المطورون', island: true },
];

const ISLAND_NAV_LINKS = PUBLIC_NAV_LINKS.filter((link) => link.island);

function isWideDesktopViewport() {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  return window.matchMedia(`(min-width: ${ISLAND_MIN_WIDTH}px)`).matches;
}

/**
 * شريط التنقّل الزجاجي العائم المشترك بين الصفحة الرئيسية والصفحات العامة.
 * على الديسكتوب (>=1180px): طبقتان بتبدّل بـ opacity/transform فقط (CLS = 0)
 * مع inert/aria-hidden على الطبقة المخفية وتأجيل التبديل وقت الفوكس.
 */
export function PublicNavbar({ isLanding = false, inert = false, progressSlot = null }) {
  const t = useT();
  const { pathname } = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [isDesktopWide, setIsDesktopWide] = useState(isWideDesktopViewport);
  const [focusInExpanded, setFocusInExpanded] = useState(false);
  const [user, setUser] = useState(() => currentUser());
  const menuButtonRef = useRef(null);
  const menuPanelRef = useRef(null);
  const expandedRef = useRef(null);
  const islandRef = useRef(null);
  const lastFocusedKeyRef = useRef(null);
  const prevIslandRef = useRef(false);

  const handleOpenSearch = useCallback(() => {
    window.dispatchEvent(new Event(OPEN_PALETTE_EVENT));
  }, []);

  useEffect(() => subscribeSession(() => setUser(currentUser())), []);

  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return undefined;
    const mq = window.matchMedia(`(min-width: ${ISLAND_MIN_WIDTH}px)`);
    const sync = () => setIsDesktopWide(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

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
  const useIsland = shouldUseIslandNav({ scrolled, menuOpen, isDesktopWide, focusInExpanded });
  const isCompactMobile = !isDesktopWide && shouldCompactNav({ scrolled, menuOpen });
  const searchLabel = `${t('بحث')} (Ctrl+K)`;

  // لو الفوكس كان جوه الطبقة اللي اتخفت، انقله فورًا لنفس العنصر المقابل في الطبقة الجديدة.
  useEffect(() => {
    if (prevIslandRef.current === useIsland) return;
    prevIslandRef.current = useIsland;
    const outgoing = useIsland ? expandedRef.current : islandRef.current;
    const incoming = useIsland ? islandRef.current : expandedRef.current;
    const active = document.activeElement;
    if (!outgoing || !incoming || !active || !outgoing.contains(active)) return;

    const key = active.getAttribute?.('data-nav-key') || lastFocusedKeyRef.current;
    const candidates = [...incoming.querySelectorAll('[data-nav-key]')];
    const availableKeys = candidates.map((el) => el.getAttribute('data-nav-key'));
    const targetKey = focusTargetKeyForSwitch(key, availableKeys);
    const target = candidates.find((el) => el.getAttribute('data-nav-key') === targetKey) || candidates[0];
    target?.focus?.({ preventScroll: true });
  }, [useIsland]);

  const trackFocusKey = useCallback((e) => {
    const key = e.target?.closest?.('[data-nav-key]')?.getAttribute('data-nav-key');
    if (key) lastFocusedKeyRef.current = key;
  }, []);

  const handleExpandedFocus = useCallback(
    (e) => {
      trackFocusKey(e);
      setFocusInExpanded(true);
    },
    [trackFocusKey],
  );

  const handleExpandedBlur = useCallback((e) => {
    if (e.currentTarget.contains(e.relatedTarget)) return;
    setFocusInExpanded(false);
  }, []);

  return (
    <div
      className="ps-nav-wrap"
      data-scrolled={isCompactMobile ? 'true' : undefined}
      data-island={useIsland ? 'true' : undefined}
      inert={inert}
    >
      <div className="ps-nav-stage">
        <header
          ref={expandedRef}
          className="ps-nav ps-nav--expanded"
          inert={useIsland || undefined}
          aria-hidden={useIsland ? 'true' : undefined}
          onFocus={handleExpandedFocus}
          onBlur={handleExpandedBlur}
        >
          <div className="ps-nav__inner">
            <Link to="/" className="ps-nav__brand" aria-label="ICPC Hub" data-nav-key="brand">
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
                      data-nav-key={`link:${link.to}`}
                      className={active ? 'ps-nav__link--active' : undefined}
                    >
                      {t(link.label)}
                    </Link>
                  );
                })}
                <a href={sponsorsHref} className="ps-nav__hack" data-nav-key="sponsors">
                  <span className="ps-nav__hack-dot" aria-hidden="true" />
                  JudgeCraft 2026
                </a>
              </nav>
            )}

            <div className="ps-nav__actions">
              <ContestTicker navKey="ticker" />
              <button
                type="button"
                className="ps-nav__search"
                data-nav-key="search"
                aria-label={searchLabel}
                title={searchLabel}
                onClick={handleOpenSearch}
              >
                <IconSearch width={15} height={15} />
              </button>
              <ThemeSwitch iconOnly />
              <LanguageSwitch />
              {/* زرار الدخول/اللوحة مرة واحدة بس: في الهيدر أو في الدرج، مش الاتنين. */}
              {!menuOpen &&
                (user ? (
                  <Link to={dashboardTo} className="ps-nav__user" data-nav-key="account">
                    <UserAvatar
                      src={user.avatar_url}
                      name={user.name || user.handle || t('مستخدم')}
                      size={24}
                    />
                    <span>{t('لوحة التحكم')}</span>
                  </Link>
                ) : (
                  <>
                    <Link to="/login" className="ps-nav__signin" data-nav-key="signin">{t('دخول')}</Link>
                    <Link to="/login?mode=register&role=student" className="ps-nav__cta" data-nav-key="cta">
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

          {progressSlot && !useIsland && (
            <div className="ps-nav__progress" aria-hidden="true">
              {progressSlot}
            </div>
          )}
        </header>

        {/* الطبقة التانية: الجزيرة المتمركزة المضغوطة (ديسكتوب >=1180px فقط بعد السكرول) */}
        <header
          ref={islandRef}
          className="ps-nav ps-nav--island"
          inert={!useIsland || undefined}
          aria-hidden={!useIsland ? 'true' : undefined}
          onFocus={trackFocusKey}
        >
          <div className="ps-island__inner">
            <Link to="/" className="ps-nav__brand" aria-label="ICPC Hub" data-nav-key="brand">
              <Brand variant="lockup" />
            </Link>

            <nav className="ps-island__links" aria-label={t('روابط سريعة')}>
              {ISLAND_NAV_LINKS.map((link, idx) => {
                const active = !isLanding && isNavActive(link.to, pathname);
                return (
                  <Fragment key={link.to}>
                    {idx > 0 && <span className="ps-island__sep" aria-hidden="true" />}
                    <Link
                      to={link.to}
                      data-nav-key={`link:${link.to}`}
                      className={active ? 'ps-nav__link--active' : undefined}
                    >
                      {t(link.label)}
                    </Link>
                  </Fragment>
                );
              })}
            </nav>

            <div className="ps-island__actions">
              <ContestTicker compact navKey="ticker" />
              <button
                type="button"
                className="ps-nav__search"
                data-nav-key="search"
                aria-label={searchLabel}
                title={searchLabel}
                onClick={handleOpenSearch}
              >
                <IconSearch width={15} height={15} />
              </button>
              <LanguageSwitch />
              {user ? (
                <Link to={dashboardTo} className="ps-nav__user" data-nav-key="account">
                  <UserAvatar
                    src={user.avatar_url}
                    name={user.name || user.handle || t('مستخدم')}
                    size={22}
                  />
                  <span>{t('لوحة التحكم')}</span>
                </Link>
              ) : (
                <Link to="/login?mode=register&role=student" className="ps-nav__cta" data-nav-key="cta">
                  {t('ابدأ دلوقتي')}
                </Link>
              )}
            </div>
          </div>

          {progressSlot && useIsland && (
            <div className="ps-nav__progress ps-nav__progress--island" aria-hidden="true">
              {progressSlot}
            </div>
          )}
        </header>
      </div>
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
