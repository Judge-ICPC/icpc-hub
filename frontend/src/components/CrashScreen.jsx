import { useT } from '../i18n/index.js';

/**
 * شاشة بديلة بدل الصفحة البيضا: بتظهر لما الرندر نفسه يقع، وبتقول للمستخدم
 * إن اللي حصل مش غلطته، وبتديله رقم حالة يتبعت بيه لو راسل الفريق.
 *
 * مفيش أي روابط راوتر هنا بقصد: لو الـRouter نفسه هو اللي وقع، أي Link جواه
 * هيقع تاني. الرجوع للرئيسية برابط عادي بيعمل تحميل كامل من جديد.
 */
export default function CrashScreen({ reference, onReload }) {
  const t = useT();
  return (
    <div className="crash" role="alert" dir="auto">
      <div className="crash__card">
        <p className="crash__badge">{t('خطأ غير متوقع')}</p>
        <h1 className="crash__title">{t('الصفحة وقعت قبل ما تكمّل التحميل')}</h1>
        <p className="crash__text">
          {t('حصل خطأ في المتصفح مش من حاجة عملتها انت. الكود اللي كتبته محفوظ، وكل اللي محتاج تعمله إنك تعيد تحميل الصفحة.')}
        </p>
        {reference && (
          <p className="crash__ref">
            <span className="crash__ref-label">{t('رقم الحالة')}</span>
            <code className="num" dir="ltr">{reference}</code>
          </p>
        )}
        <div className="crash__actions">
          <button type="button" className="btn btn--primary btn--sm" onClick={onReload}>
            {t('إعادة تحميل الصفحة')}
          </button>
          <a className="btn btn--secondary btn--sm" href="/">
            {t('الصفحة الرئيسية')}
          </a>
        </div>
      </div>
    </div>
  );
}
