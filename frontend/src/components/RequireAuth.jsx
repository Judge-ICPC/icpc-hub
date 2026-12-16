import { Navigate, useLocation } from 'react-router-dom';
import { currentUser } from '../lib/session.js';

/**
 * حارس المسارات الخاصة في الواجهة: أي زائر غير مسجّل يتوجّه إلى
 * صفحة تسجيل الدخول مع حفظ وجهته الأصلية في ?next=...
 */
export default function RequireAuth({ children }) {
  const user = currentUser();
  const { pathname, search } = useLocation();

  if (!user) {
    const target = `${pathname}${search || ''}`;
    return <Navigate to={`/login?next=${encodeURIComponent(target)}`} replace />;
  }

  return children;
}
