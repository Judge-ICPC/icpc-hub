import { useCallback, useEffect, useRef, useState } from 'react';
import { useLanguage } from '../i18n/index.js';
import english, { arabic } from '../i18n/dict/relay.js';
import {
  myTeam, startRelaySession, getRelaySession, requestRelayKeyboard,
  handoffRelayKeyboard, updateRelayScratchpad, endRelaySession,
} from '../lib/endpoints.js';
import { relayLockInfo, holderElapsedSeconds, formatHoldClock, handoffTargets } from '../lib/teamRelayState.js';
import '../styles/relay.css';

const POLL_MS = 5000;

/**
 * بانل 1-PC Team Relay: جلسة تداول كيبورد واحدة لفريق المستخدم
 * في المسابقة الحالية. بيبدأ من زرار (أو بيكمل جلسة شغالة
 * متخزنة في الـ sessionStorage)، وبيعمل polling كل 5 ثواني،
 * وبيبلّغ الصفحة بقفل المحرر (onLockChange) لما المستخدم
 * مايبقاش هو الحامل.
 */
export default function TeamRelayPanel({ contestId, userId, onLockChange }) {
  const lang = useLanguage();
  const labels = lang === 'ar' ? arabic : english;
  const label = (key, vars) => {
    let text = labels[key] ?? english[key] ?? key;
    if (vars) {
      for (const [k, v] of Object.entries(vars)) text = text.replace(`{${k}}`, String(v));
    }
    return text;
  };

  const [phase, setPhase] = useState('loading'); // loading | hidden | idle | active | error
  const [teamId, setTeamId] = useState(null);
  const [payload, setPayload] = useState(null);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState(false);
  const [notice, setNotice] = useState(null);
  const [draft, setDraft] = useState('');
  const [draftDirty, setDraftDirty] = useState(false);
  const [target, setTarget] = useState('');
  const [nowTick, setNowTick] = useState(() => Date.now());
  const lockRef = useRef(false);

  const storageKey = contestId && teamId ? `relay:${contestId}:${teamId}` : null;

  // اكتشاف الفريق + استكمال أي جلسة شغالة لنفس المسابقة والفريق
  useEffect(() => {
    if (!contestId) { setPhase('hidden'); return undefined; }
    let active = true;
    (async () => {
      try {
        const mine = await myTeam().catch(() => null);
        if (!active) return;
        const tid = mine?.team?.id ?? null;
        if (!tid) { setPhase('hidden'); return; }
        setTeamId(tid);

        let storedId = null;
        try { storedId = window.sessionStorage.getItem(`relay:${contestId}:${tid}`); } catch { storedId = null; }
        if (storedId) {
          try {
            const state = await getRelaySession(storedId);
            if (!active) return;
            setPayload(state);
            setDraft(state?.session?.scratchpad ?? '');
            setPhase(state?.session?.status === 'active' ? 'active' : 'idle');
            return;
          } catch {
            try { window.sessionStorage.removeItem(`relay:${contestId}:${tid}`); } catch { /* ignore */ }
          }
        }
        if (active) setPhase('idle');
      } catch {
        if (active) setPhase('idle');
      }
    })();
    return () => { active = false; };
  }, [contestId]);

  const refresh = useCallback(async (sessionId) => {
    const state = await getRelaySession(sessionId);
    setPayload(state);
    if (!draftDirty) setDraft(state?.session?.scratchpad ?? '');
    return state;
  }, [draftDirty]);

  const sessionId = payload?.session?.id ?? null;
  const sessionActive = payload?.session?.status === 'active';

  // polling أثناء الجلسة الشغالة (الكيبورد والطلبات والملاحظات)
  useEffect(() => {
    if (!sessionId || !sessionActive) return undefined;
    const timer = setInterval(() => {
      refresh(sessionId).catch(() => {});
    }, POLL_MS);
    return () => clearInterval(timer);
  }, [sessionId, sessionActive, refresh]);

  // عداد الحيازة الحي
  useEffect(() => {
    if (!sessionActive) return undefined;
    const timer = setInterval(() => setNowTick(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [sessionActive]);

  const lockInfo = relayLockInfo(payload, userId);
  useEffect(() => {
    if (lockInfo.locked !== lockRef.current) {
      lockRef.current = lockInfo.locked;
      onLockChange?.(lockInfo.locked);
    }
  }, [lockInfo.locked, onLockChange]);

  // خروج من الصفحة: فك القفل دايمًا
  useEffect(() => () => onLockChange?.(false), [onLockChange]);

  const remember = (state) => {
    setPayload(state);
    setDraft(state?.session?.scratchpad ?? '');
    setDraftDirty(false);
    const sid = state?.session?.id;
    if (sid && storageKey) {
      try { window.sessionStorage.setItem(storageKey, sid); } catch { /* ignore */ }
    }
    setPhase(state?.session?.status === 'active' ? 'active' : 'idle');
  };

  const runAction = async (fn) => {
    setBusy(true);
    setActionError(false);
    setNotice(null);
    try {
      remember(await fn());
    } catch (err) {
      setActionError(true);
      if (sessionId) refresh(sessionId).catch(() => {});
      if (err?.status === 409) setNotice('conflict');
    } finally {
      setBusy(false);
    }
  };

  const start = () => runAction(() => startRelaySession(contestId, teamId));
  const request = () => runAction(() => requestRelayKeyboard(sessionId));
  const passTo = (toUserId) => { if (toUserId) runAction(() => handoffRelayKeyboard(sessionId, toUserId)); };
  const end = () => runAction(() => endRelaySession(sessionId));

  const saveScratchpad = async () => {
    setBusy(true);
    setActionError(false);
    setNotice(null);
    try {
      const state = await updateRelayScratchpad(sessionId, draft, payload.session.version);
      remember(state);
      setNotice('saved');
    } catch (err) {
      if (err?.status === 409) {
        // زميل حفظ قبلك: حدّث للنسخة الأحدث بدل ما نكتب فوقه
        setNotice('conflict');
        try { await refresh(sessionId); } catch { /* ignore */ }
        setDraftDirty(false);
      } else {
        setActionError(true);
      }
    } finally {
      setBusy(false);
    }
  };

  if (phase === 'hidden' || phase === 'loading') return null;

  if (phase === 'idle') {
    return (
      <section className="card relay-panel" aria-label={label('relay.title')}>
        <div className="relay-panel__head">
          <span className="relay-panel__title">{label('relay.title')}</span>
          <button type="button" className="btn btn--secondary btn--sm" onClick={start} disabled={busy}>
            {busy ? label('relay.starting') : label('relay.start')}
          </button>
        </div>
        <p className="relay-panel__sub">{label('relay.subtitle')}</p>
      </section>
    );
  }

  if (!payload?.session) return null;

  const elapsed = holderElapsedSeconds(payload.session, nowTick);
  const targets = handoffTargets(payload);
  const selectedTarget = targets.some((m) => m.userId === target) ? target : (targets[0]?.userId ?? '');

  return (
    <section className="card relay-panel" aria-label={label('relay.title')}>
      <div className="relay-panel__head">
        <span className="relay-panel__title">{label('relay.title')}</span>
        <span className="badge badge--muted">{label('relay.version', { n: payload.session.version })}</span>
        {sessionActive ? (
          <button type="button" className="btn btn--ghost btn--sm relay-panel__head-end" onClick={end} disabled={busy}>
            {label('relay.endSession')}
          </button>
        ) : (
          <span className="badge badge--muted">{label('relay.ended')}</span>
        )}
      </div>

      {sessionActive && lockInfo.isHolder && (
        <div className="relay-panel__banner relay-panel__banner--holder" role="status">
          <span>{label('relay.youHold')}</span>
          <span className="relay-panel__timer num" aria-live="off">{formatHoldClock(elapsed)}</span>
        </div>
      )}
      {sessionActive && lockInfo.locked && (
        <div className="relay-panel__banner relay-panel__banner--locked" role="status">
          <span>{label('relay.holderIs', { name: lockInfo.holderName ?? '—' })}</span>
          <button type="button" className="btn btn--secondary btn--sm" onClick={request} disabled={busy || lockInfo.requestedByMe}>
            {lockInfo.requestedByMe ? label('relay.requested') : label('relay.request')}
          </button>
        </div>
      )}

      {sessionActive && lockInfo.isHolder && lockInfo.requesterUserId && lockInfo.requesterUserId !== userId && (
        <div className="relay-panel__banner relay-panel__banner--request" role="status">
          <span>{label('relay.requestedBy', { name: lockInfo.requesterName ?? '—' })}</span>
          <button
            type="button"
            className="btn btn--primary btn--sm"
            onClick={() => passTo(lockInfo.requesterUserId)}
            disabled={busy}
          >
            {label('relay.passToRequester', { name: lockInfo.requesterName ?? '' })}
          </button>
        </div>
      )}

      {sessionActive && lockInfo.isHolder && targets.length > 0 && (
        <div className="relay-panel__actions">
          <label className="relay-panel__label" htmlFor="relay-handoff-target">{label('relay.pass')}:</label>
          <select
            id="relay-handoff-target"
            className="select"
            value={selectedTarget}
            onChange={(e) => setTarget(e.target.value)}
            disabled={busy}
          >
            {targets.map((m) => (
              <option key={m.userId} value={m.userId}>{m.displayName}</option>
            ))}
          </select>
          <button type="button" className="btn btn--secondary btn--sm" onClick={() => passTo(selectedTarget)} disabled={busy || !selectedTarget}>
            {label('relay.pass')}
          </button>
        </div>
      )}

      <label className="relay-panel__label" htmlFor="relay-scratchpad">{label('relay.scratchpad')}</label>
      <textarea
        id="relay-scratchpad"
        className="relay-scratchpad"
        value={draft}
        maxLength={20000}
        placeholder={label('relay.scratchpadPlaceholder')}
        onChange={(e) => { setDraft(e.target.value); setDraftDirty(true); }}
        disabled={!sessionActive}
      />
      {sessionActive && (
        <div className="relay-panel__actions">
          <button type="button" className="btn btn--secondary btn--sm" onClick={saveScratchpad} disabled={busy || !draftDirty}>
            {busy ? label('relay.saving') : label('relay.saveNotes')}
          </button>
        </div>
      )}
      {notice === 'saved' && <p className="relay-panel__note" role="status">{label('relay.saved')}</p>}
      {notice === 'conflict' && <p className="relay-panel__note" role="alert">{label('relay.conflictRefreshed')}</p>}
      {actionError && <p className="relay-panel__note" role="alert">{label('relay.actionError')}</p>}
      {phase === 'error' && <p className="relay-panel__note" role="alert">{label('relay.loadError')}</p>}

      <span className="relay-panel__label">{label('relay.utilization')}</span>
      <div className="relay-util" role="list">
        {(payload.utilization ?? []).map((u) => (
          <div key={u.userId} className="relay-util__row" role="listitem">
            <span className="relay-util__name">
              {u.displayName}{u.userId === (userId ?? payload.currentUserId) ? ` (${label('relay.you')})` : ''}
            </span>
            <span className="relay-util__track" aria-hidden="true">
              <span
                className={`relay-util__fill${u.userId === payload.session.activeHolderUserId ? ' relay-util__fill--me' : ''}`}
                style={{ width: `${Math.min(100, Math.max(0, u.sharePercent))}%` }}
              />
            </span>
            <span className="relay-util__value num">{formatHoldClock(u.totalSeconds)} · {u.sharePercent}%</span>
          </div>
        ))}
      </div>
    </section>
  );
}
