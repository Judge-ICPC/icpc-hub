import { useEffect, useState } from 'react';
import {
  getCodeforcesMe,
  startCodeforcesVerify,
  completeCodeforcesVerify,
  syncCodeforces,
  unlinkCodeforces,
} from '../lib/endpoints.js';
import { safeHref } from '../lib/safeHref.js';
import { cfViewState, cooldownRemainingSeconds, formatCountdown } from '../lib/cfConnect.js';
import { IconCheck, IconCode, IconRepeat } from './Icons';
import { useT } from '../i18n/index.js';

/**
 * كارت ربط Codeforces الرسمي (Wave 1): تحقق بتسليم CE على 4A ثم مزامنة.
 * الحالات: idle (إدخال handle) ← pending (عدّاد + تعليمات) ← linked.
 */
export default function CodeforcesConnect() {
  const t = useT();
  const [me, setMe] = useState(null);
  const [handle, setHandle] = useState('');
  const [challenge, setChallenge] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [confirmUnlink, setConfirmUnlink] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const load = async () => {
    try {
      setMe(await getCodeforcesMe());
    } catch {
      setMe({ linked: false });
    }
  };

  useEffect(() => {
    load();
  }, []);

  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  const state = cfViewState({
    linked: Boolean(me?.linked),
    pendingExpiresAt: challenge?.expiresAt ?? null,
    nowMs,
  });
  const cooldown = me?.linked ? cooldownRemainingSeconds(me.lastSyncedAt, nowMs) : 0;

  const run = async (fn) => {
    setBusy(true);
    setError(null);
    try {
      return await fn();
    } catch (err) {
      setError(err?.message || t('جرّب تاني بعد شوية'));
      return null;
    } finally {
      setBusy(false);
    }
  };

  const onStart = async (e) => {
    e.preventDefault();
    const data = await run(() => startCodeforcesVerify(handle.trim()));
    if (data) setChallenge(data);
  };

  const onComplete = async () => {
    const data = await run(() => completeCodeforcesVerify(challenge.challengeId));
    if (data) {
      setChallenge(null);
      await load();
    }
  };

  const onSync = async () => {
    const data = await run(() => syncCodeforces());
    if (data) {
      await load();
      if (data.truncated) {
        setError('وصلت المزامنة لحد ٢٠٠٠ تسليم. لم يتقدم المؤشر لأن هناك تسليمات أقدم لم تُفحص بعد.');
      }
    }
  };

  const onUnlink = async () => {
    if (!confirmUnlink) {
      setConfirmUnlink(true);
      setTimeout(() => setConfirmUnlink(false), 4000);
      return;
    }
    const data = await run(() => unlinkCodeforces());
    if (data) {
      setConfirmUnlink(false);
      setMe({ linked: false });
    }
  };

  const heading = (
    <div className="card__head">
      <div>
        <div className="card__title">{t('ربط حساب Codeforces')}</div>
        <div className="card__hint">{t('وثّق إن الـhandle بتاعك فعلًا عن طريق تسليم CE على مسألة 4A')}</div>
      </div>
      <span className="achievement__icon" aria-hidden="true">
        <IconCode width={16} height={16} />
      </span>
    </div>
  );

  if (me === null) {
    return (
      <div className="card">
        {heading}
        <div className="card__body">
          <p className="card__hint">{t('لحظة…')}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="card">
      {heading}
      <div className="card__body">
        {state === 'linked' && (
          <>
            <div className="cf-connect__meta">
              <span dir="ltr">{me.handle}</span>
              <span className="badge" style={{ color: 'var(--accent)', borderColor: 'var(--accent-line)' }}>
                <IconCheck width={12} height={12} /> {t('تم التحقق من حسابك')}
              </span>
              {(me.rank || me.rating != null) && (
                <span className="badge badge--muted" dir="ltr">
                  {me.rank || me.rating}
                  {me.rank && me.rating != null ? ` · ${me.rating}` : ''}
                  {me.maxRating ? ` (max ${me.maxRating})` : ''}
                </span>
              )}
            </div>
            <p className="card__hint" style={{ marginTop: 8 }}>
              {t('مسائل محلولة على Codeforces')}: <span className="num">{me.summary?.solved ?? 0}</span>
              {' · '}
              {t('تسليمات متزامنة')}: <span className="num">{me.summary?.submissions ?? 0}</span>
              {me.lastSyncedAt && (
                <>
                  {' · '}
                  {t('آخر مزامنة')}:{' '}
                  <span className="num">
                    {new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(
                      new Date(me.lastSyncedAt),
                    )}
                  </span>
                </>
              )}
            </p>
            <div className="cf-connect__row">
              <button
                type="button"
                className="btn btn--secondary btn--sm"
                onClick={onSync}
                disabled={busy || cooldown > 0}
              >
                <IconRepeat width={15} height={15} />
                {cooldown > 0 ? t('مزامنة جديدة بعد {s} ثانية', { s: cooldown }) : t('مزامنة دلوقتي')}
              </button>
              <button
                type="button"
                className="btn btn--ghost btn--sm"
                onClick={onUnlink}
                disabled={busy}
              >
                {confirmUnlink ? t('متأكد؟ فك الارتباط نهائيًا') : t('فك الارتباط')}
              </button>
            </div>
          </>
        )}

        {state !== 'linked' && (
          <>
            {state === 'expired' && (
              <p className="cf-connect__error" role="alert">
                {t('التحدي انتهى — ابدأ واحد جديد')}
              </p>
            )}
            {state === 'pending' && challenge ? (
              <>
                <p className="card__hint">
                  {t('خطوة ٢: سلّم أي كود على المسألة دي هيطلع Compilation Error')}{' '}
                  <a
                    className="cf-connect__url"
                    href={safeHref(challenge.problemUrl)}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    {t('أو افتح المسألة الرسمية')}
                  </a>
                </p>
                <div className="cf-connect__row">
                  <span className="badge badge--muted cf-connect__countdown num" dir="ltr">
                    {formatCountdown(new Date(challenge.expiresAt).getTime() - nowMs)}
                  </span>
                  <button
                    type="button"
                    className="btn btn--primary btn--sm"
                    onClick={onComplete}
                    disabled={busy}
                  >
                    <IconCheck width={15} height={15} />
                    {t('تحقق دلوقتي')}
                  </button>
                </div>
              </>
            ) : (
              <form onSubmit={onStart}>
                <label className="field">
                  <span className="field__label">{t('اكتب الـhandle بتاعك على Codeforces')}</span>
                  <span className="field__control">
                    <span className="field__icon" aria-hidden="true">
                      <IconCode width={17} height={17} />
                    </span>
                    <input
                      className="input"
                      type="text"
                      value={handle}
                      onChange={(e) => setHandle(e.target.value)}
                      placeholder="tourist"
                      autoComplete="off"
                      spellCheck={false}
                      required
                      disabled={busy}
                    />
                  </span>
                </label>
                <div className="cf-connect__row">
                  <button type="submit" className="btn btn--secondary btn--sm" disabled={busy || !handle.trim()}>
                    {t('ابدأ التحقق')}
                  </button>
                </div>
              </form>
            )}
          </>
        )}

        {error && (
          <p className="cf-connect__error" role="alert">
            {t(error)}
          </p>
        )}
      </div>
    </div>
  );
}
