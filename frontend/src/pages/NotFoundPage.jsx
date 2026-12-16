import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import PublicShell from '../components/PublicShell';
import NotFound from '../components/NotFound';
import { baseTitle, useT } from '../i18n/index.js';
import { pageTitle } from '../lib/routeTitles.js';

const QUICK_LINKS = [
  { to: '/problems', label: 'بنك المسائل' },
  { to: '/contest', label: 'المحاكاة الحية' },
  { to: '/leaderboard', label: 'الترتيب العام' },
];

/**
 * 404 حقيقية بدل تحويل صامت للصفحة الرئيسية.
 *
 * التحويل الصامت كان بيخلّي الرابط الغلط أو القديم يبان كأنه شغال: المستخدم
 * بيوصل للاندنج ويفتكر إن ده اللي طلبه. هنا بيعرف إن الرابط مش موجود، وبياخد
 * طريق واضح للبنك أو المسابقات أو الترتيب.
 */
export default function NotFoundPage() {
  const t = useT();

  // المسار مش معروف فالـDocumentTitle بيسيب عنوان المنصة؛ الصفحة دي بتقول
  // اسمها بنفسها عشان التاب ما يبقاش «ICPC Hub» وخلاص.
  useEffect(() => {
    document.title = pageTitle('الصفحة مش موجودة', t) ?? baseTitle();
  }, [t]);

  return (
    <PublicShell>
      <NotFound
        titleTag="h1"
        message="الرابط اللي فتحته مش موجود — يمكن اتغيّر أو فيه غلطة في الكتابة."
        backTo="/"
        backLabel="الصفحة الرئيسية"
      />
      <nav className="nf-links" aria-label={t('روابط سريعة')}>
        {QUICK_LINKS.map((link) => (
          <Link key={link.to} to={link.to} className="btn btn--secondary btn--sm">
            {t(link.label)}
          </Link>
        ))}
      </nav>
    </PublicShell>
  );
}
