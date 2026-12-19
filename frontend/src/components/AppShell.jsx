import { useEffect, useState } from 'react';
import Sidebar from './Sidebar';
import Topbar from './Topbar';
import OfflineBanner from './OfflineBanner';
import PublicShell from './PublicShell';
import { currentUser, subscribeSession } from '../lib/session.js';
import { useT } from '../i18n/index.js';

/**
 * غلاف الـ Workspace الداخلي للمستخدم المسجّل (Sidebar + Topbar).
 * للزائر غير المسجّل: بيعرض المحتوى داخل PublicShell النظيف بدون Sidebar أو زرار دخول أسفل الشريط.
 */
export default function AppShell({ title, crumb, children }) {
  const t = useT();
  const [user, setUser] = useState(() => currentUser());

  useEffect(() => subscribeSession(() => setUser(currentUser())), []);

  if (!user) {
    return <PublicShell wide>{children}</PublicShell>;
  }

  return (
    <div className="shell">
      {/* أول حاجة في التاب أوردر: كيبورد المستخدم بيوصل للمحتوى من غير ما
          يعدّي على السايدبار والتاب بار كلهم. */}
      <a className="skip-link" href="#main-content">
        {t('تخطي للمحتوى')}
      </a>
      <Sidebar />
      <div className="main">
        {/* فوق كل حاجة: لو النت قطع، المستخدم يعرف على طول إيه اللي شغال. */}
        <OfflineBanner />
        <div className="topbar-sticky">
          <Topbar title={title} crumb={crumb} />
        </div>
        <main className="page" id="main-content" tabIndex={-1}>
          {children}
        </main>
      </div>
    </div>
  );
}
