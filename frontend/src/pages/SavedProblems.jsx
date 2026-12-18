import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import AppShell from '../components/AppShell';
import { IconStar, IconClose } from '../components/Icons';
import { difficultyAr } from '../lib/uiMaps.js';
import { langProps } from '../lib/langTag.js';
import { readSaved, savedListSummary, writeSaved } from '../lib/savedProblems.js';
import { useT } from '../i18n/index.js';

/**
 * قائمة المسائل المحفوظة كصفحة.
 *
 * الفلتر في البنك بيوري المحفوظ بس وسط البنك كله، ولو الـAPI واقع أو الطالب
 * مش عايز يتصفح ٦٠٠ مسألة عشان يوصل لقائمته، محتاج صفحة تخصها. الصفحة دي
 * بتقرا من التخزين المحلي بس — مفيش طلب شبكة، وبتشتغل أوفلاين.
 */
export default function SavedProblems() {
  const t = useT();
  const storage = typeof window === 'undefined' ? null : window.localStorage;
  const [saved, setSaved] = useState(() => readSaved(storage));
  const summary = useMemo(() => savedListSummary(saved), [saved]);

  function remove(key) {
    const next = saved.filter((item) => item.key !== key);
    writeSaved(storage, next);
    setSaved(next);
  }

  function clearAll() {
    if (!window.confirm(t('هتشيل كل المسائل من قائمتك؟ ده مش بيمسح تسليماتك.'))) return;
    writeSaved(storage, []);
    setSaved([]);
  }

  return (
    <AppShell title={t('المحفوظة')} crumb={t('المحفوظة')}>
      <div className="page-head">
        <div className="page-head__text">
          <h1 className="page-title">{t('المحفوظة')}</h1>
          <p className="page-sub">
            {summary.count > 0
              ? t('{n} مسألة في {m} موضوع — محفوظة على الجهاز ده.', { n: summary.count, m: summary.topics })
              : t('مسائل بتحفظها بنجمة من البنك أو من صفحة المسألة عشان ترجع لها بعدين.')}
          </p>
        </div>
        <div className="page-head__actions">
          <Link to="/problems" className="btn btn--secondary btn--sm">
            {t('بنك المسائل')}
          </Link>
          {summary.count > 0 && (
            <>
              <Link to="/practice?source=saved" className="btn btn--primary btn--sm">
                {t('ابدأ جولة على المحفوظة')}
              </Link>
              <button type="button" className="btn btn--ghost btn--sm" onClick={clearAll}>
                {t('امسح القائمة')}
              </button>
            </>
          )}
        </div>
      </div>

      {summary.count === 0 ? (
        <div className="card empty">
          <p style={{ margin: '0 0 14px', lineHeight: 1.9 }}>
            {t('لسه مفيش مسائل محفوظة. دوس النجمة على أي مسألة في البنك وارجع لها من هنا.')}
          </p>
          <Link to="/problems" className="btn btn--primary btn--sm">
            {t('روح للبنك')}
          </Link>
        </div>
      ) : (
        <ul className="saved-list">
          {saved.map((item) => (
            <li className="saved-row" key={item.key}>
              <span className="saved-row__star" aria-hidden="true">
                <IconStar width={14} height={14} />
              </span>
              <span className="saved-row__main">
                {item.slug ? (
                  <Link to={`/problem/${item.slug}`} className="saved-row__title" dir="auto" {...langProps(item.title)}>
                    {item.title || item.slug}
                  </Link>
                ) : (
                  <span className="saved-row__title">{item.title || item.key}</span>
                )}
                <span className="saved-row__meta">
                  {item.difficulty ? t(difficultyAr[item.difficulty] ?? item.difficulty) : '—'}
                  {item.topic ? ` · ${item.topic}` : ''}
                </span>
              </span>
              <button
                type="button"
                className="btn btn--ghost btn--sm"
                onClick={() => remove(item.key)}
                aria-label={t('شيل {title} من المحفوظة', { title: item.title || item.key })}
              >
                <IconClose width={14} height={14} />
                {t('شيل')}
              </button>
            </li>
          ))}
        </ul>
      )}

      <p className="muted" style={{ fontSize: 12.5, marginTop: 14 }}>
        {t('القائمة محفوظة على الجهاز ده بس — مش على حسابك، فمش هتلاقيها من جهاز تاني.')}
      </p>
    </AppShell>
  );
}
