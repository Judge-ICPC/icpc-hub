import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import AppShell from '../components/AppShell';
import { IconTrophy, IconStar, IconFlame } from '../components/Icons';
import { publicLeaderboard } from '../lib/endpoints.js';
import { useResource } from '../lib/hooks.js';
import { useT } from '../i18n/index.js';
import { freshnessLabel } from '../lib/freshness.js';
import { markMyRow } from '../lib/boardHighlight.js';
import { getSession } from '../lib/session.js';
import '../styles/leaderboard.css';

/**
 * الترتيب العام — صفحة مفتوحة لأي حد من غير تسجيل دخول.
 *
 * المقياس نقاط المسائل المختلفة المحلولة: المسألة الصعبة بنقاط أكتر، وكل
 * مسألة بتتحسب مرة واحدة بس، فحل مسألة عشر مرات مش بيرفع الترتيب. فيه فلتر
 * للفترة: كل الوقت، أو آخر 7 أيام.
 */

const PERIODS = [
  { key: 'all', label: 'كل الوقت' },
  { key: 'week', label: 'آخر 7 أيام' },
];

export default function Leaderboard() {
  const t = useT();
  const [period, setPeriod] = useState('all');
  const [query, setQuery] = useState('');
  const [search, setSearch] = useState('');

  // البحث بيتبعت للسيرفر (عشان يلاقي أي حد في الترتيب مش أول ٥٠ بس)، وبنستنى
  // نص ثانية بعد آخر حرف بدل طلب مع كل ضغطة.
  useEffect(() => {
    const id = setTimeout(() => setSearch(query.trim()), 300);
    return () => clearTimeout(id);
  }, [query]);

  const { data, loading, error } = useResource(() => publicLeaderboard({ period, limit: 50, q: search }), {
    fallback: () => ({ period, rows: [], total_ranked: 0, matches: 0 }),
    deps: [period, search],
  });

  // صف المستخدم بيتعلّم زي ترتيب المسابقة، عشان يلاقي نفسه في اللوحة في لمحة.
  const meId = getSession()?.user?.id ?? null;
  const rows = useMemo(() => markMyRow(data?.rows ?? [], { userId: meId }), [data, meId]);
  const total = data?.total_ranked ?? rows.length;
  const matches = data?.matches ?? rows.length;
  // اللوحة بتتحدّث مع كل تغيير فلتر/بحث، بس «آخر تحديث» بيوري إن الأرقام
  // دي من إمتى — عشان ما تتقراش كأنها لحظية وهي قديمة.
  const fresh = freshnessLabel(data?.updated_at);

  return (
    <AppShell title={t('الترتيب العام')} crumb="الترتيب العام">
      <div className="board-head">
        <div>
          <h1 className="board-title">
            <IconTrophy width={22} height={22} /> {t('الترتيب العام')}
          </h1>
          <p className="board-sub">
            {t('النقاط من المسائل المختلفة المحلولة — كل مسألة مرة واحدة، والمسألة الصعبة بنقاط أكتر.')}
          </p>
        </div>
        <div className="board-search">
          <input
            type="search"
            className="board-search__input"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={t('دوّر باسم الطالب أو الـ handle')}
            aria-label={t('بحث في الترتيب')}
          />
        </div>
        <div className="board-tabs" role="tablist" aria-label={t('الفترة')}>
          {PERIODS.map((item) => (
            <button
              key={item.key}
              type="button"
              role="tab"
              aria-selected={period === item.key}
              className={period === item.key ? 'board-tab board-tab--on' : 'board-tab'}
              onClick={() => setPeriod(item.key)}
            >
              {t(item.label)}
            </button>
          ))}
        </div>
      </div>

      <div className="card board-card">
        {loading && rows.length === 0 && <div className="board-empty">{t('جاري تحميل الترتيب…')}</div>}
        {!loading && rows.length === 0 && search && !error && (
          <div className="board-empty">
            <p className="board-empty__title">{t('مفيش حد بالاسم ده في الترتيب.')}</p>
            <p className="board-empty__body">
              {t('البحث بيشوف الاسم والـ handle في كل الترتيب. جرّب جزء من الاسم.')}
            </p>
            <button type="button" className="btn btn--secondary btn--sm" onClick={() => setQuery('')}>
              {t('شيل البحث')}
            </button>
          </div>
        )}

        {!loading && rows.length === 0 && !search && (
          <div className="board-empty">
            <p className="board-empty__title">
              {t(error ? 'مش قادر أجيب الترتيب دلوقتي' : 'مفيش حد على اللوحة في الفترة دي لسه')}
            </p>
            <p className="board-empty__body">
              {t(error
                ? 'جرّب تحديث الصفحة بعد لحظة.'
                : 'اللوحة بتتعبّى من التسليمات المقبولة في الفترة اللي فوق. أول ما حد يحل مسألة، اسمه بيظهر هنا.')}
            </p>
            {!error && (
              <Link to="/problems" className="btn btn--secondary btn--sm">
                {t('روح لبنك المسائل')}
              </Link>
            )}
          </div>
        )}

        {data?.me && !rows.some((row) => row.isMe) && (
          <p className="board-me-note" role="status">
            {t('مركزك: {rank} من {total} · {points} نقطة · {solved} مسألة محلولة', {
              rank: data.me.rank ?? '—',
              total: data.total_ranked ?? '—',
              points: data.me.points ?? 0,
              solved: data.me.solved ?? 0,
            })}
          </p>
        )}

        {rows.length > 0 && (
          <div className="board-table" role="table" aria-label={t('جدول الترتيب')}>
            <div className="board-row board-row--head" role="row">
              <span role="columnheader">{t('المركز')}</span>
              <span role="columnheader">{t('الطالب')}</span>
              <span role="columnheader">{t('النقاط')}</span>
              <span role="columnheader">{t('محلولة')}</span>
              <span role="columnheader">{t('صعبة')}</span>
            </div>
            {rows.map((row) => (
              <div
                className={`board-row${row.isMe ? ' board-row--me' : ''}`}
                role="row"
                key={row.user_id}
                aria-current={row.isMe ? 'true' : undefined}
              >
                <span className="board-rank" role="cell">
                  {row.rank <= 3 ? <IconFlame width={15} height={15} /> : null}
                  {row.rank}
                </span>
                <span role="cell" className="board-user">
                  {row.handle ? (
                    <Link to={`/u/${encodeURIComponent(row.handle)}`} className="board-link">
                      {row.name}
                    </Link>
                  ) : (
                    row.name
                  )}
                  {row.handle && (
                    <span className="board-handle" dir="ltr">
                      @{row.handle}
                    </span>
                  )}
                  {row.isMe && <span className="board-me">{t('أنت')}</span>}
                </span>
                <span role="cell" className="board-score">
                  <IconStar width={14} height={14} /> {row.score}
                </span>
                <span role="cell">{row.solved}</span>
                <span role="cell">{row.hard}</span>
              </div>
            ))}
          </div>
        )}
      </div>

      {fresh && rows.length > 0 && (
        <p className="board-foot">{t(fresh.key, fresh.vars)}</p>
      )}

      {search && rows.length > 0 && (
        <p className="board-foot">
          {t('{m} نتيجة من {n} طالب في الترتيب.', { m: matches, n: total })}
        </p>
      )}

      {!search && total > rows.length && (
        <p className="board-foot">
          {t('بيظهر أول')} {rows.length} {t('من')} {total} {t('طالب في الترتيب.')}
        </p>
      )}
    </AppShell>
  );
}
