import { Fragment } from 'react';
import { Link } from 'react-router-dom';
import { safeHref } from '../lib/safeHref.js';

export const SCENARIOS = [
  { key: 'zero_wa_penalty', label: 'بدون جزاء المحاولات' },
  { key: 'no_tilt_reallocation', label: 'تخطي التعثر مبكرًا' },
  { key: 'clean_execution', label: 'السيناريو المجمّع' },
];

const SPOT_LABELS = {
  early_wa: 'أخطاء في الاختبارات المبكرة',
  late_wa: 'أخطاء في الاختبارات المتأخرة',
  tle_hotspot: 'تجاوز الحد الزمني',
  mle_hotspot: 'تجاوز حد الذاكرة',
  high_retry_tag: 'تكرار المحاولات',
};

const SPOT_DESCRIPTIONS = {
  early_wa: '{percent}% من أخطاء {tag} حدثت بعد اجتياز ٥ اختبارات أو أقل.',
  late_wa: '{percent}% من أخطاء {tag} حدثت بعد اجتياز أكثر من ٥ اختبارات.',
  tle_hotspot: '{percent}% من محاولات {tag} الفاشلة تجاوزت الوقت.',
  mle_hotspot: '{percent}% من محاولات {tag} الفاشلة تجاوزت الذاكرة.',
  high_retry_tag: '{percent}% من محاولات {tag} الفاشلة كانت لمسائل بها ٣ محاولات فاشلة على الأقل.',
};

function ProblemLink({ url, children, className = '' }) {
  return url
    ? <a className={className} href={safeHref(url)} target="_blank" rel="noreferrer">{children}</a>
    : <span>{children}</span>;
}

export function CfLabConnectionState({ linked, t }) {
  return (
    <section className="card cf-lab__empty">
      <h2>{t(linked ? 'زامن حساب Codeforces أولًا' : 'اربط حساب Codeforces أولًا')}</h2>
      <p>{t('تظهر التحليلات بعد ربط الحساب ومزامنة التسليمات من ملفك الشخصي.')}</p>
      <Link className="btn btn--primary" to="/profile">{t('افتح ملفك الشخصي')}</Link>
    </section>
  );
}

function Metric({ label, value }) {
  return <div className="cf-lab__metric"><span>{label}</span><strong className="num">{value}</strong></div>;
}

export function DnaPanel({ dna, t }) {
  return (
    <section className="card cf-lab__section">
      <h2>{t('بصمة أخطاء Codeforces')}</h2>
      <div className="cf-lab__metrics">
        <Metric label={t('التسليمات المتزامنة')} value={dna.totalSubmissions} />
        <Metric label={t('المسائل المحلولة')} value={dna.solvedCount} />
        <Metric label={t('أخطاء الاختبارات المبكرة')} value={dna.earlyWaRate + '%'} />
        <Metric label={t('أخطاء الاختبارات المتأخرة')} value={dna.lateWaRate + '%'} />
      </div>
      <h3>{t('أهم أنماط التعثر')}</h3>
      {dna.blindSpots.length ? (
        <div className="cf-lab__cards">
          {dna.blindSpots.map((spot) => (
            <article className="cf-lab__mini" key={spot.id}>
              <div className="cf-lab__row">
                <strong>{t(SPOT_LABELS[spot.category] || spot.category)}</strong>
                <span className="badge badge--muted">
                  {t(spot.metricPercent >= 75 ? 'شدة مرتفعة' : 'شدة متوسطة')} · <span className="num">{spot.metricPercent}%</span>
                </span>
              </div>
              <p dir="auto">{spot.tag} · {t('عدد الحالات')}: {spot.sampleCount}</p>
              <p dir="auto">{SPOT_DESCRIPTIONS[spot.category]
                ? t(SPOT_DESCRIPTIONS[spot.category], { percent: spot.metricPercent, tag: spot.tag })
                : spot.summary}</p>
              <div className="cf-lab__row">
                {spot.exampleProblems.map((p) => (
                  <ProblemLink key={p.contestId + ':' + p.problemIndex} url={p.url}>
                    {p.contestId}{p.problemIndex} · {p.problemName}
                  </ProblemLink>
                ))}
              </div>
            </article>
          ))}
        </div>
      ) : <p className="card__hint">{t('لا توجد عينات كافية لتحديد أنماط واضحة بعد.')}</p>}
      <h3>{t('وقت التصحيح حسب الموضوع')}</h3>
      {dna.tagStats.length ? (
        <div className="cf-lab__table-wrap">
          <table className="cf-lab__table">
            <thead><tr>
              <th>{t('موضوع المسألة')}</th><th>{t('المحاولات الفاشلة')}</th>
              <th>{t('قبل الحل في المتوسط')}</th><th>{t('دقائق التصحيح')}</th>
              <th>TLE / MLE</th>
            </tr></thead>
            <tbody>
              {dna.tagStats.map((tag) => (
                <tr key={tag.tag}>
                  <th scope="row" dir="auto">{tag.tag}</th><td>{tag.failedCount}</td>
                  <td>{tag.avgFailedAttemptsBeforeAc ?? '—'}</td>
                  <td>{tag.avgDebugMinutes ?? '—'}</td>
                  <td>{tag.tleCount} / {tag.mleCount}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : <p className="card__hint">{t('لا توجد بيانات للموضوعات بعد.')}</p>}
    </section>
  );
}

export function GraveyardPanel({ graveyard, t }) {
  return (
    <section className="card cf-lab__section">
      <h2>{t('قائمة إعادة حل المسائل')}</h2>
      <p className="card__hint">{t('مسائل حاولت حلها مرتين على الأقل ولم تعد إليها منذ أسبوع.')}</p>
      {graveyard.items.length ? (
        <div className="cf-lab__list">
          {graveyard.items.map((p) => (
            <article className="cf-lab__item" key={p.contestId + ':' + p.problemIndex}>
              <div>
                <strong dir="auto">{p.contestId}{p.problemIndex} · {p.problemName}</strong>
                <p>{t('تقييم المسألة')}: {p.problemRating ?? '—'} · {t('المحاولات')}: {p.attemptCount} · {p.lastVerdict}</p>
                <p>{t('أيام منذ آخر محاولة')}: {p.daysAbandoned}</p>
              </div>
              <div className="cf-lab__readiness">
                <span>{t('الاستعداد')}: <b className="num">{p.readinessScore}/100</b></span>
                <progress max="100" value={p.readinessScore} aria-label={t('الاستعداد')} />
                <ProblemLink className="btn btn--secondary btn--sm" url={p.url}>{t('حاول الآن')}</ProblemLink>
              </div>
            </article>
          ))}
        </div>
      ) : <p className="card__hint">{t('لا توجد مسائل مؤهلة في القائمة الآن.')}</p>}
    </section>
  );
}

export function AutopsyPanel({ report, scenario, onScenario, t }) {
  const selected = report?.whatIf?.[scenario];
  return (
    <>
      {report && (
        <>
          <div className="cf-lab__metrics">
            <Metric label={t('المسائل المحلولة')} value={report.summary.actualSolved} />
            <Metric label={t('جزاء ICPC الفعلي')} value={report.summary.actualPenalty} />
            <Metric label={t('التسليمات')} value={report.summary.totalSubmissions} />
          </div>
          <h3>{t('الخط الزمني للتسليمات')}</h3>
          <ol className="cf-lab__timeline">
            {report.timeline.map((event, i) => {
              const tilted = report.tiltEpisodes.some((e) => e.problemIndex === event.problemIndex &&
                event.minuteOffset >= e.startMinute && event.minuteOffset <= e.endMinute);
              const previous = report.timeline[i - 1];
              const gap = previous && report.deadAirGaps.find((g) =>
                g.startMinute === previous.minuteOffset && g.endMinute === event.minuteOffset &&
                g.beforeProblem === previous.problemIndex && g.afterProblem === event.problemIndex);
              return (
                <Fragment key={i}>
                  {gap && <li className="cf-lab__gap-marker">{t('فترات التوقف')} · {gap.durationMinutes}m</li>}
                  <li className={tilted ? 'cf-lab__tilt' : ''}>
                    <span className="num">+{event.minuteOffset}m</span>
                    <ProblemLink url={event.url}>{event.problemIndex} · {event.problemName}</ProblemLink>
                    <span>{event.verdict}</span>
                    {tilted && <span className="badge badge--muted">{t('تعثر متكرر')}</span>}
                  </li>
                </Fragment>
              );
            })}
          </ol>
          <h3>{t('محاكي ماذا لو')}</h3>
          <div className="cf-lab__scenarios" role="group" aria-label={t('محاكي ماذا لو')}>
            {SCENARIOS.map((s) => (
              <button type="button" key={s.key} aria-pressed={scenario === s.key}
                className={'cf-lab__scenario' + (scenario === s.key ? ' cf-lab__scenario--active' : '')}
                onClick={() => onScenario(s.key)}>
                <strong>{t(s.label)}</strong>
                <span className="num">−{report.whatIf[s.key]?.penaltySaved ?? 0}</span>
              </button>
            ))}
          </div>
          {selected && (
            <div className="cf-lab__metrics" aria-live="polite">
              <Metric label={t('الجزاء بعد المحاكاة')} value={selected.simulatedPenalty} />
              <Metric label={t('الجزاء الموفر')} value={selected.penaltySaved} />
              {selected.minutesRecovered != null && <Metric label={t('الدقائق المستعادة')} value={selected.minutesRecovered} />}
            </div>
          )}
          <p className="card__hint">{t('تقدير الوقت يعتمد على الفترة بين التسليمات، مع الاحتفاظ بأول ٢٠ دقيقة للمسألة.')}</p>
        </>
      )}
    </>
  );
}
