import { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { useT } from '../i18n/index.js';
import { routeTitleKey } from '../lib/routeTitles.js';

/**
 * إعلان اسم الصفحة لقارئ الشاشة لما المسار يتغيّر.
 *
 * المنصة تطبيق صفحة واحدة: التنقّل بيغيّر المحتوى من غير ما الصفحة تتحمّل من
 * جديد، فقارئ الشاشة ما بيعرفش إن حاجة اتغيّرت — المستخدم بيضغط لينك ومفيش أي
 * إعلان، فيفضل فاكر إنه لسه في الصفحة القديمة (عنوان التاب بيتغيّر، لكن
 * العنوان ده مش بيتقرا تلقائيًا أثناء التنقّل).
 *
 * الحل المعتاد: منطقة aria-live مخفية بتتحدّث باسم الصفحة الجديدة. أول رسم
 * مش بنعلن فيه حاجة لأن المتصفح نفسه بيعلن الصفحة اللي اتفتحت.
 */
export default function RouteAnnouncer() {
  const { pathname } = useLocation();
  const t = useT();
  const firstRender = useRef(true);
  const [message, setMessage] = useState('');

  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    const key = routeTitleKey(pathname);
    setMessage(key ? t(key) : '');
  }, [pathname, t]);

  return (
    <div className="sr-only" role="status" aria-live="polite" aria-atomic="true" data-route-announcer>
      {message}
    </div>
  );
}
