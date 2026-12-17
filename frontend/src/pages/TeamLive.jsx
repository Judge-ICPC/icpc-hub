import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import AppShell from '../components/AppShell';
import { useT } from '../i18n/index.js';
import { myTeam, teamLive } from '../lib/endpoints.js';
import { viewState } from '../lib/viewState.js';
import { shouldPollNow } from '../lib/polling.js';
import '../styles/adminintegrity.css';

/**
 * لوحة قائد الفريق أثناء المسابقة: مين واقف على إيه، المسألة المصيدة،
 * واقتراح إعادة توزيع. أعضاء الفريق بس (السيرفر بيرفض غيرهم).
 */
export default function TeamLive() {
  const t = useT();
  const [params, setParams] = useSearchParams();
  const [team, setTeam] = useState(null);
  const [board, setBoard] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const contestId = params.get('contest') ?? '';

  useEffect(() => {
    myTeam()
      .then((res) => setTeam(res?.team ?? res ?? null))
      .catch(() => setTeam(null))
      .finally(() => setLoading(false));
  }, []);

  // silent = تحديث في الخلفية: اللوحة القديمة تفضل ظاهرة بدل ما تتحول
  // لـ«جاري التحميل…» كل نصف دقيقة.
  const load = useCallback(
    (id, { silent = false } = {}) => {
      if (!id || !team?.id) return;
      if (!silent) setLoading(true);
      setError('');
      teamLive(team.id, id)
        .then((res) => setBoard(res))
        // قبل كده كانت الشاشة بتفضل فاضية تمامًا لو الطلب فشل، والقائد مش
        // عارف إذا كان الفريق مش شغال ولا اللوحة وقعت.
        .catch(() => setError(t('مش قادر أجيب لوحة الفريق دلوقتي. جرّب «تحديث» بعد شوية.')))
        .finally(() => {
          if (!silent) setLoading(false);
        });
    },
    [team, t],
  );

  useEffect(() => {
    load(contestId);
  }, [contestId, load]);

  // اللوحة دي «مين واقف على إيه دلوقتي» — من غير تحديث تلقائي القائد كان
  // بياخد قرارات على صورة قديمة. كل ٣٠ ثانية، وبتقف والتاب في الخلفية.
  useEffect(() => {
    if (!contestId || !team?.id) return undefined;
    const timer = setInterval(() => {
      if (shouldPollNow()) load(contestId, { silent: true });
    }, 30000);
    const onVisible = () => {
      if (shouldPollNow()) load(contestId, { silent: true });
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [contestId, load, team]);

  const view = viewState({
    hasInput: Boolean(contestId),
    loading,
    error,
    hasData: Boolean(board),
  });

  const setParam = (key, value) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    setParams(next, { replace: true });
  };

  return (
    <AppShell>
      <main className="wrap ai-page" dir="rtl">
        <header className="ai-head">
          <div>
            <h1>{t('لوحة القائد')}</h1>
            <p className="muted">
              {t('مين واقف على إيه دلوقتي، فين المسألة المصيدة، وإزاي توزّع الشغل من جديد.')}
            </p>
          </div>
          <Link className="btn btn-ghost" to="/team">
            {t('رجوع لتدريب الفريق')}
          </Link>
        </header>

        <div className="ai-controls">
          <label className="ai-field">
            <span>{t('رقم المسابقة')}</span>
            <input
              type="text"
              defaultValue={contestId}
              placeholder={t('الصق رقم المسابقة')}
              onBlur={(e) => setParam('contest', e.target.value.trim())}
            />
          </label>
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => load(contestId)}
            disabled={!contestId || !team?.id || loading}
          >
            {t('تحديث')}
          </button>
        </div>

        {!loading && !team && <p className="muted">{t('محتاج تكون في فريق عشان اللوحة تفتح.')}</p>}
        {team && view === 'no_input' && <p className="muted">{t('اكتب رقم المسابقة عشان اللوحة تفتح.')}</p>}
        {team && view === 'loading' && <p className="muted">{t('جاري التحميل…')}</p>}
        {team && error && <p className="ai-error">{error}</p>}
        {team && view === 'empty' && <p className="muted">{t('مفيش بيانات للمسابقة دي لسه.')}</p>}

        {board && (
          <>
            <ul className="ai-list">
              {(board.members ?? []).map((m) => (
                <li key={m.member_id} className="ai-case">
                  <div className="ai-case-head">
                    <span className={m.active ? 'ai-pill ai-pill--on' : 'ai-pill'} style={m.active ? { borderColor: '#3ddc97', color: '#3ddc97' } : { borderColor: '#5b6472', color: '#9aa4b2' }}>
                      {m.active ? t('شغال') : t('واقف')}
                    </span>
                    <span className="ai-case-kind">{m.name}</span>
                  </div>
                  <div className="ai-case-meta">
                    <span>{m.on ? `${t('على مسألة')} ${String(m.on).slice(0, 8)}` : t('مش على مسألة')}</span>
                    {m.idle_minutes != null && <span>{m.idle_minutes} {t('دقيقة ساكت')}</span>}
                    <span>{m.accepted} {t('مقبول')} / {m.attempts} {t('محاولة')}</span>
                  </div>
                </li>
              ))}
            </ul>

            {board.trap && (
              <p className="ai-summary-line">
                {t('المسألة المصيدة')}: {String(board.trap.problem_id).slice(0, 8)} — {board.trap.attempts} {t('محاولة')} ·{' '}
                {Math.round((board.trap.solve_rate ?? 0) * 100)}% {t('نسبة الحل')}
              </p>
            )}

            <ul className="ai-list">
              {(board.advice ?? []).map((line) => (
                <li key={line} className="ai-case">
                  <p className="ai-case-detail">{line}</p>
                </li>
              ))}
            </ul>
          </>
        )}
      </main>
    </AppShell>
  );
}
