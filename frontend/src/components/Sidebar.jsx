import { Fragment, useEffect, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { motion, useReducedMotion } from 'motion/react';
import Brand from './Brand';
import UserAvatar from './UserAvatar';
import { IconUser, IconLogout } from './Icons';
import { groupNavLinks, isNavActive, navLinksFor } from '../lib/nav.js';
import { useCoachPending } from '../lib/coachPending.js';
import { NAV_ICONS } from './navIcons.js';
import { currentUser as sessionUser, subscribeSession, clearSession } from '../lib/session.js';
import { roleLabel } from '../lib/roles.js';
import { logout } from '../lib/endpoints.js';
import { useT } from '../i18n/index.js';


export default function Sidebar() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const t = useT();
  const reduceMotion = useReducedMotion();
  const [, setSessionTick] = useState(0);

  useEffect(() => subscribeSession(() => setSessionTick((n) => n + 1)), []);

  // الاسم من الجلسة الحقيقية؛ ولو مفيش جلسة (وضع ديمو) من البيانات التجريبية
  const session = sessionUser();
  const user = session
    ? {
        name: session.name || session.handle || t('مستخدم'),
        role: t(roleLabel(session.role)),
        team: '',
      }
    : { name: t('مستخدم'), role: '', team: '' };

  // نفس روابط قائمة الموبايل — مصدرها lib/nav.js، وروابط الأدمن بتزيد للأدمن بس
  const coachPending = useCoachPending(Boolean(session?.role));
  const groups = groupNavLinks(
    navLinksFor(session?.role, { coachPending }).map((link) => ({
      ...link,
      icon: NAV_ICONS[link.icon],
    })),
  );

  const signOut = async () => {
    await logout();
    clearSession();
    navigate('/login');
  };

  return (
    <aside className="sidebar">
      <div className="sidebar__brand">
        <div>
          <Link to="/" className="sidebar__home" aria-label={t('الصفحة الرئيسية')}>
            <Brand variant="lockup" />
          </Link>
          <span className="sidebar__brand-sub">{t('منصة تدريب ومسابقات')}</span>
        </div>
      </div>

      {groups.map(({ group, items }) => (
        <Fragment key={group}>
          <div className="sidebar__section">{t(group)}</div>
          {items.map(({ to, label, icon: Icon, badge, live }) => {
            const active = isNavActive(to, pathname);
            return (
              <NavLink
                key={to}
                to={to}
                className={`nav-item ${active ? 'nav-item--active' : ''}`}
              >
                {active &&
                  (reduceMotion ? (
                    <span className="nav-item__rail" aria-hidden="true" />
                  ) : (
                    <motion.span
                      layoutId="sidebar-active-rail"
                      className="nav-item__rail"
                      aria-hidden="true"
                      initial={{ scaleY: 0.4, opacity: 0 }}
                      animate={{ scaleY: 1, opacity: 1 }}
                      transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                    />
                  ))}
                <span className="nav-item__icon">
                  <Icon />
                </span>
                <span>{t(label)}</span>
                {badge && <span className="nav-item__badge num">{badge}</span>}
                {live && (
                  <span className="nav-item__badge" style={{ color: 'var(--accent)' }}>
                    <span className="dot dot--live" />
                  </span>
                )}
              </NavLink>
            );
          })}
        </Fragment>
      ))}

      <div className="sidebar__foot">
        {session && (
          <div className="user-chip">
            <UserAvatar src={session.avatar_url} name={user.name} />
            <div style={{ minWidth: 0 }}>
              <div className="user-chip__name">{user.name}</div>
              <div className="user-chip__role">
                {user.role}
                {user.team ? ` · ${user.team}` : ''}
              </div>
            </div>
          </div>
        )}
        {session ? (
          <button
            type="button"
            className="nav-item"
            onClick={signOut}
            style={{
              marginTop: 6,
              fontSize: 12.5,
              color: 'var(--muted-2)',
              background: 'none',
              border: 0,
              width: '100%',
              cursor: 'pointer',
              textAlign: 'start',
            }}
          >
            <span className="nav-item__icon">
              <IconLogout />
            </span>
            <span>{t('تسجيل الخروج')}</span>
          </button>
        ) : (
          <NavLink
            to="/login"
            className="nav-item"
            style={{ marginTop: 6, fontSize: 12.5, color: 'var(--muted-2)' }}
          >
            <span className="nav-item__icon">
              <IconUser />
            </span>
            <span>{t('تسجيل الدخول')}</span>
          </NavLink>
        )}
      </div>
    </aside>
  );
}
