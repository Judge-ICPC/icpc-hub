import { Link } from 'react-router-dom';
import DifficultyBadge from './DifficultyBadge';
import { IconCheck } from './Icons';
import { useLanguage, useT } from '../i18n/index.js';
import { solveRateView, solveRateBarClass } from '../lib/solveRate.js';
import { langProps } from '../lib/langTag.js';
import { topicLabel } from '../lib/topicLabels.js';

export default function ProblemCard({ problem }) {
  const t = useT();
  const lang = useLanguage();
  const title = lang === 'en' && problem.title_en ? problem.title_en : problem.title;
  // نسبة الحل: null معناها «لسه محدش جرّبها» — بتتعرض رمادي محايد مش أحمر ٠٪.
  const rateView = solveRateView(problem.solveRate);
  const fillClass = solveRateBarClass(problem.solveRate);

  return (
    <Link to={`/problem/${problem.slug || problem.id}`} className="problem-card">
      <div className="problem-card__top">
        <span className="problem-card__code num" dir="ltr">
          {Number.isFinite(problem.points) ? `${problem.points} pts` : problem.code}
        </span>
        <DifficultyBadge level={problem.difficulty} />
        {problem.sealed && (
          <span className="problem-card__sealed" title={t('مقفولة لحد بداية المسابقة')}>
            {t('مقفولة')}
          </span>
        )}
        {problem.solved && (
          <span className="problem-card__solved">
            <IconCheck width={13} height={13} />
            {t('اتحلت')}
          </span>
        )}
        {/* جرّبها ومسك فيها: غير «اتحلت» وغير «لسه» — عشان يعرف يرجّع لها. */}
        {problem.attempted && (
          <span className="problem-card__attempted" title={t('جرّبتها ولسه محلهاش')}>
            {t('حاولت')}
          </span>
        )}
      </div>

      {/* lang من النص نفسه: عنوان المسألة ممكن يفضل عربي في واجهة إنجليزي
          (مسألة لسه من غير عنوان إنجليزي)، وقارئ الشاشة محتاج يعرف. */}
      <div className="problem-card__title" dir="auto" {...langProps(title)}>{title}</div>

      <div className="problem-card__tags">
        {problem.tags.map((tag) => (
          <span key={tag} className="tag" {...langProps(topicLabel(tag, lang))}>
            {topicLabel(tag, lang)}
          </span>
        ))}
      </div>

      <div className="problem-card__foot">
        <div className="problem-card__foot-row">
          <span>{t('نسبة الحل')}</span>
          <span className="problem-card__rate">
            {rateView.known ? `${rateView.percent}%` : t(rateView.labelKey)}
          </span>
        </div>
        <div className="bar">
          <div className={fillClass} style={{ width: `${rateView.barWidth}%` }} />
        </div>
        <div className="problem-card__foot-row">
          <span>{t(problem.source)}</span>
          <span className="num">{t('{n} محاولة', { n: problem.attempts.toLocaleString('en-US') })}</span>
        </div>
      </div>
    </Link>
  );
}
