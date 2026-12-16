import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { baseTitle, useT } from '../i18n/index.js';
import { pageTitle, routeTitleKey } from '../lib/routeTitles.js';

/**
 * عنوان تاب المتصفح بيتبع الصفحة المفتوحة واللغة.
 *
 * الـi18n بيحط عنوان المنصة وقت تغيير اللغة، والكومبوننت ده بيحط اسم الصفحة
 * فوقه؛ ولو المسار مش معروف بيرجّع عنوان المنصة الأساسي زي ما هو.
 */
export default function DocumentTitle() {
  const { pathname } = useLocation();
  const t = useT();

  useEffect(() => {
    if (typeof document === 'undefined') return;
    document.title = pageTitle(routeTitleKey(pathname), t) ?? baseTitle();
  }, [pathname, t]);

  return null;
}
