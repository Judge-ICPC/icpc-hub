import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import AppShell from '../components/AppShell';
import { IconClock, IconCheck } from '../components/Icons';
import { mySubmissions, listAllProblems, recheckSubmission } from '../lib/endpoints.js';
import { useResource } from '../lib/hooks.js';
import { csvFileName, submissionsToCsv } from '../lib/submissionsCsv.js';
import {
  contestParamFromSearch,
  emptyHistoryHint,
  historyState,
  pendingCount,
  recheckCandidates,
  problemParamFromSearch,
  refreshDelayMs,
  searchSubmissions,
  submissionBucket,
  HISTORY_PAGE,
} from '../lib/submissionHistory.js';
import { verdictKey, whenLabel } from '../lib/adapters.js';
import { getSession } from '../lib/session.js';
import { useT } from '../i18n/index.js';
import '../styles/submissions.css';
import './SubmissionReview.css';

/**
 * سجل التسليمات — كل تسليمات المستخدم بالحالة واللغة والزمن والنقاط.
 *
 * البيانات من /api/submissions/mine، وأسماء المسائل من بنك المسائل، عشان
 * السطر يقول اسم المسألة مش معرّفها.
 */

const LANGUAGE_LABELS = { cpp: 'C++17', python: 'Python 3', java: 'Java 17' };
// «مرفوض» = حكم فعلي بفشل. اللي لسه بيتصحح أو التصحيح ماكانش متاح
// مالوش علاقة بالفشل، فله فلتر لوحده.
const FILTERS = ['all', 'accepted', 'failed', 'unjudged'];
const VERDICT_AR = {
  accepted: 'مقبول',
  wrong_answer: 'جواب غلط',
  time_limit: 'تجاوز الوقت',
  memory_limit: 'تجاوز الذاكرة',
  runtime_error: 'خطأ وقت التشغيل',
  compilation_error: 'خطأ ترجمة',
  pending: 'بيتصحح',
  internal_error: 'التصحيح مش متاح',
};

/**
 * السجل محتاج جلسة: من غير تسجيل دخول مفيش داعي نبعت طلب أصلاً، و401 معناها
 * "مش مسجّل" مش "السيرفر واقع" — فبنرجّع قايمة فاضية بدل شاشة خطأ.
 */
async function loadHistory({ signedIn, problemId = null, contestId = null }) {
  if (!signedIn) return { mine: [], problems: [] };
  try {
    const [mine, list] = await Promise.all([
      mySubmissions(HISTORY_PAGE, 0, problemId, contestId),
      listAllProblems().catch(() => ({ items: [] })),
    ]);
    return { mine: mine?.items ?? [], total: mine?.total ?? null, problems: list?.items ?? [] };
  } catch (err) {
    if (err?.status === 401) return { mine: [], problems: [] };
    throw err;
  }
}

export default function Submissions() {
  const t = useT();
  const user = getSession()?.user ?? null;
  const signedIn = Boolean(user);
  // ?problem=<uuid> — الطالب جه من صفحة المسألة عايز يشوف محاولاته عليها بس.
  const [searchParams] = useSearchParams();
  const problemId = problemParamFromSearch(searchParams.toString());
  // ?contest=<uuid> — تسليماتي في مسابقة واحدة (من صفحة المسابقة بعد ما تخلص).
  const contestId = contestParamFromSearch(searchParams.toString());
  // تسليم لسه بيتصحح؟ بنسأل السيرفر كل شوية لحد ما النتيجة تبان، لأن الطالب
  // اللي ساب صفحة المسألة مش هيشوف النتيجة غير لما الصفحة دي تتحدث.
  const [refreshTick, setRefreshTick] = useState(0);
  const { data, loading, error } = useResource(() => loadHistory({ signedIn, problemId, contestId }), {
    deps: [signedIn, problemId, contestId, refreshTick],
  });
  const waiting = pendingCount(data?.mine ?? []);
  // التسليم اللي عدّى ميزانية وقت الطلب بيفضل pending من غير حد ياخده، فبنطلب
  // من السيرفر ياخده تاني — مرة واحدة لكل تسليم في الزيارة دي (السيرفر نفسه
  // بيرفض لو لسه بيتصحح، والمعدل محدود لكل مستخدم).
  const recheckAsked = useRef(new Set());
  useEffect(() => {
    const ids = recheckCandidates(data?.mine ?? [], { asked: recheckAsked.current }).slice(0, 2);
    for (const id of ids) {
      recheckAsked.current.add(id);
      recheckSubmission(id).catch(() => {
        /* السيرفر بيرفض لو لسه بيتصحح أو لو المعدل عدّى — البولينج هيكمّل */
      });
    }
  }, [data]);
  useEffect(() => {
    const delay = refreshDelayMs({ pending: waiting, ticks: refreshTick });
    if (delay === null) return undefined;
    const id = setTimeout(() => setRefreshTick((n) => n + 1), delay);
    return () => clearTimeout(id);
  }, [waiting, refreshTick]);
  const [filter, setFilter] = useState('all');
  // بحث نصّي في اللي محمّل من السجل (عنوان المسألة أو الحكم) — السجل بيطول
  // بسرعة والفلترة بالتواب لوحدها مش كفاية.
  const [query, setQuery] = useState('');
  // السجل بيجي ١٠٠ في المرة؛ الزرار بيجيب اللي أقدم منهم.
  const [older, setOlder] = useState([]);
  const [moreBusy, setMoreBusy] = useState(false);
  const [moreError, setMoreError] = useState(false);

  const rows = useMemo(() => {
    const byId = new Map((data?.problems ?? []).map((p) => [p.id, p]));
    return [...(data?.mine ?? []), ...older]
      .map((s) => {
        const problem = byId.get(s.problem_id);
        return {
          id: s.id,
          accepted: s.verdict === 'accepted',
          bucket: submissionBucket(s.verdict),
          verdict: VERDICT_AR[s.verdict] ?? verdictKey(s.verdict),
          rawVerdict: s.verdict,
          verdictCode: s.verdict ?? null,
          title: problem?.title ?? t('مسألة'),
          slug: problem?.slug ?? null,
          difficulty: problem?.difficulty ?? null,
          lang: LANGUAGE_LABELS[s.language] ?? s.language ?? '—',
          runtime: Number.isFinite(s.runtime_ms) ? `${(s.runtime_ms / 1000).toFixed(2)}s` : '—',
          points: s.points ?? 0,
          when: whenLabel(s.created_at),
          iso: s.created_at ?? '',
        };
      })
      .filter((r) => (filter === 'all' ? true : r.bucket === filter));
  }, [data, older, filter, t]);

  const visibleRows = useMemo(() => searchSubmissions(rows, query), [rows, query]);

  // تصدير اللي على الشاشة (بعد الفلترة والبحث) — نفس اللي الطالب شايفه.
  // اسم الملف بيقول العدد، والسطر تحت الزرار بيكمّل الصورة لو فيه أقدم مش محمّل.
  function downloadCsv() {
    if (!visibleRows.length) return;
    // BOM عشان Excel يفتح العربي صح بدل ما يطلع رموز.
    const blob = new Blob(['\ufeff' + submissionsToCsv(visibleRows)], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = csvFileName({ count: visibleRows.length, total: data?.total });
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  const all = [...(data?.mine ?? []), ...older];
  const accepted = all.filter((s) => s.verdict === 'accepted').length;
  const history = historyState({ shown: all.length, accepted, total: data?.total ?? null });

  async function loadOlder() {
    if (moreBusy) return;
    setMoreBusy(true);
    setMoreError(false);
    try {
      const page = await mySubmissions(HISTORY_PAGE, history.nextOffset, problemId, contestId);
      const known = new Set(all.map((s) => s.id));
      const fresh = (page?.items ?? []).filter((s) => !known.has(s.id));
      setOlder((prev) => [...prev, ...fresh]);
    } catch {
      setMoreError(true);
    } finally {
      setMoreBusy(false);
    }
  }

  return (
    <AppShell title={t('سجل التسليمات')} crumb={t('ملفي الشخصي')}>
      <div className="sb">
        <header className="sb-head">
          <span className="sb-head__icon">
            <IconClock width={20} height={20} />
          </span>
          <div>
            <h1 className="sb-head__title">{t('سجل التسليمات')}</h1>
            <p className="sb-head__line">
                            {history.shown === 0
                ? t('كل تسليم بتبعت بيظهر هنا بحالته.')
                : history.hasMore
                  ? t(
                      'بتعرض آخر {s} من {n} تسليم — {a} مقبول في المعروض ({p}%)',
                      { s: history.shown, n: history.total, a: accepted, p: history.acceptanceOfShown },
                    )
                  : t('{n} تسليم — {a} مقبول ({p}%)', {
                      n: history.total,
                      a: accepted,
                      p: history.acceptanceOfShown,
                    })}
            </p>
          </div>
        </header>

        {!user && (
          <div className="sb-note">
            <Link to="/login">{t('سجّل الدخول')}</Link> {t('عشان تشوف سجل تسليماتك.')}
          </div>
        )}

        {signedIn && problemId && (
          <div className="sb-note">
            {t('بتعرض محاولاتك على المسألة دي بس.')}{' '}
            <Link to={contestId ? `/submissions?contest=${contestId}` : '/submissions'}>{t('شيل الفلتر')}</Link>
          </div>
        )}

        {signedIn && contestId && (
          <div className="sb-note">
            {t('بتعرض تسليماتك في المسابقة دي بس.')}{' '}
            <Link to="/submissions">{t('شيل الفلتر')}</Link>
          </div>
        )}

        {signedIn && all.length > 0 && (
          <>
          <div className="sb-search">
            <input
              type="search"
              className="sb-search__input"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t('دوّر باسم المسألة أو الحكم…')}
              aria-label={t('بحث في سجل التسليمات')}
            />
            {query.trim() && (
              <button type="button" className="btn btn--ghost btn--sm" onClick={() => setQuery('')}>
                {t('امسح البحث')}
              </button>
            )}
            <button
              type="button"
              className="btn btn--ghost btn--sm"
              onClick={downloadCsv}
              disabled={!visibleRows.length}
              title={t('نزّل اللي على الشاشة كملف CSV')}
            >
              {t('نزّل CSV ({n})', { n: visibleRows.length })}
            </button>
          </div>
          {history.hasMore && (
            <p className="sb-note" role="status">
              {t('الملف بيشمل اللي محمّل على الشاشة بس ({n} من {total}). نزّل الأقدم الأول لو عايز السجل كله.', {
                n: all.length,
                total: data?.total ?? all.length,
              })}
            </p>
          )}
          </>
        )}

        {signedIn && (
        <div className="sb-filters" role="tablist" aria-label={t('تصفية التسليمات')}>
          {FILTERS.map((key) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={filter === key}
              className={`sb-filter ${filter === key ? 'sb-filter--active' : ''}`}
              onClick={() => setFilter(key)}
            >
              {key === 'all'
                ? t('الكل')
                : key === 'accepted'
                  ? t('مقبول')
                  : key === 'failed'
                    ? t('مرفوض')
                    : t('من غير حكم')}
            </button>
          ))}
        </div>
        )}

        {signedIn && waiting > 0 && (
          <p className="sb-note" role="status">
            {t('فيه {n} تسليم لسه بيتصحح — النتيجة هتظهر هنا لوحدها.', { n: waiting })}{' '}
            <button type="button" className="btn btn--ghost btn--sm" onClick={() => setRefreshTick((n) => n + 1)}>
              {t('تحديث')}
            </button>
          </p>
        )}

        {signedIn && loading && <p className="sb-empty">{t('بيحمّل…')}</p>}
        {signedIn && error && <p className="sb-empty sb-empty--error">{t('مش قادر أجيب سجل التسليمات دلوقتي.')}</p>}
        {signedIn && !loading && !error && visibleRows.length === 0 && query.trim() && (
          <p className="sb-empty">
            {t('مفيش تسليمات مطابقة لبحثك. جرّب كلمة تانية أو امسح البحث.')}{' '}
            <button type="button" className="btn btn--ghost btn--sm" onClick={() => setQuery('')}>
              {t('امسح البحث')}
            </button>
          </p>
        )}

        {signedIn && !loading && !error && visibleRows.length === 0 && !query.trim() && (() => {
          const hint = emptyHistoryHint({ total: all.length, filter, problemFiltered: Boolean(problemId) });
          if (hint.kind === 'other-tabs') {
            return (
              <p className="sb-empty">
                {t('مفيش تسليمات في القسم ده، بس عندك {n} في تاب تاني.', { n: hint.total })}{' '}
                <button type="button" className="btn btn--ghost btn--sm" onClick={() => setFilter('all')}>
                  {t('اعرض الكل')}
                </button>
              </p>
            );
          }
          if (hint.kind === 'problem') {
            return (
              <p className="sb-empty">
                {t('مفيش محاولات على المسألة دي لسه.')}{' '}
                <Link to="/submissions">{t('شيل فلتر المسألة')}</Link>
              </p>
            );
          }
          return (
            <p className="sb-empty">
              {t('لسه مفيش تسليمات. أول ما تسلّم حل، السجل والنتيجة بيظهروا هنا.')}{' '}
              <Link to="/problems">{t('تصفح المسائل')}</Link>
            </p>
          );
        })()}

        {signedIn && history.hasMore && (
          <div className="sb-more">
            {moreError && (
              <p className="sb-empty sb-empty--error">{t('مش قادر أجيب تسليمات أقدم دلوقتي.')}</p>
            )}
            <button className="btn btn--ghost btn--sm" type="button" onClick={loadOlder} disabled={moreBusy}>
              {moreBusy ? t('بيحمّل…') : t('عرض تسليمات أقدم')}
            </button>
          </div>
        )}

        <ul className="sb-list">
          {visibleRows.map((r) => (
            <li className="sb-row" key={r.id}>
              <span className={`sb-verdict ${r.accepted ? 'sb-verdict--ok' : 'sb-verdict--bad'}`}>
                {r.accepted && <IconCheck width={13} height={13} />}
                {t(r.verdict)}
              </span>
              <span className="sb-row__main">
                {r.slug ? (
                  <Link to={`/problem/${r.slug}`} className="sb-row__title">
                    {r.title}
                  </Link>
                ) : (
                  <span className="sb-row__title">{r.title}</span>
                )}
                <span className="sb-row__meta">
                  {r.difficulty ? `${t(r.difficulty === 'Easy' ? 'سهل' : r.difficulty === 'Medium' ? 'متوسط' : 'صعب')} · ` : ''}
                  {r.lang} · {r.runtime}
                  {r.points ? ` · ${r.points} ${t('نقطة')}` : ''}
                </span>
                <Link to={`/submissions/${r.id}`} className="btn btn--ghost btn--sm sb-row__detail">
                  {t('التفاصيل والمراجعات')}
                </Link>
              </span>
              <time className="sb-row__when" dateTime={r.iso}>
                {t(r.when)}
              </time>
            </li>
          ))}
        </ul>
      </div>
    </AppShell>
  );
}
